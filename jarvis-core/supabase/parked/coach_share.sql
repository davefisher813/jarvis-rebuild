-- PARKED. NOT A MIGRATION. DO NOT RUN THIS ON ANY DATABASE (2 January 2027).
--
-- It was written as 0118, "coach and client, live", and proven on a throwaway Postgres (parked/coachshare.sh). It is kept out of
-- migrations/ on purpose, with no number, because it crosses a settled pick and only Dave can change one:
--   CLAUDE.md, "Real work": "The coach desk is a file he sends himself (his picks M085 to M089). Stop Sharing stops the next send; never
--   promise to pull back a file already sent. No account sync."
--   TEN-OF-TEN.md, item 24: "His desk (picks M085 to M089) is a file he sends himself, by consent given first: 'Nothing is sent until
--   you share a signed session yourself.' That stands."
-- This file is account sync: it joins an athlete's account to a coach's on the server, holds the athlete's shared training there for
-- the coach to read at any time, and takes it back off the server when sharing stops. Each of those three is what the pick says no to.
-- No screen, route or code in the app reads or calls anything in here. If he says yes in his own words, it gets the next free number,
-- its prerequisite check, and its screens, in that order; until then it is a drawing.
--
-- His picks, as the catalog holds them: M089 "Client sharing": `Show sample coach view > Consent > Start`. M081 "Share selected records":
-- `Choose entries > Preview > Confirm`. fine:75 "Coach disconnect": `Revoke future access and show receipt`. fine:95 "Shared records":
-- `Show viewers on each record`. M085 "Coach program builder": `Prescribing plus client history > Review > Send`. M088 "Correct a signed
-- record": `Open record > Amend > Sign new version`.
--
-- Until now the coach desk was a file he sends himself: Stop Sharing stopped the next send and a file already sent stayed with the coach.
-- This is the same content, between two real accounts, where stopping IS the end of access.
--
-- What it is:
--   1. coach_share: ONE ROW THE ATHLETE OWNS, naming the coach as the athlete's own plan names them and exactly what is shared (scope).
--      It begins as an invitation: a code made here, shown once, kept only as its hash, good for 48 hours and for one use. A signed-in
--      coach who enters it becomes that row's coach. Nobody is ever a coach by any other road, and never of their own training.
--   2. coach_share_item: what the athlete's phone has published into that share (a plan, a signed session), by the athlete's own tap.
--      Workout notes never go in: an item that carries a note is refused here, whatever the app sent.
--   3. THE COACH READS THROUGH ROW SECURITY, READ ONLY, ONLY THEIR OWN SHARES, ONLY WHILE ACTIVE. No function hands a coach anything the
--      policies would not. A coach cannot write an item, a share or an answer.
--   4. coach_share_stop: access ends in that statement, and what was published is deleted from the server (the athlete's own copy is on
--      the athlete's phone). The row stays, stopped, as the receipt of who had access and from when to when.
--   5. coach_share_suggestion: the one thing a coach can send. It waits for the athlete, who approves or declines on their own phone;
--      nothing here changes a record of the athlete's.
--
-- What it does not do. It moves no record: the athlete's training stays where it was and what is shared is a copy the athlete put there.
-- It grants no assistant anything. It does not read areas: whether Health is private is asked on the phone, before the athlete confirms.
-- Needs only auth.users. Safe to run twice. Undo: parked/coach_share_down.sql. Proof: parked/coachshare.sh.
--
-- The app draws no live option and the file way is exactly as it was, whether or not this is ever run.

begin;

create table if not exists coach_share (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references auth.users (id) on delete cascade,
  coach_id uuid references auth.users (id) on delete set null,
  athlete_name text not null check (length(btrim(athlete_name)) between 1 and 120),
  coach_name text not null check (length(btrim(coach_name)) between 1 and 120),
  scope jsonb not null default '{}'::jsonb check (jsonb_typeof(scope) = 'object' and pg_column_size(scope) < 4000),
  code_hash text,
  code_expires_at timestamptz,
  created_at timestamptz not null default now(),
  since timestamptz,
  stopped_at timestamptz,
  stopped_by uuid,
  check (coach_id is null or coach_id <> athlete_id)
);
create unique index if not exists coach_share_one_open on coach_share (athlete_id, lower(btrim(athlete_name)), lower(btrim(coach_name))) where stopped_at is null;
create unique index if not exists coach_share_code on coach_share (code_hash) where code_hash is not null;
create index if not exists coach_share_coach on coach_share (coach_id) where stopped_at is null;

create table if not exists coach_share_item (
  share_id uuid not null references coach_share (id) on delete cascade,
  kind text not null check (kind in ('plan', 'session', 'past_plan')),
  item_id text not null check (length(item_id) between 1 and 200),
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (share_id, kind, item_id)
);

create table if not exists coach_share_suggestion (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references coach_share (id) on delete cascade,
  athlete_id uuid not null,
  coach_id uuid not null,
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  state text not null default 'waiting' check (state in ('waiting', 'approved', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists coach_share_suggestion_share on coach_share_suggestion (share_id, state);

-- Wrong codes, counted, so a code cannot be found by trying. Ten an hour for each account.
create table if not exists coach_share_try (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists coach_share_try_user on coach_share_try (user_id, at);

alter table coach_share enable row level security;
alter table coach_share_item enable row level security;
alter table coach_share_suggestion enable row level security;
alter table coach_share_try enable row level security;

-- READ ONLY, FOR BOTH. Every write goes through a function below. A table made in public is handed to anon and authenticated whole by
-- the project's defaults, so what they may not do is taken away by name.
revoke all on coach_share, coach_share_item, coach_share_suggestion, coach_share_try from anon, authenticated;
grant select on coach_share, coach_share_item, coach_share_suggestion to authenticated;
-- The code's hash is nobody's to read, the athlete's included: it is compared here and nowhere else.
revoke select on coach_share from authenticated;
grant select (id, athlete_id, coach_id, athlete_name, coach_name, scope, code_expires_at, created_at, since, stopped_at, stopped_by) on coach_share to authenticated;

drop policy if exists "athlete reads own shares" on coach_share;
create policy "athlete reads own shares" on coach_share for select to authenticated using (athlete_id = auth.uid());
drop policy if exists "coach reads active shares" on coach_share;
create policy "coach reads active shares" on coach_share for select to authenticated
  using (coach_id = auth.uid() and since is not null and stopped_at is null);

drop policy if exists "athlete reads own items" on coach_share_item;
create policy "athlete reads own items" on coach_share_item for select to authenticated
  using (exists (select 1 from coach_share s where s.id = coach_share_item.share_id and s.athlete_id = auth.uid()));
drop policy if exists "coach reads active items" on coach_share_item;
create policy "coach reads active items" on coach_share_item for select to authenticated
  using (exists (select 1 from coach_share s where s.id = coach_share_item.share_id and s.coach_id = auth.uid() and s.since is not null and s.stopped_at is null));

drop policy if exists "athlete reads own suggestions" on coach_share_suggestion;
create policy "athlete reads own suggestions" on coach_share_suggestion for select to authenticated using (athlete_id = auth.uid());
drop policy if exists "coach reads own suggestions while active" on coach_share_suggestion;
create policy "coach reads own suggestions while active" on coach_share_suggestion for select to authenticated
  using (coach_id = auth.uid() and exists (select 1 from coach_share s where s.id = coach_share_suggestion.share_id and s.coach_id = auth.uid() and s.since is not null and s.stopped_at is null));

-- The code a person reads out and types: no I, no O, no 0 and no 1.
create or replace function coach_share_new_code() returns text
language plpgsql volatile
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  raw bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  -- Bytes 6 and 8 of a v4 uuid carry its fixed bits; they are left out.
  picks constant int[] := array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14];
  out text := '';
  i int;
begin
  foreach i in array picks loop
    out := out || substr(alphabet, 1 + (get_byte(raw, i) % 32), 1);
  end loop;
  return out;
end;
$$;

create or replace function coach_share_code_hash(p_code text) returns text
language sql immutable
set search_path = public
as $$
  select encode(sha256(convert_to(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex');
$$;

-- A NOTE NEVER GOES IN. His workout notes are his words; the app does not send them, and this refuses them if anything ever does.
create or replace function coach_share_carries_note(p_body jsonb) returns boolean
language sql immutable
set search_path = public
as $$
  select jsonb_path_exists(p_body, '$.**.note') or jsonb_path_exists(p_body, '$.**.notes');
$$;

-- THE ATHLETE INVITES. One open share for a coach by name; asking again while nobody has taken it makes a new code and ends the old one.
create or replace function coach_share_invite(p_athlete_name text, p_coach_name text, p_scope jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s coach_share%rowtype;
  had boolean;
  code text;
  ends timestamptz := now() + interval '48 hours';
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if length(btrim(coalesce(p_athlete_name, ''))) not between 1 and 120 or length(btrim(coalesce(p_coach_name, ''))) not between 1 and 120
     or p_scope is null or jsonb_typeof(p_scope) <> 'object' or pg_column_size(p_scope) >= 4000 then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  select * into s from coach_share where athlete_id = me and stopped_at is null
    and lower(btrim(athlete_name)) = lower(btrim(p_athlete_name)) and lower(btrim(coach_name)) = lower(btrim(p_coach_name)) for update;
  had := found;
  if had and s.coach_id is not null then
    return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'already shared', 'share_id', s.id);
  end if;
  if not had and (select count(*) from coach_share where athlete_id = me and stopped_at is null) >= 20 then
    return jsonb_build_object('error', 'RATE_LIMITED');
  end if;
  code := coach_share_new_code();
  if had then
    -- A coach whose account is gone leaves the row with nobody on it: it is an invitation again.
    update coach_share set code_hash = coach_share_code_hash(code), code_expires_at = ends, scope = p_scope, since = null where id = s.id;
  else
    insert into coach_share (athlete_id, athlete_name, coach_name, scope, code_hash, code_expires_at)
      values (me, btrim(p_athlete_name), btrim(p_coach_name), p_scope, coach_share_code_hash(code), ends)
      returning * into s;
  end if;
  return jsonb_build_object('share_id', s.id, 'code', code, 'expires_at', ends);
end;
$$;

-- THE COACH ACCEPTS, signed in, with the code. One use: the hash is gone the moment it is taken.
create or replace function coach_share_accept(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s coach_share%rowtype;
  h text := coach_share_code_hash(p_code);
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if (select count(*) from coach_share_try where user_id = me and at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('error', 'RATE_LIMITED');
  end if;
  select * into s from coach_share where code_hash = h and stopped_at is null and coach_id is null for update;
  if not found or s.code_expires_at is null or s.code_expires_at <= now() then
    insert into coach_share_try (user_id) values (me);
    delete from coach_share_try where at < now() - interval '1 day';
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  -- Nobody coaches themselves: the code is for the other person.
  if s.athlete_id = me then return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'own code'); end if;
  update coach_share set coach_id = me, since = now(), code_hash = null, code_expires_at = null where id = s.id returning * into s;
  return jsonb_build_object('share_id', s.id, 'athlete_name', s.athlete_name, 'coach_name', s.coach_name, 'since', s.since);
end;
$$;

-- THE ATHLETE PUBLISHES, AND TAKES BACK. Items are {kind, id, body}; removals are {kind, id}. All or nothing.
create or replace function coach_share_put(p_share uuid, p_items jsonb default '[]'::jsonb, p_remove jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s coach_share%rowtype;
  it jsonb;
  n int;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  select * into s from coach_share where id = p_share and athlete_id = me for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if s.stopped_at is not null then return jsonb_build_object('error', 'CONNECTION_REVOKED'); end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_remove, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 200 then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    if jsonb_typeof(it) <> 'object' or coalesce(it ->> 'kind', '') not in ('plan', 'session', 'past_plan')
       or length(coalesce(it ->> 'id', '')) not between 1 and 200 or jsonb_typeof(it -> 'body') is distinct from 'object'
       or pg_column_size(it -> 'body') > 200000 then
      return jsonb_build_object('error', 'INVALID_PAYLOAD');
    end if;
    if coach_share_carries_note(it -> 'body') then
      return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'notes are never shared');
    end if;
  end loop;
  for it in select * from jsonb_array_elements(coalesce(p_remove, '[]'::jsonb)) loop
    delete from coach_share_item where share_id = s.id and kind = it ->> 'kind' and item_id = it ->> 'id';
  end loop;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    insert into coach_share_item (share_id, kind, item_id, body) values (s.id, it ->> 'kind', it ->> 'id', it -> 'body')
      on conflict (share_id, kind, item_id) do update set body = excluded.body, updated_at = now();
  end loop;
  select count(*) into n from coach_share_item where share_id = s.id;
  if n > 600 then raise exception 'coach_share_put: too many items'; end if;
  return jsonb_build_object('share_id', s.id, 'items', n);
end;
$$;

-- STOP. Either of the two can end it. Access is over when this returns, and what was published is gone from here.
create or replace function coach_share_stop(p_share uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s coach_share%rowtype;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  select * into s from coach_share where id = p_share and (athlete_id = me or coach_id = me) for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if s.stopped_at is null then
    update coach_share set stopped_at = now(), stopped_by = me, code_hash = null, code_expires_at = null where id = s.id returning * into s;
    delete from coach_share_item where share_id = s.id;
    update coach_share_suggestion set state = 'withdrawn', answered_at = now() where share_id = s.id and state = 'waiting';
  end if;
  return jsonb_build_object('share_id', s.id, 'coach_name', s.coach_name, 'athlete_name', s.athlete_name, 'since', s.since, 'stopped_at', s.stopped_at,
    'had_coach', s.since is not null);
end;
$$;

-- THE COACH SUGGESTS. The only thing a coach can send. It changes nothing: it waits.
create or replace function coach_share_suggest(p_share uuid, p_body jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s coach_share%rowtype;
  made uuid;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  select * into s from coach_share where id = p_share and coach_id = me and since is not null for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if s.stopped_at is not null then return jsonb_build_object('error', 'CONNECTION_REVOKED'); end if;
  if p_body is null or jsonb_typeof(p_body) <> 'object' or pg_column_size(p_body) > 200000 or coach_share_carries_note(p_body) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  if (select count(*) from coach_share_suggestion where share_id = s.id and state = 'waiting') >= 20 then
    return jsonb_build_object('error', 'RATE_LIMITED');
  end if;
  insert into coach_share_suggestion (share_id, athlete_id, coach_id, body) values (s.id, s.athlete_id, me, p_body) returning id into made;
  return jsonb_build_object('id', made, 'state', 'waiting');
end;
$$;

-- THE ATHLETE ANSWERS. Approved or declined is the record of the answer; the change itself is made on the athlete's phone, by them.
create or replace function coach_share_answer(p_suggestion uuid, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  g coach_share_suggestion%rowtype;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_answer is null or p_answer not in ('approved', 'declined') then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into g from coach_share_suggestion where id = p_suggestion and athlete_id = me for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if g.state <> 'waiting' then return jsonb_build_object('id', g.id, 'state', g.state, 'already', true); end if;
  update coach_share_suggestion set state = p_answer, answered_at = now() where id = g.id;
  return jsonb_build_object('id', g.id, 'state', p_answer, 'already', false);
end;
$$;

-- WHAT EACH SIDE READS. These run as the caller, so row security above is the only thing that decides what comes back.
create or replace function coach_share_mine() returns jsonb
language sql stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'shares', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'athlete_name', s.athlete_name, 'coach_name', s.coach_name, 'scope', s.scope,
        'state', case when s.stopped_at is not null or (s.since is not null and s.coach_id is null) then 'stopped' when s.since is not null then 'active' else 'invited' end,
        'created_at', s.created_at, 'since', s.since, 'stopped_at', s.stopped_at, 'code_expires_at', s.code_expires_at,
        'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'id', i.item_id, 'updated_at', i.updated_at) order by i.kind, i.item_id)
                           from coach_share_item i where i.share_id = s.id), '[]'::jsonb))
        order by s.created_at desc)
      from coach_share s where s.athlete_id = auth.uid() and (s.stopped_at is null or s.stopped_at > now() - interval '30 days')), '[]'::jsonb),
    'suggestions', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'share_id', g.share_id, 'body', g.body, 'state', g.state, 'created_at', g.created_at) order by g.created_at)
      from coach_share_suggestion g where g.athlete_id = auth.uid() and g.state = 'waiting'), '[]'::jsonb));
