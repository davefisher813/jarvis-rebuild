-- 0074: THE AGENT LAYER, PHASE 1: READ-ONLY CONTINUITY (Alfred's order, 2026-12-19, from the full proposals: Alfred's eight,
-- Astra's twelve and her resume call, Dave's balance rule, Astra's one addition). PREPARED. NOT APPLIED.
--
-- The question it answers, for any authorized agent, even after a month away (Astra): "What can I safely do next, and how will I
-- know it worked?" From shared records with sources, dates and owners, never from one model's conversation.
--
-- What it adds (all additive, nothing existing changes):
--   work_item        the queue and the waiting-on board (Astra 1; Alfred 4): goal, status, who owns the NEXT step, the actual
--                    question it waits on, dependencies, safe work now, the stop condition, the proof required.
--   ruling           Dave's rulings published once (Alfred 2; Astra 2): his exact words, the source, the date, the scope, and
--                    whether it is direct, relayed, a recommendation or an inference. An earlier ruling stays as history with the
--                    part that was replaced named. A recommendation or an inference never supersedes a direct or relayed ruling.
--   work_hold        holds visible to all agents (Alfred 8). A held item cannot be moved to In Progress or Done.
--   work_checkpoint  append-only, after each meaningful change (Astra 5): the last verified fact, the next step, changed files,
--                    risks, failed attempts and their conditions (Astra 11), and an uncertainty that is ALWAYS surfaced (Astra's
--                    addition: a consequential failure or uncertainty is never buried).
--   work_artifact    one shared file, never copies (Alfred 7; Astra 8): stable id, version, location, checksum, origin, access.
--                    The same location and version registered twice is the same row.
--   work_event       the replayable change feed behind inbox(since) and the wake-up briefing (Alfred 1 and 6; Astra's
--                    changes(cursor)). Written by triggers only; the cursor is its sequence.
--
-- The functions. Agent side (service role only; the gateway passes the owner and connection the token resolved to, never the
-- request's): continuity_inbox, continuity_resume, continuity_rules, continuity_board, continuity_checkpoint,
-- continuity_ruling_record, continuity_hold_record. Person side (the signed-in session): continuity_overview (the AI Hub's one
-- read), ruling_publish (direct), hold_place, hold_lift.
--
-- What it does NOT do (Phase 2 to 4, and the approval ruling): no claims or leases, no handoff acceptance, no question routing,
-- no execute. An agent may write only continuity records (its checkpoints, the artifacts it names, a relayed ruling or hold
-- marked as relayed). It cannot touch an item, a task, an event, a mail or a send. A direct ruling and a direct hold are the
-- person's alone. AI Off answers AI_DISABLED to every agent call here, as it does to every other agent method.
--
-- Rollback: supabase/rollback/0074_agent_continuity_down.sql. Proof: supabase/tests/continuity.sh on the local Postgres.

-- ---------------------------------------------------------------------------
-- 1. Tables.
-- ---------------------------------------------------------------------------

create table if not exists work_item (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  title text not null check (length(title) between 1 and 200),
  goal text not null check (length(goal) between 1 and 1000),
  status text not null default 'ready' check (status in ('ready', 'in_progress', 'blocked', 'waiting', 'done', 'cancelled')),
  -- Who owns the next step, as a name every agent reads the same way ("dave", "alfred", an agent's display name).
  next_owner text not null default 'dave' check (length(next_owner) between 1 and 64),
  owner_connection_id uuid,
  waiting_on text check (waiting_on is null or length(waiting_on) between 1 and 1000),
  due_at timestamptz,
  depends_on uuid[] not null default '{}' check (cardinality(depends_on) <= 20),
  safe_next text check (safe_next is null or length(safe_next) <= 1000),
  stop_condition text check (stop_condition is null or length(stop_condition) <= 1000),
  proof_required text check (proof_required is null or length(proof_required) <= 1000),
  known_gap text check (known_gap is null or length(known_gap) <= 1000),
  could_fool text check (could_fool is null or length(could_fool) <= 1000),
  created_by_kind text not null default 'user' check (created_by_kind in ('user', 'agent')),
  created_by_connection uuid,
  revision integer not null default 1,
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (owner_connection_id, owner_id) references agent_connection (id, owner_id) on delete set null (owner_connection_id),
  foreign key (created_by_connection, owner_id) references agent_connection (id, owner_id) on delete set null (created_by_connection),
  check (waiting_on is not null or status <> 'waiting')
);
create index if not exists work_item_owner_open_idx on work_item (owner_id, next_owner) where status not in ('done', 'cancelled');

create table if not exists ruling (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  scope text not null check (scope ~ '^[a-z0-9][a-z0-9_.-]{0,63}$'),
  title text not null check (length(title) between 1 and 200),
  words text not null check (length(words) between 1 and 4000),
  source_kind text not null check (source_kind in ('direct', 'relayed', 'recommendation', 'inference')),
  source_ref text check (source_ref is null or length(source_ref) <= 500),
  relayed_by text check (relayed_by is null or length(relayed_by) between 1 and 120),
  ruled_at timestamptz not null default now(),
  exceptions text check (exceptions is null or length(exceptions) <= 2000),
  status text not null default 'active' check (status in ('active', 'superseded', 'withdrawn')),
  supersedes_id uuid,
  replaces_part text check (replaces_part is null or length(replaces_part) <= 1000),
  recorded_by_kind text not null check (recorded_by_kind in ('user', 'agent')),
  recorded_by_connection uuid,
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (supersedes_id, owner_id) references ruling (id, owner_id) on delete set null (supersedes_id),
  foreign key (recorded_by_connection, owner_id) references agent_connection (id, owner_id) on delete set null (recorded_by_connection),
  -- Only the person records a direct ruling. An agent's record is relayed at most, and names who relayed it.
  check (recorded_by_kind = 'user' or source_kind <> 'direct'),
  check (source_kind <> 'relayed' or relayed_by is not null)
);
create index if not exists ruling_owner_scope_idx on ruling (owner_id, scope, ruled_at desc);

create table if not exists work_hold (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  work_item_id uuid,
  scope text check (scope is null or scope ~ '^[a-z0-9][a-z0-9_.-]{0,63}$'),
  words text not null check (length(words) between 1 and 2000),
  source_kind text not null check (source_kind in ('direct', 'relayed')),
  relayed_by text check (relayed_by is null or length(relayed_by) between 1 and 120),
  placed_at timestamptz not null default now(),
  lifted_at timestamptz,
  lift_words text check (lift_words is null or length(lift_words) between 1 and 2000),
  recorded_by_kind text not null check (recorded_by_kind in ('user', 'agent')),
  recorded_by_connection uuid,
  schema_version integer not null default 1,
  unique (id, owner_id),
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete cascade,
  foreign key (recorded_by_connection, owner_id) references agent_connection (id, owner_id) on delete set null (recorded_by_connection),
  check (work_item_id is not null or scope is not null),
  check (recorded_by_kind = 'user' or source_kind = 'relayed'),
  check (source_kind <> 'relayed' or relayed_by is not null),
  check ((lifted_at is null) = (lift_words is null))
);
create index if not exists work_hold_owner_active_idx on work_hold (owner_id) where lifted_at is null;

create table if not exists work_artifact (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  work_item_id uuid,
  kind text not null check (kind in ('catalog', 'design', 'export', 'screenshot', 'build', 'doc', 'commit', 'deploy', 'other')),
  title text not null check (length(title) between 1 and 200),
  version text not null default '1' check (length(version) between 1 and 80),
  location text not null check (length(location) between 1 and 1000),
  checksum text check (checksum is null or checksum ~ '^[0-9a-f]{40,128}$'),
  origin text check (origin is null or length(origin) <= 120),
  access text not null default 'readable' check (access in ('readable', 'restricted', 'missing', 'stale')),
  created_by_connection uuid,
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  -- One shared file, never copies: a location at a version is one row.
  unique (owner_id, location, version),
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete set null (work_item_id),
  foreign key (created_by_connection, owner_id) references agent_connection (id, owner_id) on delete set null (created_by_connection)
);

create table if not exists work_checkpoint (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  work_item_id uuid not null,
  item_revision integer not null check (item_revision >= 1),
  author_kind text not null check (author_kind in ('user', 'agent')),
  author_connection uuid,
  author_display text not null check (length(author_display) between 1 and 120),
  verified_fact text check (verified_fact is null or length(verified_fact) <= 2000),
  next_step text check (next_step is null or length(next_step) <= 1000),
  changed_files text[] not null default '{}' check (cardinality(changed_files) <= 100),
  risks text[] not null default '{}' check (cardinality(risks) <= 20),
  failed_attempts jsonb not null default '[]' check (jsonb_typeof(failed_attempts) = 'array' and jsonb_array_length(failed_attempts) <= 20),
  uncertain text check (uncertain is null or length(uncertain) <= 1000),
  artifact_ids uuid[] not null default '{}' check (cardinality(artifact_ids) <= 20),
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete cascade,
  foreign key (author_connection, owner_id) references agent_connection (id, owner_id) on delete set null (author_connection)
);
create index if not exists work_checkpoint_item_idx on work_checkpoint (work_item_id, created_at desc);

create table if not exists work_event (
  seq bigserial primary key,
  owner_id uuid not null,
  work_item_id uuid,
  kind text not null check (kind in ('work', 'status', 'ruling', 'hold', 'lift', 'checkpoint', 'artifact')),
  ref_id uuid not null,
  summary text not null check (length(summary) between 1 and 300),
  actor_display text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists work_event_owner_seq_idx on work_event (owner_id, seq);

-- Append-only where history matters: a checkpoint, an event, a ruling's words.
create or replace function jarvis_continuity_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end;
$$;

drop trigger if exists work_checkpoint_append_only on work_checkpoint;
create trigger work_checkpoint_append_only before update on work_checkpoint
  for each row execute function jarvis_continuity_append_only();
drop trigger if exists work_event_append_only on work_event;
create trigger work_event_append_only before update on work_event
  for each row execute function jarvis_continuity_append_only();
drop trigger if exists work_item_touch on work_item;
create trigger work_item_touch before insert or update on work_item
  for each row execute function jarvis_touch_revision();
drop trigger if exists work_item_protect on work_item;
create trigger work_item_protect before update on work_item
  for each row execute function jarvis_protect_columns('owner_id', 'created_by_kind', 'created_by_connection', 'schema_version');
-- A ruling's words are history: once recorded, nothing about it changes but its status, and only forward from active. Held
-- for every caller, the server included (jarvis_protect_columns lets the server through, which is right for a row the server
-- maintains and wrong for a record of what Dave said).
create or replace function jarvis_ruling_frozen()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') or old.status <> 'active' then
    raise exception 'a ruling is history' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists ruling_protect on ruling;
create trigger ruling_protect before update on ruling for each row execute function jarvis_ruling_frozen();

-- Row level security: the person reads their own; every write goes through a function below.
do $$
declare t text;
begin
  foreach t in array array['work_item', 'ruling', 'work_hold', 'work_artifact', 'work_checkpoint', 'work_event'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on table %I from public', t);
    execute format('revoke all on table %I from anon, authenticated', t);
    execute format('grant select on table %I to authenticated', t);
    execute format('grant all on table %I to service_role', t);
    execute format('drop policy if exists %I on %I', t || '_select', t);
    execute format('create policy %I on %I for select using (owner_id = auth.uid())', t || '_select', t);
  end loop;
end $$;
grant usage, select on sequence work_event_seq_seq to service_role;

-- ---------------------------------------------------------------------------
-- 2. The feed. Triggers only: nobody writes an event by hand.
-- ---------------------------------------------------------------------------

create or replace function jarvis_continuity_actor()
returns text
language sql
stable
set search_path = public
as $$
  select coalesce(nullif(current_setting('jarvis.continuity_actor', true), ''), 'Dave');
$$;

create or replace function jarvis_continuity_feed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  k text; s text; w uuid;
begin
  if tg_table_name = 'work_item' then
    w := new.id;
    if tg_op = 'INSERT' then k := 'work'; s := 'New: ' || new.title;
    elsif new.status is distinct from old.status then k := 'status'; s := new.title || ': ' || replace(new.status, '_', ' ');
    elsif new.next_owner is distinct from old.next_owner or new.waiting_on is distinct from old.waiting_on then
      k := 'work'; s := new.title || ': next step ' || new.next_owner;
    else return new;
    end if;
  elsif tg_table_name = 'ruling' then
    if tg_op = 'UPDATE' then return new; end if;
    k := 'ruling'; s := new.title;
  elsif tg_table_name = 'work_hold' then
    w := new.work_item_id;
    if tg_op = 'INSERT' then k := 'hold'; s := 'Hold: ' || left(new.words, 280);
    elsif new.lifted_at is not null and old.lifted_at is null then k := 'lift'; s := 'Lifted: ' || left(new.lift_words, 280);
    else return new;
    end if;
  elsif tg_table_name = 'work_checkpoint' then
    w := new.work_item_id; k := 'checkpoint';
    s := coalesce(nullif(left(new.verified_fact, 280), ''), nullif(left(new.next_step, 280), ''), 'Checkpoint');
  elsif tg_table_name = 'work_artifact' then
    w := new.work_item_id; k := 'artifact'; s := new.title || ' v' || new.version;
  end if;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (new.owner_id, w, k, new.id, left(s, 300), jarvis_continuity_actor());
  return new;
end;
$$;

drop trigger if exists work_item_feed on work_item;
create trigger work_item_feed after insert or update on work_item for each row execute function jarvis_continuity_feed();
drop trigger if exists ruling_feed on ruling;
create trigger ruling_feed after insert on ruling for each row execute function jarvis_continuity_feed();
drop trigger if exists work_hold_feed on work_hold;
create trigger work_hold_feed after insert or update on work_hold for each row execute function jarvis_continuity_feed();
drop trigger if exists work_checkpoint_feed on work_checkpoint;
create trigger work_checkpoint_feed after insert on work_checkpoint for each row execute function jarvis_continuity_feed();
drop trigger if exists work_artifact_feed on work_artifact;
create trigger work_artifact_feed after insert on work_artifact for each row execute function jarvis_continuity_feed();

-- ---------------------------------------------------------------------------
-- 3. Shared readers (internal; not granted to anyone).
-- ---------------------------------------------------------------------------

-- The connection behind an agent call, or the error to answer. Same questions as agent_capabilities (0045).
create or replace function jarvis_continuity_agent(p_owner uuid, p_connection uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c agent_connection%rowtype;
  sw text;
begin
  if not jarvis_is_server() then raise exception 'server only' using errcode = '42501'; end if;
  select * into c from agent_connection where id = p_connection and owner_id = p_owner;
  if not found then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  if c.status = 'revoked' then return jsonb_build_object('error', 'CONNECTION_REVOKED'); end if;
  if c.status <> 'connected' then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  sw := jarvis_ai_switch(p_owner);
  if sw <> 'ok' then return jsonb_build_object('error', sw); end if;
  return jsonb_build_object('display_name', c.display_name);
end;
$$;

create or replace function jarvis_ruling_json(r ruling)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'scope', r.scope, 'title', r.title, 'words', r.words, 'source_kind', r.source_kind, 'source_ref', r.source_ref,
    'relayed_by', r.relayed_by, 'ruled_at', r.ruled_at, 'exceptions', r.exceptions, 'status', r.status,
    'supersedes_id', r.supersedes_id, 'replaces_part', r.replaces_part);
$$;

create or replace function jarvis_hold_json(h work_hold)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', h.id, 'work_item_id', h.work_item_id, 'scope', h.scope, 'words', h.words, 'source_kind', h.source_kind,
    'relayed_by', h.relayed_by, 'placed_at', h.placed_at, 'lifted_at', h.lifted_at, 'lift_words', h.lift_words);
$$;

-- A work item as every reader sees it, with what it waits on and whether it is held, never a raw row.
create or replace function jarvis_work_json(w work_item)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', w.id, 'title', w.title, 'goal', w.goal, 'status', w.status, 'next_owner', w.next_owner, 'waiting_on', w.waiting_on,
    'due_at', w.due_at, 'depends_on', to_jsonb(w.depends_on), 'safe_next', w.safe_next, 'stop_condition', w.stop_condition,
    'proof_required', w.proof_required, 'known_gap', w.known_gap, 'could_fool', w.could_fool, 'revision', w.revision,
    'updated_at', w.updated_at,
    'held', exists (select 1 from work_hold h where h.owner_id = w.owner_id and h.work_item_id = w.id and h.lifted_at is null),
    'blocked_by', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'status', d.status) order by d.title)
                              from work_item d where d.owner_id = w.owner_id and d.id = any(w.depends_on) and d.status <> 'done'), '[]'::jsonb),
    'uncertain', (select c.uncertain from work_checkpoint c where c.work_item_id = w.id order by c.created_at desc limit 1));
