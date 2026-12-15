import type { Exercise, WorkoutData, WorkoutExercise, SetEntry } from "../gym/types";

// THE TWO DOORS' MODEL (Dave, 2026-12-14: the workout module is a GO, for his clients first, tied to HAiGEN; ONE module, two doors, never two
// codebases). The fitness walls, in types:
//   - the library is the gym module's own (gym/library.ts); nothing here keeps a second one;
//   - the PLAN is what was prescribed, by whom, for which day: an `Assignment`, never edited by a log;
//   - the LOG is what actually happened, signed and dated: the gym module's own `WorkoutData`, the client's record;
//   - PROGRESS is read back from the log alone (`weekPicture`), never from the plan and never as a verdict.
// Plan and log are never the same object: a planned day names its exercises; a logged workout carries its own strip and points back to the
// planned day by id. A missed day is a planned day with no log on its date, stated once, with no streak and no score.
//
// Preview: the app does not open the coach's door yet. Nothing here is wired to storage; the catalog renders it with invented people.

export interface Client {
  id: string;
  name: string;
  /** When the client agreed, on their own phone, to what the coach sees (the signup's words). Absent: nothing is shared. */
  sharedAt?: string;
}

export interface PlannedDay {
  /** Local ISO date the day is planned for. */
  date: string;
  dayId: string;
  dayName: string;
  exercises: Exercise[];
}

/** A plan sent to one client: prescribed, by whom, from when. */
export interface Assignment {
  id: string;
  clientId: string;
  programName: string;
  /** The coach, as the client reads it. */
  by: string;
  sentAt: string;
  days: PlannedDay[];
}

export interface WeekPicture {
  done: number;
  planned: number;
  /** Planned days already past with nothing logged on their date. */
  missed: PlannedDay[];
  /** The one change worth saying, read from the log: the lift whose top working weight rose most against two weeks before. */
  change: { lift: string; by: number; unit: string } | null;
}

const workingSets = (e: WorkoutExercise): SetEntry[] => e.sets.filter((s) => !s.warmup && !s.drop && !s.skipped);
const topWeight = (e: WorkoutExercise): number | null => {
  const ws = workingSets(e).map((s) => s.w ?? 0).filter((w) => w > 0);
  return ws.length ? Math.max(...ws) : null;
};

export function shift(iso: string, by: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + by);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Monday of the week holding `iso` (the gym module's own week, Mon=0). */
export function weekStart(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return shift(iso, -((d.getDay() + 6) % 7));
}

/** A planned day is done when the log holds a workout on its date for its day. */
export function logFor(day: PlannedDay, log: WorkoutData[]): WorkoutData | undefined {
  return log.find((w) => w.date === day.date && w.dayId === day.dayId);
}

/** This week's picture for one client: from the plan, how many days; from the log, how many done and what moved. */
export function weekPicture(plan: Assignment | null, log: WorkoutData[], today: string): WeekPicture {
  const from = weekStart(today);
  const to = shift(from, 6);
  const days = (plan?.days ?? []).filter((d) => d.date >= from && d.date <= to);
  const done = days.filter((d) => logFor(d, log)).length;
  const missed = days.filter((d) => d.date < today && !logFor(d, log));
  // What moved: each lift's newest top weight this week against its top weight in the oldest session of the two weeks before this one.
  let change: WeekPicture["change"] = null;
  const before = log.filter((w) => w.date >= shift(from, -14) && w.date < from).sort((a, b) => a.date.localeCompare(b.date));
  const thisWeek = log.filter((x) => x.date >= from && x.date <= to).sort((a, b) => b.date.localeCompare(a.date));
  const seen = new Set<string>();
  for (const w of thisWeek) {
    for (const e of w.exercises) {
      const key = e.exerciseKey ?? e.name;
      const now = topWeight(e);
      if (seen.has(key) || now == null || !e.unit) continue;
      seen.add(key);
      const then = before.flatMap((b) => b.exercises.filter((x) => (x.exerciseKey ?? x.name) === key)).map(topWeight).find((v): v is number => v != null);
      if (then == null) continue;
      const by = now - then;
      if (by > 0 && (!change || by > change.by)) change = { lift: e.name, by, unit: e.unit };
    }
  }
  return { done, planned: days.length, missed, change };
}

/** What a planned exercise asked, against what the log says was done, set by set. */
export interface AskedDone { name: string; asked: SetEntry[]; done: SetEntry[] | null; skipped: boolean; unit?: string; kind: Exercise["kind"] }

export function askedAgainstDone(day: PlannedDay, logged: WorkoutData | undefined): AskedDone[] {
  return day.exercises.map((e) => {
    const l = logged?.exercises.find((x) => (x.exerciseKey ?? x.exerciseId) === (e.exerciseKey ?? e.id));
    return { name: e.name, asked: e.sets, done: l ? workingSets(l) : null, skipped: !!l?.skipped, unit: e.unit, kind: e.kind };
  });
}
