-- Rollback for 0075_agent_coordination.sql. Puts 0074's functions back under their own names and drops what 0075 added.
-- The feed's events of the four new kinds are deleted (they describe records that no longer exist).

drop function if exists question_answer(uuid, text, text);
drop function if exists question_seen(uuid);
drop function if exists continuity_question_applied(uuid, uuid, uuid);
drop function if exists continuity_answer(uuid, uuid, uuid, text, text);
drop function if exists continuity_ask(uuid, uuid, jsonb);
drop function if exists jarvis_question_settle(uuid, uuid, text, text, text);
drop function if exists continuity_handoff_decline(uuid, uuid, uuid, text);
drop function if exists continuity_handoff_accept(uuid, uuid, uuid, integer, boolean, text);
drop function if exists continuity_handoff_offer(uuid, uuid, uuid, uuid, jsonb);
drop function if exists continuity_release(uuid, uuid, uuid, integer);
drop function if exists continuity_claim(uuid, uuid, uuid, integer);

do $$ begin
  if to_regprocedure('jarvis_inbox_0074(uuid,uuid,bigint)') is not null then
    drop function if exists continuity_inbox(uuid, uuid, bigint);
    drop function if exists continuity_resume(uuid, uuid, uuid, bigint);
    drop function if exists continuity_checkpoint(uuid, uuid, uuid, integer, jsonb);
    drop function if exists continuity_overview();
    alter function jarvis_inbox_0074(uuid, uuid, bigint) rename to continuity_inbox;
    alter function jarvis_resume_0074(uuid, uuid, uuid, bigint) rename to continuity_resume;
    alter function jarvis_checkpoint_0074(uuid, uuid, uuid, integer, jsonb) rename to continuity_checkpoint;
    alter function jarvis_overview_0074() rename to continuity_overview;
  end if;
end $$;
revoke all on function continuity_inbox(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function continuity_inbox(uuid, uuid, bigint) to service_role;
grant execute on function continuity_resume(uuid, uuid, uuid, bigint) to service_role;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
revoke all on function continuity_overview() from public, anon;
grant execute on function continuity_overview() to authenticated;

drop function if exists jarvis_claim_json(uuid);
drop function if exists jarvis_handoff_json(work_handoff);
drop function if exists jarvis_question_json(work_question);
drop function if exists jarvis_question_key(uuid, text);
drop function if exists jarvis_coord_event(uuid, uuid, text, uuid, text, text);

drop table if exists work_question;
drop table if exists work_handoff;
drop table if exists work_claim;

-- work_event blocks updates, not deletes; the rollback removes its own kinds only.
delete from work_event where kind in ('claim', 'handoff', 'question', 'answer');
alter table work_event drop constraint if exists work_event_kind_check;
alter table work_event add constraint work_event_kind_check
  check (kind in ('work', 'status', 'ruling', 'hold', 'lift', 'checkpoint', 'artifact'));
