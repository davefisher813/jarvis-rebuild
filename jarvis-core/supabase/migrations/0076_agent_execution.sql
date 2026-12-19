-- 0076: THE AGENT LAYER, PHASE 3: EXECUTION (Alfred's order, 2026-12-19, Astra's build order step 3). PREPARED. NOT APPLIED.
-- Needs 0074 and 0075.
--
-- Astra: "Connect execution to the existing approval flow, permissions, record and Undo. Test stale approvals, mid-job revocation
-- and a crash after the provider accepts." Alfred 5: "approval cards carry the actual payload." Dave's approval ruling (18 Dec):
-- "Keep unattended remote execution off." So an outside agent never writes. It REQUESTS one change from a closed menu, with an
-- operation id it keeps; the request waits as a card on the AI Hub carrying the exact payload; Dave's tap, bound to the payload's
-- hash, approves it once; the app makes the change through the same writer the chat's cards use, with its record and its Undo;
-- and the outcome comes back to the request, which the agent reads by its operation id and never has to repeat.
--
--   preflight   what an operation would need before anyone asks: the card, or a refusal and why. Nothing is ever free here.
--   request     task.create, task.update (with the task as the agent saw it), decision.capture. Nothing else: no delete, no send, no
--               calendar, no money (the ruling's card-always list is not offered to an outside agent at all in this phase).
--   stale       a card is refused at the tap, never silently run, when: it is past its seven days; the agent's connection is no
--               longer connected (revocation mid-job); a ruling or a hold was recorded after it was asked; its work is on hold. The
--               app also refuses it when the task is no longer what the agent saw (execute.ts reads the record once more).
--   crash       approval is written before the change is made. A request approved and never settled is reported to the app on its
--               next read as unsettled, and the app looks for the change before saying whether it landed: it never runs it twice.
--
-- Rollback: supabase/rollback/0076_agent_execution_down.sql. Proof: supabase/tests/execution.sh.

create table if not exists work_request (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  connection_id uuid not null,
  agent_display text not null check (length(agent_display) between 1 and 120),
  work_item_id uuid,
  request_id text not null check (length(request_id) between 1 and 128),
  operation text not null check (operation in ('task.create', 'task.update', 'decision.capture')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and length(payload::text) <= 8192),
  payload_hash text not null,
  target_item_id uuid,
  reason text check (reason is null or length(reason) between 1 and 1000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'done', 'failed', 'declined', 'stale', 'cancelled', 'undone')),
  stale_reason text check (stale_reason is null or stale_reason in ('expired', 'revoked', 'ruling', 'held', 'changed')),
  -- The feed's sequence when it was asked: a ruling or a hold recorded after it makes the card stale.
  asked_at_seq bigint not null default 0,
  expires_at timestamptz not null default now() + interval '7 days',
  decided_at timestamptz,
  settled_at timestamptz,
  result jsonb check (result is null or (jsonb_typeof(result) = 'object' and length(result::text) <= 4096)),
  error text check (error is null or length(error) <= 300),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (owner_id, connection_id, request_id),
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade,
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete set null (work_item_id),
  check ((operation = 'task.update') = (target_item_id is not null)),
  check (status <> 'stale' or stale_reason is not null)
);
create index if not exists work_request_open_idx on work_request (owner_id) where status in ('pending', 'approved');

alter table work_request enable row level security;
revoke all on table work_request from public;
revoke all on table work_request from anon, authenticated;
grant select on table work_request to authenticated;
grant all on table work_request to service_role;
drop policy if exists work_request_select on work_request;
create policy work_request_select on work_request for select using (owner_id = auth.uid());

alter table work_event drop constraint if exists work_event_kind_check;
alter table work_event add constraint work_event_kind_check
  check (kind in ('work', 'status', 'ruling', 'hold', 'lift', 'checkpoint', 'artifact', 'claim', 'handoff', 'question', 'answer',
                  'request', 'result'));

-- ---------------------------------------------------------------------------
-- Helpers (internal).
-- ---------------------------------------------------------------------------

-- The payload each operation takes, and nothing else (the gateway checks the same shape first).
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
    else false end;
$$;

