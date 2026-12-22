-- 0085: urgent work reaches a second assistant, Dave settles what nobody can check, and one state feeds the Room, the Hub and Needs You.
--
-- Dave's order, 21 and 22 December 2026 ("I want this done"), on Astra's design. Needs 0083 and 0084.
--
--   1. The urgent offer. An assistant offers urgent work once; the database hands it, privately, to one assistant that is Holding, not at
--      capacity and allowed to coordinate. Unclaimed after 20 seconds it goes to the next, inside the original 60. Nobody by then: the offer
--      ends and one flag tells Dave (urgent_unclaimed). An offer grants nothing: the claim is still made under 0084's rules.
--   2. Dave's own hands. room_flag_settle: an action nobody can check happened, or did not, on his word. work_cancel: he stops a job; the
--      claim ends under a new generation, what is done stays recorded, and nothing more can be begun (WORK_CANCELLED).
--   3. A hold placed mid-work stops the next action too (HELD), not only the next claim.
--   4. A flag clears when its cause is gone: the work claimed again and moving, or finished, or cancelled.
--   5. The turn budget. Assistants answering each other with no word from Dave stop at 12 linked replies, or 40 back-and-forths in ten
--      minutes (TURN_BUDGET). A message to Dave is never stopped.
--   6. room_state() names the work behind each flag, and agent_flag is readable by its owner and live, so his phone hears it at once.
--
-- Rollback: rollback/0085_one_state_down.sql. Proof: tests/onestate.sh.

alter table agent_flag drop constraint if exists agent_flag_kind_check;
alter table agent_flag add constraint agent_flag_kind_check
  check (kind in ('unacknowledged', 'stalled', 'urgent_start_missed', 'uncertain_effect', 'urgent_unclaimed'));

-- His own flags, read only, so the open Room hears a new one (realtime authorises under this policy).
drop policy if exists agent_flag_select on agent_flag;
create policy agent_flag_select on agent_flag for select using (owner_id = auth.uid());
grant select on table agent_flag to authenticated;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agent_flag') then
    alter publication supabase_realtime add table agent_flag;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE URGENT OFFER.
create table if not exists work_offer (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_item_id uuid not null,
  offered_by uuid,
  reason text not null check (length(btrim(reason)) between 1 and 500),
  state text not null default 'open' check (state in ('open', 'claimed', 'unclaimed', 'withdrawn')),
  deadline timestamptz not null,
  tried uuid[] not null default '{}',
  turn_until timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz,
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete cascade,
  foreign key (offered_by, owner_id) references agent_connection (id, owner_id) on delete set null (offered_by)
);
create unique index if not exists work_offer_open_idx on work_offer (work_item_id) where state = 'open';
alter table work_offer enable row level security;
revoke all on table work_offer from public, anon, authenticated;
grant all on table work_offer to service_role;

create or replace function jarvis_offer_limits()
returns jsonb language sql immutable as $$ select jsonb_build_object('turn_seconds', 20, 'reply_depth', 12, 'switches', 40, 'switch_minutes', 10); $$;

