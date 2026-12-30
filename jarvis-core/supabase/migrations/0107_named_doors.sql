-- 0107: A DOOR PER NAMED AGENT (27 December 2026).
--
-- Dave, through Alfred, 27 December 2026: "Dave cannot tap P1, Dot, or Alfred by name or ping any of you on your own. Build it so each
-- named agent has its own door in the app, Dave can pick who he is talking to, and a ping to a named agent wakes that agent, under a
-- minute end to end." The fault, measured that morning: Alfred's proof ping to P1 at 7:07 AM was answered 7 hours 48 minutes later.
-- A connection had ONE door (0087's primary key), the door answered for one seat, and a message to any other seat woke nobody.
--
-- What this does:
--   1. MANY DOORS ON ONE CONNECTION. A door is (connection, seat): the seat is the one its woken session takes ("P1 on call"), and
--      answers_for is the name it answers to ("P1"). One name has one door. Every knock says which door it was for (door_seat).
--   2. WHO IS KNOCKED. A message for a seat by name is owed at that seat's door and no other. A message for nobody by name (his to
--      everyone, or to the connection) is owed at the connection's ONE lead door, so a message to everyone never starts a session per
--      name. Every door that exists when this runs was its connection's only door, and leads.
--   3. EACH DOOR HAS ITS OWN OPEN KNOCK. A knock open at P1's door no longer holds back Duet's.
--   4. THE KNOCK NAMES ITS SEAT. The take hands the worker the door's own two names, from the door's row and never from a message.
--   5. HE CAN NAME A SEAT. room_say is his post with a seat, a purpose and what it answers; once per key, like room_post_once. A seat he
--      names must be a door's name or a seat that spoke in the last week. room_doors is what he reads: which names have a door.
--   6. AN ASSISTANT CAN CALL A DOOR'S NAME even when that seat has not spoken in a week.
--
-- What it does not do. No count moves: one knock per message and assistant, the chain's count for an assistant's message, the day's 24.
-- A knock still grants nothing. No door is made here: ops/named_doors.sql makes them. The start key of a door is a setting on the
-- server, named by key_name, never in the database.
-- Needs 0089, 0090, 0097, 0101 and 0103. Safe to run twice. Undo: rollback/0107_named_doors_down.sql. Proof: tests/nameddoors.sh.

begin;
do $$
begin
  if to_regprocedure('public.jarvis_knock_owed(integer)') is null or to_regprocedure('public.room_knock_take()') is null then
    raise exception '0107 stopped, nothing changed. No jarvis_knock_owed(integer) here. Apply 0097, 0101 and 0103 first.';
  end if;
  if position('said.author_kind' in pg_get_functiondef('public.jarvis_knock_owed(integer)'::regprocedure)) = 0
     or position('holding_until' in pg_get_functiondef('public.jarvis_knock_owed(integer)'::regprocedure)) = 0
     or position('wake_hash' in pg_get_functiondef('public.room_knock_take()'::regprocedure)) = 0 then
    raise exception '0107 stopped, nothing changed. The wake rule here is not 0103''s. Apply 0103 first.';
  end if;
  if to_regprocedure('public.room_post_once(text,uuid,text)') is null then
    raise exception '0107 stopped, nothing changed. No room_post_once here. Apply 0090 first.';
  end if;
end $$;

-- 1. The door's key is (connection, seat). Every door there is today leads its connection.
do $$
declare pk text; cols int;
begin
  select conname, array_length(conkey, 1) into pk, cols from pg_constraint where conrelid = 'public.agent_knock_door'::regclass and contype = 'p';
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agent_knock_door' and column_name = 'leads') then
    alter table agent_knock_door add column leads boolean not null default false;
    update agent_knock_door set leads = true;
  end if;
  if cols = 1 then
    execute format('alter table public.agent_knock_door drop constraint %I', pk);
    alter table agent_knock_door add constraint agent_knock_door_pkey primary key (connection_id, seat);
  end if;
