-- THE LIVE DATABASE'S STAGE TRACKING AS IT WAS (live_compare.sql, run by Alfred, 21 December 2026). The functions are its own text. The table's
-- columns are its own; its keys and defaults are a stand-in, because the comparison does not carry them. For tests/stagerepair.sh only.
drop function continuity_stage(uuid, uuid, uuid, jsonb); drop function jarvis_stage_write(uuid, uuid, text, uuid, jsonb);
drop function jarvis_stage_latest(uuid, text); drop function jarvis_track_json(uuid, text); drop function jarvis_stages_json(uuid);
drop function stage_record(uuid, text, text, text, text); drop function jarvis_stage_order(text);
drop table work_stage;
alter function jarvis_checkpoint_0075(uuid, uuid, uuid, integer, jsonb) rename to jarvis_checkpoint_0076;
create table work_stage (id uuid primary key default gen_random_uuid(), owner_id uuid not null, work_item_id uuid not null, stage text not null,
  proof text not null, status text not null, source text not null, judge_display text, verdict_words text,
  verdict_at timestamptz not null default now(), schema_version integer not null default 1);
create index work_stage_item_idx on work_stage (work_item_id, stage);
create trigger work_stage_progress after insert on work_stage for each row execute function jarvis_claim_progress();
CREATE OR REPLACE FUNCTION public.jarvis_stage_order(p_stage text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case p_stage when 'setup' then 1 when 'data' then 2 when 'code' then 3 when 'integrate' then 4 when 'run' then 5 when 'verify' then 6 end;
$function$;

CREATE OR REPLACE FUNCTION public.jarvis_stage_latest(p_owner uuid, p_work uuid, p_stage text)
 RETURNS work_stage
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select * from work_stage where owner_id = p_owner and work_item_id = p_work and stage = p_stage order by verdict_at desc limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.jarvis_track_json(p_owner uuid, p_work uuid, p_stage text, p_with text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'stage', p_stage, 'order', jarvis_stage_order(p_stage),
    'latest', case when s.id is null then null else jsonb_build_object(
      'status', s.status, 'proof', s.proof, 'source', s.source, 'judge', s.judge_display, 'at', s.verdict_at,
      'words', s.verdict_words) end,
    'failed', (select count(*) from work_stage where owner_id = p_owner and work_item_id = p_work and stage = p_stage and status = 'failed'),
    'with', p_with)
  from (select * from work_stage where owner_id = p_owner and work_item_id = p_work and stage = p_stage order by verdict_at desc limit 1) s;
$function$;

CREATE OR REPLACE FUNCTION public.jarvis_stages_json(p_owner uuid, p_work uuid, p_track text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(x order by x->'order'), '[]'::jsonb) from (
    select jarvis_track_json(p_owner, p_work, s.stage, t.proof_with) x
    from (values ('setup', 'what I tried and where'),
                 ('data', 'source, count and sample'),
                 ('code', 'file, function and diff'),
                 ('integrate', 'file, function and error'),
                 ('run', 'command, exit code, output'),
                 ('verify', 'verdict, proof and source')) t(stage, proof_with)
    join (values ('setup'), ('data'), ('code'), ('integrate'), ('run'), ('verify')) s(stage) on true) q;
$function$;

CREATE OR REPLACE FUNCTION public.jarvis_stage_write(p_owner uuid, p_work uuid, p_stage text, p_proof text, p_status text, p_source text, p_judge text, p_words text, p_writer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w work_item%rowtype; prior work_stage%rowtype; v jsonb; id_new uuid; verdict_at timestamp := now();
begin
  if p_status not in ('passed', 'failed', 'judged', 'skipped') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if p_source not in ('dave', 'agent') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if (p_source = 'agent') = (p_judge is null) then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into w from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not exists (select 1 from jsonb_array_elements(jarvis_stages_json(p_owner, p_work, 'track')) x where x->>'stage' = p_stage) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  -- A live pass behind the stage is never overwritten by a later failure: the new record supersedes it (the trigger does not
  -- write it off; the caller's replay, seeing it was live, writes the change as a checkpoint). It is also never undone.
  select * into prior from work_stage where owner_id = p_owner and work_item_id = p_work and stage = p_stage
   order by verdict_at desc limit 1;
  if prior.id is not null and prior.status = 'passed' then
    if p_status <> 'failed' then return jsonb_build_object('error', 'VERSION_CONFLICT'); end if;
    -- A failed stage is reworked and rechecked: the new record supersedes the old. It never silently replaces it.
    update work_stage set status = 'failed' where id = prior.id;
    -- This is its last error: a checkpoint is written with the same words, and the same source.
    if p_words is not null then
      insert into work_checkpoint (owner_id, work_item_id, item_revision, author_kind, author_connection, author_display, verified_fact, uncertain)
      values (p_owner, p_work, w.revision, case when p_source = 'agent' then 'agent' else 'user' end, null, coalesce(p_judge, 'Dave'),
              'Stage ' || p_stage || ' failed: ' || left(p_words, 500), 'Rework ' || p_stage || ' with the error in the proof.');
    end if;
    id_new := prior.id;
  end if;
  -- A passed stage is also never written again by the same agent for a different source.
  if prior.id is not null and prior.status = 'passed' and p_status = 'passed' then
    return jsonb_build_object('error', 'VERSION_CONFLICT', 'stage', p_stage);
  end if;
  -- The stage order: an earlier stage must be a live pass, or the failure behind it must have been fixed.
  if exists (select 1 from (select s.stage, jarvis_stage_order(s.stage) o from (values ('setup'), ('data'), ('code'), ('integrate'), ('run'), ('verify')) s(stage)) s
              where s.o < jarvis_stage_order(p_stage) and not exists (select 1 from work_stage x where x.owner_id = p_owner and x.work_item_id = p_work and x.stage = s.stage and x.status = 'passed')) then
    return jsonb_build_object('error', 'STAGE_ORDER');
  end if;
  if id_new is null then
    begin
      insert into work_stage (owner_id, work_item_id, stage, proof, status, source, judge_display, verdict_words)
      values (p_owner, p_work, p_stage, p_proof, p_status, p_source, p_judge, p_words)
      returning id into id_new;
    exception when check_violation or not_null_violation then
      return jsonb_build_object('error', 'INVALID_PAYLOAD');
    end;
  else
    -- Rework: the same row, updated for the failure, so its next pass is still the live result for the stage.
    update work_stage set status = p_status, proof = p_proof, source = p_source, judge_display = p_judge, verdict_at = verdict_at,
           verdict_words = p_words where id = id_new;
  end if;
  insert into work_event (owner_id, work_item_id, kind, ref_id, summary, actor_display)
  values (p_owner, p_work, 'stage', id_new, p_stage || ' stage ' || p_status, coalesce(p_judge, p_writer, 'Dave'));
  return jsonb_build_object('stage_id', id_new, 'stage', p_stage, 'status', p_status, 'at', verdict_at);
end;
$function$;

CREATE OR REPLACE FUNCTION public.continuity_stage(p_owner uuid, p_connection uuid, p_work uuid, p_stage text, p_proof text, p_status text, p_judge text, p_words text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a jsonb; prior work_stage%rowtype;
begin
  a := jarvis_continuity_agent(p_owner, p_connection);
  if a ? 'error' then return a; end if;
  if p_stage not in ('setup', 'data', 'code', 'integrate', 'run', 'verify') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if p_status not in ('passed', 'failed', 'judged', 'skipped') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if coalesce(p_proof, '') = '' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into prior from work_stage where owner_id = p_owner and work_item_id = p_work and stage = p_stage order by verdict_at desc limit 1;
  if prior.id is not null and prior.status = p_status and prior.proof = p_proof and prior.source = 'agent' and prior.judge_display = a->>'display_name' then
    return jsonb_build_object('stage_id', prior.id, 'stage', p_stage, 'status', p_status, 'at', prior.verdict_at, 'replay', true);
  end if;
  return jarvis_stage_write(p_owner, p_work, p_stage, p_proof, p_status, 'agent', a->>'display_name', p_words, a->>'display_name');
end;
$function$;

CREATE OR REPLACE FUNCTION public.stage_record(p_work uuid, p_stage text, p_proof text, p_status text, p_words text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in' using errcode = '42501'; end if;
  return jarvis_stage_write(me, p_work, p_stage, p_proof, p_status, 'dave', null, p_words, 'Dave');
end;
$function$;

CREATE OR REPLACE FUNCTION public.continuity_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); base jsonb;
begin
  base := jarvis_overview_0076();
  return base || jsonb_build_object(
    'stages', coalesce((select jsonb_agg(jsonb_build_object('work_id', w.id, 'title', w.title, 'stages', jarvis_stages_json(me, w.id, 'track')) order by w.updated_at)
                from work_item w where w.owner_id = me and w.status not in ('done', 'cancelled')), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.continuity_resume(p_owner uuid, p_connection uuid, p_work uuid, p_since bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare base jsonb;
begin
  base := jarvis_resume_0076(p_owner, p_connection, p_work, p_since);
  if base ? 'error' then return base; end if;
  return base || jsonb_build_object('stages', jarvis_stages_json(p_owner, p_work, 'track'));
end;
$function$;

CREATE OR REPLACE FUNCTION public.jarvis_checkpoint_0085(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare base jsonb; u jsonb := coalesce(p_update, '{}'::jsonb); f jsonb; stage text;
begin
  base := jarvis_checkpoint_0076(p_owner, p_connection, p_work, p_expected_revision, p_update);
  if base ? 'error' then return base; end if;
  if p_work is not null and jsonb_array_length(coalesce(u->'failed_attempts', '[]'::jsonb)) > 0 then
    for f in select * from jsonb_array_elements(coalesce(u->'failed_attempts', '[]'::jsonb)) loop
      stage := f->>'stage';
      if stage in ('setup', 'data', 'code', 'integrate', 'run', 'verify') then
        perform jarvis_stage_write(p_owner, p_work, stage, coalesce(f->>'proof', 'failed attempt'), 'failed', 'agent',
                                   (select display_name from agent_connection where id = p_connection), f->>'error', null);
      end if;
    end loop;
  end if;
  return base;
end;
$function$;
