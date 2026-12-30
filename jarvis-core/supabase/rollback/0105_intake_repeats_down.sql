-- Undo of 0105: the list of what an assistant is handed is 0093's again, word for word. An event on "the first Monday" is then read on the same
-- date every month, and a reminder that has ended as still running. Nothing else is touched. Safe to run twice.
begin;
do $$
begin
  if to_regprocedure('public.intake_data(text,jsonb)') is null or to_regprocedure('public.intake_pick(jsonb,text[])') is null then
    raise exception '0105 undo stopped, nothing changed. No intake_data(text, jsonb) here. Apply 0093 first.';
  end if;
  -- The list this edits is 0093's. Anything else here is not what was reviewed.
  if position('skippedDates' in pg_get_functiondef('public.intake_data(text,jsonb)'::regprocedure)) = 0
     or position('exdates' in pg_get_functiondef('public.intake_data(text,jsonb)'::regprocedure)) = 0 then
    raise exception '0105 undo stopped, nothing changed. The list here is not the one this was written against (0093''s).';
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
           'startDate', 'repeat', 'paused', 'skippedDates', 'movedTimes', 'extraDates', 'tz']))
    when 'event' then
      intake_pick(d, array['title', 'date', 'start', 'end', 'category', 'recurrence', 'until', 'days', 'interval', 'exdates', 'location',
        'travelMin', 'bufferMin', 'zone'])
    when 'waiting' then
      intake_pick(d, array['title', 'waitingFor', 'counterpartyDisplay', 'startedAt', 'followUpOn'])
    else '{}'::jsonb end;
$$;
commit;
