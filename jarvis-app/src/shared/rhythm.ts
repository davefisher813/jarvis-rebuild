// HOW OFTEN A THING COMES BACK (26 December 2026). "Haircut every 6 weeks", "the first Monday of every month" and "renew the registration every
// year" were each saved as every week, because a repeat could only be a day, a week, every other week or a month. One place for what a repeat
// that counts means and for how it is said, read by the calendar, the reminders and the chat, so the three never disagree. Pure.

/** A repeat as the calendar keeps one: of days, weeks or months, every so many of them, on these weekdays or on the first or the last of one. */
export interface Again { recurrence: "daily" | "weekly" | "monthly"; days?: number[]; interval?: number; nth?: number[] }

const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const weekdayOf = (iso: string): number => { const [y, m, d] = parts(iso); return new Date(y, m - 1, d, 12).getDay(); };

/** Which of its weekday in the month a day is: the 8th to the 14th are the second. */
const isNth = (day: string, nth: readonly number[]): boolean => {
  const [y, m, d] = parts(day);
  return nth.includes(Math.ceil(d / 7)) || (nth.includes(-1) && d + 7 > new Date(y, m, 0).getDate());
};
/** Every `n` months from the day it began: on that day of the month, or on the last one in a month too short for it; or, with `nth`, on the first,
 *  the third or the last (-1) of a weekday, which is the one it began on unless it says another. */
export function monthLands(start: string, day: string, n = 1, nth?: readonly number[], weekday = weekdayOf(start)): boolean {
  const [sy, sm, sd] = parts(start), [y, m, d] = parts(day), gap = (y - sy) * 12 + (m - sm);
  if (gap < 0 || gap % Math.max(1, n) !== 0) return false;
  return nth?.length ? weekdayOf(day) === weekday && isNth(day, nth) : d === Math.min(sd, new Date(y, m, 0).getDate());
}
/** The first day from `from` on that is one of these of its month. */
export function firstNth(nth: readonly number[], weekday: number, from: string): string {
  const [y, m, d] = parts(from);
  for (let i = 0; i < 70; i++) { const day = isoOf(new Date(y, m - 1, d + i, 12)); if (weekdayOf(day) === weekday && isNth(day, nth)) return day; }
  return from;
}

const ORDER: Record<number, string> = { 1: "First", 2: "Second", 3: "Third", 4: "Fourth", 5: "Fifth", [-1]: "Last" };
const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** "First Monday", "Second and Fourth Tuesday". */
export const nthWords = (nth: readonly number[], weekday: number): string => `${nth.map((n) => ORDER[n] ?? "").filter(Boolean).join(" and ")} ${DAY[weekday] ?? ""}`.trim();
type Unit = "day" | "week" | "month";
/** Fourteen days are two weeks and twelve months are a year. */
function counted(n: number, unit: Unit): [number, string] {
  if (unit === "day" && n >= 7 && n % 7 === 0) return counted(n / 7, "week");
  return unit === "month" && n >= 12 && n % 12 === 0 ? [n / 12, "Year"] : [Math.max(1, n), unit === "day" ? "Day" : unit === "week" ? "Week" : "Month"];
}
/** "Every Day", "Every Other Week", "Every 6 Weeks", "Every Year". */
export function everyWords(n: number, unit: Unit): string {
  const [count, word] = counted(n, unit);
  return count === 1 ? `Every ${word}` : count === 2 ? `Every Other ${word}` : `Every ${count} ${word}s`;
}
/** The same behind a label that says Every: "Week", "2 Weeks", "Year". */
export function stepWords(n: number, unit: Unit): string {
  const [count, word] = counted(n, unit);
  return count === 1 ? word : `${count} ${word}s`;
}
/** A monthly one in words: "Every Month", "Every Year", "First Monday of the Month", "First Monday, Every Other Month". */
export const monthlyWords = (n: number, nth?: readonly number[], weekday?: number): string =>
  nth?.length && weekday !== undefined ? nthWords(nth, weekday) + (n > 1 ? `, ${everyWords(n, "month")}` : " of the Month") : everyWords(n, "month");
/** How often something comes back, on a line of its own: "Every Weekday", "Every Other Tuesday", "Every Mon, Wed, Fri", "Every 3 Weeks on Tuesday".
 *  `from` is a day it falls on, which says the weekday when nothing else does. */
export function againWords(a: Again, from: string): string {
  const n = Math.max(1, a.interval ?? 1), days = a.days?.length ? [...a.days].sort((x, y) => x - y) : [weekdayOf(from)];
  if (a.recurrence === "daily") return everyWords(n, "day");
  if (a.recurrence === "monthly") return monthlyWords(n, a.nth, weekdayOf(from));
  if (n === 1 && days.length === 7) return everyWords(1, "day");
  if (n === 1 && days.join("") === "12345") return "Every Weekday";
  const on = days.length === 1 ? DAY[days[0]!]! : days.map((d) => DAY[d]!.slice(0, 3)).join(", ");
  return n === 1 ? `Every ${on}` : n === 2 ? `Every Other ${on}` : `${everyWords(n, "week")} on ${on}`;
}
