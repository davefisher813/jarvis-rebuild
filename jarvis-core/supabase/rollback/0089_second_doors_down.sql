-- Rollback of 0089: 0083's and 0087's own functions, word for word. Remove the new doors first: delete from agent_knock_door where kind = 'wake_email' or key_name <> 'claude';
delete from agent_knock_door where kind = 'wake_email' or key_name <> 'claude';
update agent_knock set state = 'no_answer' where state = 'overtaken';
drop trigger if exists agent_knock_door_seat on agent_knock_door;
drop function if exists jarvis_knock_door_seat();
drop function if exists continuity_wake_open(uuid, uuid, text);
drop function if exists jarvis_knock_due();
create or replace function jarvis_room_json(m agent_room_message)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('id', m.id, 'from', m.author_display, 'from_kind', m.author_kind, 'from_connection', m.author_connection,
    'to', m.to_kind, 'to_connection', m.to_connection,
    'to_name', (select c.display_name from agent_connection c where c.id = m.to_connection),
    'work_item_id', m.work_item_id, 'body', m.body, 'at', m.created_at);
$$;

create or replace function jarvis_room_fanout()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into agent_seat (connection_id, owner_id, seat)
    select c.id, c.owner_id, '' from agent_connection c where c.owner_id = new.owner_id and c.status = 'connected'
    on conflict do nothing;
  insert into agent_room_delivery (message_id, owner_id, connection_id, seat)
    select new.id, new.owner_id, s.connection_id, s.seat
      from agent_seat s join agent_connection c on c.id = s.connection_id and c.owner_id = s.owner_id
     where s.owner_id = new.owner_id and c.status = 'connected'
       and (new.to_kind = 'everyone' or new.to_connection = s.connection_id)
       and (s.seat = '' or greatest(s.first_seen_at, s.last_wait_at, s.last_ack_at, s.last_post_at)
                           > now() - make_interval(days => (jarvis_room_limits()->>'seat_days')::int))
       and not (s.connection_id is not distinct from new.author_connection and s.seat = coalesce(new.author_seat, ''))
    on conflict do nothing;
  return null;
end;
$$;

create or replace function jarvis_room_post_0083(p_owner uuid, p_connection uuid, p_seat text, p_body text, p_to text default null,
  p_work uuid default null, p_purpose text default 'information', p_as_of timestamptz default null, p_reply_to uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; s text := jarvis_seat(p_seat); to_conn uuid; kind text := 'everyone'; m agent_room_message%rowtype;
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return a; end if;
  if not jarvis_seat_ok(s) then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if p_body is null or length(btrim(p_body)) not between 1 and 4000 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if coalesce(p_purpose, 'information') not in ('information', 'question', 'assignment', 'decision', 'correction', 'cancellation') then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  if p_as_of is not null and (p_as_of > now() + interval '1 minute' or p_as_of < now() - interval '7 days') then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  if p_to is not null and lower(btrim(p_to)) in ('dave', 'owner') then kind := 'owner';
  elsif p_to is not null and lower(btrim(p_to)) <> 'everyone' then
    select id into to_conn from agent_connection where owner_id = p_owner and status <> 'revoked' and lower(display_name) = lower(btrim(p_to))
      and id <> p_connection limit 1;
    if to_conn is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    kind := 'agent';
  end if;
  if p_work is not null and not exists (select 1 from work_item where id = p_work and owner_id = p_owner) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  if p_reply_to is not null and not exists (select 1 from agent_room_message x where x.id = p_reply_to and x.owner_id = p_owner
                                              and jarvis_room_visible(x, p_connection)) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  insert into agent_seat (connection_id, owner_id, seat) values (p_connection, p_owner, s) on conflict do nothing;
  insert into agent_room_message (owner_id, author_kind, author_connection, author_display, to_kind, to_connection, work_item_id, body,
                                  author_seat, purpose, as_of, reply_to)
  values (p_owner, 'agent', p_connection, a->>'display_name', kind, to_conn, p_work, btrim(p_body),
          nullif(s, ''), coalesce(p_purpose, 'information'), p_as_of, p_reply_to)
  returning * into m;
  if p_reply_to is not null then
    update agent_room_delivery set answered_at = coalesce(answered_at, clock_timestamp()), acked_at = coalesce(acked_at, clock_timestamp())
     where message_id = p_reply_to and connection_id = p_connection and seat = s;
  end if;
  update agent_seat set last_post_at = clock_timestamp() where connection_id = p_connection and seat = s;
  return jarvis_room_json(m) || jsonb_build_object('author_seat', m.author_seat, 'purpose', m.purpose, 'as_of', m.as_of, 'reply_to', m.reply_to);
end;
$$;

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
revoke all on function jarvis_knock_due() from public, anon, authenticated;
drop index if exists agent_knock_wake_idx;
alter table agent_knock drop column if exists wake_hash;
alter table agent_knock drop constraint if exists agent_knock_state_check;
alter table agent_knock add constraint agent_knock_state_check check (state in ('asked', 'accepted', 'refused', 'unclear', 'arrived', 'answered', 'no_answer'));
alter table agent_knock_door drop constraint if exists agent_knock_door_kind_check;
alter table agent_knock_door add constraint agent_knock_door_kind_check check (kind in ('claude_task'));
alter table agent_knock_door drop column if exists answers_for, drop column if exists key_name;
alter table agent_room_message drop column if exists to_seat;