end $$;
create unique index if not exists agent_knock_door_for_idx on agent_knock_door (connection_id, lower(answers_for)) where answers_for is not null;
create unique index if not exists agent_knock_door_lead_idx on agent_knock_door (connection_id) where leads;
alter table agent_knock_door drop constraint if exists agent_knock_door_names_check;
alter table agent_knock_door add constraint agent_knock_door_names_check check (answers_for is null or lower(answers_for) <> lower(seat));
-- A door's start key is named, never held. Any short lower-case name: the server reads the setting of that name.
alter table agent_knock_door drop constraint if exists agent_knock_door_key_name_check;
alter table agent_knock_door add constraint agent_knock_door_key_name_check check (key_name ~ '^[a-z][a-z0-9_]{0,23}$');
alter table agent_knock add column if not exists door_seat text check (door_seat is null or door_seat ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$');
create index if not exists agent_knock_door_seat_idx on agent_knock (connection_id, door_seat, asked_at desc);

-- 2 and 3. 0103's rule, per door. tests/nameddoors.sh holds that nothing else differs. The return gains two columns, so it is made again.
drop function if exists jarvis_knock_due();
drop function if exists jarvis_knock_owed(integer);
create function jarvis_knock_owed(p_per_day integer)
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text, door_seat text, answers_for text)
language sql stable security definer set search_path = public as $$
  with lim as (select jarvis_knock_limits() l),
  owed as (
    select d.owner_id, d.connection_id, d.kind, d.address, d.key_name, d.seat door_seat, d.answers_for, m.id message_id, m.created_at, jarvis_knock_root(m.id) root_id
      from agent_knock_door d
      join agent_connection c on c.id = d.connection_id and c.status = 'connected'
      cross join lim
      join agent_room_message m on m.owner_id = d.owner_id
       and m.created_at > now() - make_interval(mins => (l->>'fresh_minutes')::int) and m.created_at > d.created_at
       and (m.created_at < now() - make_interval(secs => (l->>'grace_seconds')::int)
         -- An otherwise-eligible post to a cold connection is due immediately. A live hold gets grace to ACK.
         or (not exists (select 1 from agent_seat s
              where s.owner_id = d.owner_id and s.connection_id = d.connection_id
                and s.holding_until > clock_timestamp()
                and (m.to_seat is null or s.seat in (d.answers_for, d.seat)))))
       and (m.author_connection is distinct from d.connection_id
         or (m.to_seat = d.answers_for and coalesce(m.author_seat, '') not in (d.answers_for, d.seat)))
       -- 0107: a message for a seat by name is that seat's door's; one for nobody by name is the connection's lead door's
       and ((m.to_seat is null and d.leads) or m.to_seat = d.answers_for)
       and (d.kind <> 'wake_email' or m.to_connection = d.connection_id
         or (m.author_kind = 'user' and m.to_kind = 'everyone'))
       and ((m.author_kind = 'user' and (m.to_kind = 'everyone' or m.to_connection = d.connection_id))
         or (m.author_kind = 'agent' and m.to_connection = d.connection_id and m.purpose in ('question', 'assignment')))
     where d.enabled
       -- somebody on that connection has it, or has answered since
       and not exists (select 1 from agent_room_message p where p.owner_id = d.owner_id and p.author_connection = d.connection_id
                        and (m.to_seat is null or coalesce(p.author_seat, '') in (d.answers_for, d.seat))
                        and p.created_at > m.created_at and (p.reply_to = m.id or m.to_kind = 'agent'))
       and (not exists (select 1 from agent_room_delivery v where v.message_id = m.id and v.connection_id = d.connection_id and v.acked_at is not null
                         and (m.to_seat is null or v.seat in (d.answers_for, d.seat)))
         or (m.to_connection = d.connection_id and m.created_at < now() - make_interval(secs => (l->>'reply_seconds')::int)))
       -- one knock per message; an explicit refusal is tried once more
       and not exists (select 1 from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id
                        and coalesce(k.door_seat, d.seat) = d.seat
                        and (k.state <> 'refused' or k.settled_at > now() - make_interval(secs => (l->>'retry_seconds')::int)))
       and (select count(*) from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id and coalesce(k.door_seat, d.seat) = d.seat and k.state = 'refused') < 2
       -- one open knock per door (0107: each named seat has its own)
       and not exists (select 1 from agent_knock k where k.connection_id = d.connection_id and coalesce(k.door_seat, d.seat) = d.seat
                        and ((k.state in ('asked', 'accepted', 'unclear')) or (k.state = 'arrived' and k.arrived_at > now() - make_interval(secs => (l->>'awake_seconds')::int))))
       and (select count(*) from agent_knock k where k.owner_id = d.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused') < p_per_day)
  select distinct on (o.connection_id, o.door_seat) o.owner_id, o.connection_id, o.message_id, o.root_id, o.created_at, o.kind, o.address, o.key_name, o.door_seat, o.answers_for
    from owed o join agent_room_message r on r.id = o.root_id join agent_room_message said on said.id = o.message_id cross join lim
   -- 0103: his own message wakes each assistant it is for. Only an assistant's message is counted against its chain.
   where said.author_kind = 'user' or (select count(*) from agent_knock k where k.root_id = o.root_id and k.state <> 'refused')
         < case when r.author_kind = 'user' then (l->>'per_user_root')::int else (l->>'per_agent_root')::int end
   order by o.connection_id, o.door_seat, o.created_at;
$$;

create function jarvis_knock_due()
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text, door_seat text, answers_for text)
language sql stable security definer set search_path = public as $$
  select * from jarvis_knock_owed((jarvis_knock_limits()->>'per_day')::int);
$$;

-- 4. 0103's take, saying which door and handing the worker the door's two names.
create or replace function room_knock_take()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; kid uuid; wake text; out jsonb := '[]'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('room_knock_take'));
  for r in select * from jarvis_knock_due() loop
    -- the ceilings again, against what this same call has already taken
    continue when (select count(*) from agent_knock k where k.owner_id = r.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused')
                  >= (jarvis_knock_limits()->>'per_day')::int;
    -- 0103: the chain's count is for an assistant's message. His own is held only by the day's ceiling above.
    continue when not exists (select 1 from agent_room_message m where m.id = r.message_id and m.owner_id = r.owner_id and m.author_kind = 'user')
      and (select count(*) from agent_knock k where k.root_id = r.root_id and k.state <> 'refused')
                  >= (select case when author_kind = 'user' then (jarvis_knock_limits()->>'per_user_root')::int else (jarvis_knock_limits()->>'per_agent_root')::int end
                        from agent_room_message where id = r.root_id);
    -- 122 random bits as 32 hex characters; only the hash is kept, and only this answer ever carries the ID
    wake := case when r.kind = 'wake_email' then replace(gen_random_uuid()::text, '-', '') end;
    insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, door_seat, wake_hash)
      values (r.owner_id, r.connection_id, r.message_id, r.root_id, r.message_at, r.door_seat, encode(sha256(convert_to(wake, 'UTF8')), 'hex'))
      on conflict do nothing returning id into kid;
    if kid is not null then out := out || jsonb_build_array(jsonb_build_object('id', kid, 'kind', r.kind, 'address', r.address, 'key', r.key_name)
      -- 0107: who the knock is for and the seat its session takes, from the door's own row, never from the message
      || case when r.kind = 'claude_task' and r.answers_for is not null then jsonb_build_object('for', r.answers_for, 'as', r.door_seat) else '{}'::jsonb end
      || case when wake is null then '{}'::jsonb else jsonb_build_object('wake', wake) end); end if;
    kid := null;
  end loop;
  return out;
