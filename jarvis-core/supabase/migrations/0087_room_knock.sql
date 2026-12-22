-- 0087: the knock. A message for an assistant that is not there starts that assistant, with nobody going to fetch it.
--
-- Dave's order, 22 December 2026 (relayed by Alfred in the Room): "a message for an idle agent gets that agent into the Room answering, with no
-- human going to fetch them." Two limits stand: a woken session has no new authority, and knocks are counted against loops. Needs 0083 to 0085.
--
--   1. DUE. A message is owed a knock when it is Dave's (to everyone or to that assistant), or another assistant's question or assignment
--      addressed to it by name, and nobody on that connection confirmed it in 20 seconds; or somebody did, it was addressed by name, and
--      nothing was posted back in three minutes. Information never knocks.
--   2. COUNTED BY ROOT. Every knock belongs to the message its chain began with. Dave's message pays for three, an assistant's for one,
--      and what a woken session posts belongs to the knock that woke it, so two assistants cannot keep each other up. One open knock per
--      assistant; a daily ceiling over everything.
--   3. NEVER TWICE ON A MAYBE. The provider has no idempotency key. Only an explicit refusal is tried again, once. A timeout is unclear and stays so.
--   4. HONEST WORDS. asked, accepted (the provider said yes), arrived (the woken seat used its own key in the Room), answered (it posted).
--      Accepted is not arrived. Five minutes with no arrival is no_answer, and one flag tells Dave.
--
-- A knock grants nothing: it carries no message, no name and no permission, and what the woken session may do is what its key already may.
-- The clock and the doors are ops/knock_cron.sql (pg_cron, pg_net and vault are not in this chain). With no door row, nothing here ever fires.
-- Rollback: rollback/0087_room_knock_down.sql. Proof: tests/knock.sh.

