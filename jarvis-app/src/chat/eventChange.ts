// SCHEDULE AS A VIEW (remodel stage 5, Alfred's audit 2026-12-19, item 15: "A view HAiGEN opens for him. The Today strip is the door,
// changes go through the approval card, the month grid is for looking."). A change to an event asked at the talk bar ("move dinner
// with Marco to 8pm", "push the dentist to Thursday", "cancel lunch with Sam") is read here, and the thread puts the exact change on
// an approval card before anything is written (the approval ruling of 2026-12-18: calendar changes always ask first). Approved, it is
// written with a receipt and an Undo. A repeating event is not changed from here: one occurrence or the whole rule is a choice the
// event's own sheet makes.
import { readWhen } from "../messages/meetingRead";
import { addMinutes, fmtTime, minutesBetween, shiftFitsDay } from "../schedule/calendar";
import type { EventData } from "../schedule/types";

export type EventChange = { kind: "move"; query: string; when: string } | { kind: "cancel"; query: string };

/** "move X to Y", "push X to Y", "reschedule X to Y", "cancel X". The day or time is read later, against the event it names. */
export function readEventChange(raw: string): EventChange | null {
  const t = raw.trim().replace(/[.!?]+$/, "");
  const move = t.match(/^(?:move|push|bump|reschedule|shift)\s+(?:my\s+|the\s+)?(.+?)\s+to\s+(.+)$/i);
  if (move) return { kind: "move", query: move[1]!.trim(), when: move[2]!.trim() };
  const cancel = t.match(/^(?:cancel|call off)\s+(?:my\s+|the\s+)?(.+)$/i);
  if (cancel) return { kind: "cancel", query: cancel[1]!.trim() };
  return null;
}

export interface Slot { date: string; start: string; end?: string }

/** Where the event lands: the day and time the words give, the rest kept as it was, its length kept. null when the words name neither,
 *  or the kept length would run past midnight. */
export function landing(e: Pick<EventData, "date" | "start" | "end">, when: string, today: string): Slot | null {
  const w = readWhen(when, today);
  if (!w.date && !w.start) return null;
  const date = w.date ?? e.date;
  const start = w.start ?? e.start;
  if (!e.end) return { date, start };
  const len = minutesBetween(e.start, e.end);
  if (!shiftFitsDay(start, start, len)) return null;
  return { date, start, end: addMinutes(start, len) };
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Thu, Dec 24, 7:00 PM": the day and its 12-hour time, as the card and the receipt say it. */
export function slotWords(s: { date: string; start: string }): string {
  const [y, m, d] = s.date.split("-").map(Number);
  const day = new Date(y!, (m ?? 1) - 1, d ?? 1);
  const t = fmtTime(s.start);
  return `${DOW[day.getDay()]}, ${MON[day.getMonth()]} ${day.getDate()}, ${t.time} ${t.ap}`;
}
