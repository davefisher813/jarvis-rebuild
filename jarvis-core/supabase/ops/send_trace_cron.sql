-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, right after migration 0091. Kept out of migrations/ because the migration chain runs on a
-- plain Postgres in CI, with no pg_cron.
--
-- What it makes: the two clocks of the send trace. Each minute Postgres runs send_trace_watch(), which raises or clears the flags for a
-- send that is not saved, and writes its heartbeat. Every five minutes it runs send_trace_synthetic(), the probe post that is always undone.
-- Both run inside the database: no web call, no secret, nothing in the vault.
--
-- Who watches these: room_watchdog_tick (0084's clock, 'haigen-room-watchdog') asks send_trace_guard() on every tick since 0091. If the watch
-- has not run for 3 minutes or the probe for 15, it raises send_watch_overdue. So between 0091 and this script that flag will come up after
-- 3 minutes: run this straight after.
--
-- Safe to run twice. To stop both: select cron.unschedule(jobid) from cron.job where jobname in ('haigen-send-trace-watch', 'haigen-send-trace-probe');

create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname in ('haigen-send-trace-watch', 'haigen-send-trace-probe');
select cron.schedule('haigen-send-trace-watch', '* * * * *', $job$ select public.send_trace_watch(); $job$);
select cron.schedule('haigen-send-trace-probe', '*/5 * * * *', $job$ select public.send_trace_synthetic(); $job$);

-- Once now, so the heartbeat is fresh from the first minute.
select public.send_trace_watch() as first_watch;
select public.send_trace_synthetic() as first_probe;

-- The answer: two jobs, a watch that is not overdue, a probe that went.
select (select count(*) from cron.job where jobname in ('haigen-send-trace-watch', 'haigen-send-trace-probe')) as clocks,
       public.send_trace_health() as health;
