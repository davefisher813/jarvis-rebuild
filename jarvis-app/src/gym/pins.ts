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

// Date-only calendar arithmetic keeps Monday boundaries stable across offset changes.
const monday = (date: string) => {
  const midnight = Date.parse(date + "T00:00:00Z");
  return midnight / 86400000 - (new Date(midnight).getUTCDay() + 6) % 7;
};

/** M090. One week repeats. In a longer block a logged day identifies its
 * Monday-based week. A later log can move the anchor (a break or restart).
 * Never extrapolate another block, or infer a week from an ambiguous id. */
export function missedDays(program: Program | null, workouts: Workout[], dates: string[], today: string): { date: string; day: ProgramDay }[] {
  if (!program?.data.weeks.length) return [];
  const { weeks } = program.data;
  const logs = workouts.filter(w => w.data.programId === program.id).map(w => w.data)
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt);
  const trained = new Set(workouts.map(w => w.data.date));
  return dates.filter(d => d < today && !trained.has(d)).flatMap(date => {
    const last = logs.find(w => w.date < date);
    if (!last) return [];
    let index = 0;
    if (weeks.length > 1) {
      const matches = weeks.flatMap((w, i) => w.days.some(day => day.id === last.dayId) ? [i] : []);
      if (matches.length !== 1) return [];
      index = matches[0]! + (monday(date) - monday(last.date)) / 7;
    }
    const day = pinnedTo(weeks[index]?.days ?? [], todayDow(new Date(date + "T12:00:00")));
    return day ? [{ date, day }] : [];
  });
}
