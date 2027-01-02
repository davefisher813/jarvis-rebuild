-- Undo of 0110 (the knock, for everyone). Puts 0107's rule, take and list of doors back, and 0101's watch and sweep, word for word, and
-- takes away the two new kinds of door, the pickup, the called name, the proof mark and what the worker said it holds.
-- It REFUSES while a webhook or poll door exists: delete those doors first, or their messages would have no rule to be owed under.
-- Run 0111's undo first if 0111 is in (its proof writes agent_room_message.proof). Safe to run twice.
begin;
do $$
begin
  if exists (select 1 from agent_knock_door where kind in ('webhook', 'poll')) then
    raise exception '0110 undo stopped, nothing changed. A webhook or poll door exists. Delete those doors first.';
  end if;
  if to_regprocedure('public.wake_proof_run(uuid)') is not null then
    raise exception '0110 undo stopped, nothing changed. The nightly proof (0111) is in. Run its undo first.';
  end if;
end $$;
drop trigger if exists agent_knock_arrived_0110 on agent_seat;
drop trigger if exists agent_knock_answered_0110 on agent_room_message;
drop function if exists jarvis_knock_arrived_0110();
drop function if exists jarvis_knock_answered_0110();
drop function if exists continuity_knock_wait(uuid, uuid, text);
drop function if exists room_knock_setup(text[], text[], boolean);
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
    select count(*) into held from jarvis_knock_owed(2147483647) d where d.owner_id = o.owner_id;
    continue when held = 0;
    perform jarvis_flag_raise(o.owner_id, 'knock_held_back', 'day', null, null,
      format('The day''s %s wakes are used, so %s assistant(s) were not woken for a message. Each still gets it at its next check-in. A wake is free again when the oldest of the %s is a day old.', cap, held, cap));
    n := n + 1;
  end loop;
  return n;
end;
$$;
create or replace function room_knock_sweep()
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  n := room_knock_sweep_0089();
  begin
    perform room_knock_held_watch();
  exception when others then
    raise warning 'room_knock: held watch not run (%)', sqlstate;
  end;
  return n;
end;
$$;
drop function if exists room_knock_sweep_0110();
create or replace function room_doors()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('connection_id', d.connection_id, 'name', coalesce(d.answers_for, c.display_name),
           'seat', d.answers_for, 'kind', d.kind, 'on', d.enabled, 'leads', d.leads) order by c.display_name, d.answers_for), '[]'::jsonb)
    from agent_knock_door d join agent_connection c on c.id = d.connection_id and c.owner_id = d.owner_id
   where d.owner_id = auth.uid() and c.status <> 'revoked';
$$;
drop function if exists jarvis_door_ready(agent_knock_door);
drop function if exists jarvis_room_called(uuid, text);
drop table if exists agent_knock_setup;
alter table agent_knock_door drop constraint if exists agent_knock_door_kind_check;
alter table agent_knock_door add constraint agent_knock_door_kind_check check (kind in ('claude_task', 'wake_email'));
alter table agent_knock_door drop column if exists look_seconds;
alter table agent_knock drop column if exists proof;
alter table agent_knock drop column if exists picked_at;
alter table agent_room_message drop column if exists proof;
revoke all on function jarvis_knock_owed(integer) from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_due() from public, anon, authenticated;
revoke all on function room_knock_take() from public, anon, authenticated;
grant execute on function room_knock_take() to service_role;
revoke all on function room_knock_held_watch() from public, anon, authenticated;
grant execute on function room_knock_held_watch() to service_role;
revoke all on function room_knock_sweep() from public, anon, authenticated;
grant execute on function room_knock_sweep() to service_role;
revoke all on function room_doors() from public, anon, service_role;
grant execute on function room_doors() to authenticated;
commit;
