-- 0108: AN ASK CARRIES ITS ALTERNATIVE (his pick M076: "Inline request > Why and alternative > Decide"). PREPARED. NOT APPLIED.
-- Needs 0076 (work_request, continuity_request, jarvis_request_json).
--
-- A request already says why (`reason`). The pick also wants the alternative: what the assistant would do instead if he says no, or the
-- other option it weighed. Until now no request could carry one. This adds one optional line of words to a request, `alternative`, at most
-- 500 characters, written once when the request is asked and read back wherever the request is read (his Hub, the Room's waiting card,
-- the assistant's own status read).
--
-- WHAT IT IS NOT. It is words for him and never a second change. Approve still runs the payload and only the payload, under the
-- payload's hash; nothing reads `alternative` to act on it, and a decline runs nothing at all. So it stands beside `reason`, OUTSIDE the
-- payload hash, as `reason` always has: the hash is the promise about what his tap does, and the alternative does nothing. It cannot
-- drift under the card either: it is set in the same call that makes the request and no function changes it afterwards; a replay of the
-- same operation id answers with the first words, as it does for `reason`. A key named `alternative` INSIDE the payload is still refused
-- by 0076's shape check, as every unknown key is.
--
-- HOW. Like 0086, this assumes nothing about the text of the functions that are live: whatever `continuity_request` and
-- `jarvis_request_json` are in force are set aside whole (`..._before_0108`) and still do all of their work. The new `continuity_request`
-- checks the alternative's length first (too long, or not words: INVALID_PAYLOAD, nothing saved), hands the rest to the one set aside,
-- and writes the words on the row that call made. The new `jarvis_request_json` is the old answer with one more key. No row is rewritten.
-- Without this migration the gateway's extra key is ignored by 0076 and the app draws no line: nothing fails.
--
-- Rollback: supabase/rollback/0108_request_alternative_down.sql. Proof: supabase/tests/requestalternative.sh. Safe to run twice.
begin;

do $$
begin
  if to_regclass('public.work_request') is null then
    raise exception '0108 stopped, nothing changed. It needs 0076.';
  end if;
  if to_regprocedure('public.jarvis_request_before_0108(uuid,uuid,jsonb)') is null
     and to_regprocedure('public.continuity_request(uuid,uuid,jsonb)') is null then
    raise exception '0108 stopped, nothing changed. It needs 0076.';
  end if;
  if to_regprocedure('public.jarvis_request_json_before_0108(work_request)') is null
     and to_regprocedure('public.jarvis_request_json(work_request)') is null then
    raise exception '0108 stopped, nothing changed. It needs 0076.';
  end if;
  if to_regprocedure('public.jarvis_request_before_0108(uuid,uuid,jsonb)') is null then
    alter function public.continuity_request(uuid, uuid, jsonb) rename to jarvis_request_before_0108;
  end if;
  if to_regprocedure('public.jarvis_request_json_before_0108(work_request)') is null then
    alter function public.jarvis_request_json(work_request) rename to jarvis_request_json_before_0108;
  end if;
end $$;

alter table work_request add column if not exists alternative text;
alter table work_request drop constraint if exists work_request_alternative_check;
alter table work_request add constraint work_request_alternative_check
  check (alternative is null or length(alternative) between 1 and 500);

-- The request as every reader gets it: what was live, and the one new key (null when the assistant gave none).
create or replace function jarvis_request_json(r work_request)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jarvis_request_json_before_0108(r) || jsonb_build_object('alternative', r.alternative);
$$;

create or replace function continuity_request(p_owner uuid, p_connection uuid, p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare q jsonb := coalesce(p_request, '{}'::jsonb); alt text; r jsonb; made uuid;
begin
  -- Checked before anything is saved: a request is never made with half of what was sent.
  if q ? 'alternative' and jsonb_typeof(q->'alternative') not in ('string', 'null') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  alt := nullif(trim(coalesce(q->>'alternative', '')), '');
  if alt is not null and length(alt) > 500 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;

  r := jarvis_request_before_0108(p_owner, p_connection, q - 'alternative');

  -- Only on the request this very call made. A replay answers with what was first asked, its first words with it (the one set aside
  -- reads the row through jarvis_request_json, which now carries them).
  if alt is not null and r ? 'id' and not (r ? 'error') and coalesce(r->>'replay', '') <> 'true' then
    made := (r->>'id')::uuid;
    update work_request set alternative = alt
     where id = made and owner_id = p_owner and connection_id = p_connection and status = 'pending' and alternative is null;
  end if;
  return r;
end;
$$;

revoke all on function jarvis_request_before_0108(uuid, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function jarvis_request_json_before_0108(work_request) from public, anon, authenticated;
revoke all on function jarvis_request_json(work_request) from public, anon, authenticated;
revoke all on function continuity_request(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function continuity_request(uuid, uuid, jsonb) to service_role;

commit;
