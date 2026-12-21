-- Rollback for 0083: delivery records, seats and presence go; the Room falls back to 0080's ping and 0078's reads exactly as before.
-- The four columns 0083 added to a message are dropped with what they held (a seat, a purpose, an as_of, a reply); the messages stay.
drop trigger if exists agent_room_fanout on agent_room_message;
drop function if exists room_ladder(timestamptz);
drop function if exists room_presence();
drop function if exists jarvis_seat_state(agent_seat, boolean, timestamptz, integer);
drop function if exists continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid);
drop function if exists continuity_room_ack(uuid, uuid, text, uuid[]);
drop function if exists continuity_room_deliver(uuid, uuid, text, integer, uuid[], boolean);
drop function if exists jarvis_room_ack(uuid, uuid, text, uuid[]);
drop function if exists jarvis_room_delivered_json(agent_room_message, agent_room_delivery);
drop function if exists jarvis_room_fanout();
drop function if exists jarvis_seat_ok(text);
drop function if exists jarvis_seat(text);
drop function if exists jarvis_room_limits();
drop table if exists agent_room_delivery;
drop table if exists agent_seat;
alter table agent_room_message drop column if exists reply_to;
alter table agent_room_message drop column if exists as_of;
alter table agent_room_message drop column if exists purpose;
alter table agent_room_message drop column if exists author_seat;
