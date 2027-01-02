-- 0109: a check-in is handed the newest Room messages it has not seen, never all of them (2 January 2027).
--
-- jarvis_hub_waiting (0078) builds every Room message since the connection's cursor, with its full text, on every check-in. The cursor only
-- moves when a check-in lands, so a connection that was away for days, or whose answers die on the way, asked the database for the whole backlog
-- each time: hundreds of long messages built, sent to the gateway, and cut there to a page (handler.ts, 30 December 2026). The cost was paid in the
-- database before the gateway could cut anything.
--
-- What this changes, and nothing else:
--   jarvis_hub_waiting()   'room' is the NEWEST 50 the connection has not been handed, oldest first as before, and 'room_more' says how many
--                          older ones were left out. Every other key is 0078's, word for word.
-- Nothing is lost: the Room itself is read by time (room.read), not by this cursor, and jarvis_hub_counts (0098) still counts every one.
-- continuity_checkin (0078) is not touched: it moves the cursor to the newest message handed over, which is the newest there is.
-- No table, row, policy or grant of his is touched. Safe to run twice. To undo: rollback/0109_hub_waiting_limit_down.sql.
begin;

do $$
begin
  if to_regprocedure('public.jarvis_hub_waiting(uuid,uuid)') is null then
    raise exception '0109 stopped, nothing changed. It needs 0078.';
  end if;
end $$;

create or replace function jarvis_hub_waiting(p_owner uuid, p_connection uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare c agent_checkin%rowtype; me text; pol jsonb; room jsonb := '[]'::jsonb; waiting bigint := 0; page constant int := 50;
begin
  select * into c from agent_checkin where connection_id = p_connection and owner_id = p_owner;
  select lower(display_name) into me from agent_connection where id = p_connection and owner_id = p_owner;
  pol := jarvis_hub_policy(p_owner, p_connection);
  if pol->>'talk' is distinct from 'never' then
    select count(*) into waiting
      from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
       and m.author_connection is distinct from p_connection and (c.room_cursor is null or m.created_at > c.room_cursor);
    select coalesce(jsonb_agg(jarvis_room_json(s.m) order by (s.m).created_at), '[]'::jsonb) into room
      from (select m from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
               and m.author_connection is distinct from p_connection and (c.room_cursor is null or m.created_at > c.room_cursor)
             order by m.created_at desc limit page) s;
  end if;
  return jsonb_build_object(
    'room', room,
    'room_more', greatest(waiting - page, 0),
    'questions_for_me', case when pol->>'ask' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_question_json(q) order by q.created_at)
              from work_question q where q.owner_id = p_owner and lower(q.decision_maker) = me and q.status in ('queued', 'delivered', 'seen')), '[]'::jsonb) end,
    'answers', case when pol->>'ask' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_question_json(q) order by q.answered_at)
              from work_question q where q.owner_id = p_owner and q.asked_by_connection = p_connection and q.status = 'answered'
               and (c.last_checkin_at is null or q.answered_at > c.last_checkin_at)), '[]'::jsonb) end,
    'handoffs_offered', case when pol->>'coordinate' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_handoff_json(h) order by h.created_at)
              from work_handoff h where h.owner_id = p_owner and h.to_connection = p_connection and h.status = 'offered'), '[]'::jsonb) end,
    'requests_decided', coalesce((select jsonb_agg(jarvis_request_json(r) order by r.decided_at)
              from work_request r where r.owner_id = p_owner and r.connection_id = p_connection and r.status <> 'pending'
               and (c.last_checkin_at is null or coalesce(r.settled_at, r.decided_at, r.created_at) > c.last_checkin_at)), '[]'::jsonb),
    'work', case when pol->>'read' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'title', w.title, 'status', w.status) order by w.updated_at desc)
              from work_item w where w.owner_id = p_owner and w.status not in ('done', 'cancelled')
               and (w.owner_connection_id = p_connection or lower(w.next_owner) = me)), '[]'::jsonb) end);
end;
$$;

commit;
