-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0114. Kept out of migrations/ because the migration chain runs on a
-- plain Postgres in CI, with no pg_cron.
--
-- Dave's picks of 18 December 2026, K1 to K5: one report a day at his own local time, a retry once after five minutes, and twelve
-- hours with no acknowledgment pauses new autonomous runs. This is the clock that makes any of it happen: once a minute Postgres runs
-- digest_tick(), which makes the report for every account whose time has come, owes its ping in 0092's ledger, and keeps the K4 and K5
-- clocks. Nothing leaves Postgres from here: the push itself is sent by the ping worker, which ops/owner_ping_cron.sql kicks the
-- moment the ping is owed. So for the report to reach a closed app, ops/owner_ping_cron.sql must be running too; without it the
-- report is still made, stands on Needs You, and its ping fails as EXPIRED after ten minutes (and K5 then raises the one flag).
--
-- No secret is read or written here. Safe to run twice.
-- To stop every report:  select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-digest';
-- A stopped clock makes no new report and lifts nothing: a pause already standing lifts when he opens the report, as always.

create extension if not exists pg_cron;

do $$
begin
  if to_regprocedure('public.digest_tick(timestamp with time zone)') is null or to_regclass('public.owner_digest') is null then
    raise exception 'digest_cron stopped, nothing changed. Migration 0114 is not here.';
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-digest';
select cron.schedule('jarvis-digest', '* * * * *', $job$ select public.digest_tick(); $job$);

-- The answer: the job, when the clock last looked, and how many accounts would get a report (a connected assistant or their own setting,
-- not turned off, with a known time zone).
select (select schedule from cron.job where jobname = 'jarvis-digest') as clock,
       (select last_tick_at from public.jarvis_digest_clock where id = 1) as last_tick,
       (select count(*) from (select distinct a.owner_id from public.agent_connection a where a.status = 'connected'
                              union select x.owner_id from public.owner_digest_rule x) c
         where not coalesce((select r.off from public.owner_digest_rule r where r.owner_id = c.owner_id), false)
           and public.jarvis_digest_zone(c.owner_id) is not null) as accounts;
