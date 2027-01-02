-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0115. Kept out of migrations/ because the migration chain runs on a
-- plain Postgres in CI, with no pg_cron.
--
-- Dave's picks of 18 December 2026, M5 and R2: what he forgets is purged from every copy the server holds inside 24 hours, and a
-- resolved receipt expires 365 days after it was resolved. This is the clock: every fifteen minutes Postgres runs timed_purge(), which
-- purges the copies of anything forgotten seven days ago or more (his ruling of 2 January 2027: "Keep my 7 days"), and deletes the
-- receipts whose 365 days are up. Nothing leaves Postgres from here and nothing is sent to anyone. What it did is in purge_log, as a
-- count and a time.
--
-- With 0116 applied it also expires 0116's reviewed marks and mail receipts, by 0116's own function. It needs no other file.
-- No secret is read or written here. Safe to run twice.
-- To stop it:  select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-timed-purge';
-- A stopped clock purges nothing and expires nothing; forgetting still deletes the record at once, as always.

create extension if not exists pg_cron;

do $$
begin
  if to_regprocedure('public.timed_purge(timestamp with time zone)') is null or to_regclass('public.forgotten_item') is null then
    raise exception 'timed_purge_cron stopped, nothing changed. Migration 0115 is not here.';
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-timed-purge';
select cron.schedule('jarvis-timed-purge', '*/15 * * * *', $job$ select public.timed_purge(); $job$);

-- The answer: the job, when the clock last looked, and how many forgotten things still wait for their purge.
select (select schedule from cron.job where jobname = 'jarvis-timed-purge') as clock,
       (select last_tick_at from public.jarvis_purge_clock where id = 1) as last_tick,
       (select count(*) from public.forgotten_item where purged_at is null) as waiting;
