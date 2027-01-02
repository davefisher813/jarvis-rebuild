-- OPS, not migration: run only after reviewed 0097, 0087 knock cron and the relay are set up.
-- Queue one after-commit wake request when an eligible post leaves ANY wake owed for this owner.
-- Due returns the oldest owed message per connection, not necessarily NEW.id. The job remains the recovery path.
-- Undo: ops/knock_kick_down.sql (leaves 0097 and the periodic recovery clock intact).
-- pg_net performs the real HTTP call after commit. Never pass message text or a wake ID.
begin;
do $$ begin
  if to_regprocedure('public.knock_cron_ok(text)') is null
     or to_regprocedure('public.jarvis_knock_due()') is null then
    raise exception 'knock_kick stopped, nothing changed. Needs knock cron and 0097.';
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name='knock_cron_secret') then
    raise exception 'knock_kick stopped, nothing changed. No existing worker secret.';
  end if;
end $$;
create or replace function public.room_knock_kick()
returns trigger language plpgsql security definer set search_path = public, vault as $$
begin
  begin
    if exists (select 1 from public.jarvis_knock_due() d where d.owner_id=new.owner_id) then
      perform net.http_post(
        url := 'https://jarvis-rebuild.vercel.app/api/agent',
        headers := jsonb_build_object('content-type','application/json','x-jarvis-worker','knock','authorization','Bearer ' ||
          (select decrypted_secret from vault.decrypted_secrets where name='knock_cron_secret' limit 1)),
        body := '{}'::jsonb, timeout_milliseconds := 20000);
    end if;
  exception when others then
    raise warning 'room_knock: kick not made (%)', sqlstate;
  end;
  return null;
end $$;
revoke all on function public.room_knock_kick() from public, anon, authenticated, service_role;
drop trigger if exists room_knock_kick on public.agent_room_message;
create trigger room_knock_kick after insert on public.agent_room_message
for each row when ((new.author_kind='user' and new.to_kind in ('everyone','agent'))
  or (new.author_kind='agent' and new.to_kind='agent' and new.purpose in ('question','assignment'))
  -- 0110: an assistant's question or assignment to everyone can call a door by its leading @Name. Harmless before 0110: nothing is due.
  or (new.author_kind='agent' and new.to_kind='everyone' and new.purpose in ('question','assignment') and left(ltrim(new.body),1)='@'))
execute function public.room_knock_kick();
commit;
