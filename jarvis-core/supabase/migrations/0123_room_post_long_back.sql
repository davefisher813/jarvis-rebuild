-- 0123: an assistant's Room message holds 50000 characters again. One number, in one function, and nothing else.
--
-- WHY. On the night of 1 January 2027 the wake migrations were run again from 0089 on a database already past 0090. 0089 pastes
-- jarvis_room_post_0083 back as it was before 0090, with its length check at 4000, so from that night an assistant's post over 4000
-- characters is refused (the table, his own room_post and continuity_room_post still take 50000). ops/room_post_state.sql read it
-- live on 2 January after 0122: every function present, this one at 4000.
--
-- WHAT IT DOES. It reads the function as the database holds it today and writes it back with the one number changed, the way 0090
-- did. Whatever later files added to that function (0107's seat by name) stays word for word: nothing is pasted from a file.
-- It is NOT 0090 again and it does not need 0104 after it: 0090 again would rewrite room_post_once and 0104 would have to put the
-- newer one back. On the replayed night, 0122 and this leave the database word for word as it should stand (tests/knockrestore.sh).
--
-- It stops, changing nothing, where it is not sure: the function is not here, the table does not take 50000 yet (then the number
-- is 0090's to raise, not this file's), or the length check is not found exactly once. Already at 50000, it says so and changes
-- nothing, so it is safe to run twice.
-- The wake does not need it. Rollback: rollback/0123_room_post_long_back_down.sql.

begin;

do $$
declare
  f regprocedure := to_regprocedure('public.jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)');
  def text; n int; seen int;
  was text := '(length\s*\(\s*btrim\s*\(\s*p_body\s*\)\s*\)\s+not\s+between\s+1\s+and\s+)4000\M';
begin
  if f is null then
    raise exception '0123 stopped, nothing changed. jarvis_room_post_0083 with nine arguments is not here.';
  end if;
  select count(*) into seen from pg_constraint
   where conrelid = 'public.agent_room_message'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) ~ 'length\(btrim\(body\)\)' and pg_get_constraintdef(oid) ~ '\m50000\M';
  if seen <> 1 then
    raise exception '0123 stopped, nothing changed. The table does not take 50000 yet (checks at 50000 found: %). That is 0090''s to raise, not this file''s.', seen;
  end if;
  def := pg_get_functiondef(f);
  n := (select count(*) from regexp_matches(def, was, 'gi'));
  if n = 0 and def ~* replace(was, '4000', '50000') then
    raise notice '0123: jarvis_room_post_0083 already takes 50000. Nothing changed.';
    return;
  end if;
  if n <> 1 then
    raise exception '0123 stopped, nothing changed. The length check at 4000 was found % times in jarvis_room_post_0083, not once.', n;
  end if;
  execute regexp_replace(def, was, '\150000', 'gi');
end $$;

commit;
