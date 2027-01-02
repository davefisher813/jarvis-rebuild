-- Undo of 0113 (his marks on Room messages, across his phones). The marks each phone holds stay on that phone, as before 0113; the
-- server's copy is deleted. Safe to run twice.
begin;
drop function if exists room_marks();
drop function if exists room_marks_put(jsonb);
drop table if exists room_mark;
commit;
