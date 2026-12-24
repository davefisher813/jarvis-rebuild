-- 0096: his quiet hours hold his phone's ping (10/10 item 21, 24 December 2026).
--
-- Astra's item 21: "Interrupt only for action that cannot wait until the next briefing. Honor quiet hours and an explicit urgent bypass."
-- His quiet hours are a setting he already has (Settings, Notifications), and until now only the alerts the phone schedules for itself
-- read it. The ping the server sends when an assistant writes to him, asks, requests or flags trouble (0092) did not: it rang at 3 AM.
--
-- What this adds, and nothing else:
--   owner_ping_rule         one row per person: when his quiet hours are, in which time zone, and which kinds ring anyway. No row, no
--                           quiet hours. It holds no word of his.
--   owner_ping_rule_set()   his own rule, set by the app from his setting. Signed in, his own row only.
--   owner_ping_quiet()      whether a ping of that kind is held for that person now.
--   owner_ping_take()       0092's, wrapped and not rewritten (as 0086 wrapped the checkpoint): a ping that is held is settled as
--                           skipped with the code QUIET before 0092's own take runs. It is not sent later: the thing it was about is on
--                           Needs You when he next opens the app, which is the next briefing. The ledger says QUIET, so a held ping is
--                           never read as one that failed or one that arrived.
-- A test ping (his own tap on Send a Test) is never held.
--
-- If 0092 is run again after this, its text puts the unwrapped take back and quiet hours stop being read. owner_ping_rule_set answers
-- "live": false then, and running this file again puts the wrap back.
-- Needs 0092. Safe to run twice. No row of his is rewritten.
begin;

do $$
begin
  if to_regclass('public.owner_ping') is null or to_regprocedure('public.owner_ping_take(integer)') is null then
    raise exception '0096 stopped, nothing changed. It needs 0092.';
  end if;
end $$;

create table if not exists owner_ping_rule (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  quiet_from time not null,
  quiet_to time not null,
  tz text not null,
  bypass text[] not null default '{}' check (bypass <@ array['message', 'question', 'request', 'trouble']),
  updated_at timestamptz not null default now(),
  check (quiet_from <> quiet_to)
);
alter table owner_ping_rule enable row level security;
revoke all on table owner_ping_rule from public, anon, authenticated;
grant all on table owner_ping_rule to service_role;

-- Whether 0092's take is the wrapped one.
create or replace function owner_ping_quiet_live()
returns boolean language sql stable security definer set search_path = public as $$
  select to_regprocedure('public.owner_ping_take_0092(integer)') is not null
     and position('owner_ping_quiet(' in pg_get_functiondef('public.owner_ping_take(integer)'::regprocedure)) > 0
$$;

-- His own rule. A null start or end turns quiet hours off. Times are his clock's, "HH:MM"; the zone is the one his phone is in.
create or replace function owner_ping_rule_set(p_from text, p_to text, p_tz text, p_bypass text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); z text; b text[];
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN'); end if;
  if p_from is null or p_to is null then
    delete from owner_ping_rule where owner_id = me;
    return jsonb_build_object('ok', true, 'quiet', false, 'live', owner_ping_quiet_live());
  end if;
  if p_from !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_to !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_from = p_to then
    return jsonb_build_object('ok', false, 'code', 'BAD_TIME');
  end if;
  select n.name into z from pg_timezone_names n where n.name = p_tz;
  if z is null then return jsonb_build_object('ok', false, 'code', 'BAD_ZONE'); end if;
  select coalesce(array_agg(distinct k order by k), '{}') into b from unnest(coalesce(p_bypass, '{}')) k where k in ('message', 'question', 'request', 'trouble');
  insert into owner_ping_rule (owner_id, quiet_from, quiet_to, tz, bypass) values (me, p_from::time, p_to::time, z, b)
    on conflict (owner_id) do update set quiet_from = excluded.quiet_from, quiet_to = excluded.quiet_to, tz = excluded.tz, bypass = excluded.bypass, updated_at = now();
  return jsonb_build_object('ok', true, 'quiet', true, 'from', p_from, 'to', p_to, 'tz', z, 'bypass', to_jsonb(b), 'live', owner_ping_quiet_live());
end;
$$;

-- Held now? Hours that run past midnight (22:00 to 07:00) are one stretch. The end is not held: at 07:00 it rings.
create or replace function owner_ping_quiet(p_owner uuid, p_kind text, p_at timestamptz default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when r.quiet_from < r.quiet_to then c.lt >= r.quiet_from and c.lt < r.quiet_to
                else c.lt >= r.quiet_from or c.lt < r.quiet_to end
      from owner_ping_rule r, lateral (select (coalesce(p_at, now()) at time zone r.tz)::time as lt) c
     where r.owner_id = p_owner and p_kind <> 'test' and not (p_kind = any (r.bypass))), false)
$$;

do $$
begin
  if to_regprocedure('public.owner_ping_take_0092(integer)') is null then
    alter function owner_ping_take(integer) rename to owner_ping_take_0092;
  elsif position('owner_ping_quiet(' in pg_get_functiondef('public.owner_ping_take(integer)'::regprocedure)) = 0 then
    -- 0092 was run again after this: its take is the newer text. It becomes the one that is wrapped.
    drop function owner_ping_take_0092(integer);
    alter function owner_ping_take(integer) rename to owner_ping_take_0092;
  end if;
end $$;

create or replace function owner_ping_take(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update owner_ping p set state = 'skipped', code = 'QUIET' where p.state = 'due' and owner_ping_quiet(p.owner_id, p.kind);
  return owner_ping_take_0092(p_limit);
end;
$$;

revoke all on function owner_ping_take(integer) from public, anon, authenticated;
revoke all on function owner_ping_take_0092(integer) from public, anon, authenticated;
revoke all on function owner_ping_quiet(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function owner_ping_quiet_live() from public, anon, authenticated;
revoke all on function owner_ping_rule_set(text, text, text, text[]) from public, anon, service_role;
grant execute on function owner_ping_take(integer) to service_role;
grant execute on function owner_ping_take_0092(integer) to service_role;
grant execute on function owner_ping_quiet(uuid, text, timestamptz) to service_role;
grant execute on function owner_ping_quiet_live() to service_role;
grant execute on function owner_ping_rule_set(text, text, text, text[]) to authenticated;

commit;
