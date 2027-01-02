-- 0110: THE KNOCK, FOR EVERYONE (builder D, 29 December 2026).
--
-- Dave, 28 December 2026: "I want every single one of these items with builders." The ping system, finished for everyone: doors and wakes
-- for Dot, Alfred and Astra by name, and a proof every night that each answers inside a minute. Three seats had no door that could start
-- them (docs/catalog/PING-STATE.md): Dot (mail, no sender), Alfred (a machine at home on a loop), Astra (no connection). And the nightly
-- proof itself, a question posted to everyone that leads with "@Duet", knocked nobody: an assistant's message is owed a knock only when
-- it is addressed to a connection.
--
-- What this does:
--   1. TWO MORE KINDS OF DOOR. `webhook`: the worker posts the knock sentence to an HTTPS address held on the server (never here; the
--      door holds only the NAME its two settings are read under). `poll`: nothing is sent; the machine asks "is a knock waiting for me"
--      (continuity_knock_wait, the gateway's knock.wait) and the server writes down when it was picked up. A poll door says how long its
--      loop is (look_seconds), and a knock at it is not called unanswered until that long past the usual five minutes.
--   2. A MESSAGE TO EVERYONE THAT LEADS WITH @NAME IS THAT NAME'S (jarvis_room_called). It is owed at that name's door, as a message
--      addressed to the name is, and on that connection it takes the place of the lead door's knock: no more knocks than before. An
--      assistant's question or assignment that leads with a name is owed there too, counted against its chain as it always was.
--   3. THE TAKE SAYS MORE TO THE WORKER, FROM THE DOOR AND THE MESSAGE'S KIND, NEVER ITS WORDS: the door's two names for every kind of
--      door, `ask` when the message is a question, `proof` when it is the nightly proof's own.
--   4. A PROOF KNOCK IS ONE OF THE DAY'S 24, COUNTED AND HELD LIKE ANY OTHER (the standing rule: "The ceiling is his loop limit: never
--      raise it in code." A kind of knock outside the count would be a 25th). The message and its knock are only MARKED as the proof's
--      (agent_room_message.proof, agent_knock.proof; no door of his or an assistant's can set it), so the worker and the nightly proof
--      can tell which they are. The watch that says "No Wakes Left Today" counts every knock; a held proof alone does not raise it in
--      the night, because the proof's own board says so (0111, `held`).
--   5. WHICH DOORS CAN WORK IS SAID, NEVER GUESSED. The worker tells the database which setting NAMES it holds (room_knock_setup: names
--      and yes or no, never a value); room_doors answers `ready` for each door. Unknown stays unknown.
--
-- What it does not do. The ceiling, the chain's counts, the 20 seconds of grace and the one open knock a door did not move. A knock
-- still grants nothing and is nobody's approval. No door is made here (ops/named_doors.sql, ops/knock_doors_more.sql). Nothing here
-- confirms a message for a seat.
-- Needs 0097, 0101, 0103 and 0107. Safe to run twice. Undo: rollback/0110_knock_for_everyone_down.sql. Proof: tests/knockforall.sh.

begin;
do $$
begin
  if to_regprocedure('public.jarvis_knock_owed(integer)') is null or to_regprocedure('public.room_doors()') is null
     or to_regprocedure('public.room_knock_held_watch()') is null then
    raise exception '0110 stopped, nothing changed. No named doors here. Apply 0097, 0101, 0103 and 0107 first.';
  end if;
  if position('d.leads' in pg_get_functiondef('public.jarvis_knock_owed(integer)'::regprocedure)) = 0 then
    raise exception '0110 stopped, nothing changed. The wake rule here is not 0107''s. Apply 0107 first.';
  end if;
end $$;

-- 1. The kinds of door, and a poll door's loop.
alter table agent_knock_door drop constraint if exists agent_knock_door_kind_check;
alter table agent_knock_door add constraint agent_knock_door_kind_check check (kind in ('claude_task', 'wake_email', 'webhook', 'poll'));
alter table agent_knock_door add column if not exists look_seconds integer check (look_seconds is null or look_seconds between 5 and 3600);
-- 4. Only the server's own proof writes this. It is on no insert an app or an assistant can reach.
alter table agent_room_message add column if not exists proof boolean not null default false;
alter table agent_knock add column if not exists proof boolean not null default false;
alter table agent_knock add column if not exists picked_at timestamptz;

-- 2. WHO A MESSAGE CALLS BY ITS FIRST WORD. One door or nobody: the longest name that fits, and two doors under one name is nobody.
-- A door's own name first; the connection's name calls its lead door. Read from the doors, never from a list.
create or replace function jarvis_room_called(p_owner uuid, p_body text)
returns table (connection_id uuid, door_seat text, name text)
language sql stable security definer set search_path = public as $$
  with b as (select ltrim(coalesce(p_body, '')) t),
  hit as (
    select d.connection_id, d.seat door_seat, case when lower(n.name) = lower(d.answers_for) then d.answers_for end seat_name, length(n.name) len
      from b cross join agent_knock_door d
      join agent_connection c on c.id = d.connection_id and c.owner_id = d.owner_id and c.status = 'connected'
      cross join lateral (select d.answers_for as name where d.answers_for is not null
                          union all select c.display_name where d.leads) n
     where d.owner_id = p_owner and d.enabled and left(b.t, 1) = '@'
       and lower(substr(b.t, 2, length(n.name))) = lower(n.name)
       and substr(b.t, 2 + length(n.name), 1) !~ '[A-Za-z0-9_-]')
  select h.connection_id, h.door_seat, h.seat_name
    from hit h
   where h.len = (select max(x.len) from hit x)
     and (select count(distinct (x.connection_id, x.door_seat)) from hit x where x.len = (select max(y.len) from hit y)) = 1
   order by h.seat_name nulls last limit 1;
$$;
revoke all on function jarvis_room_called(uuid, text) from public, anon, authenticated, service_role;

-- 2 and 4. 0107's rule with the called door and the proof. tests/knockforall.sh holds that nothing else differs. Two columns more.
drop function if exists jarvis_knock_due();
drop function if exists jarvis_knock_owed(integer);
create function jarvis_knock_owed(p_per_day integer)
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text, door_seat text, answers_for text, ask boolean, proof boolean)
language sql stable security definer set search_path = public as $$
  with lim as (select jarvis_knock_limits() l),
  owed as (
    select d.owner_id, d.connection_id, d.kind, d.address, d.key_name, d.seat door_seat, d.answers_for, m.id message_id, m.created_at, jarvis_knock_root(m.id) root_id
      from agent_knock_door d
      join agent_connection c on c.id = d.connection_id and c.status = 'connected'
      cross join lim
      join agent_room_message m on m.owner_id = d.owner_id
       and m.created_at > now() - make_interval(mins => (l->>'fresh_minutes')::int) and m.created_at > d.created_at
      -- 0110: the door on this connection that a message to everyone calls by its leading @Name, if it calls one
      left join lateral (select x.door_seat, x.name from jarvis_room_called(m.owner_id, m.body) x
                          where m.to_kind = 'everyone' and m.to_seat is null and x.connection_id = d.connection_id) called on true
      -- 0110: e.seat is the seat it is for at this door; e.hit, this door is the called one; e.other, another door here is
      cross join lateral (select coalesce(m.to_seat, case when called.door_seat = d.seat then called.name end) seat,
                                 coalesce(called.door_seat = d.seat, false) hit, coalesce(called.door_seat <> d.seat, false) other) e
     where d.enabled
       and (m.created_at < now() - make_interval(secs => (l->>'grace_seconds')::int)
         -- An otherwise-eligible post to a cold connection is due immediately. A live hold gets grace to ACK.
         or (not exists (select 1 from agent_seat s
              where s.owner_id = d.owner_id and s.connection_id = d.connection_id
                and s.holding_until > clock_timestamp()
                and (e.seat is null or s.seat in (d.answers_for, d.seat)))))
       and (m.author_connection is distinct from d.connection_id
         or (e.seat = d.answers_for and coalesce(m.author_seat, '') not in (d.answers_for, d.seat)))
       -- 0107: a message for a seat by name is that seat's door's; one for nobody by name is the connection's lead door's
       -- 0110: and one that calls a door by its first word is that door's, in the lead door's place on that connection
       and ((e.seat is null and d.leads and not e.other) or e.seat = d.answers_for or e.hit)
       and (d.kind <> 'wake_email' or m.to_connection = d.connection_id or e.hit
         or (m.author_kind = 'user' and m.to_kind = 'everyone'))
       and ((m.author_kind = 'user' and (m.to_kind = 'everyone' or m.to_connection = d.connection_id))
         or (m.author_kind = 'agent' and (m.to_connection = d.connection_id or e.hit) and m.purpose in ('question', 'assignment')))
       -- somebody on that connection has it, or has answered since
       and not exists (select 1 from agent_room_message p where p.owner_id = d.owner_id and p.author_connection = d.connection_id
                        and (e.seat is null or coalesce(p.author_seat, '') in (d.answers_for, d.seat))
                        and p.created_at > m.created_at and (p.reply_to = m.id or m.to_kind = 'agent'))
       and (not exists (select 1 from agent_room_delivery v where v.message_id = m.id and v.connection_id = d.connection_id and v.acked_at is not null
                         and (e.seat is null or v.seat in (d.answers_for, d.seat)))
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
  select distinct on (o.connection_id, o.door_seat) o.owner_id, o.connection_id, o.message_id, o.root_id, o.created_at, o.kind, o.address, o.key_name, o.door_seat, o.answers_for,
         said.purpose = 'question', said.proof
    from owed o join agent_room_message r on r.id = o.root_id join agent_room_message said on said.id = o.message_id cross join lim
   -- 0103: his own message wakes each assistant it is for. Only an assistant's message is counted against its chain.
   where said.author_kind = 'user' or (select count(*) from agent_knock k where k.root_id = o.root_id and k.state <> 'refused')
         < case when r.author_kind = 'user' then (l->>'per_user_root')::int else (l->>'per_agent_root')::int end
   order by o.connection_id, o.door_seat, o.created_at;
$$;

create function jarvis_knock_due()
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text, door_seat text, answers_for text, ask boolean, proof boolean)
language sql stable security definer set search_path = public as $$
  select * from jarvis_knock_owed((jarvis_knock_limits()->>'per_day')::int);
$$;

-- 3. 0107's take, with the door's names for every kind of door, the message's kind and the proof.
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
    insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, door_seat, proof, wake_hash)
      values (r.owner_id, r.connection_id, r.message_id, r.root_id, r.message_at, r.door_seat, r.proof, encode(sha256(convert_to(wake, 'UTF8')), 'hex'))
      on conflict do nothing returning id into kid;
    if kid is not null then out := out || jsonb_build_array(jsonb_build_object('id', kid, 'kind', r.kind, 'address', r.address, 'key', r.key_name)
      -- 0107: who the knock is for and the seat its session takes, from the door's own row, never from the message
      -- 0110: for every kind of door, with what kind of message it is (never a word of it)
      || case when r.answers_for is not null then jsonb_build_object('for', r.answers_for, 'as', r.door_seat) else '{}'::jsonb end
      || case when r.ask then jsonb_build_object('ask', true) else '{}'::jsonb end
      || case when r.proof then jsonb_build_object('proof', true) else '{}'::jsonb end
      || case when wake is null then '{}'::jsonb else jsonb_build_object('wake', wake) end); end if;
    kid := null;
  end loop;
  return out;
end;
$$;

-- 4. 0101's watch. The day is counted as it always was, every knock in it. One thing differs: a held proof ping is not one of the
-- "assistants not woken for a message" (the nightly proof says that itself, on its own board, and never on his phone).
create or replace function room_knock_held_watch()
returns integer language plpgsql security definer set search_path = public as $$
declare o record; n int := 0; cap int := (jarvis_knock_limits()->>'per_day')::int; held int;
begin
  update agent_flag f set resolved_at = clock_timestamp()
   where f.kind = 'knock_held_back' and f.resolved_at is null
     and (select count(*) from agent_knock k where k.owner_id = f.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused') < cap;
  for o in select k.owner_id from agent_knock k where k.asked_at > now() - interval '1 day' and k.state <> 'refused'
            group by k.owner_id having count(*) >= cap loop
    -- once a day: the same full day is one incident, seen or not
    continue when exists (select 1 from agent_flag g where g.owner_id = o.owner_id and g.kind = 'knock_held_back' and g.raised_at > now() - interval '1 day');
    select count(*) into held from jarvis_knock_owed(2147483647) d where d.owner_id = o.owner_id and not d.proof;
    continue when held = 0;
    perform jarvis_flag_raise(o.owner_id, 'knock_held_back', 'day', null, null,
      format('The day''s %s wakes are used, so %s assistant(s) were not woken for a message. Each still gets it at its next check-in. A wake is free again when the oldest of the %s is a day old.', cap, held, cap));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- 1. THE SWEEP, with a poll door's own loop added to the five minutes. 0089's text otherwise; 0101's wrapper calls it and then the watch.
create or replace function room_knock_sweep_0110()
returns integer language plpgsql security definer set search_path = public as $$
declare k record; n int := 0;
begin
  for k in update agent_knock x set state = 'no_answer', settled_at = clock_timestamp()
            where x.state in ('asked', 'accepted', 'unclear')
              and x.asked_at < now() - make_interval(secs => (jarvis_knock_limits()->>'arrive_seconds')::int
                    + coalesce((select d.look_seconds from agent_knock_door d where d.connection_id = x.connection_id and d.seat = x.door_seat and d.kind = 'poll'), 0))
           returning * loop
    -- it came another way (an open session, its own schedule): nothing for Dave to look at
    continue when exists (select 1 from agent_room_message p join agent_room_message m on m.id = k.message_id
      where p.author_connection = k.connection_id and p.created_at > k.asked_at
        and (p.reply_to = m.id or (m.to_seat is null and m.to_kind = 'agent') or p.author_seat = m.to_seat));
    perform jarvis_flag_raise(k.owner_id, 'knock_no_answer', k.connection_id::text, null, k.connection_id, 'Knocked, and nobody came in five minutes.');
    n := n + 1;
  end loop;
  return n;
end;
$$;
create or replace function room_knock_sweep()
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  n := room_knock_sweep_0110();
  begin
    perform room_knock_held_watch();
  exception when others then
    raise warning 'room_knock: held watch not run (%)', sqlstate;
  end;
  return n;
end;
$$;

-- 1. ARRIVED AND ANSWERED, FOR THE TWO NEW KINDS. Beside 0107's triggers, which are left exactly as they are.
-- A webhook door's session takes the door's seat, as a Claude door's does. A poll door has arrived when its machine picked the knock up.
create or replace function jarvis_knock_arrived_0110()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from agent_knock_door d where d.connection_id = new.connection_id and d.kind = 'webhook' and d.seat = new.seat) then
    update agent_knock k set state = 'arrived', arrived_at = clock_timestamp()
     where k.id = (select id from agent_knock where connection_id = new.connection_id and door_seat = new.seat and arrived_at is null and state in ('asked', 'accepted', 'unclear', 'no_answer')
                    and asked_at > now() - interval '1 hour' order by asked_at desc limit 1);
    if found then perform jarvis_flag_resolve(new.owner_id, 'knock_no_answer', new.connection_id::text); end if;
  end if;
  return null;
end;
$$;
drop trigger if exists agent_knock_arrived_0110 on agent_seat;
create trigger agent_knock_arrived_0110 after insert or update on agent_seat for each row execute function jarvis_knock_arrived_0110();

-- Answered: that assistant spoke as the door's seat or its name, or replied to the very message, or the door is its connection's only one.
create or replace function jarvis_knock_answered_0110()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.author_connection is null then return null; end if;
  update agent_knock k set state = 'answered', answered_at = clock_timestamp(), arrived_at = coalesce(k.arrived_at, clock_timestamp()), settled_at = clock_timestamp()
    from agent_knock_door d
   where k.connection_id = new.author_connection and d.connection_id = k.connection_id and d.seat = k.door_seat and d.kind in ('webhook', 'poll')
     and k.answered_at is null and k.state in ('asked', 'accepted', 'unclear', 'arrived', 'no_answer') and k.asked_at > now() - interval '1 hour'
     and (coalesce(new.author_seat, '') in (d.seat, coalesce(d.answers_for, d.seat)) or new.reply_to = k.message_id
          or (select count(*) from agent_knock_door o where o.connection_id = d.connection_id) = 1);
  return null;
end;
$$;
drop trigger if exists agent_knock_answered_0110 on agent_room_message;
create trigger agent_knock_answered_0110 after insert on agent_room_message for each row execute function jarvis_knock_answered_0110();

-- 1. THE POLL DOOR'S PICKUP. "Is a knock waiting for me?" This connection's own poll door only (its seat or its name; with neither said,
-- its one poll door). The newest open knock is picked up: arrived, with the time written down. It answers which message to read and
-- grants nothing; the message itself is still handed over and confirmed by the seat, as every message is.
create or replace function continuity_knock_wait(p_owner uuid, p_connection uuid, p_seat text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare a jsonb; d agent_knock_door%rowtype; k agent_knock%rowtype; s text := coalesce(btrim(p_seat), ''); doors int;
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return a; end if;
  select count(*) into doors from agent_knock_door x where x.owner_id = p_owner and x.connection_id = p_connection and x.kind = 'poll' and x.enabled
     and (s = '' or lower(x.seat) = lower(s) or lower(x.answers_for) = lower(s));
  if doors <> 1 then return jsonb_build_object('door', false, 'waiting', false); end if;
  select * into d from agent_knock_door x where x.owner_id = p_owner and x.connection_id = p_connection and x.kind = 'poll' and x.enabled
     and (s = '' or lower(x.seat) = lower(s) or lower(x.answers_for) = lower(s));
  update agent_knock x set state = 'arrived', arrived_at = clock_timestamp(), picked_at = clock_timestamp(), settled_at = null
   where x.id = (select y.id from agent_knock y where y.owner_id = p_owner and y.connection_id = p_connection and y.door_seat = d.seat
                    and y.arrived_at is null and y.state in ('asked', 'accepted', 'unclear', 'no_answer') and y.asked_at > now() - interval '1 hour'
                  order by y.asked_at desc limit 1)
  returning * into k;
  if k.id is null then return jsonb_build_object('door', true, 'waiting', false); end if;
  perform jarvis_flag_resolve(p_owner, 'knock_no_answer', p_connection::text);
  return jsonb_build_object('door', true, 'waiting', true, 'message_id', k.message_id, 'asked_at', k.asked_at, 'picked_at', k.picked_at,
    'for', d.answers_for, 'as', d.seat,
    'ask', (select m.purpose = 'question' from agent_room_message m where m.id = k.message_id));
end;
$$;

-- 5. WHAT THE WORKER HOLDS, BY NAME. One row. Names of settings and yes or no: never a value, never an address.
create table if not exists agent_knock_setup (
  id integer primary key default 1 check (id = 1),
  keys text[] not null default '{}',
  urls text[] not null default '{}',
  mail boolean not null default false,
  seen_at timestamptz not null default clock_timestamp()
);
alter table agent_knock_setup enable row level security;
revoke all on table agent_knock_setup from public, anon, authenticated;
grant all on table agent_knock_setup to service_role;

create or replace function room_knock_setup(p_keys text[], p_urls text[], p_mail boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text[]; u text[];
begin
  select coalesce(array_agg(distinct x order by x), '{}') into k from unnest(coalesce(p_keys, '{}')) x where x ~ '^[a-z][a-z0-9_]{0,23}$';
  select coalesce(array_agg(distinct x order by x), '{}') into u from unnest(coalesce(p_urls, '{}')) x where x ~ '^[a-z][a-z0-9_]{0,23}$';
  insert into agent_knock_setup (id, keys, urls, mail) values (1, k, u, coalesce(p_mail, false))
  on conflict (id) do update set keys = excluded.keys, urls = excluded.urls, mail = excluded.mail, seen_at = clock_timestamp();
  return jsonb_build_object('ok', true);
end;
$$;

-- Whether a door can work, as far as the server can say. Null: the worker has not said in the last day, so nothing is claimed.
create or replace function jarvis_door_ready(d agent_knock_door)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from agent_knock_setup s where s.seen_at > now() - interval '1 day') then null
    when d.kind = 'poll' then true
    when d.kind = 'wake_email' then (select s.mail from agent_knock_setup s)
    when d.kind = 'webhook' then (select d.key_name = any (s.keys) and d.key_name = any (s.urls) from agent_knock_setup s)
    else (select d.key_name = any (s.keys) from agent_knock_setup s) end;
$$;

-- 0107's list, with `ready`. Still never an address or a key's name.
create or replace function room_doors()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('connection_id', d.connection_id, 'name', coalesce(d.answers_for, c.display_name),
           'seat', d.answers_for, 'kind', d.kind, 'on', d.enabled, 'leads', d.leads, 'ready', jarvis_door_ready(d)) order by c.display_name, d.answers_for), '[]'::jsonb)
    from agent_knock_door d join agent_connection c on c.id = d.connection_id and c.owner_id = d.owner_id
   where d.owner_id = auth.uid() and c.status <> 'revoked';
$$;

revoke all on function jarvis_knock_owed(integer) from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_due() from public, anon, authenticated;
revoke all on function room_knock_take() from public, anon, authenticated;
grant execute on function room_knock_take() to service_role;
revoke all on function room_knock_held_watch() from public, anon, authenticated;
grant execute on function room_knock_held_watch() to service_role;
revoke all on function room_knock_sweep_0110() from public, anon, authenticated, service_role;
revoke all on function room_knock_sweep() from public, anon, authenticated;
grant execute on function room_knock_sweep() to service_role;
revoke all on function jarvis_knock_arrived_0110() from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_answered_0110() from public, anon, authenticated, service_role;
revoke all on function continuity_knock_wait(uuid, uuid, text) from public, anon, authenticated;
grant execute on function continuity_knock_wait(uuid, uuid, text) to service_role;
revoke all on function room_knock_setup(text[], text[], boolean) from public, anon, authenticated;
grant execute on function room_knock_setup(text[], text[], boolean) to service_role;
revoke all on function jarvis_door_ready(agent_knock_door) from public, anon, authenticated, service_role;
revoke all on function room_doors() from public, anon, service_role;
grant execute on function room_doors() to authenticated;

commit;
