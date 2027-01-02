-- Takes 0115 back: nothing is marked when he forgets, nothing is purged by a clock and no receipt expires. Forgetting still deletes the
-- row and 0060 still blanks its history, as before 0115. What was already purged stays purged: a purge cannot be taken back. The app
-- stops asking for the marks by itself, because the function it asks is gone. Run ops's unschedule first:
--   select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-timed-purge';
-- Safe to run twice.
begin;
drop trigger if exists item_forget_mark on item;
drop function if exists purge_summary();
drop function if exists timed_purge(timestamptz);
drop function if exists forgotten_list(timestamptz);
drop function if exists jarvis_purge_note(uuid, text, integer, timestamptz);
drop function if exists jarvis_purge_when(text, timestamptz);
drop function if exists jarvis_forget_mark();
drop function if exists jarvis_forget_kinds();
drop function if exists jarvis_purge_limits();
drop table if exists forgotten_item;
drop table if exists purge_log;
drop table if exists jarvis_purge_clock;
commit;
