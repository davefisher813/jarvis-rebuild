-- 0077: THE AGENT LAYER, PHASE 4: VERIFICATION (Alfred's order, 2026-12-19, Astra's build order step 4). PREPARED. NOT APPLIED.
-- Needs 0074, 0075 and 0076.
--
-- Astra's step 4: "approved, implemented, tested, merged, deployed, verified tracked separately; scheduling proposed, approved,
-- written, read back." A piece of work is not done because an agent says so. Each stage is its own record, with its evidence, by
-- whoever reached it, in order:
--
--   software    approved, implemented, tested, merged, deployed, verified
--   schedule    proposed, approved, written, read_back
--
--   order       a stage needs the one before it reached (STAGE_SKIPPED). A later stage can still fail after an earlier one passed;
--               the newest record of a stage is the one that counts.
--   approved    is Dave's. An agent records it only by citing one of his own rulings in force (source direct, active); otherwise
--               APPROVAL_REQUIRED, and he records it himself on the Hub.
--   verified    and read_back are never the word of whoever made the change: an agent that recorded implemented or deployed (or
--               written) cannot verify (or read back) the same work (SELF_VERIFY). Dave can.
--   failed      a stage can be recorded as failed, with what failed. It rides on the work and on the Hub until the stage is reached
--               (Astra's addition: a consequential failure is never buried).
--   done        an item with a track begun cannot be marked done until that track's last stage is reached (NOT_VERIFIED).
--   held        a held item takes no stage; a live lease held by another agent refuses it (CLAIMED).
--
-- Rollback: supabase/rollback/0077_agent_verification_down.sql. Proof: supabase/tests/verification.sh.

create table if not exists work_stage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_item_id uuid not null,
  track text not null check (track in ('software', 'schedule')),
  stage text not null,
  outcome text not null check (outcome in ('reached', 'failed')),
  evidence text not null check (length(evidence) between 1 and 1000),
  evidence_ref text check (evidence_ref is null or length(evidence_ref) between 1 and 500),
  recorded_by_kind text not null check (recorded_by_kind in ('user', 'agent')),
  recorded_by_connection uuid,
  actor_display text not null check (length(actor_display) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete cascade,
  foreign key (recorded_by_connection, owner_id) references agent_connection (id, owner_id) on delete set null (recorded_by_connection),
  check ((track = 'software' and stage in ('approved', 'implemented', 'tested', 'merged', 'deployed', 'verified'))
      or (track = 'schedule' and stage in ('proposed', 'approved', 'written', 'read_back')))
);
create index if not exists work_stage_item_idx on work_stage (work_item_id, track, created_at);

drop trigger if exists work_stage_append_only on work_stage;
create trigger work_stage_append_only before update on work_stage
  for each row execute function jarvis_continuity_append_only();

alter table work_stage enable row level security;
revoke all on table work_stage from public;
revoke all on table work_stage from anon, authenticated;
grant select on table work_stage to authenticated;
grant all on table work_stage to service_role;
drop policy if exists work_stage_select on work_stage;
create policy work_stage_select on work_stage for select using (owner_id = auth.uid());

alter table work_event drop constraint if exists work_event_kind_check;
alter table work_event add constraint work_event_kind_check
  check (kind in ('work', 'status', 'ruling', 'hold', 'lift', 'checkpoint', 'artifact', 'claim', 'handoff', 'question', 'answer',
                  'request', 'result', 'stage'));

-- ---------------------------------------------------------------------------
-- Helpers (internal).
-- ---------------------------------------------------------------------------

create or replace function jarvis_stage_order(p_track text)
returns text[]
language sql
immutable
as $$
  select case p_track
    when 'software' then array['approved', 'implemented', 'tested', 'merged', 'deployed', 'verified']
    when 'schedule' then array['proposed', 'approved', 'written', 'read_back'] end;
$$;

-- The newest record of each stage on one track, in order.
create or replace function jarvis_stage_latest(p_work uuid, p_track text)
returns table (stage text, outcome text, evidence text, evidence_ref text, actor_display text, recorded_by_connection uuid, created_at timestamptz)
language sql
stable
set search_path = public
as $$
  select distinct on (s.stage) s.stage, s.outcome, s.evidence, s.evidence_ref, s.actor_display, s.recorded_by_connection, s.created_at
    from work_stage s where s.work_item_id = p_work and s.track = p_track
   order by s.stage, s.created_at desc, s.id desc;
$$;

-- Where a track stands: the last stage reached in an unbroken run from the first, and the first failure in force, if any.
create or replace function jarvis_track_json(p_work uuid, p_track text)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare ord text[] := jarvis_stage_order(p_track); st text; l record; reached text; at timestamptz; failed jsonb; stages jsonb := '[]'::jsonb;
begin
  if not exists (select 1 from work_stage where work_item_id = p_work and track = p_track) then return null; end if;
  foreach st in array ord loop
    select * into l from jarvis_stage_latest(p_work, p_track) x where x.stage = st;
    if not found then exit; end if;
    stages := stages || jsonb_build_object('stage', st, 'outcome', l.outcome, 'evidence', l.evidence, 'evidence_ref', l.evidence_ref,
                                           'by', l.actor_display, 'at', l.created_at);
    if l.outcome = 'failed' then
      failed := jsonb_build_object('stage', st, 'evidence', l.evidence, 'by', l.actor_display, 'at', l.created_at);
      exit;
    end if;
    reached := st; at := l.created_at;
  end loop;
  return jsonb_build_object('track', p_track, 'reached', reached, 'reached_at', at, 'last', ord[array_length(ord, 1)],
    'complete', reached = ord[array_length(ord, 1)], 'failed', failed, 'stages', stages);
end;
$$;

create or replace function jarvis_stages_json(p_work uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(t) filter (where t is not null), '[]'::jsonb)
    from (select jarvis_track_json(p_work, 'software') t union all select jarvis_track_json(p_work, 'schedule')) x;
$$;

-- The one writer, for an agent and for Dave. p_conn null means Dave (the person functions below pass it).
create or replace function jarvis_stage_write(p_owner uuid, p_conn uuid, p_actor text, p_work uuid, p_stage jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tr text := p_stage->>'track'; st text := p_stage->>'stage'; oc text := coalesce(p_stage->>'outcome', 'reached');
  ev text := p_stage->>'evidence'; ref text := p_stage->>'evidence_ref';
  ord text[]; pos int; prev text; l record; c work_claim%rowtype; new_id uuid; maker uuid;
begin
  if jsonb_typeof(p_stage) is distinct from 'object' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if (select bool_or(k not in ('track', 'stage', 'outcome', 'evidence', 'evidence_ref')) from jsonb_object_keys(p_stage) k) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  ord := jarvis_stage_order(tr);
  pos := array_position(ord, st);
  if ord is null or pos is null or oc not in ('reached', 'failed') or coalesce(length(ev), 0) not between 1 and 1000
     or (ref is not null and length(ref) not between 1 and 500) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  perform 1 from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if exists (select 1 from work_hold h where h.owner_id = p_owner and h.work_item_id = p_work and h.lifted_at is null) then
    return jsonb_build_object('error', 'HELD');
  end if;
  if p_conn is not null then
    select * into c from work_claim where work_item_id = p_work and owner_id = p_owner;
    if found and c.holder is not null and c.holder <> p_conn and c.expires_at > now() then
      return jsonb_build_object('error', 'CLAIMED');
    end if;
  end if;
  -- In order: the stage before it is reached (its newest record).
  if pos > 1 then
    prev := ord[pos - 1];
    select * into l from jarvis_stage_latest(p_work, tr) x where x.stage = prev;
    if not found or l.outcome <> 'reached' then
      return jsonb_build_object('error', 'STAGE_SKIPPED', 'needs', prev);
    end if;
  end if;
  -- Approval is Dave's: an agent cites one of his own rulings in force, by id, or it does not record it.
  if st = 'approved' and p_conn is not null then
    if oc = 'failed' then return jsonb_build_object('error', 'APPROVAL_REQUIRED'); end if;
    if ref is null or ref !~ '^[0-9a-f-]{36}$' or not exists (
      select 1 from ruling r where r.id = ref::uuid and r.owner_id = p_owner and r.status = 'active' and r.source_kind = 'direct') then
      return jsonb_build_object('error', 'APPROVAL_REQUIRED');
    end if;
  end if;
  -- Verification is never the maker's own word.
  if st in ('verified', 'read_back') and p_conn is not null and oc = 'reached' then
    for maker in select distinct s.recorded_by_connection from work_stage s
                  where s.work_item_id = p_work and s.track = tr and s.outcome = 'reached'
                    and s.stage in ('implemented', 'deployed', 'written') and s.recorded_by_connection is not null loop
      if maker = p_conn then return jsonb_build_object('error', 'SELF_VERIFY'); end if;
    end loop;
  end if;
  insert into work_stage (owner_id, work_item_id, track, stage, outcome, evidence, evidence_ref, recorded_by_kind, recorded_by_connection, actor_display)
  values (p_owner, p_work, tr, st, oc, ev, ref, case when p_conn is null then 'user' else 'agent' end, p_conn, p_actor)
  returning work_stage.id into new_id;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (p_owner, p_work, 'stage', new_id,
          left(initcap(replace(st, '_', ' ')) || case when oc = 'failed' then ' failed: ' else ': ' end || ev, 300), p_actor);
  return jsonb_build_object('id', new_id, 'work_item_id', p_work, 'stages', jarvis_stages_json(p_work));
end;
$$;

-- ---------------------------------------------------------------------------
-- The agent's side (service role).
-- ---------------------------------------------------------------------------

create or replace function continuity_stage(p_owner uuid, p_connection uuid, p_work uuid, p_stage jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  return jarvis_stage_write(p_owner, p_connection, a->>'display_name', p_work, p_stage);
end;
$$;

-- ---------------------------------------------------------------------------
-- The person's side (the Hub): he approves, or verifies, himself.
-- ---------------------------------------------------------------------------

create or replace function stage_record(p_work uuid, p_track text, p_stage text, p_outcome text, p_evidence text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); sw text;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  sw := jarvis_ai_switch(me);
  if sw <> 'ok' then return jsonb_build_object('error', sw); end if;
  -- His hand is for the two stages that are his to give: approval, and his own check that it works.
  if p_stage not in ('approved', 'verified', 'read_back') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  return jarvis_stage_write(me, null, 'Dave', p_work,
    jsonb_build_object('track', p_track, 'stage', p_stage, 'outcome', coalesce(p_outcome, 'reached'), 'evidence', p_evidence));
end;
$$;

-- ---------------------------------------------------------------------------
-- Done means verified: the checkpoint refuses done while a track begun is unfinished.
-- ---------------------------------------------------------------------------

do $$ begin
  if to_regprocedure('jarvis_checkpoint_0075(uuid,uuid,uuid,integer,jsonb)') is null then
    alter function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) rename to jarvis_checkpoint_0075;
    alter function continuity_resume(uuid, uuid, uuid, bigint) rename to jarvis_resume_0076;
    alter function continuity_overview() rename to jarvis_overview_0076;
  end if;
end $$;
revoke all on function jarvis_checkpoint_0075(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function jarvis_resume_0076(uuid, uuid, uuid, bigint) from public, anon, authenticated, service_role;
revoke all on function jarvis_overview_0076() from public, anon, authenticated, service_role;

create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare t jsonb;
begin
  if p_work is not null and p_update->>'status' = 'done' then
    for t in select x from jsonb_array_elements(jarvis_stages_json(p_work)) x loop
      if not (t->>'complete')::boolean then
        return jsonb_build_object('error', 'NOT_VERIFIED', 'track', t->>'track', 'needs', t->>'last', 'reached', t->'reached');
      end if;
    end loop;
  end if;
  return jarvis_checkpoint_0075(p_owner, p_connection, p_work, p_expected_revision, p_update);
end;
$$;

create or replace function continuity_resume(p_owner uuid, p_connection uuid, p_work uuid, p_since bigint default 0)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare base jsonb;
begin
  base := jarvis_resume_0076(p_owner, p_connection, p_work, p_since);
  if base ? 'error' then return base; end if;
  return base || jsonb_build_object('stages', jarvis_stages_json(p_work));
end;
$$;

-- The Hub: every item's tracks, and the proof of what was verified in the last seven days (While You Were Away, the earned line).
create or replace function continuity_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); base jsonb;
begin
  base := jarvis_overview_0076();
  return base || jsonb_build_object(
    'stages', coalesce((select jsonb_object_agg(w.id, jarvis_stages_json(w.id)) from work_item w
                  where w.owner_id = me and exists (select 1 from work_stage s where s.work_item_id = w.id)), '{}'::jsonb),
    'verified', coalesce((select jsonb_agg(v order by v->>'at' desc) from (
                  select jsonb_build_object('work_item_id', w.id, 'title', w.title, 'track', s.track, 'stage', s.stage,
                           'evidence', s.evidence, 'evidence_ref', s.evidence_ref, 'by', s.actor_display, 'at', s.created_at) v
                    from work_stage s join work_item w on w.id = s.work_item_id
                   where s.owner_id = me and s.outcome = 'reached' and s.stage in ('verified', 'read_back')
                     and s.created_at > now() - interval '7 days'
                     and (jarvis_track_json(w.id, s.track)->>'complete')::boolean
                     and s.id = (select s2.id from work_stage s2 where s2.work_item_id = s.work_item_id and s2.track = s.track
                                  and s2.stage = s.stage order by s2.created_at desc, s2.id desc limit 1)) z), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants.
-- ---------------------------------------------------------------------------

revoke all on function jarvis_stage_order(text) from public, anon, authenticated;
revoke all on function jarvis_stage_latest(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_track_json(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_stages_json(uuid) from public, anon, authenticated;
revoke all on function jarvis_stage_write(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function continuity_stage(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function continuity_stage(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
grant execute on function continuity_resume(uuid, uuid, uuid, bigint) to service_role;
revoke all on function continuity_overview() from public, anon;
grant execute on function continuity_overview() to authenticated;
revoke all on function stage_record(uuid, text, text, text, text) from public, anon, service_role;
grant execute on function stage_record(uuid, text, text, text, text) to authenticated;
