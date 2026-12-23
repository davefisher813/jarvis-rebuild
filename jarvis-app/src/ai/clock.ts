// WHAT DAY AND TIME IT IS, SAID TO THE MODEL IN EVERY PROMPT (Dave, 22 December 2026: "What's my schedule tomorrow." and it asked him for
// today's date). The app knows; the model never has to ask, and never works a date out for itself: the days it is likely to need are
// written out. Sentences for the model, never the screen.

const pad = (n: number) => String(n).padStart(2, "0");
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Steps a local day by the calendar, so a clock change never skips or repeats one. */
export const dayPlus = (now: Date, n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
const named = (d: Date) => `${d.toLocaleDateString("en-US", { weekday: "long" })} ${isoOf(d)}`;
/** The Monday of this day's week. */
export const mondayOf = (now: Date) => dayPlus(now, -((now.getDay() + 6) % 7));

export function clockForModel(now: Date = new Date()): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "the device's own time zone";
  const mon = mondayOf(now), next = dayPlus(mon, 7);
  return [
    `Right now it is ${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}, ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}, time zone ${zone}. Today is ${isoOf(now)}.`,
    `The next days: ${Array.from({ length: 7 }, (_, i) => named(dayPlus(now, i + 1))).join(", ")}. This week runs ${isoOf(mon)} to ${isoOf(dayPlus(mon, 6))}; next week runs ${isoOf(next)} to ${isoOf(dayPlus(next, 6))}.`,
    "Resolve today, tonight, tomorrow, a weekday or next week from these. Never ask the person what day or time it is.",
  ].join("\n");
}
