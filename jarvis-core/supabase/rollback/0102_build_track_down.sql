-- Rollback of 0102. The three doors go back to what was under them, the stage functions go back to 0088's, word for word, and what
-- 0102 added is removed: the word a job said it is (work_item.track, work_item.scope) and his switch for starting a build (build_grant).
--
-- Said plainly: this DELETES every assistant's build switch and every job's declared track. A stage already recorded stays, so a job
-- with stages still wears its tracker; a declared job with no stage yet goes back to a plain line. Safe to run twice.
begin;

do $$
begin
  if to_regprocedure('public.jarvis_checkpoint_0101(uuid,uuid,uuid,integer,jsonb)') is not null then
    drop function if exists public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb);
    alter function public.jarvis_checkpoint_0101(uuid, uuid, uuid, integer, jsonb) rename to continuity_checkpoint;
    revoke all on function public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
    grant execute on function public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
  end if;
  if to_regprocedure('public.jarvis_resume_0101(uuid,uuid,uuid,bigint)') is not null then
    drop function if exists public.continuity_resume(uuid, uuid, uuid, bigint);
    alter function public.jarvis_resume_0101(uuid, uuid, uuid, bigint) rename to continuity_resume;
    revoke all on function public.continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
    grant execute on function public.continuity_resume(uuid, uuid, uuid, bigint) to service_role;
  end if;
  if to_regprocedure('public.jarvis_overview_0101()') is not null then
    drop function if exists public.continuity_overview();
    alter function public.jarvis_overview_0101() rename to continuity_overview;
    revoke all on function public.continuity_overview() from public, anon;
    -- As 0088 left it: closed to public and anon, and the two signed roles keep what the project gives a new function.
    grant execute on function public.continuity_overview() to authenticated, service_role;
  end if;
end $$;

drop trigger if exists work_item_declare on work_item;
drop function if exists jarvis_work_declare();
drop function if exists build_grants();
drop function if exists build_grant_set(uuid, text);

-- 0088's three, as 0088 wrote them.
create or replace function jarvis_track_json(p_work uuid, p_track text)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare ord text[] := jarvis_stage_order(p_track); st text; l record; reached text; at timestamptz; failed jsonb; stages jsonb := '[]'::jsonb;
begin
  if not exists (select 1 from work_stage where work_item_id = p_work and track = p_track) then return null; end if;
  foreach st in array ord loop
    select * into l from jarvis_stage_latest(p_work, p_track) x where x.stage = st;
    if not found then exit; end if;
    stages := stages || jsonb_build_object('stage', st, 'outcome', l.outcome, 'evidence', l.evidence, 'evidence_ref', l.evidence_ref,
                                           'by', l.actor_display, 'at', l.created_at);
    if l.outcome = 'failed' then
      failed := jsonb_build_object('stage', st, 'evidence', l.evidence, 'by', l.actor_display, 'at', l.created_at);
      exit;
    end if;
    reached := st; at := l.created_at;
  end loop;
  return jsonb_build_object('track', p_track, 'reached', reached, 'reached_at', at, 'last', ord[array_length(ord, 1)],
    'complete', reached = ord[array_length(ord, 1)], 'failed', failed, 'stages', stages);
end;
$$;

