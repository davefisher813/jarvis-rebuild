-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0087 and after the deploy that carries api/_knockWorker.ts. Kept out of
-- migrations/ because the migration chain runs on a plain Postgres in CI, with no pg_cron, pg_net or vault.
--
-- What it makes: the clock that knocks. Every five seconds Postgres looks for a message owed a knock and only then calls POST /api/agent with
-- x-jarvis-worker: knock. The caller's secret is generated here, in the vault, and read inside Postgres only. The assistant's own start key is
-- NOT here: it is JARVIS_KNOCK_CLAUDE_TOKEN in Vercel. Never paste it into this editor.
--
-- Safe to run twice. To stop every knock: select cron.unschedule('jarvis-knock');   To stop one assistant's: update agent_knock_door set enabled = false.

create extension if not exists pg_net;
create extension if not exists pg_cron;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'knock_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'knock_cron_secret', 'Bearer token for POST /api/agent (x-jarvis-worker: knock)');
  end if;
end $$;

create or replace function public.knock_cron_ok(p_token text)
returns boolean language sql stable security definer set search_path = public, vault as $$
  select coalesce(nullif(p_token, '') is not null
    and p_token = (select decrypted_secret from vault.decrypted_secrets where name = 'knock_cron_secret' limit 1), false);
$$;
revoke all on function public.knock_cron_ok(text) from public, anon, authenticated;
grant execute on function public.knock_cron_ok(text) to service_role;

-- Claude's door: the scheduled task "HAiGEN Room knock (Claude on call)". Its address is not a secret; it opens nothing without its key.
-- Since 0105 a connection can have several doors, so this no longer leans on the one-door key: it makes the first door only where the
-- connection has none, and turns the one it finds back on. It never renames a door and never makes a second.
do $$
begin
  if exists (select 1 from public.agent_knock_door where connection_id = '4e37d387-3676-4886-9cc8-35ebbfcdb5ac') then
    update public.agent_knock_door set enabled = true
     where connection_id = '4e37d387-3676-4886-9cc8-35ebbfcdb5ac' and seat = 'Duet on call';
  else
    insert into public.agent_knock_door (connection_id, owner_id, kind, address, seat)
    select c.id, c.owner_id, 'claude_task', 'trig_01GpdtkE77UbHfk8ra4q4rE1', 'Duet on call'
      from public.agent_connection c where c.id = '4e37d387-3676-4886-9cc8-35ebbfcdb5ac' and c.status = 'connected';
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agent_knock_door' and column_name = 'leads') then
      execute 'update public.agent_knock_door set leads = true where connection_id = ''4e37d387-3676-4886-9cc8-35ebbfcdb5ac'' and seat = ''Duet on call''';
    end if;
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname = 'jarvis-knock';
select cron.schedule('jarvis-knock', '5 seconds', $job$
  select public.room_knock_sweep();
  select net.http_post(
    url := 'https://jarvis-rebuild.vercel.app/api/agent',
    headers := jsonb_build_object('content-type', 'application/json', 'x-jarvis-worker', 'knock', 'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'knock_cron_secret' limit 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000)
  where exists (select 1 from public.jarvis_knock_due());
$job$);

-- The answer: one door for Claude, one job.
select (select count(*) from public.agent_knock_door where enabled) as doors, (select schedule from cron.job where jobname = 'jarvis-knock') as clock;