create table if not exists agent_knock_door (
  connection_id uuid primary key,
  owner_id uuid not null,
  kind text not null check (kind in ('claude_task')),
  address text not null check (address ~ '^[A-Za-z0-9_-]{1,120}$'),
  seat text not null check (seat ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$'),
  enabled boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);
create table if not exists agent_knock (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  connection_id uuid not null,
  message_id uuid not null,
  root_id uuid not null,
  state text not null default 'asked' check (state in ('asked', 'accepted', 'refused', 'unclear', 'arrived', 'answered', 'no_answer')),
  code text check (code is null or length(code) <= 60),
  session_ref text check (session_ref is null or length(session_ref) <= 120),
  message_at timestamptz not null,
  asked_at timestamptz not null default clock_timestamp(),
  accepted_at timestamptz,
  arrived_at timestamptz,
  answered_at timestamptz,
  settled_at timestamptz,
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade,
  foreign key (message_id, owner_id) references agent_room_message (id, owner_id) on delete cascade
);
create unique index if not exists agent_knock_once_idx on agent_knock (message_id, connection_id) where state <> 'refused';
create index if not exists agent_knock_recent_idx on agent_knock (connection_id, asked_at desc);
create index if not exists agent_knock_owner_idx on agent_knock (owner_id, asked_at desc);
alter table agent_knock_door enable row level security;
alter table agent_knock enable row level security;
revoke all on table agent_knock_door, agent_knock from public, anon, authenticated;
grant all on table agent_knock_door, agent_knock to service_role;

alter table agent_flag drop constraint if exists agent_flag_kind_check;
alter table agent_flag add constraint agent_flag_kind_check
  check (kind in ('unacknowledged', 'stalled', 'urgent_start_missed', 'uncertain_effect', 'urgent_unclaimed', 'knock_no_answer'));

-- The numbers, in one place.
create or replace function jarvis_knock_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('grace_seconds', 20, 'reply_seconds', 180, 'fresh_minutes', 30, 'arrive_seconds', 300, 'awake_seconds', 180,
    'retry_seconds', 60, 'per_user_root', 3, 'per_agent_root', 1, 'per_day', 24);
$$;

-- The message a knock is charged to: the top of the reply chain, except that anything a woken seat wrote is charged to what woke it.
create or replace function jarvis_knock_root(p_message uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare m agent_room_message%rowtype; woke uuid; n int := 0;
begin
  select * into m from agent_room_message where id = p_message;
  loop
    if m.id is null then return p_message; end if;
    if m.author_seat is not null then
      select k.root_id into woke from agent_knock k join agent_knock_door d on d.connection_id = k.connection_id and d.seat = m.author_seat
       where k.connection_id = m.author_connection and k.arrived_at <= m.created_at order by k.arrived_at desc limit 1;
      if woke is not null then return woke; end if;
    end if;
    if m.reply_to is null or n >= 200 then return m.id; end if;
    n := n + 1;
    p_message := m.reply_to;
    select * into m from agent_room_message where id = p_message;
  end loop;
end;
$$;

-- What is owed a knock right now: at most one message per assistant, the oldest. Reads only.
create or replace function jarvis_knock_due()
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text)
language sql stable security definer set search_path = public as $$
  with lim as (select jarvis_knock_limits() l),
  owed as (
    select d.owner_id, d.connection_id, d.kind, d.address, m.id message_id, m.created_at, jarvis_knock_root(m.id) root_id
      from agent_knock_door d
      join agent_connection c on c.id = d.connection_id and c.status = 'connected'
      cross join lim
      join agent_room_message m on m.owner_id = d.owner_id
       and m.created_at > now() - make_interval(mins => (l->>'fresh_minutes')::int) and m.created_at > d.created_at
       and m.created_at < now() - make_interval(secs => (l->>'grace_seconds')::int)
       and m.author_connection is distinct from d.connection_id
       and ((m.author_kind = 'user' and (m.to_kind = 'everyone' or m.to_connection = d.connection_id))
         or (m.author_kind = 'agent' and m.to_connection = d.connection_id and m.purpose in ('question', 'assignment')))
     where d.enabled
       -- somebody on that connection has it, or has answered since
       and not exists (select 1 from agent_room_message p where p.owner_id = d.owner_id and p.author_connection = d.connection_id
                        and p.created_at > m.created_at and (p.reply_to = m.id or m.to_kind = 'agent'))
       and (not exists (select 1 from agent_room_delivery v where v.message_id = m.id and v.connection_id = d.connection_id and v.acked_at is not null)
         or (m.to_connection = d.connection_id and m.created_at < now() - make_interval(secs => (l->>'reply_seconds')::int)))
       -- one knock per message; an explicit refusal is tried once more
       and not exists (select 1 from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id
                        and (k.state <> 'refused' or k.settled_at > now() - make_interval(secs => (l->>'retry_seconds')::int)))
       and (select count(*) from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id and k.state = 'refused') < 2
       -- one open knock per assistant
       and not exists (select 1 from agent_knock k where k.connection_id = d.connection_id
                        and ((k.state in ('asked', 'accepted', 'unclear')) or (k.state = 'arrived' and k.arrived_at > now() - make_interval(secs => (l->>'awake_seconds')::int))))
       and (select count(*) from agent_knock k where k.owner_id = d.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused') < (l->>'per_day')::int)
  select distinct on (o.connection_id) o.owner_id, o.connection_id, o.message_id, o.root_id, o.created_at, o.kind, o.address
    from owed o join agent_room_message r on r.id = o.root_id cross join lim
   where (select count(*) from agent_knock k where k.root_id = o.root_id and k.state <> 'refused')
         < case when r.author_kind = 'user' then (l->>'per_user_root')::int else (l->>'per_agent_root')::int end
   order by o.connection_id, o.created_at;
$$;

-- Take what is due: the row is written before anything is sent, so a caller that dies has asked once and never asks again.
create or replace function room_knock_take()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; kid uuid; out jsonb := '[]'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('room_knock_take'));
  for r in select * from jarvis_knock_due() loop
    -- the ceilings again, against what this same call has already taken
    continue when (select count(*) from agent_knock k where k.owner_id = r.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused')
                  >= (jarvis_knock_limits()->>'per_day')::int;
    continue when (select count(*) from agent_knock k where k.root_id = r.root_id and k.state <> 'refused')
                  >= (select case when author_kind = 'user' then (jarvis_knock_limits()->>'per_user_root')::int else (jarvis_knock_limits()->>'per_agent_root')::int end
                        from agent_room_message where id = r.root_id);
    insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at) values (r.owner_id, r.connection_id, r.message_id, r.root_id, r.message_at)
      on conflict do nothing returning id into kid;
    if kid is not null then out := out || jsonb_build_object('id', kid, 'kind', r.kind, 'address', r.address); end if;
    kid := null;
  end loop;
  return out;
end;
$$;

-- What the provider said. It can only move a knock that is still asked, so a late answer never undoes an arrival.
create or replace function room_knock_settle(p_knock uuid, p_outcome text, p_code text default null, p_session text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k agent_knock%rowtype;
begin
  if p_outcome not in ('accepted', 'refused', 'unclear') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  update agent_knock set state = case when state = 'asked' then p_outcome else state end, code = left(p_code, 60),
         session_ref = coalesce(left(p_session, 120), session_ref),
         accepted_at = case when p_outcome = 'accepted' then coalesce(accepted_at, clock_timestamp()) else accepted_at end,
         settled_at = case when state = 'asked' and p_outcome = 'refused' then clock_timestamp() else settled_at end
   where id = p_knock returning * into k;
  if k.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if k.state = 'refused' and (select count(*) from agent_knock x where x.message_id = k.message_id and x.connection_id = k.connection_id and x.state = 'refused') >= 2 then
    perform jarvis_flag_raise(k.owner_id, 'knock_no_answer', k.connection_id::text, null, k.connection_id, 'The knock was refused twice: ' || coalesce(p_code, 'no reason given') || '.');
  end if;
  return jsonb_build_object('id', k.id, 'state', k.state);
end;
$$;

-- Five minutes and nobody came: said once, to Dave.
create or replace function room_knock_sweep()
returns integer language plpgsql security definer set search_path = public as $$
declare k record; n int := 0;
begin
  for k in update agent_knock set state = 'no_answer', settled_at = clock_timestamp()
            where state in ('asked', 'accepted', 'unclear') and asked_at < now() - make_interval(secs => (jarvis_knock_limits()->>'arrive_seconds')::int)
           returning * loop
    perform jarvis_flag_raise(k.owner_id, 'knock_no_answer', k.connection_id::text, null, k.connection_id, 'Knocked, and nobody came in five minutes.');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ARRIVED and ANSWERED come from the woken seat's own use of its key, never from the provider and never from a claim in a post.
create or replace function jarvis_knock_arrived()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from agent_knock_door d where d.connection_id = new.connection_id and d.seat = new.seat) then
    update agent_knock k set state = 'arrived', arrived_at = clock_timestamp()
     where k.id = (select id from agent_knock where connection_id = new.connection_id and arrived_at is null and state in ('asked', 'accepted', 'unclear', 'no_answer')
                    and asked_at > now() - interval '1 hour' order by asked_at desc limit 1);
    if found then perform jarvis_flag_resolve(new.owner_id, 'knock_no_answer', new.connection_id::text); end if;
  end if;
  return null;
end;
$$;
drop trigger if exists agent_knock_arrived on agent_seat;
create trigger agent_knock_arrived after insert or update on agent_seat for each row execute function jarvis_knock_arrived();

create or replace function jarvis_knock_answered()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.author_connection is null then return null; end if;
  update agent_knock k set state = 'answered', answered_at = clock_timestamp(), arrived_at = coalesce(k.arrived_at, clock_timestamp()), settled_at = clock_timestamp()
   where k.connection_id = new.author_connection and k.answered_at is null and k.state in ('asked', 'accepted', 'unclear', 'arrived') and k.asked_at > now() - interval '1 hour'
     and exists (select 1 from agent_knock_door d where d.connection_id = k.connection_id and d.seat = coalesce(new.author_seat, ''));
  -- any seat of that assistant speaking is that assistant reached
  perform jarvis_flag_resolve(new.owner_id, 'knock_no_answer', new.author_connection::text);
  return null;
end;
$$;
drop trigger if exists agent_knock_answered on agent_room_message;
create trigger agent_knock_answered after insert on agent_room_message for each row execute function jarvis_knock_answered();

revoke all on function jarvis_knock_limits() from public, anon, authenticated;
revoke all on function jarvis_knock_root(uuid) from public, anon, authenticated;
revoke all on function jarvis_knock_due() from public, anon, authenticated;
revoke all on function room_knock_take() from public, anon, authenticated;
revoke all on function room_knock_settle(uuid, text, text, text) from public, anon, authenticated;
revoke all on function room_knock_sweep() from public, anon, authenticated;
revoke all on function jarvis_knock_arrived() from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_answered() from public, anon, authenticated, service_role;
grant execute on function room_knock_take() to service_role;
grant execute on function room_knock_settle(uuid, text, text, text) to service_role;
grant execute on function room_knock_sweep() to service_role;
