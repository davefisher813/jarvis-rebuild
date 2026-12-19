-- 0078: THE HUB (Dave's order of 18 December, relayed by Alfred on 19 December). PREPARED. NOT APPLIED. Needs 0045 and 0074 to 0077.
--
-- Dave, in his words: HAiGEN is the central hub every AI plugs into. One chat room inside the app where Dave and the agents talk to
-- each other, under his three permission tiers (Never / Ask me / You're free). A message inbox per agent that shows everything
-- waiting the moment it checks in. A per-agent check-in rhythm Dave sets.
--
--   the room    one room per owner. A message goes to everyone, to Dave only, or to one assistant. Dave reads every message in his
--               room; an assistant reads what was sent to everyone, to it, or by it. Append-only: a message is never edited.
--   tiers       per assistant and per action (catalog M075: "Each assistant > Action > Never, Ask me or Free"):
--                 read        the work board, rulings, resume         Free or Never
--                 talk        the room                                Free or Never
--                 ask         questions to Dave and answers           Free or Never
--                 coordinate  claims, handoffs, checkpoints, stages   Free or Never
--                 request     changes to his records                  Ask me or Never. Never Free: Dave, 18 Dec, "Keep unattended
--                                                                     remote execution off." An agent's change is always his card.
--               Delete, contacting a person, spending and calendar changes are not offered to an assistant at all (0076).
--               Never is enforced twice: the gateway refuses before any function runs (agent_hub_tier), and the functions here
--               refuse again. Absent a choice, the tier is what the layer already did: Free, and Ask me for a request.
--   check-in    Dave sets a rhythm per assistant: every hour, every four hours, every day at a time, every week on a day at a time,
--               or none. checkin() hands the assistant everything waiting since its last check-in (its inbox, the room, its
--               rhythm and tiers) and sets the next due time. A check-in fifteen minutes past due is late, and the Hub says so.
--               The rhythm cannot make an assistant arrive: it is the appointment, and a missed one is surfaced, never hidden.
--
-- Rollback: supabase/rollback/0078_agent_hub_down.sql. Proof: supabase/tests/hub.sh.

create table if not exists agent_room_message (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  author_kind text not null check (author_kind in ('user', 'agent')),
  author_connection uuid,
  author_display text not null check (length(author_display) between 1 and 120),
  to_kind text not null check (to_kind in ('everyone', 'owner', 'agent')),
  to_connection uuid,
  work_item_id uuid,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default clock_timestamp(),
  unique (id, owner_id),
  foreign key (author_connection, owner_id) references agent_connection (id, owner_id) on delete set null (author_connection),
  foreign key (to_connection, owner_id) references agent_connection (id, owner_id) on delete cascade,
  foreign key (work_item_id, owner_id) references work_item (id, owner_id) on delete set null (work_item_id),
  check ((to_kind = 'agent') = (to_connection is not null)),
  check (author_kind = 'agent' or author_connection is null),
  check (not (author_kind = 'user' and to_kind = 'owner'))
);
create index if not exists agent_room_owner_idx on agent_room_message (owner_id, created_at);

drop trigger if exists agent_room_append_only on agent_room_message;
create trigger agent_room_append_only before update on agent_room_message
  for each row execute function jarvis_continuity_append_only();

alter table agent_room_message enable row level security;
revoke all on table agent_room_message from public;
revoke all on table agent_room_message from anon, authenticated;
grant select on table agent_room_message to authenticated;
grant all on table agent_room_message to service_role;
drop policy if exists agent_room_select on agent_room_message;
create policy agent_room_select on agent_room_message for select using (owner_id = auth.uid());

create table if not exists agent_checkin (
  connection_id uuid primary key,
  owner_id uuid not null,
  rhythm jsonb not null default '{"every":"none"}'::jsonb,
  timezone text not null default 'UTC' check (length(timezone) between 1 and 64),
  policy jsonb not null default '{}'::jsonb,
  last_checkin_at timestamptz,
  next_due_at timestamptz,
  event_cursor bigint not null default 0,
  room_cursor timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);

alter table agent_checkin enable row level security;
revoke all on table agent_checkin from public;
revoke all on table agent_checkin from anon, authenticated;
grant select on table agent_checkin to authenticated;
grant all on table agent_checkin to service_role;
drop policy if exists agent_checkin_select on agent_checkin;
create policy agent_checkin_select on agent_checkin for select using (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Helpers (internal).
-- ---------------------------------------------------------------------------

create or replace function jarvis_hub_actions()
returns text[]
language sql
immutable
as $$ select array['read', 'talk', 'ask', 'coordinate', 'request'] $$;

-- The tiers an action may take. A request is never Free.
create or replace function jarvis_hub_tier_ok(p_action text, p_tier text)
returns boolean
language sql
immutable
as $$
  select case when p_action = 'request' then p_tier in ('ask', 'never')
              when p_action = any(jarvis_hub_actions()) then p_tier in ('free', 'never')
              else false end;
$$;

-- Every action's tier for one assistant, the defaults filled in.
create or replace function jarvis_hub_policy(p_owner uuid, p_connection uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_object_agg(a, coalesce(c.policy->>a, case when a = 'request' then 'ask' else 'free' end))
    from unnest(jarvis_hub_actions()) a
    left join agent_checkin c on c.connection_id = p_connection and c.owner_id = p_owner;
$$;

create or replace function jarvis_hub_rhythm_ok(p jsonb)
returns boolean
language sql
immutable
as $$
  -- coalesce: a missing key reads as NULL, and NULL must refuse, never pass.
  select coalesce(jsonb_typeof(p) = 'object'
     and (select bool_and(k in ('every', 'at', 'day')) from jsonb_object_keys(p) k)
     and case p->>'every'
           when 'none' then not (p ? 'at') and not (p ? 'day')
           when 'hour' then not (p ? 'at') and not (p ? 'day')
           when 'four_hours' then not (p ? 'at') and not (p ? 'day')
           when 'day' then coalesce(p->>'at', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and not (p ? 'day')
           when 'week' then coalesce(p->>'at', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                        and jsonb_typeof(p->'day') = 'number' and (p->>'day') ~ '^[0-6]$'
           else false end, false);
$$;

-- The next appointment after p_from, in the person's own time zone (a day's time stays his clock time across a DST change).
create or replace function jarvis_checkin_next(p_rhythm jsonb, p_tz text, p_from timestamptz)
returns timestamptz
language plpgsql
stable
as $$
declare local timestamp; cand timestamp; t time;
begin
  case p_rhythm->>'every'
    when 'hour' then return p_from + interval '1 hour';
    when 'four_hours' then return p_from + interval '4 hours';
    when 'day', 'week' then
      t := (p_rhythm->>'at')::time;
      local := p_from at time zone p_tz;
      cand := local::date + t;
      if p_rhythm->>'every' = 'week' then
        cand := cand + (((p_rhythm->>'day')::int - extract(dow from local)::int + 7) % 7) * interval '1 day';
        if (cand at time zone p_tz) <= p_from then cand := cand + interval '7 days'; end if;
      elsif (cand at time zone p_tz) <= p_from then
        cand := cand + interval '1 day';
      end if;
      return cand at time zone p_tz;
    else return null;
  end case;
end;
$$;

create or replace function jarvis_room_json(m agent_room_message)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('id', m.id, 'from', m.author_display, 'from_kind', m.author_kind, 'from_connection', m.author_connection,
    'to', m.to_kind, 'to_connection', m.to_connection,
    'to_name', (select c.display_name from agent_connection c where c.id = m.to_connection),
    'work_item_id', m.work_item_id, 'body', m.body, 'at', m.created_at);
$$;

-- What an assistant may read in the room: to everyone, to it, or its own.
create or replace function jarvis_room_visible(m agent_room_message, p_connection uuid)
returns boolean
language sql
immutable
as $$ select m.to_kind = 'everyone' or m.to_connection = p_connection or m.author_connection = p_connection $$;

create or replace function jarvis_checkin_json(c agent_checkin)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('connection_id', c.connection_id, 'rhythm', c.rhythm, 'timezone', c.timezone,
    'policy', jarvis_hub_policy(c.owner_id, c.connection_id), 'last_checkin_at', c.last_checkin_at, 'next_due_at', c.next_due_at,
    'late', c.next_due_at is not null and now() > c.next_due_at + interval '15 minutes');
$$;

-- The row for an assistant, made with the defaults the first time it is needed.
create or replace function jarvis_checkin_row(p_owner uuid, p_connection uuid)
returns agent_checkin
language plpgsql
security definer
set search_path = public
as $$
declare r agent_checkin%rowtype;
begin
  insert into agent_checkin (connection_id, owner_id) values (p_connection, p_owner) on conflict (connection_id) do nothing;
  select * into r from agent_checkin where connection_id = p_connection and owner_id = p_owner;
  return r;
end;
$$;

-- An assistant's check, the connection's and the switch's (0074), then its tier for the action.
create or replace function jarvis_hub_agent(p_owner uuid, p_connection uuid, p_action text)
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
  if p_action is not null and jarvis_hub_policy(p_owner, p_connection)->>p_action = 'never' then
    return jsonb_build_object('error', 'POLICY_NEVER');
  end if;
  return a;
end;
$$;

-- What waits for one assistant: the room since its cursor and the records addressed to it. Read only.
create or replace function jarvis_hub_waiting(p_owner uuid, p_connection uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare c agent_checkin%rowtype; me text; pol jsonb;
begin
  select * into c from agent_checkin where connection_id = p_connection and owner_id = p_owner;
  select lower(display_name) into me from agent_connection where id = p_connection and owner_id = p_owner;
  pol := jarvis_hub_policy(p_owner, p_connection);
  return jsonb_build_object(
    'room', case when pol->>'talk' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_room_json(m) order by m.created_at)
              from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
               and m.author_connection is distinct from p_connection and (c.room_cursor is null or m.created_at > c.room_cursor)), '[]'::jsonb) end,
    'questions_for_me', case when pol->>'ask' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_question_json(q) order by q.created_at)
              from work_question q where q.owner_id = p_owner and lower(q.decision_maker) = me and q.status in ('queued', 'delivered', 'seen')), '[]'::jsonb) end,
    'answers', case when pol->>'ask' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_question_json(q) order by q.answered_at)
              from work_question q where q.owner_id = p_owner and q.asked_by_connection = p_connection and q.status = 'answered'
               and (c.last_checkin_at is null or q.answered_at > c.last_checkin_at)), '[]'::jsonb) end,
    'handoffs_offered', case when pol->>'coordinate' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_handoff_json(h) order by h.created_at)
              from work_handoff h where h.owner_id = p_owner and h.to_connection = p_connection and h.status = 'offered'), '[]'::jsonb) end,
    'requests_decided', coalesce((select jsonb_agg(jarvis_request_json(r) order by r.decided_at)
              from work_request r where r.owner_id = p_owner and r.connection_id = p_connection and r.status <> 'pending'
               and (c.last_checkin_at is null or coalesce(r.settled_at, r.decided_at, r.created_at) > c.last_checkin_at)), '[]'::jsonb),
    'work', case when pol->>'read' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'title', w.title, 'status', w.status) order by w.updated_at desc)
              from work_item w where w.owner_id = p_owner and w.status not in ('done', 'cancelled')
               and (w.owner_connection_id = p_connection or lower(w.next_owner) = me)), '[]'::jsonb) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- The gateway's (service role).
