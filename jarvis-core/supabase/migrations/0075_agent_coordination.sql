-- 0075: THE AGENT LAYER, PHASE 2: COORDINATION (Alfred's order, 2026-12-19, Astra's build order step 2). PREPARED. NOT APPLIED.
-- Needs 0074.
--
-- Astra: "Add claims, accepted handoffs, question routing, response receipts and replayable events. Test an offline receiver, two
-- simultaneous claims and an answer delivered twice." Alfred 3: "a handoff is not done until the receiver confirms."
--
-- What it adds (additive; 0074's functions are wrapped, never edited, and the rollback puts them back):
--   CLAIMS     a renewable lease on a work item, ten minutes, renewed by claiming again. One atomic update. A new owner gets a
--              higher lease version. While a lease is live only its holder checkpoints the item; a holder whose lease ran out
--              cannot commit a late write (LEASE_EXPIRED) and must claim again, which another agent may have done first.
--   HANDOFFS   offered with the objective, what changed, the last verified state, the remaining steps and the proof required,
--              and an acceptance deadline. Until the receiver accepts, the sender stays the owner and accountable. Accepting
--              confirms the receiver can open the sources and states its next step; ownership and a fresh lease move in the
--              same statement. A decline says why. An offline receiver finds the offer in its inbox when it checks in.
--   QUESTIONS  asked once: an equal open question is found and the new blocked work is attached to it. A named decision maker,
--              the exact alternatives and what each unblocks, the asker's recommendation, the cost of delay, a deadline, the
--              permitted fallback. States: queued, delivered, seen, answered, applied; seen only on evidence (the person opened
--              it). An answer wakes every blocked item that was waiting on it. The same answer twice is a replay that changes
--              nothing; a different answer to an answered question is refused. A deadline passing never answers anything.
--
-- Rollback: supabase/rollback/0075_agent_coordination_down.sql. Proof: supabase/tests/coordination.sh.

-- ---------------------------------------------------------------------------
-- 1. Columns and tables.
-- ---------------------------------------------------------------------------

-- The lease lives beside the item, not on it: renewing it every two minutes must not move the item's revision, which is what
-- a checkpoint is written against.
create table if not exists work_claim (
  work_item_id uuid primary key,
  owner_id uuid not null,
  holder uuid,
  lease_version integer not null default 0,
  expires_at timestamptz,
  claimed_at timestamptz,
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete cascade,
  foreign key (holder, owner_id) references agent_connection (id, owner_id) on delete set null (holder)
);

create table if not exists work_handoff (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_item_id uuid not null,
  from_connection uuid,
  from_display text not null check (length(from_display) between 1 and 120),
  to_connection uuid not null,
  objective text not null check (length(objective) between 1 and 1000),
  what_changed text check (what_changed is null or length(what_changed) <= 2000),
  last_verified text check (last_verified is null or length(last_verified) <= 2000),
  remaining_steps text[] not null default '{}' check (cardinality(remaining_steps) <= 20),
  proof_required text check (proof_required is null or length(proof_required) <= 1000),
  accept_by timestamptz not null,
  status text not null default 'offered' check (status in ('offered', 'accepted', 'declined', 'withdrawn')),
  decline_reason text check (decline_reason is null or length(decline_reason) between 1 and 1000),
  receiver_next_step text check (receiver_next_step is null or length(receiver_next_step) between 1 and 1000),
  sources_confirmed boolean not null default false,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete cascade,
  foreign key (from_connection, owner_id) references agent_connection (id, owner_id) on delete set null (from_connection),
  foreign key (to_connection, owner_id) references agent_connection (id, owner_id) on delete cascade,
  check (status <> 'accepted' or (sources_confirmed and receiver_next_step is not null)),
  check (status <> 'declined' or decline_reason is not null)
);
-- One open offer per item at a time.
create unique index if not exists work_handoff_one_open_idx on work_handoff (work_item_id) where status = 'offered';

create table if not exists work_question (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_item_id uuid,
  asked_by_connection uuid,
  asked_by text not null check (length(asked_by) between 1 and 120),
  decision_maker text not null check (length(decision_maker) between 1 and 64),
  question text not null check (length(question) between 1 and 1000),
  dedupe_key text not null,
  alternatives jsonb not null check (jsonb_typeof(alternatives) = 'array' and jsonb_array_length(alternatives) between 2 and 6),
  recommendation text check (recommendation is null or length(recommendation) <= 1000),
  delay_cost text check (delay_cost is null or length(delay_cost) <= 1000),
  deadline timestamptz,
  fallback text check (fallback is null or length(fallback) <= 1000),
  blocked_work uuid[] not null default '{}' check (cardinality(blocked_work) <= 20),
  status text not null default 'queued' check (status in ('queued', 'delivered', 'seen', 'answered', 'applied', 'withdrawn')),
  answer_key text,
  answer_words text check (answer_words is null or length(answer_words) <= 2000),
  answered_by text,
  delivered_at timestamptz,
  seen_at timestamptz,
  answered_at timestamptz,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete set null (work_item_id),
  foreign key (asked_by_connection, owner_id) references agent_connection (id, owner_id) on delete set null (asked_by_connection),
  check ((status in ('answered', 'applied')) = (answer_key is not null))
);
-- Ask once: one open question per owner and wording.
create unique index if not exists work_question_open_idx on work_question (owner_id, dedupe_key) where status in ('queued', 'delivered', 'seen');

do $$
declare t text;
begin
  foreach t in array array['work_claim', 'work_handoff', 'work_question'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on table %I from public', t);
    execute format('revoke all on table %I from anon, authenticated', t);
    execute format('grant select on table %I to authenticated', t);
    execute format('grant all on table %I to service_role', t);
    execute format('drop policy if exists %I on %I', t || '_select', t);
    execute format('create policy %I on %I for select using (owner_id = auth.uid())', t || '_select', t);
  end loop;
end $$;

-- The feed gains four kinds.
alter table work_event drop constraint if exists work_event_kind_check;
alter table work_event add constraint work_event_kind_check
  check (kind in ('work', 'status', 'ruling', 'hold', 'lift', 'checkpoint', 'artifact', 'claim', 'handoff', 'question', 'answer'));

-- ---------------------------------------------------------------------------
-- 2. Helpers (internal).
-- ---------------------------------------------------------------------------

create or replace function jarvis_coord_event(p_owner uuid, p_work uuid, p_kind text, p_ref uuid, p_summary text, p_actor text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (p_owner, p_work, p_kind, p_ref, left(p_summary, 300), coalesce(p_actor, 'Dave'));
$$;

-- The question's wording for "ask once": case, spacing and closing punctuation do not make a new question.
create or replace function jarvis_question_key(p_work uuid, p_text text)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(p_work::text, '-') || ':' || regexp_replace(regexp_replace(lower(trim(p_text)), '\s+', ' ', 'g'), '[?.!\s]+$', '');
$$;

create or replace function jarvis_question_json(q work_question)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', q.id, 'work_item_id', q.work_item_id, 'asked_by', q.asked_by, 'decision_maker', q.decision_maker, 'question', q.question,
    'alternatives', q.alternatives, 'recommendation', q.recommendation, 'delay_cost', q.delay_cost, 'deadline', q.deadline,
    'fallback', q.fallback, 'blocked_work', to_jsonb(q.blocked_work), 'status', q.status, 'answer_key', q.answer_key,
    'answer_words', q.answer_words, 'answered_by', q.answered_by, 'answered_at', q.answered_at,
    -- A deadline that passed is said; it never answers.
    'overdue', q.deadline is not null and q.deadline < now() and q.status in ('queued', 'delivered', 'seen'));
$$;

create or replace function jarvis_handoff_json(h work_handoff)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', h.id, 'work_item_id', h.work_item_id, 'from', h.from_display,
    'to', (select display_name from agent_connection where id = h.to_connection), 'objective', h.objective,
    'what_changed', h.what_changed, 'last_verified', h.last_verified, 'remaining_steps', to_jsonb(h.remaining_steps),
    'proof_required', h.proof_required, 'accept_by', h.accept_by,
    'status', case when h.status = 'offered' and h.accept_by < now() then 'expired' else h.status end,
    'decline_reason', h.decline_reason, 'receiver_next_step', h.receiver_next_step, 'settled_at', h.settled_at);
$$;

create or replace function jarvis_claim_json(p_work uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  select case when c.holder is null then null else jsonb_build_object(
    'by', (select display_name from agent_connection where id = c.holder), 'lease_version', c.lease_version,
    'expires_at', c.expires_at, 'live', c.expires_at > now()) end
  from work_claim c where c.work_item_id = p_work;
$$;

-- ---------------------------------------------------------------------------
-- 3. Wrap 0074's readers and the checkpoint (renamed once; the rollback renames them back).
-- ---------------------------------------------------------------------------

do $$ begin
  if to_regprocedure('jarvis_inbox_0074(uuid,uuid,bigint)') is null then
    alter function continuity_inbox(uuid, uuid, bigint) rename to jarvis_inbox_0074;
    alter function continuity_resume(uuid, uuid, uuid, bigint) rename to jarvis_resume_0074;
    alter function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) rename to jarvis_checkpoint_0074;
    alter function continuity_overview() rename to jarvis_overview_0074;
  end if;
end $$;
revoke all on function jarvis_inbox_0074(uuid, uuid, bigint) from public, anon, authenticated, service_role;
revoke all on function jarvis_resume_0074(uuid, uuid, uuid, bigint) from public, anon, authenticated, service_role;
revoke all on function jarvis_checkpoint_0074(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function jarvis_overview_0074() from public, anon, authenticated, service_role;

-- inbox: 0074's, plus the handoffs offered to this agent, the questions it is the decision maker for, and its own questions'
-- answers since the cursor.
create or replace function continuity_inbox(p_owner uuid, p_connection uuid, p_since bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare base jsonb; me text;
begin
  base := jarvis_inbox_0074(p_owner, p_connection, p_since);
  if base ? 'error' then return base; end if;
  me := lower(base->>'agent');
  return base || jsonb_build_object(
    'handoffs_offered', coalesce((select jsonb_agg(jarvis_handoff_json(h) order by h.created_at) from work_handoff h
                          where h.owner_id = p_owner and h.to_connection = p_connection and h.status = 'offered'), '[]'::jsonb),
    'my_offers', coalesce((select jsonb_agg(jarvis_handoff_json(h) order by h.created_at) from work_handoff h
                          where h.owner_id = p_owner and h.from_connection = p_connection
                            and (h.status = 'offered' or h.id in (select e.ref_id from work_event e where e.owner_id = p_owner and e.seq > p_since and e.kind = 'handoff'))), '[]'::jsonb),
    'questions_for_me', coalesce((select jsonb_agg(jarvis_question_json(q) order by q.deadline nulls last, q.created_at) from work_question q
                          where q.owner_id = p_owner and lower(q.decision_maker) = me and q.status in ('queued', 'delivered', 'seen')), '[]'::jsonb),
    'answers', coalesce((select jsonb_agg(jarvis_question_json(q) order by q.answered_at) from work_question q
                          where q.owner_id = p_owner and q.asked_by_connection = p_connection and q.status = 'answered'), '[]'::jsonb));
end;
$$;

create or replace function continuity_resume(p_owner uuid, p_connection uuid, p_work uuid, p_since bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare base jsonb; w work_item%rowtype;
begin
  base := jarvis_resume_0074(p_owner, p_connection, p_work, p_since);
  if base ? 'error' then return base; end if;
  select * into w from work_item where id = p_work and owner_id = p_owner;
  return base || jsonb_build_object(
    'claim', jarvis_claim_json(w.id),
    'handoff', (select jarvis_handoff_json(h) from work_handoff h where h.work_item_id = w.id order by h.created_at desc limit 1),
    'questions', coalesce((select jsonb_agg(jarvis_question_json(q) order by q.created_at desc) from work_question q
                   where q.owner_id = p_owner and (q.work_item_id = w.id or w.id = any(q.blocked_work)) and q.status <> 'withdrawn'), '[]'::jsonb));
end;
$$;

-- checkpoint: 0074's, behind the lease. While a lease is live only its holder writes; the holder of a lapsed lease writes nothing
-- until it claims again.
create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c work_claim%rowtype; a jsonb;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  if p_work is not null then
    -- The item's row lock orders this against a claim in flight.
    perform 1 from work_item where id = p_work and owner_id = p_owner for update;
    select * into c from work_claim where work_item_id = p_work and owner_id = p_owner;
    if found and c.holder is not null then
      if c.holder <> p_connection and c.expires_at > now() then
        return jsonb_build_object('error', 'CLAIMED', 'claim', jarvis_claim_json(p_work));
      end if;
      if c.holder = p_connection and c.expires_at <= now() then
        return jsonb_build_object('error', 'LEASE_EXPIRED', 'claim', jarvis_claim_json(p_work));
      end if;
    end if;
  end if;
  return jarvis_checkpoint_0074(p_owner, p_connection, p_work, p_expected_revision, p_update);
end;
$$;

-- The person's overview: 0074's, plus the questions waiting on him, which this read marks delivered (shown on his screen).
create or replace function continuity_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); base jsonb;
begin
  base := jarvis_overview_0074();
  update work_question set status = 'delivered', delivered_at = now()
   where owner_id = me and status = 'queued' and lower(decision_maker) = 'dave';
  return base || jsonb_build_object(
    'questions', coalesce((select jsonb_agg(jarvis_question_json(q) order by q.deadline nulls last, q.created_at) from work_question q
                   where q.owner_id = me and lower(q.decision_maker) = 'dave' and q.status in ('delivered', 'seen')), '[]'::jsonb),
    'handoffs', coalesce((select jsonb_agg(jarvis_handoff_json(h) order by h.created_at desc) from work_handoff h
                   where h.owner_id = me and h.status = 'offered'), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Claims.
-- ---------------------------------------------------------------------------

-- claim(work_id, expected_version): one atomic update. The holder renews by claiming with the version it holds; another agent
-- takes a lapsed lease with the version it read, and gets the next one. A live lease held by someone else is a conflict.
create or replace function continuity_claim(p_owner uuid, p_connection uuid, p_work uuid, p_expected_version integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; w work_item%rowtype; c work_claim%rowtype; renew boolean;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into w from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if w.status in ('done', 'cancelled') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  -- A hold on the item stops a claim (reading it is never stopped).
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
  update work_claim set holder = p_connection,
         lease_version = case when renew then lease_version else lease_version + 1 end,
         expires_at = now() + interval '10 minutes',
         claimed_at = case when renew then claimed_at else now() end
   where work_item_id = w.id returning * into c;
  if not renew then
    perform jarvis_coord_event(p_owner, w.id, 'claim', w.id, w.title || ': claimed by ' || (a->>'display_name'), a->>'display_name');
  end if;
  return jsonb_build_object('work_id', w.id, 'lease_version', c.lease_version, 'expires_at', c.expires_at, 'renewed', renew,
                            'revision', w.revision, 'renew_every_seconds', 120);
end;
$$;

create or replace function continuity_release(p_owner uuid, p_connection uuid, p_work uuid, p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; wid uuid;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  update work_claim set expires_at = now()
   where work_item_id = p_work and owner_id = p_owner and holder = p_connection and lease_version = p_version and expires_at > now()
  returning work_item_id into wid;
  if wid is null then return jsonb_build_object('error', 'VERSION_CONFLICT'); end if;
  return jsonb_build_object('work_id', wid, 'released', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Handoffs.
-- ---------------------------------------------------------------------------

create or replace function continuity_handoff_offer(p_owner uuid, p_connection uuid, p_work uuid, p_to uuid, p_offer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; w work_item%rowtype; c work_claim%rowtype; o jsonb := coalesce(p_offer, '{}'::jsonb); hid uuid; to_name text; live boolean;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into w from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  -- Only the one who has the work hands it over: its live lease holder, or its owner when nobody holds a lease.
  select * into c from work_claim where work_item_id = w.id;
  live := c.holder is not null and c.expires_at > now();
  if not ((live and c.holder = p_connection) or (not live and w.owner_connection_id = p_connection)) then
    return jsonb_build_object('error', 'SCOPE_DENIED');
  end if;
  if p_to = p_connection then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select display_name into to_name from agent_connection where id = p_to and owner_id = p_owner and status = 'connected';
  if to_name is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  -- A stale open offer (past its deadline) is withdrawn by the new one; a live one is a conflict.
  update work_handoff set status = 'withdrawn', settled_at = now() where work_item_id = w.id and status = 'offered' and accept_by < now();
  begin
    insert into work_handoff (owner_id, work_item_id, from_connection, from_display, to_connection, objective, what_changed, last_verified,
                              remaining_steps, proof_required, accept_by)
    values (p_owner, w.id, p_connection, a->>'display_name', p_to, o->>'objective', o->>'what_changed', o->>'last_verified',
            coalesce(array(select jsonb_array_elements_text(o->'remaining_steps')), '{}'), coalesce(o->>'proof_required', w.proof_required),
            coalesce((o->>'accept_by')::timestamptz, now() + interval '24 hours'))
    returning id into hid;
  exception
    when unique_violation then return jsonb_build_object('error', 'VERSION_CONFLICT');
    when check_violation or not_null_violation or invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  perform jarvis_coord_event(p_owner, w.id, 'handoff', hid, w.title || ': offered to ' || to_name, a->>'display_name');
  return jsonb_build_object('handoff_id', hid, 'status', 'offered', 'owner_until_accepted', a->>'display_name');
end;
$$;

-- accept(transfer, version): the receiver confirms it can open the sources and says its next step; the work, the next step's
-- owner and a fresh lease move to it in one statement, against the revision it read.
create or replace function continuity_handoff_accept(p_owner uuid, p_connection uuid, p_handoff uuid, p_expected_revision integer,
                                                     p_sources_confirmed boolean, p_next_step text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; h work_handoff%rowtype; w work_item%rowtype; c work_claim%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select * into h from work_handoff where id = p_handoff and owner_id = p_owner for update;
  if not found or h.to_connection <> p_connection then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if h.status = 'accepted' then return jsonb_build_object('handoff_id', h.id, 'status', 'accepted', 'replay', true); end if;
  if h.status <> 'offered' then return jsonb_build_object('error', 'VERSION_CONFLICT', 'status', h.status); end if;
  if h.accept_by < now() then return jsonb_build_object('error', 'OFFER_EXPIRED'); end if;
  if not coalesce(p_sources_confirmed, false) or nullif(trim(coalesce(p_next_step, '')), '') is null then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  select * into w from work_item where id = h.work_item_id for update;
  if p_expected_revision is distinct from w.revision then return jsonb_build_object('error', 'VERSION_CONFLICT', 'revision', w.revision); end if;
  perform set_config('jarvis.continuity_actor', a->>'display_name', true);
  update work_handoff set status = 'accepted', sources_confirmed = true, receiver_next_step = p_next_step, settled_at = now() where id = h.id;
  update work_item set owner_connection_id = p_connection, next_owner = a->>'display_name'
   where id = w.id returning * into w;
  insert into work_claim (work_item_id, owner_id) values (w.id, p_owner) on conflict (work_item_id) do nothing;
  update work_claim set holder = p_connection, lease_version = lease_version + 1, expires_at = now() + interval '10 minutes', claimed_at = now()
   where work_item_id = w.id returning * into c;
  perform jarvis_coord_event(p_owner, w.id, 'handoff', h.id, w.title || ': accepted by ' || (a->>'display_name'), a->>'display_name');
  return jsonb_build_object('handoff_id', h.id, 'status', 'accepted', 'work_id', w.id, 'revision', w.revision, 'lease_version', c.lease_version,
                            'expires_at', c.expires_at);
end;
$$;

create or replace function continuity_handoff_decline(p_owner uuid, p_connection uuid, p_handoff uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; h work_handoff%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into h from work_handoff where id = p_handoff and owner_id = p_owner for update;
  if not found or h.to_connection <> p_connection then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if h.status <> 'offered' then return jsonb_build_object('error', 'VERSION_CONFLICT', 'status', h.status); end if;
  update work_handoff set status = 'declined', decline_reason = p_reason, settled_at = now() where id = h.id;
  perform jarvis_coord_event(p_owner, h.work_item_id, 'handoff', h.id, 'Declined by ' || (a->>'display_name') || ': ' || p_reason, a->>'display_name');
  return jsonb_build_object('handoff_id', h.id, 'status', 'declined', 'owner', h.from_display);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Questions.
-- ---------------------------------------------------------------------------

-- The answer: recorded once, wakes every blocked item that waits on it. The same answer again is a replay.
create or replace function jarvis_question_settle(p_q uuid, p_owner uuid, p_key text, p_words text, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare q work_question%rowtype; woke uuid[] := '{}'; w uuid;
begin
  select * into q from work_question where id = p_q and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if q.status in ('answered', 'applied') then
    if q.answer_key = p_key then return jsonb_build_object('question_id', q.id, 'status', q.status, 'answer_key', q.answer_key, 'replay', true); end if;
    return jsonb_build_object('error', 'VERSION_CONFLICT', 'answer_key', q.answer_key);
  end if;
  if q.status = 'withdrawn' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not exists (select 1 from jsonb_array_elements(q.alternatives) x where x->>'key' = p_key) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  perform set_config('jarvis.continuity_actor', p_by, true);
  update work_question set status = 'answered', answer_key = p_key, answer_words = nullif(trim(coalesce(p_words, '')), ''),
         answered_by = p_by, answered_at = now(), seen_at = coalesce(seen_at, now()), delivered_at = coalesce(delivered_at, now())
   where id = q.id;
  perform jarvis_coord_event(p_owner, q.work_item_id, 'answer', q.id,
    'Answered: ' || coalesce((select x->>'label' from jsonb_array_elements(q.alternatives) x where x->>'key' = p_key), p_key), p_by);
  -- Wake what was waiting on it: the item it was asked from and every blocked item, if waiting. A permission is checked again
  -- by whoever picks it up; the wake changes status only.
  for w in select distinct x from unnest(q.blocked_work || q.work_item_id) x where x is not null loop
    update work_item set status = 'ready', waiting_on = null
     where id = w and owner_id = p_owner and status = 'waiting'
       and not exists (select 1 from work_question o where o.owner_id = p_owner and o.id <> q.id and o.status in ('queued', 'delivered', 'seen')
                        and (o.work_item_id = w or w = any(o.blocked_work)));
    if found then woke := woke || w; end if;
  end loop;
  return jsonb_build_object('question_id', q.id, 'status', 'answered', 'answer_key', p_key, 'woke', to_jsonb(woke));
end;
$$;

-- ask(question, blocked_work): an equal open question is the same question, and the new blocked work is attached to it.
create or replace function continuity_ask(p_owner uuid, p_connection uuid, p_ask jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; q jsonb := coalesce(p_ask, '{}'::jsonb); k text; existing work_question%rowtype; qid uuid; blocked uuid[]; work uuid;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  begin
    work := (q->>'work_item_id')::uuid;
    blocked := coalesce(array(select (jsonb_array_elements_text(q->'blocked_work'))::uuid), '{}');
  exception when invalid_text_representation then return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  if work is not null and not exists (select 1 from work_item where id = work and owner_id = p_owner) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if exists (select 1 from unnest(blocked) b where not exists (select 1 from work_item where id = b and owner_id = p_owner)) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  if coalesce(q->>'question', '') = '' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  k := jarvis_question_key(work, q->>'question');
  perform set_config('jarvis.continuity_actor', a->>'display_name', true);
  select * into existing from work_question where owner_id = p_owner and dedupe_key = k and status in ('queued', 'delivered', 'seen') for update;
  if found then
    update work_question set blocked_work = (select array(select distinct x from unnest(blocked_work || blocked) x)) where id = existing.id;
    return jsonb_build_object('question_id', existing.id, 'status', existing.status, 'existing', true, 'decision_maker', existing.decision_maker);
  end if;
  begin
    insert into work_question (owner_id, work_item_id, asked_by_connection, asked_by, decision_maker, question, dedupe_key, alternatives,
                               recommendation, delay_cost, deadline, fallback, blocked_work)
    values (p_owner, work, p_connection, a->>'display_name', lower(coalesce(q->>'decision_maker', 'dave')), q->>'question', k, q->'alternatives',
            q->>'recommendation', q->>'delay_cost', (q->>'deadline')::timestamptz, q->>'fallback', blocked)
    returning id into qid;
  exception when check_violation or not_null_violation or invalid_datetime_format or datetime_field_overflow then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end;
  -- Every alternative has a key and a label, and the keys differ.
  if exists (select 1 from jsonb_array_elements(q->'alternatives') x where coalesce(x->>'key', '') = '' or coalesce(x->>'label', '') = '')
     or (select count(distinct x->>'key') from jsonb_array_elements(q->'alternatives') x) <> jsonb_array_length(q->'alternatives') then
    delete from work_question where id = qid;
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  -- The item it is asked from now waits on the actual question.
  if work is not null then
    update work_item set status = 'waiting', waiting_on = q->>'question', next_owner = lower(coalesce(q->>'decision_maker', 'dave'))
     where id = work and status not in ('done', 'cancelled');
  end if;
  perform jarvis_coord_event(p_owner, work, 'question', qid, 'Asked ' || lower(coalesce(q->>'decision_maker', 'dave')) || ': ' || (q->>'question'), a->>'display_name');
  return jsonb_build_object('question_id', qid, 'status', 'queued', 'existing', false);
end;
$$;

-- An agent that is the named decision maker answers through the gateway.
create or replace function continuity_answer(p_owner uuid, p_connection uuid, p_question uuid, p_key text, p_words text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; dm text;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  select decision_maker into dm from work_question where id = p_question and owner_id = p_owner;
  if dm is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if lower(dm) <> lower(a->>'display_name') then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  return jarvis_question_settle(p_question, p_owner, p_key, p_words, a->>'display_name');
end;
$$;

-- The asker says the answer is applied (Astra: queued, delivered, seen, answered, applied are different states).
create or replace function continuity_question_applied(p_owner uuid, p_connection uuid, p_question uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; qid uuid;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  update work_question set status = 'applied', applied_at = now()
   where id = p_question and owner_id = p_owner and asked_by_connection = p_connection and status = 'answered'
  returning id into qid;
  if qid is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('question_id', qid, 'status', 'applied');
end;
$$;

-- The person opened the question: the evidence that it was seen.
create or replace function question_seen(p_question uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); qid uuid;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  update work_question set status = 'seen', seen_at = now(), delivered_at = coalesce(delivered_at, now())
   where id = p_question and owner_id = me and lower(decision_maker) = 'dave' and status in ('queued', 'delivered')
  returning id into qid;
  return jsonb_build_object('question_id', p_question, 'marked', qid is not null);
end;
$$;

create or replace function question_answer(p_question uuid, p_key text, p_words text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); dm text;
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  select decision_maker into dm from work_question where id = p_question and owner_id = me;
  if dm is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if lower(dm) <> 'dave' then return jsonb_build_object('error', 'SCOPE_DENIED'); end if;
  return jarvis_question_settle(p_question, me, p_key, p_words, 'Dave');
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Grants.
-- ---------------------------------------------------------------------------

revoke all on function jarvis_coord_event(uuid, uuid, text, uuid, text, text) from public, anon, authenticated;
revoke all on function jarvis_question_key(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_question_json(work_question) from public, anon, authenticated;
revoke all on function jarvis_handoff_json(work_handoff) from public, anon, authenticated;
revoke all on function jarvis_claim_json(uuid) from public, anon, authenticated;
revoke all on function jarvis_question_settle(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function continuity_inbox(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function continuity_claim(uuid, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function continuity_release(uuid, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function continuity_handoff_offer(uuid, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function continuity_handoff_accept(uuid, uuid, uuid, integer, boolean, text) from public, anon, authenticated;
revoke all on function continuity_handoff_decline(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function continuity_ask(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function continuity_answer(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function continuity_question_applied(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function continuity_inbox(uuid, uuid, bigint) to service_role;
grant execute on function continuity_resume(uuid, uuid, uuid, bigint) to service_role;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
grant execute on function continuity_claim(uuid, uuid, uuid, integer) to service_role;
grant execute on function continuity_release(uuid, uuid, uuid, integer) to service_role;
grant execute on function continuity_handoff_offer(uuid, uuid, uuid, uuid, jsonb) to service_role;
grant execute on function continuity_handoff_accept(uuid, uuid, uuid, integer, boolean, text) to service_role;
grant execute on function continuity_handoff_decline(uuid, uuid, uuid, text) to service_role;
grant execute on function continuity_ask(uuid, uuid, jsonb) to service_role;
grant execute on function continuity_answer(uuid, uuid, uuid, text, text) to service_role;
grant execute on function continuity_question_applied(uuid, uuid, uuid) to service_role;
revoke all on function continuity_overview() from public, anon;
revoke all on function question_seen(uuid) from public, anon, service_role;
revoke all on function question_answer(uuid, text, text) from public, anon, service_role;
grant execute on function continuity_overview() to authenticated;
grant execute on function question_seen(uuid) to authenticated;
grant execute on function question_answer(uuid, text, text) to authenticated;
