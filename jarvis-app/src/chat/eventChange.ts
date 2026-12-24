// SCHEDULE AS A VIEW (remodel stage 5, Alfred's audit 2026-12-19, item 15: "A view HAiGEN opens for him. The Today strip is the door,
// changes go through the approval card, the month grid is for looking."). A change to an event asked at the talk bar ("move dinner
// with Marco to 8pm", "push the dentist to Thursday", "cancel lunch with Sam") is read here, and the thread puts the exact change on
// an approval card when it is a cancel. A move in his own words is done at once (settled 2026-12-22), with a receipt and an Undo. A repeating event is not changed from here: one occurrence or the whole rule is a choice the
// event's own sheet makes.
import { readWhen } from "../messages/meetingRead";
import { addMinutes, fmtTime, minutesBetween, shiftFitsDay } from "../schedule/calendar";
import type { EventData } from "../schedule/types";

export type EventChange = { kind: "move"; query: string; when: string } | { kind: "cancel"; query: string };

/** "move X to Y", "push X to Y", "reschedule X to Y", "cancel X". The day or time is read later, against the event it names. */
export function readEventChange(raw: string): EventChange | null {
  // How he asked comes off first: "can you move the dinner with Marco to 8:30pm" was answered "that one needs AI" (10/10 item 07).
  const t = raw.trim().replace(/[.!?]+$/, "").replace(/^(?:(?:hey|ok|okay)[,\s]+)?(?:haigen[,:]?\s+)?(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?)?/i, "").replace(/[,\s]+(?:please|thanks)$/i, "");
  const move = t.match(/^(?:move|push|bump|reschedule|shift|change|switch)\s+(?:my\s+|the\s+)?(.+?)\s+to\s+(.+)$/i);
  if (move) return { kind: "move", query: move[1]!.trim(), when: move[2]!.trim() };
  const cancel = t.match(/^(?:cancel|call off)\s+(?:my\s+|the\s+)?(.+)$/i);
  if (cancel) return { kind: "cancel", query: cancel[1]!.trim() };
  return null;
}

/** "Actually 5:30", "no, make it Thursday": said right after a move, the same event again. The day or time, or null. */
export function readMoveAgain(raw: string): string | null {
  const m = /^(?:(?:actually|no|wait|sorry|oh)\b,?\s*)+(?:make (?:it|that)\s+|move it\s+|i meant\s+)?(?:to\s+|at\s+|for\s+)?(.+)$|^(?:make (?:it|that)|i meant)\s+(?:to\s+|at\s+|for\s+)?(.+)$/i.exec(raw.trim().replace(/[.!?]+$/, ""));
  const when = (m?.[1] ?? m?.[2])?.trim();
  if (!when || when.split(/\s+/).length > 5) return null;
  if (/^\d{1,2}(?::\d{2})?$/.test(when)) return when;
  const left = when.replace(/\b(?:\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m|p\.m)?|today|tonight|tomorrow|next|this|morning|afternoon|evening|noon|midnight|at|on|(?:sun|mon|tues|wednes|thurs|fri|satur)day|sun|mon|tue|wed|thu|fri|sat)\b/gi, "").trim();
  return left === "" ? when : null;
}

/** "Cancel everything Friday", "clear my schedule tomorrow": the day it names, never one thing called Everything. */
export function readCancelDay(raw: string, today: string): string | null {
  const m = /^(?:please\s+)?(?:cancel|clear|call off|wipe)\s+(?:out\s+)?(?:everything|all(?:\s+of)?(?:\s+my)?(?:\s+(?:events|meetings|plans|appointments))?|my\s+(?:whole\s+|entire\s+)?(?:day|schedule|calendar|plans))\s*(?:on|for|i have|i've got)?\s+(.+)$/i.exec(raw.trim().replace(/[.!?]+$/, ""));
  if (!m) return null;
  const w = readWhen(m[1]!, today);
  return w.date && !w.start ? w.date : null;
}

export interface Slot { date: string; start: string; end?: string }

/** Where the event lands: the day and time the words give, the rest kept as it was, its length kept. null when the words name neither,
 *  or the kept length would run past midnight. */
export function landing(e: Pick<EventData, "date" | "start" | "end">, when: string, today: string): Slot | null {
  // "to 5" with no AM or PM keeps the event's own half of the day: practice at 3 PM moves to 5 PM.
  const said = when.replace(/^(?:at\s+)?(\d{1,2})(?::(\d{2}))?$/, (all, h: string, m?: string) => {
    const n = Number(h);
    return n >= 1 && n <= 12 ? `${n}:${m ?? "00"} ${Number(e.start.slice(0, 2)) >= 12 ? "pm" : "am"}` : all;
  });
  const w = readWhen(said, today);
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
