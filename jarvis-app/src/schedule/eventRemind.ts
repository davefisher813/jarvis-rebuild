// A REMINDER PER EVENT (fine:53, Dave, 22 December 2026: "Choose per event"). An event with nothing chosen keeps what Settings gives every
// event (the 60, 30, 15 and 5 minute steps, and the leave-now one when there is a place to get to). One he sets himself rings once, at the
// time he chose, and rings even with the usual ones switched off: choosing it is the opt-in. No Reminder silences that event alone.
export const NO_REMINDER = -1;
const MINUTES = [0, 5, 10, 15, 30, 60, 120, 1440] as const;

export function remindWord(min: number | null | undefined): string {
  if (min === null || min === undefined) return "Usual";
  if (min === NO_REMINDER) return "No Reminder";
  if (min === 0) return "When It Starts";
  if (min === 1440) return "1 Day Before";
  if (min >= 60 && min % 60 === 0) return min === 60 ? "1 Hour Before" : `${min / 60} Hours Before`;
  return `${min} Min Before`;
}
export const REMIND_OPTIONS = [
  { value: "", label: "Usual" },
  ...MINUTES.map((m) => ({ value: String(m), label: remindWord(m) })),
  { value: String(NO_REMINDER), label: "No Reminder" },
];
/** A stored value this build can act on. */
export function isRemind(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= NO_REMINDER && n <= 1440;
}
