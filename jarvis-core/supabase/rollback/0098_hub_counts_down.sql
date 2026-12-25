-- Undoes 0098: agent_hub_overview() is 0078's own text again, and the counting function goes. No row is touched.
begin;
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
               'waiting', (select jsonb_build_object('room', jsonb_array_length(w->'room'), 'questions', jsonb_array_length(w->'questions_for_me'),
                                 'answers', jsonb_array_length(w->'answers'), 'handoffs', jsonb_array_length(w->'handoffs_offered'),
                                 'requests', jsonb_array_length(w->'requests_decided'), 'work', jsonb_array_length(w->'work'))
                             from (select jarvis_hub_waiting(me, ac.id) w) ww)) z
        from agent_connection ac left join agent_checkin c on c.connection_id = ac.id
       where ac.owner_id = me and ac.status <> 'revoked') q), '[]'::jsonb),
    'room', coalesce((select jsonb_agg(jarvis_room_json(x) order by x.created_at) from (
      select * from agent_room_message m where m.owner_id = me order by m.created_at desc limit 100) x), '[]'::jsonb));
end;
$$;
drop function if exists jarvis_hub_counts(uuid, uuid);
revoke all on function agent_hub_overview() from public, anon, service_role;
grant execute on function agent_hub_overview() to authenticated;
commit;