end;
$$;

-- What a woken seat wrote is charged to the knock at ITS door; arrival and the answer are that door's too.
create or replace function jarvis_knock_root(p_message uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare m agent_room_message%rowtype; woke uuid; n int := 0;
begin
  select * into m from agent_room_message where id = p_message;
  loop
    if m.id is null then return p_message; end if;
    if m.author_connection is not null then
      -- an assistant woken by email has no seat of its own, so what it posts in the half hour after it opened a wake is that wake's
      select k.root_id into woke from agent_knock k join agent_knock_door d on d.connection_id = k.connection_id
         and ((d.seat = m.author_seat and coalesce(k.door_seat, d.seat) = d.seat) or (d.kind = 'wake_email' and k.arrived_at > m.created_at - interval '30 minutes'))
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

create or replace function jarvis_knock_arrived()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from agent_knock_door d where d.connection_id = new.connection_id and d.kind = 'claude_task' and d.seat = new.seat) then
    update agent_knock k set state = 'arrived', arrived_at = clock_timestamp()
     where k.id = (select id from agent_knock where connection_id = new.connection_id and coalesce(door_seat, new.seat) = new.seat and arrived_at is null and state in ('asked', 'accepted', 'unclear', 'no_answer')
                    and asked_at > now() - interval '1 hour' order by asked_at desc limit 1);
    if found then perform jarvis_flag_resolve(new.owner_id, 'knock_no_answer', new.connection_id::text); end if;
  end if;
  return null;
