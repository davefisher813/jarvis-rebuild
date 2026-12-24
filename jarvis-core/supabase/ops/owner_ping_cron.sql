-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0092, after ops/knock_cron.sql (it made the secret this uses) and after the
-- deploy that carries api/_pingWorker.ts. Kept out of migrations/ because the migration chain runs on a plain Postgres in CI, with no
-- pg_cron, pg_net or vault.
--
-- Dave, 24 December 2026: "The ping system has to be flawless though. We really, really have to focus on that."
--
-- What it makes, two ways to the same worker (POST /api/agent with x-jarvis-worker: ping):
--   1. THE KICK. The moment a ping is owed (a due row lands in owner_ping) Postgres calls the worker. pg_net sends after the commit, so
--      the post that owed the ping is never held up, and a kick that cannot be made is a warning in the log, never an error in the post.
--   2. THE CLOCK. Every five seconds Postgres runs owner_ping_sweep() and calls the worker only when something is still due: a kick that
--      was lost, a send that failed and is owed another try, a worker that died.
-- The caller's secret is the one ops/knock_cron.sql put in the vault (knock_cron_secret), read inside Postgres only. The push keys are NOT
-- here: they are in Vercel. Never paste one into this editor.
--
-- Safe to run twice. To stop every ping:  select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-owner-ping';
--                                         drop trigger if exists owner_ping_kick on public.owner_ping;
-- Pings are still written while it is stopped and fail as EXPIRED after ten minutes of nobody sending them, the next time the sweep runs.

create extension if not exists pg_net;
create extension if not exists pg_cron;

do $$
begin
  if to_regclass('public.owner_ping') is null or to_regprocedure('public.owner_ping_due()') is null then
    raise exception 'owner_ping_cron stopped, nothing changed. Migration 0092 is not here.';
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'knock_cron_secret') then
    raise exception 'owner_ping_cron stopped, nothing changed. The vault has no knock_cron_secret: run ops/knock_cron.sql first.';
  end if;
end $$;

-- The kick. Only when pg_net is here; it never raises into the insert that fired it.
create or replace function public.owner_ping_kick()
returns trigger language plpgsql security definer set search_path = public, vault as $$
begin
  begin
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
      perform net.http_post(
        url := 'https://jarvis-rebuild.vercel.app/api/agent',
        headers := jsonb_build_object('content-type', 'application/json', 'x-jarvis-worker', 'ping', 'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'knock_cron_secret' limit 1)),
        body := '{}'::jsonb,
        timeout_milliseconds := 20000);
    end if;
  exception when others then
    raise warning 'owner_ping: the kick was not made (%)', sqlstate;
  end;
  return null;
end;
$$;
revoke all on function public.owner_ping_kick() from public, anon, authenticated, service_role;

drop trigger if exists owner_ping_kick on public.owner_ping;
create trigger owner_ping_kick after insert on public.owner_ping for each row when (new.state = 'due') execute function public.owner_ping_kick();

select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-owner-ping';
select cron.schedule('jarvis-owner-ping', '5 seconds', $job$
  select public.owner_ping_sweep();
  select net.http_post(
    url := 'https://jarvis-rebuild.vercel.app/api/agent',
    headers := jsonb_build_object('content-type', 'application/json', 'x-jarvis-worker', 'ping', 'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'knock_cron_secret' limit 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000)
  where exists (select 1 from public.owner_ping_due());
$job$);

-- The answer: one kick, one job, and what is due right now.
select (select count(*) from pg_trigger where tgname = 'owner_ping_kick' and not tgisinternal) as kicks,
       (select schedule from cron.job where jobname = 'jarvis-owner-ping') as clock,
       (select count(*) from public.owner_ping_due()) as due_now;
