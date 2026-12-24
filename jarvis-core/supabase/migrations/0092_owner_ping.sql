-- 0092: Dave's ping. Something lands FOR HIM, and his phone is told. Needs 0075, 0076, 0078, 0083, 0084 and 0087. Nothing later.
--
-- Dave, 24 December 2026: "The ping system has to be flawless though. We really, really have to focus on that." Until now nothing pinged his
-- phone: the knock (0087) wakes an assistant, and nothing woke him. This is the ledger that says a ping is owed, hands it to a worker, and
-- records what happened to it, the phone's own receipt included.
--
--   1. OWED. One row of owner_ping when an assistant writes to him by name in the Room (message), a question waits on him (question), a
--      request waits on his OK (request), or a line goes up under Needs a Look (trouble). His own posts, a message to everyone, an
--      unconfirmed message (0085: a word on Who Is Here, never a card) and the send trace's flags (0091: no screen draws them) owe nothing.
--   2. NO WORDS. owner_ping holds ids, times, a count and a code. There is no column a message, a title or a name could go in. What the
--      phone shows is read from the source row at the moment the worker takes the ping, and is never stored.
--   3. HONEST STATES. due, sent (the push service took it), got (the phone itself said so), failed, skipped. Sent is not got. A phone
--      that is off is not a failure: sent stays sent. Three takes nobody settled is failed NO_ANSWER; ten minutes still due is failed EXPIRED.
--      Skipped says why: NO_DEVICE (he has no phone set up), GONE (the source row is no longer there), SETTLED (it was answered, decided
--      or cleared before the send, so there is nothing to call him for), RATE.
--   4. NEVER IN THE WAY. The triggers cannot raise into a post: a ping that cannot be written is a warning in the log, and the sweep
--      writes what a trigger missed in the last ten minutes. More than 30 pings in an hour are written as skipped RATE and never sent.
--   5. MEASURED. ping_board() is his one read of the whole ping system: each seat's delivery times (0083), the knocks (0087), and his
--      phone's times from owed to got. owner_ping_test() sends a real one down the same path.
--
-- A ping grants nothing: it carries no permission, and tapping it opens the app and nothing else.
-- The clock and the kick are ops/owner_ping_cron.sql (pg_cron, pg_net and vault are not in this chain). With no device, nothing is sent.
-- Safe to run twice. Edits no earlier migration and replaces no earlier function.
-- Rollback: rollback/0092_owner_ping_down.sql. Proof: tests/ownerping.sh.

begin;

do $$
declare missing text;
begin
  select string_agg(n, ', ') into missing
    from unnest(array['agent_room_message', 'work_question', 'work_request', 'agent_flag', 'agent_room_delivery', 'agent_knock', 'agent_connection']) n
   where to_regclass('public.' || n) is null;
  if missing is not null then
    raise exception '0092 stopped, nothing changed. Missing here: %. It needs 0075, 0076, 0078, 0083, 0084 and 0087.', missing;
  end if;
  -- every column the functions below read, asked for now: a function body is not checked until it runs, and a ping must not find out then
  select string_agg(v.t || '.' || v.c, ', ') into missing
    from (values ('agent_room_message', 'owner_id'), ('agent_room_message', 'author_kind'), ('agent_room_message', 'author_connection'),
                 ('agent_room_message', 'author_display'), ('agent_room_message', 'to_kind'), ('agent_room_message', 'body'), ('agent_room_message', 'created_at'),
                 ('work_question', 'owner_id'), ('work_question', 'decision_maker'), ('work_question', 'status'), ('work_question', 'question'),
                 ('work_question', 'asked_by'), ('work_question', 'asked_by_connection'), ('work_question', 'created_at'),
                 ('work_request', 'owner_id'), ('work_request', 'status'), ('work_request', 'payload'), ('work_request', 'reason'),
                 ('work_request', 'agent_display'), ('work_request', 'connection_id'), ('work_request', 'created_at'),
                 ('agent_flag', 'owner_id'), ('agent_flag', 'kind'), ('agent_flag', 'connection_id'), ('agent_flag', 'raised_at'), ('agent_flag', 'resolved_at'),
                 ('agent_room_delivery', 'owner_id'), ('agent_room_delivery', 'connection_id'), ('agent_room_delivery', 'seat'),
                 ('agent_room_delivery', 'queued_at'), ('agent_room_delivery', 'acked_at'),
                 ('agent_knock', 'owner_id'), ('agent_knock', 'state'), ('agent_knock', 'asked_at'), ('agent_knock', 'accepted_at'),
                 ('agent_knock', 'arrived_at'), ('agent_knock', 'answered_at'), ('agent_connection', 'display_name')) v(t, c)
   where not exists (select 1 from pg_attribute a where a.attrelid = to_regclass('public.' || v.t) and a.attname = v.c and not a.attisdropped);
  if missing is not null then
    raise exception '0092 stopped, nothing changed. These columns are not as the migrations wrote them: %.', missing;
  end if;
