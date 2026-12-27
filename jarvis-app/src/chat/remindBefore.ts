// "THE NIGHT BEFORE", "AN HOUR BEFORE", "THAT MORNING": a reminder set by what it comes ahead of, worked out in code to a day and a clock. For a thing the same
// line just said ("dentist Friday at 9 and remind me the night before", wholeLine.ts) and for one said or shown a moment ago (keepThat.ts). Pure.
import { partOfDayTime } from "../paste/spoken";
import { addDays, addMinutes, shiftFitsDay } from "../schedule/calendar";

const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, "half an": 0.5 };
const AHEAD = "(?:(?:the\\s+|that\\s+)?(night|evening|day|morning)(?:\\s+(before|of))?|(half an|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|\\d{1,3})\\s*(hours?|hrs?|minutes?|mins?|days?|weeks?)\\s+(?:before|early|ahead(?:\\s+of\\s+time)?|prior)(?:\\s+(?:it|that))?)";
const ONLY = new RegExp(`^${AHEAD}$`, "i");
/** "And remind me about it the night before", "remind me an hour before": about the thing said just ahead of it. */
export const BEFORE = new RegExp(`^(?:please\\s+|also\\s+|then\\s+|and\\s+)*remind me(?:\\s+(?:about|of)\\s+(?:it|that|this|them)|\\s+to\\s+(?:go|leave|get ready)(?:\\s+for\\s+(?:it|that))?)?\\s+(${AHEAD})$`, "i");
/** Before or at the thing itself, and nothing else. "The morning" by itself is a time of day; "that morning" and "the morning of" are the thing's own. */
export const isAhead = (when: string): boolean => { const m = ONLY.exec(when.trim()); return !!m && (!!m[2] || !!m[3] || /^that\b/i.test(when.trim())); };

/** The day and the clock that is. Null: what it comes before has no hour, and it needs one. */
export function aheadOf(when: string, of: { date: string; start: string | null }, morning: string): { date: string; time: string } | null {
  const m = ONLY.exec(when.trim());
  if (!m) return null;
  if (m[1]) {
    const word = m[1].toLowerCase(), date = m[2]?.toLowerCase() === "before" ? addDays(of.date, -1) : of.date;
    return { date, time: word === "day" || word === "morning" ? morning : partOfDayTime(word)!.hhmm };
  }
  const n = COUNT[m[3]!.toLowerCase()] ?? Number(m[3]), unit = m[4]![0]!.toLowerCase(), days = unit === "d" ? n : unit === "w" ? n * 7 : 0;
  if (days) return { date: addDays(of.date, -Math.round(days)), time: of.start ?? morning };
  if (!of.start) return null;
  const mins = Math.round(n * (unit === "h" ? 60 : 1));
  return { date: shiftFitsDay(of.start, undefined, -mins) ? of.date : addDays(of.date, -1), time: addMinutes(of.start, -mins) };
}

/** The words of that reminder with its day and its clock worked out, or null when it cannot be. */
export function remindBefore(text: string, of: { title: string; date: string; start: string | null } | null, morning: string): string | null {
  const m = BEFORE.exec(text.trim().replace(/[.!]+$/, "")), at = m && of ? aheadOf(m[1]!, of, morning) : null;
  if (!at || !of) return null;
  const [y, mo, d] = at.date.split("-").map(Number), [h, min] = at.time.split(":").map(Number);
  return `remind me about ${of.title} on ${mo}/${d}/${y} at ${((h! + 11) % 12) + 1}:${String(min).padStart(2, "0")} ${h! < 12 ? "am" : "pm"}`;
}
