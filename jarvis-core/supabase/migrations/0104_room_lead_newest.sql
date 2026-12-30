-- 0104: A SEAT WITH A BACKLOG HEARS THE NEWEST FIRST (P1, 27 December 2026).
--
-- Dave, in the Room, 27 December 2026: "Our ping system still is not instant", and "Response time has got to be under a minute in here
-- for all." Found on P1's own seat the same night: 0083 hands a seat what it has not confirmed OLDEST first, 200 at a time, again every
-- 30 seconds. A seat that fell behind (a session that ended before it confirmed, an assistant that reads and never confirms) was handed
-- the same 200 old messages on every call, about 330 KB, twice over through the connector door, and the message that had just woken it
-- was not among them. An assistant woken inside five seconds then read three-day-old messages first and answered those.
--
-- What this does, and all it does: continuity_room_deliver() hands over the NEWEST 20 a seat has not confirmed, in the order they were
-- said, and says how many more wait (`waiting`). Confirming a page brings the page before it; until then a call hands over only what is
-- new. Nothing is confirmed for anyone: a message is received only when the runtime confirms its id, exactly as 0083 settled, and one
-- not confirmed is handed over again 30 seconds later, as before. The held wait is the same function and gets the same page.
--
-- What it does not do: no row is marked, aged out or deleted. An old backlog stays owed until its seat confirms it (room_read and
-- room_ack read and confirm any of it at any time). The board's word for a message nobody confirmed is as it was.
-- Needs 0083. Safe to run twice. Undo: rollback/0104_room_lead_newest_down.sql. Proof: tests/roomlead.sh.

begin;
do $$
begin
  if to_regprocedure('public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)') is null then
    raise exception '0104 stopped, nothing changed. No continuity_room_deliver() here. It needs 0083.';
  end if;
  if position('for update skip locked' in pg_get_functiondef('public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)'::regprocedure)) = 0
     or position('jarvis_room_delivered_json' in pg_get_functiondef('public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)'::regprocedure)) = 0 then
    raise exception '0104 stopped, nothing changed. continuity_room_deliver() here is not 0083''s.';
  end if;
end $$;

-- 0083's function with its page changed and the count added. tests/roomlead.sh holds that nothing else differs.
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
  -- 0104: the page is the newest 20 this seat has not confirmed. What woke it is in the first thing it reads.
  with newest as (
    select d.message_id from agent_room_delivery d
     where d.connection_id = p_connection and d.seat = s and d.acked_at is null
     order by d.seq desc limit 20
  ), picked as (
    select d.message_id, d.connection_id, d.seat from agent_room_delivery d
     where d.connection_id = p_connection and d.seat = s and d.acked_at is null
       and d.message_id in (select n.message_id from newest n)
       and (d.last_delivered_at is null or d.last_delivered_at < clock_timestamp() - replay)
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
  -- 0104: how many more this seat has not confirmed, so a page is never mistaken for everything.
  return jsonb_build_object('messages', out, 'seat', s, 'acked', ack, 'answered_at', clock_timestamp(),
    'waiting', greatest(0, (select count(*) from agent_room_delivery d
                             where d.connection_id = p_connection and d.seat = s and d.acked_at is null) - jsonb_array_length(out)));
end;
$$;

revoke all on function continuity_room_deliver(uuid, uuid, text, integer, uuid[], boolean) from public, anon, authenticated;
grant execute on function continuity_room_deliver(uuid, uuid, text, integer, uuid[], boolean) to service_role;
commit;
