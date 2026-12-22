-- Rollback of 0086: the checkpoint that was in force before it is put back whole. No row changes.
do $$ begin
  if to_regprocedure('public.jarvis_checkpoint_0085(uuid,uuid,uuid,integer,jsonb)') is not null then
    drop function if exists public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb);
    alter function public.jarvis_checkpoint_0085(uuid, uuid, uuid, integer, jsonb) rename to continuity_checkpoint;
    revoke all on function public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
    grant execute on function public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
  end if;
end $$;
drop function if exists jarvis_proof_missing(uuid, uuid, jsonb);
drop function if exists jarvis_track_proved(uuid);
drop function if exists jarvis_effect_proved(uuid, uuid);
