-- 0111: THE NIGHTLY PROOF (builder D, 29 December 2026).
--
-- Dave, 27 December 2026: "Response time has got to be under a minute in here for all." And 28 December: the nightly proof passing under
-- a minute for all agents. Until now the proof was a person's: Alfred posted a timed question to everyone each night, one per agent, and
-- read the Room's timestamps. This is that same thing done by the server, with nobody awake.
--
-- What this does:
--   1. wake_proof_run(): once a night, for every account that has a door, ONE question to each door BY NAME, written the way any message
--      to a name is (a row in the Room, fanned out, owed a knock by the one rule). It is marked as the proof (0110's
--      agent_room_message.proof) and written by "HAiGEN Wake Proof", no assistant and not him. Its knock is one of the day's 24 like
--      any other, and is held when they are spent.
--      An assistant with no door that is on, or whose door the server says cannot work (0110, jarvis_door_ready), is written down as
--      no_door and is sent nothing: it reads "No Door Yet", never a pass.
--   2. wake_proof_measure(): reads the four times for each ping still waiting: landed, knock sent, checked in, ANSWER landed. The answer
--      is that assistant's own message in reply to the ping; failing that, its door's seat's next message. The first confirmation (ack) is
--      kept apart: a confirmation is not an answer. Inside 60 seconds of landing is a pass; over is slow; nothing in five minutes is
--      no answer. Nothing is confirmed for anyone.
--      A ping whose knock the one rule HELD (the day's 24 were spent, or the rule held it another way), so that a minute on nothing
--      had been sent and nothing had seen it, is `held`: its own word, never slow, never no answer, never a pass, and it raises no flag.
--      A knock that was owed and simply never taken is not a hold: that is the clock failing, and it is timed and flagged as any miss.
--   3. ONE flag per agent that missed the minute (wake_proof_missed), raised once and kept while it keeps missing; it closes by itself the
--      night that agent passes.
--      It is a line in the Hub and Needs You and never a ping of his phone: the ping a flag owes is written off as PROOF.
--   4. wake_proof_board(): his own read, for the Hub: last night's result for each name. No average, no percentile.
-- The clock is ops/wake_proof_cron.sql. Nothing here grants an assistant anything, and a proof ping is nobody's instruction.
-- Needs 0084 (flags), 0089 and 0110. Safe to run twice. Undo: rollback/0111_wake_proof_down.sql. Proof: tests/wakeproof.sh.

begin;
do $$
declare missing text;
begin
  select string_agg(f, ', ') into missing from unnest(array[
      'jarvis_door_ready(agent_knock_door)', 'jarvis_knock_limits()', 'jarvis_flag_raise(uuid,text,text,uuid,uuid,text)', 'jarvis_flag_resolve(uuid,text,text)']) f
   where to_regprocedure('public.' || f) is null;
  if missing is not null then raise exception '0111 stopped, nothing changed. Missing here: %. It needs 0084, 0089 and 0110.', missing; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agent_room_message' and column_name = 'proof') then
    raise exception '0111 stopped, nothing changed. No proof mark on the Room here. Apply 0110 first.';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check') then
    raise exception '0111 stopped, nothing changed. agent_flag has no agent_flag_kind_check here.';
  end if;
end $$;

-- The kinds a flag may be: whatever the check holds here, and this one (0101's way: the check is read, never assumed).
do $$
declare def text; kinds text[];
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = 'public.agent_flag'::regclass and conname = 'agent_flag_kind_check';
  select array_agg(m[1] order by n) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') with ordinality as x(m, n);
  if kinds is null or not kinds @> array['unacknowledged'] then
    raise exception '0111 stopped, nothing changed. The kinds check on agent_flag reads %', def;
  end if;
  if not 'wake_proof_missed' = any (kinds) then
    kinds := kinds || 'wake_proof_missed'::text;
    alter table agent_flag drop constraint agent_flag_kind_check;
    execute format('alter table agent_flag add constraint agent_flag_kind_check check (kind in (%s))',
      (select string_agg(quote_literal(x), ', ' order by n) from unnest(kinds) with ordinality as u(x, n)));
  end if;
end $$;

create or replace function jarvis_wake_proof_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('pass_seconds', 60, 'window_seconds', 300, 'late_minutes', 60, 'author', 'HAiGEN Wake Proof');
$$;

-- One row per name per night. Ids and times, and the name the door already carries: never a word of anybody's.
create table if not exists wake_proof (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  night date not null,
  connection_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  door_seat text,
  door_kind text,
  result text not null default 'waiting' constraint wake_proof_result_check check (result in ('waiting', 'pass', 'slow', 'no_answer', 'no_door', 'held')),
  held_by text constraint wake_proof_held_by_check check (held_by is null or held_by in ('day', 'rule')),
  message_id uuid,
  landed_at timestamptz,
  knock_at timestamptz,
  came_at timestamptz,
  acked_at timestamptz,
  answer_id uuid,
  answered_at timestamptz,
  answer_by text check (answer_by is null or answer_by in ('reply', 'next')),
  seconds numeric(8, 1),
  ack_seconds numeric(8, 1),
  created_at timestamptz not null default clock_timestamp(),
  unique (owner_id, night, connection_id, name),
  foreign key (connection_id, owner_id) references agent_connection (id, owner_id) on delete cascade
);
-- a table an earlier run of this file made: the same two checks
alter table wake_proof add column if not exists held_by text;
alter table wake_proof drop constraint if exists wake_proof_result_check;
alter table wake_proof add constraint wake_proof_result_check check (result in ('waiting', 'pass', 'slow', 'no_answer', 'no_door', 'held'));
alter table wake_proof drop constraint if exists wake_proof_held_by_check;
alter table wake_proof add constraint wake_proof_held_by_check check (held_by is null or held_by in ('day', 'rule'));
create index if not exists wake_proof_open_idx on wake_proof (landed_at) where result in ('waiting', 'no_answer');
create index if not exists wake_proof_owner_idx on wake_proof (owner_id, night desc);
alter table wake_proof enable row level security;
revoke all on table wake_proof from public, anon, authenticated;
grant all on table wake_proof to service_role;

-- 1. THE RUN. One ping a door a night; an account with no door at all is left alone. p_owner narrows it to one account (the proofs use it).
create or replace function wake_proof_run(p_owner uuid default null)
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; tonight date := (now() at time zone 'utc')::date; mid uuid; at_ timestamptz; pid uuid; ready boolean;
begin
  for r in
    select c.owner_id, c.id connection_id, c.display_name, d.seat door_seat, d.kind door_kind, d.answers_for, d as door
      from agent_connection c
      left join agent_knock_door d on d.connection_id = c.id and d.owner_id = c.owner_id and d.enabled
     where c.status = 'connected' and (p_owner is null or c.owner_id = p_owner)
       and exists (select 1 from agent_knock_door x where x.owner_id = c.owner_id)
     order by c.owner_id, c.display_name, d.answers_for
  loop
    pid := null;
    insert into wake_proof (owner_id, night, connection_id, name, door_seat, door_kind, result)
    values (r.owner_id, tonight, r.connection_id, coalesce(r.answers_for, r.display_name), r.door_seat, r.door_kind, 'no_door')
    on conflict (owner_id, night, connection_id, name) do nothing returning id into pid;
    continue when pid is null;          -- this name has had tonight's
    continue when r.door_seat is null;  -- no door that is on: No Door Yet
    ready := jarvis_door_ready(r.door);
    continue when ready is false;       -- a door the server says cannot work: No Door Yet, and nothing is sent
    insert into agent_room_message (owner_id, author_kind, author_display, to_kind, to_connection, to_seat, purpose, body, proof)
    values (r.owner_id, 'agent', jarvis_wake_proof_limits()->>'author', 'agent', r.connection_id, r.answers_for, 'question',
      format('@%s Nightly wake proof. Reply to this message with one short line to everyone as soon as you see it. It is timed from the moment it landed to your answer. It asks for nothing else, and it is not from Dave.', coalesce(r.answers_for, r.display_name)),
      true)
    returning id, created_at into mid, at_;
    update wake_proof set result = 'waiting', message_id = mid, landed_at = at_ where id = pid;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- 2 and 3. THE MEASURE. Every ping still waiting, and for an hour one called unanswered (a late answer is written down as slow, never lost).
create or replace function wake_proof_measure()
returns integer language plpgsql security definer set search_path = public as $$
declare w wake_proof%rowtype; lim jsonb := jarvis_wake_proof_limits(); k agent_knock%rowtype; ans record; n int := 0; res text; secs numeric; ack timestamptz; subj text;
  pass_by timestamptz; held text;
begin
  for w in select * from wake_proof x where x.message_id is not null
            and (x.result = 'waiting' or (x.result = 'no_answer' and x.landed_at > now() - make_interval(mins => (lim->>'late_minutes')::int)))
            order by x.landed_at for update skip locked loop
    select * into k from agent_knock y where y.message_id = w.message_id and y.connection_id = w.connection_id and y.state <> 'refused' order by y.asked_at desc limit 1;
    select min(v.acked_at) into ack from agent_room_delivery v where v.message_id = w.message_id and v.connection_id = w.connection_id;
    -- the answer: its own reply to the ping; failing that, the door's seat's next message after it landed
    select p.id, p.created_at, 'reply'::text how into ans from agent_room_message p
     where p.owner_id = w.owner_id and p.author_connection = w.connection_id and p.reply_to = w.message_id order by p.created_at limit 1;
    if ans.id is null then
      select p.id, p.created_at, 'next'::text how into ans from agent_room_message p
       where p.owner_id = w.owner_id and p.author_connection = w.connection_id and p.created_at > w.landed_at
         and p.created_at <= w.landed_at + make_interval(secs => (lim->>'window_seconds')::int)
         and (coalesce(p.author_seat, '') in (w.door_seat, w.name)
              or (select count(*) from agent_knock_door o where o.connection_id = w.connection_id) = 1)
       order by p.created_at limit 1;
    end if;
    secs := round(extract(epoch from ans.created_at - w.landed_at)::numeric, 1);
    -- HELD: the minute is over, no knock was ever sent for this ping and nothing on that connection has confirmed it. By the day's 24
    -- when they are spent; by the rule another way when nothing is owed at that door now. A knock still owed there and not taken is
    -- the clock's failure, never a hold: it waits, and is timed and flagged as any miss.
    pass_by := w.landed_at + make_interval(secs => (lim->>'pass_seconds')::int);
    held := case
      when pass_by > clock_timestamp() then null
      when ack is not null then null
      when exists (select 1 from agent_knock y where y.message_id = w.message_id and y.connection_id = w.connection_id) then null
      when (select count(*) from agent_knock y where y.owner_id = w.owner_id and y.asked_at > now() - interval '1 day' and y.state <> 'refused')
           >= (jarvis_knock_limits()->>'per_day')::int then 'day'
      when exists (select 1 from jarvis_knock_due() d where d.connection_id = w.connection_id and d.door_seat is not distinct from w.door_seat) then null
      else 'rule' end;
    res := case when ans.id is not null and secs <= (lim->>'pass_seconds')::int then 'pass'
                when held is not null then 'held'
                when ans.id is not null then 'slow'
                when w.landed_at < now() - make_interval(secs => (lim->>'window_seconds')::int) then 'no_answer'
                else 'waiting' end;
    update wake_proof set result = res, held_by = case when res = 'held' then held end, knock_at = coalesce(k.accepted_at, k.asked_at), came_at = k.arrived_at, acked_at = ack,
           ack_seconds = round(extract(epoch from ack - w.landed_at)::numeric, 1),
           answer_id = ans.id, answered_at = ans.created_at, answer_by = ans.how, seconds = secs
     where id = w.id;
    continue when res = w.result;
    n := n + 1;
    subj := w.connection_id::text || ':' || w.name;
    if res = 'pass' then
      perform jarvis_flag_resolve(w.owner_id, 'wake_proof_missed', subj);
    -- held raises nothing and closes nothing: a flag open from another night is still true
    elsif res in ('slow', 'no_answer') then
      -- ONE flag per agent: the open one is kept and counted again, never a second
      perform jarvis_flag_raise(w.owner_id, 'wake_proof_missed', subj, null, w.connection_id,
        case when res = 'slow' then format('Nightly wake proof: %s answered in %s seconds, over the minute.', w.name, secs)
             else format('Nightly wake proof: %s did not answer in %s minutes.', w.name, (lim->>'window_seconds')::int / 60) end);
      -- A check the server runs on itself in the night is a line in Needs You, never a buzz on his phone: the ping a flag owes (0092) is
      -- written off here, on the ledger, so the sweep does not owe it again.
      update owner_ping p set state = 'skipped', code = 'PROOF'
       where p.owner_id = w.owner_id and p.kind = 'trouble' and p.state = 'due'
         and p.source_id in (select f.id from agent_flag f where f.owner_id = w.owner_id and f.kind = 'wake_proof_missed' and f.subject = subj);
    end if;
  end loop;
  return n;
end;
$$;

-- 4. HIS OWN READ. For each name, its newest night: what it was, and the seconds. The flag is in room_state with every other.
create or replace function wake_proof_board()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object('at', clock_timestamp(), 'pass_seconds', (jarvis_wake_proof_limits()->>'pass_seconds')::int,
    'author', jarvis_wake_proof_limits()->>'author',
    'names', coalesce((select jsonb_agg(jsonb_build_object('connection_id', x.connection_id, 'name', x.name, 'night', x.night, 'result', x.result, 'held_by', x.held_by,
        'seconds', x.seconds, 'ack_seconds', x.ack_seconds, 'landed_at', x.landed_at, 'answered_at', x.answered_at,
        'nights', (select count(*) from wake_proof h where h.owner_id = me and h.connection_id = x.connection_id and h.name = x.name and h.result in ('pass', 'slow')))
        order by x.name)
      from (select distinct on (p.connection_id, p.name) p.* from wake_proof p
             join agent_connection c on c.id = p.connection_id and c.status = 'connected'
            where p.owner_id = me and p.night > (now() at time zone 'utc')::date - 7
            order by p.connection_id, p.name, p.night desc) x), '[]'::jsonb));
end;
$$;

revoke all on function jarvis_wake_proof_limits() from public, anon, authenticated;
revoke all on function wake_proof_run(uuid) from public, anon, authenticated;
grant execute on function wake_proof_run(uuid) to service_role;
revoke all on function wake_proof_measure() from public, anon, authenticated;
grant execute on function wake_proof_measure() to service_role;
revoke all on function wake_proof_board() from public, anon, service_role;
grant execute on function wake_proof_board() to authenticated;

commit;
