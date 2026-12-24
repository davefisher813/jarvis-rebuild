-- Rollback of 0093. The four tables go, and with them every answer, his time zone, each assistant's lines and his switch for the day.
-- No task, reminder, event, question, request or flag is touched, and no earlier function was changed by 0093.
-- The switches are not kept. Applying 0093 again gives nothing to anyone: every assistant reads never until its owner turns it on,
-- or until ops/intake_day_on.sql is run again for him.
-- Safe to run twice.
begin;

drop function if exists intake_digest_dismiss(text, text);
drop function if exists intake_digest();
drop function if exists intake_grant_set(uuid, text);
drop function if exists owner_clock_set(text);
drop function if exists intake_section_set(uuid, uuid, text[]);
drop function if exists intake_answer(uuid, uuid, text, text, text, text, timestamptz);
drop function if exists intake_rows(uuid, uuid);
drop function if exists intake_day_of(uuid, uuid);
drop function if exists intake_holds(text, timestamptz, timestamptz);
drop function if exists intake_live(text, timestamptz, timestamptz);
drop function if exists intake_data(text, jsonb);
drop function if exists intake_pick(jsonb, text[]);
drop function if exists intake_private(jsonb, text[]);
drop function if exists intake_rev(timestamptz);
drop function if exists intake_date(text);
drop function if exists intake_short(text, integer);
drop function if exists intake_clean(text);
drop index if exists intake_finding_raised_idx;
drop table if exists intake_grant;
drop table if exists intake_finding;
drop table if exists intake_section;
drop table if exists owner_clock;
drop function if exists intake_limits();

commit;
