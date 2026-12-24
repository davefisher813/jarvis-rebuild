-- 0091: a send that goes wrong is seen here before he sees it. Needs 0084 (flags, the watchdog), 0085 and 0090 (room_post_once).
--
--   1. send_trace: one row per thing his phone sent (a Room message, a line to HAiGEN) or per drop of the Room's live channel, under the
--      id the phone gave it. It holds times, a count and a code. There is no column a word of his could go in, and send_trace_put refuses
--      a row that carries any key it does not know, so a message can never be stored here.
--   2. send_trace_put(p_rows): his phone's own report, signed in only, 50 rows a call. The tap's time is the server's clock less the age
--      the phone gives, so the phone's clock is never trusted.
--   3. send_trace_watch(), each minute: ONE flag per incident through 0084's agent_flag (jarvis_flag_raise, the same dedupe). send_stuck
--      when something is not saved 60 seconds after its tap (the watch runs each minute, so that is seen inside two minutes), named by the
--      step that never happened and the code. send_failing when three or more sends failed for one owner inside ten minutes. Both clear
--      when a later send by that owner is saved. It writes its own heartbeat.
--   4. send_trace_synthetic(), every five minutes: a post by a probe owner nobody is, inside a subtransaction that is always rolled back,
--      so no Room is written. send_probe_failed when it does not go.
--   5. The monitor is watched: room_watchdog_tick (0084, every 5 seconds) now ends by asking send_trace_guard(), which raises
--      send_watch_overdue when the watch has not run for 3 minutes or the probe for 15. The tick in force is kept whole under
--      jarvis_watchdog_before_0091 and called first; the guard cannot fail it. send_trace_health() is the same reading for anyone who asks.
--
-- room_state() is not replaced: the new flags are rows of agent_flag, which it already reads.
-- Safe to run twice. Edits no earlier migration. The clock is ops/send_trace_cron.sql (not here: CI has no pg_cron).
-- Rollback: rollback/0091_send_trace_down.sql. Proof: tests/sendtrace.sh. Record: docs/catalog/SEND-TRACE.md.

begin;

do $$
declare missing text;
begin
  select string_agg(n, ', ') into missing from unnest(array['agent_flag', 'jarvis_watchdog', 'agent_room_message', 'agent_connection']) n
   where to_regclass('public.' || n) is null;
  if missing is not null then raise exception '0091 stopped, nothing changed. Missing here: %. It needs 0084, 0085 and 0090.', missing; end if;
  select string_agg(f, ', ') into missing from unnest(array[
      'jarvis_flag_raise(uuid,text,text,uuid,uuid,text)', 'jarvis_flag_resolve(uuid,text,text)', 'room_watchdog_tick()',
      'room_post_once(text,uuid,text)']) f
   where to_regprocedure('public.' || f) is null;
  if missing is not null then raise exception '0091 stopped, nothing changed. Missing here: %. It needs 0084, 0085 and 0090.', missing; end if;
  if (select prorettype from pg_proc where oid = 'public.room_watchdog_tick()'::regprocedure) <> 'jsonb'::regtype then
    raise exception '0091 stopped, nothing changed. room_watchdog_tick() does not answer jsonb here.';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check') then
    raise exception '0091 stopped, nothing changed. agent_flag has no agent_flag_kind_check here.';
  end if;
end $$;

-- The numbers, in one place.
create or replace function send_trace_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'stuck_seconds', 60, 'failing_count', 3, 'failing_seconds', 600,
    'window_seconds', 86400, 'live_quiet_seconds', 120,
    'watch_overdue_seconds', 180, 'probe_overdue_seconds', 900,
    'rows_per_put', 50, 'keep_days', 30, 'keep_rows', 5000);
$$;

