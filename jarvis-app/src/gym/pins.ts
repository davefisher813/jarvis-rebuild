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

/** The Monday of the calendar week `iso` falls in, as a local ISO day (Mon=0, this module's own week). */
function mondayOf(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() - todayDow(d));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * WHICH WEEK OF A PROGRAM TODAY IS (M090 on a plan of several weeks, 29 December 2026). A program stores no start date, so the week is
 * read from what he has done, the only thing the app holds:
 *   the week that holds the day of his newest workout in this program, while that workout is in this calendar week;
 *   the week after it (the first again after the last) once a new calendar week has begun.
 * A week he trained nothing in does not move the plan on: he picks up at the next week, and nothing is said about the gap. Null when he
 * has never trained from this program (the app does not know when the plan starts, so it claims no week), or when the newest workout's
 * day is no longer in the program. A one-week program is always its one week.
 */
export function programWeekNow(program: Program | null, workouts: Workout[], today: string): number | null {
  if (!program) return null;
  const weeks = program.data.weeks;
  if (weeks.length === 0) return null;
  if (weeks.length === 1) return 0;
  const weekOfDay = (dayId: string) => weeks.findIndex((w) => w.days.some((d) => d.id === dayId));
  const last = workouts
    .filter((w) => w.data.programId === program.id && w.data.date <= today && weekOfDay(w.data.dayId) >= 0)
    .sort((a, b) => b.data.date.localeCompare(a.data.date) || b.data.startedAt - a.data.startedAt)[0];
  if (!last) return null;
  const at = weekOfDay(last.data.dayId);
  return last.data.date >= mondayOf(today) ? at : (at + 1) % weeks.length;
}

/**
 * M090, "Missed, plain secondary text" (Dave, 18 December 2026): the pinned
 * days of a program, among `dates`, that passed with no workout at all.
 * Nothing is called missed before the program's own first workout: the
 * app does not know when he made the plan, so it claims nothing about the
 * days before he used it. Today is never missed.
 *
 * A one-week program is read on every date handed in, as it always was. A
 * program of several weeks (29 December 2026) is read for the week today is
 * (`programWeekNow`) and only on the days of THIS calendar week before today:
 * which program week an earlier calendar week was is not known, so nothing is
 * said about it. A program with no pins has no day to miss.
 */
export function missedDays(program: Program | null, workouts: Workout[], dates: string[], today: string): { date: string; day: ProgramDay }[] {
  if (!program) return [];
  const at = programWeekNow(program, workouts, today);
  if (at === null) return [];
  const several = program.data.weeks.length > 1, monday = mondayOf(today);
  const first = workouts.filter((w) => w.data.programId === program.id).map((w) => w.data.date).sort()[0];
  if (!first) return [];
  const trained = new Set(workouts.map((w) => w.data.date));
  return dates.filter((d) => d > first && d < today && !trained.has(d) && (!several || d >= monday)).flatMap((d) => {
    const day = pinnedTo(program.data.weeks[at]!.days, todayDow(new Date(d + "T12:00:00")));
    return day ? [{ date: d, day }] : [];
  });
}
