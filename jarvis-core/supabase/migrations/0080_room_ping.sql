-- 0080: the Room pings (Dave's order of 20 December 2026, relayed by Alfred: "Can you make it so agents receive messages immediately.
-- Like it pings them. So they look.").
--
-- Until now room.wait looked at the Room once a second from the edge, and an assistant that was not holding a wait heard nothing
-- until its next check-in. Three functions change that, all additive; nothing in 0078 is edited:
--
--   1. continuity_room_await: the database holds the wait itself. It answers within about 50 ms of a Room message for this
--      assistant from Dave (room_post) or another assistant (continuity_room_post), never its own, or when its slice (at most nine
--      seconds, under the statement timeout) runs out. The talk tier, a revocation and the AI switch are asked again every second.
--   2. The pending wake: agent_room_seen keeps, per assistant, the time of the newest Room message it has been handed.
--      continuity_room_take hands over everything visible to it from others since then, once, and moves the mark; the gateway calls
--      it on every touch, so an assistant that was not holding a wait hears the Room first, whatever it came for.
--   3. continuity_room_seen moves the mark when a read, a held wait or a check-in handed the messages over itself.
--
-- Rollback: rollback/0080_room_ping_down.sql. Proof: tests/roomping.sh.

create table if not exists agent_room_seen (
  connection_id uuid primary key,
  owner_id uuid not null,
  seen_at timestamptz not null,
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);
alter table agent_room_seen enable row level security;
revoke all on table agent_room_seen from public, anon, authenticated;
grant all on table agent_room_seen to service_role;
-- Assistants already connected start from now: the first touch after this lands does not replay the whole Room.
insert into agent_room_seen (connection_id, owner_id, seen_at)
  select id, owner_id, clock_timestamp() from agent_connection where status <> 'revoked'
  on conflict (connection_id) do nothing;

-- The held wait. VOLATILE on purpose: every look inside the loop takes a fresh snapshot, so a message committed by another
-- session while this one waits is seen on the next look (50 ms).
create or replace function continuity_room_await(p_owner uuid, p_connection uuid, p_since timestamptz default null, p_wait_ms integer default 8000)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare a jsonb; since timestamptz := p_since; until timestamptz; asked timestamptz;
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return a; end if;
  if since is null then
    select max(m.created_at) into since from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection);
  end if;
  until := clock_timestamp() + make_interval(secs => greatest(0, least(coalesce(p_wait_ms, 8000), 9000)) / 1000.0);
  asked := clock_timestamp();
  loop
    exit when exists (select 1 from agent_room_message m
                       where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
                         and m.author_connection is distinct from p_connection
                         and (since is null or m.created_at > since));
    exit when clock_timestamp() >= until;
    if clock_timestamp() - asked >= interval '1 second' then
      a := jarvis_hub_agent(p_owner, p_connection, 'talk');
      if a ? 'error' then return a; end if;
      asked := clock_timestamp();
    end if;
    perform pg_sleep(0.05);
  end loop;
  return jsonb_build_object('messages', coalesce((select jsonb_agg(jarvis_room_json(x) order by x.created_at) from (
    select * from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
       and (since is null or m.created_at > since)
     order by m.created_at asc limit 200) x), '[]'::jsonb));
end;
$$;

create or replace function continuity_room_take(p_owner uuid, p_connection uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; mark timestamptz; msgs jsonb; newest timestamptz;
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return jsonb_build_object('messages', '[]'::jsonb); end if;
  insert into agent_room_seen (connection_id, owner_id, seen_at)
    select c.id, c.owner_id, c.created_at from agent_connection c where c.id = p_connection and c.owner_id = p_owner
    on conflict (connection_id) do nothing;
  select s.seen_at into mark from agent_room_seen s where s.connection_id = p_connection and s.owner_id = p_owner for update;
  if mark is null then return jsonb_build_object('messages', '[]'::jsonb); end if;
  select jsonb_agg(jarvis_room_json(x) order by x.created_at), max(x.created_at) into msgs, newest from (
    select * from agent_room_message m
     where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
       and m.author_connection is distinct from p_connection and m.created_at > mark
     order by m.created_at asc limit 50) x;
  if newest is null then return jsonb_build_object('messages', '[]'::jsonb); end if;
  update agent_room_seen set seen_at = newest where connection_id = p_connection;
  return jsonb_build_object('messages', msgs, 'cursor', newest);
end;
$$;

create or replace function continuity_room_seen(p_owner uuid, p_connection uuid, p_at timestamptz)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_at is null then return false; end if;
  insert into agent_room_seen (connection_id, owner_id, seen_at)
    select c.id, c.owner_id, p_at from agent_connection c where c.id = p_connection and c.owner_id = p_owner
    on conflict (connection_id) do update set seen_at = greatest(agent_room_seen.seen_at, excluded.seen_at);
  return found;
end;
$$;

revoke all on function continuity_room_await(uuid, uuid, timestamptz, integer) from public, anon, authenticated;
revoke all on function continuity_room_take(uuid, uuid) from public, anon, authenticated;
revoke all on function continuity_room_seen(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function continuity_room_await(uuid, uuid, timestamptz, integer) to service_role;
grant execute on function continuity_room_take(uuid, uuid) to service_role;
grant execute on function continuity_room_seen(uuid, uuid, timestamptz) to service_role;