create or replace function jarvis_stage_write(p_owner uuid, p_conn uuid, p_actor text, p_work uuid, p_stage jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tr text := p_stage->>'track'; st text := p_stage->>'stage'; oc text := coalesce(p_stage->>'outcome', 'reached');
  ev text := p_stage->>'evidence'; ref text := p_stage->>'evidence_ref';
  ord text[]; pos int; prev text; l record; c work_claim%rowtype; new_id uuid; maker uuid;
begin
  if jsonb_typeof(p_stage) is distinct from 'object' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if (select bool_or(k not in ('track', 'stage', 'outcome', 'evidence', 'evidence_ref')) from jsonb_object_keys(p_stage) k) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  ord := jarvis_stage_order(tr);
  pos := array_position(ord, st);
  if ord is null or pos is null or oc not in ('reached', 'failed') or coalesce(length(ev), 0) not between 1 and 1000
     or (ref is not null and length(ref) not between 1 and 500) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  perform 1 from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if exists (select 1 from work_hold h where h.owner_id = p_owner and h.work_item_id = p_work and h.lifted_at is null) then
    return jsonb_build_object('error', 'HELD');
  end if;
  if p_conn is not null then
    select * into c from work_claim where work_item_id = p_work and owner_id = p_owner;
    if found and c.holder is not null and c.holder <> p_conn and c.expires_at > now() then
      return jsonb_build_object('error', 'CLAIMED');
    end if;
  end if;
  -- In order: the stage before it is reached (its newest record).
  if pos > 1 then
    prev := ord[pos - 1];
    select * into l from jarvis_stage_latest(p_work, tr) x where x.stage = prev;
    if not found or l.outcome <> 'reached' then
      return jsonb_build_object('error', 'STAGE_SKIPPED', 'needs', prev);
    end if;
  end if;
  -- Approval is Dave's: an agent cites one of his own rulings in force, by id, or it does not record it.
  if st = 'approved' and p_conn is not null then
    if oc = 'failed' then return jsonb_build_object('error', 'APPROVAL_REQUIRED'); end if;
    if ref is null or ref !~ '^[0-9a-f-]{36}$' or not exists (
      select 1 from ruling r where r.id = ref::uuid and r.owner_id = p_owner and r.status = 'active' and r.source_kind = 'direct') then
      return jsonb_build_object('error', 'APPROVAL_REQUIRED');
    end if;
  end if;
  -- Verification is never the maker's own word.
  if st in ('verified', 'read_back') and p_conn is not null and oc = 'reached' then
    for maker in select distinct s.recorded_by_connection from work_stage s
                  where s.work_item_id = p_work and s.track = tr and s.outcome = 'reached'
                    and s.stage in ('implemented', 'deployed', 'written') and s.recorded_by_connection is not null loop
      if maker = p_conn then return jsonb_build_object('error', 'SELF_VERIFY'); end if;
    end loop;
  end if;
  insert into work_stage (owner_id, work_item_id, track, stage, outcome, evidence, evidence_ref, recorded_by_kind, recorded_by_connection, actor_display)
  values (p_owner, p_work, tr, st, oc, ev, ref, case when p_conn is null then 'user' else 'agent' end, p_conn, p_actor)
  returning work_stage.id into new_id;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (p_owner, p_work, 'stage', new_id,
          left(initcap(replace(st, '_', ' ')) || case when oc = 'failed' then ' failed: ' else ': ' end || ev, 300), p_actor);
  return jsonb_build_object('id', new_id, 'work_item_id', p_work, 'stages', jarvis_stages_json(p_work));
end;
$$;

-- The track must be finished before done (0077), under 0086's name for it.
create or replace function jarvis_checkpoint_0085(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare t jsonb;
begin
  if p_work is not null and p_update->>'status' = 'done' then
    for t in select x from jsonb_array_elements(jarvis_stages_json(p_work)) x loop
      if not (t->>'complete')::boolean then
        return jsonb_build_object('error', 'NOT_VERIFIED', 'track', t->>'track', 'needs', t->>'last', 'reached', t->'reached');
      end if;
    end loop;
  end if;
  return jarvis_checkpoint_0075(p_owner, p_connection, p_work, p_expected_revision, p_update);
end;
$$;

revoke all on function jarvis_track_json(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_stage_write(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function jarvis_checkpoint_0085(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;
-- Last, because 0102's stage function read it until the lines above replaced that function.
drop function if exists build_tier_of(uuid, uuid);

drop table if exists build_grant;
alter table work_item drop constraint if exists work_item_track_check;
alter table work_item drop constraint if exists work_item_scope_check;
alter table work_item drop column if exists track;
alter table work_item drop column if exists scope;

commit;
