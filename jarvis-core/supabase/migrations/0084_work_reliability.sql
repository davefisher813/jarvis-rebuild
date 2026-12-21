-- 0084: claims that cannot rot, actions that cannot repeat blindly, and a watchdog that is itself watched
-- (Astra's final review, adopted by Alfred as GM, Dec 21 2026; Dave's order the same day: "no build sits idle").
--
-- Needs 0075 (work_claim) and 0083 (agent_seat, agent_room_delivery). Astra's blockers this migration answers:
--   1. Lease renewal is separate from meaningful progress. A normal claim is a 10 minute lease renewed every 2 minutes, an urgent one a
--      3 minute lease renewed every 30 seconds. Renewing never counts as progress: only a checkpoint, a stage or a settled action does.
--      A claim with no real progress in 30 minutes is refused renewal (STALLED), lapses, and is flagged for review.
--   3. Every action an agent takes in the world under a claim carries a permanent idempotency key in work_effect, written BEFORE the
--      action (intended) and settled after (done, failed or uncertain). A claim that lapses with an action still intended turns it
--      uncertain; the next worker is told, and cannot begin it again until someone settles it with evidence. Where the outside service
--      cannot be checked (verifiable false), the uncertainty is flagged for Dave. No exactly-once promise is made that cannot be kept.
--      This ledger grants nothing: Dave's approval rules govern every effect, and an agent still never changes his things directly.
--   4. Available is not occupied. A connection's live claims are counted against its capacity (1); presence shows both. An urgent claim
--      is taken only by a seat that is Holding a live wait and is not at capacity.
--   5. An independent watchdog: room_watchdog_tick(), run every 5 seconds by pg_cron where the database has it, raises one flag per
--      incident (agent_flag) and writes its own heartbeat. room_state() tells Dave's phone, from that heartbeat, when the watchdog itself
--      is overdue, so the watcher is watched by something that is not itself.
--   8. An urgent claim needs a start acknowledgment (claim.start) inside 30 seconds, or the watchdog ends the claim and escalates.
-- And from her table: an acknowledgment owed for more than 5 seconds raises the unacknowledged warning.
-- Generations only increase: work_claim.lease_version is the claim generation, and the database refuses any update that lowers it.
-- An old worker's writes are refused in words (CLAIM_SUPERSEDED), never silently taken.
--
-- Not here, and said so: the 60 second urgent offer routed to another Holding agent, and the Needs You card built from the flags (the
-- Room, Hub and Needs You on one state is the next step). Rollback: rollback/0084_work_reliability_down.sql. Proof: tests/workreliability.sh.

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- The numbers, in one place (her timing table).
create or replace function jarvis_work_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lease_seconds', 600, 'urgent_lease_seconds', 180,
    'renew_seconds', 120, 'urgent_renew_seconds', 30,
    'progress_seconds', 1800,
    'urgent_start_seconds', 30, 'urgent_offer_seconds', 60,
    'unack_warn_seconds', 5,
    'watchdog_every_seconds', 5, 'watchdog_overdue_seconds', 30,
    'capacity', 1);
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- The claim gains its kind, its progress clock and its start acknowledgment.
alter table work_claim add column if not exists urgent boolean not null default false;
alter table work_claim add column if not exists seat text not null default '';
alter table work_claim add column if not exists progress_at timestamptz;
alter table work_claim add column if not exists start_due_at timestamptz;
alter table work_claim add column if not exists started_at timestamptz;