end $$;

-- The numbers, in one place.
create or replace function owner_ping_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('per_hour', 30, 'retake_seconds', 30, 'tries', 3, 'expire_seconds', 600, 'devices', 10, 'device_failures', 5,
    'unconfirmed_seconds', 60, 'body_chars', 140, 'take_max', 100);
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE TWO TABLES. Service only: his app reads and writes them through the functions below.
create table if not exists push_device (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://[^[:space:]]+$' and octet_length(endpoint) <= 2000),
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 200),
  created_at timestamptz not null default clock_timestamp(),
  last_ok_at timestamptz,
  failures integer not null default 0,
  gone_at timestamptz,
  unique (owner_id, endpoint)
);
create index if not exists push_device_live_idx on push_device (owner_id) where gone_at is null;

-- No body, no title, no name. The three text columns can each hold one word from a short list, or a code.
create table if not exists owner_ping (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('message', 'question', 'request', 'trouble', 'test')),
  source_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  state text not null default 'due' check (state in ('due', 'sent', 'got', 'failed', 'skipped')),
  tries integer not null default 0,
  taken_at timestamptz,
  sent_at timestamptz,
  got_at timestamptz,
  opened_at timestamptz,
  devices integer,
  code text check (code is null or code ~ '^[A-Z0-9_]{1,40}$'),
  unique (owner_id, kind, source_id)
);
create index if not exists owner_ping_due_idx on owner_ping (created_at) where state = 'due';
create index if not exists owner_ping_owner_idx on owner_ping (owner_id, created_at desc);
-- for the sweep's look back over the Room: only what was written to him, so it stays small
create index if not exists owner_ping_room_idx on agent_room_message (created_at) where to_kind = 'owner' and author_kind = 'agent';
alter table push_device enable row level security;
alter table owner_ping enable row level security;
revoke all on table push_device, owner_ping from public, anon, authenticated;
grant all on table push_device, owner_ping to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- OWED. One row per thing, once. The hour's count does not count what the guard itself turned away, so a burst ends when it ends.
create or replace function owner_ping_owe(p_owner uuid, p_kind text, p_source uuid, p_at timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare over boolean; pid uuid;
begin
  over := (select count(*) from owner_ping where owner_id = p_owner and created_at > now() - interval '1 hour' and code is distinct from 'RATE')
          >= (owner_ping_limits()->>'per_hour')::int;
  insert into owner_ping (owner_id, kind, source_id, created_at, state, code)
  values (p_owner, p_kind, p_source, coalesce(p_at, clock_timestamp()), case when over then 'skipped' else 'due' end, case when over then 'RATE' end)
  on conflict (owner_id, kind, source_id) do nothing returning id into pid;
  return pid;
end;
$$;

-- The one trigger function. Which rows owe a ping is each trigger's WHEN, below; the same four rules are in owner_ping_owed().
-- It cannot raise: a ping bug must never stop a Room post, a question, a request or a flag.
create or replace function owner_ping_owes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform owner_ping_owe(new.owner_id, tg_argv[0], new.id);
  exception when others then
    raise warning 'owner_ping: a % ping was not written (%)', tg_argv[0], sqlstate;
  end;
  return null;
end;
$$;

drop trigger if exists owner_ping_message on agent_room_message;
create trigger owner_ping_message after insert on agent_room_message for each row
  when (new.to_kind = 'owner' and new.author_kind = 'agent') execute function owner_ping_owes('message');
drop trigger if exists owner_ping_question on work_question;
create trigger owner_ping_question after insert on work_question for each row
  when (lower(new.decision_maker) = 'dave' and new.status in ('queued', 'delivered', 'seen')) execute function owner_ping_owes('question');
drop trigger if exists owner_ping_request on work_request;
create trigger owner_ping_request after insert on work_request for each row
  when (new.status = 'pending') execute function owner_ping_owes('request');
-- A flag raised again is an update of the open row (0084), so one incident is one ping.
drop trigger if exists owner_ping_trouble on agent_flag;
create trigger owner_ping_trouble after insert on agent_flag for each row
  when (new.resolved_at is null and new.kind <> 'unacknowledged' and new.kind not like 'send\_%') execute function owner_ping_owes('trouble');

-- Everything since p_since that should have a ping and is still waiting on him. The sweep and the board read it; the rules are the triggers'.
create or replace function owner_ping_owed(p_owner uuid, p_since timestamptz)
returns table (owner_id uuid, kind text, source_id uuid, at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.owner_id, 'message', m.id, m.created_at from agent_room_message m
   where m.created_at > p_since and (p_owner is null or m.owner_id = p_owner) and m.to_kind = 'owner' and m.author_kind = 'agent'
  union all
  select q.owner_id, 'question', q.id, q.created_at from work_question q
   where q.created_at > p_since and (p_owner is null or q.owner_id = p_owner) and lower(q.decision_maker) = 'dave' and q.status in ('queued', 'delivered', 'seen')
  union all
  select r.owner_id, 'request', r.id, r.created_at from work_request r
   where r.created_at > p_since and (p_owner is null or r.owner_id = p_owner) and r.status = 'pending'
  union all
  select f.owner_id, 'trouble', f.id, f.raised_at from agent_flag f
   where f.raised_at > p_since and (p_owner is null or f.owner_id = p_owner) and f.resolved_at is null
     and f.kind <> 'unacknowledged' and f.kind not like 'send\_%';
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE WORDS, read at the moment of sending and never kept. A code instead when there is nothing left to say.
create or replace function owner_ping_short(p text)
returns text language sql immutable as $$
  select nullif(left(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'), (owner_ping_limits()->>'body_chars')::int), '');
$$;

create or replace function owner_ping_words(p_owner uuid, p_kind text, p_source uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m agent_room_message%rowtype; q work_question%rowtype; r work_request%rowtype; f agent_flag%rowtype; who text;
begin
  if p_kind = 'test' then
    return jsonb_build_object('title', 'HAiGEN', 'body', 'Test Alert', 'tag', 'test', 'url', '/');
  elsif p_kind = 'message' then
    select * into m from agent_room_message where id = p_source and owner_id = p_owner;
    if m.id is null then return jsonb_build_object('code', 'GONE'); end if;
    return jsonb_build_object('title', m.author_display, 'body', coalesce(owner_ping_short(m.body), 'Open HAiGEN'),
      'tag', 'message:' || coalesce(m.author_connection::text, 'app'), 'url', '/?open=room');
  elsif p_kind = 'question' then
    select * into q from work_question where id = p_source and owner_id = p_owner;
    if q.id is null then return jsonb_build_object('code', 'GONE'); end if;
    if q.status not in ('queued', 'delivered', 'seen') then return jsonb_build_object('code', 'SETTLED'); end if;
    return jsonb_build_object('title', 'A Question for You', 'body', coalesce(owner_ping_short(q.question), q.asked_by),
      'tag', 'question:' || coalesce(q.asked_by_connection::text, 'app'), 'url', '/?open=hub');
  elsif p_kind = 'request' then
    select * into r from work_request where id = p_source and owner_id = p_owner;
    if r.id is null then return jsonb_build_object('code', 'GONE'); end if;
    if r.status <> 'pending' then return jsonb_build_object('code', 'SETTLED'); end if;
    -- what is asked (the task's or the decision's own words), then why, then who
    return jsonb_build_object('title', 'Waiting for Your OK',
      'body', coalesce(owner_ping_short(r.payload->>'text'), owner_ping_short(r.payload->>'decision'), owner_ping_short(r.payload->'change'->>'text'),
                       owner_ping_short(r.reason), r.agent_display),
      'tag', 'request:' || r.connection_id::text, 'url', '/?open=hub');
  elsif p_kind = 'trouble' then
    select * into f from agent_flag where id = p_source and owner_id = p_owner;
    if f.id is null then return jsonb_build_object('code', 'GONE'); end if;
    if f.resolved_at is not null then return jsonb_build_object('code', 'SETTLED'); end if;
    who := coalesce((select display_name from agent_connection where id = f.connection_id), 'An Assistant');
    -- the Hub's own words for each kind (hub/agentState.ts); the flag's detail text is for agents and is never sent
    return jsonb_build_object('title', 'Something Needs You',
      'body', case f.kind
        when 'uncertain_effect' then 'Something May Have Been Done'
        when 'urgent_unclaimed' then 'Nobody Took an Urgent Job'
        when 'urgent_start_missed' then who || ' Never Started an Urgent Job'
        when 'knock_no_answer' then who || ' Could Not Be Woken'
        when 'stalled' then who || ' Stopped Making Progress'
        else 'Open HAiGEN' end,
      'tag', 'trouble:' || coalesce(f.connection_id::text, 'app'), 'url', '/?open=hub');
  end if;
  return jsonb_build_object('code', 'GONE');
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE WORKER'S FOUR. Service only.

-- What is owed a send right now. Reads only.
create or replace function owner_ping_due()
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from owner_ping p
   where p.state = 'due' and p.tries < (owner_ping_limits()->>'tries')::int
     and (p.taken_at is null or p.taken_at < now() - make_interval(secs => (owner_ping_limits()->>'retake_seconds')::int))
   order by p.created_at;
$$;

-- Take what is due: the try is counted before anything is sent, so a worker that dies has used one of three and the next take waits 30 seconds.
create or replace function owner_ping_take(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
declare lim jsonb := owner_ping_limits(); r owner_ping%rowtype; w jsonb; devs jsonb; out jsonb := '[]'::jsonb;
begin
  for r in select * from owner_ping p
            where p.state = 'due' and (p.taken_at is null or p.taken_at < now() - make_interval(secs => (lim->>'retake_seconds')::int))
            order by p.created_at limit greatest(1, least(coalesce(p_limit, 20), (lim->>'take_max')::int)) for update skip locked loop
    if r.tries >= (lim->>'tries')::int then
      update owner_ping set state = 'failed', code = 'NO_ANSWER' where id = r.id; continue;
    end if;
    if r.created_at < now() - make_interval(secs => (lim->>'expire_seconds')::int) then
      update owner_ping set state = 'failed', code = 'EXPIRED' where id = r.id; continue;
    end if;
    w := owner_ping_words(r.owner_id, r.kind, r.source_id);
    if w ? 'code' then
      update owner_ping set state = 'skipped', code = w->>'code' where id = r.id; continue;
    end if;
    select jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth) order by d.created_at) into devs
      from push_device d where d.owner_id = r.owner_id and d.gone_at is null;
    if devs is null then
      update owner_ping set state = 'skipped', code = 'NO_DEVICE' where id = r.id; continue;
    end if;
    update owner_ping set tries = tries + 1, taken_at = clock_timestamp() where id = r.id;
    out := out || jsonb_build_object('id', r.id, 'owner', r.owner_id, 'kind', r.kind, 'title', w->>'title', 'body', w->>'body',
      'tag', w->>'tag', 'url', w->>'url', 'devices', devs);
  end loop;
  return out;
end;
$$;

-- What the push service said. Sent is the truth even when it is told late; a failure goes back to due for the next look, three times at most.
-- A ping the phone has confirmed is never moved back.
create or replace function owner_ping_settle(p_ping uuid, p_outcome text, p_code text default null, p_devices integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r owner_ping%rowtype; c text := nullif(left(regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9_]', '_', 'g'), 40), '');
begin
  if p_outcome is null or p_outcome not in ('sent', 'failed') then return jsonb_build_object('ok', false); end if;
  select * into r from owner_ping where id = p_ping for update;
  if r.id is null then return jsonb_build_object('ok', false); end if;
  if p_outcome = 'sent' then
    update owner_ping set state = case when state in ('due', 'failed') then 'sent' else state end,
           code = case when state in ('due', 'failed') then c else code end,
           sent_at = case when state <> 'skipped' then coalesce(sent_at, clock_timestamp()) else sent_at end,
           devices = case when state <> 'skipped' then coalesce(p_devices, devices) else devices end
     where id = r.id;
  elsif r.state = 'due' then
    update owner_ping set state = case when tries >= (owner_ping_limits()->>'tries')::int then 'failed' else 'due' end,
           code = coalesce(c, 'FAILED'), taken_at = null, devices = coalesce(p_devices, devices)
     where id = r.id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- One device's own result. Five failures in a row, or the push service saying it is gone, and it is not sent to again.
create or replace function push_device_result(p_device uuid, p_ok boolean, p_gone boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_gone, false) then
    update push_device set gone_at = coalesce(gone_at, clock_timestamp()) where id = p_device;
  elsif coalesce(p_ok, false) then
    update push_device set last_ok_at = clock_timestamp(), failures = 0 where id = p_device;
  else
    update push_device set failures = failures + 1,
           gone_at = case when failures + 1 >= (owner_ping_limits()->>'device_failures')::int then coalesce(gone_at, clock_timestamp()) else gone_at end
     where id = p_device;
  end if;
end;
$$;

-- The phone's own receipt: the only thing that makes a ping got. First time only; a ping that was never handed out cannot be confirmed.
create or replace function owner_ping_got(p_ping uuid, p_opened boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r owner_ping%rowtype;
begin
  update owner_ping set got_at = coalesce(got_at, clock_timestamp()),
         opened_at = case when coalesce(p_opened, false) then coalesce(opened_at, clock_timestamp()) else opened_at end,
         code = case when state = 'failed' then null else code end,
         state = 'got'
   where id = p_ping and state in ('due', 'sent', 'failed', 'got') returning * into r;
  if r.id is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'ms', least(round(extract(epoch from (r.got_at - r.created_at)) * 1000), 2147483647)::int);
end;
$$;

-- The clock's look. A ping still due after ten minutes is failed EXPIRED; three takes nobody settled is failed NO_ANSWER. Sent with no
-- receipt stays sent. Then whatever a trigger missed in the last ten minutes is written, under the time it should have had; that part
-- cannot fail the sweep.
create or replace function owner_ping_sweep()
returns integer language plpgsql security definer set search_path = public as $$
declare lim jsonb := owner_ping_limits(); n int := 0; k int; o record;
begin
  update owner_ping set state = 'failed', code = 'EXPIRED'
   where state = 'due' and created_at < now() - make_interval(secs => (lim->>'expire_seconds')::int);
  get diagnostics k = row_count; n := n + k;
  update owner_ping set state = 'failed', code = 'NO_ANSWER'
   where state = 'due' and tries >= (lim->>'tries')::int and taken_at < now() - make_interval(secs => (lim->>'retake_seconds')::int);
  get diagnostics k = row_count; n := n + k;
  begin
    for o in select w.* from owner_ping_owed(null, now() - make_interval(secs => (lim->>'expire_seconds')::int)) w
              where not exists (select 1 from owner_ping p where p.owner_id = w.owner_id and p.kind = w.kind and p.source_id = w.source_id) loop
      if owner_ping_owe(o.owner_id, o.kind, o.source_id, o.at) is not null then n := n + 1; end if;
    end loop;
  exception when others then
    raise warning 'owner_ping: the sweep could not write what was missed (%)', sqlstate;
  end;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- HIS OWN. Signed in only, and only ever his own rows.

-- This phone, for him. A phone belongs to whoever signed in on it last, so the same address under another account is retired.
create or replace function push_device_set(p_endpoint text, p_p256dh text, p_auth text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); did uuid; n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED'); end if;
  if p_endpoint is null or p_endpoint !~ '^https://[^[:space:]]+$' or octet_length(p_endpoint) > 2000
     or p_p256dh is null or length(p_p256dh) not between 1 and 200 or p_auth is null or length(p_auth) not between 1 and 200 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_PAYLOAD');
  end if;
  perform pg_advisory_xact_lock(hashtext('push_device:' || me::text));
  insert into push_device (owner_id, endpoint, p256dh, auth) values (me, p_endpoint, p_p256dh, p_auth)
  on conflict (owner_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, gone_at = null, failures = 0
  returning id into did;
  update push_device set gone_at = clock_timestamp() where endpoint = p_endpoint and owner_id <> me and gone_at is null;
  -- ten live at most: the oldest of the others goes
  update push_device set gone_at = clock_timestamp()
   where id in (select id from push_device where owner_id = me and gone_at is null and id <> did
                 order by created_at desc, id offset (owner_ping_limits()->>'devices')::int - 1);
  select count(*) into n from push_device where owner_id = me and gone_at is null;
  return jsonb_build_object('ok', true, 'devices', n);
end;
$$;

create or replace function push_device_drop(p_endpoint text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED'); end if;
  delete from push_device where owner_id = me and endpoint = p_endpoint;
  return jsonb_build_object('ok', true);
end;
$$;

-- Send a Test Alert: a real ping, down the same path, under the same guard, so its arrival is measured like any other.
create or replace function owner_ping_test()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid; st text;
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED', 'error', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from push_device where owner_id = me and gone_at is null) then return jsonb_build_object('ok', false, 'code', 'NO_DEVICE'); end if;
  pid := owner_ping_owe(me, 'test', gen_random_uuid());
  select state into st from owner_ping where id = pid;
  if st is distinct from 'due' then return jsonb_build_object('ok', false, 'code', 'RATE'); end if;
  return jsonb_build_object('ok', true, 'id', pid);
end;
$$;

-- Where one of his own pings stands. Anyone else's, or none, reads unknown.
create or replace function owner_ping_status(p_ping uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('state', p.state,
        'ms', case when p.got_at is not null then least(round(extract(epoch from (p.got_at - p.created_at)) * 1000), 2147483647)::int end, 'code', p.code)
       from owner_ping p where p.id = p_ping and p.owner_id = auth.uid()),
    jsonb_build_object('state', 'unknown', 'ms', null, 'code', null));
$$;

-- HIS ONE READ of the ping system. Counts and milliseconds only. An empty window is zeros and nulls.
--   seats: every delivery record (0083) queued in the window is handed; confirmed is acked; unconfirmed is not acked after 60 seconds.
--   knocks: every knock in the window was asked; accepted, arrived and answered are the ones that reached that step; the last three are
--           where a knock stands now.
--   phone: sent counts got as well (what arrived was sent); missed is what should have a ping since his first device and has no row.
create or replace function ping_board(p_hours integer default 24)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); h int := greatest(1, least(coalesce(p_hours, 24), 720)); since timestamptz; first_device timestamptz;
        seats jsonb; knocks jsonb; phone jsonb;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  since := now() - make_interval(hours => h);
  select coalesce(jsonb_agg(s.j order by s.name, s.seat), '[]'::jsonb) into seats from (
    select c.display_name as name, v.seat,
           jsonb_build_object('connection', v.connection_id, 'name', c.display_name, 'seat', v.seat, 'handed', count(*)::int,
             'confirmed', (count(*) filter (where v.acked_at is not null))::int,
             'unconfirmed', (count(*) filter (where v.acked_at is null
                              and v.queued_at < now() - make_interval(secs => (owner_ping_limits()->>'unconfirmed_seconds')::int)))::int,
             'p50_ms', round(percentile_cont(0.5) within group (order by extract(epoch from (v.acked_at - v.queued_at)) * 1000) filter (where v.acked_at is not null))::int,
             'p95_ms', round(percentile_cont(0.95) within group (order by extract(epoch from (v.acked_at - v.queued_at)) * 1000) filter (where v.acked_at is not null))::int,
             'max_ms', round(max(extract(epoch from (v.acked_at - v.queued_at)) * 1000))::int) as j
      from agent_room_delivery v join agent_connection c on c.id = v.connection_id
     where v.owner_id = me and v.queued_at > since
     group by v.connection_id, c.display_name, v.seat) s;
  select jsonb_build_object('asked', count(*)::int,
           'accepted', (count(*) filter (where k.accepted_at is not null))::int,
           'arrived', (count(*) filter (where k.arrived_at is not null))::int,
           'answered', (count(*) filter (where k.answered_at is not null))::int,
           'no_answer', (count(*) filter (where k.state = 'no_answer'))::int,
           'refused', (count(*) filter (where k.state = 'refused'))::int,
           'unclear', (count(*) filter (where k.state = 'unclear'))::int) into knocks
    from agent_knock k where k.owner_id = me and k.asked_at > since;
  select min(created_at) into first_device from push_device where owner_id = me;
  select jsonb_build_object(
           'devices', (select count(*) from push_device d where d.owner_id = me and d.gone_at is null)::int,
           'pings', count(*)::int,
           'sent', (count(*) filter (where p.state in ('sent', 'got')))::int,
           'got', (count(*) filter (where p.state = 'got'))::int,
           'failed', (count(*) filter (where p.state = 'failed'))::int,
           'skipped', (count(*) filter (where p.state = 'skipped'))::int,
           'p50_ms', round(percentile_cont(0.5) within group (order by extract(epoch from (p.got_at - p.created_at)) * 1000) filter (where p.got_at is not null))::int,
           'p95_ms', round(percentile_cont(0.95) within group (order by extract(epoch from (p.got_at - p.created_at)) * 1000) filter (where p.got_at is not null))::int,
           'max_ms', round(max(extract(epoch from (p.got_at - p.created_at)) * 1000))::int,
           'last_got_at', (select max(x.got_at) from owner_ping x where x.owner_id = me),
           'missed', case when first_device is null then 0 else
             (select count(*) from owner_ping_owed(me, greatest(since, first_device)) w
               where not exists (select 1 from owner_ping x where x.owner_id = w.owner_id and x.kind = w.kind and x.source_id = w.source_id))::int end) into phone
    from owner_ping p where p.owner_id = me and p.created_at > since;
  return jsonb_build_object('hours', h, 'seats', seats, 'knocks', knocks, 'phone', phone);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
revoke all on function owner_ping_limits() from public, anon, authenticated;
revoke all on function owner_ping_owe(uuid, text, uuid, timestamptz) from public, anon, authenticated, service_role;
revoke all on function owner_ping_owes() from public, anon, authenticated, service_role;
revoke all on function owner_ping_owed(uuid, timestamptz) from public, anon, authenticated, service_role;
revoke all on function owner_ping_short(text) from public, anon, authenticated;
revoke all on function owner_ping_words(uuid, text, uuid) from public, anon, authenticated, service_role;
revoke all on function owner_ping_due() from public, anon, authenticated;
revoke all on function owner_ping_take(integer) from public, anon, authenticated;
revoke all on function owner_ping_settle(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function push_device_result(uuid, boolean, boolean) from public, anon, authenticated;
revoke all on function owner_ping_got(uuid, boolean) from public, anon, authenticated;
revoke all on function owner_ping_sweep() from public, anon, authenticated;
revoke all on function push_device_set(text, text, text) from public, anon, service_role;
revoke all on function push_device_drop(text) from public, anon, service_role;
revoke all on function owner_ping_test() from public, anon, service_role;
revoke all on function owner_ping_status(uuid) from public, anon, service_role;
revoke all on function ping_board(integer) from public, anon, service_role;
grant execute on function owner_ping_due() to service_role;
grant execute on function owner_ping_take(integer) to service_role;
grant execute on function owner_ping_settle(uuid, text, text, integer) to service_role;
grant execute on function push_device_result(uuid, boolean, boolean) to service_role;
grant execute on function owner_ping_got(uuid, boolean) to service_role;
grant execute on function owner_ping_sweep() to service_role;
grant execute on function push_device_set(text, text, text) to authenticated;
grant execute on function push_device_drop(text) to authenticated;
grant execute on function owner_ping_test() to authenticated;
grant execute on function owner_ping_status(uuid) to authenticated;
grant execute on function ping_board(integer) to authenticated;

commit;
