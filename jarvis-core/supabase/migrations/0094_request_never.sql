-- 0094: a card that waited while he set that assistant's "ask to change" to Never cannot be approved (10/10 item 08, 24 December 2026).
--
-- Found walking the whole permission table for Astra's item 08 ("Change ... permissions ... after approval. Stale approval fails").
-- 0076 refuses a tap on a card that expired, whose connection was revoked, whose work is held, or that a newer ruling or hold
-- overtook. It did not look at his tier: an assistant could ask while the tier was Ask Me, he could then set it to Never, and the
-- card it had already filed still took his Approve. Never is his word that this assistant may not ask for changes at all, so a card
-- from before that word is stale, says why, and changes nothing. The assistant reads the same reason on its own request.
--
-- What moves: one more stale reason ('never'), read by jarvis_request_stale; request_decide answers it as POLICY_NEVER, the code the
-- door already uses for a tier set to Never. Nothing else in 0076 or 0078 changes, and no row is rewritten.
-- Needs 0076 (work_request) and 0078 (jarvis_hub_policy). Safe to run twice.
begin;

do $$
begin
  if to_regclass('public.work_request') is null or to_regprocedure('jarvis_hub_policy(uuid,uuid)') is null then
    raise exception '0094 stopped, nothing changed. It needs 0076 and 0078.';
  end if;
end $$;

alter table work_request drop constraint if exists work_request_stale_reason_check;
alter table work_request add constraint work_request_stale_reason_check
  check (stale_reason is null or stale_reason in ('expired', 'revoked', 'ruling', 'held', 'changed', 'never'));

-- 0076's four reasons in 0076's order, then his tier. A tier that cannot be read is not a reason here: the connection check above it
-- already refuses a connection that is gone, and jarvis_hub_policy fills in the default for one that has no row.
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
    when jarvis_hub_policy(r.owner_id, r.connection_id)->>'request' = 'never' then 'never'
  end;
$$;

-- 0076's request_decide, word for word, with the one new answer.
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
    return jsonb_build_object('error', case why when 'expired' then 'APPROVAL_EXPIRED' when 'revoked' then 'CONNECTION_REVOKED' when 'held' then 'HELD'
                                                when 'never' then 'POLICY_NEVER' else 'STALE_SCOPE' end,
                              'stale_reason', why);
  end if;
  update work_request set status = 'approved', decided_at = now() where id = r.id returning * into r;
  return jarvis_request_json(r);
end;
$$;

revoke all on function jarvis_request_stale(work_request) from public, anon, authenticated;
revoke all on function request_decide(uuid, text, text) from public, anon, service_role;
grant execute on function request_decide(uuid, text, text) to authenticated;

commit;
