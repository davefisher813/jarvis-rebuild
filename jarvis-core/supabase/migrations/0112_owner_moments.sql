-- 0112: THE INTERRUPT PING WITH THE APP SHUT (builder D, 29 December 2026).
--
-- The four lanes (deliver/lanes.ts, 26 December 2026) said it plainly: an interrupt is in the app only, because "the server does not compute
-- his day". It still does not. His phone does, each time it works out what needs him, and it leaves here the few moments in the next two
-- days at which something with a real clock time would interrupt him: an id, two times and a kind. Never a word of his.
--
-- What this does:
--   owner_moment            one row per moment. kind is question (one of his assistants' questions with a deadline) or clash (two events that
--                           overlap). ref is the thing's own id as the phone knows it. due_at is the thing's clock time; at is when to ping.
--   owner_moments_set()     his own phone's list, signed in. It REPLACES what was there: a moment no longer in the list (answered, moved,
--                           deleted) is taken away before it is sent. A moment already sent is kept, so one moment is one ping.
--   owner_moment_sweep()    the clock's: a moment whose time has come owes ONE ping of a new kind, 'moment', through the ledger every ping
--                           uses (0092): the day's rate, quiet hours (0096), the phone's own receipt. A moment whose thing's own time has
--                           already passed is written off, never sent late.
--   owner_ping_words()      wrapped: a moment's alert says the KIND and nothing else ("A Question Is Due Soon"), because the server holds
--                           nothing else, and its address opens that question or the Needs You page.
-- Nothing here grants anything, and a ping is nobody's approval. Needs 0092. Safe to run twice. The clock is ops/owner_moment_cron.sql.
-- Undo: rollback/0112_owner_moments_down.sql. Proof: tests/ownermoments.sh.

begin;
do $$
begin
  if to_regclass('public.owner_ping') is null or to_regprocedure('public.owner_ping_owe(uuid,text,uuid,timestamptz)') is null
     or to_regprocedure('public.owner_ping_words(uuid,text,uuid)') is null then
    raise exception '0112 stopped, nothing changed. Migration 0092 is not here.';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.owner_ping'::regclass and conname = 'owner_ping_kind_check') then
    raise exception '0112 stopped, nothing changed. owner_ping has no owner_ping_kind_check here.';
  end if;
end $$;

-- The kinds a ping may be: whatever the check holds here, and this one.
do $$
declare def text; kinds text[];
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = 'public.owner_ping'::regclass and conname = 'owner_ping_kind_check';
  select array_agg(m[1] order by n) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') with ordinality as x(m, n);
  if kinds is null or not kinds @> array['message', 'trouble'] then
    raise exception '0112 stopped, nothing changed. The kinds check on owner_ping reads %', def;
  end if;
  if not 'moment' = any (kinds) then
    kinds := kinds || 'moment'::text;
    alter table owner_ping drop constraint owner_ping_kind_check;
    execute format('alter table owner_ping add constraint owner_ping_kind_check check (kind in (%s))',
      (select string_agg(quote_literal(x), ', ' order by n) from unnest(kinds) with ordinality as u(x, n)));
  end if;
end $$;

create or replace function owner_moment_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('most', 50, 'ahead_hours', 48, 'keep_days', 2);
$$;

create table if not exists owner_moment (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('question', 'clash')),
  ref text not null check (ref ~ '^[A-Za-z0-9:+_.-]{1,160}$'),
  due_at timestamptz not null,
  at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  pinged_at timestamptz,
  owed boolean,
  unique (owner_id, kind, ref, due_at),
  check (at <= due_at)
);
create index if not exists owner_moment_due_idx on owner_moment (at) where pinged_at is null;
alter table owner_moment enable row level security;
revoke all on table owner_moment from public, anon, authenticated;
grant all on table owner_moment to service_role;

