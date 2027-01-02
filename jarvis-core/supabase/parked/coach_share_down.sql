-- PARKED with coach_share.sql: not a migration, not to be run. The undo of that file (coach and client, live). Everything shared through it goes with it: the athlete's own training was never here, only the
-- copies the athlete published. The app draws the file way alone either way.
begin;
drop function if exists coach_share_view(uuid);
drop function if exists coach_share_athletes();
drop function if exists coach_share_mine();
drop function if exists coach_share_answer(uuid, text);
drop function if exists coach_share_suggest(uuid, jsonb);
drop function if exists coach_share_stop(uuid);
drop function if exists coach_share_put(uuid, jsonb, jsonb);
drop function if exists coach_share_accept(text);
drop function if exists coach_share_invite(text, text, jsonb);
drop function if exists coach_share_carries_note(jsonb);
drop function if exists coach_share_code_hash(text);
drop function if exists coach_share_new_code();
drop table if exists coach_share_try;
drop table if exists coach_share_suggestion;
drop table if exists coach_share_item;
drop table if exists coach_share;
commit;
