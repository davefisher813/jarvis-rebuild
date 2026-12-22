-- 0086: DONE CARRIES PROOF (Dave's five live tests, 21 December 2026: "done carries proof"). PREPARED. NOT APPLIED.
-- Needs 0074. Uses 0084's action ledger when it is there.
--
-- The live run found that an assistant could mark a job done with nothing to show for it. Now done needs one of: a readable artifact on the
-- job (this update's or an earlier one), a finished track, or an action settled done with its evidence. Words alone are not proof. The
-- refusal is NOT_VERIFIED, needs: proof.
--
-- Rewritten on 22 December. The first version replaced 0077's functions by name, and Alfred's check before applying found that the live 0077
-- functions are not the ones in this repo. So this one assumes nothing about them: whatever checkpoint is in force is set aside whole as
-- jarvis_checkpoint_0085 and still answers every call that passes the proof check. No 0077 function is replaced. The stages read is not
-- repaired here; that waits for the live definitions (tests/live_compare.sh).
--
-- Rollback: supabase/rollback/0086_done_carries_proof_down.sql. Proof: supabase/tests/proof.sh.

-- Stop before changing anything if the parts this reads are not here.
do $$
declare missing text;
begin
  select string_agg(n.t || '.' || n.c, ', ') into missing
    from (values ('work_item','id'), ('work_item','owner_id'), ('work_item','revision'), ('work_hold','work_item_id'), ('work_hold','lifted_at'),
                 ('work_checkpoint','work_item_id'), ('work_checkpoint','owner_id'), ('work_checkpoint','artifact_ids'),
                 ('work_artifact','id'), ('work_artifact','owner_id'), ('work_artifact','access')) n(t, c)
   where not exists (select 1 from information_schema.columns i where i.table_schema = 'public' and i.table_name = n.t and i.column_name = n.c);
  if missing is not null then raise exception '0086 stopped, nothing changed. Missing here: %', missing; end if;
  if to_regprocedure('public.jarvis_checkpoint_0085(uuid,uuid,uuid,integer,jsonb)') is null then
    if to_regprocedure('public.continuity_checkpoint(uuid,uuid,uuid,integer,jsonb)') is null then
      raise exception '0086 stopped, nothing changed. continuity_checkpoint(uuid,uuid,uuid,integer,jsonb) is not here';
    end if;
    alter function public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) rename to jarvis_checkpoint_0085;
  end if;
end $$;
revoke all on function jarvis_checkpoint_0085(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;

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

-- A finished track, read only through this repo's own 0077 signature. Where that function is not here, no track is proof.
create or replace function jarvis_track_proved(p_work uuid)
returns boolean
language plpgsql
stable
set search_path = public
as $$
declare tracks jsonb;
begin
  if to_regprocedure('public.jarvis_stages_json(uuid)') is null then return false; end if;
  execute 'select jarvis_stages_json($1)' into tracks using p_work;
  if jsonb_typeof(tracks) is distinct from 'array' then return false; end if;
  return exists (select 1 from jsonb_array_elements(tracks) t where t->'complete' = 'true'::jsonb);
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
    or coalesce(jarvis_track_proved(p_work), false)
    or coalesce(jarvis_effect_proved(p_owner, p_work), false));
$$;

create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  -- An argument about held, stale or missing work is answered by the checkpoint itself, as before.
  if p_update->>'status' = 'done' and jarvis_proof_missing(p_owner, p_work, p_update)
     and (p_work is null or exists (select 1 from work_item w where w.id = p_work and w.owner_id = p_owner and w.revision = p_expected_revision
                                      and not exists (select 1 from work_hold h where h.work_item_id = w.id and h.lifted_at is null))) then
    return jsonb_build_object('error', 'NOT_VERIFIED', 'needs', 'proof');
  end if;
  return jarvis_checkpoint_0085(p_owner, p_connection, p_work, p_expected_revision, p_update);
end;
$$;

revoke all on function jarvis_proof_missing(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function jarvis_track_proved(uuid) from public, anon, authenticated;
revoke all on function jarvis_effect_proved(uuid, uuid) from public, anon, authenticated;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
