-- An invitation names an account, not a typed display name. It grants no access.
-- Only the client can connect, allow one live session, or release a signed log.
begin;
create table catalog_connection (
  id uuid primary key default gen_random_uuid(),
  viewer uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('coach','parent')),
  code uuid unique default gen_random_uuid(),
  expires timestamptz not null default now()+interval '15 minutes',
  client uuid references auth.users(id) on delete cascade check(client<>viewer),
  connected timestamptz, ended timestamptz,
  permission uuid, until_at timestamptz, session_key text,
  check ((client is null)=(code is not null))
);
create unique index catalog_one_link on catalog_connection(client,viewer,kind) where ended is null;
create index catalog_inbound on catalog_connection(viewer);
create table catalog_entry (
  id uuid primary key default gen_random_uuid(),
  connection uuid not null references catalog_connection(id) on delete cascade,
  kind text not null check(kind in ('plan','draft','log','health')),
  source text not null check(length(source) between 1 and 256),
  -- Health references have no stored payload. The projection is checked on every read.
  health_id uuid references item(id) on delete cascade,
  body jsonb, revision uuid not null default gen_random_uuid(),
  sent timestamptz not null default now(), accepted timestamptz,
  unique(connection,kind,source),
  check ((kind='health')=(health_id is not null) and (kind='health')=(body is null))
);
create index catalog_health_item on catalog_entry(health_id) where health_id is not null;
alter table catalog_connection enable row level security;
alter table catalog_entry enable row level security;
revoke all on catalog_connection,catalog_entry from public,anon,authenticated;

create function catalog_account(who uuid) returns text
language sql stable security definer set search_path=public,pg_temp as $$
  select nullif(u.email,'') from auth.users u where id=who and to_jsonb(u)->>'email_confirmed_at' is not null
    and to_jsonb(u)->>'deleted_at' is null
$$;

-- Only an explicitly enabled category and a matching source type may cross.
-- No notes, event titles, medicine names, amounts, or raw item data.
create function catalog_health(who uuid) returns table(record_id uuid, summary jsonb)
language sql stable security definer set search_path=public,pg_temp as $$
  with consent as (
    select data->'grants' grants from item where owner_id=who and entity_type='health_consent'
    order by updated_at desc,id limit 1
  ), records as (
    select i.id,i.data d,i.entity_type t,i.data->>'category' c
    from item i,consent g where i.owner_id=who and i.entity_type in
      ('health_lights_out','health_took_it','health_ate_before','health_call_it','health_point_at_it')
      and g.grants @> jsonb_build_array(jsonb_build_object('category',i.data->>'category','granted',true))
      and jsonb_typeof(i.data->'at')='number' and i.data->>'at' ~ '^[0-9]{1,15}$'
  ), projected as (
    select id,jsonb_build_object('category',c,'at',d->'at') ||
    case
      when (t='health_lights_out' and c='sleep') or (t='health_took_it' and c='medication') then '{}'::jsonb
      when t='health_call_it' and c='load' and jsonb_typeof(d->'rpe')='number' and d->>'rpe' ~ '^([0-9]|10)$'
        then jsonb_build_object('rpe',d->'rpe')
      when t='health_ate_before' and c='fuel' and jsonb_typeof(d->'ate')='boolean' and d->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        then jsonb_build_object('ate',d->'ate','date',d->'date')
      when t='health_point_at_it' and c='body' and d->>'side' in ('front','back')
        then jsonb_build_object('side',d->'side')
    end as details from records
  ) select id,details from projected where details is not null
$$;

-- Changing a selected record invalidates its preview. Switching off consent
-- also removes the pointer, so switching back on cannot resurrect old shares.
create function catalog_unshare() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if old.entity_type='health_consent' then
    delete from catalog_entry e using catalog_connection l,item i
      where e.connection=l.id and l.client=old.owner_id and i.id=e.health_id and
      (tg_op='DELETE' or new.owner_id<>old.owner_id or new.entity_type<>old.entity_type or
        (new.data->'grants' @> jsonb_build_array(jsonb_build_object('category',i.data->>'category','granted',true))) is not true);
  else
    delete from catalog_entry where health_id=old.id;
  end if;
  return null;
