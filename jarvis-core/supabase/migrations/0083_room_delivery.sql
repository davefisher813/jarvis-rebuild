-- 0083: the Room's delivery records, seats and presence (Alfred's settled design and Astra's final review, Dec 21 2026).
--
-- Dave's order: "the agents locked into conversations, getting pings instantly, and reporting in immediately ... as a system that
-- cannot quietly fail." Astra's blockers this migration answers (the rest, claims, urgent and the watchdog, are 0084):
--   2. Delivery requires the receiving runtime to acknowledge the message id. Nothing here marks a message seen because it was handed
--      over: a delivery stays unacknowledged, and is handed over again (replayed) 30 seconds later, until the runtime acknowledges it.
--   6. A private message never falls back to Everyone: a recipient that cannot be found refuses the post (NOT_FOUND); nothing is sent.
--   7. Durable per-recipient delivery records replace the timestamp cursor. Every message is saved, then fanned out to one record per
--      recipient seat in the same transaction, before anything can ring. A record carries an increasing sequence number, so an
--      acknowledgment that skips one is reported back as a gap and the skipped message replays.
--   4. Presence is the server's fact, from three separate signals: a held wait (connection health), acknowledgments, and answers.
--      Holding is a wait seen in the last 25 seconds. Unreachable is a seat that is handed messages and does not acknowledge them inside
--      60 seconds: broken, a different repair from late. Gone Quiet is late past its rhythm. Scheduled shows its next check. Away is none.
-- And the settled design's own parts: SEATS end the shared-connection blind spot (a post never rings its own seat, and rings every other
-- seat, of every connection, the same connection included); a post may carry AS_OF, so a status is shown with the time it was true; a post
-- may name the message it REPLIES TO, which marks that delivery Answered; a post has a PURPOSE (information, question, assignment,
-- decision, correction, cancellation), so resume can put what needs an answer first.
--
-- Nothing in 0078 or 0080 is edited. Their functions stay for any caller that does not know 0083. Rollback: rollback/0083_room_delivery_down.sql.
-- Proof on real Postgres: tests/roomdelivery.sh.

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- The message gains four facts. The table is append-only (0078); adding a column does not update a row.
alter table agent_room_message add column if not exists author_seat text
  check (author_seat is null or author_seat ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$');
alter table agent_room_message add column if not exists purpose text not null default 'information'
  check (purpose in ('information', 'question', 'assignment', 'decision', 'correction', 'cancellation'));
alter table agent_room_message add column if not exists as_of timestamptz;
alter table agent_room_message add column if not exists reply_to uuid;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- A seat: one runtime on a connection. '' is the connection's own seat, always there. A named seat is made the first time a runtime
-- uses it, and is owed every message from then on.
create table if not exists agent_seat (
  connection_id uuid not null,
  owner_id uuid not null,
  seat text not null default '' check (seat = '' or seat ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$'),
  first_seen_at timestamptz not null default clock_timestamp(),
  last_wait_at timestamptz,
  holding_until timestamptz,
  last_ack_at timestamptz,
  last_post_at timestamptz,
  primary key (connection_id, seat),
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);
alter table agent_seat enable row level security;
revoke all on table agent_seat from public, anon, authenticated;
grant all on table agent_seat to service_role;

-- One record per message per recipient seat. Queued at fan-out; delivered when first handed over; acknowledged only by the runtime;
-- answered by a post that replies to it.
create table if not exists agent_room_delivery (
  message_id uuid not null,
  owner_id uuid not null,
  connection_id uuid not null,
  seat text not null default '',
  seq bigint generated always as identity,
  queued_at timestamptz not null default clock_timestamp(),
  delivered_at timestamptz,
  last_delivered_at timestamptz,
  deliveries integer not null default 0,
  acked_at timestamptz,
  answered_at timestamptz,
  primary key (message_id, connection_id, seat),
  unique (seq),
  foreign key (message_id, owner_id) references agent_room_message (id, owner_id) on delete cascade,
  foreign key (connection_id, seat) references agent_seat (connection_id, seat) on delete cascade
);
create index if not exists agent_room_delivery_open_idx on agent_room_delivery (connection_id, seat, seq) where acked_at is null;
alter table agent_room_delivery enable row level security;
revoke all on table agent_room_delivery from public, anon, authenticated;
grant all on table agent_room_delivery to service_role;

-- The numbers, in one place.
create or replace function jarvis_room_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('hold_seconds', 25, 'replay_seconds', 30, 'ack_seconds', 60, 'seat_days', 7, 'batch', 200);
$$;

-- A seat name as given: trimmed; empty is the connection's own seat; anything else must be a short plain name.
create or replace function jarvis_seat(p_seat text)
returns text language sql immutable as $$ select coalesce(btrim(p_seat), '') $$;
create or replace function jarvis_seat_ok(p_seat text)
returns boolean language sql immutable as $$ select p_seat = '' or p_seat ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$' $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- FAN-OUT, in the posting transaction: saved before anything rings. Every connected assistant's own seat, and every named seat used in
-- the last week, that may see the message, except the seat that wrote it.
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
drop trigger if exists agent_room_fanout on agent_room_message;
create trigger agent_room_fanout after insert on agent_room_message for each row execute function jarvis_room_fanout();

-- A message as an assistant is handed it: 0078's shape, plus its seat, purpose, as_of, reply and the delivery's own numbers.
create or replace function jarvis_room_delivered_json(m agent_room_message, d agent_room_delivery)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jarvis_room_json(m) || jsonb_build_object('author_seat', m.author_seat, 'purpose', m.purpose, 'as_of', m.as_of,
    'reply_to', m.reply_to, 'seq', d.seq, 'delivery', d.deliveries, 'queued_at', d.queued_at);
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- ACKNOWLEDGE: only the receiving runtime says it has a message. Returns how many it acknowledged, each one's time from saved to
-- acknowledged (the proof's "agent received", judged on the record's own times), and any gap: a message this seat is owed with a
-- lower sequence than one it just acknowledged, still unacknowledged. A gap is not an error; it replays.
create or replace function jarvis_room_ack(p_owner uuid, p_connection uuid, p_seat text, p_ids uuid[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare done jsonb; top bigint; gaps jsonb;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return jsonb_build_object('acked', 0, 'received', '[]'::jsonb, 'gaps', '[]'::jsonb); end if;
  with a as (
    update agent_room_delivery d set acked_at = clock_timestamp()
     where d.owner_id = p_owner and d.connection_id = p_connection and d.seat = p_seat and d.message_id = any(p_ids) and d.acked_at is null
    returning d.message_id, d.seq, d.acked_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', a.message_id,
           'ms', round(extract(epoch from a.acked_at - m.created_at) * 1000)) order by a.seq), '[]'::jsonb), max(a.seq)
    into done, top
    from a join agent_room_message m on m.id = a.message_id;
  if top is null then
    select max(d.seq) into top from agent_room_delivery d
     where d.owner_id = p_owner and d.connection_id = p_connection and d.seat = p_seat and d.message_id = any(p_ids);
  end if;
  select coalesce(jsonb_agg(d.message_id order by d.seq), '[]'::jsonb) into gaps from agent_room_delivery d
   where d.owner_id = p_owner and d.connection_id = p_connection and d.seat = p_seat and d.acked_at is null and d.seq < coalesce(top, 0);
  update agent_seat set last_ack_at = clock_timestamp() where connection_id = p_connection and seat = p_seat;
  return jsonb_build_object('acked', jsonb_array_length(done), 'received', done, 'gaps', gaps);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- DELIVER: hand this seat what it is owed. With p_wait_ms > 0 it is the held wait (0080's loop: a 50 ms look in a volatile function,
-- the tier asked again every second, at most 9 seconds a call). It answers with every unacknowledged message never handed over, or
-- handed over more than 30 seconds ago (the replay), in sequence order. p_ack acknowledges the last batch first, so a runtime's loop
-- is: wait, act, wait again with the ids it got. p_hold records the wait as presence (Holding for 25 seconds from this answer).
create or replace function continuity_room_deliver(p_owner uuid, p_connection uuid, p_seat text default '', p_wait_ms integer default 0,
  p_ack uuid[] default null, p_hold boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare a jsonb; s text := jarvis_seat(p_seat); ack jsonb; until timestamptz; asked timestamptz; out jsonb;
        replay interval := make_interval(secs => (jarvis_room_limits()->>'replay_seconds')::int);
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return a; end if;
  if not jarvis_seat_ok(s) then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  insert into agent_seat (connection_id, owner_id, seat) values (p_connection, p_owner, s) on conflict do nothing;
  ack := jarvis_room_ack(p_owner, p_connection, s, p_ack);
  until := clock_timestamp() + make_interval(secs => greatest(0, least(coalesce(p_wait_ms, 0), 9000)) / 1000.0);
  asked := clock_timestamp();
  loop
    exit when exists (select 1 from agent_room_delivery d
                       where d.connection_id = p_connection and d.seat = s and d.acked_at is null
                         and (d.last_delivered_at is null or d.last_delivered_at < clock_timestamp() - replay));
    exit when clock_timestamp() >= until;
    if clock_timestamp() - asked >= interval '1 second' then
      a := jarvis_hub_agent(p_owner, p_connection, 'talk');
      if a ? 'error' then return a; end if;
      asked := clock_timestamp();
    end if;
    perform pg_sleep(0.05);
  end loop;
  with picked as (
    select d.message_id, d.connection_id, d.seat from agent_room_delivery d
     where d.connection_id = p_connection and d.seat = s and d.acked_at is null
       and (d.last_delivered_at is null or d.last_delivered_at < clock_timestamp() - replay)
     order by d.seq limit (jarvis_room_limits()->>'batch')::int
     for update skip locked
  ), handed as (
    update agent_room_delivery d set delivered_at = coalesce(d.delivered_at, clock_timestamp()), last_delivered_at = clock_timestamp(),
           deliveries = d.deliveries + 1
      from picked p where d.message_id = p.message_id and d.connection_id = p.connection_id and d.seat = p.seat
    returning d.*
  )
  select coalesce(jsonb_agg(jarvis_room_delivered_json(m, h::agent_room_delivery) order by h.seq), '[]'::jsonb) into out
    from handed h join agent_room_message m on m.id = h.message_id;
  if p_hold then
    update agent_seat set last_wait_at = clock_timestamp(),
           holding_until = clock_timestamp() + make_interval(secs => (jarvis_room_limits()->>'hold_seconds')::int)
     where connection_id = p_connection and seat = s;
  end if;
  return jsonb_build_object('messages', out, 'seat', s, 'acked', ack, 'answered_at', clock_timestamp());
end;
$$;

-- Acknowledge without waiting (a runtime that read its messages another way).
create or replace function continuity_room_ack(p_owner uuid, p_connection uuid, p_seat text, p_ids uuid[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare a jsonb; s text := jarvis_seat(p_seat);
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return a; end if;
  if not jarvis_seat_ok(s) then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  return jarvis_room_ack(p_owner, p_connection, s, p_ids);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- POST with a seat, a purpose, as_of and a reply. 0078's rules unchanged: the talk tier, the body's bounds, a named recipient that must
-- exist (never a fall back to Everyone), a work item that must be his. A reply must name a message this connection may see; it marks
-- this seat's delivery of it Answered (and acknowledged: answering it is having it). as_of may not be in the future, nor older than a week.
create or replace function continuity_room_post_seat(p_owner uuid, p_connection uuid, p_seat text, p_body text, p_to text default null,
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

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- PRESENCE and THE LADDER, for Dave's Room and Hub. Owner only, writes nothing.
-- One line per seat that is owed messages: its state, worked out here from the record and never from what an assistant says.
create or replace function jarvis_seat_state(s agent_seat, late boolean, next_due timestamptz, overdue integer)
returns text language sql stable as $$
  select case
    when overdue > 0 and greatest(s.last_wait_at, s.last_ack_at, s.first_seen_at) > now() - interval '1 day' then 'unreachable'
    when s.holding_until > now() then 'holding'
    when late then 'gone_quiet'
    when next_due is not null and next_due > now() then 'scheduled'
    else 'away' end;
$$;

create or replace function room_presence()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); ackwin interval := make_interval(secs => (jarvis_room_limits()->>'ack_seconds')::int);
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object('at', now(), 'seats', coalesce((select jsonb_agg(z order by z->>'name', z->>'seat') from (
    select jsonb_build_object(
      'connection_id', c.id, 'name', c.display_name, 'seat', s.seat,
      'state', jarvis_seat_state(s, coalesce(k.next_due_at is not null and now() > k.next_due_at + interval '15 minutes', false), k.next_due_at, o.overdue),
      'holding_until', s.holding_until, 'last_wait_at', s.last_wait_at, 'last_ack_at', s.last_ack_at, 'next_due_at', k.next_due_at,
      'queued', o.queued, 'unacknowledged', o.open, 'overdue', o.overdue, 'oldest_open_at', o.oldest) z
    from agent_seat s
    join agent_connection c on c.id = s.connection_id and c.owner_id = s.owner_id and c.status = 'connected'
    left join agent_checkin k on k.connection_id = c.id
    cross join lateral (
      select count(*) filter (where d.delivered_at is null)::int queued,
             count(*) filter (where d.acked_at is null)::int open,
             count(*) filter (where d.acked_at is null and d.delivered_at < now() - ackwin)::int overdue,
             min(d.queued_at) filter (where d.acked_at is null) oldest
        from agent_room_delivery d where d.connection_id = s.connection_id and d.seat = s.seat) o
    where s.owner_id = me
      and (s.seat = '' or greatest(s.first_seen_at, s.last_wait_at, s.last_ack_at, s.last_post_at)
                          > now() - make_interval(days => (jarvis_room_limits()->>'seat_days')::int))) x), '[]'::jsonb));
end;
$$;

-- The ladder for recent messages: per message, per recipient seat, Queued, Delivered, Acknowledged or Answered, with the times.
create or replace function room_ladder(p_since timestamptz default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object('at', now(), 'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'at', m.created_at,
      'to', (select coalesce(jsonb_agg(jsonb_build_object('name', c.display_name, 'seat', d.seat,
               'state', case when d.answered_at is not null then 'answered' when d.acked_at is not null then 'acknowledged'
                             when d.delivered_at is not null then 'delivered' else 'queued' end,
               'queued_at', d.queued_at, 'delivered_at', d.delivered_at, 'acked_at', d.acked_at, 'answered_at', d.answered_at,
               'deliveries', d.deliveries) order by c.display_name, d.seat), '[]'::jsonb)
             from agent_room_delivery d join agent_connection c on c.id = d.connection_id where d.message_id = m.id))
      order by m.created_at)
    from agent_room_message m where m.owner_id = me and m.created_at > coalesce(p_since, now() - interval '1 day')), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- Every assistant connected now gets its own seat, so the first post after this migration fans out to it.
insert into agent_seat (connection_id, owner_id, seat)
  select c.id, c.owner_id, '' from agent_connection c where c.status = 'connected' on conflict do nothing;

revoke all on function jarvis_room_limits() from public, anon, authenticated;
revoke all on function jarvis_room_fanout() from public, anon, authenticated, service_role;
revoke all on function jarvis_room_delivered_json(agent_room_message, agent_room_delivery) from public, anon, authenticated;
revoke all on function jarvis_room_ack(uuid, uuid, text, uuid[]) from public, anon, authenticated, service_role;
revoke all on function jarvis_seat_state(agent_seat, boolean, timestamptz, integer) from public, anon, authenticated;
revoke all on function continuity_room_deliver(uuid, uuid, text, integer, uuid[], boolean) from public, anon, authenticated;
revoke all on function continuity_room_ack(uuid, uuid, text, uuid[]) from public, anon, authenticated;
revoke all on function continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function room_presence() from public, anon, service_role;
revoke all on function room_ladder(timestamptz) from public, anon, service_role;
grant execute on function continuity_room_deliver(uuid, uuid, text, integer, uuid[], boolean) to service_role;
grant execute on function continuity_room_ack(uuid, uuid, text, uuid[]) to service_role;
grant execute on function continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) to service_role;
grant execute on function room_presence() to authenticated;
grant execute on function room_ladder(timestamptz) to authenticated;
