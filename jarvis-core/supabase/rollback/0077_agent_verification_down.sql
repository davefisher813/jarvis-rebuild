-- Rollback for 0077_agent_verification.sql. Puts 0076's checkpoint, resume and overview back under their own names and drops what
-- 0077 added.

drop function if exists stage_record(uuid, text, text, text, text);
drop function if exists continuity_stage(uuid, uuid, uuid, jsonb);

do $$ begin
  if to_regprocedure('jarvis_checkpoint_0075(uuid,uuid,uuid,integer,jsonb)') is not null then
    drop function if exists continuity_checkpoint(uuid, uuid, uuid, integer, jsonb);
    drop function if exists continuity_resume(uuid, uuid, uuid, bigint);
    drop function if exists continuity_overview();
    alter function jarvis_checkpoint_0075(uuid, uuid, uuid, integer, jsonb) rename to continuity_checkpoint;
    alter function jarvis_resume_0076(uuid, uuid, uuid, bigint) rename to continuity_resume;
    alter function jarvis_overview_0076() rename to continuity_overview;
  end if;
end $$;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
grant execute on function continuity_resume(uuid, uuid, uuid, bigint) to service_role;
revoke all on function continuity_overview() from public, anon;
grant execute on function continuity_overview() to authenticated;

drop function if exists jarvis_stage_write(uuid, uuid, text, uuid, jsonb);
drop function if exists jarvis_stages_json(uuid);
drop function if exists jarvis_track_json(uuid, text);
drop function if exists jarvis_stage_latest(uuid, text);
drop function if exists jarvis_stage_order(text);
drop table if exists work_stage;

delete from work_event where kind = 'stage';
alter table work_event drop constraint if exists work_event_kind_check;
alter table work_event add constraint work_event_kind_check
  check (kind in ('work', 'status', 'ruling', 'hold', 'lift', 'checkpoint', 'artifact', 'claim', 'handoff', 'question', 'answer',
                  'request', 'result'));
