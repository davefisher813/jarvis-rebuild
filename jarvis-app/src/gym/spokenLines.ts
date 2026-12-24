// WHAT THE WORKOUT SAYS OUT LOUD (24 December 2026). Every line here is heard, never drawn: the page shows the same thing in its own
// short words. Said aloud, a set needs its sentence and then its question, so these are sentences (the short-copy law reads the screen).

/** One set in its own unit: "545 for 6". */
export const askSave = (line: string): string => `${line}. Say save it.`;
export const askReps = (weight: number): string => `${weight}. How many reps?`;
export const askTwin = ([a, b]: [number, number]): string => `Was that ${a} or ${b}?`;
export const askFar = (line: string): string => `${line}. That's a long way from your usual. Say save it if it's right.`;
export const askAgain = (line: string): string => `I heard ${line}. That can't be right. Say it again.`;
export const askUnit = (unit: string | undefined): string => `This lift is in ${unit === "kg" ? "kilos" : "pounds"}. Which did you mean?`;
export const askChange = (line: string): string => `Change it to ${line}? Say save it.`;
export const askTakeOff = (line: string): string => `Take off ${line}? Say save it.`;
export const askRows = (rows: { name: string; sets: number; load: number; reps: number }[]): string =>
  askSave(rows.map((r) => `${r.name}, ${r.sets > 1 ? `${r.sets} sets of ` : ""}${r.load} for ${r.reps}`).join(", then "));
export const SAID = {
  saved: "Saved.",
  savedLine: (line: string) => `Saved. ${line}.`,
  notYes: "Say save it to keep it.",
  first: "Save that set or cancel it first.",
  missed: "I didn't get that. It's not saved yet.",
} as const;