-- The kinds a flag may be: whatever the check holds here, and these four. The check is read, never assumed.
do $$
declare def text; kinds text[]; k text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check';
  select array_agg(m[1] order by n) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') with ordinality as x(m, n);
  if kinds is null or not kinds @> array['unacknowledged', 'stalled'] then
    raise exception '0091 stopped, nothing changed. The kinds check on agent_flag reads %', def;
  end if;
  foreach k in array array['send_stuck', 'send_failing', 'send_probe_failed', 'send_watch_overdue'] loop
    if not k = any (kinds) then kinds := kinds || k; end if;
  end loop;
  alter table agent_flag drop constraint agent_flag_kind_check;
  execute format('alter table agent_flag add constraint agent_flag_kind_check check (kind in (%s))',
    (select string_agg(quote_literal(x), ', ' order by n) from unnest(kinds) with ordinality as u(x, n)));
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE TRAIL. Steps are milliseconds from the tap, and nothing else.
create or replace function send_trace_steps_ok(p jsonb)
returns boolean language sql immutable as $$
  select coalesce(jsonb_typeof(p) = 'object' and p ? 'tap'
    and not exists (select 1 from jsonb_each(p) e
                     where e.key not in ('tap', 'local', 'shown', 'try', 'server', 'drawn', 'failed', 'stuck', 'gone')
                        or jsonb_typeof(e.value) <> 'number' or (e.value #>> '{}')::numeric not between 0 and 604800000), false);
$$;

create table if not exists send_trace (
  owner_id uuid not null,
  id text not null check (id ~ '^[A-Za-z0-9-]{8,64}$'),
  kind text not null check (kind in ('room', 'chat', 'live')),
  steps jsonb not null check (send_trace_steps_ok(steps)),
  tries integer not null default 0 check (tries between 0 and 1000),
  reason text check (reason is null or reason ~ '^[A-Z0-9_]{1,40}$'),
  -- the Room message it became, so the trail meets the delivery record (0083) by id
  msg uuid,
  local_ms integer check (local_ms is null or local_ms between 0 and 86400000),
  network_ms integer check (network_ms is null or network_ms between 0 and 86400000),
  model_ms integer check (model_ms is null or model_ms between 0 and 86400000),
  tapped_at timestamptz not null,
  -- Saved, or taken back before anything failed. A send that failed and was given back to him is not settled: his words are still unsent.
  -- A live channel is settled when it is up again or the Room is closed.
  settled boolean generated always as ((steps ? 'server') or ((steps ? 'gone') and (kind = 'live' or not (steps ? 'failed')))) stored,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (owner_id, id)
);
create index if not exists send_trace_open_idx on send_trace (tapped_at) where not settled;
create index if not exists send_trace_owner_idx on send_trace (owner_id, tapped_at desc);
alter table send_trace enable row level security;
revoke all on table send_trace from public, anon, authenticated;
grant all on table send_trace to service_role;
drop policy if exists send_trace_select on send_trace;
create policy send_trace_select on send_trace for select using (owner_id = auth.uid());
grant select on table send_trace to authenticated;

-- One row of his phone's report. Any key it does not know refuses the row, so there is nowhere to put a word.
create or replace function send_trace_row_ok(r jsonb)
returns boolean language sql immutable as $$
  select coalesce(jsonb_typeof(r) = 'object' and length(r::text) <= 1000
    and not exists (select 1 from jsonb_object_keys(r) k
                     where k not in ('id', 'kind', 'age', 'steps', 'tries', 'reason', 'msg', 'local', 'network', 'model'))
    and jsonb_typeof(r->'id') = 'string' and r->>'id' ~ '^[A-Za-z0-9-]{8,64}$'
    and jsonb_typeof(r->'kind') = 'string' and r->>'kind' in ('room', 'chat', 'live')
    and jsonb_typeof(r->'age') = 'number' and (r->>'age')::numeric between 0 and 604800000
    and send_trace_steps_ok(r->'steps')
    and (not r ? 'tries' or (jsonb_typeof(r->'tries') = 'number' and (r->>'tries')::numeric between 0 and 1000 and (r->>'tries')::numeric = trunc((r->>'tries')::numeric)))
    and (not r ? 'reason' or (jsonb_typeof(r->'reason') = 'string' and r->>'reason' ~ '^[A-Z0-9_]{1,40}$'))
    and (not r ? 'msg' or (jsonb_typeof(r->'msg') = 'string' and r->>'msg' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
    and not exists (select 1 from unnest(array['local', 'network', 'model']) k
                     where r ? k and (jsonb_typeof(r->k) <> 'number' or (r->>k)::numeric not between 0 and 86400000)), false);
$$;

create or replace function send_trace_put(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); lim jsonb := send_trace_limits(); r jsonb; i int := -1; n int := 0; refused int[] := '{}';
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and (lim->>'rows_per_put')::int then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    i := i + 1;
    if not send_trace_row_ok(r) then refused := refused || i; continue; end if;
    insert into send_trace (owner_id, id, kind, steps, tries, reason, msg, local_ms, network_ms, model_ms, tapped_at)
    values (me, r->>'id', r->>'kind', r->'steps', coalesce((r->>'tries')::numeric::int, 0), r->>'reason', (r->>'msg')::uuid,
            round((r->>'local')::numeric)::int, round((r->>'network')::numeric)::int, round((r->>'model')::numeric)::int,
            clock_timestamp() - make_interval(secs => ((r->>'age')::numeric / 1000)::double precision))
    on conflict (owner_id, id) do update
      set steps = send_trace.steps || excluded.steps, tries = greatest(send_trace.tries, excluded.tries),
          reason = coalesce(excluded.reason, send_trace.reason), msg = coalesce(excluded.msg, send_trace.msg),
          local_ms = coalesce(excluded.local_ms, send_trace.local_ms), network_ms = coalesce(excluded.network_ms, send_trace.network_ms),
          model_ms = coalesce(excluded.model_ms, send_trace.model_ms), updated_at = clock_timestamp()
      where send_trace.kind = excluded.kind;
    if found then n := n + 1; else refused := refused || i; end if;
  end loop;
  return jsonb_build_object('taken', n, 'refused', to_jsonb(refused));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE WATCH.
-- The step that never happened: written to the phone, tried on the network, saved on the server. A live channel has one step.
create or replace function send_trace_step(p_steps jsonb, p_kind text)
returns text language sql immutable as $$
  select case when p_kind = 'live' then 'subscribe'
              when not p_steps ? 'local' then 'local'
              when not p_steps ? 'try' then 'try'
              when not p_steps ? 'server' then 'server'
              else 'none' end;
$$;

-- What is not saved past the limit, and has no later saved send in its lane to say the way is open again. A live drop counts only while
-- the phone still reports it.
create or replace function send_trace_unsaved()
returns setof send_trace language sql stable security definer set search_path = public as $$
  select t.* from send_trace t
   where not t.settled
     and t.tapped_at < now() - make_interval(secs => (send_trace_limits()->>'stuck_seconds')::int)
     and t.tapped_at > now() - make_interval(secs => (send_trace_limits()->>'window_seconds')::int)
     and (t.kind <> 'live' or t.updated_at > now() - make_interval(secs => (send_trace_limits()->>'live_quiet_seconds')::int))
     and not exists (select 1 from send_trace s
                      where s.owner_id = t.owner_id and s.kind = t.kind and s.steps ? 'server' and s.tapped_at > t.tapped_at);
$$;

create table if not exists send_trace_monitor (
  id integer primary key default 1 check (id = 1),
  created_at timestamptz not null default clock_timestamp(),
  last_watch_at timestamptz,
  watches bigint not null default 0,
  last_watch_ms integer,
  last_probe_at timestamptz,
  probes bigint not null default 0,
  last_probe_ok boolean,
  last_probe_step text check (last_probe_step is null or last_probe_step ~ '^[a-z]{1,20}$'),
  last_probe_reason text check (last_probe_reason is null or last_probe_reason ~ '^[A-Z0-9_]{1,40}$')
);
insert into send_trace_monitor (id) values (1) on conflict do nothing;
alter table send_trace_monitor enable row level security;
revoke all on table send_trace_monitor from public, anon, authenticated;
grant all on table send_trace_monitor to service_role;

-- Who a signal with no owner of its own is raised for: everyone who has sent lately or has an assistant connected.
create or replace function send_trace_owners()
returns setof uuid language sql stable security definer set search_path = public as $$
  select owner_id from send_trace where tapped_at > now() - interval '30 days'
  union
  select owner_id from agent_connection where status = 'connected';
$$;

-- One open flag per owner, kind and subject, written only when it is new or says something new: a flag is live on his phone's channel.
create or replace function send_trace_flag(p_owner uuid, p_kind text, p_subject text, p_detail text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from agent_flag where owner_id = p_owner and kind = p_kind and subject = p_subject and resolved_at is null
                and detail is not distinct from p_detail) then return; end if;
  perform jarvis_flag_raise(p_owner, p_kind, p_subject, null, null, p_detail);
end;
$$;

create or replace function send_trace_watch()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare lim jsonb := send_trace_limits(); t0 timestamptz := clock_timestamp(); r record; f record; l send_trace%rowtype;
        n_stuck int := 0; n_failing int := 0; n_cleared int := 0; last_fail timestamptz;
begin
  -- 1. Not saved: one flag per owner and lane, named by its oldest.
  for r in
    select distinct on (u.owner_id, u.kind) u.owner_id, u.kind, u.id, u.steps, u.tries, u.reason,
           count(*) over (partition by u.owner_id, u.kind) as open
      from send_trace_unsaved() u order by u.owner_id, u.kind, u.tapped_at
  loop
    perform send_trace_flag(r.owner_id, 'send_stuck', r.kind,
      format('step=%s code=%s lane=%s id=%s tries=%s open=%s', send_trace_step(r.steps, r.kind), coalesce(r.reason, 'NONE'), r.kind, r.id, r.tries, r.open));
    n_stuck := n_stuck + 1;
  end loop;
  for f in select owner_id, subject from agent_flag where kind = 'send_stuck' and resolved_at is null loop
    if not exists (select 1 from send_trace_unsaved() u where u.owner_id = f.owner_id and u.kind = f.subject) then
      perform jarvis_flag_resolve(f.owner_id, 'send_stuck', f.subject);
      n_cleared := n_cleared + 1;
    end if;
  end loop;

  -- 2. Failing: three or more sends failed inside ten minutes, and none saved since the last of them. One flag, whatever the count.
  for r in
    select t.owner_id, count(*) as failed, max(t.tapped_at) as last_tap
      from send_trace t
     where t.kind <> 'live' and t.steps ? 'failed' and not t.steps ? 'server'
       and t.tapped_at + make_interval(secs => ((t.steps->>'failed')::numeric / 1000)::double precision) > now() - make_interval(secs => (lim->>'failing_seconds')::int)
     group by t.owner_id having count(*) >= (lim->>'failing_count')::int
  loop
    if exists (select 1 from send_trace s where s.owner_id = r.owner_id and s.kind <> 'live' and s.steps ? 'server' and s.tapped_at > r.last_tap) then continue; end if;
    select * into l from send_trace t where t.owner_id = r.owner_id and t.kind <> 'live' and t.steps ? 'failed' and not t.steps ? 'server'
     order by t.tapped_at desc limit 1;
    perform send_trace_flag(r.owner_id, 'send_failing', 'sends',
      format('failed=%s step=%s code=%s lane=%s id=%s', r.failed, send_trace_step(l.steps, l.kind), coalesce(l.reason, 'NONE'), l.kind, l.id));
    n_failing := n_failing + 1;
  end loop;
  for f in select owner_id from agent_flag where kind = 'send_failing' and resolved_at is null loop
    select max(t.tapped_at) into last_fail from send_trace t
     where t.owner_id = f.owner_id and t.kind <> 'live' and t.steps ? 'failed' and not t.steps ? 'server'
       and t.tapped_at > now() - make_interval(secs => (lim->>'window_seconds')::int);
    if last_fail is null or exists (select 1 from send_trace s where s.owner_id = f.owner_id and s.kind <> 'live' and s.steps ? 'server' and s.tapped_at > last_fail) then
      perform jarvis_flag_resolve(f.owner_id, 'send_failing', 'sends');
      n_cleared := n_cleared + 1;
    end if;
  end loop;

  -- 3. Old trails go.
  delete from send_trace where tapped_at < now() - make_interval(days => (lim->>'keep_days')::int);
  delete from send_trace t using (select owner_id, id, row_number() over (partition by owner_id order by tapped_at desc) as n from send_trace) x
   where x.owner_id = t.owner_id and x.id = t.id and x.n > (lim->>'keep_rows')::int;

  -- 4. Its own heartbeat, and the signal that it had stopped is cleared.
  update send_trace_monitor set last_watch_at = clock_timestamp(), watches = watches + 1,
         last_watch_ms = (extract(epoch from clock_timestamp() - t0) * 1000)::int where id = 1;
  update agent_flag set resolved_at = clock_timestamp() where kind = 'send_watch_overdue' and subject = 'watch' and resolved_at is null;
  return jsonb_build_object('at', clock_timestamp(), 'stuck', n_stuck, 'failing', n_failing, 'cleared', n_cleared);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE PROBE. A post by an owner nobody is, undone before it ends. It writes no Room and rings nobody.
create or replace function send_trace_probe_owner()
returns uuid language sql immutable as $$ select '00000000-0000-4000-8000-005e4d7ace00'::uuid; $$;

create or replace function send_trace_synthetic()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare probe uuid := send_trace_probe_owner(); step text := null; why text := null; a jsonb; b jsonb; o uuid;
        k text := 'probe:' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS');
begin
  if to_regprocedure('public.room_post_once(text,uuid,text)') is null or to_regprocedure('public.room_post(text,uuid,uuid)') is null
     or to_regclass('public.agent_room_message') is null or to_regclass('public.agent_room_delivery') is null then
    step := 'presence'; why := 'SEND_PATH_MISSING';
  elsif not has_function_privilege('authenticated', 'public.room_post_once(text,uuid,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.send_trace_put(jsonb)', 'execute') then
    step := 'grants'; why := 'NOT_GRANTED';
  elsif exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agent_room_message') then
    step := 'publish'; why := 'ROOM_NOT_PUBLISHED';
  elsif exists (select 1 from agent_room_message where owner_id = probe) or exists (select 1 from agent_connection where owner_id = probe) then
    step := 'post'; why := 'PROBE_OWNER_TAKEN';
  else
    begin
      perform set_config('request.jwt.claim.sub', probe::text, true);
      perform set_config('request.jwt.claims', jsonb_build_object('sub', probe, 'role', 'authenticated')::text, true);
      a := room_post_once('Probe', null, k);
      b := room_post_once('Probe', null, k);
      if a ? 'error' then step := 'post'; why := left('POST_' || regexp_replace(upper(a->>'error'), '[^A-Z0-9_]', '_', 'g'), 40);
      elsif not exists (select 1 from agent_room_message where id = (a->>'id')::uuid and owner_id = probe and client_key = k) then step := 'post'; why := 'POST_NOT_SAVED';
      elsif (b->>'id') is distinct from (a->>'id') or (select count(*) from agent_room_message where owner_id = probe) <> 1 then step := 'post'; why := 'POST_TWICE';
      end if;
      raise exception using errcode = 'P0091', message = 'the probe is undone';
    exception
      when sqlstate 'P0091' then null;
      when others then step := 'post'; why := 'POST_RAISED_' || sqlstate;
    end;
  end if;

  update send_trace_monitor set last_probe_at = clock_timestamp(), probes = probes + 1, last_probe_ok = (why is null),
         last_probe_step = step, last_probe_reason = why where id = 1;
  update agent_flag set resolved_at = clock_timestamp() where kind = 'send_watch_overdue' and subject = 'probe' and resolved_at is null;
  if why is null then
    update agent_flag set resolved_at = clock_timestamp() where kind = 'send_probe_failed' and resolved_at is null;
  else
    for o in select send_trace_owners() loop
      perform send_trace_flag(o, 'send_probe_failed', 'probe', format('step=%s code=%s', step, why));
    end loop;
  end if;
  return jsonb_build_object('at', clock_timestamp(), 'ok', why is null, 'step', step, 'code', why);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE MONITOR, WATCHED. Never run counts from the day this was applied.
create or replace function send_trace_health()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'at', clock_timestamp(),
    'watch', jsonb_build_object('last_at', m.last_watch_at, 'runs', m.watches, 'last_ms', m.last_watch_ms,
      'overdue', coalesce(m.last_watch_at, m.created_at) < now() - make_interval(secs => (send_trace_limits()->>'watch_overdue_seconds')::int)),
    'probe', jsonb_build_object('last_at', m.last_probe_at, 'runs', m.probes, 'ok', m.last_probe_ok, 'step', m.last_probe_step, 'code', m.last_probe_reason,
      'overdue', coalesce(m.last_probe_at, m.created_at) < now() - make_interval(secs => (send_trace_limits()->>'probe_overdue_seconds')::int)),
    'open_flags', (select count(*) from agent_flag f
                    where f.resolved_at is null and f.kind in ('send_stuck', 'send_failing', 'send_probe_failed', 'send_watch_overdue')
                      and (auth.uid() is null or f.owner_id = auth.uid())))
    from send_trace_monitor m where m.id = 1;
$$;

create or replace function send_trace_guard()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare h jsonb := send_trace_health(); o uuid; late_watch boolean; late_probe boolean;
begin
  late_watch := coalesce((h->'watch'->>'overdue')::boolean, true);
  late_probe := coalesce((h->'probe'->>'overdue')::boolean, true);
  if late_watch or late_probe then
    for o in select send_trace_owners() loop
      if late_watch then perform send_trace_flag(o, 'send_watch_overdue', 'watch', 'step=watch code=NOT_RUNNING'); end if;
      if late_probe then perform send_trace_flag(o, 'send_watch_overdue', 'probe', 'step=probe code=NOT_RUNNING'); end if;
    end loop;
  end if;
  return jsonb_build_object('watch_overdue', late_watch, 'probe_overdue', late_probe);
end;
$$;

-- The watchdog in force, whatever it is here, is kept whole and called first. The guard is asked after it and cannot fail the tick.
do $$
begin
  if (select prosrc from pg_proc where oid = 'public.room_watchdog_tick()'::regprocedure) !~ 'jarvis_watchdog_before_0091' then
    drop function if exists jarvis_watchdog_before_0091();
    alter function room_watchdog_tick() rename to jarvis_watchdog_before_0091;
  end if;
end $$;

create or replace function room_watchdog_tick()
returns jsonb language plpgsql security definer set search_path = public as $$
declare base jsonb; g jsonb;
begin
  base := jarvis_watchdog_before_0091();
  begin
    g := send_trace_guard();
  exception when others then
    g := jsonb_build_object('error', sqlstate);
  end;
  return base || jsonb_build_object('send_trace', g);
end;
$$;

revoke all on function send_trace_limits() from public, anon, authenticated;
revoke all on function send_trace_steps_ok(jsonb) from public, anon;
revoke all on function send_trace_row_ok(jsonb) from public, anon, authenticated;
revoke all on function send_trace_step(jsonb, text) from public, anon, authenticated;
revoke all on function send_trace_unsaved() from public, anon, authenticated, service_role;
revoke all on function send_trace_owners() from public, anon, authenticated, service_role;
revoke all on function send_trace_flag(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function send_trace_probe_owner() from public, anon, authenticated;
revoke all on function send_trace_put(jsonb) from public, anon, service_role;
revoke all on function send_trace_watch() from public, anon, authenticated;
revoke all on function send_trace_synthetic() from public, anon, authenticated;
revoke all on function send_trace_guard() from public, anon, authenticated;
revoke all on function send_trace_health() from public, anon;
revoke all on function jarvis_watchdog_before_0091() from public, anon, authenticated, service_role;
revoke all on function room_watchdog_tick() from public, anon, authenticated;
grant execute on function send_trace_put(jsonb) to authenticated;
grant execute on function send_trace_steps_ok(jsonb) to authenticated, service_role;
grant execute on function send_trace_watch() to service_role;
grant execute on function send_trace_synthetic() to service_role;
grant execute on function send_trace_guard() to service_role;
grant execute on function send_trace_health() to authenticated, service_role;
grant execute on function room_watchdog_tick() to service_role;

commit;