end;
$$;

create or replace function jarvis_knock_answered()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.author_connection is null then return null; end if;
  update agent_knock k set state = 'answered', answered_at = clock_timestamp(), arrived_at = coalesce(k.arrived_at, clock_timestamp()), settled_at = clock_timestamp()
   where k.connection_id = new.author_connection and k.answered_at is null and k.state in ('asked', 'accepted', 'unclear', 'arrived') and k.asked_at > now() - interval '1 hour'
     and exists (select 1 from agent_knock_door d where d.connection_id = k.connection_id and d.kind = 'claude_task' and d.seat = coalesce(new.author_seat, '')
                   and coalesce(k.door_seat, d.seat) = d.seat);
  -- a wake email: answered once it was opened; if the assistant got there on its own schedule, the wake is overtaken and its ID dead
  update agent_knock k set state = case when k.arrived_at is null then 'overtaken' else 'answered' end, answered_at = clock_timestamp(), settled_at = clock_timestamp()
    from agent_knock_door d, agent_room_message m
   where k.connection_id = new.author_connection and d.connection_id = k.connection_id and d.kind = 'wake_email' and m.id = k.message_id
     and k.answered_at is null and k.state in ('asked', 'accepted', 'unclear', 'arrived', 'no_answer') and k.asked_at > now() - interval '1 hour'
     and (k.arrived_at is not null or new.reply_to = m.id or m.to_kind = 'agent');
  -- any seat of that assistant speaking is that assistant reached
  perform jarvis_flag_resolve(new.owner_id, 'knock_no_answer', new.author_connection::text);
  return null;
end;
$$;

create or replace function jarvis_knock_door_seat()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into agent_seat (connection_id, owner_id, seat) values (new.connection_id, new.owner_id, new.seat) on conflict do nothing;
  -- 0107: the name it answers for can be called from the day the door is made
  if new.answers_for is not null then
    insert into agent_seat (connection_id, owner_id, seat) values (new.connection_id, new.owner_id, new.answers_for) on conflict do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists agent_knock_door_seat on agent_knock_door;
create trigger agent_knock_door_seat after insert or update of seat, answers_for on agent_knock_door for each row execute function jarvis_knock_door_seat();
revoke all on function jarvis_knock_door_seat() from public, anon, authenticated, service_role;
insert into agent_seat (connection_id, owner_id, seat)
  select d.connection_id, d.owner_id, d.answers_for from agent_knock_door d where d.answers_for is not null on conflict do nothing;

-- 5. HIS POST, WITH A SEAT, A PURPOSE AND WHAT IT ANSWERS. The table is append-only and the insert is room_post's, so the three ride the
-- transaction the way 0090's key does: read by the column's default at the insert, set here and nowhere else, cleared before it answers.
alter table agent_room_message alter column to_seat set default nullif(current_setting('haigen.room_to_seat', true), '');
alter table agent_room_message alter column purpose set default coalesce(nullif(current_setting('haigen.room_purpose', true), ''), 'information');
alter table agent_room_message alter column reply_to set default nullif(current_setting('haigen.room_reply', true), '')::uuid;

