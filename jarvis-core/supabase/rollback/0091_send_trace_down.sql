-- Rollback of 0091. Stop the clock first, where it was started:
--   select cron.unschedule(jobid) from cron.job where jobname in ('haigen-send-trace-watch', 'haigen-send-trace-probe');
-- The watchdog goes back to the function that was in force before 0091, word for word. The trails and the flags 0091 raised are removed.
-- No message, no delivery record and no other flag is touched. Safe to run twice.
begin;

do $$
begin
  if to_regprocedure('public.jarvis_watchdog_before_0091()') is null then return; end if;
  if to_regprocedure('public.room_watchdog_tick()') is not null
     and (select prosrc from pg_proc where oid = 'public.room_watchdog_tick()'::regprocedure) ~ 'jarvis_watchdog_before_0091' then
    drop function room_watchdog_tick();
    alter function jarvis_watchdog_before_0091() rename to room_watchdog_tick;
    revoke all on function room_watchdog_tick() from public, anon, authenticated;
    grant execute on function room_watchdog_tick() to service_role;
  else
    -- another migration put its own tick back over 0091's: the kept copy is nobody's now
    drop function jarvis_watchdog_before_0091();
  end if;
end $$;

drop function if exists send_trace_guard();
drop function if exists send_trace_health();
drop function if exists send_trace_synthetic();
drop function if exists send_trace_probe_owner();
drop function if exists send_trace_watch();
drop function if exists send_trace_flag(uuid, text, text, text);
drop function if exists send_trace_owners();
drop function if exists send_trace_unsaved();
drop function if exists send_trace_step(jsonb, text);
drop function if exists send_trace_put(jsonb);
drop function if exists send_trace_row_ok(jsonb);
drop table if exists send_trace_monitor;
drop table if exists send_trace;
drop function if exists send_trace_steps_ok(jsonb);
drop function if exists send_trace_limits();

-- The kinds check: what it holds here, less 0091's four.
do $$
declare def text; kinds text[]; mine text[] := array['send_stuck', 'send_failing', 'send_probe_failed', 'send_watch_overdue'];
begin
  if to_regclass('public.agent_flag') is null then return; end if;
  delete from agent_flag where kind = any (mine);
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check';
  if def is null then return; end if;
  select array_agg(m[1] order by n) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') with ordinality as x(m, n) where not m[1] = any (mine);
  if kinds is null then return; end if;
  alter table agent_flag drop constraint agent_flag_kind_check;
  execute format('alter table agent_flag add constraint agent_flag_kind_check check (kind in (%s))',
    (select string_agg(quote_literal(x), ', ' order by n) from unnest(kinds) with ordinality as u(x, n)));
end $$;

commit;
