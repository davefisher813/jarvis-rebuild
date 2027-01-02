-- READS ONLY. Changes nothing. What the Room's posts and the wake rule are on this database, so a mend is chosen from what is there
-- and not from what a run is thought to have left (2 January 2027: 0090 stopped live on a message that is in no file here).
--
-- Each line: the function as the database names it, the longest message it takes (50000, 4000, or - when it holds no limit), and what
-- it returns. Then the one check on a Room message's body. As the database should stand after 0122 and 0123:
--   continuity_room_post(uuid,uuid,text,text,uuid)                                            50000
--   jarvis_knock_due()                                                                        -      TABLE(... proof boolean)
--   jarvis_knock_owed(integer)                                                                -      TABLE(... proof boolean)
--   jarvis_room_json(agent_room_message)                                                      -
--   jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamp with time zone,uuid)   50000
--   room_post(text,uuid,uuid)                                                                 50000
--   room_post_once(text,uuid,text)                                                            -
--   room_say(text,uuid,text,text,text,uuid)                                                   -
--   agent_room_message_body_check                                                             50000
-- A line that is missing is a function that is not there. jarvis_knock_owed missing is the wake down: 0122 alone puts it back.
-- jarvis_room_post_0083 at 4000 is an assistant's post cut short (read live, 2 January 2027): 0123 alone raises it. Not 0090 again.
select 'fn' as kind, p.oid::regprocedure::text as what,
       case when pg_get_functiondef(p.oid) ~ '\m50000\M' then '50000' when pg_get_functiondef(p.oid) ~ '\m4000\M' then '4000' else '-' end as longest,
       pg_get_function_result(p.oid) as returns
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('jarvis_room_post_0083', 'room_post', 'continuity_room_post', 'room_post_once', 'room_say', 'jarvis_room_json',
                     'jarvis_knock_owed', 'jarvis_knock_due')
union all
select 'check', c.conname,
       case when pg_get_constraintdef(c.oid) ~ '\m50000\M' then '50000' when pg_get_constraintdef(c.oid) ~ '\m4000\M' then '4000' else '-' end,
       pg_get_constraintdef(c.oid)
  from pg_constraint c
 where c.conrelid = 'public.agent_room_message'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) ~ 'btrim\(body\)'
 order by 1, 2;