-- HIS PHONE'S LIST. All of it or none: one entry that does not fit refuses the call and nothing changes.
create or replace function owner_moments_set(p_moments jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); lim jsonb := owner_moment_limits(); kept int; x jsonb;
  kinds text[] := '{}'; refs text[] := '{}'; dues timestamptz[] := '{}'; ats timestamptz[] := '{}'; d timestamptz; a timestamptz;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_moments is null or jsonb_typeof(p_moments) <> 'array' or jsonb_array_length(p_moments) > (lim->>'most')::int then
    return jsonb_build_object('error', 'INVALID_INPUT');
  end if;
  for x in select * from jsonb_array_elements(p_moments) loop
    begin
      d := (x->>'due')::timestamptz; a := (x->>'at')::timestamptz;
    exception when others then
      return jsonb_build_object('error', 'INVALID_INPUT');
    end;
    if jsonb_typeof(x) <> 'object' or x->>'kind' is null or x->>'kind' not in ('question', 'clash')
       or x->>'ref' is null or x->>'ref' !~ '^[A-Za-z0-9:+_.-]{1,160}$' or d is null or a is null or a > d
       or a < now() - interval '1 minute' or a > now() + make_interval(hours => (lim->>'ahead_hours')::int) then
      return jsonb_build_object('error', 'INVALID_INPUT');
    end if;
    kinds := kinds || (x->>'kind'); refs := refs || (x->>'ref'); dues := dues || d; ats := ats || a;
  end loop;
  -- gone from his list and not yet sent: it is not sent
  delete from owner_moment m where m.owner_id = me and m.pinged_at is null
     and not exists (select 1 from unnest(kinds, refs, dues) i(kind, ref, due_at) where i.kind = m.kind and i.ref = m.ref and i.due_at = m.due_at);
  -- long past: the ledger of what was sent is owner_ping's, not this table's
  delete from owner_moment m where m.owner_id = me and m.pinged_at is not null and m.due_at < now() - make_interval(days => (lim->>'keep_days')::int);
  insert into owner_moment (owner_id, kind, ref, due_at, at)
  select distinct on (i.kind, i.ref, i.due_at) me, i.kind, i.ref, i.due_at, i.at
    from unnest(kinds, refs, dues, ats) i(kind, ref, due_at, at) order by i.kind, i.ref, i.due_at, i.at
  on conflict (owner_id, kind, ref, due_at) do update set at = excluded.at where owner_moment.pinged_at is null;
  select count(*) into kept from owner_moment m where m.owner_id = me and m.pinged_at is null;
  return jsonb_build_object('ok', true, 'waiting', kept);
end;
$$;

-- THE CLOCK'S. A moment whose time has come owes one ping; one whose thing has already happened is written off.
create or replace function owner_moment_sweep()
returns integer language plpgsql security definer set search_path = public as $$
declare m owner_moment%rowtype; n int := 0; live boolean;
begin
  for m in select * from owner_moment x where x.pinged_at is null and x.at <= now() order by x.at for update skip locked loop
    live := m.due_at > now();
    if live then
      begin
        perform owner_ping_owe(m.owner_id, 'moment', m.id, null);
        n := n + 1;
      exception when others then
        raise warning 'owner_moment: a ping was not written (%)', sqlstate;
        live := false;
      end;
    end if;
    update owner_moment set pinged_at = clock_timestamp(), owed = live where id = m.id;
  end loop;
  return n;
end;
$$;

-- THE WORDS. The kind and nothing else: nothing else is held. Every other ping's words are whatever they were here.
do $$
begin
  if to_regprocedure('public.owner_ping_words_before_0112(uuid,text,uuid)') is null then
    alter function public.owner_ping_words(uuid, text, uuid) rename to owner_ping_words_before_0112;
  end if;
end $$;
revoke all on function owner_ping_words_before_0112(uuid, text, uuid) from public, anon, authenticated, service_role;
create or replace function owner_ping_words(p_owner uuid, p_kind text, p_source uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m owner_moment%rowtype;
begin
  if p_kind <> 'moment' then return owner_ping_words_before_0112(p_owner, p_kind, p_source); end if;
  select * into m from owner_moment where id = p_source and owner_id = p_owner;
  if m.id is null then return jsonb_build_object('code', 'GONE'); end if;
  if m.due_at <= now() then return jsonb_build_object('code', 'PASSED'); end if;
  return jsonb_build_object(
    'title', case m.kind when 'question' then 'A Question Is Due Soon' else 'Two Events Overlap Soon' end,
    'body', 'Open HAiGEN to See It',
    'tag', 'moment:' || m.id::text,
    'url', case when m.kind = 'question' and m.ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                then '/?open=hub&what=question&id=' || lower(m.ref) else '/?open=needs' end);
end;
$$;

revoke all on function owner_moment_limits() from public, anon, authenticated;
revoke all on function owner_moments_set(jsonb) from public, anon, service_role;
grant execute on function owner_moments_set(jsonb) to authenticated;
revoke all on function owner_moment_sweep() from public, anon, authenticated;
grant execute on function owner_moment_sweep() to service_role;
revoke all on function owner_ping_words(uuid, text, uuid) from public, anon, authenticated, service_role;

commit;
