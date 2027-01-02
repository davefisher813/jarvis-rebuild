-- The wake rule's own function, put back (2 January 2027).
--
-- What happened on the live database on the night of 1 January: the wake migrations were run again from 0089 on a database that
-- already held them through 0107. 0101 and 0103 refused, as they should on a newer rule (their jarvis_knock_owed() returns fewer
-- columns than 0107's and 0110's: "cannot change return type of existing function"). The hint the database gave was to drop the
-- function first, and it was dropped. 0101 then refused again, on its own guard, because the rule standing is 0110's and not 0097's.
-- That left 0110's jarvis_knock_due() calling a jarvis_knock_owed(integer) that is not there: every sweep fails and no door is knocked.
--
-- This puts back exactly 0110's jarvis_knock_owed(integer), word for word, and nothing else. 0101 and 0103 are NOT to be run again:
-- their rule is inside 0107's and 0110's, which replaced both functions on purpose.
--
-- The same night's second loss is not mended here because its own file mends it: 0089, run again, pastes jarvis_room_post_0083 back
-- with a 4000 character body, and 0090 says so in its head ("it has to be run again after 0089"). Run 0090 again, then this.
--
-- Needs 0110. Safe to run twice, and safe on a database where nothing was dropped (it writes the same text over itself).
-- Undo: none is wanted; rollback/0122_knock_owed_back_down.sql says why. Proof: tests/knockrestore.sh.

begin;
do $$
begin
  if to_regprocedure('public.jarvis_knock_due()') is null or to_regprocedure('public.jarvis_room_called(uuid,text)') is null
     or to_regprocedure('public.room_doors()') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agent_knock' and column_name = 'proof')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agent_knock_door' and column_name = 'look_seconds') then
    raise exception '0122 stopped, nothing changed. 0110 is not here. This only puts back 0110''s own function.';
  end if;
  -- The rule that calls it has to be 0110's: twelve columns out, the last of them the proof.
  if position('jarvis_knock_owed' in pg_get_functiondef('public.jarvis_knock_due()'::regprocedure)) = 0
     or position('proof boolean' in pg_get_function_result('public.jarvis_knock_due()'::regprocedure)) = 0 then
    raise exception '0122 stopped, nothing changed. jarvis_knock_due() here is not 0110''s. Apply 0110 first.';
  end if;
  -- One that is here and is an older rule is 0110's to replace, not this file's.
  -- Asked in two steps: the second line names the function, and a name that is not there is an error, not a no.
  if to_regprocedure('public.jarvis_knock_owed(integer)') is not null then
    if position('proof boolean' in pg_get_function_result(to_regprocedure('public.jarvis_knock_owed(integer)'))) = 0 then
      raise exception '0122 stopped, nothing changed. jarvis_knock_owed(integer) here is an older rule. Apply 0110, not this.';
    end if;
  end if;
end $$;

-- 0110's own text from here to the end of the function. tests/knockrestore.sh fails if one character differs from 0110's.
create or replace function jarvis_knock_owed(p_per_day integer)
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

revoke all on function jarvis_knock_owed(integer) from public, anon, authenticated, service_role;
commit;
