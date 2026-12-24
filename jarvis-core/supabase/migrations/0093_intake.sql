-- 0093: the intake. An assistant that checks in is handed his day, and says once what it did about each thing in it.
-- Needs 0001, 0044, 0075, 0076, 0078 and 0084. Nothing later: it runs the same with or without 0089 to 0092.
--
-- Dave, 24 December 2026: "when an agent goes into HAiGEN there's a handful of things it automatically does initially, right away" and
-- "I don't see anybody going and looking at the schedule and then bringing it to my attention, ever. Stuff that's sitting idle, like I
-- realized today I have a bunch of reminders I need to clear out".
--
--   1. THE ROWS. intake_rows() hands one assistant his open tasks, his reminders, the events near today, what he is waiting on and what
--      waits on him. A whitelist of fields, never the record. Private areas are left out. Notes, goals, projects, money and health are
--      not in it. What repeats when, and what clashes, is worked out by the app's own code from these rows, not here.
--   2. THE ANSWERS. A finding is a record and its revision. One assistant answers it (intake_answer), and a second one on the same
--      revision is told who has it, so four assistants never raise one thing four times. Looking lapses after 30 minutes, later lapses
--      at its time, not mine and unavailable hold nobody, and a record that changed is a new finding.
--   3. HIS DIGEST. intake_digest() is what was raised to him, each assistant's own lines, and the switch below. Dismissing a line puts
--      it out of view and does nothing to the record.
--   4. HIS SWITCH. Seeing his day is a power each person gives each of their assistants (intake_grant: free or never). This file gives
--      it to nobody: after it, every assistant of every account reads never. Dave, 24 December 2026: "how much power the app and the
--      agents have is the USER'S setting", and "I don't want to fucking decide that for people." His own assistants get it by his
--      order, one account at a time, from ops/intake_day_on.sql.
--   5. HIS CLOCK. owner_clock holds his own time zone. A default UTC is never handed over as his.
--
-- Unavailable is never shown as empty: a refusal comes back as the refusal, a switch that is off as blocked, a cut list says more.
-- Nothing here deletes, completes, sends, or widens a permission. No function below writes to item or to any work table.
-- Safe to run twice. Edits no earlier migration and replaces no earlier function. It writes no row anywhere.
-- Rollback: rollback/0093_intake_down.sql. Proof: tests/intake.sh. Record: docs/catalog/AGENT-INTAKE-SQL.md.

begin;

do $$
declare missing text;
begin
  select string_agg(n, ', ') into missing
    from (select t as n from unnest(array['item', 'agent_connection', 'agent_checkin', 'work_question', 'work_request', 'agent_flag']) t
           where to_regclass('public.' || t) is null
          union all
          select 'auth.users' where to_regclass('auth.users') is null
          union all
          select f from unnest(array['jarvis_hub_agent(uuid,uuid,text)', 'jarvis_hub_policy(uuid,uuid)']) f
           where to_regprocedure('public.' || f) is null) m;
  if missing is not null then
    raise exception '0093 stopped, nothing changed. Missing here: %. It needs 0001, 0044, 0075, 0076, 0078 and 0084.', missing;
  end if;
  -- every column the functions below read, asked for now: a function body is not checked until it runs
  select string_agg(v.t || '.' || v.c, ', ') into missing
    from (values ('item', 'id'), ('item', 'owner_id'), ('item', 'entity_type'), ('item', 'data'), ('item', 'updated_at'),
                 ('agent_connection', 'id'), ('agent_connection', 'owner_id'), ('agent_connection', 'display_name'), ('agent_connection', 'status'),
                 ('agent_checkin', 'connection_id'), ('agent_checkin', 'owner_id'), ('agent_checkin', 'timezone'),
                 ('work_question', 'owner_id'), ('work_question', 'decision_maker'), ('work_question', 'status'), ('work_question', 'question'),
                 ('work_question', 'created_at'),
                 ('work_request', 'owner_id'), ('work_request', 'status'), ('work_request', 'payload'), ('work_request', 'reason'),
                 ('work_request', 'agent_display'), ('work_request', 'created_at'),
                 ('agent_flag', 'owner_id'), ('agent_flag', 'kind'), ('agent_flag', 'raised_at'), ('agent_flag', 'resolved_at')) v(t, c)
   where not exists (select 1 from pg_attribute a where a.attrelid = to_regclass('public.' || v.t) and a.attname = v.c and not a.attisdropped);
  if missing is not null then
    raise exception '0093 stopped, nothing changed. These columns are not as the migrations wrote them: %.', missing;
  end if;
