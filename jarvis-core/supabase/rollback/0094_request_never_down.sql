-- Rollback of 0094. 0076's two functions come back as 0076 wrote them, and the stale reason 'never' goes.
-- A request already marked stale for that reason is kept as stale and re-labelled 'revoked', the nearest of 0076's reasons (his
-- permission for it was withdrawn); no request is reopened and no other row is touched. Safe to run twice.
begin;

update work_request set stale_reason = 'revoked' where stale_reason = 'never';
alter table work_request drop constraint if exists work_request_stale_reason_check;
alter table work_request add constraint work_request_stale_reason_check
  check (stale_reason is null or stale_reason in ('expired', 'revoked', 'ruling', 'held', 'changed'));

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

revoke all on function jarvis_request_stale(work_request) from public, anon, authenticated;
revoke all on function request_decide(uuid, text, text) from public, anon, service_role;
grant execute on function request_decide(uuid, text, text) to authenticated;

commit;
