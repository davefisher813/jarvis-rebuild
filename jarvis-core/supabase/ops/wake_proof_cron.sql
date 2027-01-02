-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0111, after ops/knock_cron.sql (the clock that knocks) and ops/knock_kick.sql.
-- Kept out of migrations/ because the migration chain runs on a plain Postgres in CI, with no pg_cron.
--
-- THE NIGHTLY PROOF, WITH NOBODY AWAKE (Dave, 28 December 2026: the nightly proof passing under a minute for all agents).
-- Two jobs:
--   1. jarvis-wake-proof, once a night at 08:17 UTC (a little after three in the morning, Eastern): wake_proof_run() writes ONE question to
--      each door by name. From there it travels the path every message to a name does: the kick, the knock worker, the door.
--   2. jarvis-wake-proof-measure, every 20 seconds: wake_proof_measure() reads the times of any ping still waiting and does nothing when
--      none is. The times are the database's own stamps, so how often this looks changes no number.
-- Nothing here sends anything itself and no key is here. A proof knock is one of the day's 24 and is held when they are spent (0110); 0111 calls that night `held`.
--
-- Safe to run twice. To stop it:  select cron.unschedule(jobid) from cron.job where jobname in ('jarvis-wake-proof', 'jarvis-wake-proof-measure');
-- To run one proof now, by hand:  select public.wake_proof_run();   then, a minute or so on:  select public.wake_proof_measure();
-- (one a name a night: a second run the same UTC day writes nothing). To read it: ops/wake_proof_named.sql, or the Hub's Agents tab.

create extension if not exists pg_cron;

do $$
begin
  if to_regprocedure('public.wake_proof_run(uuid)') is null or to_regprocedure('public.wake_proof_measure()') is null then
    raise exception 'wake_proof_cron stopped, nothing changed. Migration 0111 is not here.';
  end if;
  if not exists (select 1 from cron.job where jobname = 'jarvis-knock') then
    raise exception 'wake_proof_cron stopped, nothing changed. The knock clock is not scheduled: run ops/knock_cron.sql first.';
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname in ('jarvis-wake-proof', 'jarvis-wake-proof-measure');
select cron.schedule('jarvis-wake-proof', '17 8 * * *', $job$ select public.wake_proof_run(); $job$);
select cron.schedule('jarvis-wake-proof-measure', '20 seconds', $job$ select public.wake_proof_measure(); $job$);

select jobname, schedule from cron.job where jobname like 'jarvis-wake-proof%' order by 1;
