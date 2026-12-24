import type { Program, ProgramDay, Workout } from "./types";

// PINS, D4 (Training Catalog V2, approved 2026-08-31). "Users should be able
// to set which days they are doing which lifts in the schedule." A pin is a
// weekday the athlete chose, Mon=0..Sun=6 -- the same Mon-first week the
// gym's own dots speak (summary.ts). Pins change what Up Next OFFERS; they
// never start anything, never nag about a missed day (Health states one in plain secondary text, M090), and an unpinned
// program keeps the rotation it always had.

export const WEEKDAY_ABBR = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
/** Sheet labels. Same Mon-first order as everything else in the gym. */
export const WEEKDAY_FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** "Tue, Fri", in week order regardless of how the pins were stored. A list
 *  of weekdays is one fact, so a comma joins them: a middle dot is the
 *  separator the CSS draws BETWEEN facts, and this string renders inside a
 *  meta line and a chip (R6, 2026-09-26). */
export function pinLabel(pinDays: number[] | undefined): string {
  if (!pinDays || pinDays.length === 0) return "";
  return [...pinDays].sort((a, b) => a - b).map((d) => WEEKDAY_ABBR[d] ?? "").filter(Boolean).join(", ");
}

/** Today's weekday in the module's own convention (Mon=0..Sun=6). */
export function todayDow(now: Date = new Date()): number {
  return (now.getDay() + 6) % 7;
}

/** The day pinned to a given weekday, or null. First match wins, in the
 *  athlete's own program order. Empty days are skipped: an offer to start
 *  nothing is not an offer. */
export function pinnedTo(days: ProgramDay[], dow: number): ProgramDay | null {
  for (const d of days) {
    if (d.exercises.length === 0) continue;
    if (d.pinDays?.includes(dow)) return d;
  }
  return null;
}

/**
 * The next pinned day from `todayDow` forward (today counts first), with how
 * many days away it is. Null when no day carries a pin -- the rotation keeps
 * its job. Ties go to the earlier day in the program.
 */
export function nextPinnedDay(days: ProgramDay[], dow: number, from = 0): { day: ProgramDay; inDays: number } | null {
  let best: { day: ProgramDay; inDays: number } | null = null;
  for (const d of days) {
    if (d.exercises.length === 0 || !d.pinDays?.length) continue;
    for (const pin of d.pinDays) {
      const at = ((pin - dow) % 7 + 7) % 7, inDays = at < from ? at + 7 : at;
      if (!best || inDays < best.inDays) best = { day: d, inDays };
    }
  }
  return best;
}

/**
 * M090, "Missed, plain secondary text" (Dave, 18 December 2026): the pinned
 * days of a one-week program, among `dates`, that passed with no workout at
 * all. Nothing is called missed before the program's own first workout: the
 * app does not know when he made the plan, so it claims nothing about the
 * days before he used it. Today is never missed.
 */
export function missedDays(program: Program | null, workouts: Workout[], dates: string[], today: string): { date: string; day: ProgramDay }[] {
  if (!program || program.data.weeks.length !== 1) return [];
  const first = workouts.filter((w) => w.data.programId === program.id).map((w) => w.data.date).sort()[0];
  if (!first) return [];
  const trained = new Set(workouts.map((w) => w.data.date));
  return dates.filter((d) => d > first && d < today && !trained.has(d)).flatMap((d) => {
    const day = pinnedTo(program.data.weeks[0]!.days, todayDow(new Date(d + "T12:00:00")));
    return day ? [{ date: d, day }] : [];
  });
}
