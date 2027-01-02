-- Rollback of 0121. The two new functions go, and jarvis_request_shape_ok is 0076's own text again, so no delete can be asked.
-- A delete request still waiting on his card is cancelled (nothing was deleted by it, and the assistant reads 'cancelled' on its own
-- request); one he already approved or that is settled is his record of what happened and is kept as it is. While any such row is kept,
-- the operation check keeps the word 'record.delete' so the record can stand; with none, the check is 0076's three again.
-- No record of his is touched. Safe to run twice.
begin;

drop function if exists continuity_request_delete(uuid, uuid, jsonb);
drop function if exists continuity_preflight_delete(uuid, uuid, uuid);
drop function if exists jarvis_request_delete_never(uuid, uuid);

create or replace function jarvis_request_shape_ok(p_op text, p jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select jsonb_typeof(p) = 'object' and case p_op
    when 'task.create' then
      (select bool_and(k in ('text', 'due', 'priority')) from jsonb_object_keys(p) k)
      and length(coalesce(p->>'text', '')) between 1 and 500
      and (not p ? 'due' or (p->>'due') ~ '^\d{4}-\d{2}-\d{2}$')
      and (not p ? 'priority' or p->>'priority' in ('high', 'low'))
    when 'task.update' then
      (select bool_and(k in ('task_id', 'basis', 'change')) from jsonb_object_keys(p) k)
      and p ? 'task_id' and jsonb_typeof(p->'basis') = 'object' and jsonb_typeof(p->'change') = 'object'
      and (select count(*) from jsonb_object_keys(p->'change')) >= 1
      and (select bool_and(k in ('text', 'due', 'priority', 'done')) from jsonb_object_keys(p->'change') k)
      and (select bool_and(k in ('text', 'due', 'priority', 'done')) from jsonb_object_keys(p->'basis') k)
      and (not (p->'change') ? 'done' or (p->'change'->>'done') = 'true')
      and (not (p->'change') ? 'text' or length(p->'change'->>'text') between 1 and 500)
      and (not (p->'change') ? 'due' or jsonb_typeof(p->'change'->'due') = 'null' or (p->'change'->>'due') ~ '^\d{4}-\d{2}-\d{2}$')
      and (not (p->'change') ? 'priority' or jsonb_typeof(p->'change'->'priority') = 'null' or p->'change'->>'priority' in ('high', 'low'))
    when 'decision.capture' then
      (select bool_and(k in ('decision', 'why', 'ruled_out')) from jsonb_object_keys(p) k)
      and length(coalesce(p->>'decision', '')) between 1 and 500
    else false end;
$$;
revoke all on function jarvis_request_shape_ok(text, jsonb) from public, anon, authenticated;

do $$
begin
  if to_regclass('public.work_request') is null then return; end if;
  update work_request set status = 'cancelled', settled_at = now() where operation = 'record.delete' and status = 'pending';
  if not exists (select 1 from work_request where operation = 'record.delete') then
    alter table work_request drop constraint if exists work_request_operation_check;
    alter table work_request add constraint work_request_operation_check
      check (operation in ('task.create', 'task.update', 'decision.capture'));
  else
    raise notice '0121 rolled back. Delete requests already decided are kept as his record, so the operation check still takes record.delete.';
  end if;
end $$;

commit;
