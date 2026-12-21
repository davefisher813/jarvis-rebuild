-- Rollback for 0081: the Room's tables leave the realtime publication; the open Room falls back to reading every 15 seconds.
do $$
declare t text;
begin
  foreach t in array array['agent_room_message', 'agent_checkin', 'work_request', 'work_stage'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table %I', t);
    end if;
  end loop;
end $$;
