-- 0102: a build says it is a build, so its tracker starts the moment it opens (27 December 2026). NOT APPLIED by the session that wrote it.
--
-- Dave, in the Room, 26 December 2026: "We should make it so users automatically get progress trackers for builds". And 24 December:
-- "how much power the app and the agents have is the USER'S setting", "I don't want to fucking decide that for people."
--
-- What was wrong, found on the live door on 27 December and in Dot's review of the first fix the same night:
--   1. A job carried no word that it was a build. A tracker could only draw after a first stage, and the first stage of a build is his
--      approval, which an assistant may record only by citing one of his direct rulings. So most builds never showed a tracker at all.
--   2. An assistant could cite ANY of his direct rulings, whatever it was about. The rule was written down and held by nobody.
--   3. A job whose first stage FAILED read as neither complete nor incomplete (NULL), and the done gate let it through.
--   4. A build that never recorded a stage could be marked done with a link as its proof.
-- And in Dot's review of this file's first form, each reproduced on a real database before it was closed (tests/buildtrack.sh):
--   5. A job could say it is a build and be done in the same call, new or old, and a job already done could be called a build after.
--      The done gate reads the job's row, and the word was not on the row yet.
--   6. An assistant could approve a calendar job, and any build, by opening the job under a ruling's scope and citing that ruling. The
--      scope a job is opened under is the assistant's own word, so that was the assistant approving itself.
--   7. An assistant set free could start a job another assistant has, or one it had itself put to him.
--
-- What this adds:
--   work_item.track   what the job is: 'software' (a build) or 'schedule'. Said once, by the assistant that opens it (checkpoint takes
--                     "track"), and it cannot change after. A job that says nothing is as it always was.
--   work_item.scope   the ruling the job says it is done under, by scope ('design.d3'), also said once. It is a label for his record and
--                     it approves NOTHING: no assistant approves by citing a ruling any more, on a build or on the calendar.
--   build_grant       his switch, per assistant, for starting a build: 'ask' (the default for everyone: the job waits on his Approve),
--                     'free' (the first step of a build that assistant has, and has not put to him, is taken as approved, and the record
--                     says 'standing'), 'never' (it records no build step at all). It is the ONLY way an assistant's Approved is taken.
--                     This file gives 'free' to nobody. His own are turned on by his order with ops/build_free_on.sql.
--   The done gate     a declared job is not done until its track is finished, stage or no stage; a failed first stage is not finished;
--                     and a job is never named and done in one call, nor named after it is done without being opened again.
--   The Hub's read    continuity_overview carries each open declared job's track, so the tracker can draw at nothing of six.
--
-- What does not move: the order of the stages, his own hand (stage_record), nobody verifying their own work, 0086's proof rule, and every
-- job with no declared track. The calendar track's approval is his hand alone: the switch is for builds only.
-- What does move, said plainly: under 0088 an assistant could record Approved by citing any direct ruling of his. After this it cannot.
--
-- Needs 0086 and 0088. Safe to run twice. If 0088 is ever run again, run this again after it: 0088 writes its own stage functions back.
-- Rollback: rollback/0102_build_track_down.sql. Proof: tests/buildtrack.sh.

begin;

do $$
begin
  if to_regclass('public.work_stage') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'work_stage' and column_name = 'track')
     or to_regprocedure('public.jarvis_stage_write(uuid,uuid,text,uuid,jsonb)') is null
     or to_regprocedure('public.stage_record(uuid,text,text,text,text)') is null
     or to_regprocedure('public.jarvis_checkpoint_0085(uuid,uuid,uuid,integer,jsonb)') is null
     or to_regprocedure('public.jarvis_checkpoint_0075(uuid,uuid,uuid,integer,jsonb)') is null
     or to_regprocedure('public.jarvis_proof_missing(uuid,uuid,jsonb)') is null then
    raise exception '0102 stopped, nothing changed. It needs 0086 and 0088.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- What a job is, said once.
-- ---------------------------------------------------------------------------

alter table work_item add column if not exists track text;
alter table work_item add column if not exists scope text;
alter table work_item drop constraint if exists work_item_track_check;
alter table work_item add constraint work_item_track_check check (track is null or track in ('software', 'schedule'));
alter table work_item drop constraint if exists work_item_scope_check;
alter table work_item add constraint work_item_scope_check check (scope is null or scope ~ '^[a-z0-9][a-z0-9_.-]{0,63}$');

