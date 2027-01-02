-- Undoes 0109: jarvis_hub_waiting() is 0078's own text again (every Room message since the cursor, no limit). No row is touched.
begin;
create or replace function jarvis_hub_waiting(p_owner uuid, p_connection uuid)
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
    'room', case when pol->>'talk' = 'never' then '[]'::jsonb else coalesce((select jsonb_agg(jarvis_room_json(m) order by m.created_at)
              from agent_room_message m where m.owner_id = p_owner and jarvis_room_visible(m, p_connection)
               and m.author_connection is distinct from p_connection and (c.room_cursor is null or m.created_at > c.room_cursor)), '[]'::jsonb) end,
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
