-- W1 and mail section moves. Send ids and destinations only. A review is
-- monotone. Each mailbox change compares the prior move before replacing it.
begin;
create table if not exists catalog_review (
  owner_id uuid not null references auth.users(id) on delete cascade,
  target text not null check (length(target) between 1 and 240),
  reviewed_at timestamptz not null default now(), primary key(owner_id,target)
);
create table if not exists catalog_mail_move (
  owner_id uuid not null references auth.users(id) on delete cascade,
  target text not null check (length(target) between 1 and 240),
  previous text, destination text, moved_at timestamptz not null,
  displayed_at timestamptz, reversed boolean not null default false,
  primary key(owner_id,target),
  check (destination in ('conversations','schedule','money','lists','other')),
  check (previous in ('conversations','schedule','money','lists','other'))
);
alter table catalog_review enable row level security;
alter table catalog_mail_move enable row level security;
revoke all on table catalog_review,catalog_mail_move from public,anon,authenticated;
create or replace function catalog_sync(p_owner uuid,p_reviews text[],p_moves jsonb)
returns jsonb language plpgsql security definer set search_path = public,pg_temp as $$
declare m jsonb; t timestamptz; me uuid:=auth.uid(); blocked text[]:='{}';
begin
  if me is null or me is distinct from p_owner then raise insufficient_privilege; end if;
  if cardinality(p_reviews)>500 or jsonb_array_length(p_moves)>500 then raise exception 'batch too large'; end if;
  insert into catalog_review(owner_id,target) select me,v from unnest(p_reviews) v on conflict do nothing;
  for m in select v from jsonb_array_elements(p_moves) with ordinality as entries(v,n) order by v->>'id',n loop
    t := (m->>'at')::timestamptz;
    if t > now()+interval '5 minutes' or t < now()-interval '365 days' then
      blocked:=array_append(blocked,m->>'id'); continue;
    end if;
    insert into catalog_mail_move as old (owner_id,target,previous,destination,moved_at,displayed_at,reversed)
      values(me,m->>'id',m->>'previous',m->>'destination',t,
             least(t,(m->>'displayedAt')::timestamptz),coalesce((m->>'reversed')::boolean,false))
      on conflict(owner_id,target) do update set previous=excluded.previous,destination=excluded.destination,moved_at=excluded.moved_at,
        displayed_at=excluded.displayed_at,reversed=excluded.reversed
      where old.moved_at < t and old.destination is not distinct from excluded.previous
        and (not (m ? 'basis') or old.moved_at=(m->>'basis')::timestamptz);
    if not found and not exists(select 1 from catalog_mail_move where owner_id=me and target=m->>'id'
        and moved_at=t and destination is not distinct from (m->>'destination')) then
      blocked:=array_append(blocked,m->>'id');
    end if;
  end loop;
  return jsonb_build_object('reviews',coalesce((select jsonb_agg(target order by reviewed_at desc, target) from (
      select reviewed_at, target from catalog_review where owner_id=me order by reviewed_at desc, target limit 200
    ) recent),'[]'),
    'moves',coalesce((select jsonb_agg(jsonb_build_object('id',target,'previous',previous,'destination',destination,'at',moved_at,
        'displayedAt',displayed_at,'reversed',reversed))
      from catalog_mail_move where owner_id=me),'[]'), 'blocked',blocked);
end $$;
revoke all on function catalog_sync(uuid,text[],jsonb) from public,anon;
grant execute on function catalog_sync(uuid,text[],jsonb) to authenticated;

-- M5. The store already deletes the original and erases item_change bodies
-- in that transaction. Revoke dependent packages and erase their snapshots
-- at the same boundary, even if the daily clock is stopped.
create or replace function catalog_forget()
returns trigger language plpgsql security definer set search_path = public,pg_temp as $$
begin
  with affected as (
    update context_package p set status='revoked',purged_at=now()
    where p.owner_id=old.owner_id and exists (
      select 1 from jsonb_array_elements(p.manifest) m
      where m->>'resource_id' in (old.id::text,old.data->>'clientId'))
    returning id
  )
  delete from jarvis_private.context_snapshot s using affected a where s.package_id=a.id and s.owner_id=old.owner_id;
  return old;
end $$;
revoke all on function catalog_forget() from public,anon,authenticated;
drop trigger if exists catalog_forget_item on item;
create trigger catalog_forget_item after delete on item for each row
  when (old.entity_type in ('brain_memory','learned_rule','strand','chat_message')) execute function catalog_forget();

-- Never let a late snapshot write put back the bytes of a revoked package.
create or replace function catalog_snapshot_check()
returns trigger language plpgsql security definer set search_path = public,pg_temp as $$
begin
  perform 1 from context_package where id=new.package_id and owner_id=new.owner_id and status='active'
    and expires_at>now() and purged_at is null for share;
  if not found then raise exception 'Inactive package'; end if;
  return new;
end $$;
revoke all on function catalog_snapshot_check() from public,anon,authenticated;
drop trigger if exists catalog_check_snapshot on jarvis_private.context_snapshot;
create trigger catalog_check_snapshot before insert or update on jarvis_private.context_snapshot
  for each row execute function catalog_snapshot_check();

-- Ignore malformed timestamps on old imported items. One bad date must
-- neither remove a receipt early nor prevent expiry of any other account.
create or replace function catalog_resolved(d jsonb)
returns timestamptz language plpgsql stable set search_path = public,pg_temp as $$
declare p jsonb:=d->'provenance'; a jsonb:=p->'ask'; h jsonb:=p->'hand';
begin
  if a->>'state' in ('done','undone','declined','failed') then return to_timestamp((a->>'at')::double precision/1000); end if;
  if h->>'state' in ('done','answered','cannot') then return to_timestamp((h->>'at')::double precision/1000); end if;
  if a is null and (d->>'receipt'='true' or p#>>'{operation,state}' in ('saved','undone') or d ? 'reads') then
    return (d->>'ts')::timestamptz;
  end if;
  return null;
exception when data_exception then return null;
end $$;
revoke all on function catalog_resolved(jsonb) from public,anon,authenticated;

-- R2. Expire from the terminal event, never proposal creation or last view.
-- Preserve the user's conversation and unresolved/unknown work.
create or replace function catalog_purge()
returns void language plpgsql security definer set search_path = public,pg_temp as $$
declare cutoff timestamptz:=now()-interval '8760 hours';
begin
  perform context_packages_sweep();
  delete from jarvis_private.context_snapshot s using context_package p where s.package_id=p.id and p.status in ('revoked','expired');
  delete from catalog_review where reviewed_at<=cutoff;
  delete from catalog_mail_move where moved_at<=cutoff and destination is null;
  update catalog_mail_move set previous=null where moved_at<=cutoff and previous is not null;
  delete from receipt_event r using (
    select a.id from action a join receipt_event e on e.action_id=a.id
      where a.state in ('confirmed','failed','cancelled')
      group by a.id having max(e.occurred_at)<=cutoff
  ) expired where r.action_id=expired.id;
  delete from item where entity_type='chat_message' and data->>'receipt'='true' and catalog_resolved(data)<=cutoff;
  update item set data = (data - 'reads') #- '{provenance,ask}' #- '{provenance,operation}'
    #- '{provenance,inverse}' #- '{provenance,hand}' #- '{provenance,free}'
    where entity_type='chat_message' and catalog_resolved(data)<=cutoff;
end $$;
revoke all on function catalog_purge() from public,anon,authenticated;
grant execute on function catalog_purge() to service_role;
commit;
