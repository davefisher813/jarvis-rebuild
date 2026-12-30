-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, in the SQL Editor, after migration 0102. It is for ONE account, the one whose sign-in
-- email is put in the marked place below.
--
-- Dave, in the Room, 26 December 2026: "We should make it so users automatically get progress trackers for builds". And 24 December:
-- "how much power the app and the agents have is the USER'S setting", "I don't want to fucking decide that for people." So 0102 sets
-- every assistant of every account to Ask Me, and this sets HIS assistants free to start a build, by his order only. Whoever runs it
-- holds his order for it in his own words; a line in a report is not that order.
--
-- What it does: every assistant that account has right now and has not removed is set free to start builds (build_grant, 'free'). An
-- assistant that already has a row is left as it is, so an Ask Me or a Never he chose himself is never written over. No other account is
-- read or changed. It prints each of his assistants with its switch when it is done.
--
-- What 'free' means: that assistant's own first step on a build is taken as approved and the record says 'standing'. Every later step
-- still needs its evidence, and the last one, verified, is still another seat's or his. Nothing else of his is opened by it.
--
-- The email is typed in the SQL Editor only. Never save this file with a real email in it, and never write his id here.
--
-- Safe to run twice: the second run changes nothing. A later run does give it to an assistant he added since, so run it once and let him
-- set a new one himself, on that assistant's page (AI Hub, the assistant, What It May Do, Start a Build).
-- To undo: he sets Ask Me on the assistant's page. Or, for all of his at once, in the editor, with his user id from auth.users:
--   delete from public.build_grant where owner_id = '<his user id>';
-- With no row an assistant asks.

-- >>>>>>>>>>  THE ONE PLACE. Put his sign-in email between the quotes.  <<<<<<<<<<
set build_free_on.email = 'PUT-HIS-SIGN-IN-EMAIL-HERE';
-- >>>>>>>>>>  Nothing below this line is edited.  <<<<<<<<<<

do $$
declare
  v_email text := lower(btrim(coalesce(current_setting('build_free_on.email', true), '')));
  n integer;
  him uuid;
begin
  if to_regclass('public.build_grant') is null or to_regclass('public.agent_connection') is null then
    raise exception 'build_free_on stopped, nothing changed. Migration 0102 is not here.';
  end if;
  if v_email = '' or v_email like 'put-%' or position('@' in v_email) = 0 then
    raise exception 'build_free_on stopped, nothing changed. Put his sign-in email in the marked place at the top first.';
  end if;
  select count(*) into n from auth.users u where lower(u.email) = v_email;
  if n = 0 then
    raise exception 'build_free_on stopped, nothing changed. No account signs in with that email.';
  end if;
  if n > 1 then
    raise exception 'build_free_on stopped, nothing changed. % accounts sign in with that email, and it must be exactly one.', n;
  end if;
  select u.id into him from auth.users u where lower(u.email) = v_email;

  insert into public.build_grant (connection_id, owner_id, build)
  select c.id, c.owner_id, 'free' from public.agent_connection c
   where c.owner_id = him and c.status <> 'revoked'
  on conflict (connection_id) do nothing;
end $$;

-- Who may start a build now. One line per assistant he has not removed. Nothing is printed when the block above stopped.
select c.display_name as name, coalesce(g.build, 'ask') as build
  from auth.users u
  join public.agent_connection c on c.owner_id = u.id and c.status <> 'revoked'
  left join public.build_grant g on g.connection_id = c.id and g.owner_id = c.owner_id
 where lower(u.email) = lower(btrim(current_setting('build_free_on.email', true)))
   and position('@' in current_setting('build_free_on.email', true)) > 0
   and (select count(*) from auth.users x where lower(x.email) = lower(btrim(current_setting('build_free_on.email', true)))) = 1
 order by lower(c.display_name), c.id;