end $$;

-- The numbers, in one place.
create or replace function intake_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('items', 1500, 'title_chars', 160, 'reason_chars', 200, 'rev_chars', 128, 'looking_minutes', 30, 'later_days', 30,
    'section_lines', 6, 'line_chars', 160, 'digest', 50);
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE FOUR TABLES. Service only: no browser role reads or writes them. His app goes through the functions below.

-- His own time zone, in his word.
create table if not exists owner_clock (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null check (length(timezone) between 1 and 64),
  updated_at timestamptz not null default now()
);

-- One assistant's own lines for his digest. At most six, each one line.
create table if not exists intake_section (
  connection_id uuid primary key,
  owner_id uuid not null,
  lines text[] not null default '{}' check (cardinality(lines) <= 6),
  updated_at timestamptz,
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);

-- One row per finding: the last answer given for that record. The key is the kind and the record's id; a clash names two records.
create table if not exists intake_finding (
  owner_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (
    key ~ '^(task|reminder|event|waiting|question|request|flag):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or key ~ '^clash:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\+[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  rev text not null check (rev ~ '^[!-~]{1,128}$'),
  connection_id uuid,
  by_name text not null check (length(by_name) between 1 and 120),
  disposition text not null check (disposition in ('looking', 'raised', 'handled', 'not_mine', 'later', 'no_action', 'unavailable')),
  reason text check (reason is null or (length(reason) between 1 and 200 and reason !~ '[\n\r]')),
  until timestamptz,
  answered_at timestamptz not null default now(),
  expires_at timestamptz,
  seen_at timestamptz,
  dismissed_at timestamptz,
  primary key (owner_id, key),
  check ((disposition = 'looking') = (expires_at is not null)),
  check ((disposition = 'later') = (until is not null))
);
create index if not exists intake_finding_raised_idx on intake_finding (owner_id, answered_at) where disposition = 'raised' and dismissed_at is null;

-- THE SWITCH, per assistant. No row reads never, and this file writes no row: his level is never the default for other people
-- (Dave, 24 December 2026: "I don't want to fucking decide that for people."). A person turns it on for an assistant themselves
-- (intake_grant_set). Dave's own are turned on once, by his order, with ops/intake_day_on.sql.
create table if not exists intake_grant (
  connection_id uuid primary key,
  owner_id uuid not null,
  day text not null check (day in ('free', 'never')),
  set_at timestamptz not null default now(),
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);

alter table owner_clock enable row level security;
alter table intake_section enable row level security;
alter table intake_finding enable row level security;
alter table intake_grant enable row level security;
revoke all on table owner_clock, intake_section, intake_finding, intake_grant from public, anon, authenticated;
grant all on table owner_clock, intake_section, intake_finding, intake_grant to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- SMALL PARTS. Internal: nobody is granted these.

-- One line of words: every run of spaces, line breaks and control characters is one space. Empty reads null.
create or replace function intake_clean(p text)
returns text language sql immutable as $$
  select nullif(btrim(regexp_replace(coalesce(p, ''), '[\s\u0001-\u001f\u007f\u0085\u2028\u2029]+', ' ', 'g')), '');
$$;

create or replace function intake_short(p text, p_max integer)
returns text language sql immutable as $$
  select nullif(rtrim(left(intake_clean(p), p_max)), '');
$$;

-- A day written YYYY-MM-DD, or null. It cannot raise: a date that is not one is skipped by whoever asked.
create or replace function intake_date(p text)
returns date language plpgsql immutable as $$
begin
  if p is null or p !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null; end if;
  return p::date;
exception when others then
  return null;
end;
$$;

-- The row's revision: its updated_at, in microseconds, as text. It moves when the record does, and only then.
create or replace function intake_rev(p timestamptz)
returns text language sql immutable as $$
  select (extract(epoch from p) * 1000000)::bigint::text;
$$;

-- Whether a record names a private area by its own links: category, extraCategories, categoryIds, tags.
create or replace function intake_private(d jsonb, priv text[])
returns boolean language sql immutable as $$
  select cardinality(priv) > 0 and (
    coalesce(lower(d->>'category') = any(priv), false)
    or exists (select 1 from unnest(array['extraCategories', 'categoryIds', 'tags']) k,
                 lateral jsonb_array_elements_text(case jsonb_typeof(d->k) when 'array' then d->k when 'string' then jsonb_build_array(d->k) else '[]'::jsonb end) v
                where lower(v) = any(priv)));
$$;

-- The named keys of an object and nothing else. A key that is not there is not made up.
create or replace function intake_pick(d jsonb, p_keys text[])
returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) = 'object'
    then coalesce((select jsonb_object_agg(k, d->k) from unnest(p_keys) k where d ? k), '{}'::jsonb)
    else '{}'::jsonb end;
$$;

-- THE WHITELIST. What of a record an assistant is handed. Anything not named here never leaves.
create or replace function intake_data(p_type text, d jsonb)
returns jsonb language sql immutable as $$
  select case p_type
    when 'task' then
      intake_pick(d, array['text', 'due', 'recurrence', 'lastDone', 'category', 'projectId', 'priority', 'slips'])
      || case when jsonb_typeof(d->'blockedBy'->'since') = 'string'
              then jsonb_build_object('blockedBy', jsonb_build_object('since', d->'blockedBy'->'since')) else '{}'::jsonb end
    when 'reminder' then
      intake_pick(d, array['text', 'category', 'done'])
      || jsonb_build_object('reminder', intake_pick(d->'reminder', array['time', 'days', 'lastDone', 'snoozedTo', 'snoozeDate', 'scheduleKind',
           'startDate', 'repeat', 'paused', 'skippedDates', 'movedTimes', 'extraDates', 'tz']))
    when 'event' then
      intake_pick(d, array['title', 'date', 'start', 'end', 'category', 'recurrence', 'until', 'days', 'interval', 'exdates', 'location',
        'travelMin', 'bufferMin', 'zone'])
    when 'waiting' then
      intake_pick(d, array['title', 'waitingFor', 'counterpartyDisplay', 'startedAt', 'followUpOn'])
    else '{}'::jsonb end;
$$;

-- Whether an answer still stands. Looking lapses at its time and later at its own; every other answer stands. One place, on purpose.
create or replace function intake_live(p_disposition text, p_expires timestamptz, p_until timestamptz)
returns boolean language sql stable as $$
  select case p_disposition
    when 'looking' then coalesce(p_expires > now(), false)
    when 'later' then coalesce(p_until > now(), false)
    else true end;
$$;

-- Whether an answer keeps another assistant off the finding. Not mine and unavailable stand as answers and hold nobody: the first says
-- it is somebody else's, the second that it could not be checked, and either way another assistant must be able to take it.
create or replace function intake_holds(p_disposition text, p_expires timestamptz, p_until timestamptz)
returns boolean language sql stable as $$
  select p_disposition not in ('not_mine', 'unavailable') and intake_live(p_disposition, p_expires, p_until);
$$;

-- His switch for one assistant. No row reads never.
create or replace function intake_day_of(p_owner uuid, p_connection uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select g.day from intake_grant g where g.connection_id = p_connection and g.owner_id = p_owner), 'never');
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE GATEWAY'S THREE. Service only.

