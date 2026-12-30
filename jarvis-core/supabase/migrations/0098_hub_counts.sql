-- 0098: the Room's read counts what waits for each assistant once, and builds none of it (25 December 2026).
--
-- HAiGEN's server stalled for minutes at a time on the 23rd, 24th and 25th. agent_hub_overview() (0078) is the read the app makes when it opens, on every
-- new Room message and every 15 seconds while the Room is open. For each assistant it wants six numbers. It got them by building the whole waiting list,
-- every Room message since that assistant last checked in with its full text, and measuring its length; and the planner flattened the subselect, so the
-- list was built twelve times over per assistant. The cost grew with every message posted.
--
-- What this changes, and nothing else:
--   jarvis_hub_counts()     the same six numbers, counted. Same rows, same rules as jarvis_hub_waiting (0078), which is left as it is: a check-in still
--                           hands over the list itself.
--   agent_hub_overview()    the same answer in the same shape, with the counts from there, asked once per assistant.
-- No table, row, policy or grant of his is touched. Safe to run twice. To undo: run 0078's own agent_hub_overview again.
begin;

do $$
begin
  if to_regprocedure('public.jarvis_hub_waiting(uuid,uuid)') is null or to_regprocedure('public.agent_hub_overview()') is null then
    raise exception '0098 stopped, nothing changed. It needs 0078.';
  end if;
end $$;

create or replace function jarvis_hub_counts(p_owner uuid, p_connection uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare c agent_checkin%rowtype; me text; pol jsonb;
begin
  select * into c from agent_checkin where connection_id = p_connection and owner_id = p_owner;
  select lower(display_name) into me from agent_connection where id = p_connection and owner_id = p_owner;
  pol := jarvis_hub_policy(p_owner, p_connection);
  return jsonb_build_object(
    'room', case when pol->>'talk' = 'never' then 0 else (select count(*)
              from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
               and m.author_connection is distinct from p_connection and (c.room_cursor is null or m.created_at > c.room_cursor)) end,
    'questions', case when pol->>'ask' = 'never' then 0 else (select count(*)
              from work_question q where q.owner_id = p_owner and lower(q.decision_maker) = me and q.status in ('queued', 'delivered', 'seen')) end,
    'answers', case when pol->>'ask' = 'never' then 0 else (select count(*)
              from work_question q where q.owner_id = p_owner and q.asked_by_connection = p_connection and q.status = 'answered'
               and (c.last_checkin_at is null or q.answered_at > c.last_checkin_at)) end,
    'handoffs', case when pol->>'coordinate' = 'never' then 0 else (select count(*)
              from work_handoff h where h.owner_id = p_owner and h.to_connection = p_connection and h.status = 'offered') end,
    'requests', (select count(*)
              from work_request r where r.owner_id = p_owner and r.connection_id = p_connection and r.status <> 'pending'
               and (c.last_checkin_at is null or coalesce(r.settled_at, r.decided_at, r.created_at) > c.last_checkin_at)),
    'work', case when pol->>'read' = 'never' then 0 else (select count(*)
              from work_item w where w.owner_id = p_owner and w.status not in ('done', 'cancelled')
               and (w.owner_connection_id = p_connection or lower(w.next_owner) = me)) end);
end;
$$;

create or replace function agent_hub_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object(
    'agents', coalesce((select jsonb_agg(z order by z->>'display_name') from (
      select jsonb_build_object('connection_id', ac.id, 'display_name', ac.display_name, 'status', ac.status,
               'rhythm', coalesce(c.rhythm, '{"every":"none"}'::jsonb), 'timezone', coalesce(c.timezone, 'UTC'),
               'policy', jarvis_hub_policy(me, ac.id), 'last_checkin_at', c.last_checkin_at, 'next_due_at', c.next_due_at,
               'late', c.next_due_at is not null and now() > c.next_due_at + interval '15 minutes',
               'waiting', jarvis_hub_counts(me, ac.id)) z
        from agent_connection ac left join agent_checkin c on c.connection_id = ac.id
       where ac.owner_id = me and ac.status <> 'revoked'
      offset 0) q), '[]'::jsonb),
    'room', coalesce((select jsonb_agg(jarvis_room_json(x) order by x.created_at) from (
      select * from agent_room_message m where m.owner_id = me order by m.created_at desc limit 100) x), '[]'::jsonb));
end;
$$;

revoke all on function jarvis_hub_counts(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function agent_hub_overview() from public, anon, service_role;
grant execute on function agent_hub_overview() to authenticated;

commit;