-- Hand an open offer to the next assistant that can take it now. Null when nobody can.
create or replace function jarvis_offer_next(p_offer uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare o work_offer%rowtype; w work_item%rowtype; pick uuid; who text; ver integer;
begin
  select * into o from work_offer where id = p_offer and state = 'open' for update;
  if not found or o.deadline <= now() then return null; end if;
  select * into w from work_item where id = o.work_item_id;
  select c.id into pick
    from agent_connection c
   where c.owner_id = o.owner_id and c.status = 'connected' and c.id is distinct from o.offered_by and not (c.id = any(o.tried))
     and exists (select 1 from agent_seat s where s.connection_id = c.id and s.holding_until > now())
     and jarvis_live_claims(c.id, o.work_item_id) < (jarvis_work_limits()->>'capacity')::int
     and jarvis_hub_policy(o.owner_id, c.id)->>'coordinate' <> 'never' and jarvis_hub_policy(o.owner_id, c.id)->>'talk' <> 'never'
     and not jarvis_continuity_agent(o.owner_id, c.id) ? 'error'
   order by (select max(s.last_ack_at) from agent_seat s where s.connection_id = c.id) desc nulls last, c.id
   limit 1;
  if pick is null then return null; end if;
  select display_name into who from agent_connection where id = o.offered_by;
  select coalesce((select lease_version from work_claim where work_item_id = w.id), 0) into ver;
  insert into agent_room_message (owner_id, author_kind, author_connection, author_display, to_kind, to_connection, work_item_id, body, purpose)
  values (o.owner_id, 'agent', o.offered_by, coalesce(who, 'HAiGEN'), 'agent', pick, w.id,
          'Urgent: ' || w.title || E'\n' || o.reason || E'\nTo take it: claim work_id ' || w.id || ', expected_version ' || ver
          || ', urgent true, before ' || to_char(o.deadline at time zone 'UTC', 'HH24:MI:SS') || ' UTC. Then claim.start inside 30 seconds.', 'assignment');
  update work_offer set tried = tried || pick,
         turn_until = least(deadline, now() + make_interval(secs => (jarvis_offer_limits()->>'turn_seconds')::int))
   where id = o.id;
  return pick;
end;
$$;

create or replace function continuity_offer_urgent(p_owner uuid, p_connection uuid, p_work uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a jsonb; w work_item%rowtype; o work_offer%rowtype; got uuid; replay boolean := false;
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'coordinate');
  if a ? 'error' then return a; end if;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 500 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into w from work_item where id = p_work and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if w.status = 'cancelled' then return jsonb_build_object('error', 'WORK_CANCELLED'); end if;
  if w.status = 'done' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if exists (select 1 from work_hold h where h.owner_id = p_owner and h.lifted_at is null and h.work_item_id = w.id) then
    return jsonb_build_object('error', 'HELD');
  end if;
  if exists (select 1 from work_claim c where c.work_item_id = w.id and c.holder is not null and c.expires_at > now()) then
    return jsonb_build_object('error', 'CLAIMED', 'claim', jarvis_claim_json(w.id));
  end if;
  select * into o from work_offer where work_item_id = w.id and state = 'open';
  if found then replay := true;
  else
    insert into work_offer (owner_id, work_item_id, offered_by, reason, deadline)
    values (p_owner, w.id, p_connection, btrim(p_reason), now() + make_interval(secs => (jarvis_work_limits()->>'urgent_offer_seconds')::int))
    returning * into o;
    perform jarvis_coord_event(p_owner, w.id, 'claim', o.id, w.title || ': offered as urgent', a->>'display_name');
    got := jarvis_offer_next(o.id);
    select * into o from work_offer where id = o.id;
  end if;
  return jsonb_build_object('offer_id', o.id, 'work_id', w.id, 'deadline', o.deadline, 'replay', replay,
    'offered_to', (select display_name from agent_connection where id = o.tried[cardinality(o.tried)]));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- CAUSES THAT GO AWAY. A live claim takes the offer; work claimed again and moving, finished or cancelled clears its flags.
create or replace function jarvis_claim_settles()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.holder is null or new.expires_at <= now() then return null; end if;
  if new.lease_version > old.lease_version then
    update work_offer set state = 'claimed', settled_at = clock_timestamp() where work_item_id = new.work_item_id and state = 'open';
    update agent_flag set resolved_at = clock_timestamp()
     where work_item_id = new.work_item_id and kind in ('urgent_unclaimed', 'stalled') and resolved_at is null;
  end if;
  if (new.lease_version > old.lease_version and not new.urgent) or (new.started_at is not null and old.started_at is null) then
    update agent_flag set resolved_at = clock_timestamp()
     where work_item_id = new.work_item_id and kind = 'urgent_start_missed' and resolved_at is null;
  end if;
  return null;
end;
$$;
drop trigger if exists work_claim_settles on work_claim;
create trigger work_claim_settles after update on work_claim for each row execute function jarvis_claim_settles();

create or replace function jarvis_work_closed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('done', 'cancelled') and old.status is distinct from new.status then
    update work_offer set state = 'withdrawn', settled_at = clock_timestamp() where work_item_id = new.id and state = 'open';
    -- An action that may have happened stays open whatever became of the job: that question is still true.
    update agent_flag set resolved_at = clock_timestamp()
     where work_item_id = new.id and kind in ('urgent_unclaimed', 'stalled', 'urgent_start_missed') and resolved_at is null;
  end if;
  return null;
end;
$$;
drop trigger if exists work_item_closed on work_item;
create trigger work_item_closed after update on work_item for each row execute function jarvis_work_closed();

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- Every start and every action asks this first, so a cancelled or held job stops here even under a live claim.
create or replace function jarvis_claim_check(p_owner uuid, p_connection uuid, p_work uuid, p_generation integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c work_claim%rowtype;
begin
  if exists (select 1 from work_item where id = p_work and owner_id = p_owner and status = 'cancelled') then
    return jsonb_build_object('error', 'WORK_CANCELLED');
  end if;
  if exists (select 1 from work_hold h where h.owner_id = p_owner and h.lifted_at is null and h.work_item_id = p_work) then
    return jsonb_build_object('error', 'HELD');
  end if;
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

-- Dave stops a job. What was done stays recorded; an action begun and never settled is uncertain; the holder is told, privately.
create or replace function work_cancel(p_work uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w work_item%rowtype; c work_claim%rowtype; f work_effect%rowtype;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  select * into w from work_item where id = p_work and owner_id = me for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if w.status = 'cancelled' then return jsonb_build_object('work_id', w.id, 'status', 'cancelled', 'replay', true); end if;
  if w.status = 'done' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into c from work_claim where work_item_id = w.id;
  update work_item set status = 'cancelled', waiting_on = null, revision = revision + 1, updated_at = now() where id = w.id;
  if c.holder is not null and c.expires_at > now() then
    update work_claim set lease_version = lease_version + 1, expires_at = now() where work_item_id = w.id;
    insert into agent_room_message (owner_id, author_kind, author_display, to_kind, to_connection, work_item_id, body, purpose)
    values (me, 'user', 'Dave', 'agent', c.holder, w.id, 'Cancelled: ' || w.title || '. Stop here. What is already done stays recorded.', 'cancellation');
  end if;
  for f in update work_effect set state = 'uncertain' where owner_id = me and work_item_id = w.id and state = 'intended' returning * loop
    if not f.verifiable then
      perform jarvis_flag_raise(me, 'uncertain_effect', f.idem_key, w.id, f.connection_id,
        f.kind || coalesce(' on ' || f.target, '') || ': begun before the job was cancelled, and it cannot be checked.');
    end if;
  end loop;
  perform jarvis_coord_event(me, w.id, 'claim', w.id, w.title || ': cancelled', 'Dave');
  return jsonb_build_object('work_id', w.id, 'status', 'cancelled');
end;
$$;

-- Dave says whether an action nobody could check happened. His word is the evidence; the flag closes.
create or replace function room_flag_settle(p_flag uuid, p_happened boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g agent_flag%rowtype; f work_effect%rowtype;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_happened is null then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into g from agent_flag where id = p_flag and owner_id = me and kind = 'uncertain_effect' and resolved_at is null for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update work_effect set state = case when p_happened then 'done' else 'failed' end, settled_at = clock_timestamp(), settled_by = null,
         evidence = case when p_happened then 'Dave says it happened.' else 'Dave says it did not happen.' end
   where owner_id = me and idem_key = g.subject and state = 'uncertain' returning * into f;
  update agent_flag set resolved_at = clock_timestamp(), acknowledged_at = coalesce(acknowledged_at, clock_timestamp()) where id = g.id;
  return jsonb_build_object('id', g.id, 'state', f.state);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- ONE GO PER ACTION (Astra's test 4, found by roomload.sh). 0084 told a second session on the same claim to go again, so two sessions on one
-- seat could both send the same email. The same key begun and not settled now answers go false; an action that did not happen is settled
-- failed and begun again. Nothing else in this function changed.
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
      return jsonb_build_object('replay', true, 'go', false, 'effect', jarvis_effect_json(f), 'words',
        'Already begun on this seat. Do not do it again: settle it done if it happened, or failed if it did not, then begin again.');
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

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE TURN BUDGET, in front of 0083's post.
do $$
begin
  if to_regprocedure('jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)') is null then
    alter function continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) rename to jarvis_room_post_0083;
  end if;
  if to_regprocedure('jarvis_watchdog_0084()') is null then
    alter function room_watchdog_tick() rename to jarvis_watchdog_0084;
  end if;
end $$;

create or replace function continuity_room_post_seat(p_owner uuid, p_connection uuid, p_seat text, p_body text, p_to text default null,
  p_work uuid default null, p_purpose text default 'information', p_as_of timestamptz default null, p_reply_to uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare lim jsonb := jarvis_offer_limits(); depth integer; switches integer; since timestamptz;
begin
  if lower(btrim(coalesce(p_to, ''))) not in ('dave', 'owner') then
    if p_reply_to is not null then
      with recursive up as (
        select m.id, m.reply_to, m.author_kind, 1 n from agent_room_message m where m.id = p_reply_to and m.owner_id = p_owner
        union all
        select m.id, m.reply_to, m.author_kind, up.n + 1 from up join agent_room_message m on m.id = up.reply_to and m.owner_id = p_owner
         where up.author_kind = 'agent' and up.n <= (lim->>'reply_depth')::int
      ) select count(*) into depth from up where author_kind = 'agent';
      if depth >= (lim->>'reply_depth')::int then return jsonb_build_object('error', 'TURN_BUDGET'); end if;
    end if;
    select greatest(now() - make_interval(mins => (lim->>'switch_minutes')::int), max(created_at)) into since
      from agent_room_message where owner_id = p_owner and author_kind = 'user';
    select count(*) into switches from (
      select author_connection, lag(author_connection) over (order by created_at, id) was from agent_room_message
       where owner_id = p_owner and author_kind = 'agent'
         and created_at > coalesce(since, now() - make_interval(mins => (lim->>'switch_minutes')::int))) x
     where was is not null and was is distinct from author_connection;
    if switches >= (lim->>'switches')::int then return jsonb_build_object('error', 'TURN_BUDGET'); end if;
  end if;
  return jarvis_room_post_0083(p_owner, p_connection, p_seat, p_body, p_to, p_work, p_purpose, p_as_of, p_reply_to);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE WATCHDOG: 0084's tick, then the offers. Both in one transaction, so a tick that fails anywhere writes no heartbeat.
create or replace function room_watchdog_tick()
returns jsonb language plpgsql security definer set search_path = public as $$
declare base jsonb; o record; n_moved int := 0; n_over int := 0;
begin
  for o in select f.*, w.title from work_offer f join work_item w on w.id = f.work_item_id where f.state = 'open' order by f.created_at for update of f skip locked loop
    if o.deadline <= now() then
      update work_offer set state = 'unclaimed', settled_at = clock_timestamp() where id = o.id;
      perform jarvis_flag_raise(o.owner_id, 'urgent_unclaimed', o.work_item_id::text, o.work_item_id, o.offered_by,
        o.title || ': urgent, and no assistant took it in 60 seconds. ' || o.reason);
      n_over := n_over + 1;
    elsif o.turn_until is null or o.turn_until <= now() then
      if jarvis_offer_next(o.id) is not null then n_moved := n_moved + 1; end if;
    end if;
  end loop;
  base := jarvis_watchdog_0084();
  return base || jsonb_build_object('offers_moved', n_moved, 'urgent_unclaimed', n_over);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- DAVE'S ONE READ, with the work named. Same shape as 0084's, three facts added to a flag.
create or replace function room_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); p jsonb; lim jsonb := jarvis_work_limits(); wd jarvis_watchdog%rowtype;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  p := room_presence();
  select * into wd from jarvis_watchdog where id = 1;
  return jsonb_build_object(
    'at', clock_timestamp(),
    'seats', coalesce((select jsonb_agg(s || jsonb_build_object(
        'live_claims', jarvis_live_claims((s->>'connection_id')::uuid, null),
        'occupied', jarvis_live_claims((s->>'connection_id')::uuid, null) >= (lim->>'capacity')::int,
        'available', s->>'state' = 'holding' and jarvis_live_claims((s->>'connection_id')::uuid, null) < (lim->>'capacity')::int))
      from jsonb_array_elements(p->'seats') s), '[]'::jsonb),
    'flags', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'subject', f.subject, 'work_id', f.work_item_id,
        'who', (select display_name from agent_connection where id = f.connection_id), 'detail', f.detail, 'raised_at', f.raised_at,
        'last_seen_at', f.last_seen_at, 'times', f.times, 'acknowledged_at', f.acknowledged_at,
        'work_title', (select title from work_item where id = f.work_item_id),
        'action', e.kind, 'target', e.target) order by f.raised_at)
      from agent_flag f left join work_effect e on f.kind = 'uncertain_effect' and e.owner_id = f.owner_id and e.idem_key = f.subject
     where f.owner_id = me and f.resolved_at is null), '[]'::jsonb),
    'watchdog', jsonb_build_object('last_tick_at', wd.last_tick_at, 'ticks', wd.ticks,
      'overdue', wd.last_tick_at is null or wd.last_tick_at < now() - make_interval(secs => (lim->>'watchdog_overdue_seconds')::int)));
