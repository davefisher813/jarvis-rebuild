-- Takes 0114 back: no report is made, nothing is paused, and 0092's own words answer every ping again. The page stops drawing the report
-- and its switch by itself, because the function it asks is gone. An open digest flag is closed (nothing would ever lift it). A ping already
-- written as `digest` stays in the ledger as a record, so the kinds checks keep the two words. Run ops's unschedule first:
--   select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-digest';
-- Safe to run twice.
begin;
do $$
declare held text;
begin
  -- The words that know a digest, under whatever name they stand now (0101 run after 0114 sets them aside under its own).
  select p.proname into held from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname like 'owner\_ping\_words%' and p.proname <> 'owner_ping_words_before_digest'
     and position('owner_ping_words_before_digest(' in p.prosrc) > 0 limit 1;
  if held is not null and to_regprocedure('public.owner_ping_words_before_digest(uuid, text, uuid)') is not null then
    execute format('drop function %I(uuid, text, uuid)', held);
    execute format('alter function owner_ping_words_before_digest(uuid, text, uuid) rename to %I', held);
  end if;
end $$;
drop trigger if exists digest_flag_acked on agent_flag;
update agent_flag set resolved_at = clock_timestamp() where kind = 'digest_unread' and resolved_at is null;
drop function if exists digest_ack(text);
drop function if exists digest_today();
drop function if exists digest_set(boolean, text, text);
drop function if exists digest_runs_paused(uuid);
drop function if exists digest_tick(timestamptz);
drop function if exists jarvis_digest_rule_json(uuid);
drop function if exists jarvis_digest_push_live();
drop function if exists jarvis_digest_flag_acked();
drop function if exists jarvis_digest_ack(uuid, text);
drop function if exists jarvis_digest_flag(uuid);
drop function if exists jarvis_digest_report(uuid, timestamptz);
drop function if exists jarvis_digest_build(uuid, timestamptz, timestamptz);
drop function if exists jarvis_digest_zone(uuid);
drop function if exists jarvis_digest_limits();
drop table if exists owner_digest;
drop table if exists owner_digest_rule;
drop table if exists jarvis_digest_clock;
commit;
