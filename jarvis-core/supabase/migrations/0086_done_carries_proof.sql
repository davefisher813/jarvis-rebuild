-- 0086: DONE CARRIES PROOF, AND THE STAGES READ PUT BACK (Dave's five live tests, 21 December 2026: "done carries proof"). PREPARED. NOT APPLIED.
-- Needs 0077. Independent of 0085.
--
-- Two things the live run found on 22 December:
--   1. An assistant could mark a job done with nothing to show for it. 0077 asks for proof only once a track is begun. Now done needs one of:
--      a readable artifact on the job (this update's or an earlier one), a finished track, or an action settled done with its evidence.
--      Words alone are not proof. The refusal is NOT_VERIFIED, needs: proof.
--   2. The live database answered a job's stages as thirty six blanks where every local build answers none. The cause is not known from the
--      repo. jarvis_track_json is put back word for word, and jarvis_stages_json now returns only real tracks, so a blank cannot pass.
--      It mattered twice: 0077's refusal reads the same list, and so does the Hub.
--
-- Rollback: supabase/rollback/0086_done_carries_proof_down.sql. Proof: supabase/tests/proof.sh.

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

create or replace function jarvis_stages_json(p_work uuid)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare tracks jsonb := '[]'::jsonb; one jsonb; name text;
begin
  foreach name in array array['software', 'schedule'] loop
    one := jarvis_track_json(p_work, name);
    if jsonb_typeof(one) = 'object' then tracks := tracks || jsonb_build_array(one); end if;
  end loop;
  return tracks;
end;
$$;

-- Apart, because the action ledger is 0084's: without it, no action is proof.
create or replace function jarvis_effect_proved(p_owner uuid, p_work uuid)
returns boolean
language plpgsql
stable
set search_path = public
as $$
begin
  if to_regclass('public.work_effect') is null then return false; end if;
  return exists (select 1 from work_effect e where e.owner_id = p_owner and e.work_item_id = p_work and e.state = 'done' and e.evidence is not null);
end;
$$;

create or replace function jarvis_proof_missing(p_owner uuid, p_work uuid, p_update jsonb)
returns boolean
language sql
stable
set search_path = public
as $$
  select not (
    exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_update->'artifacts') = 'array' then p_update->'artifacts' else '[]'::jsonb end) a
             where coalesce(a->>'access', 'readable') = 'readable' and coalesce(a->>'location', '') <> '')
    or exists (select 1 from work_checkpoint c join work_artifact r on r.id = any(c.artifact_ids)
                where c.work_item_id = p_work and c.owner_id = p_owner and r.owner_id = p_owner and r.access = 'readable')
    or exists (select 1 from jsonb_array_elements(jarvis_stages_json(p_work)) t where (t->>'complete')::boolean)
    or coalesce(jarvis_effect_proved(p_owner, p_work), false));
$$;

create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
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
  -- An argument about held, stale or missing work is answered first, by the checkpoint itself, as before.
  if p_update->>'status' = 'done' and jarvis_proof_missing(p_owner, p_work, p_update) then
    if p_work is null or exists (select 1 from work_item w where w.id = p_work and w.owner_id = p_owner and w.revision = p_expected_revision
                                   and not exists (select 1 from work_hold h where h.work_item_id = w.id and h.lifted_at is null)) then
      return jsonb_build_object('error', 'NOT_VERIFIED', 'needs', 'proof');
    end if;
  end if;
  return jarvis_checkpoint_0075(p_owner, p_connection, p_work, p_expected_revision, p_update);
end;
$$;

revoke all on function jarvis_stages_json(uuid) from public, anon, authenticated;
revoke all on function jarvis_track_json(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_proof_missing(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function jarvis_effect_proved(uuid, uuid) from public, anon, authenticated;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
