-- 0090: a Room message goes whole, and once. Needs 0083 and 0085; keeps 0089.
--
--   1. The body holds 50000 characters, was 4000: the table's check and every post that checks it. Each function is rewritten from the
--      definition in force here, its own length check and nothing else, so a live difference survives. A check that is not found stops it.
--   2. room_post_once(p_body, p_to, p_key): his post under a key of its own. The same key again answers with the first message; nothing is
--      written and nothing rings. The rules are room_post's, by calling it. room_post gets no overload: two of them make every call ambiguous.
--
-- Delivery is not touched: continuity_room_deliver, its batch and its replay are as 0083 and 0085 left them.
--
-- Safe to run twice, and it has to be run again after 0089 or 0089's rollback: both paste jarvis_room_post_0083 back with 4000 in it.
-- A second run finds that one check and rewrites it; what already holds 50000 is left alone.
-- Rollback: rollback/0090_room_long_messages_down.sql. Proof: tests/longroom.sh.

begin;

do $$
declare missing text;
begin
  select string_agg(n, ', ') into missing from unnest(array['agent_room_message', 'agent_room_delivery', 'agent_seat', 'work_offer']) n
   where to_regclass('public.' || n) is null;
  if missing is not null then raise exception '0090 stopped, nothing changed. Missing here: %. It needs 0083 and 0085.', missing; end if;
  select string_agg(f, ', ') into missing from unnest(array[
      'room_post(text,uuid,uuid)', 'continuity_room_post(uuid,uuid,text,text,uuid)',
      'jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)', 'jarvis_room_json(agent_room_message)']) f
   where to_regprocedure('public.' || f) is null;
  if missing is not null then raise exception '0090 stopped, nothing changed. Missing here: %. It needs 0083 and 0085.', missing; end if;
  if (select count(*) from pg_proc where proname = 'room_post' and pronamespace = 'public'::regnamespace) <> 1 then
    raise exception '0090 stopped, nothing changed. There is more than one room_post here.';
  end if;
end $$;

-- 1. The table.
do $$
declare c record; seen int := 0;
begin
  for c in select conname, pg_get_constraintdef(oid) def from pg_constraint
            where conrelid = 'public.agent_room_message'::regclass and contype = 'c' and pg_get_constraintdef(oid) ~ 'length\(btrim\(body\)\)' loop
    seen := seen + 1;
    if c.def ~ '\m50000\M' then continue; end if;
    if c.def !~ '\m4000\M' then raise exception '0090 stopped, nothing changed. The body check here reads %', c.def; end if;
    execute format('alter table public.agent_room_message drop constraint %I', c.conname);
    execute format('alter table public.agent_room_message add constraint %I check (length(btrim(body)) between 1 and 50000)', c.conname);
  end loop;
  if seen <> 1 then raise exception '0090 stopped, nothing changed. Expected one body check on agent_room_message, found %.', seen; end if;
end $$;

-- The posts. create or replace from pg_get_functiondef keeps the owner, the grants, security definer and the search path.
do $$
declare f text; def text; n int; was text := '(length\s*\(\s*btrim\s*\(\s*p_body\s*\)\s*\)\s+not\s+between\s+1\s+and\s+)4000\M';
begin
  foreach f in array array['room_post(text,uuid,uuid)', 'continuity_room_post(uuid,uuid,text,text,uuid)',
                           'jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)'] loop
    def := pg_get_functiondef(('public.' || f)::regprocedure);
    n := (select count(*) from regexp_matches(def, was, 'gi'));
    if n = 0 and def ~* replace(was, '4000', '50000') then continue; end if;
    if n <> 1 then raise exception '0090 stopped, nothing changed. The length check of % was found % times, not once.', f, n; end if;
    execute regexp_replace(def, was, '\150000', 'gi');
  end loop;
  select string_agg(p.oid::regprocedure::text, ', ') into f from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosrc ~ 'agent_room_message|room_post' and p.prosrc ~* 'p_body[^;]*between\s+1\s+and\s+4000\M';
  if f is not null then raise exception '0090 stopped, nothing changed. Another post still holds 4000: %', f; end if;
end $$;

-- 2. His post, once per key.
alter table agent_room_message add column if not exists client_key text;
alter table agent_room_message drop constraint if exists agent_room_message_client_key_check;
alter table agent_room_message add constraint agent_room_message_client_key_check check (client_key is null or length(client_key) between 1 and 80);
-- The table is append-only, so the key has to be there at the insert, and the insert is room_post's. It reads the key from the transaction.
alter table agent_room_message alter column client_key set default nullif(current_setting('haigen.room_key', true), '');
create unique index if not exists agent_room_client_key_idx on agent_room_message (owner_id, client_key) where client_key is not null;

create or replace function room_post_once(p_body text, p_to uuid, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); m agent_room_message%rowtype; out jsonb;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_key is null or length(p_key) not between 1 and 80 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  -- the second of two calls at once waits here, then finds the first one's message
  perform pg_advisory_xact_lock(hashtextextended(me::text || ':' || p_key, 90));
  select * into m from agent_room_message where owner_id = me and client_key = p_key;
  if found then return jarvis_room_json(m); end if;
  perform set_config('haigen.room_key', p_key, true);
  out := room_post(p_body, p_to);
  perform set_config('haigen.room_key', '', true);
  return out;
end;
$$;
revoke all on function room_post_once(text, uuid, text) from public, anon, service_role;
grant execute on function room_post_once(text, uuid, text) to authenticated;

commit;
