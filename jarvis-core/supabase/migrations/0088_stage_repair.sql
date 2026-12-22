-- 0088: the stage tracking the live database has is not the one this repo wrote (0077). This puts 0077's back, whole.
--
-- Found by tests/live_compare.sql, run live on 21 December 2026. The live version tracks setup, data, code, integrate, run and verify, and its
-- functions take other arguments. The app and the gateway call 0077's (software: approved to verified; schedule: proposed to read back),
-- so every stage call has been failing live, and "nobody verifies their own work" has not been enforced there. Everything else the
-- comparison listed as different is comments or line breaks, apart from five live-only columns on email_account, which this does not touch.
--
-- What it does, in one transaction: removes the drifted functions, sets the drifted table aside (kept as work_stage_before_0088 if it holds
-- any row, dropped only if it is empty), and creates 0077's table and functions exactly as 0077 wrote them. 0086 (done needs proof) stays on
-- top. On a database that already has 0077 it changes nothing. If what it finds is neither, it stops and changes nothing.
--
-- Rollback: rollback/0088_stage_repair_down.sql. Proof: tests/stagerepair.sh, against the live definitions themselves.

begin;

do $$
declare ix record;
begin
  if to_regprocedure('public.jarvis_checkpoint_0085(uuid,uuid,uuid,integer,jsonb)') is null then
    raise exception '0088 stopped, nothing changed. 0086 is not here yet.';
  end if;
  if to_regprocedure('public.jarvis_checkpoint_0075(uuid,uuid,uuid,integer,jsonb)') is null then
    if to_regprocedure('public.jarvis_checkpoint_0076(uuid,uuid,uuid,integer,jsonb)') is null then
      raise exception '0088 stopped, nothing changed. The checkpoint under the stages is not here by either name.';
    end if;
    alter function jarvis_checkpoint_0076(uuid, uuid, uuid, integer, jsonb) rename to jarvis_checkpoint_0075;
  end if;
  drop function if exists continuity_stage(uuid, uuid, uuid, text, text, text, text, text);
  drop function if exists jarvis_stage_write(uuid, uuid, text, text, text, text, text, text, text);
  drop function if exists jarvis_stage_latest(uuid, uuid, text);
  drop function if exists jarvis_stages_json(uuid, uuid, text);
  drop function if exists jarvis_track_json(uuid, uuid, text, text);
  drop function if exists stage_record(uuid, text, text, text, text);
  drop function if exists jarvis_stage_order(text);
  if to_regclass('public.work_stage') is not null
     and not exists (select 1 from pg_attribute where attrelid = 'public.work_stage'::regclass and attname = 'track' and not attisdropped) then
    if not exists (select 1 from pg_attribute where attrelid = 'public.work_stage'::regclass and attname = 'verdict_at' and not attisdropped) then
      raise exception '0088 stopped, nothing changed. work_stage is a shape nobody has described.';
    end if;
    if not exists (select 1 from work_stage) then
      drop table work_stage;
    else
      if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'work_stage') then
        alter publication supabase_realtime drop table work_stage;
      end if;
      for ix in select indexrelid::regclass::text n from pg_index where indrelid = 'public.work_stage'::regclass loop
        execute format('alter index %s rename to %I', ix.n, left(ix.n, 50) || '_b0088');
      end loop;
      drop trigger if exists work_stage_progress on work_stage;
      alter table work_stage rename to work_stage_before_0088;
      alter table work_stage_before_0088 enable row level security;
      revoke all on table work_stage_before_0088 from public, anon, authenticated;
    end if;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.work_event'::regclass and conname = 'work_event_kind_check'
                  and pg_get_constraintdef(oid) like '%''stage''%') then
    raise exception '0088 stopped, nothing changed. The work log does not take a stage.';
  end if;
end $$;

-- 0077, as it wrote them.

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


-- A stage is progress (0084), and the open Room hears one land (0081).
drop trigger if exists work_stage_progress on work_stage;
create trigger work_stage_progress after insert on work_stage for each row execute function jarvis_claim_progress();
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'work_stage') then
    alter publication supabase_realtime add table work_stage;
  end if;
end $$;

create or replace function jarvis_stage_order(p_track text)
returns text[]
language sql
immutable
as $$
  select case p_track
    when 'software' then array['approved', 'implemented', 'tested', 'merged', 'deployed', 'verified']
    when 'schedule' then array['proposed', 'approved', 'written', 'read_back'] end;
$$;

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

-- The track must be finished before done (0077), under 0086's name for it.
create or replace function jarvis_checkpoint_0085(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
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

revoke all on function jarvis_stage_order(text) from public, anon, authenticated;
revoke all on function jarvis_stage_latest(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_track_json(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_stages_json(uuid) from public, anon, authenticated;
revoke all on function jarvis_stage_write(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function continuity_stage(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function continuity_stage(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function continuity_resume(uuid, uuid, uuid, bigint) to service_role;
revoke all on function continuity_overview() from public, anon;
grant execute on function continuity_overview() to authenticated;
revoke all on function stage_record(uuid, text, text, text, text) from public, anon, service_role;
grant execute on function stage_record(uuid, text, text, text, text) to authenticated;
revoke all on function jarvis_checkpoint_0085(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function jarvis_checkpoint_0075(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;

do $$ begin
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in
        ('jarvis_stage_order', 'jarvis_stage_latest', 'jarvis_track_json', 'jarvis_stages_json', 'jarvis_stage_write', 'continuity_stage', 'stage_record')) <> 7 then
    raise exception '0088 stopped, nothing changed. A second version of a stage function is here.';
  end if;
end $$;

commit;