-- The checkpoint under this one writes the job's row and knows nothing of these two columns. What the caller declared rides to that one
-- write in settings that last for the transaction, so the job's revision moves once and the row is never written a second time. The
-- word is for ONE row: the job being opened ('new', on its insert) or the job named by id. No other row written in the same call takes it.
create or replace function jarvis_work_declare()
returns trigger
language plpgsql
set search_path = public
as $$
declare f text := nullif(current_setting('jarvis.work_for', true), '');
        t text := nullif(current_setting('jarvis.work_track', true), ''); s text := nullif(current_setting('jarvis.work_scope', true), '');
begin
  if f is null or not ((f = 'new' and tg_op = 'INSERT') or f = new.id::text) then return new; end if;
  if t is not null and new.track is null then new.track := t; end if;
  if s is not null and new.scope is null then new.scope := s; end if;
  return new;
end;
$$;
drop trigger if exists work_item_declare on work_item;
create trigger work_item_declare before insert or update on work_item
  for each row execute function jarvis_work_declare();

-- ---------------------------------------------------------------------------
-- His switch for starting a build, per assistant. Nobody is given 'free' here.
-- ---------------------------------------------------------------------------

create table if not exists build_grant (
  connection_id uuid primary key,
  owner_id uuid not null,
  build text not null check (build in ('ask', 'free', 'never')),
  set_at timestamptz not null default now(),
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);
alter table build_grant enable row level security;
revoke all on table build_grant from public, anon, authenticated;
grant all on table build_grant to service_role;

-- With no row an assistant asks.
create or replace function build_tier_of(p_owner uuid, p_connection uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select g.build from build_grant g where g.connection_id = p_connection and g.owner_id = p_owner), 'ask');
$$;

