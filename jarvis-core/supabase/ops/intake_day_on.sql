-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, in the SQL Editor, after migration 0093. It is for ONE account, the one whose sign-in
-- email is put in the marked place below.
--
-- Dave, 24 December 2026: "when an agent goes into HAiGEN there's a handful of things it automatically does initially, right away".
-- And the same day: "how much power the app and the agents have is the USER'S setting", "I don't want to fucking decide that for
-- people." So 0093 gives his day to no assistant of anyone, and this turns it on for HIS assistants only, by his order.
--
-- What it does: every assistant that account has right now and has not removed is given his day (intake_grant, day free). An assistant
-- that already has a row is left as it is, so a Never he chose himself is never written over. No other account is read or changed.
-- It prints each of his assistants with its day when it is done.
--
-- The email is typed in the SQL Editor only. Never save this file with a real email in it, and never write his id here.
--
-- Safe to run twice: the second run changes nothing. A later run does give it to an assistant he added since, so run it once and
-- let him turn on a new one himself, on that assistant's page.
-- To undo: he sets Never on the assistant's page. Or, for all of his at once, in the editor, with his user id from auth.users:
--   delete from public.intake_grant where owner_id = '<his user id>';
-- With no row an assistant reads never.

-- >>>>>>>>>>  THE ONE PLACE. Put his sign-in email between the quotes.  <<<<<<<<<<
set intake_day_on.email = 'PUT-HIS-SIGN-IN-EMAIL-HERE';
-- >>>>>>>>>>  Nothing below this line is edited.  <<<<<<<<<<

do $$
declare
  v_email text := lower(btrim(coalesce(current_setting('intake_day_on.email', true), '')));
  n integer;
  him uuid;
begin
  if to_regclass('public.intake_grant') is null or to_regclass('public.agent_connection') is null then
    raise exception 'intake_day_on stopped, nothing changed. Migration 0093 is not here.';
  end if;
  if v_email = '' or v_email like 'put-%' or position('@' in v_email) = 0 then
    raise exception 'intake_day_on stopped, nothing changed. Put his sign-in email in the marked place at the top first.';
  end if;
  select count(*) into n from auth.users u where lower(u.email) = v_email;
  if n = 0 then
    raise exception 'intake_day_on stopped, nothing changed. No account signs in with that email.';
  end if;
  if n > 1 then
    raise exception 'intake_day_on stopped, nothing changed. % accounts sign in with that email, and it must be exactly one.', n;
  end if;
  select u.id into him from auth.users u where lower(u.email) = v_email;

  insert into public.intake_grant (connection_id, owner_id, day)
  select c.id, c.owner_id, 'free' from public.agent_connection c
   where c.owner_id = him and c.status <> 'revoked'
  on conflict (connection_id) do nothing;
end $$;

-- Who has his day now. One line per assistant he has not removed. Nothing is printed when the block above stopped.
select c.display_name as name, coalesce(g.day, 'never') as day
  from auth.users u
  join public.agent_connection c on c.owner_id = u.id and c.status <> 'revoked'
  left join public.intake_grant g on g.connection_id = c.id and g.owner_id = c.owner_id
 where lower(u.email) = lower(btrim(current_setting('intake_day_on.email', true)))
   and position('@' in current_setting('intake_day_on.email', true)) > 0
   and (select count(*) from auth.users x where lower(x.email) = lower(btrim(current_setting('intake_day_on.email', true)))) = 1
 order by lower(c.display_name), c.id;
