// HOW LONG BEFORE AN EVENT HE HEARS (26 December 2026). An event's own alert reaches back a day at most (schedule/eventRemind.ts), and the phone
// only arms today's and tomorrow's, so "alert me 2 days before the dentist" was answered as set and nothing was ever going to ring. Further back
// than a day it is a reminder, on the day and at the hour it should ring; so is any alert on something that lasts the whole day, which would have
// rung at midnight. One whose moment has gone is said so, never set. Pure.
import type { EventItem } from "../schedule/types";
import type { ReminderInfo } from "../notes/types";
import { addDays, isAllDay, minToHHMM } from "../schedule/calendar";
import { lineCase } from "../shared/casing";
import { weekdayOf } from "../shared/rhythm";
import { slotWords } from "./eventChange";
import { spanWords } from "./tools/edits";
import type { ProposalContent } from "./tools/proposals";

export const repeats = (ev: Pick<EventItem, "data">): boolean => !!ev.data.recurrence && ev.data.recurrence !== "none";

export type AlertRead = { change: ProposalContent } | { past: string };
/** `on`: the day it is about. `one`: only that day of one that repeats. */
export function alertFor(ev: EventItem, on: string, mins: number, o: { today: string; now: string; morning: string; text?: string; one?: boolean }): AlertRead {
  const e = ev.data, whole = isAllDay(e), again = repeats(ev) && !o.one;
  const back = whole ? Math.floor(mins / 1440) : null, at = back === null ? Number(e.start.slice(0, 2)) * 60 + Number(e.start.slice(3)) - mins : 0;
  const shift = back === null ? Math.floor(at / 1440) : -back, day = addDays(on, shift), time = back === null ? minToHHMM(at - shift * 1440) : o.morning;
  if (!again && (day < o.today || (day === o.today && time <= o.now))) return { past: lineCase(`${slotWords({ date: day, start: time })} Has Passed`) };
  if (!whole && mins <= 1440) return { change: { kind: "edit", of: "event", items: [{ id: ev.id, title: e.title }], set: { act: "alert", mins }, ...(repeats(ev) && o.one ? { on } : {}) } };
  const title = back === 0 ? `${e.title} Is Today` : `${e.title} in ${spanWords(back === null ? mins : back * 1440)}`;
  // The first one still to come, so a series that is under way does not start by ringing for a day that has gone.
  const first = (step: number, from = day) => { let d = from; for (let i = 0; i < 400 && (d < o.today || (d === o.today && time <= o.now)); i++) d = addDays(d, step); return d; };
  const once: ReminderInfo & { time: string } = { time, repeat: { kind: "once" }, startDate: day };
  const n = e.interval ?? 1, days = e.days?.length ? e.days : [weekdayOf(e.date)];
  const rings: (typeof once)[] = !again ? [once]
    : e.recurrence === "weekly" && n === 1 ? [{ time, days: days.map((d) => (((d + shift) % 7) + 7) % 7).sort((a, b) => a - b), ...(day > addDays(o.today, 6) ? { startDate: day } : {}) }]
      // Every other Tuesday and Thursday is two reminders, each two weeks apart, counted from the day it is about.
      : e.recurrence === "weekly" ? days.map((d) => ({ time, repeat: { kind: "everyNDays" as const, n: 7 * n }, startDate: first(7 * n, addDays(day, (d - weekdayOf(on) + 7) % 7)) }))
        // The first Monday less two days is a Saturday that is the first of the month one time and the last another: only the next one can be set.
        : e.recurrence === "monthly" ? [e.nth?.length && shift ? once : { time, repeat: { kind: "monthly" as const, ...(n > 1 ? { n } : {}), ...(e.nth?.length ? { nth: e.nth, day: weekdayOf(e.date) } : {}) }, startDate: day }]
          // A stay is written as every day of it, and is one thing to be told about once.
          : [n > 1 ? { time, repeat: { kind: "everyNDays" as const, n }, startDate: first(n) } : { ...once, startDate: first(1) }];
  return { change: { kind: "save", plan: rings.map((reminder) => ({ kind: "task" as const, title, result: { kind: "task" as const, title, reminder }, write: { raw: o.text ?? title } })) } };
}