create or replace function build_grant_set(p_connection uuid, p_build text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED'); end if;
  if p_connection is null or p_build is null or p_build not in ('ask', 'free', 'never') then return jsonb_build_object('ok', false, 'error', 'INVALID_PAYLOAD'); end if;
  if not exists (select 1 from agent_connection c where c.id = p_connection and c.owner_id = me and c.status <> 'revoked') then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  insert into build_grant (connection_id, owner_id, build, set_at) values (p_connection, me, p_build, now())
  on conflict (connection_id) do update set build = excluded.build, set_at = excluded.set_at;
  return jsonb_build_object('ok', true, 'build', p_build);
end;
$$;

-- Each of his assistants and what it may do about a build, for its own page.
create or replace function build_grants()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object('grants', coalesce((select jsonb_agg(jsonb_build_object('connection', c.id, 'name', c.display_name, 'build', coalesce(g.build, 'ask'))
                                                         order by c.display_name, c.id)
                                                  from agent_connection c left join build_grant g on g.connection_id = c.id and g.owner_id = c.owner_id
                                                 where c.owner_id = me and c.status <> 'revoked'), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- The stage functions of 0088, with the four holes closed. Everything not named in the header is 0088's, line for line.
-- ---------------------------------------------------------------------------

-- A track with nothing reached is not complete. It answered NULL, and "not NULL" is not true, so every gate that asked let it by.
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
    'complete', coalesce(reached = ord[array_length(ord, 1)], false), 'failed', failed, 'stages', stages);
end;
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
  ord text[]; pos int; prev text; l record; c work_claim%rowtype; new_id uuid; maker uuid; w work_item%rowtype; tier text;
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
  select * into w from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  -- A job that said what it is keeps to it: a build takes no calendar stage, and the other way round.
  if w.track is not null and w.track <> tr then return jsonb_build_object('error', 'TRACK_MISMATCH', 'track', w.track); end if;
  if exists (select 1 from work_hold h where h.owner_id = p_owner and h.work_item_id = p_work and h.lifted_at is null) then
    return jsonb_build_object('error', 'HELD');
  end if;
  if p_conn is not null then
    select * into c from work_claim where work_item_id = p_work and owner_id = p_owner;
    if found and c.holder is not null and c.holder <> p_conn and c.expires_at > now() then
      return jsonb_build_object('error', 'CLAIMED');
    end if;
    -- His switch for builds. Never is his word that this assistant records no step of one.
    if tr = 'software' then
      tier := build_tier_of(p_owner, p_conn);
      if tier = 'never' then return jsonb_build_object('error', 'POLICY_NEVER'); end if;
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
  -- Approval is his. An assistant's is taken one way only: on a build, when he set THAT assistant free to start builds, the assistant
  -- has the job (it opened it, or it was handed it), and the job is not put to him. It is written as 'standing', whatever the assistant
  -- sent, so the record never reads as his tap or as a ruling. Citing a ruling approves nothing, and the calendar's approval is his hand.
  if st = 'approved' and p_conn is not null then
    if oc = 'reached' and tr = 'software' and tier = 'free'
       and coalesce(w.owner_connection_id, w.created_by_connection) = p_conn
       and lower(btrim(w.next_owner)) <> 'dave' then
      ref := 'standing';
    else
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

-- Done waits for the track: any track the job has, and the one it declared even when it has no stage yet.
create or replace function jarvis_checkpoint_0085(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare t jsonb; said text; ord text[];
begin
  if p_work is not null and p_update->>'status' = 'done' then
    for t in select x from jsonb_array_elements(jarvis_stages_json(p_work)) x loop
      if (t->>'complete')::boolean is distinct from true then
        return jsonb_build_object('error', 'NOT_VERIFIED', 'track', t->>'track', 'needs', t->>'last', 'reached', t->'reached');
      end if;
    end loop;
    select w.track into said from work_item w where w.id = p_work and w.owner_id = p_owner;
    if said is not null and not exists (select 1 from work_stage s where s.work_item_id = p_work and s.track = said) then
      ord := jarvis_stage_order(said);
      return jsonb_build_object('error', 'NOT_VERIFIED', 'track', said, 'needs', ord[array_length(ord, 1)], 'reached', null);
    end if;
  end if;
  return jarvis_checkpoint_0075(p_owner, p_connection, p_work, p_expected_revision, p_update);
end;
$$;

-- ---------------------------------------------------------------------------
-- The three doors, each wrapped over whatever is live under its name (0075's way), never edited.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('public.jarvis_checkpoint_0101(uuid,uuid,uuid,integer,jsonb)') is null then
    alter function public.continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) rename to jarvis_checkpoint_0101;
  end if;
  if to_regprocedure('public.jarvis_resume_0101(uuid,uuid,uuid,bigint)') is null then
    alter function public.continuity_resume(uuid, uuid, uuid, bigint) rename to jarvis_resume_0101;
  end if;
  if to_regprocedure('public.jarvis_overview_0101()') is null then
    alter function public.continuity_overview() rename to jarvis_overview_0101;
  end if;
end $$;
revoke all on function jarvis_checkpoint_0101(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function jarvis_resume_0101(uuid, uuid, uuid, bigint) from public, anon, authenticated, service_role;
revoke all on function jarvis_overview_0101() from public, anon, authenticated, service_role;

-- checkpoint: "track" and "scope" are taken here and nowhere below. Said once: a second, different word is refused, and so is a first
-- word on a job that already has a stage, and a first word on a job that is done or would be done by the same call.
create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare u jsonb := coalesce(p_update, '{}'::jsonb); v_track text; v_scope text; w work_item%rowtype; res jsonb; tier text; here boolean := false; ord text[];
begin
  if jsonb_typeof(u) is distinct from 'object' or not (u ? 'track' or u ? 'scope') then
    return jarvis_checkpoint_0101(p_owner, p_connection, p_work, p_expected_revision, p_update);
  end if;
  v_track := u->>'track'; v_scope := u->>'scope';
  if (u ? 'track' and (jsonb_typeof(u->'track') is distinct from 'string' or v_track not in ('software', 'schedule')))
     or (u ? 'scope' and (jsonb_typeof(u->'scope') is distinct from 'string' or v_scope !~ '^[a-z0-9][a-z0-9_.-]{0,63}$')) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  if v_track = 'software' and p_connection is not null then
    tier := build_tier_of(p_owner, p_connection);
    if tier = 'never' then return jsonb_build_object('error', 'POLICY_NEVER'); end if;
  end if;
  if p_work is not null then
    select * into w from work_item where id = p_work and owner_id = p_owner for update;
    here := found;
    if here and (
         (v_track is not null and w.track is distinct from v_track
            and (w.track is not null or exists (select 1 from work_stage s where s.work_item_id = w.id)))
      or (v_scope is not null and w.scope is distinct from v_scope
            and (w.scope is not null or exists (select 1 from work_stage s where s.work_item_id = w.id)))) then
      return jsonb_build_object('error', 'TRACK_SET', 'track', w.track, 'scope', w.scope);
    end if;
  end if;
  -- A job is never named and done in one call, and a job already done is not named without being opened again. The done gate under
  -- this reads the job's row, and the word is not on the row until this call has written it: so a job being named here for the first
  -- time is refused if it would end this call done. A named job is done only through its track.
  if v_track is not null and (p_work is null or (here and w.track is null)) and coalesce(u->>'status', w.status, 'in_progress') = 'done' then
    ord := jarvis_stage_order(v_track);
    return jsonb_build_object('error', 'NOT_VERIFIED', 'track', v_track, 'needs', ord[array_length(ord, 1)], 'reached', null);
  end if;
  perform set_config('jarvis.work_for', coalesce(p_work::text, 'new'), true);
  perform set_config('jarvis.work_track', coalesce(v_track, ''), true);
  perform set_config('jarvis.work_scope', coalesce(v_scope, ''), true);
  res := jarvis_checkpoint_0101(p_owner, p_connection, p_work, p_expected_revision, u - 'track' - 'scope');
  perform set_config('jarvis.work_for', '', true);
  perform set_config('jarvis.work_track', '', true);
  perform set_config('jarvis.work_scope', '', true);
  -- What the assistant needs to know next: whether its build starts itself or waits on him.
  if not (res ? 'error') and v_track = 'software' and tier is not null then res := res || jsonb_build_object('build', tier); end if;
  return res;
end;
$$;

-- resume: what the job said it is, and this assistant's own switch for builds.
create or replace function continuity_resume(p_owner uuid, p_connection uuid, p_work uuid, p_since bigint default 0)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare base jsonb; w work_item%rowtype;
begin
  base := jarvis_resume_0101(p_owner, p_connection, p_work, p_since);
  if base ? 'error' then return base; end if;
  select * into w from work_item where id = p_work and owner_id = p_owner;
  return base || jsonb_build_object('track', w.track, 'scope', w.scope, 'build', build_tier_of(p_owner, p_connection));
end;
$$;

-- His Hub: each open job that said what it is, and whether its first step waits on him ('ask') or is the assistant's own ('free').
-- Whose it is goes by the assistant that has the job now (a handoff moves it), and by the one that opened it where nobody has it.
-- A job put to him waits on him whatever that assistant's switch says. It is the same rule the stage function keeps, so the Hub never
-- says a step waits on him that then starts without him, nor the other way round.
create or replace function continuity_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); base jsonb;
begin
  base := jarvis_overview_0101();
  if base is null or base ? 'error' then return base; end if;
  return base || jsonb_build_object(
    'tracks', coalesce((select jsonb_object_agg(w.id, jsonb_build_object('track', w.track, 'scope', w.scope,
                                                  'starts', case when w.track <> 'software' then 'ask'
                                                                 when lower(btrim(w.next_owner)) = 'dave' then
                                                                   case build_tier_of(w.owner_id, coalesce(w.owner_connection_id, w.created_by_connection)) when 'never' then 'never' else 'ask' end
                                                                 else build_tier_of(w.owner_id, coalesce(w.owner_connection_id, w.created_by_connection)) end))
                          from work_item w where w.owner_id = me and w.track is not null and w.status not in ('done', 'cancelled')), '{}'::jsonb));
end;
$$;

revoke all on function jarvis_work_declare() from public, anon, authenticated, service_role;
revoke all on function build_tier_of(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function build_grant_set(uuid, text) from public, anon, service_role;
grant execute on function build_grant_set(uuid, text) to authenticated;
revoke all on function build_grants() from public, anon, service_role;
grant execute on function build_grants() to authenticated;
revoke all on function jarvis_track_json(uuid, text) from public, anon, authenticated;
revoke all on function jarvis_stage_write(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function jarvis_checkpoint_0085(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function continuity_checkpoint(uuid, uuid, uuid, integer, jsonb) to service_role;
revoke all on function continuity_resume(uuid, uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function continuity_resume(uuid, uuid, uuid, bigint) to service_role;
revoke all on function continuity_overview() from public, anon;
grant execute on function continuity_overview() to authenticated;

do $$ begin
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in
        ('jarvis_stage_write', 'jarvis_track_json', 'jarvis_checkpoint_0085', 'continuity_checkpoint', 'continuity_resume', 'continuity_overview',
         'jarvis_checkpoint_0101', 'jarvis_resume_0101', 'jarvis_overview_0101')) <> 9 then
    raise exception '0102 stopped, nothing changed. A second version of one of its functions is here.';
  end if;
end $$;

commit;
