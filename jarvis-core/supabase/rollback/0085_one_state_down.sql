-- Rollback of 0085. Every message, claim, item and action stays. 0084's watchdog, state and claim check, and 0083's post, come back.
drop trigger if exists work_claim_settles on work_claim;
drop trigger if exists work_item_closed on work_item;
drop function if exists jarvis_claim_settles();
drop function if exists jarvis_work_closed();
drop function if exists work_cancel(uuid);
drop function if exists room_flag_settle(uuid, boolean);
drop function if exists continuity_offer_urgent(uuid, uuid, uuid, text);
drop function if exists jarvis_offer_next(uuid);
do $$
begin
  if to_regprocedure('jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)') is not null then
    drop function if exists continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid);
    alter function jarvis_room_post_0083(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) rename to continuity_room_post_seat;
  end if;
  if to_regprocedure('jarvis_watchdog_0084()') is not null then
    drop function if exists room_watchdog_tick();
    alter function jarvis_watchdog_0084() rename to room_watchdog_tick;
  end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agent_flag') then
    alter publication supabase_realtime drop table agent_flag;
  end if;
end $$;
grant execute on function continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) to service_role;
grant execute on function room_watchdog_tick() to service_role;
drop function if exists jarvis_offer_limits();
drop table if exists work_offer;
drop policy if exists agent_flag_select on agent_flag;
revoke all on table agent_flag from authenticated;
delete from agent_flag where kind = 'urgent_unclaimed';
alter table agent_flag drop constraint if exists agent_flag_kind_check;
alter table agent_flag add constraint agent_flag_kind_check check (kind in ('unacknowledged', 'stalled', 'urgent_start_missed', 'uncertain_effect'));

-- 0084's own words for these two.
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

-- 0084's begin, word for word.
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
