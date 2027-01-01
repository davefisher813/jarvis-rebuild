-- M076. Display-only context, never executable payload. Keep the 0076
-- operation hash and its grants. A replay cannot rewrite the alternative.
begin;
alter table work_request add column if not exists alternative text
  check (alternative is null or length(alternative) between 1 and 1000);
create or replace function jarvis_request_json(r work_request)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'request_id', r.request_id, 'operation', r.operation, 'payload', r.payload, 'payload_hash', r.payload_hash,
    'work_item_id', r.work_item_id, 'work_title', (select title from work_item where id = r.work_item_id), 'agent', r.agent_display,
    'reason', r.reason, 'alternative', r.alternative, 'status', r.status, 'stale_reason', coalesce(r.stale_reason, case when r.status = 'pending' then jarvis_request_stale(r) end),
    'created_at', r.created_at, 'expires_at', r.expires_at, 'decided_at', r.decided_at, 'settled_at', r.settled_at,
    'result', r.result, 'failure', r.error);
$$;

create or replace function continuity_request(p_owner uuid, p_connection uuid, p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a jsonb; c agent_connection%rowtype; q jsonb := coalesce(p_request, '{}'::jsonb); op text; pl jsonb; h text; existing work_request%rowtype;
  work uuid; target uuid; cl work_claim%rowtype; rid uuid; mark bigint;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into c from agent_connection where id = p_connection;
  if not ('propose' = any(c.verified_capabilities)) then return jsonb_build_object('error', 'CAPABILITY_UNVERIFIED'); end if;
  if c.mode = 'read_only' then return jsonb_build_object('error', 'MODE_CEILING'); end if;
  op := q->>'operation'; pl := q->'payload';
  if op is null or op not in ('task.create', 'task.update', 'decision.capture') then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  if length(coalesce(q->>'request_id', '')) not between 1 and 128 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if pl is null or not jarvis_request_shape_ok(op, pl) or not jarvis_payload_clean(pl) then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if q ? 'alternative' and (jsonb_typeof(q->'alternative') <> 'string'
      or length(trim(q->>'alternative')) not between 1 and 1000) then
    return jsonb_build_object('error','INVALID_PAYLOAD');
  end if;
  h := encode(sha256(convert_to(pl::text, 'UTF8')), 'hex');

  -- One operation id is one request: the same again is a replay with its live state; different content under it is refused.
  select * into existing from work_request where owner_id = p_owner and connection_id = p_connection and request_id = q->>'request_id';
  if found then
    if existing.payload_hash <> h or existing.operation <> op or existing.alternative is distinct from nullif(trim(q->>'alternative'), '') then return jsonb_build_object('error', 'IDEMPOTENCY_CONFLICT'); end if;
    return jarvis_request_json(existing) || jsonb_build_object('replay', true);
  end if;

  begin
    work := (q->>'work_item_id')::uuid;
    target := case when op = 'task.update' then (pl->>'task_id')::uuid end;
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
  if target is not null and not exists (select 1 from item where id = target and owner_id = p_owner and entity_type = 'task') then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select coalesce(max(seq), 0) into mark from work_event where owner_id = p_owner;
  insert into work_request (owner_id, connection_id, agent_display, work_item_id, request_id, operation, payload, payload_hash, target_item_id, reason, alternative, asked_at_seq)
  values (p_owner, p_connection, a->>'display_name', work, q->>'request_id', op, pl, h, target, nullif(trim(coalesce(q->>'reason', '')), ''), nullif(trim(q->>'alternative'), ''), mark)
  returning id into rid;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (p_owner, work, 'request', rid, left('Asks to ' || replace(op, '.', ' ') || coalesce(': ' || coalesce(pl->>'text', pl->'change'->>'text', pl->>'decision'), ''), 300), a->>'display_name');
  return jsonb_build_object('id', rid, 'request_id', q->>'request_id', 'status', 'pending', 'approval', 'card', 'payload_hash', h);
end;
$$;
commit;
