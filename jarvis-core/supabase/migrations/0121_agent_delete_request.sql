-- 0121: AN ASSISTANT CAN ASK TO DELETE NAMED RECORDS (2 January 2027). PREPARED. NOT APPLIED.
-- Needs 0076 (work_request, jarvis_request_shape_ok, jarvis_request_json, jarvis_continuity_agent's chain). Independent of 0108: it
-- neither reads nor replaces continuity_request or continuity_preflight, so the two can be run in either order. Where 0078 is present
-- (jarvis_hub_policy) his tier for this assistant's asks is read here as well as at the door; without 0078 the door's check stands alone.
--
-- The order: "build the agent delete path so the 4 approved HAiGEN junk items can be cleaned out (Dave approved 'Clean it out' on Dec 30)."
-- Until now an assistant could ask for three things (0076: task.create, task.update, decision.capture) and a delete was "not offered to
-- an outside agent at all". His law did not move: delete is never a free power and "Delete always requires a card". What is new is the
-- ASK. An assistant names the records, by id, kind and the name it saw; the request waits as ONE card on his Hub naming every record;
-- only his tap moves them to the Trash (30 days, with Undo), through the app's own delete; and what happened is settled on the request.
--
--   record.delete   payload { items: [{ id, kind: task | reminder | note, title }], reason }, 1 to 20 items, each id once.
--                   Never an event, a person, money, a decision or a message: the kind list is closed here and at the gateway, and every
--                   id must be a task or a note of this owner when it is asked (NOT_FOUND otherwise, and nothing is saved).
--   never free      continuity_preflight_delete answers 'card' or a refusal, never 'free'. There is no tier at which this runs by itself.
--   the name        `title` is the name as the assistant saw it. The app checks it against the live record at his tap: a record whose name
--                   changed, or that is already gone, is skipped and said so, and nothing else is deleted in its place.
--   everything else is 0076's, unchanged: one operation id is one request (a replay answers its live state, different content under it
--                   is IDEMPOTENCY_CONFLICT), the payload's hash binds his tap, seven days, one use, stale on a revoked connection, a hold,
--                   a newer ruling or (0094) a tier set to Never. request_decide, request_settle, request_undone, request.status and
--                   request.withdraw work on the new rows as they are: none of them is replaced here.
--
-- What moves: the operation check on work_request takes one more word; jarvis_request_shape_ok learns the new payload (0076's three
-- branches word for word); two NEW functions, continuity_request_delete and continuity_preflight_delete. No row is rewritten.
-- Rollback: supabase/rollback/0121_agent_delete_request_down.sql. Proof: supabase/tests/agentdelete.sh. Safe to run twice.
begin;

do $$
begin
  if to_regclass('public.work_request') is null
     or to_regprocedure('public.jarvis_request_json(work_request)') is null
     or to_regprocedure('public.jarvis_continuity_agent(uuid,uuid)') is null then
    raise exception '0121 stopped, nothing changed. It needs 0076.';
  end if;
end $$;

alter table work_request drop constraint if exists work_request_operation_check;
alter table work_request add constraint work_request_operation_check
  check (operation in ('task.create', 'task.update', 'decision.capture', 'record.delete'));
-- 0076's other check, (operation = 'task.update') = (target_item_id is not null), already holds for the new rows: a delete request names
-- its records in the payload and keeps no single target.

