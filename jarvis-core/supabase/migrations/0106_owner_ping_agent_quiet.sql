-- 0106: one assistant can be quiet in the Room (Dave through Alfred, 26 December 2026, line 17 of his list: "Mute a conversation").
--
-- 0099 lets him quiet a KIND of ping. This lets him quiet ONE ASSISTANT: a message that assistant writes to him still arrives in the Room
-- and still counts as unread, and his phone is not buzzed for it. On an iPhone a push that arrives must show, so the phone cannot be the
-- one to hold it back: the sender is, and the sender is the server.
--
-- What this adds, and nothing else:
--   owner_ping_agent_quiet      one row per person per assistant he has set to quiet. No row, it buzzes, which is today. It holds no word.
--   owner_ping_agent_set()      his own choice, set by the app. Signed in, his own assistants only.
--   owner_ping_agents()         the assistants he has quieted, and whether the sender is reading them. The app offers nothing until live.
--   owner_ping_take()           0099's, with one line more: a due MESSAGE ping whose message was written by a quieted assistant is settled
--                               as skipped with the code MUTED before the rest runs. It is not sent later: the message is in the Room.
--
-- Only a message is held. A question that assistant asks him, a request waiting on his OK and trouble still ring: those need him.
-- If 0096 or 0099 is run again after this, its text puts its own take back and this list stops being read. owner_ping_agents answers
-- "live": false then, the app stops offering the switch, and running this file again puts the line back.
-- Needs 0092, 0096 and 0099. It does not need 0107. Safe to run twice. No row of his is rewritten and no Room table is written.
-- Rollback: rollback/0106_owner_ping_agent_quiet_down.sql. Proof: tests/pingmute.sh.
begin;

do $$
begin
  if to_regclass('public.owner_ping') is null or to_regclass('public.owner_ping_kind') is null
     or to_regprocedure('public.owner_ping_take_0092(integer)') is null
     or to_regprocedure('public.owner_ping_quiet(uuid, text, timestamptz)') is null then
    raise exception '0106 stopped, nothing changed. It needs 0092, 0096 and 0099.';
  end if;
end $$;

create table if not exists owner_ping_agent_quiet (
  owner_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid not null references agent_connection (id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (owner_id, connection_id)
);
alter table owner_ping_agent_quiet enable row level security;
revoke all on table owner_ping_agent_quiet from public, anon, authenticated;
grant all on table owner_ping_agent_quiet to service_role;

-- Whether the take the worker calls is the one that reads his list.
create or replace function owner_ping_agent_live()
returns boolean language sql stable security definer set search_path = public as $$
  select position('owner_ping_agent_quiet ' in pg_get_functiondef('public.owner_ping_take(integer)'::regprocedure)) > 0
$$;

create or replace function owner_ping_agent_set(p_connection uuid, p_how text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN'); end if;
  if p_how is null or p_how not in ('buzz', 'quiet') then return jsonb_build_object('ok', false, 'code', 'BAD_CHOICE'); end if;
  if p_connection is null or not exists (select 1 from agent_connection c where c.id = p_connection and c.owner_id = me) then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;
  if p_how = 'quiet' then
    insert into owner_ping_agent_quiet (owner_id, connection_id) values (me, p_connection) on conflict (owner_id, connection_id) do nothing;
  else
    delete from owner_ping_agent_quiet where owner_id = me and connection_id = p_connection;
  end if;
  return jsonb_build_object('ok', true, 'connection', p_connection, 'how', p_how, 'live', owner_ping_agent_live());
end;
$$;

create or replace function owner_ping_agents()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN'); end if;
  return jsonb_build_object('ok', true, 'live', owner_ping_agent_live(), 'quiet', coalesce((
    select jsonb_agg(o.connection_id order by o.updated_at) from owner_ping_agent_quiet o where o.owner_id = me), '[]'::jsonb));
end;
$$;

create or replace function owner_ping_take(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update owner_ping p set state = 'skipped', code = 'MUTED' where p.state = 'due' and p.kind = 'message'
     and exists (select 1 from agent_room_message m join owner_ping_agent_quiet o on o.owner_id = m.owner_id and o.connection_id = m.author_connection
                  where m.id = p.source_id and m.owner_id = p.owner_id);
  update owner_ping p set state = 'skipped', code = 'KIND' where p.state = 'due'
     and exists (select 1 from owner_ping_kind o where o.owner_id = p.owner_id and o.kind = p.kind);
  update owner_ping p set state = 'skipped', code = 'QUIET' where p.state = 'due' and owner_ping_quiet(p.owner_id, p.kind);
  return owner_ping_take_0092(p_limit);
end;
$$;

revoke all on function owner_ping_take(integer) from public, anon, authenticated;
grant execute on function owner_ping_take(integer) to service_role;
revoke all on function owner_ping_agent_live() from public, anon, authenticated;
grant execute on function owner_ping_agent_live() to service_role;
revoke all on function owner_ping_agent_set(uuid, text) from public, anon, service_role;
revoke all on function owner_ping_agents() from public, anon, service_role;
grant execute on function owner_ping_agent_set(uuid, text) to authenticated;
grant execute on function owner_ping_agents() to authenticated;

commit;