-- His day, for one assistant. Reads only. The checks come first and in this order: the connection and the admin switch (0074, 0078),
-- his read tier, his switch for the day.
--   items    open tasks (never a bill), every reminder, repeating events not yet over, one-off events from yesterday to two days out,
--            and what he is waiting on. Newest change first, 1500 at most, and more says when it was cut.
--   waiting  what waits on HIM: open questions, requests for his OK, and trouble (the same three rules as 0092).
--   answers  every answer that still stands, whoever gave it.
-- Days are counted on the server's UTC date, a day wide on each side, so his own today is inside it wherever he is.
create or replace function intake_rows(p_owner uuid, p_connection uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a jsonb; lim jsonb := intake_limits(); cap int := (lim->>'items')::int; tc int := (lim->>'title_chars')::int;
        today date := (now() at time zone 'UTC')::date; tz text; tz_from text;
        priv text[] := '{}'; proj text[] := '{}'; evs text[] := '{}'; items jsonb; more boolean; waiting jsonb; answers jsonb; section jsonb;
begin
  a := jarvis_hub_agent(p_owner, p_connection, null);
  if a ? 'error' then return a; end if;
  if coalesce(jarvis_hub_policy(p_owner, p_connection)->>'read', 'never') <> 'free' then return jsonb_build_object('blocked', 'read'); end if;
  if intake_day_of(p_owner, p_connection) <> 'free' then return jsonb_build_object('blocked', 'day'); end if;

  -- his own zone first; an assistant's only when he set one for it; a default UTC is nobody's word
  select c.timezone into tz from owner_clock c where c.owner_id = p_owner;
  if tz is not null then
    tz_from := 'owner';
  else
    select k.timezone into tz from agent_checkin k where k.connection_id = p_connection and k.owner_id = p_owner and k.timezone <> 'UTC';
    if tz is not null then tz_from := 'assistant'; end if;
  end if;

  -- private areas, then the projects in them, then the events in them or on those projects
  select coalesce(array_agg(i.id::text), '{}') into priv from item i
   where i.owner_id = p_owner and i.entity_type = 'category' and i.data->>'private' = 'true';
  if cardinality(priv) > 0 then
    select coalesce(array_agg(i.id::text), '{}') into proj from item i
     where i.owner_id = p_owner and i.entity_type = 'project' and intake_private(i.data, priv);
    select coalesce(array_agg(i.id::text), '{}') into evs from item i
     where i.owner_id = p_owner and i.entity_type = 'event'
       and (intake_private(i.data, priv) or coalesce(lower(i.data->>'projectId') = any(proj), false));
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'type', x.type, 'rev', intake_rev(x.updated_at), 'updated_at', x.updated_at,
             'data', intake_data(x.type, x.data)) order by x.updated_at desc, x.id) filter (where x.rn <= cap), '[]'::jsonb),
         count(*) > cap
    into items, more
    from (
      select i.id, i.updated_at, i.data,
             case when i.entity_type = 'task' and jsonb_typeof(i.data->'reminder') = 'object' then 'reminder' else i.entity_type end as type,
             row_number() over (order by i.updated_at desc, i.id) as rn
        from item i
       where i.owner_id = p_owner
         and (   (i.entity_type = 'task'
                  -- a bill is money and is never in it; a reminder comes whatever done says; any other task only while it is open
                  and coalesce(jsonb_typeof(i.data->'bill'), 'null') = 'null'
                  and (jsonb_typeof(i.data->'reminder') = 'object' or i.data->>'done' is distinct from 'true'))
              or (i.entity_type = 'event'
                  and case when coalesce(i.data->>'recurrence', 'none') <> 'none'
                           then coalesce(intake_date(i.data->>'until') >= today - 1, true)
                           else coalesce(intake_date(i.data->>'date') between today - 1 and today + 2, false) end)
              or (i.entity_type = 'waiting' and coalesce(i.data->>'status', 'open') = 'open'))
         and not intake_private(i.data, priv)
         and not coalesce(i.entity_type in ('task', 'event') and lower(i.data->>'projectId') = any(proj), false)
         and not coalesce(i.entity_type = 'task' and lower(i.data->>'eventId') = any(evs), false)
       order by i.updated_at desc, i.id
       limit cap + 1) x;

  select coalesce(jsonb_agg(jsonb_build_object('key', w.kind || ':' || w.id, 'kind', w.kind, 'rev', intake_rev(w.at), 'at', w.at,
             'title', w.title) order by w.at, w.id), '[]'::jsonb)
    into waiting
    from (
      select 'question' as kind, q.id, q.created_at as at, intake_short(q.question, tc) as title
        from work_question q
       where q.owner_id = p_owner and lower(q.decision_maker) = 'dave' and q.status in ('queued', 'delivered', 'seen')
      union all
      select 'request', r.id, r.created_at,
             coalesce(intake_short(r.payload->>'text', tc), intake_short(r.payload->>'decision', tc), intake_short(r.payload->'change'->>'text', tc),
                      intake_short(r.reason, tc), intake_short(r.agent_display, tc))
        from work_request r
       where r.owner_id = p_owner and r.status = 'pending'
      union all
      select 'flag', f.id, f.raised_at, f.kind
        from agent_flag f
       where f.owner_id = p_owner and f.resolved_at is null and f.kind <> 'unacknowledged' and f.kind not like 'send\_%') w;

  select coalesce(jsonb_agg(jsonb_build_object('key', f.key, 'rev', f.rev, 'disposition', f.disposition, 'by', f.by_name,
             'mine', coalesce(f.connection_id = p_connection, false), 'until', f.until, 'expires_at', f.expires_at,
             'answered_at', f.answered_at) order by f.answered_at, f.key), '[]'::jsonb)
    into answers
    from intake_finding f
   where f.owner_id = p_owner and intake_live(f.disposition, f.expires_at, f.until);

  select coalesce(to_jsonb(s.lines), '[]'::jsonb) into section from intake_section s where s.connection_id = p_connection and s.owner_id = p_owner;

  return jsonb_build_object('version', 1, 'as_of', now(), 'timezone', tz, 'zone_from', tz_from, 'items', items, 'more', more,
    'waiting', waiting, 'answers', answers, 'section', coalesce(section, '[]'::jsonb));
