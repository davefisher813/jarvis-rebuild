-- Rollback for 0074 (the agent layer, Phase 1: continuity). Drops only what 0074 added, newest first. The records go with it:
-- export them first if they are wanted (they are the agents' working notes and the published rulings, not Dave's items).
drop function if exists hold_lift(uuid, text);
drop function if exists hold_place(jsonb);
drop function if exists ruling_publish(jsonb);
drop function if exists continuity_overview();
drop function if exists continuity_hold_record(uuid, uuid, jsonb);
drop function if exists continuity_ruling_record(uuid, uuid, jsonb);
drop function if exists continuity_checkpoint(uuid, uuid, uuid, integer, jsonb);
drop function if exists continuity_board(uuid, uuid);
drop function if exists continuity_rules(uuid, uuid, text);
drop function if exists continuity_resume(uuid, uuid, uuid, bigint);
drop function if exists continuity_inbox(uuid, uuid, bigint);
drop function if exists jarvis_rulings_in(uuid, text);
drop function if exists jarvis_work_json(work_item);
drop function if exists jarvis_hold_json(work_hold);
drop function if exists jarvis_ruling_json(ruling);
drop function if exists jarvis_continuity_agent(uuid, uuid);
drop table if exists work_event;
drop table if exists work_checkpoint;
drop table if exists work_artifact;
drop table if exists work_hold;
drop table if exists ruling;
drop table if exists work_item;
drop function if exists jarvis_continuity_feed();
drop function if exists jarvis_continuity_actor();
drop function if exists jarvis_continuity_append_only();
drop function if exists jarvis_ruling_frozen();
