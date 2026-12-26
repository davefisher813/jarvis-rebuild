-- 0101: A WAKE HELD BACK SHOWS ITSELF (P1, 26 December 2026; finding 3 of the review of 0097, docs/catalog/REVIEW-PR221-2026-12-26.md).
--
-- Dave, 24 December 2026, on the ping system: "a failure shows itself." And 0097 made every message of his to everyone knock every cold
-- door at once, so the day's ceiling (24 knocks for the whole account, his loop limit of 22 December) is reached sooner. Past it nothing was
-- sent and nothing said so: sixteen messages with two doors, 24 knocks, then silence and no flag (proven in the review).
--
-- What this does, and all it does:
--   1. jarvis_knock_owed(p_per_day) is 0097's own rule, word for word, with the day's ceiling as its one argument. jarvis_knock_due() asks it
--      with the real ceiling, so who is knocked, when and how often is exactly as 0097 left it. tests/wakeheld.sh compares the two texts.
--   2. room_knock_held_watch(): for an account at the ceiling, asks the same rule with no ceiling. If a wake would have gone, ONE flag is
--      raised (knock_held_back), once a day at most. It closes by itself when a wake is free again. It counts nobody twice and sends nothing.
--   3. The 5 second clock already calls room_knock_sweep(); that is wrapped, not edited, so no ops script changes.
--   4. His phone's ping for it says what it is (owner_ping_words, wrapped, not edited).
-- The ceiling itself does not move: 24 a day is his limit, and raising it is his word. Nothing here grants an assistant anything.
-- Needs 0084 (flags), 0089, 0092 and 0097. Safe to run twice. Undo: rollback/0101_wake_held_back_down.sql.
begin;
do $$
declare missing text;
begin
  select string_agg(f, ', ') into missing from unnest(array[
      'jarvis_knock_due()', 'jarvis_knock_limits()', 'jarvis_knock_root(uuid)', 'jarvis_flag_raise(uuid,text,text,uuid,uuid,text)',
      'owner_ping_words(uuid,text,uuid)']) f
   where to_regprocedure('public.' || f) is null;
  if missing is not null then raise exception '0101 stopped, nothing changed. Missing here: %. It needs 0084, 0089, 0092 and 0097.', missing; end if;
  if to_regprocedure('public.room_knock_sweep()') is null and to_regprocedure('public.room_knock_sweep_0089()') is null then
    raise exception '0101 stopped, nothing changed. No room_knock_sweep() here. It needs 0089.';
  end if;
  -- 0097 is the rule this carries. Without it here, this would bring 0097's rule in by the back door.
  if to_regprocedure('public.jarvis_knock_owed(integer)') is null
     and position('holding_until' in pg_get_functiondef('public.jarvis_knock_due()'::regprocedure)) = 0 then
    raise exception '0101 stopped, nothing changed. jarvis_knock_due() here is not 0097''s. Apply 0097 first.';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check') then
    raise exception '0101 stopped, nothing changed. agent_flag has no agent_flag_kind_check here.';
  end if;
end $$;

-- The kinds a flag may be: whatever the check holds here, and this one. The check is read, never assumed (as 0091 did).
do $$
declare def text; kinds text[];
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check';
  select array_agg(m[1] order by n) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') with ordinality as x(m, n);
  if kinds is null or not kinds @> array['unacknowledged', 'knock_no_answer'] then
    raise exception '0101 stopped, nothing changed. The kinds check on agent_flag reads %', def;
  end if;
  if not 'knock_held_back' = any (kinds) then
    kinds := kinds || 'knock_held_back'::text;
    alter table agent_flag drop constraint agent_flag_kind_check;
    execute format('alter table agent_flag add constraint agent_flag_kind_check check (kind in (%s))',
      (select string_agg(quote_literal(x), ', ' order by n) from unnest(kinds) with ordinality as u(x, n)));
  end if;
end $$;