end;
$$;

-- One assistant's answer for one finding. One at a time per finding: whoever is first on a revision has it, and the next is told who.
-- The assistant that has it may change its own answer. Not mine and unavailable leave it open to the others. A new revision is a new
-- finding and always replaces. It writes intake_finding and nothing else: no answer, handled included, touches the record.
create or replace function intake_answer(p_owner uuid, p_connection uuid, p_key text, p_rev text, p_disposition text,
                                         p_reason text default null, p_until timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a jsonb; lim jsonb := intake_limits(); f intake_finding%rowtype; had boolean; fresh boolean; same boolean; why text; till timestamptz; lease timestamptz;
begin
  a := jarvis_hub_agent(p_owner, p_connection, null);
  if a ? 'error' then return a; end if;
  if coalesce(jarvis_hub_policy(p_owner, p_connection)->>'read', 'never') <> 'free' or intake_day_of(p_owner, p_connection) <> 'free' then
    return jsonb_build_object('error', 'POLICY_NEVER');
  end if;
  if p_key is null
     or (p_key !~ '^(task|reminder|event|waiting|question|request|flag):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         and p_key !~ '^clash:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\+[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'key');
  end if;
  if p_rev is null or p_rev !~ '^[!-~]+$' or length(p_rev) > (lim->>'rev_chars')::int then
    return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'rev');
  end if;
  if p_disposition is null or p_disposition not in ('looking', 'raised', 'handled', 'not_mine', 'later', 'no_action', 'unavailable') then
    return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'disposition');
  end if;
  why := intake_clean(p_reason);
  if length(why) > (lim->>'reason_chars')::int or (why is null and p_disposition in ('no_action', 'unavailable')) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'reason');
  end if;
  if p_disposition = 'later' then
    if p_until is null or p_until <= now() or p_until > now() + make_interval(days => (lim->>'later_days')::int) then
      return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'until');
    end if;
    till := p_until;
  elsif p_disposition = 'looking' then
    lease := now() + make_interval(mins => (lim->>'looking_minutes')::int);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('intake:' || p_owner::text || ':' || p_key, 0));
  select * into f from intake_finding where owner_id = p_owner and key = p_key for update;
  had := found;
  if had and f.rev = p_rev and f.connection_id is distinct from p_connection and intake_holds(f.disposition, f.expires_at, f.until) then
    return jsonb_build_object('ok', false, 'held_by', f.by_name, 'disposition', f.disposition);
  end if;
  fresh := not had or f.rev <> p_rev;
  -- the same answer sent again keeps its first time, and puts back nothing he dismissed
  same := not fresh and f.connection_id is not distinct from p_connection and f.disposition = p_disposition;
  insert into intake_finding as t (owner_id, key, rev, connection_id, by_name, disposition, reason, until, answered_at, expires_at)
  values (p_owner, p_key, p_rev, p_connection, a->>'display_name', p_disposition, why, till, now(), lease)
  on conflict (owner_id, key) do update
     set rev = excluded.rev, connection_id = excluded.connection_id, by_name = excluded.by_name, disposition = excluded.disposition,
         reason = excluded.reason, until = excluded.until, expires_at = excluded.expires_at,
         answered_at = case when same then t.answered_at else excluded.answered_at end,
         seen_at = case when fresh or (excluded.disposition = 'raised' and t.disposition <> 'raised') then null else t.seen_at end,
         dismissed_at = case when fresh or (excluded.disposition = 'raised' and t.disposition <> 'raised') then null else t.dismissed_at end;
  return jsonb_build_object('ok', true, 'key', p_key, 'disposition', p_disposition);
