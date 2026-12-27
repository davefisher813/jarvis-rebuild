-- Undo of 0105 (a door per named agent). Puts 0103's rule and take, 0101's due, and 0089's root, arrival, answer and door seat back, and
-- takes room_say and room_doors away. It REFUSES while any connection has more than one door: turn the extra doors off and delete them
-- first (delete from agent_knock_door where not leads), or their messages would have no rule to be owed under. Safe to run twice.
begin;
do $$
begin
  if exists (select 1 from agent_knock_door group by connection_id having count(*) > 1) then
    raise exception '0105 undo stopped, nothing changed. A connection has more than one door. Delete the doors that do not lead first.';
  end if;
end $$;
drop function if exists room_say(text, uuid, text, text, text, uuid);
drop function if exists room_doors();
alter table agent_room_message alter column to_seat drop default;
alter table agent_room_message alter column purpose set default 'information';
alter table agent_room_message alter column reply_to drop default;
do $$
declare def text; now_ text := '
           or exists (select 1 from agent_knock_door kd where kd.connection_id = x.connection_id and kd.answers_for = x.seat and kd.enabled))';
begin
  if to_regprocedure('public.jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)') is null then return; end if;
  def := pg_get_functiondef('public.jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)'::regprocedure);
  if position(now_ in def) = 0 then return; end if;
  def := replace(def, now_, '');
  def := replace(def, 'and (greatest(x.first_seen_at, x.last_wait_at, x.last_ack_at, x.last_post_at)', 'and greatest(x.first_seen_at, x.last_wait_at, x.last_ack_at, x.last_post_at)');
  execute def;
end $$;
drop function if exists jarvis_knock_due();
drop function if exists jarvis_knock_owed(integer);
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

create or replace function jarvis_knock_due()
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text)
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
         and (d.seat = m.author_seat or (d.kind = 'wake_email' and k.arrived_at > m.created_at - interval '30 minutes'))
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
     where k.id = (select id from agent_knock where connection_id = new.connection_id and arrived_at is null and state in ('asked', 'accepted', 'unclear', 'no_answer')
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
     and exists (select 1 from agent_knock_door d where d.connection_id = k.connection_id and d.kind = 'claude_task' and d.seat = coalesce(new.author_seat, ''));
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
  return null;
end;
$$;

drop trigger if exists agent_knock_door_seat on agent_knock_door;
create trigger agent_knock_door_seat after insert or update of seat on agent_knock_door for each row execute function jarvis_knock_door_seat();
revoke all on function jarvis_knock_door_seat() from public, anon, authenticated, service_role;
drop index if exists agent_knock_door_seat_idx;
alter table agent_knock drop column if exists door_seat;
drop index if exists agent_knock_door_for_idx;
drop index if exists agent_knock_door_lead_idx;
alter table agent_knock_door drop constraint if exists agent_knock_door_names_check;
do $$
declare pk text; cols int;
begin
  select conname, array_length(conkey, 1) into pk, cols from pg_constraint where conrelid = 'public.agent_knock_door'::regclass and contype = 'p';
  if cols = 2 then
    execute format('alter table public.agent_knock_door drop constraint %I', pk);
    alter table agent_knock_door add constraint agent_knock_door_pkey primary key (connection_id);
  end if;
end $$;
alter table agent_knock_door drop column if exists leads;
-- A key name wider than 0089's three would be refused by its check: only put the old check back when every door fits it.
do $$
begin
  if not exists (select 1 from agent_knock_door where key_name not in ('claude', 'duet', 'dot')) then
    alter table agent_knock_door drop constraint if exists agent_knock_door_key_name_check;
    alter table agent_knock_door add constraint agent_knock_door_key_name_check check (key_name in ('claude', 'duet', 'dot'));
  end if;
end $$;
revoke all on function jarvis_knock_owed(integer) from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_due() from public, anon, authenticated;
revoke all on function room_knock_take() from public, anon, authenticated;
grant execute on function room_knock_take() to service_role;
revoke all on function jarvis_knock_root(uuid) from public, anon, authenticated;
revoke all on function jarvis_knock_arrived() from public, anon, authenticated, service_role;
revoke all on function jarvis_knock_answered() from public, anon, authenticated, service_role;
commit;
