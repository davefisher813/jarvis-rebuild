-- Rollback for 0080: the held wait and the pending wake go; the Room and its messages stay (0078). room.wait falls back to its look a second.
drop function if exists continuity_room_await(uuid, uuid, timestamptz, integer);
drop function if exists continuity_room_take(uuid, uuid);
drop function if exists continuity_room_seen(uuid, uuid, timestamptz);
drop table if exists agent_room_seen;
