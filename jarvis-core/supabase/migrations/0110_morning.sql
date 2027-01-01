-- The personal inbox is one explicit grant. A new assistant, account or
-- workspace never inherits it. Authority is checked under a row lock.
begin;
create table if not exists catalog_grant (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  assistant text not null default 'haigen' check (assistant='haigen'),
  workspace text not null default 'personal' check (workspace='personal'),
  zone text not null, starts timestamptz not null, ends timestamptz not null,
  writes uuid[] not null default '{}', check (cardinality(writes)<=5)
);
create table if not exists catalog_digest (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  report_day date not null, due timestamptz not null, unique(owner_id,report_day),
  changes jsonb not null default '[]', issues jsonb not null default '[]',
  attempts int not null default 0 check (attempts between 0 and 2),
  published timestamptz, acknowledged timestamptz,
  incident text check (incident in ('retry','missing','unread'))
);
alter table catalog_grant add column if not exists last_day date;
alter table catalog_digest add column if not exists attempted_at timestamptz;
alter table catalog_grant enable row level security;
alter table catalog_digest enable row level security;
revoke all on table catalog_grant,catalog_digest from public,anon,authenticated;

-- New kind, same quiet hours, device list, delivery receipts and owner switch.
alter table owner_ping drop constraint if exists owner_ping_kind_check;
alter table owner_ping add constraint owner_ping_kind_check check(kind in ('message','question','request','trouble','test','digest'));
do $$ begin
  if to_regprocedure('public.owner_ping_words_0109(uuid,text,uuid)') is null then
    alter function owner_ping_words(uuid,text,uuid) rename to owner_ping_words_0109;
  end if;
end $$;
create or replace function owner_ping_words(p_owner uuid,p_kind text,p_source uuid)
returns jsonb language plpgsql security definer set search_path = public,pg_temp as $$
begin
  if p_kind <> 'digest' then return owner_ping_words_0109(p_owner,p_kind,p_source); end if;
  if not exists(select 1 from catalog_digest where id=p_source and owner_id=p_owner and acknowledged is null and published is not null)
    then return '{"code":"SETTLED"}'; end if;
  return jsonb_build_object('title','HAiGEN','body','Your Morning Report Is Ready','tag','digest:'||p_source,'url','/?open=hub&what=digest&id='||p_source);
end $$;
revoke all on function owner_ping_words(uuid,text,uuid) from public,anon,authenticated,service_role;

-- The normal delivery loop retries quickly. A digest gets only one retry,
-- after five minutes, on its original ledger row. Never replay a write.
create or replace function catalog_delivery()
returns trigger language plpgsql security definer set search_path = public,pg_temp as $$
begin
  if new.state='due' and new.tries>old.tries then
    -- Only catalog_clock may reopen this delivery. The generic worker
    -- must never retake a digest even if the minute job starts late.
    new.taken_at := 'infinity'::timestamptz;
  elsif new.state='due' and new.taken_at is null and new.code is not null then
    new.state:='failed';
  end if;
  return new;
end $$;
drop trigger if exists catalog_delivery_only on owner_ping;
create trigger catalog_delivery_only before update on owner_ping for each row
  when (new.kind='digest') execute function catalog_delivery();
revoke all on function catalog_delivery() from public,anon,authenticated;