$$;

-- Active rulings in a scope ("remodel" also answers "remodel.stage5"; null is every scope), newest first.
create or replace function jarvis_rulings_in(p_owner uuid, p_scope text)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(jarvis_ruling_json(r) order by r.ruled_at desc), '[]'::jsonb)
    from ruling r
   where r.owner_id = p_owner and r.status = 'active'
     and (p_scope is null or r.scope = p_scope or r.scope like p_scope || '.%' or p_scope like r.scope || '.%');
$$;

-- ---------------------------------------------------------------------------
-- 4. The agent's calls (service role; the gateway's).
-- ---------------------------------------------------------------------------

-- inbox(since): everything waiting for this agent the moment it checks in, and what changed while it was away.
create or replace function continuity_inbox(p_owner uuid, p_connection uuid, p_since bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  a jsonb; me text; cur bigint;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  me := lower(a->>'display_name');
  select coalesce(max(seq), 0) into cur from work_event where owner_id = p_owner;
  return jsonb_build_object(
    'agent', a->>'display_name',
    'cursor', cur,
    'mine', coalesce((select jsonb_agg(jarvis_work_json(w) order by w.due_at nulls last, w.updated_at)
                        from work_item w where w.owner_id = p_owner and w.status not in ('done', 'cancelled')
                         and (w.owner_connection_id = p_connection or lower(w.next_owner) = me)), '[]'::jsonb),
    'newly_unblocked', coalesce((select jsonb_agg(distinct jsonb_build_object('id', w.id, 'title', w.title))
                        from work_item w
                        join work_event e on e.owner_id = p_owner and e.seq > p_since and e.kind = 'status'
                        join work_item d on d.id = e.work_item_id and d.status = 'done' and d.id = any(w.depends_on)
                       where w.owner_id = p_owner and w.status not in ('done', 'cancelled')
                         and not exists (select 1 from work_item x where x.owner_id = p_owner and x.id = any(w.depends_on) and x.status <> 'done')), '[]'::jsonb),
    'holds', coalesce((select jsonb_agg(jarvis_hold_json(h) order by h.placed_at desc) from work_hold h
                        where h.owner_id = p_owner and h.lifted_at is null), '[]'::jsonb),
    'rulings_since', coalesce((select jsonb_agg(jarvis_ruling_json(r) order by r.ruled_at desc) from ruling r
                        where r.owner_id = p_owner and r.id in (select e.ref_id from work_event e where e.owner_id = p_owner and e.seq > p_since and e.kind = 'ruling')), '[]'::jsonb),
    'changes', coalesce((select jsonb_agg(jsonb_build_object('seq', e.seq, 'kind', e.kind, 'work_item_id', e.work_item_id, 'ref_id', e.ref_id,
                        'summary', e.summary, 'by', e.actor_display, 'at', e.created_at) order by e.seq)
                        from (select * from work_event where owner_id = p_owner and seq > p_since order by seq limit 200) e), '[]'::jsonb),
    'more', (select count(*) > 200 from work_event where owner_id = p_owner and seq > p_since));
end;
$$;

-- resume(work_id, since): the short brief (Astra's table), recomputed from the records on every call.
create or replace function continuity_resume(p_owner uuid, p_connection uuid, p_work uuid, p_since bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  a jsonb; w work_item%rowtype; last work_checkpoint%rowtype; scope_words text;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into w from work_item where id = p_work and owner_id = p_owner;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into last from work_checkpoint where work_item_id = w.id order by created_at desc limit 1;
  return jsonb_build_object(
    'work', jarvis_work_json(w),
    'goal', w.goal,
    'owner', w.next_owner,
    'latest_rulings', coalesce((select jsonb_agg(x) from (
                        select jarvis_ruling_json(r) x from ruling r
                         where r.owner_id = p_owner and r.status = 'active'
                           and (r.id in (select e.ref_id from work_event e where e.work_item_id = w.id and e.kind = 'ruling')
                                or exists (select 1 from work_hold h where h.work_item_id = w.id and h.scope is not null and r.scope = h.scope))
                         order by r.ruled_at desc limit 10) q), '[]'::jsonb),
    'changes_since', coalesce((select jsonb_agg(jsonb_build_object('seq', e.seq, 'kind', e.kind, 'summary', e.summary, 'by', e.actor_display, 'at', e.created_at) order by e.seq)
                        from (select * from work_event where owner_id = p_owner and work_item_id = w.id and seq > p_since order by seq limit 100) e), '[]'::jsonb),
    'could_fool', w.could_fool,
    'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'title', f.title, 'version', f.version,
                        'location', f.location, 'checksum', f.checksum, 'access', f.access) order by f.created_at desc)
                        from work_artifact f where f.owner_id = p_owner and f.work_item_id = w.id), '[]'::jsonb),
    'known_gap', w.known_gap,
    'waiting_on', w.waiting_on,
    'blocked_by', jarvis_work_json(w)->'blocked_by',
    'holds', coalesce((select jsonb_agg(jarvis_hold_json(h) order by h.placed_at desc) from work_hold h
                        where h.owner_id = p_owner and h.lifted_at is null and h.work_item_id = w.id), '[]'::jsonb),
    'safe_next', w.safe_next,
    'stop_condition', w.stop_condition,
    'proof_required', w.proof_required,
    'last_checkpoint', case when last.id is null then null else jsonb_build_object(
                        'at', last.created_at, 'by', last.author_display, 'verified_fact', last.verified_fact, 'next_step', last.next_step,
                        'changed_files', to_jsonb(last.changed_files), 'risks', to_jsonb(last.risks), 'uncertain', last.uncertain) end,
    'failed_attempts', coalesce((select jsonb_agg(fa) from (select jsonb_array_elements(c.failed_attempts) fa from work_checkpoint c
                        where c.work_item_id = w.id order by c.created_at desc limit 20) q), '[]'::jsonb),
    'uncertain', coalesce((select jsonb_agg(jsonb_build_object('at', c.created_at, 'by', c.author_display, 'words', c.uncertain) order by c.created_at desc)
                        from work_checkpoint c where c.work_item_id = w.id and c.uncertain is not null
                         and c.created_at = (select max(c2.created_at) from work_checkpoint c2 where c2.work_item_id = w.id)), '[]'::jsonb),
    'cursor', (select coalesce(max(seq), 0) from work_event where owner_id = p_owner));