end $$;
create trigger catalog_unshare_change after update of data,entity_type,owner_id or delete on item
  for each row when (old.entity_type like 'health_%') execute function catalog_unshare();

-- Signed copies may retain coach entries only from that coach's actual draft.
-- A set cannot be attributed to them twice by copying a single row.
create function catalog_training(l catalog_connection, k text, payload jsonb) returns boolean
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare p jsonb:=payload->'plan'; s jsonb:=payload->'session'; a jsonb; prior jsonb;
begin
  if (payload->>'version'='20261220.1' and jsonb_typeof(p->'lifts')='array' and
    jsonb_array_length(p->'lifts') between 1 and 200 and length(btrim(p->>'id'))>0
    and length(btrim(p->>'coach'))>0 and length(btrim(p->>'client'))>0
    and p->>'coach'<>p->>'client') is not true then return false; end if;
  if k='plan' then return not (payload ? 'session'); end if;
  if (s->'plan'=p and jsonb_typeof(s->'actual')='array' and jsonb_array_length(s->'actual') between 0 and 2000
    and length(btrim(s->>'id'))>0) is not true then return false; end if;
  if k='draft' then
    if (s->>'signed'='' and s->>'time'='' and l.until_at>now() and
        (l.session_key is null or l.session_key=s->>'id') and exists(
        select from catalog_entry e where e.connection=l.id and e.id=l.permission and e.kind='plan' and e.body->'plan'=p))
        is not true then return false; end if;
    return not exists(select from jsonb_array_elements(s->'actual') x where x->>'author' is distinct from p->>'coach');
  end if;
  if (k='log' and s->>'signed'=p->>'client' and length(s->>'time')>0) is not true then return false; end if;
  select body#>'{session,actual}' into prior from catalog_entry where connection=l.id and kind='draft'
    and source=coalesce(s->>'amends',s->>'id') and accepted is not null and body->'plan'=p;
  return not exists(
    select x from jsonb_array_elements(s->'actual') x where x->>'author' is distinct from p->>'client'
    except all select x from jsonb_array_elements(prior) x
  );
end $$;