-- Why a card can no longer be approved, or null.
create or replace function jarvis_request_stale(r work_request)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when r.expires_at <= now() then 'expired'
    when not exists (select 1 from agent_connection c where c.id = r.connection_id and c.status = 'connected') then 'revoked'
    when r.work_item_id is not null and exists (select 1 from work_hold h where h.owner_id = r.owner_id and h.work_item_id = r.work_item_id and h.lifted_at is null) then 'held'
    when exists (select 1 from work_event e where e.owner_id = r.owner_id and e.seq > r.asked_at_seq and e.kind in ('ruling', 'hold')) then 'ruling'
  end;
$$;

-- A request's own failure words ride as 'failure', never 'error': every reader of these functions takes a top-level 'error' key as the
-- call's refusal (the app's callCommand, the gateway's errorOf), and a request record that failed is still a record, read fine.
create or replace function jarvis_request_json(r work_request)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'request_id', r.request_id, 'operation', r.operation, 'payload', r.payload, 'payload_hash', r.payload_hash,
    'work_item_id', r.work_item_id, 'work_title', (select title from work_item where id = r.work_item_id), 'agent', r.agent_display,
    'reason', r.reason, 'status', r.status, 'stale_reason', coalesce(r.stale_reason, case when r.status = 'pending' then jarvis_request_stale(r) end),
    'created_at', r.created_at, 'expires_at', r.expires_at, 'decided_at', r.decided_at, 'settled_at', r.settled_at,
    'result', r.result, 'failure', r.error);
$$;

-- ---------------------------------------------------------------------------
-- The agent's side (service role; the gateway passes the owner and connection the token resolved to).
-- ---------------------------------------------------------------------------

-- The permission preflight. Same questions as the request asks, answered before anyone asks.
create or replace function continuity_preflight(p_owner uuid, p_connection uuid, p_operation text, p_work uuid default null)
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
    when p_operation not in ('task.create', 'task.update', 'decision.capture') then 'NOT_OFFERED'
    when not ('propose' = any(c.verified_capabilities)) then 'CAPABILITY_UNVERIFIED'
    when c.mode = 'read_only' then 'MODE_CEILING'
    when p_work is not null and exists (select 1 from work_hold h where h.owner_id = p_owner and h.work_item_id = p_work and h.lifted_at is null) then 'HELD'
  end;
  return jsonb_build_object('operation', p_operation, 'allowed', why is null,
    -- Never free: Dave's ruling keeps unattended remote execution off.
    'approval', case when why is null then 'card' else 'none' end,
    'refused', why,
    'card_lasts_days', 7);
end;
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
  h := encode(sha256(convert_to(pl::text, 'UTF8')), 'hex');

  -- One operation id is one request: the same again is a replay with its live state; different content under it is refused.
  select * into existing from work_request where owner_id = p_owner and connection_id = p_connection and request_id = q->>'request_id';
  if found then
    if existing.payload_hash <> h or existing.operation <> op then return jsonb_build_object('error', 'IDEMPOTENCY_CONFLICT'); end if;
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
  insert into work_request (owner_id, connection_id, agent_display, work_item_id, request_id, operation, payload, payload_hash, target_item_id, reason, asked_at_seq)
  values (p_owner, p_connection, a->>'display_name', work, q->>'request_id', op, pl, h, target, nullif(trim(coalesce(q->>'reason', '')), ''), mark)
  returning id into rid;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (p_owner, work, 'request', rid, left('Asks to ' || replace(op, '.', ' ') || coalesce(': ' || coalesce(pl->>'text', pl->'change'->>'text', pl->>'decision'), ''), 300), a->>'display_name');
  return jsonb_build_object('id', rid, 'request_id', q->>'request_id', 'status', 'pending', 'approval', 'card', 'payload_hash', h);
end;
$$;

