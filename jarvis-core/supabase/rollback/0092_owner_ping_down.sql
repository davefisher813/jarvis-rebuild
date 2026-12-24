-- Rollback of 0092. Stop the clock first, where it was started: select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-owner-ping';
-- The ledger and his devices are removed. No message, question, request or flag is touched, and no earlier function was changed by 0092.
-- Safe to run twice.
begin;

do $$
begin
  if to_regclass('public.agent_room_message') is not null then drop trigger if exists owner_ping_message on agent_room_message; end if;
  if to_regclass('public.work_question') is not null then drop trigger if exists owner_ping_question on work_question; end if;
  if to_regclass('public.work_request') is not null then drop trigger if exists owner_ping_request on work_request; end if;
  if to_regclass('public.agent_flag') is not null then drop trigger if exists owner_ping_trouble on agent_flag; end if;
end $$;

drop index if exists owner_ping_room_idx;
drop function if exists ping_board(integer);
drop function if exists owner_ping_status(uuid);
drop function if exists owner_ping_test();
drop function if exists push_device_drop(text);
drop function if exists push_device_set(text, text, text);
drop function if exists owner_ping_sweep();
drop function if exists owner_ping_got(uuid, boolean);
drop function if exists push_device_result(uuid, boolean, boolean);
drop function if exists owner_ping_settle(uuid, text, text, integer);
drop function if exists owner_ping_take(integer);
drop function if exists owner_ping_due();
drop function if exists owner_ping_words(uuid, text, uuid);
drop function if exists owner_ping_short(text);
drop function if exists owner_ping_owed(uuid, timestamptz);
drop function if exists owner_ping_owes();
drop function if exists owner_ping_owe(uuid, text, uuid, timestamptz);
-- the kick (ops/owner_ping_cron.sql) goes with the table it is on
drop table if exists owner_ping;
drop function if exists owner_ping_kick();
drop table if exists push_device;
drop function if exists owner_ping_limits();

commit;
