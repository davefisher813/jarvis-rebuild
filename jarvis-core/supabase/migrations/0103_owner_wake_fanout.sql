-- 0103: HIS OWN MESSAGE WAKES EVERY ASSISTANT IT IS FOR (27 December 2026; found by Dot, draft PR 222; reviewed, numbered and proven by P1).
--
-- Dave, in the Room, 27 December 2026: "Our ping system still is not instant", and "Response time has got to be under a minute in here
-- for all." 0097 made his message to everyone due at every cold door at once. Two counts from 0087 still stood in its way, and neither
-- said so:
--   1. Three wakes for one message of his. With four or five assistants on call, the fourth and fifth were never woken by a message to
--      everyone, with most of the day's 24 still unspent. Measured: four cold doors, one message, three wakes.
--   2. A reply of his inside a chain an assistant began was counted against that assistant's one wake, already spent. Measured: his own
--      directed reply woke nobody.
--
-- What this does, and all it does: a message HE wrote is no longer counted against its chain, in the two places the chain is counted
-- (who is due, and the take that makes the knock). Each of his messages still wakes an assistant at most once (the one knock per message
-- and assistant, 0087's unique index), still waits for a live seat to confirm first, still coalesces behind an open knock, and still
-- stops at the day's ceiling.
--
-- What it does not do. The day's ceiling does not move: 24 is his loop limit, and raising it is his word. An ASSISTANT'S message is
-- counted against its chain exactly as before (one wake where an assistant began it, three where he did), and the wakes his own message
-- made are in that count, so assistants answering each other under a message of his get no more room than they had. That is what the
-- chain count was for: loops, and he cannot loop. No door is made, no seat is enrolled, and nothing here grants an assistant anything.
--
-- Not edited: 0101's flag and watch read the rule through jarvis_knock_owed(), so a wake held back by the ceiling still shows itself.
-- Needs 0089, 0097 and 0101. Safe to run twice. Undo: rollback/0103_owner_wake_fanout_down.sql. Proof: tests/wakefanout.sh.

begin;
do $$
begin
  if to_regprocedure('public.jarvis_knock_owed(integer)') is null then
    raise exception '0103 stopped, nothing changed. No jarvis_knock_owed(integer) here. Apply 0097 and 0101 first.';
  end if;
  if to_regprocedure('public.room_knock_take()') is null or to_regprocedure('public.jarvis_knock_due()') is null then
    raise exception '0103 stopped, nothing changed. No room_knock_take() here. It needs 0089.';
  end if;
  -- The rule this edits is 0097's (a cold door is due at once), carried by 0101. Anything else here is not what was reviewed.
  if position('holding_until' in pg_get_functiondef('public.jarvis_knock_owed(integer)'::regprocedure)) = 0
     or position('per_agent_root' in pg_get_functiondef('public.jarvis_knock_owed(integer)'::regprocedure)) = 0
     or position('per_agent_root' in pg_get_functiondef('public.room_knock_take()'::regprocedure)) = 0
     or position('wake_hash' in pg_get_functiondef('public.room_knock_take()'::regprocedure)) = 0 then
    raise exception '0103 stopped, nothing changed. The wake rule here is not the one this was written against (0101''s and 0089''s).';
  end if;
end $$;

-- 0101's rule, with one condition added on its last filter. tests/wakefanout.sh holds that nothing else differs.
create or replace function jarvis_knock_owed(p_per_day integer)
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text)
language sql stable security definer set search_path = public as $$
  with lim as (select jarvis_knock_limits() l),
  owed as (
    select d.owner_id, d.connection_id, d.kind, d.address, d.key_name, m.id message_id, m.created_at, jarvis_knock_root(m.id) root_id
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
       and (m.to_seat is null or m.to_seat = d.answers_for)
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
                        and (k.state <> 'refused' or k.settled_at > now() - make_interval(secs => (l->>'retry_seconds')::int)))
       and (select count(*) from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id and k.state = 'refused') < 2
       -- one open knock per assistant
       and not exists (select 1 from agent_knock k where k.connection_id = d.connection_id
                        and ((k.state in ('asked', 'accepted', 'unclear')) or (k.state = 'arrived' and k.arrived_at > now() - make_interval(secs => (l->>'awake_seconds')::int))))
       and (select count(*) from agent_knock k where k.owner_id = d.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused') < p_per_day)
  select distinct on (o.connection_id) o.owner_id, o.connection_id, o.message_id, o.root_id, o.created_at, o.kind, o.address, o.key_name
    from owed o join agent_room_message r on r.id = o.root_id join agent_room_message said on said.id = o.message_id cross join lim
   -- 0103: his own message wakes each assistant it is for. Only an assistant's message is counted against its chain.
   where said.author_kind = 'user' or (select count(*) from agent_knock k where k.root_id = o.root_id and k.state <> 'refused')
         < case when r.author_kind = 'user' then (l->>'per_user_root')::int else (l->>'per_agent_root')::int end
   order by o.connection_id, o.created_at;
$$;

-- 0089's take, with the same condition on the chain's count. Nothing else differs.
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
    insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, wake_hash)
      values (r.owner_id, r.connection_id, r.message_id, r.root_id, r.message_at, encode(sha256(convert_to(wake, 'UTF8')), 'hex'))
      on conflict do nothing returning id into kid;
    if kid is not null then out := out || jsonb_build_array(jsonb_build_object('id', kid, 'kind', r.kind, 'address', r.address, 'key', r.key_name)
      || case when wake is null then '{}'::jsonb else jsonb_build_object('wake', wake) end); end if;
    kid := null;
  end loop;
  return out;
end;
$$;

-- Nobody from the app or an API key runs either: as they were.
revoke all on function jarvis_knock_owed(integer) from public, anon, authenticated, service_role;
revoke all on function room_knock_take() from public, anon, authenticated;
grant execute on function room_knock_take() to service_role;

commit;
