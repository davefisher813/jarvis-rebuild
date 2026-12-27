-- 0105: AN ASSISTANT READS A REPEAT ON THE DAYS IT REALLY FALLS (26 December 2026, with the rebuilt chat).
--
-- What he says to HAiGEN can now come back in ways the app had no word for: "the first Monday of every month" is an event with `nth`, and
-- "every morning until June" is a reminder with `until`. The app reads both. An assistant's check-in is handed only the fields 0093 names,
-- and it names neither, so an assistant would be told the first Monday event falls on the same date every month, and that a reminder which
-- has ended still runs. That is a wrong fact about his day, told to somebody who acts on it.
--
-- What this does, and all it does: two field names are added to the list, `nth` on an event and `until` inside a reminder. Both say when,
-- and nothing about what. No table, no grant, no switch and no other function is touched; who may read his day is his switch, as it was.
--
-- Nothing in the app waits on this. Until it is applied the app is right and an assistant's check-in can be wrong about those two kinds of
-- repeat, and only those.
--
-- Needs 0093. Safe to run twice. Undo: rollback/0105_intake_repeats_down.sql. Proof: tests/intakerepeats.sh.

begin;
do $$
begin
  if to_regprocedure('public.intake_data(text,jsonb)') is null or to_regprocedure('public.intake_pick(jsonb,text[])') is null then
    raise exception '0105 stopped, nothing changed. No intake_data(text, jsonb) here. Apply 0093 first.';
  end if;
  -- The list this edits is 0093's. Anything else here is not what was reviewed.
  if position('skippedDates' in pg_get_functiondef('public.intake_data(text,jsonb)'::regprocedure)) = 0
     or position('exdates' in pg_get_functiondef('public.intake_data(text,jsonb)'::regprocedure)) = 0 then
    raise exception '0105 stopped, nothing changed. The list here is not the one this was written against (0093''s).';
  end if;
end $$;

-- THE WHITELIST. What of a record an assistant is handed. Anything not named here never leaves.
create or replace function intake_data(p_type text, d jsonb)
returns jsonb language sql immutable as $$
  select case p_type
    when 'task' then
      intake_pick(d, array['text', 'due', 'recurrence', 'lastDone', 'category', 'projectId', 'priority', 'slips'])
      || case when jsonb_typeof(d->'blockedBy'->'since') = 'string'
              then jsonb_build_object('blockedBy', jsonb_build_object('since', d->'blockedBy'->'since')) else '{}'::jsonb end
    when 'reminder' then
      intake_pick(d, array['text', 'category', 'done'])
      || jsonb_build_object('reminder', intake_pick(d->'reminder', array['time', 'days', 'lastDone', 'snoozedTo', 'snoozeDate', 'scheduleKind',
           'startDate', 'repeat', 'until', 'paused', 'skippedDates', 'movedTimes', 'extraDates', 'tz']))
    when 'event' then
      intake_pick(d, array['title', 'date', 'start', 'end', 'category', 'recurrence', 'until', 'days', 'interval', 'nth', 'exdates', 'location',
        'travelMin', 'bufferMin', 'zone'])
    when 'waiting' then
      intake_pick(d, array['title', 'waitingFor', 'counterpartyDisplay', 'startedAt', 'followUpOn'])
    else '{}'::jsonb end;
$$;

do $$
begin
  if intake_data('event', '{"nth":[1],"secret":1}'::jsonb) <> '{"nth":[1]}'::jsonb
     or intake_data('reminder', '{"reminder":{"until":"2027-06-01","secret":1}}'::jsonb) <> '{"reminder":{"until":"2027-06-01"}}'::jsonb then
    raise exception '0105 stopped, nothing changed. The list does not read back as written.';
  end if;
end $$;
commit;
