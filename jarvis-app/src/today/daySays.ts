import type { DaySummary } from "./todayData";
import type { EventItem } from "../schedule/types";
import { fmtTime } from "../schedule/calendar";
import { lineCase, titleCase } from "../shared/casing";

// WHAT EACH SECTION OF FULL DAY SAYS WHEN IT IS SHUT (26 December 2026, today/oneOpen.ts): the number at the right of its head and one
// sentence under its name. Every one is read from what the page already holds, so a shut head can never say something the open section
// would not show. A sentence never opens on a digit (gym/homeWords.ts, his rule for a line of words), and a head with nothing true to say
// says nothing.

export type Says = [say: string | null, mark?: string | number | null, tone?: "late" | "due" | "good"];

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
/** A count as the first word of a sentence. Past twelve it is said in words too, as Needs You says it, so no sentence opens on a digit. */
export const counted = (n: number): string => WORDS[n] ?? "More than twelve";
const lower = (n: number): string => (WORDS[n] ?? String(n)).toLowerCase();
const clock = (hhmm: string): string => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const s = (n: number): string => (n === 1 ? "" : "s");
const andMore = (first: string, rest: number): string => rest > 0 ? `${titleCase(first)} and ${lower(rest)} more.` : `${titleCase(first)}.`;

function first(summary: DaySummary, rows: number, evening: boolean): Says {
  const { overdue: late, due } = summary;
  if (late > 0) return [`${counted(late)} ${late === 1 ? "thing is" : "things are"} late${due > 0 ? `, and ${lower(due)} ${due === 1 ? "is" : "are"} due today` : ""}.`, `${late} Late`, "late"];
  if (due > 0 && !evening) return [`${counted(due)} ${due === 1 ? "thing is" : "things are"} due today.`, `${due} Today`, "due"];
  return rows > 0 ? [`${counted(rows)} thing${s(rows)} to look at.`, rows] : ["Nothing needs you first."];
}

function tasks(names: string[], evening: boolean): Says {
  if (names.length === 0) return [null];
  return [andMore(names[0]!, names.length - 1), names.length, evening ? undefined : "due"];
}

function day(events: EventItem[], now: string, evening: boolean): Says {
  const ahead = events.filter((e) => e.data.start >= now).sort((a, b) => a.data.start.localeCompare(b.data.start));
  const next = ahead[0];
  if (!next) return [evening ? "Nothing else is on tonight." : events.length ? "Everything on the calendar today is behind you." : "Nothing is on the calendar today."];
  return [`${titleCase(next.data.title)} is next, at ${clock(next.data.start)}.`, lineCase(`${ahead.length} to go`)];
}

function tomorrow(events: EventItem[], tasksDue: number): Says {
  const firstEvent = events.slice().sort((a, b) => a.data.start.localeCompare(b.data.start))[0];
  const n = events.length + tasksDue;
  if (firstEvent) return [`Tomorrow starts with ${titleCase(firstEvent.data.title)}, at ${clock(firstEvent.data.start)}.`, n];
  return n > 0 ? [`${counted(tasksDue)} thing${s(tasksDue)} due tomorrow.`, n] : ["Nothing is planned for tomorrow yet."];
}

function reminders(open: { text: string; time: string }[], missed: number): Says {
  const next = open.filter((r) => r.time).sort((a, b) => a.time.localeCompare(b.time))[0] ?? open[0];
  if (missed > 0) return [`${counted(missed)} ${missed === 1 ? "was" : "were"} missed${next ? `, and ${titleCase(next.text)} is next${next.time ? `, at ${clock(next.time)}` : ""}` : ""}.`, `${missed} Missed`, "late"];
  if (!next) return [null];
  return [`${titleCase(next.text)} is next${next.time ? `, at ${clock(next.time)}` : ""}.`, open.length];
}

function birthdays(names: string[]): Says {
  if (names.length === 0) return [null];
  return [names.length === 1 ? `${names[0]} has a birthday today.` : `${names[0]} and ${lower(names.length - 1)} more have a birthday today.`, names.length];
}

export function daySays(d: { summary: DaySummary; evening: boolean; tasks: string[]; events: EventItem[]; now: string; tomorrowEvents: EventItem[]; tomorrowTasks: number; done: number; birthdays: string[]; rows: number }):
  { first: Says; mail: Says; away: Says } {
  return {
    first: first(d.summary, d.rows, d.evening),
    mail: ["Mail that asks something of you."],
    away: d.done > 0 ? [`${counted(d.done)} thing${s(d.done)} got done today.`, d.done, "good"] : [null],
  };
}
daySays.tasks = tasks;
daySays.day = day;
daySays.tomorrow = tomorrow;
daySays.reminders = reminders;
daySays.birthdays = birthdays;
