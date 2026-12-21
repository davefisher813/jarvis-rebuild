-- 0081: the Room reaches Dave's phone live (the free-reign build list, Build 1, 21 December 2026: "Alfred posts a job, the card lands
-- in under a second ... and Dave sees it on his phone").
--
-- The ping (0080) is for agents. The phone read the Room every 15 seconds (hub/useRoomRefresh.ts), so a card could take that long to
-- show. This adds the four tables the Room is drawn from to the realtime publication, the same way 0034 added `item`. The open Room
-- subscribes to their changes, filtered to Dave's own rows, and reads the hub again when one arrives. Realtime checks every event
-- against the same select policies the REST path uses (each table is `owner_id = auth.uid()`), so nothing reaches anyone who could
-- not already read it. The event is only a signal to read again; the screen is still drawn from the hub's own read.
--
-- No row, column, grant or policy changes. Safe to run twice. Rollback: rollback/0081_room_live_down.sql. Proof: tests/roomlive.sh.

do $$
declare t text;
begin
  foreach t in array array['agent_room_message', 'agent_checkin', 'work_request', 'work_stage'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;
