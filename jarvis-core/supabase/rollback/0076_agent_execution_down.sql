-- Rollback for 0076_agent_execution.sql. Puts 0075's inbox and overview back under their own names and drops what 0076 added.

drop trigger if exists agent_connection_request_revoke on agent_connection;
drop function if exists jarvis_request_on_revoke();
drop function if exists request_undone(uuid);
drop function if exists request_settle(uuid, text, jsonb, text);
drop function if exists request_decide(uuid, text, text);
drop function if exists continuity_request_withdraw(uuid, uuid, text);
drop function if exists continuity_request_status(uuid, uuid, text);
drop function if exists continuity_request(uuid, uuid, jsonb);
drop function if exists continuity_preflight(uuid, uuid, text, uuid);

do $$ begin
  if to_regprocedure('jarvis_inbox_0075(uuid,uuid,bigint)') is not null then
    drop function if exists continuity_inbox(uuid, uuid, bigint);
    drop function if exists continuity_overview();
    alter function jarvis_inbox_0075(uuid, uuid, bigint) rename to continuity_inbox;
    alter function jarvis_overview_0075() rename to continuity_overview;
  end if;
end $$;
revoke all on function continuity_inbox(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function continuity_inbox(uuid, uuid, bigint) to service_role;
revoke all on function continuity_overview() from public, anon;
grant execute on function continuity_overview() to authenticated;

drop function if exists jarvis_request_json(work_request);
drop function if exists jarvis_request_stale(work_request);
drop function if exists jarvis_request_shape_ok(text, jsonb);
drop table if exists work_request;

delete from work_event where kind in ('request', 'result');
alter table work_event drop constraint if exists work_event_kind_check;
alter table work_event add constraint work_event_kind_check
  check (kind in ('work', 'status', 'ruling', 'hold', 'lift', 'checkpoint', 'artifact', 'claim', 'handoff', 'question', 'answer'));
