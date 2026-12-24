-- Rollback of 0090: posts hold 4000 again and room_post_once is gone. No message is changed or removed. Delivery was never touched.
-- The table's own check goes back to 4000 only when no longer message is in the Room; otherwise it stays at 50000 and the posts hold the line.
begin;

drop function if exists room_post_once(text, uuid, text);
drop index if exists agent_room_client_key_idx;
alter table agent_room_message drop column if exists client_key;

do $$
declare f text; c record;
begin
  foreach f in array array['room_post(text,uuid,uuid)', 'continuity_room_post(uuid,uuid,text,text,uuid)',
                           'jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)'] loop
    execute regexp_replace(pg_get_functiondef(('public.' || f)::regprocedure),
      '(length\s*\(\s*btrim\s*\(\s*p_body\s*\)\s*\)\s+not\s+between\s+1\s+and\s+)50000\M', '\14000', 'gi');
  end loop;
  if exists (select 1 from agent_room_message where length(btrim(body)) > 4000) then return; end if;
  for c in select conname from pg_constraint where conrelid = 'public.agent_room_message'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ~ 'length\(btrim\(body\)\).*\m50000\M' loop
    execute format('alter table public.agent_room_message drop constraint %I', c.conname);
    execute format('alter table public.agent_room_message add constraint %I check (length(btrim(body)) between 1 and 4000)', c.conname);
  end loop;
end $$;

commit;