-- A report contains references, not a second copy of the user's words.
-- Every day is a local calendar interval, including the two DST changes.
create or replace function catalog_report(p_owner uuid, p_from timestamptz, p_due timestamptz)
returns jsonb language sql stable security definer set search_path = public,pg_temp as $$
  with messages as (
    select id::text id, data->>'chat' thread,
           data#>>'{provenance,ask,state}' state, data->'provenance' p, catalog_resolved(data) at
    from item where entity_type='chat_message' and owner_id=p_owner and data->>'role'='jarvis'
      and data->>'receipt' is distinct from 'true'
  ), recent as (
    select id, thread, at from messages where at>p_from and at<=p_due and
      ((state='done' and (p->'ask' ?| array['act','undo','back'])) or p#>>'{operation,state}'='saved')
    order by at desc,id limit 3
  ), waiting as (
    select 'chat' kind,id,thread from messages where state='open' and p#>>'{ask,quiet}' is distinct from 'true'
    union all select 'request',id::text,null from work_request where owner_id=p_owner and status='pending'
    union all select 'question',id::text,null from work_question where owner_id=p_owner and status in ('queued','delivered','seen') and lower(decision_maker)='dave'
    union all select 'trouble',id::text,null from agent_flag where owner_id=p_owner and resolved_at is null
  )
  select jsonb_build_object('changes',coalesce((select jsonb_agg(to_jsonb(r) order by r.at desc,r.id) from recent r),'[]'),
    'issues',coalesce((select jsonb_agg(to_jsonb(w) order by w.kind,w.id) from waiting w),'[]'));
$$;
revoke all on function catalog_report(uuid,timestamptz,timestamptz) from public,anon,authenticated;

create or replace function catalog_clock(p_now timestamptz default now())
returns void language plpgsql security definer set search_path = public,pg_temp as $$
declare g catalog_grant; d catalog_digest; day_here date; pending_day date; due_here timestamptz; report jsonb; delivery owner_ping;
begin
  for g in select * from catalog_grant where ends>p_now for update skip locked loop
    day_here:=(p_now at time zone g.zone)::date;
    if (p_now at time zone g.zone)::time < time '07:00' then day_here:=day_here-1; end if;
    -- A stopped scheduler can miss several mornings. Recover each local
    -- day in order, including a 23 or 25 hour day, without a burst of pings.
    pending_day:=coalesce(g.last_day+1,(g.starts at time zone g.zone)::date);
    while pending_day<=day_here loop
      due_here:=(pending_day + time '07:00') at time zone g.zone;
      if due_here<=p_now and due_here>=g.starts then
        insert into catalog_digest(owner_id,report_day,due) values(g.owner_id,pending_day,due_here) on conflict do nothing;
      end if;
      pending_day:=pending_day+1;
    end loop;
    if g.last_day is null or g.last_day<day_here then
      update catalog_grant set last_day=day_here where owner_id=g.owner_id;
    end if;
    for d in select * from catalog_digest where owner_id=g.owner_id and acknowledged is null
        and due>=g.starts and due<=p_now for update loop
      if d.published is null and (d.attempts=0 or (d.attempts=1 and p_now>=coalesce(d.attempted_at,d.due)+interval '5 minutes')) then
        begin
          report:=catalog_report(g.owner_id,greatest(g.starts,((d.report_day-1)+time '07:00') at time zone g.zone),d.due);
          update catalog_digest set changes=report->'changes',issues=report->'issues',published=p_now,
            incident=null,attempted_at=p_now,attempts=attempts+1 where id=d.id;
          if d.report_day=day_here then
            perform owner_ping_owe(g.owner_id,'digest',d.id,p_now);
          end if;
        exception when others then
          update catalog_digest set attempted_at=p_now,attempts=attempts+1,incident=case when attempts=0 then 'retry' else 'missing' end where id=d.id;
        end;
      elsif d.published is not null then
        select * into delivery from owner_ping where owner_id=d.owner_id and kind='digest' and source_id=d.id for update;
        if delivery.state in ('sent','got') or (delivery.state='skipped' and delivery.code in ('QUIET','KIND')) then
          update catalog_digest set incident=null where id=d.id and incident in ('missing','retry');
        elsif delivery.state in ('failed','skipped') or (delivery.state='due' and p_now>=d.published+interval '5 minutes'*d.attempts) then
          if d.attempts=1 and p_now>=d.published+interval '5 minutes' then
            update owner_ping set state='due',taken_at=null,code=null where id=delivery.id;
            update catalog_digest set attempts=2,incident='retry' where id=d.id;
          else
            if delivery.state='due' and d.attempts=2 then
              update owner_ping set state='failed',code='NO_ANSWER' where id=delivery.id;
            end if;
            update catalog_digest set incident=case when attempts=2 then 'missing' else 'retry' end where id=d.id;
          end if;
        end if;
      end if;
      if p_now>=d.due+interval '12 hours' then
        update catalog_digest set incident='unread' where id=d.id and incident is null;
      end if;
    end loop;
  end loop;
  -- A lapsed or renewed grant must not strand a failed report forever.
  -- Keep its one incident reviewable without scheduling work for the old grant.
  update catalog_digest stale set incident='missing'
    where stale.published is null and stale.acknowledged is null and stale.incident is distinct from 'missing'
      and not exists(select 1 from catalog_grant current_grant where current_grant.owner_id=stale.owner_id and stale.due>=current_grant.starts and current_grant.ends>p_now);
  delete from catalog_digest where acknowledged<=p_now-interval '8760 hours';
end $$;
revoke all on function catalog_clock(timestamptz) from public,anon,authenticated;
grant execute on function catalog_clock(timestamptz) to service_role;

create or replace function catalog_inbox(p_owner uuid,p_do text,p_zone text default null,p_id uuid default null,p_action text default null)
returns jsonb language plpgsql security definer set search_path = public,pg_temp as $$
declare me uuid:=auth.uid(); g catalog_grant; today date; due_here timestamptz; paused boolean; token uuid;
begin
  if me is null or me is distinct from p_owner then raise insufficient_privilege; end if;
  if p_do='allow' then
    if not exists(select 1 from pg_timezone_names where name=p_zone) then raise exception 'Unknown time zone'; end if;
    insert into catalog_grant(owner_id,zone,starts,ends) values(me,p_zone,now(),now()+interval '720 hours')
      on conflict(owner_id) do update set id=excluded.id, zone=excluded.zone, starts=excluded.starts, ends=excluded.ends, writes='{}', last_day=null;
  elsif p_do='revoke' then
    delete from catalog_grant where owner_id=me;
  elsif p_do='ack' then
    update catalog_digest set acknowledged=now(),incident=null where id=p_id and owner_id=me and acknowledged is null
      and (published is not null or incident='missing');
    if not found then return '{"ok":false}'; end if;
  elsif p_do not in ('reserve','read','release') then raise exception 'Unknown operation'; end if;
  select * into g from catalog_grant where owner_id=me and ends>now() for update;
  today:=(now() at time zone g.zone)::date;
  if (now() at time zone g.zone)::time < time '07:00' then today:=today-1; end if;
  due_here:=(today+time '07:00') at time zone g.zone;
  -- Do not leave a write window between a failed push and the next tick.
  -- A delivery intentionally held by notification preferences counts as
  -- published in the app. A lost delivery does not.
  paused:=exists(select 1 from catalog_digest d where d.owner_id=me and d.acknowledged is null
    and (d.incident is not null or d.published is null or d.due<=now()-interval '12 hours'
      or not exists(select 1 from owner_ping p where p.owner_id=me and p.kind='digest' and p.source_id=d.id
        and (p.state in ('sent','got') or (p.state='skipped' and p.code in ('QUIET','KIND'))))))
    or (due_here between g.starts and now() and not exists(select 1 from catalog_digest where owner_id=me and report_day=today));
  if p_do='reserve' then
    if g.id is null or g.id is distinct from p_id or paused or p_action is null or p_action not in ('add','move','complete')
       or cardinality(g.writes)>=5 then return '{"ok":false}'; end if;
    token:=gen_random_uuid();
    update catalog_grant set writes=array_append(writes,token) where owner_id=me returning * into g;
  elsif p_do='release' and p_id is not null then
    update catalog_grant set writes=array_remove(writes,p_id) where owner_id=me returning * into g;
  end if;
  return jsonb_build_object('ok',true,'grant',g.id,'ends',floor(extract(epoch from g.ends)*1000),
    'count',cardinality(g.writes),'paused',coalesce(paused,false),'token',token,'reports',coalesce((
    select jsonb_agg(jsonb_build_object('id',id,'day',report_day,'incident',incident,'changes',changes,'issues',issues,
      'published',published is not null) order by due desc) from catalog_digest where owner_id=me and acknowledged is null),'[]'));
end $$;
revoke all on function catalog_inbox(uuid,text,text,uuid,text) from public,anon;
grant execute on function catalog_inbox(uuid,text,text,uuid,text) to authenticated;
commit;