-- A generation only increases, and a new generation starts its own progress clock. This holds for every writer, 0075's handoff included.
create or replace function jarvis_claim_generation()
returns trigger language plpgsql as $$
begin
  if new.lease_version < old.lease_version then
    raise exception 'a claim generation only increases' using errcode = '23514';
  end if;
  if new.lease_version > old.lease_version then
    new.progress_at := clock_timestamp();
    -- A writer that does not know 0084 (0075's handoff) makes a normal claim: the last generation's urgency does not carry over.
    if new.start_due_at is not distinct from old.start_due_at then
      new.urgent := false; new.start_due_at := null; new.started_at := null;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists work_claim_generation on work_claim;
create trigger work_claim_generation before update on work_claim for each row execute function jarvis_claim_generation();

-- Real progress: a checkpoint or a stage by the holder. (A settled action counts too, in continuity_effect_settle.)
create or replace function jarvis_claim_progress()
returns trigger language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if tg_table_name = 'work_checkpoint' then who := new.author_connection; else who := new.recorded_by_connection; end if;
  if who is not null then
    update work_claim set progress_at = clock_timestamp() where work_item_id = new.work_item_id and holder = who and expires_at > now();
  end if;
  return new;
end;
$$;
drop trigger if exists work_checkpoint_progress on work_checkpoint;
create trigger work_checkpoint_progress after insert on work_checkpoint for each row execute function jarvis_claim_progress();
drop trigger if exists work_stage_progress on work_stage;
create trigger work_stage_progress after insert on work_stage for each row execute function jarvis_claim_progress();

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- FLAGS: one per incident. A repeat of the same incident counts on the open flag; it never makes a second one. Dave's acknowledgment
-- silences repeats and keeps the flag until the cause is gone.
create table if not exists agent_flag (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('unacknowledged', 'stalled', 'urgent_start_missed', 'uncertain_effect')),
  subject text not null check (length(subject) between 1 and 300),
  work_item_id uuid,
  connection_id uuid,
  detail text check (detail is null or length(detail) <= 1000),
  raised_at timestamptz not null default clock_timestamp(),
  last_seen_at timestamptz not null default clock_timestamp(),
  times integer not null default 1,
  acknowledged_at timestamptz,
  resolved_at timestamptz
);
create unique index if not exists agent_flag_open_idx on agent_flag (owner_id, kind, subject) where resolved_at is null;
alter table agent_flag enable row level security;
revoke all on table agent_flag from public, anon, authenticated;
grant all on table agent_flag to service_role;

