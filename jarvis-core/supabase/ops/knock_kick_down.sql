-- Undo only the optional immediate kick; keep the recovery clock and 0097 eligibility intact.
begin;
drop trigger if exists room_knock_kick on public.agent_room_message;
drop function if exists public.room_knock_kick();
commit;
