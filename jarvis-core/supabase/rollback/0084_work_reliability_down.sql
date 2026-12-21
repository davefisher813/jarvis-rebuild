-- Rollback of 0084 (claims under her table, actions with idempotency keys, flags, the watchdog). Every message, claim and work item stays.
-- 0075's claim comes back exactly as it was written; the lease and its generation are untouched.

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('haigen-room-watchdog'); exception when others then null; end;
  end if;
end;
$$;

drop trigger if exists work_claim_generation on work_claim;
drop trigger if exists work_checkpoint_progress on work_checkpoint;
drop trigger if exists work_stage_progress on work_stage;

drop function if exists room_flag_ack(uuid);
drop function if exists room_state();
drop function if exists room_watchdog_tick();
drop function if exists continuity_effect_settle(uuid, uuid, text, text, text);
drop function if exists continuity_effect_begin(uuid, uuid, uuid, integer, text, text, text, boolean);
drop function if exists continuity_claim_start(uuid, uuid, uuid, integer);
drop function if exists continuity_claim(uuid, uuid, uuid, integer);
drop function if exists continuity_claim_v2(uuid, uuid, uuid, integer, text, boolean);
drop function if exists jarvis_effect_json(work_effect);
drop function if exists jarvis_live_claims(uuid, uuid);
drop function if exists jarvis_claim_check(uuid, uuid, uuid, integer);
drop function if exists jarvis_flag_resolve(uuid, text, text);
drop function if exists jarvis_flag_raise(uuid, text, text, uuid, uuid, text);
drop function if exists jarvis_claim_progress();
drop function if exists jarvis_claim_generation();
drop function if exists jarvis_work_limits();

drop table if exists jarvis_watchdog;
drop table if exists work_effect;
drop table if exists agent_flag;

alter table work_claim drop column if exists started_at;
alter table work_claim drop column if exists start_due_at;
alter table work_claim drop column if exists progress_at;
alter table work_claim drop column if exists seat;
alter table work_claim drop column if exists urgent;

-- 0075's claim, as written there.
-- claim(work_id, expected_version): one atomic update. The holder renews by claiming with the version it holds; another agent
-- takes a lapsed lease with the version it read, and gets the next one. A live lease held by someone else is a conflict.
create or replace function continuity_claim(p_owner uuid, p_connection uuid, p_work uuid, p_expected_version integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; w work_item%rowtype; c work_claim%rowtype; renew boolean;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into w from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if w.status in ('done', 'cancelled') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  -- A hold on the item stops a claim (reading it is never stopped).
  if exists (select 1 from work_hold h where h.owner_id = p_owner and h.lifted_at is null and h.work_item_id = w.id) then
    return jsonb_build_object('error', 'HELD');
  end if;
  insert into work_claim (work_item_id, owner_id) values (w.id, p_owner) on conflict (work_item_id) do nothing;
  select * into c from work_claim where work_item_id = w.id;
  if p_expected_version is distinct from c.lease_version then
    return jsonb_build_object('error', 'VERSION_CONFLICT', 'claim', jarvis_claim_json(w.id), 'lease_version', c.lease_version);
  end if;
  renew := coalesce(c.holder = p_connection and c.expires_at > now(), false);
  if not renew and c.holder is not null and c.holder <> p_connection and c.expires_at > now() then
    return jsonb_build_object('error', 'CLAIMED', 'claim', jarvis_claim_json(w.id));
  end if;
  update work_claim set holder = p_connection,
         lease_version = case when renew then lease_version else lease_version + 1 end,
         expires_at = now() + interval '10 minutes',
         claimed_at = case when renew then claimed_at else now() end
   where work_item_id = w.id returning * into c;
  if not renew then
    perform jarvis_coord_event(p_owner, w.id, 'claim', w.id, w.title || ': claimed by ' || (a->>'display_name'), a->>'display_name');
  end if;
  return jsonb_build_object('work_id', w.id, 'lease_version', c.lease_version, 'expires_at', c.expires_at, 'renewed', renew,
                            'revision', w.revision, 'renew_every_seconds', 120);
end;
$$;

revoke all on function continuity_claim(uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function continuity_claim(uuid, uuid, uuid, integer) to service_role;
