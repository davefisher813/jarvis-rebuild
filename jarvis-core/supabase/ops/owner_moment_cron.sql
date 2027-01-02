-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0112 and after ops/owner_ping_cron.sql (the clock and the kick that send
-- every ping). Kept out of migrations/ because the migration chain runs on a plain Postgres in CI, with no pg_cron.
--
-- THE INTERRUPT PING WITH THE APP SHUT. Every 30 seconds Postgres looks for a moment his phone left whose time has come and owes its ping.
-- From there it is any other ping: the kick ops/owner_ping_cron.sql made calls the sender at once, and the five-second clock is the retry.
-- No key is here and nothing is sent from this file.
--
-- Safe to run twice. To stop it:  select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-owner-moment';
-- While it is stopped his phone still leaves its moments and none is sent; one whose time passed meanwhile is written off, never sent late.

create extension if not exists pg_cron;

do $$
begin
  if to_regprocedure('public.owner_moment_sweep()') is null then
    raise exception 'owner_moment_cron stopped, nothing changed. Migration 0112 is not here.';
  end if;
  if not exists (select 1 from cron.job where jobname = 'jarvis-owner-ping') then
    raise exception 'owner_moment_cron stopped, nothing changed. The ping clock is not scheduled: run ops/owner_ping_cron.sql first.';
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-owner-moment';
select cron.schedule('jarvis-owner-moment', '30 seconds', $job$ select public.owner_moment_sweep(); $job$);

select jobname, schedule from cron.job where jobname = 'jarvis-owner-moment';