create function catalog_share(p_owner uuid, p_kind text, p_do text, p_input jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid(); l catalog_connection; e catalog_entry; v uuid; peer text;
  k text; target text; payload jsonb; candidate jsonb; projected jsonb;
  links jsonb; choices jsonb:='[]'; code_out uuid;
  denied constant jsonb:='{"ok":false}';
begin
  if me is null or me is distinct from p_owner then raise insufficient_privilege; end if;
  if p_kind not in ('coach','parent') or catalog_account(me) is null or octet_length(p_input::text)>500000 then
    return denied;
  end if;
  if p_do='invite' then
    delete from catalog_connection where viewer=me and kind=p_kind and client is null;
    insert into catalog_connection(viewer,kind) values(me,p_kind) returning code into code_out;
  elsif p_do in ('check','connect') then
    select * into l from catalog_connection where code=(p_input->>'code')::uuid and
      expires>clock_timestamp() and viewer<>me and client is null and kind=p_kind for update;
    if not found then return denied; end if;
    peer:=catalog_account(l.viewer);
    if peer is null then return denied; end if;
    if p_do='check' then return jsonb_build_object('ok',true,'peer',peer); end if;
    if peer is distinct from p_input->>'peer' then return denied; end if;
    update catalog_connection set client=me,connected=now(),code=null where id=l.id;
  elsif p_do<>'list' then
    select * into l from catalog_connection where id=(p_input->>'link')::uuid and kind=p_kind
      and me in (viewer,client) and client is not null and ended is null for update;
    if not found then return denied; end if;
    v:=case when me=l.client then l.viewer else l.client end;
    peer:=catalog_account(v);
    if p_do='disconnect' then
      delete from catalog_entry where connection=l.id;
      update catalog_connection set ended=now(),permission=null,until_at=null,session_key=null where id=l.id;
    elsif p_do in ('stop','withdraw') then
      if p_do='stop' then
        if l.client<>me then return denied; end if;
        update catalog_connection set permission=null,until_at=null,session_key=null where id=l.id;
      else
        delete from catalog_entry where connection=l.id and id=(p_input->>'id')::uuid returning * into e;
        if not found then return denied; end if;
        if e.id=l.permission or (e.kind='draft' and e.source=l.session_key) then
          update catalog_connection set permission=null,until_at=null,session_key=null where id=l.id;
        end if;
      end if;
    elsif peer is null or peer is distinct from p_input->>'peer' then return denied;
    elsif p_kind='coach' and p_do in ('permit','accept') and me=l.client then
      select * into e from catalog_entry where connection=l.id and id=(p_input->>'id')::uuid
        and revision=(p_input->>'revision')::uuid for update;
      if not found then return denied; end if;
      if p_do='permit' and e.kind='plan' then
        update catalog_connection set permission=e.id,until_at=now()+interval '8 hours',session_key=null where id=l.id;
      elsif p_do='accept' and e.kind in ('plan','draft') then
        update catalog_entry set accepted=coalesce(accepted,now()) where id=e.id;
        if e.kind='draft' and e.source=l.session_key then
          update catalog_connection set permission=null,until_at=null,session_key=null where id=l.id;
        end if;
      else return denied; end if;
    elsif p_kind='parent' and p_do='health' and me=l.client then
      if (jsonb_array_length(p_input->'records') between 1 and 100) is not true then return denied; end if;
      perform 1 from item where owner_id=me and entity_type='health_consent' for update;
      for candidate in select x from jsonb_array_elements(p_input->'records') x order by x->>'id' loop
        perform 1 from item where owner_id=me and id=(candidate->>'id')::uuid for update;
        select summary into projected from catalog_health(me) where record_id=(candidate->>'id')::uuid;
        if projected is null or projected is distinct from candidate->'body' then raise no_data_found; end if;
        insert into catalog_entry(connection,kind,source,health_id) values(l.id,'health',candidate->>'id',(candidate->>'id')::uuid)
          on conflict(connection,kind,source) do nothing;
      end loop;
    elsif p_kind='coach' and p_do='publish' then
      k:=p_input->>'kind'; payload:=p_input->'body';
      if ((me=l.viewer and k in ('plan','draft')) or (me=l.client and k='log')) is not true
        or catalog_training(l,k,payload) is not true then return denied; end if;
      target:=case when k='plan' then payload#>>'{plan,id}' else payload#>>'{session,id}' end;
      insert into catalog_entry as old(connection,kind,source,body) values(l.id,k,target,payload)
        on conflict(connection,kind,source) do update set body=excluded.body,revision=gen_random_uuid(),sent=now()
          where k='draft' and old.accepted is null and old.revision=(p_input->>'revision')::uuid
            and old.body->'plan'=excluded.body->'plan';
      if not found then return denied; end if;
      if k='draft' then update catalog_connection set session_key=target where id=l.id; end if;
    else return denied; end if;
  end if;

  if p_kind='parent' then
    select coalesce(jsonb_agg(jsonb_build_object('id',record_id,'body',summary) order by (summary->>'at')::bigint desc),'[]')
      into choices from catalog_health(me);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'client',c.client=me,'peer',u.email,'ended',c.ended,'permission',
    case when c.until_at>now() then c.permission end,'until',c.until_at,'session',c.session_key,
    'entries',case when c.ended is null and u.email is not null then (
      select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'source',r.source,
        'body',coalesce(r.body,h.summary),'revision',r.revision,'accepted',r.accepted,'sent',r.sent) order by r.sent desc),'[]')
      from catalog_entry r left join catalog_health(c.client) h on r.health_id=h.record_id
      where r.connection=c.id and (r.kind<>'health' or h.summary is not null)
    ) else '[]'::jsonb end) order by c.ended desc nulls first,c.connected desc),'[]')
    into links from catalog_connection c
    cross join lateral (select catalog_account(case when c.client=me then c.viewer else c.client end) email) u
    where c.client is not null and c.kind=p_kind and me in (c.client,c.viewer);
  return jsonb_build_object('ok',true,'links',links,'choices',choices,'code',code_out);
exception when unique_violation or no_data_found or invalid_text_representation or check_violation or not_null_violation
  or invalid_parameter_value then return denied;
end $$;

revoke all on function catalog_account(uuid),catalog_health(uuid),catalog_unshare(),
  catalog_training(catalog_connection,text,jsonb),catalog_share(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function catalog_share(uuid,text,text,jsonb) to authenticated;
commit;
