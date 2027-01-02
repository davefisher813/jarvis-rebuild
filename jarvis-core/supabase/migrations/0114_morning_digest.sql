-- 0114: THE MORNING DIGEST (Dave's picks of 18 December 2026, "4 · Check in with me / B · Morning digest", K1 to K5).
-- Needs 0074 (work_event), 0075 (work_question), 0076 (work_request), 0084 and 0085 (agent_flag and its kinds check) and 0092 (the ping
-- ledger). It reads 0093's owner_clock when that is here. Nothing later is needed, and it runs after any of them.
--
--   K1  One report per day at the chosen local time. A day nothing ran still gets its report, and it says so.
--   K2  07:00 in his saved time zone. The time and an off switch are his (digest_set). A zone nobody saved is never guessed as UTC:
--       an account with no known zone gets no report until its phone has said where it is (0093's owner_clock, or digest_set).
--   K3  The three newest changes with their targets, and every unresolved issue. The row holds ids and counts only; the words are
--       read from the rows they belong to when he opens it, signed in (digest_today).
--   K4  Twelve hours with no acknowledgment: new autonomous runs are paused and ONE flag goes up (Needs You).
--   K5  A report that could not be made, or could not be sent, pauses at once, is tried again once and only after five minutes,
--       and if it is still missing the same one flag goes up.
--
-- WHAT A PAUSE IS. digest_runs_paused(owner) is true while a report of his stands paused and unacknowledged. The gateway asks it
-- beside his tiers (handler.ts step 4c) and refuses the calls that START work: reading, the Room, questions, requests for his OK and
-- finishing what is in hand all go on. It grants nothing and it widens nothing. It lifts the moment he opens the report (digest_ack),
-- taps Got It on the flag, or turns the report off.
--
-- THE PUSH. One ping of a new kind, `digest`, through 0092's ledger and the worker as they are. Its words are fixed ones and counts
-- ("Your Morning Report", "3 Changes · 1 Needs You"): no word of his, so a locked screen may show them. Quiet hours and a phone with
-- no alerts skip it like any other ping, and the report still stands on Needs You.
--
-- WHO GETS ONE. An account with a connected assistant, or one that set a time itself; never one that turned it off.
--
-- The clock is ops/digest_cron.sql (pg_cron is not in this chain). Until it runs, nothing is made and digest_today says live: false.
-- Safe to run twice. owner_ping_words is wrapped, not rewritten: what answered before answers for every other kind. If another file
-- replaces owner_ping_words whole, digest_today answers push: false and running this file again puts the branch back.
-- Rollback: rollback/0114_morning_digest_down.sql. Proof: tests/digest.sh.
begin;

do $$
declare missing text;
begin
  select string_agg(n, ', ') into missing
    from unnest(array['work_event', 'work_item', 'work_question', 'work_request', 'agent_flag', 'agent_connection', 'owner_ping']) n
   where to_regclass('public.' || n) is null;
  if missing is not null then
    raise exception '0114 stopped, nothing changed. Missing here: %. It needs 0074, 0075, 0076, 0084, 0085 and 0092.', missing;
  end if;
  if to_regprocedure('public.owner_ping_owe(uuid, text, uuid, timestamptz)') is null or to_regprocedure('public.jarvis_flag_raise(uuid, text, text, uuid, uuid, text)') is null
     or to_regprocedure('public.owner_ping_words(uuid, text, uuid)') is null then
    raise exception '0114 stopped, nothing changed. The ping ledger or the flags here are not as 0084 and 0092 wrote them.';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check')
     or not exists (select 1 from pg_constraint where conrelid = 'public.owner_ping'::regclass and conname = 'owner_ping_kind_check') then
    raise exception '0114 stopped, nothing changed. agent_flag or owner_ping has no kinds check here.';
  end if;
end $$;

-- The kinds a flag and a ping may be: whatever each check holds here, and this one more. Read, never assumed (as 0091 and 0101 did).
do $$
declare def text; kinds text[];
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check';
  select array_agg(m[1] order by n) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') with ordinality as x(m, n);
  if kinds is null or not kinds @> array['unacknowledged', 'stalled'] then
    raise exception '0114 stopped, nothing changed. The kinds check on agent_flag reads %', def;
  end if;
  if not 'digest_unread' = any (kinds) then
    kinds := kinds || 'digest_unread'::text;
    alter table agent_flag drop constraint agent_flag_kind_check;
    execute format('alter table agent_flag add constraint agent_flag_kind_check check (kind in (%s))',
      (select string_agg(quote_literal(x), ', ' order by n) from unnest(kinds) with ordinality as u(x, n)));
  end if;
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = 'public.owner_ping'::regclass and conname = 'owner_ping_kind_check';
  select array_agg(m[1] order by n) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') with ordinality as x(m, n);
  if kinds is null or not kinds @> array['message', 'trouble', 'test'] then
    raise exception '0114 stopped, nothing changed. The kinds check on owner_ping reads %', def;
  end if;
  if not 'digest' = any (kinds) then
    kinds := kinds || 'digest'::text;
    alter table owner_ping drop constraint owner_ping_kind_check;
    execute format('alter table owner_ping add constraint owner_ping_kind_check check (kind in (%s))',
      (select string_agg(quote_literal(x), ', ' order by n) from unnest(kinds) with ordinality as u(x, n)));
  end if;
end $$;

-- The numbers, in one place.
create or replace function jarvis_digest_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('at', '07:00', 'retry_seconds', 300, 'unread_hours', 12, 'changes', 3, 'late_hours', 6, 'live_seconds', 600);
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE THREE TABLES. Service only: his app reads and writes them through the functions below.

-- His own setting. No row is the pick as he made it: on, at 07:00, in the zone his phone last saved.
create table if not exists owner_digest_rule (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  at_local text not null default '07:00' check (at_local ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tz text check (tz is null or length(tz) between 1 and 64),
  off boolean not null default false,
  updated_at timestamptz not null default now()
);

-- One row per account per day. Ids, times, counts and a state: there is no column a title, a name or a word of his could go in.
create table if not exists owner_digest (
  id uuid primary key default gen_random_uuid(),
  again_id uuid not null unique default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  due_at timestamptz not null,
  since_at timestamptz not null,
  state text not null default 'due' check (state in ('due', 'built', 'missing', 'failed')),
  tries integer not null default 0,
  built_at timestamptz,
  delivered_at timestamptz,
  retried_at timestamptz,
  escalated_at timestamptz,
  acknowledged_at timestamptz,
  ack_how text check (ack_how is null or ack_how in ('opened', 'marked', 'flag', 'off')),
  paused_at timestamptz,
  pause_why text check (pause_why is null or pause_why in ('missing', 'unread')),
  changes integer,
  issues integer,
  newest bigint[] not null default '{}',
  unique (owner_id, day),
  check ((paused_at is null) = (pause_why is null))
);
create index if not exists owner_digest_open_idx on owner_digest (owner_id) where acknowledged_at is null;

-- Whether the clock is running: one row, stamped by every tick.
create table if not exists jarvis_digest_clock (
  id integer primary key check (id = 1),
  last_tick_at timestamptz,
  ticks bigint not null default 0
);
insert into jarvis_digest_clock (id) values (1) on conflict (id) do nothing;

alter table owner_digest_rule enable row level security;
alter table owner_digest enable row level security;
alter table jarvis_digest_clock enable row level security;
revoke all on table owner_digest_rule, owner_digest, jarvis_digest_clock from public, anon, authenticated;
grant all on table owner_digest_rule, owner_digest, jarvis_digest_clock to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- HELPERS (internal).

-- His zone: the one saved with his own setting, else the one his phone saved (0093). Null when nobody has said: never a guess.
create or replace function jarvis_digest_zone(p_owner uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare z text;
begin
  select r.tz into z from owner_digest_rule r where r.owner_id = p_owner;
  if z is null and to_regclass('public.owner_clock') is not null then
    execute 'select c.timezone from owner_clock c where c.owner_id = $1' into z using p_owner;
  end if;
  if z is null or not exists (select 1 from pg_timezone_names n where n.name = z) then return null; end if;
  return z;
end;
$$;

-- What ran in a stretch of time, as ids and counts. An assistant's own events only: his own are his and need no report.
create or replace function jarvis_digest_build(p_owner uuid, p_since timestamptz, p_until timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'changes', (select count(*) from work_event e where e.owner_id = p_owner and e.created_at > p_since and e.created_at <= p_until and e.actor_display <> 'Dave'),
    'newest', coalesce((select jsonb_agg(x.seq order by x.seq desc) from (
        select e.seq from work_event e where e.owner_id = p_owner and e.created_at > p_since and e.created_at <= p_until and e.actor_display <> 'Dave'
         order by e.seq desc limit (jarvis_digest_limits()->>'changes')::int) x), '[]'::jsonb),
    'issues', (select count(*) from agent_flag f where f.owner_id = p_owner and f.resolved_at is null
                  and f.kind <> 'unacknowledged' and f.kind not like 'send\_%' and f.kind not like 'digest\_%')
            + (select count(*) from work_question q where q.owner_id = p_owner and lower(q.decision_maker) = 'dave' and q.status in ('queued', 'delivered', 'seen'))
            + (select count(*) from work_request r where r.owner_id = p_owner and r.status = 'pending'));
$$;

-- One try at the report: build it, then owe its ping. A build that raises leaves the row missing and paused (K5, "Pause at the due time").
create or replace function jarvis_digest_report(p_digest uuid, p_now timestamptz)
returns text language plpgsql security definer set search_path = public as $$
declare d owner_digest%rowtype; b jsonb;
begin
  select * into d from owner_digest where id = p_digest for update;
  if d.id is null then return null; end if;
  begin
    b := jarvis_digest_build(d.owner_id, d.since_at, d.due_at);
    update owner_digest set state = 'built', built_at = p_now, tries = tries + 1, changes = (b->>'changes')::int, issues = (b->>'issues')::int,
           newest = coalesce((select array_agg(v::bigint) from jsonb_array_elements_text(b->'newest') v), '{}')
     where id = d.id;
    perform owner_ping_owe(d.owner_id, 'digest', d.id);
    return 'built';
  exception when others then
    raise warning 'digest: a report could not be made (%)', sqlstate;
    update owner_digest set state = 'missing', tries = tries + 1, paused_at = coalesce(paused_at, p_now), pause_why = coalesce(pause_why, 'missing')
     where id = d.id;
    return 'missing';
  end;
end;
$$;

-- The one flag: one incident per account, raised again by the same subject (0084), so K4 and K5 are the same Needs You line.
create or replace function jarvis_digest_flag(p_owner uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform jarvis_flag_raise(p_owner, 'digest_unread', 'digest', null, null,
    'The daily report has not been acknowledged or could not be sent. New autonomous runs are paused until the owner opens it.');
end;
$$;

-- His acknowledgment, by any door. Every report of his still open is acknowledged with it, the flag comes down and the pause is over.
create or replace function jarvis_digest_ack(p_owner uuid, p_how text)
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update owner_digest set acknowledged_at = clock_timestamp(), ack_how = p_how where owner_id = p_owner and acknowledged_at is null;
  get diagnostics n = row_count;
  update agent_flag set resolved_at = clock_timestamp(), acknowledged_at = coalesce(acknowledged_at, clock_timestamp())
   where owner_id = p_owner and kind = 'digest_unread' and resolved_at is null;
  return n;
end;
$$;

-- Got It on the flag, from the Hub or Needs You (0084's room_flag_ack), is the same acknowledgment: the flag closes and the pause lifts.
create or replace function jarvis_digest_flag_acked()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update owner_digest set acknowledged_at = clock_timestamp(), ack_how = 'flag' where owner_id = new.owner_id and acknowledged_at is null;
  new.resolved_at := coalesce(new.resolved_at, clock_timestamp());
  return new;
end;
$$;
drop trigger if exists digest_flag_acked on agent_flag;
create trigger digest_flag_acked before update of acknowledged_at on agent_flag for each row
  when (new.kind = 'digest_unread' and new.acknowledged_at is not null and old.acknowledged_at is null and new.resolved_at is null)
  execute function jarvis_digest_flag_acked();

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE WORDS OF ITS PING. Fixed words and counts, read at the moment of sending. What answered before answers for every other kind.
-- 0101 wraps the same function, so three orders are met, and each is in the proof:
--   this file first, or after 0101:      what answers today is set aside as owner_ping_words_before_digest and this one stands on top.
--   0101 run AFTER this file:            0101 sets THIS one aside under its own name and wraps it. The digest is still read through the
--                                        chain, so running this file again rewrites it where it now stands and leaves the top alone.
--   an earlier file run again on top:    its create-or-replace took this one's place. The text now on top is set aside and this goes back.
do $$
declare held text; top_is_ours boolean; body text;
begin
  body := $f$
returns jsonb language plpgsql stable security definer set search_path = public as $w$
declare d owner_digest%rowtype; c int; i int;
begin
  -- The one flag's own alert says what is waiting, in fixed words. Every other kind is answered as before.
  if p_kind = 'trouble' and exists (select 1 from agent_flag f where f.id = p_source and f.owner_id = p_owner and f.kind = 'digest_unread' and f.resolved_at is null) then
    return jsonb_build_object('title', 'Something Needs You', 'body', 'Your Morning Report Is Waiting', 'tag', 'trouble:digest', 'url', '/?open=hub');
  end if;
  if p_kind is distinct from 'digest' then return owner_ping_words_before_digest(p_owner, p_kind, p_source); end if;
  select * into d from owner_digest where (id = p_source or again_id = p_source) and owner_id = p_owner;
  if d.id is null then return jsonb_build_object('code', 'GONE'); end if;
  if d.acknowledged_at is not null then return jsonb_build_object('code', 'SETTLED'); end if;
  c := coalesce(d.changes, 0); i := coalesce(d.issues, 0);
  return jsonb_build_object('title', 'Your Morning Report',
    'body', case when c = 0 and i = 0 then 'Nothing Ran Since the Last Report'
                 else (case c when 0 then 'No Changes' when 1 then '1 Change' else c || ' Changes' end)
                      || (case i when 0 then '' when 1 then ' · 1 Needs You' else ' · ' || i || ' Need You' end) end,
    'tag', 'digest:' || d.day::text, 'url', '/?open=hub');
end;
$w$ $f$;
  select coalesce(position('owner_ping_words_before_digest(' in p.prosrc) > 0, false) into top_is_ours
    from pg_proc p where p.oid = to_regprocedure('public.owner_ping_words(uuid, text, uuid)');
  select p.proname into held from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname like 'owner\_ping\_words\_%' and p.proname <> 'owner_ping_words_before_digest'
     and position('owner_ping_words_before_digest(' in p.prosrc) > 0 limit 1;
  if coalesce(top_is_ours, false) then
    held := 'owner_ping_words';
  elsif held is null then
    if to_regprocedure('public.owner_ping_words_before_digest(uuid, text, uuid)') is not null then
      drop function owner_ping_words_before_digest(uuid, text, uuid);
    end if;
    alter function owner_ping_words(uuid, text, uuid) rename to owner_ping_words_before_digest;
    held := 'owner_ping_words';
  end if;
  execute format('create or replace function %I(p_owner uuid, p_kind text, p_source uuid) %s', held, body);
  execute format('revoke all on function %I(uuid, text, uuid) from public, anon, authenticated, service_role', held);
end $$;

-- Whether the words the worker reads are the ones that know a digest.
create or replace function jarvis_digest_push_live()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'owner\_ping\_words%'
                    and p.proname <> 'owner_ping_words_before_digest' and position('owner_ping_words_before_digest(' in p.prosrc) > 0)
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE CLOCK'S LOOK (service only; ops/digest_cron.sql calls it every minute). `p_now` is the moment it is looking from: the clock by
-- default, and a proof hands in a later one so nothing has to sleep.
create or replace function digest_tick(p_now timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t timestamptz := coalesce(p_now, clock_timestamp()); lim jsonb := jarvis_digest_limits();
        o record; d owner_digest%rowtype; z text; at_l text; dy date; due timestamptz; since timestamptz; did uuid; st text;
        n_made int := 0; n_retried int := 0; n_escalated int := 0; n_paused int := 0; n_delivered int := 0;
begin
  update jarvis_digest_clock set last_tick_at = clock_timestamp(), ticks = ticks + 1 where id = 1;

  -- 1. WHO IS DUE. His local day, his own time. A day's report that is more than six hours late is not sent: tomorrow's is next.
  for o in select c.owner_id, r.at_local from (
             select distinct a.owner_id from agent_connection a where a.status = 'connected'
             union select x.owner_id from owner_digest_rule x) c
             left join owner_digest_rule r on r.owner_id = c.owner_id
            where not coalesce(r.off, false) loop
    begin
      z := jarvis_digest_zone(o.owner_id);
      if z is null then continue; end if;
      at_l := coalesce(o.at_local, lim->>'at');
      dy := (t at time zone z)::date;
      due := (dy + at_l::time) at time zone z;
      if t < due or t >= due + make_interval(hours => (lim->>'late_hours')::int) then continue; end if;
      if exists (select 1 from owner_digest x where x.owner_id = o.owner_id and x.day = dy) then continue; end if;
      select max(x.due_at) into since from owner_digest x where x.owner_id = o.owner_id;
      insert into owner_digest (owner_id, day, due_at, since_at) values (o.owner_id, dy, due, coalesce(since, due - interval '24 hours'))
      on conflict (owner_id, day) do nothing returning id into did;
      if did is null then continue; end if;
      perform jarvis_digest_report(did, t);
      n_made := n_made + 1;
    exception when others then
      raise warning 'digest: an account was passed over (%)', sqlstate;
    end;
  end loop;

  -- 2. K5. What is missing is tried again once, and only after five minutes; still missing, the one flag goes up.
  for d in select * from owner_digest x where x.acknowledged_at is null and x.escalated_at is null and x.due_at > t - interval '2 days'
            order by x.due_at for update skip locked loop
    if d.state = 'missing' then
      if d.tries < 2 and t >= d.due_at + make_interval(secs => (lim->>'retry_seconds')::int) then
        update owner_digest set retried_at = t where id = d.id;
        st := jarvis_digest_report(d.id, t);
        n_retried := n_retried + 1;
        if st = 'built' then
          update owner_digest set paused_at = null, pause_why = null where id = d.id and pause_why = 'missing';
        else
          update owner_digest set state = 'failed', escalated_at = t where id = d.id;
          perform jarvis_digest_flag(d.owner_id);
          n_escalated := n_escalated + 1;
        end if;
      end if;
    elsif d.state = 'built' and d.delivered_at is null then
      -- Where its ping stands: the retry's when there was one. Sent is delivered; skipped is his own setting, or no phone, and is no failure.
      select p.state into st from owner_ping p
       where p.owner_id = d.owner_id and p.kind = 'digest' and p.source_id = case when d.retried_at is null then d.id else d.again_id end;
      if st in ('sent', 'got') then
        update owner_digest set delivered_at = t, paused_at = case when pause_why = 'missing' then null else paused_at end,
               pause_why = case when pause_why = 'missing' then null else pause_why end where id = d.id;
        n_delivered := n_delivered + 1;
      elsif st = 'skipped' then
        update owner_digest set paused_at = null, pause_why = null where id = d.id and pause_why = 'missing';
      elsif d.retried_at is null then
        if t >= d.due_at + make_interval(secs => (lim->>'retry_seconds')::int) then
          update owner_digest set retried_at = t, paused_at = coalesce(paused_at, t), pause_why = coalesce(pause_why, 'missing') where id = d.id;
          perform owner_ping_owe(d.owner_id, 'digest', d.again_id);
          n_retried := n_retried + 1;
        end if;
      elsif t >= d.retried_at + make_interval(secs => (lim->>'retry_seconds')::int) then
        update owner_digest set escalated_at = t where id = d.id;
        perform jarvis_digest_flag(d.owner_id);
        n_escalated := n_escalated + 1;
      end if;
    end if;
  end loop;

  -- 3. K4. Twelve hours with no acknowledgment: new autonomous runs pause and the one flag goes up. Once per report.
  for d in select * from owner_digest x where x.acknowledged_at is null and x.pause_why is distinct from 'unread'
              and t >= x.due_at + make_interval(hours => (lim->>'unread_hours')::int) for update skip locked loop
    update owner_digest set paused_at = coalesce(paused_at, t), pause_why = 'unread' where id = d.id;
    perform jarvis_digest_flag(d.owner_id);
    n_paused := n_paused + 1;
  end loop;

  return jsonb_build_object('made', n_made, 'retried', n_retried, 'escalated', n_escalated, 'paused', n_paused, 'delivered', n_delivered);
end;
$$;

-- THE GATEWAY'S QUESTION, asked beside his tiers before a call that starts work. Service only. True while a report of his stands paused.
create or replace function digest_runs_paused(p_owner uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not jarvis_is_server() then raise exception 'server only' using errcode = '42501'; end if;
  return exists (select 1 from owner_digest d where d.owner_id = p_owner and d.paused_at is not null and d.acknowledged_at is null);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- HIS OWN. Signed in only, and only ever his own rows.

create or replace function jarvis_digest_rule_json(p_owner uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'on', not coalesce((select r.off from owner_digest_rule r where r.owner_id = p_owner), false),
    'at', coalesce((select r.at_local from owner_digest_rule r where r.owner_id = p_owner), jarvis_digest_limits()->>'at'),
    'tz', jarvis_digest_zone(p_owner),
    'live', coalesce((select c.last_tick_at > now() - make_interval(secs => (jarvis_digest_limits()->>'live_seconds')::int) from jarvis_digest_clock c where c.id = 1), false),
    'push', jarvis_digest_push_live());
$$;

-- His setting: on or off, the time, and the zone his phone is in. Off acknowledges what is open, so nothing stays paused behind a switch.
create or replace function digest_set(p_on boolean, p_at text default null, p_tz text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); z text;
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if p_on is null then return jsonb_build_object('ok', false, 'code', 'BAD_CHOICE'); end if;
  if p_at is not null and p_at !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return jsonb_build_object('ok', false, 'code', 'BAD_TIME'); end if;
  if p_tz is not null then
    select n.name into z from pg_timezone_names n where n.name = p_tz and p_tz not like 'posix/%' and p_tz not like 'right/%' and p_tz not in ('localtime', 'posixrules', 'Factory');
    if z is null then return jsonb_build_object('ok', false, 'code', 'BAD_ZONE'); end if;
  end if;
  insert into owner_digest_rule (owner_id, at_local, tz, off) values (me, coalesce(p_at, jarvis_digest_limits()->>'at'), z, not p_on)
  on conflict (owner_id) do update set at_local = coalesce(p_at, owner_digest_rule.at_local), tz = coalesce(z, owner_digest_rule.tz), off = not p_on, updated_at = now();
  if not p_on then perform jarvis_digest_ack(me, 'off'); end if;
  return jsonb_build_object('ok', true, 'rule', jarvis_digest_rule_json(me));
end;
$$;

-- HIS ONE READ. His setting, whether new runs are paused, and the newest report: its three newest changes with their targets (K3), how many
-- more there were, and everything unresolved as it stands NOW, each with the id its one Needs You line goes by. Reading it changes nothing.
create or replace function digest_today()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); d owner_digest%rowtype; rep jsonb; ch jsonb; iss jsonb; n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select * into d from owner_digest where owner_id = me order by day desc limit 1;
  if d.id is not null then
    select count(*) into n from work_event e where e.owner_id = me and e.created_at > d.since_at and e.created_at <= d.due_at and e.actor_display <> 'Dave';
    select coalesce(jsonb_agg(jsonb_build_object('seq', x.seq, 'kind', x.kind, 'summary', x.summary, 'who', x.actor_display, 'at', x.created_at,
             'work_id', x.work_item_id, 'work_title', (select w.title from work_item w where w.id = x.work_item_id and w.owner_id = me)) order by x.seq desc), '[]'::jsonb) into ch
      from (select e.* from work_event e where e.owner_id = me and e.created_at > d.since_at and e.created_at <= d.due_at and e.actor_display <> 'Dave'
             order by e.seq desc limit (jarvis_digest_limits()->>'changes')::int) x;
    select coalesce(jsonb_agg(i.j order by i.at), '[]'::jsonb) into iss from (
      select f.raised_at as at, jsonb_build_object('is', 'flag', 'id', f.id, 'kind', f.kind, 'subject', f.subject, 'work_id', f.work_item_id,
               'who', (select c.display_name from agent_connection c where c.id = f.connection_id), 'raised_at', f.raised_at,
               'acknowledged_at', f.acknowledged_at, 'work_title', (select w.title from work_item w where w.id = f.work_item_id)) as j
        from agent_flag f where f.owner_id = me and f.resolved_at is null
         and f.kind <> 'unacknowledged' and f.kind not like 'send\_%' and f.kind not like 'digest\_%'
      union all
      select q.created_at, jsonb_build_object('is', 'question', 'id', q.id, 'title', q.question)
        from work_question q where q.owner_id = me and lower(q.decision_maker) = 'dave' and q.status in ('queued', 'delivered', 'seen')
      union all
      select r.created_at, jsonb_build_object('is', 'request', 'id', r.id, 'who', r.agent_display,
               'title', coalesce(nullif(btrim(r.payload->>'text'), ''), nullif(btrim(r.payload->>'decision'), ''), nullif(btrim(r.payload->'change'->>'text'), ''), nullif(btrim(r.reason), '')))
        from work_request r where r.owner_id = me and r.status = 'pending') i;
    rep := jsonb_build_object('id', d.id, 'day', d.day, 'due_at', d.due_at, 'since_at', d.since_at, 'state', d.state, 'built_at', d.built_at,
      'delivered_at', d.delivered_at, 'acknowledged_at', d.acknowledged_at, 'paused', d.paused_at is not null and d.acknowledged_at is null,
      'pause_why', case when d.acknowledged_at is null then d.pause_why end,
      'changes', ch, 'more', greatest(0, n - jsonb_array_length(ch)), 'count', n, 'issues', iss);
  end if;
  return jsonb_build_object('ok', true, 'rule', jarvis_digest_rule_json(me), 'report', rep,
    'paused', exists (select 1 from owner_digest x where x.owner_id = me and x.paused_at is not null and x.acknowledged_at is null));
end;
$$;

-- He opened it, or said he has seen it. Every report of his still open goes with it; the flag comes down and the pause is over.
create or replace function digest_ack(p_how text default 'opened')
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if p_how is null or p_how not in ('opened', 'marked') then return jsonb_build_object('ok', false, 'code', 'BAD_CHOICE'); end if;
  n := jarvis_digest_ack(me, p_how);
  return jsonb_build_object('ok', true, 'acknowledged', n);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
revoke all on function jarvis_digest_limits() from public, anon, authenticated;
revoke all on function jarvis_digest_zone(uuid) from public, anon, authenticated, service_role;
revoke all on function jarvis_digest_build(uuid, timestamptz, timestamptz) from public, anon, authenticated, service_role;
revoke all on function jarvis_digest_report(uuid, timestamptz) from public, anon, authenticated, service_role;
revoke all on function jarvis_digest_flag(uuid) from public, anon, authenticated, service_role;
revoke all on function jarvis_digest_ack(uuid, text) from public, anon, authenticated, service_role;
revoke all on function jarvis_digest_flag_acked() from public, anon, authenticated, service_role;
revoke all on function jarvis_digest_push_live() from public, anon, authenticated, service_role;
revoke all on function jarvis_digest_rule_json(uuid) from public, anon, authenticated, service_role;
revoke all on function owner_ping_words_before_digest(uuid, text, uuid) from public, anon, authenticated, service_role;
revoke all on function digest_tick(timestamptz) from public, anon, authenticated;
revoke all on function digest_runs_paused(uuid) from public, anon, authenticated;
revoke all on function digest_set(boolean, text, text) from public, anon, service_role;
revoke all on function digest_today() from public, anon, service_role;
revoke all on function digest_ack(text) from public, anon, service_role;
grant execute on function digest_tick(timestamptz) to service_role;
grant execute on function digest_runs_paused(uuid) to service_role;
grant execute on function digest_set(boolean, text, text) to authenticated;
grant execute on function digest_today() to authenticated;
grant execute on function digest_ack(text) to authenticated;

commit;
