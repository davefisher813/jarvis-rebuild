-- 0099: which of the server's pings buzz his phone, by kind (Settings B, "When It Interrupts You"; Dave, 25 December 2026: "Build B").
--
-- His page offers Buzz or Quiet for each of the four things the server pings him about: a message to him, a question for him, a request
-- waiting on his OK, and trouble. Until now every one of them rang.
--
-- What this adds, and nothing else:
--   owner_ping_kind         one row per person per kind he has set to quiet. No row, it buzzes, which is today. It holds no word of his.
--   owner_ping_kind_set()   his own choice, set by the app. Signed in, his own rows only.
--   owner_ping_kinds()      his own choices, and whether the sender is reading them. The page draws nothing until this says live.
--   owner_ping_take()       0096's, with one line more: a due ping of a quiet kind is settled as skipped with the code KIND before 0092's own
--                           take runs. It is not sent later: the thing it was about is on Needs You. A test ping always rings.
--
-- If 0096 is run again after this, its text puts its own take back and these choices stop being read. owner_ping_kinds answers "live": false
-- then, the page stops offering them, and running this file again puts the line back.
-- Needs 0092 and 0096. Safe to run twice. No row of his is rewritten, and nothing here reads agent_hub_overview or any Room table.
begin;

do $$
begin
  if to_regclass('public.owner_ping') is null or to_regprocedure('public.owner_ping_take_0092(integer)') is null
     or to_regprocedure('public.owner_ping_quiet(uuid, text, timestamptz)') is null then
    raise exception '0099 stopped, nothing changed. It needs 0092 and 0096.';
  end if;
end $$;

create table if not exists owner_ping_kind (
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('message', 'question', 'request', 'trouble')),
  updated_at timestamptz not null default now(),
  primary key (owner_id, kind)
);
alter table owner_ping_kind enable row level security;
revoke all on table owner_ping_kind from public, anon, authenticated;
grant all on table owner_ping_kind to service_role;

-- Whether the take the worker calls is the one that reads his choices.
create or replace function owner_ping_kind_live()
returns boolean language sql stable security definer set search_path = public as $$
  select position('owner_ping_kind ' in pg_get_functiondef('public.owner_ping_take(integer)'::regprocedure)) > 0
$$;

create or replace function owner_ping_kind_set(p_kind text, p_how text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN'); end if;
  if p_kind is null or p_kind not in ('message', 'question', 'request', 'trouble') then return jsonb_build_object('ok', false, 'code', 'BAD_KIND'); end if;
  if p_how is null or p_how not in ('buzz', 'quiet') then return jsonb_build_object('ok', false, 'code', 'BAD_CHOICE'); end if;
  if p_how = 'quiet' then
    insert into owner_ping_kind (owner_id, kind) values (me, p_kind) on conflict (owner_id, kind) do nothing;
  else
    delete from owner_ping_kind where owner_id = me and kind = p_kind;
  end if;
  return jsonb_build_object('ok', true, 'kind', p_kind, 'how', p_how, 'live', owner_ping_kind_live());
end;
$$;

create or replace function owner_ping_kinds()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN'); end if;
  return jsonb_build_object('ok', true, 'live', owner_ping_kind_live(), 'kinds', (
    select jsonb_object_agg(k, case when exists (select 1 from owner_ping_kind o where o.owner_id = me and o.kind = k) then 'quiet' else 'buzz' end)
      from unnest(array['message', 'question', 'request', 'trouble']) k));
end;
$$;

create or replace function owner_ping_take(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update owner_ping p set state = 'skipped', code = 'KIND' where p.state = 'due'
     and exists (select 1 from owner_ping_kind o where o.owner_id = p.owner_id and o.kind = p.kind);
  update owner_ping p set state = 'skipped', code = 'QUIET' where p.state = 'due' and owner_ping_quiet(p.owner_id, p.kind);
  return owner_ping_take_0092(p_limit);
end;
$$;

revoke all on function owner_ping_take(integer) from public, anon, authenticated;
grant execute on function owner_ping_take(integer) to service_role;
revoke all on function owner_ping_kind_live() from public, anon, authenticated;
grant execute on function owner_ping_kind_live() to service_role;
revoke all on function owner_ping_kind_set(text, text) from public, anon, service_role;
revoke all on function owner_ping_kinds() from public, anon, service_role;
grant execute on function owner_ping_kind_set(text, text) to authenticated;
grant execute on function owner_ping_kinds() to authenticated;

commit;