-- 0097's rule, with the day's ceiling as its argument. Not one other character differs (tests/wakeheld.sh holds that).
create or replace function jarvis_knock_owed(p_per_day integer)
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text)
language sql stable security definer set search_path = public as $$
  with lim as (select jarvis_knock_limits() l),
  owed as (
    select d.owner_id, d.connection_id, d.kind, d.address, d.key_name, m.id message_id, m.created_at, jarvis_knock_root(m.id) root_id
      from agent_knock_door d
      join agent_connection c on c.id = d.connection_id and c.status = 'connected'
      cross join lim
      join agent_room_message m on m.owner_id = d.owner_id
       and m.created_at > now() - make_interval(mins => (l->>'fresh_minutes')::int) and m.created_at > d.created_at
       and (m.created_at < now() - make_interval(secs => (l->>'grace_seconds')::int)
         -- An otherwise-eligible post to a cold connection is due immediately. A live hold gets grace to ACK.
         or (not exists (select 1 from agent_seat s
              where s.owner_id = d.owner_id and s.connection_id = d.connection_id
                and s.holding_until > clock_timestamp()
                and (m.to_seat is null or s.seat in (d.answers_for, d.seat)))))
       and (m.author_connection is distinct from d.connection_id
         or (m.to_seat = d.answers_for and coalesce(m.author_seat, '') not in (d.answers_for, d.seat)))
       and (m.to_seat is null or m.to_seat = d.answers_for)
       and (d.kind <> 'wake_email' or m.to_connection = d.connection_id
         or (m.author_kind = 'user' and m.to_kind = 'everyone'))
       and ((m.author_kind = 'user' and (m.to_kind = 'everyone' or m.to_connection = d.connection_id))
         or (m.author_kind = 'agent' and m.to_connection = d.connection_id and m.purpose in ('question', 'assignment')))
     where d.enabled
       -- somebody on that connection has it, or has answered since
       and not exists (select 1 from agent_room_message p where p.owner_id = d.owner_id and p.author_connection = d.connection_id
                        and (m.to_seat is null or coalesce(p.author_seat, '') in (d.answers_for, d.seat))
                        and p.created_at > m.created_at and (p.reply_to = m.id or m.to_kind = 'agent'))
       and (not exists (select 1 from agent_room_delivery v where v.message_id = m.id and v.connection_id = d.connection_id and v.acked_at is not null
                         and (m.to_seat is null or v.seat in (d.answers_for, d.seat)))
         or (m.to_connection = d.connection_id and m.created_at < now() - make_interval(secs => (l->>'reply_seconds')::int)))
       -- one knock per message; an explicit refusal is tried once more
       and not exists (select 1 from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id
                        and (k.state <> 'refused' or k.settled_at > now() - make_interval(secs => (l->>'retry_seconds')::int)))
       and (select count(*) from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id and k.state = 'refused') < 2
       -- one open knock per assistant
       and not exists (select 1 from agent_knock k where k.connection_id = d.connection_id
                        and ((k.state in ('asked', 'accepted', 'unclear')) or (k.state = 'arrived' and k.arrived_at > now() - make_interval(secs => (l->>'awake_seconds')::int))))
       and (select count(*) from agent_knock k where k.owner_id = d.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused') < p_per_day)
  select distinct on (o.connection_id) o.owner_id, o.connection_id, o.message_id, o.root_id, o.created_at, o.kind, o.address, o.key_name
    from owed o join agent_room_message r on r.id = o.root_id cross join lim
   where (select count(*) from agent_knock k where k.root_id = o.root_id and k.state <> 'refused')
         < case when r.author_kind = 'user' then (l->>'per_user_root')::int else (l->>'per_agent_root')::int end
   order by o.connection_id, o.created_at;
$$;
revoke all on function jarvis_knock_owed(integer) from public, anon, authenticated, service_role;

create or replace function jarvis_knock_due()
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text)
language sql stable security definer set search_path = public as $$
  select * from jarvis_knock_owed((jarvis_knock_limits()->>'per_day')::int);
$$;
revoke all on function jarvis_knock_due() from public, anon, authenticated;

-- THE WATCH. One flag per account per day, only when a wake really was held back, closed when a wake is free again.
create or replace function room_knock_held_watch()
returns integer language plpgsql security definer set search_path = public as $$
declare o record; n int := 0; cap int := (jarvis_knock_limits()->>'per_day')::int; held int;
begin
  update agent_flag f set resolved_at = clock_timestamp()
   where f.kind = 'knock_held_back' and f.resolved_at is null
     and (select count(*) from agent_knock k where k.owner_id = f.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused') < cap;
  for o in select k.owner_id from agent_knock k where k.asked_at > now() - interval '1 day' and k.state <> 'refused'
            group by k.owner_id having count(*) >= cap loop
    -- once a day: the same full day is one incident, seen or not
    continue when exists (select 1 from agent_flag g where g.owner_id = o.owner_id and g.kind = 'knock_held_back' and g.raised_at > now() - interval '1 day');
    select count(*) into held from jarvis_knock_owed(2147483647) d where d.owner_id = o.owner_id;
    continue when held = 0;
    perform jarvis_flag_raise(o.owner_id, 'knock_held_back', 'day', null, null,
      format('The day''s %s wakes are used, so %s assistant(s) were not woken for a message. Each still gets it at its next check-in. A wake is free again when the oldest of the %s is a day old.', cap, held, cap));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function room_knock_held_watch() from public, anon, authenticated;
grant execute on function room_knock_held_watch() to service_role;

-- The clock's own sweep, wrapped: whatever sweep is live here runs first and answers as before; the watch can never stop it.
do $$
begin
  if to_regprocedure('public.room_knock_sweep_0089()') is null then
    alter function public.room_knock_sweep() rename to room_knock_sweep_0089;
  end if;
end $$;
revoke all on function room_knock_sweep_0089() from public, anon, authenticated, service_role;
create or replace function room_knock_sweep()
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  n := room_knock_sweep_0089();
  begin
    perform room_knock_held_watch();
  exception when others then
    raise warning 'room_knock: held watch not run (%)', sqlstate;
  end;
  return n;
end;
$$;
revoke all on function room_knock_sweep() from public, anon, authenticated;
grant execute on function room_knock_sweep() to service_role;

-- His phone's ping for it, in the Hub's own words (hub/agentState.ts). Every other ping is 0092's, untouched.
do $$
begin
  if to_regprocedure('public.owner_ping_words_0092(uuid,text,uuid)') is null then
    alter function public.owner_ping_words(uuid, text, uuid) rename to owner_ping_words_0092;
  end if;
end $$;
revoke all on function owner_ping_words_0092(uuid, text, uuid) from public, anon, authenticated, service_role;
create or replace function owner_ping_words(p_owner uuid, p_kind text, p_source uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare w jsonb := owner_ping_words_0092(p_owner, p_kind, p_source);
begin
  if p_kind = 'trouble' and w ? 'body'
     and exists (select 1 from agent_flag f where f.id = p_source and f.owner_id = p_owner and f.kind = 'knock_held_back') then
    return w || jsonb_build_object('body', 'No Wakes Left Today');
  end if;
  return w;
end;
$$;
revoke all on function owner_ping_words(uuid, text, uuid) from public, anon, authenticated, service_role;
commit;