end;
$$;

-- An assistant's own lines for his digest. The whole list is replaced. It reads nothing of his, so his switch for the day does not stop it.
create or replace function intake_section_set(p_owner uuid, p_connection uuid, p_lines text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare a jsonb; lim jsonb := intake_limits(); clean text[] := '{}'; l text; t text;
begin
  a := jarvis_hub_agent(p_owner, p_connection, null);
  if a ? 'error' then return a; end if;
  if p_lines is null or coalesce(array_ndims(p_lines), 1) <> 1 or cardinality(p_lines) > (lim->>'section_lines')::int then
    return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'lines');
  end if;
  foreach l in array p_lines loop
    t := btrim(coalesce(l, ''), E' \t');
    if t = '' or length(t) > (lim->>'line_chars')::int or t ~ '[\u0001-\u001f\u007f\u0085\u2028\u2029]' then
      return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'line');
    end if;
    clean := clean || t;
  end loop;
  insert into intake_section (connection_id, owner_id, lines, updated_at) values (p_connection, p_owner, clean, now())
  on conflict (connection_id) do update set lines = excluded.lines, updated_at = excluded.updated_at;
  return jsonb_build_object('ok', true, 'lines', cardinality(clean));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- HIS OWN. Signed in only, and only ever his own rows.

-- His time zone, as his device names it. A name the server does not know is refused, and nothing is guessed in its place.
create or replace function owner_clock_set(p_timezone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED'); end if;
  if p_timezone is null or length(p_timezone) not between 1 and 64 or p_timezone like 'posix/%' or p_timezone like 'right/%'
     or p_timezone in ('localtime', 'posixrules', 'Factory')
     or not exists (select 1 from pg_timezone_names z where z.name = p_timezone) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_PAYLOAD');
  end if;
  insert into owner_clock (owner_id, timezone, updated_at) values (me, p_timezone, now())
  on conflict (owner_id) do update set timezone = excluded.timezone, updated_at = excluded.updated_at;
  return jsonb_build_object('ok', true);
end;
$$;

-- His switch for one of his assistants: free hands it his day, never does not.
create or replace function intake_grant_set(p_connection uuid, p_day text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED'); end if;
  if p_connection is null or p_day is null or p_day not in ('free', 'never') then return jsonb_build_object('ok', false, 'error', 'INVALID_PAYLOAD'); end if;
  if not exists (select 1 from agent_connection c where c.id = p_connection and c.owner_id = me and c.status <> 'revoked') then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  insert into intake_grant (connection_id, owner_id, day, set_at) values (p_connection, me, p_day, now())
  on conflict (connection_id) do update set day = excluded.day, set_at = excluded.set_at;
  return jsonb_build_object('ok', true, 'day', p_day);
end;
$$;

-- HIS ONE READ. What was raised to him and not dismissed, oldest first; each assistant's own lines; his switch per assistant.
-- It marks nothing. An assistant he has removed is not in it.
create or replace function intake_digest()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); cap int := (intake_limits()->>'digest')::int; raised jsonb; more boolean;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('key', x.key, 'rev', x.rev, 'by', x.by_name, 'reason', x.reason, 'at', x.answered_at)
             order by x.answered_at, x.key) filter (where x.rn <= cap), '[]'::jsonb), count(*) > cap
    into raised, more
    from (select f.key, f.rev, f.by_name, f.reason, f.answered_at, row_number() over (order by f.answered_at, f.key) as rn
            from intake_finding f
           where f.owner_id = me and f.disposition = 'raised' and f.dismissed_at is null
           order by f.answered_at, f.key limit cap + 1) x;
  return jsonb_build_object('raised', raised, 'more', more,
    'sections', coalesce((select jsonb_agg(jsonb_build_object('connection', c.id, 'name', c.display_name, 'lines', to_jsonb(s.lines))
                                   order by c.display_name, c.id)
                            from intake_section s join agent_connection c on c.id = s.connection_id and c.owner_id = s.owner_id
                           where s.owner_id = me and c.status <> 'revoked' and cardinality(s.lines) > 0), '[]'::jsonb),
    'grants', coalesce((select jsonb_agg(jsonb_build_object('connection', c.id, 'name', c.display_name, 'day', coalesce(g.day, 'never'))
                                 order by c.display_name, c.id)
                          from agent_connection c left join intake_grant g on g.connection_id = c.id and g.owner_id = c.owner_id
                         where c.owner_id = me and c.status <> 'revoked'), '[]'::jsonb));
