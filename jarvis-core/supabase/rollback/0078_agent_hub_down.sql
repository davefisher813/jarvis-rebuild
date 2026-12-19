-- Rollback for 0078_agent_hub.sql. Drops the room, the check-in rows and every function 0078 added. Nothing earlier was wrapped,
-- so nothing is renamed back.

drop function if exists agent_hub_overview();
drop function if exists agent_waiting(uuid);
drop function if exists agent_hub_set(uuid, jsonb, text, jsonb);
drop function if exists room_post(text, uuid, uuid);
drop function if exists continuity_room_read(uuid, uuid, timestamptz, integer);
drop function if exists continuity_room_post(uuid, uuid, text, text, uuid);
drop function if exists continuity_checkin(uuid, uuid);
drop function if exists agent_hub_tier(uuid, uuid, text);
drop function if exists jarvis_hub_waiting(uuid, uuid);
drop function if exists jarvis_hub_agent(uuid, uuid, text);
drop function if exists jarvis_checkin_row(uuid, uuid);
drop function if exists jarvis_checkin_json(agent_checkin);
drop function if exists jarvis_room_visible(agent_room_message, uuid);
drop function if exists jarvis_room_json(agent_room_message);
drop function if exists jarvis_checkin_next(jsonb, text, timestamptz);
drop function if exists jarvis_hub_rhythm_ok(jsonb);
drop function if exists jarvis_hub_policy(uuid, uuid);
drop function if exists jarvis_hub_tier_ok(text, text);
drop function if exists jarvis_hub_actions();
drop table if exists agent_checkin;
drop table if exists agent_room_message;