$$;

create or replace function coach_share_athletes() returns jsonb
language sql stable
security invoker
set search_path = public
as $$
  select coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'athlete_name', s.athlete_name, 'coach_name', s.coach_name, 'since', s.since, 'scope', s.scope,
      'items', (select count(*) from coach_share_item i where i.share_id = s.id),
      'updated_at', (select max(i.updated_at) from coach_share_item i where i.share_id = s.id))
      order by s.since desc)
    from coach_share s where s.coach_id = auth.uid() and s.since is not null and s.stopped_at is null), '[]'::jsonb);
$$;

create or replace function coach_share_view(p_share uuid) returns jsonb
language sql stable
security invoker
set search_path = public
as $$
  select case when s.id is null then jsonb_build_object('error', 'NOT_FOUND') else jsonb_build_object(
      'id', s.id, 'athlete_name', s.athlete_name, 'coach_name', s.coach_name, 'since', s.since, 'scope', s.scope,
      'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'id', i.item_id, 'body', i.body, 'updated_at', i.updated_at) order by i.kind, i.updated_at desc)
                         from coach_share_item i where i.share_id = s.id), '[]'::jsonb),
      'suggestions', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'state', g.state, 'created_at', g.created_at, 'answered_at', g.answered_at, 'body', g.body) order by g.created_at desc)
                         from coach_share_suggestion g where g.share_id = s.id and g.coach_id = auth.uid()), '[]'::jsonb)) end
  from (select 1) one left join coach_share s on s.id = p_share and s.coach_id = auth.uid() and s.since is not null and s.stopped_at is null;
$$;

revoke all on function coach_share_new_code() from public, anon, authenticated;
revoke all on function coach_share_code_hash(text) from public, anon, authenticated;
revoke all on function coach_share_carries_note(jsonb) from public, anon, authenticated;
revoke all on function coach_share_invite(text, text, jsonb) from public, anon;
revoke all on function coach_share_accept(text) from public, anon;
revoke all on function coach_share_put(uuid, jsonb, jsonb) from public, anon;
revoke all on function coach_share_stop(uuid) from public, anon;
revoke all on function coach_share_suggest(uuid, jsonb) from public, anon;
revoke all on function coach_share_answer(uuid, text) from public, anon;
revoke all on function coach_share_mine() from public, anon;
revoke all on function coach_share_athletes() from public, anon;
revoke all on function coach_share_view(uuid) from public, anon;
grant execute on function coach_share_invite(text, text, jsonb), coach_share_accept(text), coach_share_put(uuid, jsonb, jsonb), coach_share_stop(uuid),
  coach_share_suggest(uuid, jsonb), coach_share_answer(uuid, text), coach_share_mine(), coach_share_athletes(), coach_share_view(uuid) to authenticated;

commit;