-- ---------------------------------------------------------------------------

-- The tier of one action, asked by the gateway before any other function runs. Unknown actions are Never.
create or replace function agent_hub_tier(p_owner uuid, p_connection uuid, p_action text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not jarvis_is_server() then raise exception 'server only' using errcode = '42501'; end if;
  if not (p_action = any(jarvis_hub_actions())) then return jsonb_build_object('tier', 'never'); end if;
  return jsonb_build_object('tier', jarvis_hub_policy(p_owner, p_connection)->>p_action);
end;
$$;

-- checkin: everything waiting since the last one, then the next appointment.
create or replace function continuity_checkin(p_owner uuid, p_connection uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; c agent_checkin%rowtype; pol jsonb; inbox jsonb; waiting jsonb; room_to timestamptz;
begin
  a := jarvis_hub_agent(p_owner, p_connection, null);
  if a ? 'error' then return a; end if;
  c := jarvis_checkin_row(p_owner, p_connection);
  pol := jarvis_hub_policy(p_owner, p_connection);
  inbox := case when pol->>'read' = 'never' then null else continuity_inbox(p_owner, p_connection, c.event_cursor) end;
  if inbox ? 'error' then return inbox; end if;
  waiting := jarvis_hub_waiting(p_owner, p_connection);
  select max((x->>'at')::timestamptz) into room_to from jsonb_array_elements(waiting->'room') x;
  update agent_checkin set last_checkin_at = now(), next_due_at = jarvis_checkin_next(rhythm, timezone, now()),
         event_cursor = coalesce((inbox->>'cursor')::bigint, event_cursor), room_cursor = coalesce(room_to, room_cursor), updated_at = now()
   where connection_id = p_connection
  returning * into c;
  return jsonb_build_object('agent', a->>'display_name', 'checked_in_at', c.last_checkin_at) || jarvis_checkin_json(c)
      || jsonb_build_object('inbox', inbox) || waiting;
end;
$$;

create or replace function continuity_room_post(p_owner uuid, p_connection uuid, p_body text, p_to text default null, p_work uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare a jsonb; to_conn uuid; kind text := 'everyone'; m agent_room_message%rowtype;
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return a; end if;
  if p_body is null or length(btrim(p_body)) not between 1 and 4000 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if p_to is not null and lower(btrim(p_to)) in ('dave', 'owner') then kind := 'owner';
  elsif p_to is not null and lower(btrim(p_to)) <> 'everyone' then
    select id into to_conn from agent_connection where owner_id = p_owner and status <> 'revoked' and lower(display_name) = lower(btrim(p_to))
      and id <> p_connection limit 1;
    if to_conn is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    kind := 'agent';
  end if;
  if p_work is not null and not exists (select 1 from work_item where id = p_work and owner_id = p_owner) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  insert into agent_room_message (owner_id, author_kind, author_connection, author_display, to_kind, to_connection, work_item_id, body)
  values (p_owner, 'agent', p_connection, a->>'display_name', kind, to_conn, p_work, btrim(p_body)) returning * into m;
  return jarvis_room_json(m);
end;
$$;

create or replace function continuity_room_read(p_owner uuid, p_connection uuid, p_since timestamptz default null, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare a jsonb;
begin
  a := jarvis_hub_agent(p_owner, p_connection, 'talk');
  if a ? 'error' then return a; end if;
  return jsonb_build_object('messages', coalesce((select jsonb_agg(jarvis_room_json(x) order by x.created_at) from (
    select * from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
       and (p_since is null or m.created_at > p_since)
     order by m.created_at desc limit greatest(1, least(coalesce(p_limit, 50), 200))) x), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- The person's (signed in).
-- ---------------------------------------------------------------------------

create or replace function room_post(p_body text, p_to uuid default null, p_work uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); m agent_room_message%rowtype; who text;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_body is null or length(btrim(p_body)) not between 1 and 4000 then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if p_to is not null and not exists (select 1 from agent_connection where id = p_to and owner_id = me and status <> 'revoked') then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  if p_work is not null and not exists (select 1 from work_item where id = p_work and owner_id = me) then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  who := 'Dave';
  insert into agent_room_message (owner_id, author_kind, author_display, to_kind, to_connection, work_item_id, body)
  values (me, 'user', who, case when p_to is null then 'everyone' else 'agent' end, p_to, p_work, btrim(p_body)) returning * into m;
  return jarvis_room_json(m);
end;
$$;

create or replace function agent_hub_set(p_connection uuid, p_rhythm jsonb, p_timezone text, p_policy jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid(); c agent_checkin%rowtype; k text; probe timestamptz;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from agent_connection where id = p_connection and owner_id = me) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_rhythm is null or not jarvis_hub_rhythm_ok(p_rhythm) then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  if p_policy is null or jsonb_typeof(p_policy) <> 'object' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  for k in select jsonb_object_keys(p_policy) loop
    if jsonb_typeof(p_policy->k) <> 'string' or not jarvis_hub_tier_ok(k, p_policy->>k) then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  end loop;
  begin probe := now() at time zone p_timezone; exception when others then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end;
  c := jarvis_checkin_row(me, p_connection);
  update agent_checkin set rhythm = p_rhythm, timezone = p_timezone, policy = p_policy,
         next_due_at = jarvis_checkin_next(p_rhythm, p_timezone, coalesce(last_checkin_at, now())), updated_at = now()
   where connection_id = p_connection
  returning * into c;
  return jarvis_checkin_json(c);
end;
$$;

-- What one assistant will be handed at its next check-in. Read only: nothing is marked delivered.
create or replace function agent_waiting(p_connection uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from agent_connection where id = p_connection and owner_id = me) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jarvis_hub_waiting(me, p_connection);
end;
$$;

-- The Hub's read: each assistant's appointment and how much waits for it, and the room's last hundred messages.
create or replace function agent_hub_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object(
    'agents', coalesce((select jsonb_agg(z order by z->>'display_name') from (
      select jsonb_build_object('connection_id', ac.id, 'display_name', ac.display_name, 'status', ac.status,
               'rhythm', coalesce(c.rhythm, '{"every":"none"}'::jsonb), 'timezone', coalesce(c.timezone, 'UTC'),
               'policy', jarvis_hub_policy(me, ac.id), 'last_checkin_at', c.last_checkin_at, 'next_due_at', c.next_due_at,
               'late', c.next_due_at is not null and now() > c.next_due_at + interval '15 minutes',
               'waiting', (select jsonb_build_object('room', jsonb_array_length(w->'room'), 'questions', jsonb_array_length(w->'questions_for_me'),
                                 'answers', jsonb_array_length(w->'answers'), 'handoffs', jsonb_array_length(w->'handoffs_offered'),
                                 'requests', jsonb_array_length(w->'requests_decided'), 'work', jsonb_array_length(w->'work'))
                             from (select jarvis_hub_waiting(me, ac.id) w) ww)) z
        from agent_connection ac left join agent_checkin c on c.connection_id = ac.id
       where ac.owner_id = me and ac.status <> 'revoked') q), '[]'::jsonb),
    'room', coalesce((select jsonb_agg(jarvis_room_json(x) order by x.created_at) from (
      select * from agent_room_message m where m.owner_id = me order by m.created_at desc limit 100) x), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants.
-- ---------------------------------------------------------------------------

revoke all on function jarvis_hub_actions() from public, anon, authenticated;
revoke all on function jarvis_hub_tier_ok(text, text) from public, anon, authenticated;
revoke all on function jarvis_hub_policy(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function jarvis_hub_rhythm_ok(jsonb) from public, anon, authenticated;
revoke all on function jarvis_checkin_next(jsonb, text, timestamptz) from public, anon, authenticated;
revoke all on function jarvis_room_json(agent_room_message) from public, anon, authenticated, service_role;
revoke all on function jarvis_room_visible(agent_room_message, uuid) from public, anon, authenticated;
revoke all on function jarvis_checkin_json(agent_checkin) from public, anon, authenticated, service_role;
revoke all on function jarvis_checkin_row(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function jarvis_hub_agent(uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function jarvis_hub_waiting(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function agent_hub_tier(uuid, uuid, text) from public, anon, authenticated;
revoke all on function continuity_checkin(uuid, uuid) from public, anon, authenticated;
revoke all on function continuity_room_post(uuid, uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function continuity_room_read(uuid, uuid, timestamptz, integer) from public, anon, authenticated;
grant execute on function agent_hub_tier(uuid, uuid, text) to service_role;
grant execute on function continuity_checkin(uuid, uuid) to service_role;
grant execute on function continuity_room_post(uuid, uuid, text, text, uuid) to service_role;
grant execute on function continuity_room_read(uuid, uuid, timestamptz, integer) to service_role;
revoke all on function room_post(text, uuid, uuid) from public, anon, service_role;
revoke all on function agent_hub_set(uuid, jsonb, text, jsonb) from public, anon, service_role;
revoke all on function agent_waiting(uuid) from public, anon, service_role;
revoke all on function agent_hub_overview() from public, anon, service_role;
grant execute on function room_post(text, uuid, uuid) to authenticated;
grant execute on function agent_hub_set(uuid, jsonb, text, jsonb) to authenticated;
grant execute on function agent_waiting(uuid) to authenticated;
grant execute on function agent_hub_overview() to authenticated;