create or replace function jarvis_flag_raise(p_owner uuid, p_kind text, p_subject text, p_work uuid, p_conn uuid, p_detail text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  insert into agent_flag (owner_id, kind, subject, work_item_id, connection_id, detail)
  values (p_owner, p_kind, p_subject, p_work, p_conn, left(p_detail, 1000))
  on conflict (owner_id, kind, subject) where resolved_at is null
  do update set last_seen_at = clock_timestamp(), times = agent_flag.times + 1, detail = excluded.detail
  returning id into fid;
  return fid;
end;
$$;

create or replace function jarvis_flag_resolve(p_owner uuid, p_kind text, p_subject text)
returns void language sql security definer set search_path = public as $$
  update agent_flag set resolved_at = clock_timestamp()
   where owner_id = p_owner and kind = p_kind and subject = p_subject and resolved_at is null;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- ACTIONS: a permanent idempotency key per action an agent takes in the world under a claim.
create table if not exists work_effect (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_item_id uuid not null,
  idem_key text not null check (idem_key ~ '^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$'),
  connection_id uuid,
  generation integer not null,
  kind text not null check (length(kind) between 1 and 80),
  target text check (target is null or length(target) <= 500),
  verifiable boolean not null default true,
  state text not null default 'intended' check (state in ('intended', 'done', 'failed', 'uncertain')),
  intended_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz,
  settled_by uuid,
  evidence text check (evidence is null or length(evidence) <= 1000),
  unique (owner_id, idem_key),
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete cascade,
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete set null (connection_id)
);
alter table work_effect enable row level security;
revoke all on table work_effect from public, anon, authenticated;
grant all on table work_effect to service_role;

create or replace function jarvis_effect_json(e work_effect)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('key', e.idem_key, 'work_id', e.work_item_id, 'kind', e.kind, 'target', e.target, 'state', e.state,
    'generation', e.generation, 'verifiable', e.verifiable, 'intended_at', e.intended_at, 'settled_at', e.settled_at, 'evidence', e.evidence,
    'by', (select display_name from agent_connection where id = e.connection_id));
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE CLAIM, under her table. Same questions as 0075 (the agent, the item, a hold, the version it read, a live lease held by another),
-- then: an urgent claim needs a Holding seat that is not at capacity; a renewal with no real progress in 30 minutes is refused and lapses.
create or replace function jarvis_claim_check(p_owner uuid, p_connection uuid, p_work uuid, p_generation integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c work_claim%rowtype;
begin
  select * into c from work_claim where work_item_id = p_work and owner_id = p_owner;
  if not found or c.holder is null then return jsonb_build_object('error', 'LEASE_EXPIRED'); end if;
  if c.lease_version > p_generation or c.holder <> p_connection then
    return jsonb_build_object('error', 'CLAIM_SUPERSEDED', 'claim', jarvis_claim_json(p_work));
  end if;
  if c.lease_version < p_generation then return jsonb_build_object('error', 'VERSION_CONFLICT'); end if;
  if c.expires_at <= now() then return jsonb_build_object('error', 'LEASE_EXPIRED'); end if;
  return null;
end;
$$;

create or replace function jarvis_live_claims(p_connection uuid, p_except uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from work_claim where holder = p_connection and expires_at > now() and work_item_id is distinct from p_except;
$$;

create or replace function continuity_claim_v2(p_owner uuid, p_connection uuid, p_work uuid, p_expected_version integer, p_seat text, p_urgent boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; w work_item%rowtype; c work_claim%rowtype; renew boolean; lim jsonb := jarvis_work_limits(); v_urgent boolean;
        s text := coalesce(p_seat, ''); v_uncertain jsonb; f work_effect%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into w from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if w.status in ('done', 'cancelled') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if exists (select 1 from work_hold h where h.owner_id = p_owner and h.lifted_at is null and h.work_item_id = w.id) then
    return jsonb_build_object('error', 'HELD');
  end if;
  insert into work_claim (work_item_id, owner_id) values (w.id, p_owner) on conflict (work_item_id) do nothing;
  select * into c from work_claim where work_item_id = w.id;
  if p_expected_version is distinct from c.lease_version then
    return jsonb_build_object('error', 'VERSION_CONFLICT', 'claim', jarvis_claim_json(w.id), 'lease_version', c.lease_version);
  end if;
  renew := coalesce(c.holder = p_connection and c.expires_at > now(), false);
  if not renew and c.holder is not null and c.holder <> p_connection and c.expires_at > now() then
    return jsonb_build_object('error', 'CLAIMED', 'claim', jarvis_claim_json(w.id));
  end if;
  v_urgent := case when renew then c.urgent else coalesce(p_urgent, false) end;

  if renew and c.progress_at < now() - make_interval(secs => (lim->>'progress_seconds')::int) then
    -- Renewal is not progress. Thirty minutes without a checkpoint, a stage or a settled action: the claim lapses for review.
    update work_claim set expires_at = now() where work_item_id = w.id;
    perform jarvis_flag_raise(p_owner, 'stalled', w.id::text, w.id, p_connection,
      w.title || ': no real progress in 30 minutes; the claim lapsed for review.');
    perform jarvis_coord_event(p_owner, w.id, 'claim', w.id, w.title || ': claim lapsed, no progress in 30 minutes', a->>'display_name');
    return jsonb_build_object('error', 'STALLED');
  end if;

  if v_urgent and not renew then
    if not exists (select 1 from agent_seat st where st.connection_id = p_connection and st.seat = s and st.holding_until > now()) then
      return jsonb_build_object('error', 'NOT_HOLDING');
    end if;
    if jarvis_live_claims(p_connection, w.id) >= (lim->>'capacity')::int then
      return jsonb_build_object('error', 'BUSY');
    end if;
  end if;

  if renew then
    update work_claim set expires_at = now() + make_interval(secs => (lim->>case when v_urgent then 'urgent_lease_seconds' else 'lease_seconds' end)::int)
     where work_item_id = w.id returning * into c;
  else
    update work_claim set holder = p_connection, seat = s, urgent = v_urgent,
           lease_version = lease_version + 1,
           expires_at = now() + make_interval(secs => (lim->>case when v_urgent then 'urgent_lease_seconds' else 'lease_seconds' end)::int),
           claimed_at = now(),
           start_due_at = case when v_urgent then now() + make_interval(secs => (lim->>'urgent_start_seconds')::int) end,
           started_at = null
     where work_item_id = w.id returning * into c;
    perform jarvis_coord_event(p_owner, w.id, 'claim', w.id,
      w.title || ': claimed by ' || (a->>'display_name') || case when v_urgent then ' (urgent)' else '' end, a->>'display_name');
    -- What the last worker began and never settled is no longer known: it turns uncertain, and the new worker is told.
    for f in
      update work_effect set state = 'uncertain'
       where owner_id = p_owner and work_item_id = w.id and state = 'intended' and generation < c.lease_version
      returning *
    loop
      if not f.verifiable then
        perform jarvis_flag_raise(p_owner, 'uncertain_effect', f.idem_key, w.id, f.connection_id,
          f.kind || coalesce(' on ' || f.target, '') || ': the last worker began it and never settled it, and it cannot be checked.');
      end if;
    end loop;
  end if;
  select coalesce(jsonb_agg(jarvis_effect_json(e) order by e.intended_at), '[]'::jsonb) into v_uncertain
    from work_effect e where e.owner_id = p_owner and e.work_item_id = w.id and e.state = 'uncertain';
  return jsonb_build_object('work_id', w.id, 'generation', c.lease_version, 'lease_version', c.lease_version, 'expires_at', c.expires_at,
    'renewed', renew, 'urgent', c.urgent, 'revision', w.revision,
    'renew_every_seconds', (lim->>case when c.urgent then 'urgent_renew_seconds' else 'renew_seconds' end)::int,
    'progress_due_at', c.progress_at + make_interval(secs => (lim->>'progress_seconds')::int),
    'start_due_at', case when c.started_at is null then c.start_due_at end,
    'uncertain_effects', v_uncertain);
end;
$$;

-- An urgent claim's start acknowledgment: the holder says it has begun. It is progress.
create or replace function continuity_claim_start(p_owner uuid, p_connection uuid, p_work uuid, p_generation integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; e jsonb; c work_claim%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  perform 1 from work_item where id = p_work and owner_id = p_owner for update;
  e := jarvis_claim_check(p_owner, p_connection, p_work, p_generation);
  if e is not null then return e; end if;
  update work_claim set started_at = coalesce(started_at, clock_timestamp()), progress_at = clock_timestamp()
   where work_item_id = p_work returning * into c;
  return jsonb_build_object('work_id', p_work, 'generation', c.lease_version, 'started_at', c.started_at,
    'on_time', c.start_due_at is null or c.started_at <= c.start_due_at);
end;
$$;

-- 0075's claim now runs under the same rules (a normal claim from the connection's own seat).
create or replace function continuity_claim(p_owner uuid, p_connection uuid, p_work uuid, p_expected_version integer)
returns jsonb
language sql
security definer
set search_path = public
as $$ select continuity_claim_v2(p_owner, p_connection, p_work, p_expected_version, '', false); $$;

-- begin: written BEFORE the action. The same key again answers what is known about it, and never lets it run twice blindly.
create or replace function continuity_effect_begin(p_owner uuid, p_connection uuid, p_work uuid, p_generation integer, p_key text,
                                                   p_kind text, p_target text, p_verifiable boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; e jsonb; f work_effect%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  perform 1 from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  e := jarvis_claim_check(p_owner, p_connection, p_work, p_generation);
  if e is not null then return e; end if;
  select * into f from work_effect where owner_id = p_owner and idem_key = p_key for update;
  if found then
    if f.work_item_id <> p_work or f.kind <> p_kind or f.target is distinct from p_target then
      return jsonb_build_object('error', 'IDEMPOTENCY_CONFLICT');
    end if;
    if f.state = 'done' then
      return jsonb_build_object('replay', true, 'go', false, 'effect', jarvis_effect_json(f), 'words', 'Already done. Do not do it again.');
    end if;
    if f.state = 'intended' and f.connection_id = p_connection and f.generation = p_generation then
      return jsonb_build_object('replay', true, 'go', true, 'effect', jarvis_effect_json(f), 'words', 'Already begun by you. Settle it when it is done.');
    end if;
    if f.state in ('intended', 'uncertain') then
      update work_effect set state = 'uncertain' where id = f.id;
      if not f.verifiable then
        perform jarvis_flag_raise(p_owner, 'uncertain_effect', p_key, p_work, f.connection_id,
          f.kind || coalesce(' on ' || f.target, '') || ': may already have happened, and it cannot be checked.');
      end if;
      return jsonb_build_object('error', 'UNCERTAIN');
    end if;
    -- failed: it did not happen; a retry begins again under this claim.
    update work_effect set state = 'intended', connection_id = p_connection, generation = p_generation, intended_at = clock_timestamp(),
           settled_at = null, settled_by = null, evidence = null
     where id = f.id returning * into f;
    return jsonb_build_object('go', true, 'effect', jarvis_effect_json(f), 'retry', true);
  end if;
  insert into work_effect (owner_id, work_item_id, idem_key, connection_id, generation, kind, target, verifiable)
  values (p_owner, p_work, p_key, p_connection, p_generation, p_kind, p_target, coalesce(p_verifiable, true))
  returning * into f;
  return jsonb_build_object('go', true, 'effect', jarvis_effect_json(f));
end;
$$;

-- settle: what happened. The agent that began it says so, even after its claim lapsed (it is the one who knows); the current holder
-- settles an uncertain one only after checking, with evidence. Settling is progress for the holder.
create or replace function continuity_effect_settle(p_owner uuid, p_connection uuid, p_key text, p_outcome text, p_evidence text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; f work_effect%rowtype; c work_claim%rowtype; v_mine boolean; v_holder boolean;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  if p_outcome not in ('done', 'failed', 'uncertain') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into f from work_effect where owner_id = p_owner and idem_key = p_key for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into c from work_claim where work_item_id = f.work_item_id;
  v_mine := f.connection_id = p_connection;
  v_holder := coalesce(c.holder = p_connection and c.expires_at > now(), false);
  if f.state in ('done', 'failed') then
    if f.state = p_outcome and v_mine then return jsonb_build_object('replay', true, 'effect', jarvis_effect_json(f)); end if;
    return jsonb_build_object('error', 'VERSION_CONFLICT');
  end if;
  if not v_mine and not (v_holder and f.state = 'uncertain') then
    return jsonb_build_object('error', 'CLAIM_SUPERSEDED', 'claim', jarvis_claim_json(f.work_item_id));
  end if;
  if (f.state = 'uncertain' or not v_mine) and p_outcome <> 'uncertain' and coalesce(length(trim(p_evidence)), 0) = 0 then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  update work_effect set state = p_outcome, settled_at = case when p_outcome = 'uncertain' then null else clock_timestamp() end,
         settled_by = p_connection, evidence = nullif(trim(coalesce(p_evidence, '')), '')
   where id = f.id returning * into f;
  if p_outcome <> 'uncertain' then perform jarvis_flag_resolve(p_owner, 'uncertain_effect', p_key);
  elsif not f.verifiable then
    perform jarvis_flag_raise(p_owner, 'uncertain_effect', p_key, f.work_item_id, f.connection_id,
      f.kind || coalesce(' on ' || f.target, '') || ': the agent cannot say whether it happened, and it cannot be checked.');
  end if;
  update work_claim set progress_at = clock_timestamp() where work_item_id = f.work_item_id and holder = p_connection and expires_at > now();
  return jsonb_build_object('effect', jarvis_effect_json(f));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE WATCHDOG, and its own heartbeat.
create table if not exists jarvis_watchdog (
  id integer primary key default 1 check (id = 1),
  last_tick_at timestamptz,
  ticks bigint not null default 0,
  last_ms integer
);
insert into jarvis_watchdog (id) values (1) on conflict do nothing;
alter table jarvis_watchdog enable row level security;
revoke all on table jarvis_watchdog from public, anon, authenticated;
grant all on table jarvis_watchdog to service_role;

create or replace function room_watchdog_tick()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare lim jsonb := jarvis_work_limits(); t0 timestamptz := clock_timestamp(); r record; n_unack int := 0; n_stall int := 0;
        n_urgent int := 0; n_uncertain int := 0;
begin
  -- 1. Owed an acknowledgment for more than 5 seconds: one warning per seat, resolved when the seat has caught up.
  for r in
    select d.owner_id, d.connection_id, d.seat, count(*)::int n, min(d.last_delivered_at) oldest
      from agent_room_delivery d join agent_connection c on c.id = d.connection_id and c.status = 'connected'
     where d.acked_at is null and d.delivered_at is not null
       and d.last_delivered_at < now() - make_interval(secs => (lim->>'unack_warn_seconds')::int)
     group by 1, 2, 3
  loop
    perform jarvis_flag_raise(r.owner_id, 'unacknowledged', r.connection_id::text || '/' || r.seat, null, r.connection_id,
      r.n || ' message(s) handed over and not acknowledged, oldest at ' || to_char(r.oldest at time zone 'UTC', 'HH24:MI:SS') || ' UTC.');
    n_unack := n_unack + 1;
  end loop;
  update agent_flag f set resolved_at = clock_timestamp()
   where f.kind = 'unacknowledged' and f.resolved_at is null
     and not exists (select 1 from agent_room_delivery d
                      where d.connection_id::text || '/' || d.seat = f.subject and d.acked_at is null and d.delivered_at is not null
                        and d.last_delivered_at < now() - make_interval(secs => (lim->>'unack_warn_seconds')::int));

  -- 2. A live claim with no real progress in 30 minutes.
  for r in
    select c.owner_id, c.work_item_id, c.holder, w.title from work_claim c join work_item w on w.id = c.work_item_id
     where c.expires_at > now() and c.progress_at < now() - make_interval(secs => (lim->>'progress_seconds')::int)
  loop
    perform jarvis_flag_raise(r.owner_id, 'stalled', r.work_item_id::text, r.work_item_id, r.holder,
      r.title || ': claimed, no real progress in 30 minutes.');
    n_stall := n_stall + 1;
  end loop;
  update agent_flag f set resolved_at = clock_timestamp()
   where f.kind = 'stalled' and f.resolved_at is null and f.acknowledged_at is null
     and exists (select 1 from work_claim c where c.work_item_id = f.work_item_id and c.expires_at > now()
                  and c.progress_at >= now() - make_interval(secs => (lim->>'progress_seconds')::int));

  -- 3. An urgent claim with no start acknowledgment in 30 seconds: the claim ends so it can be taken, and Dave is told.
  for r in
    select c.owner_id, c.work_item_id, c.holder, w.title from work_claim c join work_item w on w.id = c.work_item_id
     where c.urgent and c.expires_at > now() and c.started_at is null and c.start_due_at < now()
  loop
    update work_claim set expires_at = now() where work_item_id = r.work_item_id;
    perform jarvis_flag_raise(r.owner_id, 'urgent_start_missed', r.work_item_id::text, r.work_item_id, r.holder,
      r.title || ': urgent, claimed and not started inside 30 seconds. The claim was ended so it can be taken.');
    perform jarvis_coord_event(r.owner_id, r.work_item_id, 'claim', r.work_item_id, r.title || ': urgent claim ended, no start in 30 seconds', 'Watchdog');
    n_urgent := n_urgent + 1;
  end loop;

  -- 4. A claim that lapsed with an action still intended: the action is uncertain now. One that cannot be checked is flagged.
  for r in
    update work_effect e set state = 'uncertain'
      from work_claim c
     where c.work_item_id = e.work_item_id and e.state = 'intended'
       and (c.expires_at <= now() or c.lease_version > e.generation or c.holder is distinct from e.connection_id)
    returning e.*
  loop
    if not r.verifiable then
      perform jarvis_flag_raise(r.owner_id, 'uncertain_effect', r.idem_key, r.work_item_id, r.connection_id,
        r.kind || coalesce(' on ' || r.target, '') || ': the claim lapsed mid-action; it may already have happened, and it cannot be checked.');
    end if;
    n_uncertain := n_uncertain + 1;
  end loop;

  update jarvis_watchdog set last_tick_at = clock_timestamp(), ticks = ticks + 1,
         last_ms = (extract(epoch from clock_timestamp() - t0) * 1000)::int where id = 1;
  return jsonb_build_object('at', clock_timestamp(), 'unacknowledged', n_unack, 'stalled', n_stall, 'urgent_start_missed', n_urgent,
                            'uncertain', n_uncertain);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- DAVE'S ONE READ of the agents' state: presence with available and occupied, the open flags, and whether the watchdog is overdue.
-- Owner only, writes nothing. The Room, the Hub and Needs You read this one state.
create or replace function room_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); p jsonb; lim jsonb := jarvis_work_limits(); wd jarvis_watchdog%rowtype;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  p := room_presence();
  select * into wd from jarvis_watchdog where id = 1;
  return jsonb_build_object(
    'at', now(),
    'seats', coalesce((select jsonb_agg(s || jsonb_build_object(
        'live_claims', jarvis_live_claims((s->>'connection_id')::uuid, null),
        'occupied', jarvis_live_claims((s->>'connection_id')::uuid, null) >= (lim->>'capacity')::int,
        'available', s->>'state' = 'holding' and jarvis_live_claims((s->>'connection_id')::uuid, null) < (lim->>'capacity')::int))
      from jsonb_array_elements(p->'seats') s), '[]'::jsonb),
    'flags', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'subject', f.subject, 'work_id', f.work_item_id,
        'who', (select display_name from agent_connection where id = f.connection_id), 'detail', f.detail, 'raised_at', f.raised_at,
        'last_seen_at', f.last_seen_at, 'times', f.times, 'acknowledged_at', f.acknowledged_at) order by f.raised_at)
      from agent_flag f where f.owner_id = me and f.resolved_at is null), '[]'::jsonb),
    'watchdog', jsonb_build_object('last_tick_at', wd.last_tick_at, 'ticks', wd.ticks,
      'overdue', wd.last_tick_at is null or wd.last_tick_at < now() - make_interval(secs => (lim->>'watchdog_overdue_seconds')::int)));
end;
$$;

-- His acknowledgment of a flag: the repeats go quiet, the flag stays until its cause is gone.
create or replace function room_flag_ack(p_flag uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); fid uuid;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  update agent_flag set acknowledged_at = coalesce(acknowledged_at, clock_timestamp())
   where id = p_flag and owner_id = me and resolved_at is null returning id into fid;
  if fid is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('id', fid, 'acknowledged', true);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- Every claim live now starts its progress clock at this migration, so nothing is called stalled for time before the clock existed.
update work_claim set progress_at = coalesce(progress_at, now()) where progress_at is null;

-- The schedule: every 5 seconds where pg_cron allows seconds, else every minute; nothing where the database has no pg_cron.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.schedule('haigen-room-watchdog', '5 seconds', 'select public.room_watchdog_tick()');
    exception when others then
      perform cron.schedule('haigen-room-watchdog', '* * * * *', 'select public.room_watchdog_tick()');
    end;
  end if;
end;
$$;

revoke all on function jarvis_work_limits() from public, anon, authenticated;
revoke all on function jarvis_claim_generation() from public, anon, authenticated;
revoke all on function jarvis_claim_progress() from public, anon, authenticated;
revoke all on function jarvis_flag_raise(uuid, text, text, uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function jarvis_flag_resolve(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function jarvis_claim_check(uuid, uuid, uuid, integer) from public, anon, authenticated, service_role;
revoke all on function jarvis_live_claims(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function jarvis_effect_json(work_effect) from public, anon, authenticated;
revoke all on function continuity_claim(uuid, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function continuity_claim_v2(uuid, uuid, uuid, integer, text, boolean) from public, anon, authenticated;
revoke all on function continuity_claim_start(uuid, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function continuity_effect_begin(uuid, uuid, uuid, integer, text, text, text, boolean) from public, anon, authenticated;
revoke all on function continuity_effect_settle(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function room_watchdog_tick() from public, anon, authenticated;
revoke all on function room_state() from public, anon, service_role;
revoke all on function room_flag_ack(uuid) from public, anon, service_role;
grant execute on function continuity_claim(uuid, uuid, uuid, integer) to service_role;
grant execute on function continuity_claim_v2(uuid, uuid, uuid, integer, text, boolean) to service_role;
grant execute on function continuity_claim_start(uuid, uuid, uuid, integer) to service_role;
grant execute on function continuity_effect_begin(uuid, uuid, uuid, integer, text, text, text, boolean) to service_role;
grant execute on function continuity_effect_settle(uuid, uuid, text, text, text) to service_role;
grant execute on function room_watchdog_tick() to service_role;
grant execute on function room_state() to authenticated;
grant execute on function room_flag_ack(uuid) to authenticated;
