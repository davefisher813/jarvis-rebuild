-- Rollback for 0082: the Room's job read goes; the Room draws the waiting cards from continuity_overview and shows no Done Today.
drop function if exists room_jobs();
