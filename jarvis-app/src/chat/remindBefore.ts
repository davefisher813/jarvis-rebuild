// "THE NIGHT BEFORE", "AN HOUR BEFORE", "THAT MORNING": a reminder set by what it comes ahead of, worked out in code to a day and a clock. For a thing the same
// line just said ("dentist Friday at 9 and remind me the night before", wholeLine.ts) and for one said or shown a moment ago (keepThat.ts). Pure.
import { normalizeSpoken, partOfDayTime } from "../paste/spoken";
import { readWhen } from "../paste/when";
import { addDays, minToHHMM } from "../schedule/calendar";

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
  // Two hours before 1:00 AM is 11:00 PM the day before.
  const left = Number(of.start.slice(0, 2)) * 60 + Number(of.start.slice(3)) - Math.round(n * (unit === "h" ? 60 : 1)), back = Math.floor(left / 1440);
  return { date: addDays(of.date, back), time: minToHHMM(left - back * 1440) };
}

/** "Remind me an hour before": how many minutes ahead, where an event's own alert can say it. Null: it is said in nights and days, which are a reminder's. */
export function minutesAhead(text: string): number | null {
  const m = ONLY.exec(BEFORE.exec(text.trim().replace(/[.!]+$/, ""))?.[1] ?? ""), unit = m?.[4]?.[0]?.toLowerCase();
  if (!m?.[3] || (unit !== "h" && unit !== "m")) return null;
  const mins = Math.round((COUNT[m[3].toLowerCase()] ?? Number(m[3])) * (unit === "h" ? 60 : 1));
  return mins > 0 && mins <= 1440 ? mins : null;
}
const said = (at: { date: string; time: string }): string => { const [y, mo, d] = at.date.split("-").map(Number), [h, min] = at.time.split(":").map(Number); return `on ${mo}/${d}/${y} at ${((h! + 11) % 12) + 1}:${String(min).padStart(2, "0")} ${h! < 12 ? "am" : "pm"}`; };
/** "Remind me to pack the night before", "remind me the night before to pack": what to do and how far ahead, with what it comes before left to the line or
 *  the talk around it. */
const DO_IT = new RegExp(`^(?:(?:please|also|then|and)\\s+)*remind\\s+me\\s+(to\\s+\\S.*?)\\s+(?:on\\s+)?(${AHEAD})[.!]*$`, "i"), DO_FIRST = new RegExp(`^(?:(?:please|also|then|and)\\s+)*remind\\s+me\\s+(?:on\\s+)?(${AHEAD})\\s+(to\\s+\\S.*?)[.!]*$`, "i");
export function doBefore(text: string): { job: string; ahead: string } | null {
  const a = DO_IT.exec(text.trim()), b = a ? null : DO_FIRST.exec(text.trim()), hit = a ? { job: a[1]!, ahead: a[2]! } : b ? { job: b[6]!, ahead: b[1]! } : null;
  return hit && isAhead(hit.ahead) ? hit : null;
}
const ALONG = /^(?:(?:please|also|then|and)\s+)*(remind\s+me\s+to\s+(?:bring|take|pack|grab|wear|carry|print|load|charge)\s+\S.*?)[.!]*$/i, ANY = /^(?:(?:please|also|then|and)\s+)*(remind\s+me\s+to\s+\S.*?)[.!]*$/i;
/** "Dinner Friday at 7 and remind me to bring the wine": what he takes along he needs before he goes, so it rings an hour ahead of the thing, or that
 *  morning where the thing has no hour. `theirs`: it is about who he is seeing there ("and remind me to ask her about the check"). */
export function bringAlong(text: string, of: { title: string; date: string; start: string | null } | null, morning: string, theirs: boolean, today: string): string | null {
  const ahead = of ? doBefore(text) : null, then = ahead && of ? aheadOf(ahead.ahead, of, morning) : null;
  if (then) return `remind me ${ahead!.job} ${said(then)}`;
  const m = of && (theirs ? ANY : ALONG).exec(text.trim()), w = m ? readWhen(normalizeSpoken(m[1]!).toLowerCase(), today) : null;
  if (!m || !of || w!.day || w!.time || w!.repeat) return null;
  const at = of.start ? aheadOf("an hour before", of, morning) : { date: of.date, time: morning };
  return at && `${m[1]!} ${said(at)}`;
}
/** The words of that reminder with its day and its clock worked out, or null when it cannot be. */
export function remindBefore(text: string, of: { title: string; date: string; start: string | null } | null, morning: string): string | null {
  const m = BEFORE.exec(text.trim().replace(/[.!]+$/, "")), at = m && of ? aheadOf(m[1]!, of, morning) : null;
  if (!at || !of) return null;
  return `remind me about ${of.title} ${said(at)}`;
}