end;
$$;

-- Out of his view, and that is all: the record is not touched and nothing is completed. With the revision he was shown, a line that
-- has changed since is left up. A new revision, or an answer that becomes raised again, brings it back (intake_answer).
create or replace function intake_digest_dismiss(p_key text, p_rev text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED'); end if;
  update intake_finding set dismissed_at = coalesce(dismissed_at, now())
   where owner_id = me and key = p_key and disposition = 'raised' and (p_rev is null or rev = p_rev);
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
revoke all on function intake_limits() from public, anon, authenticated, service_role;
revoke all on function intake_clean(text) from public, anon, authenticated, service_role;
revoke all on function intake_short(text, integer) from public, anon, authenticated, service_role;
revoke all on function intake_date(text) from public, anon, authenticated, service_role;
revoke all on function intake_rev(timestamptz) from public, anon, authenticated, service_role;
revoke all on function intake_private(jsonb, text[]) from public, anon, authenticated, service_role;
revoke all on function intake_pick(jsonb, text[]) from public, anon, authenticated, service_role;
revoke all on function intake_data(text, jsonb) from public, anon, authenticated, service_role;
revoke all on function intake_live(text, timestamptz, timestamptz) from public, anon, authenticated, service_role;
revoke all on function intake_holds(text, timestamptz, timestamptz) from public, anon, authenticated, service_role;
revoke all on function intake_day_of(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function intake_rows(uuid, uuid) from public, anon, authenticated;
revoke all on function intake_answer(uuid, uuid, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function intake_section_set(uuid, uuid, text[]) from public, anon, authenticated;
revoke all on function owner_clock_set(text) from public, anon, service_role;
revoke all on function intake_grant_set(uuid, text) from public, anon, service_role;
revoke all on function intake_digest() from public, anon, service_role;
revoke all on function intake_digest_dismiss(text, text) from public, anon, service_role;
grant execute on function intake_rows(uuid, uuid) to service_role;
grant execute on function intake_answer(uuid, uuid, text, text, text, text, timestamptz) to service_role;
grant execute on function intake_section_set(uuid, uuid, text[]) to service_role;
grant execute on function owner_clock_set(text) to authenticated;
grant execute on function intake_grant_set(uuid, text) to authenticated;
grant execute on function intake_digest() to authenticated;
grant execute on function intake_digest_dismiss(text, text) to authenticated;

commit;
