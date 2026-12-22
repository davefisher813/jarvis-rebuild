-- Rollback of 0087. Stop the clock first: select cron.unschedule('jarvis-knock');
drop trigger if exists agent_knock_arrived on agent_seat;
drop trigger if exists agent_knock_answered on agent_room_message;
drop function if exists jarvis_knock_arrived();
drop function if exists jarvis_knock_answered();
drop function if exists room_knock_sweep();
drop function if exists room_knock_settle(uuid, text, text, text);
drop function if exists room_knock_take();
drop function if exists jarvis_knock_due();
drop function if exists jarvis_knock_root(uuid);
drop function if exists jarvis_knock_limits();
drop table if exists agent_knock;
drop table if exists agent_knock_door;
delete from agent_flag where kind = 'knock_no_answer';
alter table agent_flag drop constraint if exists agent_flag_kind_check;
alter table agent_flag add constraint agent_flag_kind_check
  check (kind in ('unacknowledged', 'stalled', 'urgent_start_missed', 'uncertain_effect', 'urgent_unclaimed'));