-- The payload each operation takes, and nothing else (the gateway checks the same shape first). 0076's three, then the delete.
create or replace function jarvis_request_shape_ok(p_op text, p jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select jsonb_typeof(p) = 'object' and case p_op
    when 'task.create' then
      (select bool_and(k in ('text', 'due', 'priority')) from jsonb_object_keys(p) k)
      and length(coalesce(p->>'text', '')) between 1 and 500
      and (not p ? 'due' or (p->>'due') ~ '^\d{4}-\d{2}-\d{2}$')
      and (not p ? 'priority' or p->>'priority' in ('high', 'low'))
    when 'task.update' then
      (select bool_and(k in ('task_id', 'basis', 'change')) from jsonb_object_keys(p) k)
      and p ? 'task_id' and jsonb_typeof(p->'basis') = 'object' and jsonb_typeof(p->'change') = 'object'
      and (select count(*) from jsonb_object_keys(p->'change')) >= 1
      and (select bool_and(k in ('text', 'due', 'priority', 'done')) from jsonb_object_keys(p->'change') k)
      and (select bool_and(k in ('text', 'due', 'priority', 'done')) from jsonb_object_keys(p->'basis') k)
      and (not (p->'change') ? 'done' or (p->'change'->>'done') = 'true')
      and (not (p->'change') ? 'text' or length(p->'change'->>'text') between 1 and 500)
      and (not (p->'change') ? 'due' or jsonb_typeof(p->'change'->'due') = 'null' or (p->'change'->>'due') ~ '^\d{4}-\d{2}-\d{2}$')
      and (not (p->'change') ? 'priority' or jsonb_typeof(p->'change'->'priority') = 'null' or p->'change'->>'priority' in ('high', 'low'))
    when 'decision.capture' then
      (select bool_and(k in ('decision', 'why', 'ruled_out')) from jsonb_object_keys(p) k)
      and length(coalesce(p->>'decision', '')) between 1 and 500
    when 'record.delete' then
      (select bool_and(k in ('items', 'reason')) from jsonb_object_keys(p) k)
      and coalesce(jsonb_typeof(p->'reason') = 'string' and length(btrim(p->>'reason')) between 1 and 1000, false)
      -- Each test is reached only when the one before it held: a list, 1 to 20 long, of objects, each the three keys and nothing else.
      and case when jsonb_typeof(p->'items') = 'array' and jsonb_array_length(p->'items') between 1 and 20
                    and not exists (select 1 from jsonb_array_elements(p->'items') i where jsonb_typeof(i) <> 'object')
               then (select bool_and(
                        (select count(*) = 3 and bool_and(k in ('id', 'kind', 'title')) from jsonb_object_keys(i) k)
                        and coalesce(jsonb_typeof(i->'id') = 'string'
                                     and (i->>'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false)
                        and coalesce(jsonb_typeof(i->'kind') = 'string' and i->>'kind' in ('task', 'reminder', 'note'), false)
                        and coalesce(jsonb_typeof(i->'title') = 'string' and length(btrim(i->>'title')) between 1 and 200, false))
                       from jsonb_array_elements(p->'items') i)
                    -- One record, one line: the same id twice is refused, so a count on the card is a count of records.
                    and (select count(distinct i->>'id') from jsonb_array_elements(p->'items') i) = jsonb_array_length(p->'items')
               else false end
    else false end;
$$;

-- His tier for this assistant's asks, where the hub (0078) is present. Read by name at run time, so this migration needs only 0076.
create or replace function jarvis_request_delete_never(p_owner uuid, p_connection uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare t text;
begin
  if to_regprocedure('public.jarvis_hub_policy(uuid,uuid)') is null then return false; end if;
  execute 'select public.jarvis_hub_policy($1, $2)->>''request''' into t using p_owner, p_connection;
  -- A tier that cannot be read refuses: a tier is never assumed (the door's own rule, handler.ts step 4c).
  return t is null or t = 'never';
end;
$$;

-- ---------------------------------------------------------------------------
-- The agent's side (service role; the gateway passes the owner and connection the token resolved to).
-- ---------------------------------------------------------------------------

-- The preflight for a delete request: 0076's questions, and his tier. The answer is a card or a refusal. It is never free.
create or replace function continuity_preflight_delete(p_owner uuid, p_connection uuid, p_work uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare a jsonb; c agent_connection%rowtype; why text;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into c from agent_connection where id = p_connection;
  why := case
    when not ('propose' = any(c.verified_capabilities)) then 'CAPABILITY_UNVERIFIED'
    when c.mode = 'read_only' then 'MODE_CEILING'
    when jarvis_request_delete_never(p_owner, p_connection) then 'POLICY_NEVER'
    when p_work is not null and exists (select 1 from work_hold h where h.owner_id = p_owner and h.work_item_id = p_work and h.lifted_at is null) then 'HELD'
  end;
  return jsonb_build_object('operation', 'record.delete', 'allowed', why is null,
    -- Never free: a delete is always his card, at every tier.
    'approval', case when why is null then 'card' else 'none' end,
    'refused', why,
    'card_lasts_days', 7,
    'kinds', jsonb_build_array('task', 'reminder', 'note'), 'max_items', 20);
end;
$$;

-- The ask. 0076's continuity_request, step for step, for the one new operation: the same checks in the same order, the same
-- idempotency by operation id and payload hash, the same feed line, the same answer.
create or replace function continuity_request_delete(p_owner uuid, p_connection uuid, p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a jsonb; c agent_connection%rowtype; q jsonb := coalesce(p_request, '{}'::jsonb); op text; pl jsonb; h text; existing work_request%rowtype;
  work uuid; cl work_claim%rowtype; rid uuid; mark bigint; n int; said text;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into c from agent_connection where id = p_connection;
  if not ('propose' = any(c.verified_capabilities)) then return jsonb_build_object('error', 'CAPABILITY_UNVERIFIED'); end if;
  if c.mode = 'read_only' then return jsonb_build_object('error', 'MODE_CEILING'); end if;
  -- His tier, again (the door asked first): Never refuses. Anything else is a card, and only a card.
  if jarvis_request_delete_never(p_owner, p_connection) then return jsonb_build_object('error', 'POLICY_NEVER'); end if;
  op := q->>'operation'; pl := q->'payload';
  -- This door takes the one operation. The other three are continuity_request's.
  if op is distinct from 'record.delete' then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  if length(coalesce(q->>'request_id', '')) not between 1 and 128 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if pl is null or not jarvis_request_shape_ok(op, pl) or not jarvis_payload_clean(pl) or length(pl::text) > 8192 then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  h := encode(sha256(convert_to(pl::text, 'UTF8')), 'hex');

  -- One operation id is one request: the same again is a replay with its live state; different content under it is refused.
  select * into existing from work_request where owner_id = p_owner and connection_id = p_connection and request_id = q->>'request_id';
  if found then
    if existing.payload_hash <> h or existing.operation <> op then return jsonb_build_object('error', 'IDEMPOTENCY_CONFLICT'); end if;
    return jarvis_request_json(existing) || jsonb_build_object('replay', true);
  end if;

  begin
    work := (q->>'work_item_id')::uuid;
  exception when invalid_text_representation then return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  if work is not null then
    if not exists (select 1 from work_item where id = work and owner_id = p_owner) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if exists (select 1 from work_hold h2 where h2.owner_id = p_owner and h2.work_item_id = work and h2.lifted_at is null) then
      return jsonb_build_object('error', 'HELD');
    end if;
    select * into cl from work_claim where work_item_id = work;
    if found and cl.holder is not null and cl.holder <> p_connection and cl.expires_at > now() then return jsonb_build_object('error', 'CLAIMED'); end if;
  end if;
  -- Every record named is his, and is a task (a reminder is a task that carries one) or a note. Anything else, another person's record
  -- or an id that is not there: NOT_FOUND, and nothing is saved. An event, a person, a bill or a decision can never be named here.
  if exists (select 1 from jsonb_array_elements(pl->'items') i
              where not exists (select 1 from item t where t.id = (i->>'id')::uuid and t.owner_id = p_owner
                                   and t.entity_type = case i->>'kind' when 'note' then 'note' else 'task' end)) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  n := jsonb_array_length(pl->'items');
  said := 'Asks to record delete: ' || n || case when n = 1 then ' record' else ' records' end
          || coalesce(': ' || (select string_agg(btrim(i->>'title'), ', ' order by o) from jsonb_array_elements(pl->'items') with ordinality x(i, o)), '');
  select coalesce(max(seq), 0) into mark from work_event where owner_id = p_owner;
  insert into work_request (owner_id, connection_id, agent_display, work_item_id, request_id, operation, payload, payload_hash, target_item_id, reason, asked_at_seq)
  -- The reason he reads on the card is the payload's own (it is under the hash); the row's reason column carries the same words for
  -- every reader that already shows one (his alert, the intake), unless the call gave its own.
  values (p_owner, p_connection, a->>'display_name', work, q->>'request_id', op, pl, h, null,
          left(coalesce(nullif(btrim(coalesce(q->>'reason', '')), ''), btrim(pl->>'reason')), 1000), mark)
  returning id into rid;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (p_owner, work, 'request', rid, left(said, 300), a->>'display_name');
  return jsonb_build_object('id', rid, 'request_id', q->>'request_id', 'status', 'pending', 'approval', 'card', 'payload_hash', h);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: 0076's own pattern. The agent's side is the server's alone; nothing here is a browser's to call.
-- ---------------------------------------------------------------------------

revoke all on function jarvis_request_shape_ok(text, jsonb) from public, anon, authenticated;
revoke all on function jarvis_request_delete_never(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function continuity_preflight_delete(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function continuity_request_delete(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function continuity_preflight_delete(uuid, uuid, uuid) to service_role;
grant execute on function continuity_request_delete(uuid, uuid, jsonb) to service_role;

commit;
