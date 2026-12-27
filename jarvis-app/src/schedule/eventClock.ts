// A TIMED EVENT IS ONE REAL INSTANT, AND IT IS SHOWN ON THE CLOCK THE PHONE IS ON NOW (the travel pass, line 33 of his 34, 27 December
// 2026).
//
// An event is stored as a day and a clock on a wall. Which wall is now said: the event's own `tz` when it has one, or else the zone his
// calendar was written in (travel/calendarZone.ts). When the phone is in that zone, which is nearly always, the event is handed over
// exactly as it is stored and nothing in this file runs. When the phone is somewhere else, every reader is handed the SAME instant on
// the phone's clock: dinner at 7 PM in New York is 4 PM while he is in Los Angeles.
//
// What stays on its calendar day wherever he is, and is never moved here: an all-day event, a task's due date, a birthday, a reminder's
// clock ("9 AM is 9 AM where he is"), a protected block of his routine. None of those is an instant.
//
// ONE LAYER. ScheduleService hands out events through `shownOn` and stamps what it writes; no page converts a time itself.
//
// A REPEATING EVENT is moved as a whole series, by what the two clocks differ by on its next day: the same hour every week, as he reads
// it. In the few weeks a year when the two places change their clocks on different nights, a series reads an hour off on the days past
// the change until that week arrives (schedule/reality.ts still checks a clash by the real instant). Said here, not hidden.
import { addDays, addMinutes, minutesBetween } from "./calendar";
import { wallAcross } from "../travel/zones";
import type { EventData } from "./types";

/** An all-day event as the Google import writes it: midnight, no end. It names a day, not an instant, so it never moves. */
export const isAllDay = (e: Pick<EventData, "start" | "end" | "gcalId">): boolean => e.start === "00:00" && !e.end && !!e.gcalId;

/** The fields that say WHEN. A write that touches one of them writes the event's clock, so it writes which wall that clock is on. */
export const WHEN_KEYS = ["date", "start", "end", "until", "exdates", "days", "trained"] as const;
export const touchesWhen = (patch: Partial<EventData>): boolean => WHEN_KEYS.some((k) => k in patch);

const shiftDays = (days: number[] | undefined, by: number): number[] | undefined =>
  days?.length && by ? [...new Set(days.map((d) => (((d + by) % 7) + 7) % 7))].sort((a, b) => a - b) : days;

/** The same event on another zone's clock. `today` (a day on the `from` clock) says which week's difference a repeating series is moved
 *  by. Unchanged when the zones are the same, when it is an all-day event, or when either zone is not one this phone knows. */
export function onClock(e: EventData, from: string, to: string, today: string): EventData {
  if (!from || !to || from === to || !e.date || !e.start || isAllDay(e)) return e;
  const repeats = !!e.recurrence && e.recurrence !== "none";
  const ref = repeats && today > e.date && (!e.until || today <= e.until) ? today : e.date;
  const moved = wallAcross(ref, e.start, from, to);
  if (!moved) return e;
  const by = moved.date === ref ? 0 : moved.date > ref ? 1 : -1;
  const out: EventData = { ...e, date: by ? addDays(e.date, by) : e.date, start: moved.start };
  if (e.end) {
    // Its length is kept. An end past midnight on the new clock stops at the end of the day: an event has one day here.
    const len = minutesBetween(e.start, e.end);
    out.end = len > 0 ? addMinutes(moved.start, len) : moved.start;
  }
  if (by) {
    if (e.until) out.until = addDays(e.until, by);
    if (e.exdates?.length) out.exdates = e.exdates.map((d) => addDays(d, by));
    const days = shiftDays(e.days, by);
    if (days) out.days = days;
    if (e.trained) out.trained = Object.fromEntries(Object.entries(e.trained).map(([d, n]) => [addDays(d, by), n]));
  }
  return out;
}

/** The event as the phone's clock reads it now, carrying the stamp it would be written back under: its own zone when the phone is away
 *  from the calendar's, none when it is home. So a whole record read here and written back says the same instant it said before. */
export function shownOn(e: EventData, calendar: string, phone: string, today: string): EventData {
  const written = e.tz || calendar;
  if (!phone || !calendar || written === phone) return e;
  const shown = onClock(e, written, phone, today);
  if (shown === e) return e;
  const { tz: _was, ...rest } = shown;
  return phone === calendar ? rest : { ...rest, tz: phone };
}

/** The stamp a clock written on this phone now carries: the phone's zone when it is away from the calendar's, nothing at home. */
export const stampFor = (calendar: string, phone: string): string | undefined => (phone && calendar && phone !== calendar ? phone : undefined);
