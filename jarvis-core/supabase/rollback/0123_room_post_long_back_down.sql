-- Undo of 0123: an assistant's Room message goes back to 4000 characters in jarvis_room_post_0083, and nothing else moves.
-- The same way round as 0123: the function as the database holds it, written back with the one number changed.
begin;

do $$
declare
  f regprocedure := to_regprocedure('public.jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)');
  def text; n int;
  was text := '(length\s*\(\s*btrim\s*\(\s*p_body\s*\)\s*\)\s+not\s+between\s+1\s+and\s+)50000\M';
begin
  if f is null then raise exception '0123 down stopped, nothing changed. jarvis_room_post_0083 with nine arguments is not here.'; end if;
  def := pg_get_functiondef(f);
  n := (select count(*) from regexp_matches(def, was, 'gi'));
  if n <> 1 then raise exception '0123 down stopped, nothing changed. The length check at 50000 was found % times, not once.', n; end if;
  execute regexp_replace(def, was, '\14000', 'gi');
end $$;

commit;