end;
$$;

revoke all on function jarvis_offer_limits() from public, anon, authenticated;
revoke all on function jarvis_offer_next(uuid) from public, anon, authenticated, service_role;
revoke all on function jarvis_claim_settles() from public, anon, authenticated;
revoke all on function jarvis_work_closed() from public, anon, authenticated;
revoke all on function jarvis_claim_check(uuid, uuid, uuid, integer) from public, anon, authenticated, service_role;
revoke all on function jarvis_room_post_0083(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) from public, anon, authenticated, service_role;
revoke all on function jarvis_watchdog_0084() from public, anon, authenticated, service_role;
revoke all on function continuity_offer_urgent(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function room_watchdog_tick() from public, anon, authenticated;
revoke all on function room_state() from public, anon, service_role;
revoke all on function room_flag_settle(uuid, boolean) from public, anon, service_role;
revoke all on function work_cancel(uuid) from public, anon, service_role;
grant execute on function continuity_offer_urgent(uuid, uuid, uuid, text) to service_role;
grant execute on function continuity_room_post_seat(uuid, uuid, text, text, text, uuid, text, timestamptz, uuid) to service_role;
grant execute on function room_watchdog_tick() to service_role;
grant execute on function room_state() to authenticated;
grant execute on function room_flag_settle(uuid, boolean) to authenticated;
grant execute on function work_cancel(uuid) to authenticated;