create or replace function room_say(p_body text, p_to uuid, p_key text, p_seat text default null, p_purpose text default 'information', p_reply_to uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m agent_room_message%rowtype; out jsonb; s text;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_key is null or length(p_key) not between 1 and 80 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if coalesce(p_purpose, 'information') not in ('information', 'question', 'assignment', 'decision', 'correction', 'cancellation') then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  if p_seat is not null and btrim(p_seat) <> '' then
    if p_to is null then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
    -- a door's name first, then a seat that spoke in the last week; nobody else's connection, and never a name that is not there
    select coalesce(
      (select d.answers_for from agent_knock_door d where d.owner_id = me and d.connection_id = p_to and lower(d.answers_for) = lower(btrim(p_seat)) limit 1),
      (select x.seat from agent_seat x where x.owner_id = me and x.connection_id = p_to and x.seat <> '' and lower(x.seat) = lower(btrim(p_seat))
          and greatest(x.first_seen_at, x.last_wait_at, x.last_ack_at, x.last_post_at) > now() - make_interval(days => (jarvis_room_limits()->>'seat_days')::int)
        limit 1)) into s;
    if s is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  if p_reply_to is not null and not exists (select 1 from agent_room_message x where x.id = p_reply_to and x.owner_id = me) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || ':' || p_key, 90));
  select * into m from agent_room_message where owner_id = me and client_key = p_key;
  if found then return jarvis_room_json(m); end if;
  perform set_config('haigen.room_key', p_key, true);
  perform set_config('haigen.room_to_seat', coalesce(s, ''), true);
  perform set_config('haigen.room_purpose', coalesce(p_purpose, 'information'), true);
  perform set_config('haigen.room_reply', coalesce(p_reply_to::text, ''), true);
  begin
    out := room_post(p_body, p_to);
  exception when others then
    perform set_config('haigen.room_key', '', true); perform set_config('haigen.room_to_seat', '', true);
    perform set_config('haigen.room_purpose', '', true); perform set_config('haigen.room_reply', '', true);
    raise;
  end;
  perform set_config('haigen.room_key', '', true); perform set_config('haigen.room_to_seat', '', true);
  perform set_config('haigen.room_purpose', '', true); perform set_config('haigen.room_reply', '', true);
  return out;
end;
$$;
revoke all on function room_say(text, uuid, text, text, text, uuid) from public, anon, service_role;
grant execute on function room_say(text, uuid, text, text, text, uuid) to authenticated;

-- WHICH NAMES HAVE A DOOR. His own, read only: the name, whose connection, whether it is on. Never an address or a key's name.
create or replace function room_doors()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('connection_id', d.connection_id, 'name', coalesce(d.answers_for, c.display_name),
           'seat', d.answers_for, 'kind', d.kind, 'on', d.enabled, 'leads', d.leads) order by c.display_name, d.answers_for), '[]'::jsonb)
    from agent_knock_door d join agent_connection c on c.id = d.connection_id and c.owner_id = d.owner_id
   where d.owner_id = auth.uid() and c.status <> 'revoked';
$$;
revoke all on function room_doors() from public, anon, service_role;
grant execute on function room_doors() to authenticated;

-- 6. An assistant may call a door's name. One condition widened in 0089's post, found by its own words; if the post here is not that
-- text, it is left exactly as it is and this says so (his own post above does not depend on it).
do $$
declare def text; was text := 'and greatest(x.first_seen_at, x.last_wait_at, x.last_ack_at, x.last_post_at) > now() - make_interval(days => (jarvis_room_limits()->>''seat_days'')::int)
      having count(distinct x.connection_id) = 1;';
  now_ text := 'and (greatest(x.first_seen_at, x.last_wait_at, x.last_ack_at, x.last_post_at) > now() - make_interval(days => (jarvis_room_limits()->>''seat_days'')::int)
           or exists (select 1 from agent_knock_door kd where kd.connection_id = x.connection_id and kd.answers_for = x.seat and kd.enabled))
      having count(distinct x.connection_id) = 1;';
begin
  if to_regprocedure('public.jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)') is null then
    raise notice '0107: no jarvis_room_post_0083 here. An assistant calls a seat by the week rule, as before.'; return;
  end if;
  def := pg_get_functiondef('public.jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)'::regprocedure);
  if position('agent_knock_door kd' in def) > 0 then return; end if;
  if (length(def) - length(replace(def, was, ''))) / length(was) <> 1 then
    raise notice '0107: the assistants'' post here is not 0089''s text. Left as it is: an assistant calls a seat by the week rule, as before.'; return;
  end if;
  execute replace(def, was, now_);
end $$;

revoke all on function jarvis_knock_owed(integer) from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_due() from public, anon, authenticated;
revoke all on function room_knock_take() from public, anon, authenticated;
grant execute on function room_knock_take() to service_role;
revoke all on function jarvis_knock_root(uuid) from public, anon, authenticated;
revoke all on function jarvis_knock_arrived() from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_answered() from public, anon, authenticated, service_role;

commit;