-- The state of a request by the agent's own operation id: after a timeout the agent asks this, never sends it again blind.
create or replace function continuity_request_status(p_owner uuid, p_connection uuid, p_request_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare a jsonb; r work_request%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into r from work_request where owner_id = p_owner and connection_id = p_connection and request_id = p_request_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jarvis_request_json(r);
end;
$$;

create or replace function continuity_request_withdraw(p_owner uuid, p_connection uuid, p_request_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; r work_request%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  update work_request set status = 'cancelled', settled_at = now()
   where owner_id = p_owner and connection_id = p_connection and request_id = p_request_id and status = 'pending'
  returning * into r;
  if r.id is null then return jsonb_build_object('error', 'VERSION_CONFLICT'); end if;
  return jsonb_build_object('request_id', r.request_id, 'status', 'cancelled');
end;
$$;

-- ---------------------------------------------------------------------------
-- The person's side (signed in).
-- ---------------------------------------------------------------------------

-- His tap, bound to the hash of the payload the card drew. Approved once; written BEFORE the app makes the change, so a crash in
-- between leaves an approved request the app checks on its next read, never one it runs again.
create or replace function request_decide(p_request uuid, p_decision text, p_shown_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); r work_request%rowtype; why text; sw text;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  select * into r from work_request where id = p_request and owner_id = me for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.status <> 'pending' then
    -- The same tap twice (a double tap, a second device) answers what the first did.
    if r.status = 'approved' and p_decision = 'approve' and r.payload_hash = p_shown_hash then return jarvis_request_json(r) || jsonb_build_object('replay', true); end if;
    return jsonb_build_object('error', 'VERSION_CONFLICT', 'status', r.status);
  end if;
  if p_decision = 'decline' then
    update work_request set status = 'declined', decided_at = now(), settled_at = now() where id = r.id;
    insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
    values (me, r.work_item_id, 'result', r.id, left('Declined: ' || replace(r.operation, '.', ' '), 300), 'Dave');
    return jsonb_build_object('id', r.id, 'status', 'declined');
  end if;
  if p_decision <> 'approve' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if p_shown_hash is distinct from r.payload_hash then return jsonb_build_object('error', 'REVIEW_CHANGED'); end if;
  sw := jarvis_ai_switch(me);
  if sw <> 'ok' then return jsonb_build_object('error', sw); end if;
  why := jarvis_request_stale(r);
  if why is not null then
    update work_request set status = 'stale', stale_reason = why, decided_at = now(), settled_at = now() where id = r.id;
    return jsonb_build_object('error', case why when 'expired' then 'APPROVAL_EXPIRED' when 'revoked' then 'CONNECTION_REVOKED' when 'held' then 'HELD' else 'STALE_SCOPE' end,
                              'stale_reason', why);
  end if;
  update work_request set status = 'approved', decided_at = now() where id = r.id returning * into r;
  return jarvis_request_json(r);
end;
$$;

-- What happened when the app made the change: done (with the record it made), failed (nothing changed), or changed (the task was no
-- longer what the agent saw: nothing changed). An unsettled approval is settled the same way once the app has looked.
create or replace function request_settle(p_request uuid, p_outcome text, p_result jsonb default null, p_error text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); r work_request%rowtype;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  select * into r from work_request where id = p_request and owner_id = me for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.status <> 'approved' then
    if r.status in ('done', 'failed', 'stale') then return jarvis_request_json(r) || jsonb_build_object('replay', true); end if;
    return jsonb_build_object('error', 'VERSION_CONFLICT', 'status', r.status);
  end if;
  if p_outcome not in ('done', 'failed', 'changed') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  begin
    update work_request set
      status = case p_outcome when 'done' then 'done' when 'failed' then 'failed' else 'stale' end,
      stale_reason = case when p_outcome = 'changed' then 'changed' end,
      result = case when p_outcome = 'done' then p_result end,
      error = case when p_outcome <> 'done' then left(p_error, 300) end,
      settled_at = now()
     where id = r.id returning * into r;
  exception when check_violation then return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (me, r.work_item_id, 'result', r.id,
          left(case r.status when 'done' then 'Done: ' else 'Not done: ' end || coalesce(r.result->>'receipt', r.error, replace(r.operation, '.', ' ')), 300), 'Dave');
  return jarvis_request_json(r);
end;
$$;

-- His Undo of a change an agent asked for. The app has already put the record back; this says so on the request.
create or replace function request_undone(p_request uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); r work_request%rowtype;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  update work_request set status = 'undone' where id = p_request and owner_id = me and status = 'done' returning * into r;
  if r.id is null then return jsonb_build_object('error', 'VERSION_CONFLICT'); end if;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (me, r.work_item_id, 'result', r.id, left('Undone: ' || coalesce(r.result->>'receipt', replace(r.operation, '.', ' ')), 300), 'Dave');
  return jsonb_build_object('id', r.id, 'status', 'undone');
end;
$$;

-- Revocation in the middle of a job: what was only asked is cancelled at once. An approval already given finishes in the app and is
-- recorded (the tap was his); nothing new can be approved for a connection that is not connected (jarvis_request_stale).
create or replace function jarvis_request_on_revoke()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status and new.status <> 'connected' then
    update work_request set status = 'cancelled', settled_at = now() where connection_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;
drop trigger if exists agent_connection_request_revoke on agent_connection;
create trigger agent_connection_request_revoke after update of status on agent_connection
  for each row execute function jarvis_request_on_revoke();

-- ---------------------------------------------------------------------------
-- The readers carry it: the agent's inbox, and the person's overview.
-- ---------------------------------------------------------------------------

do $$ begin
  if to_regprocedure('jarvis_inbox_0075(uuid,uuid,bigint)') is null then
    alter function continuity_inbox(uuid, uuid, bigint) rename to jarvis_inbox_0075;
    alter function continuity_overview() rename to jarvis_overview_0075;
  end if;
end $$;
revoke all on function jarvis_inbox_0075(uuid, uuid, bigint) from public, anon, authenticated, service_role;
revoke all on function jarvis_overview_0075() from public, anon, authenticated, service_role;

create or replace function continuity_inbox(p_owner uuid, p_connection uuid, p_since bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare base jsonb;
begin
  base := jarvis_inbox_0075(p_owner, p_connection, p_since);
  if base ? 'error' then return base; end if;
  -- Its own requests: every open one, and every one that moved since the cursor.
  return base || jsonb_build_object('my_requests', coalesce((select jsonb_agg(jarvis_request_json(r) order by r.created_at) from work_request r
    where r.owner_id = p_owner and r.connection_id = p_connection
      and (r.status in ('pending', 'approved') or r.id in (select e.ref_id from work_event e where e.owner_id = p_owner and e.seq > p_since and e.kind = 'result'))), '[]'::jsonb));
end;
$$;

create or replace function continuity_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); base jsonb;
begin
  base := jarvis_overview_0075();
  return base || jsonb_build_object(
    -- The cards: every pending request, newest first, each with whether it can still be approved.
    'requests', coalesce((select jsonb_agg(jarvis_request_json(r) order by r.created_at desc) from work_request r
                  where r.owner_id = me and r.status = 'pending'), '[]'::jsonb),
    -- Approved and never settled: the app looks for the change before it says anything (a crash after the tap).
    'unsettled', coalesce((select jsonb_agg(jarvis_request_json(r) order by r.decided_at) from work_request r
                  where r.owner_id = me and r.status = 'approved' and r.decided_at < now() - interval '1 minute'), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants.
-- ---------------------------------------------------------------------------

revoke all on function jarvis_request_shape_ok(text, jsonb) from public, anon, authenticated;
revoke all on function jarvis_request_stale(work_request) from public, anon, authenticated;
revoke all on function jarvis_request_json(work_request) from public, anon, authenticated;
revoke all on function jarvis_request_on_revoke() from public, anon, authenticated;
revoke all on function continuity_preflight(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function continuity_request(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function continuity_request_status(uuid, uuid, text) from public, anon, authenticated;
revoke all on function continuity_request_withdraw(uuid, uuid, text) from public, anon, authenticated;
revoke all on function continuity_inbox(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function continuity_preflight(uuid, uuid, text, uuid) to service_role;
grant execute on function continuity_request(uuid, uuid, jsonb) to service_role;
grant execute on function continuity_request_status(uuid, uuid, text) to service_role;
grant execute on function continuity_request_withdraw(uuid, uuid, text) to service_role;
grant execute on function continuity_inbox(uuid, uuid, bigint) to service_role;
revoke all on function continuity_overview() from public, anon;
revoke all on function request_decide(uuid, text, text) from public, anon, service_role;
revoke all on function request_settle(uuid, text, jsonb, text) from public, anon, service_role;
revoke all on function request_undone(uuid) from public, anon, service_role;
grant execute on function continuity_overview() to authenticated;
grant execute on function request_decide(uuid, text, text) to authenticated;
grant execute on function request_settle(uuid, text, jsonb, text) to authenticated;
grant execute on function request_undone(uuid) to authenticated;