end;
$$;

-- resolve_rules(scope): the effective rulings, their sources, what they replaced, and the holds in that scope.
create or replace function continuity_rules(p_owner uuid, p_connection uuid, p_scope text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare a jsonb;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  return jsonb_build_object(
    'scope', p_scope,
    'active', jarvis_rulings_in(p_owner, p_scope),
    'history', coalesce((select jsonb_agg(jarvis_ruling_json(r) order by r.ruled_at desc) from ruling r
                 where r.owner_id = p_owner and r.status <> 'active'
                   and (p_scope is null or r.scope = p_scope or r.scope like p_scope || '.%' or p_scope like r.scope || '.%')), '[]'::jsonb),
    'holds', coalesce((select jsonb_agg(jarvis_hold_json(h) order by h.placed_at desc) from work_hold h
                 where h.owner_id = p_owner and h.lifted_at is null and h.scope is not null
                   and (p_scope is null or h.scope = p_scope or h.scope like p_scope || '.%' or p_scope like h.scope || '.%')), '[]'::jsonb));
end;
$$;

-- The waiting-on board: every open item, tagged by who owns the next step.
create or replace function continuity_board(p_owner uuid, p_connection uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare a jsonb;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  return jsonb_build_object('items', coalesce((select jsonb_agg(jarvis_work_json(w) order by lower(w.next_owner), w.due_at nulls last, w.updated_at)
    from work_item w where w.owner_id = p_owner and w.status not in ('done', 'cancelled')), '[]'::jsonb));
end;
$$;

-- checkpoint(work_id, version, update). With no work id it opens a new item owned by this agent. A stale revision answers
-- VERSION_CONFLICT with the live one; a held item cannot move to In Progress or Done (HELD).
create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a jsonb; w work_item%rowtype; u jsonb := coalesce(p_update, '{}'::jsonb); f jsonb; art uuid; arts uuid[] := '{}';
  new_status text; cp uuid;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  perform set_config('jarvis.continuity_actor', a->>'display_name', true);
  new_status := u->>'status';
  if new_status is not null and new_status not in ('ready', 'in_progress', 'blocked', 'waiting', 'done', 'cancelled') then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;

  if p_work is null then
    if coalesce(u->>'title', '') = '' or coalesce(u->>'goal', '') = '' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
    begin
      insert into work_item (owner_id, title, goal, status, next_owner, owner_connection_id, waiting_on, due_at, depends_on, safe_next,
                             stop_condition, proof_required, known_gap, could_fool, created_by_kind, created_by_connection)
      values (p_owner, u->>'title', u->>'goal', coalesce(new_status, 'in_progress'), coalesce(u->>'next_owner', a->>'display_name'),
              p_connection, u->>'waiting_on', (u->>'due_at')::timestamptz,
              coalesce(array(select (jsonb_array_elements_text(u->'depends_on'))::uuid), '{}'), u->>'safe_next', u->>'stop_condition',
              u->>'proof_required', u->>'known_gap', u->>'could_fool', 'agent', p_connection)
      returning * into w;
    exception when check_violation or invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
      return jsonb_build_object('error', 'INVALID_PAYLOAD');
    end;
  else
    select * into w from work_item where id = p_work and owner_id = p_owner for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if p_expected_revision is null or p_expected_revision <> w.revision then
      return jsonb_build_object('error', 'VERSION_CONFLICT', 'revision', w.revision);
    end if;
    if new_status in ('in_progress', 'done')
       and exists (select 1 from work_hold h where h.owner_id = p_owner and h.work_item_id = w.id and h.lifted_at is null) then
      return jsonb_build_object('error', 'HELD');
    end if;
    begin
      update work_item set
        status = coalesce(new_status, status),
        next_owner = coalesce(u->>'next_owner', next_owner),
        waiting_on = case when u ? 'waiting_on' then u->>'waiting_on' else waiting_on end,
        due_at = case when u ? 'due_at' then (u->>'due_at')::timestamptz else due_at end,
        depends_on = case when u ? 'depends_on' then coalesce(array(select (jsonb_array_elements_text(u->'depends_on'))::uuid), '{}') else depends_on end,
        safe_next = case when u ? 'safe_next' then u->>'safe_next' else safe_next end,
        stop_condition = case when u ? 'stop_condition' then u->>'stop_condition' else stop_condition end,
        proof_required = case when u ? 'proof_required' then u->>'proof_required' else proof_required end,
        known_gap = case when u ? 'known_gap' then u->>'known_gap' else known_gap end,
        could_fool = case when u ? 'could_fool' then u->>'could_fool' else could_fool end
       where id = w.id
      returning * into w;
    exception when check_violation or invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
      return jsonb_build_object('error', 'INVALID_PAYLOAD');
    end;
  end if;

  -- The artifacts it names: one row per location and version, shared, never copied.
  for f in select * from jsonb_array_elements(coalesce(u->'artifacts', '[]'::jsonb)) loop
    begin
      insert into work_artifact (owner_id, work_item_id, kind, title, version, location, checksum, origin, access, created_by_connection)
      values (p_owner, w.id, coalesce(f->>'kind', 'other'), f->>'title', coalesce(f->>'version', '1'), f->>'location', f->>'checksum',
              coalesce(f->>'origin', a->>'display_name'), coalesce(f->>'access', 'readable'), p_connection)
      on conflict (owner_id, location, version) do nothing
      returning id into art;
      if art is null then
        select id into art from work_artifact where owner_id = p_owner and location = f->>'location' and version = coalesce(f->>'version', '1');
      end if;
      arts := arts || art;
      art := null;
    exception when check_violation or not_null_violation then
      return jsonb_build_object('error', 'INVALID_PAYLOAD');
    end;
  end loop;

  begin
    insert into work_checkpoint (owner_id, work_item_id, item_revision, author_kind, author_connection, author_display, verified_fact, next_step,
                                 changed_files, risks, failed_attempts, uncertain, artifact_ids)
    values (p_owner, w.id, w.revision, 'agent', p_connection, a->>'display_name', u->>'verified_fact', u->>'next_step',
            coalesce(array(select jsonb_array_elements_text(u->'changed_files')), '{}'),
            coalesce(array(select jsonb_array_elements_text(u->'risks')), '{}'),
            coalesce(u->'failed_attempts', '[]'::jsonb), u->>'uncertain', arts)
    returning id into cp;
  exception when check_violation then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  return jsonb_build_object('work_id', w.id, 'revision', w.revision, 'checkpoint_id', cp, 'artifact_ids', to_jsonb(arts));
end;
$$;

-- An agent records a ruling it carries from Dave (relayed, with his exact words and the source), or a recommendation or an
-- inference, marked as such. It never records a direct ruling, and a recommendation or an inference never supersedes a ruling.
create or replace function continuity_ruling_record(p_owner uuid, p_connection uuid, p_ruling jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; r jsonb := coalesce(p_ruling, '{}'::jsonb); old ruling%rowtype; id_new uuid; kind text;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  perform set_config('jarvis.continuity_actor', a->>'display_name', true);
  kind := r->>'source_kind';
  if kind is null or kind not in ('relayed', 'recommendation', 'inference') then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  if r ? 'supersedes_id' then
    select * into old from ruling where id = (r->>'supersedes_id')::uuid and owner_id = p_owner for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if old.status <> 'active' then return jsonb_build_object('error', 'VERSION_CONFLICT'); end if;
    if kind <> 'relayed' and old.source_kind in ('direct', 'relayed') then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  end if;
  begin
    insert into ruling (owner_id, scope, title, words, source_kind, source_ref, relayed_by, ruled_at, exceptions, supersedes_id, replaces_part,
                        recorded_by_kind, recorded_by_connection)
    values (p_owner, r->>'scope', r->>'title', r->>'words', kind, r->>'source_ref',
            case when kind = 'relayed' then coalesce(r->>'relayed_by', a->>'display_name') else r->>'relayed_by' end,
            coalesce((r->>'ruled_at')::timestamptz, now()), r->>'exceptions', old.id, r->>'replaces_part', 'agent', p_connection)
    returning id into id_new;
  exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  if old.id is not null then update ruling set status = 'superseded' where id = old.id; end if;
  return jsonb_build_object('ruling_id', id_new, 'supersedes_id', old.id);
end;
$$;

-- An agent records a hold Dave placed or lifted, relayed, in his words. Lifting needs the lift's words too.
create or replace function continuity_hold_record(p_owner uuid, p_connection uuid, p_hold jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; h jsonb := coalesce(p_hold, '{}'::jsonb); hid uuid;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  perform set_config('jarvis.continuity_actor', a->>'display_name', true);
  if h ? 'lift_id' then
    update work_hold set lifted_at = now(), lift_words = h->>'lift_words'
     where id = (h->>'lift_id')::uuid and owner_id = p_owner and lifted_at is null and nullif(h->>'lift_words', '') is not null
    returning id into hid;
    if hid is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    return jsonb_build_object('hold_id', hid, 'lifted', true);
  end if;
  if h ? 'work_item_id' and not exists (select 1 from work_item where id = (h->>'work_item_id')::uuid and owner_id = p_owner) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  begin
    insert into work_hold (owner_id, work_item_id, scope, words, source_kind, relayed_by, recorded_by_kind, recorded_by_connection)
    values (p_owner, (h->>'work_item_id')::uuid, h->>'scope', h->>'words', 'relayed', coalesce(h->>'relayed_by', a->>'display_name'), 'agent', p_connection)
    returning id into hid;
  exception when check_violation or not_null_violation or invalid_text_representation then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  return jsonb_build_object('hold_id', hid, 'lifted', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. The person's calls (the signed-in session).
-- ---------------------------------------------------------------------------

-- The AI Hub's one read: the waiting-on board, the holds, the rulings, and every open uncertainty (never buried).
create or replace function continuity_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jarvis_work_json(w) order by (lower(w.next_owner) <> 'dave'), lower(w.next_owner), w.due_at nulls last, w.updated_at)
               from work_item w where w.owner_id = me and w.status not in ('done', 'cancelled')), '[]'::jsonb),
    'holds', coalesce((select jsonb_agg(jarvis_hold_json(h) || jsonb_build_object('work_title', (select title from work_item where id = h.work_item_id))
               order by h.placed_at desc) from work_hold h where h.owner_id = me and h.lifted_at is null), '[]'::jsonb),
    'rulings', coalesce((select jsonb_agg(x) from (select jarvis_ruling_json(r) x from ruling r
               where r.owner_id = me and r.status = 'active' order by r.ruled_at desc limit 30) q), '[]'::jsonb));
end;
$$;

-- Dave's own ruling, recorded as direct. Optionally supersedes one, naming the part replaced.
create or replace function ruling_publish(p_ruling jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); r jsonb := coalesce(p_ruling, '{}'::jsonb); old ruling%rowtype; id_new uuid;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  if r ? 'supersedes_id' then
    select * into old from ruling where id = (r->>'supersedes_id')::uuid and owner_id = me for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if old.status <> 'active' then return jsonb_build_object('error', 'VERSION_CONFLICT'); end if;
  end if;
  begin
    insert into ruling (owner_id, scope, title, words, source_kind, source_ref, ruled_at, exceptions, supersedes_id, replaces_part, recorded_by_kind)
    values (me, r->>'scope', r->>'title', r->>'words', 'direct', r->>'source_ref', coalesce((r->>'ruled_at')::timestamptz, now()),
            r->>'exceptions', old.id, r->>'replaces_part', 'user')
    returning id into id_new;
  exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  if old.id is not null then update ruling set status = 'superseded' where id = old.id; end if;
  return jsonb_build_object('ruling_id', id_new, 'supersedes_id', old.id);
end;
$$;

create or replace function hold_place(p_hold jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); h jsonb := coalesce(p_hold, '{}'::jsonb); hid uuid;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  if h ? 'work_item_id' and not exists (select 1 from work_item where id = (h->>'work_item_id')::uuid and owner_id = me) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  begin
    insert into work_hold (owner_id, work_item_id, scope, words, source_kind, recorded_by_kind)
    values (me, (h->>'work_item_id')::uuid, h->>'scope', h->>'words', 'direct', 'user')
    returning id into hid;
  exception when check_violation or not_null_violation or invalid_text_representation then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  return jsonb_build_object('hold_id', hid);
end;
$$;

create or replace function hold_lift(p_hold uuid, p_words text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); hid uuid;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  if nullif(p_words, '') is null then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  update work_hold set lifted_at = now(), lift_words = p_words where id = p_hold and owner_id = me and lifted_at is null returning id into hid;
  if hid is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('hold_id', hid, 'lifted', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Grants. The agent's calls are the server's; the person's are the session's; the helpers are nobody's.
-- ---------------------------------------------------------------------------

revoke all on function jarvis_continuity_append_only() from public, anon, authenticated;
revoke all on function jarvis_ruling_frozen() from public, anon, authenticated;
revoke all on function jarvis_continuity_actor() from public, anon, authenticated;
revoke all on function jarvis_continuity_feed() from public, anon, authenticated;
revoke all on function jarvis_continuity_agent(uuid, uuid) from public, anon, authenticated;
revoke all on function jarvis_ruling_json(ruling) from public, anon, authenticated;
revoke all on function jarvis_hold_json(work_hold) from public, anon, authenticated;
revoke all on function jarvis_work_json(work_item) from public, anon, authenticated;
revoke all on function jarvis_rulings_in(uuid, text) from public, anon, authenticated;
revoke all on function continuity_inbox(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function continuity_rules(uuid, uuid, text) from public, anon, authenticated;
revoke all on function continuity_board(uuid, uuid) from public, anon, authenticated;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function continuity_ruling_record(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function continuity_hold_record(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function continuity_inbox(uuid, uuid, bigint) to service_role;
grant execute on function continuity_resume(uuid, uuid, uuid, bigint) to service_role;
grant execute on function continuity_rules(uuid, uuid, text) to service_role;
grant execute on function continuity_board(uuid, uuid) to service_role;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
grant execute on function continuity_ruling_record(uuid, uuid, jsonb) to service_role;
grant execute on function continuity_hold_record(uuid, uuid, jsonb) to service_role;
revoke all on function continuity_overview() from public, anon;
revoke all on function ruling_publish(jsonb) from public, anon;
revoke all on function hold_place(jsonb) from public, anon;
revoke all on function hold_lift(uuid, text) from public, anon;
grant execute on function continuity_overview() to authenticated;
grant execute on function ruling_publish(jsonb) to authenticated;
grant execute on function hold_place(jsonb) to authenticated;
grant execute on function hold_lift(uuid, text) to authenticated;
