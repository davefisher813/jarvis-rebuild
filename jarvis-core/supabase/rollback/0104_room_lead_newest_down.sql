-- Undo of 0104: a seat is handed what it has not confirmed oldest first, 200 at a time, as 0083 left it. Safe to run twice.
begin;
do $$
begin
  if to_regprocedure('public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)') is null then
    raise exception '0104 undo stopped, nothing changed. continuity_room_deliver() is not here.';
  end if;
end $$;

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

revoke all on function continuity_room_deliver(uuid, uuid, text, integer, uuid[], boolean) from public, anon, authenticated;
grant execute on function continuity_room_deliver(uuid, uuid, text, integer, uuid[], boolean) to service_role;
commit;
