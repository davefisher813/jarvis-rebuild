import type { Workout, SetLog, MeasureKind } from "./types";
import { shortSet, beats, formatSet, scoreOf, inUnit } from "./measures";
import { sameLift, sameLiftAnyKind, type LiftLike } from "./identity";
import { daysBetween } from "../upnext/upnext";
import { lineCase } from "../shared/casing";

// The history page (gym session 2): per-exercise numbers over time, derived
// and dated. "Bench: 115 lb × 8 -> 135 lb × 8 over 8 weeks" lands harder than
// any badge because nobody typed it. Gaps are just gaps: no gap math, no
// "you've lost progress", ever.

export interface HistoryRow {
  name: string;
  /** GYM-F-04 (2026-09-05): carried so the lift detail this row opens can ask
   *  every derivation for the lift's WHOLE history, across renames, instead of
   *  whatever the row's current name happens to match. */
  exerciseKey?: string;
  kind: MeasureKind;
  unit?: string;
  timeUnit?: string;
  sessions: number;
  /** GYM-F-06 (2026-09-05): each carries the unit it was logged in. The row's
   *  own `unit` is the newest one the lift was logged in, and trendLine
   *  converts into it, so "225 lb x 5 -> 100 lb x 5" cannot happen again when
   *  a lifter moves a lift to kg. */
  first: { set: SetLog; date: string; unit?: string };
  best: { set: SetLog; date: string; unit?: string };
  last: { set: SetLog; date: string; unit?: string };
  entries: { date: string; text: string }[]; // newest first, per session best
}

/** Best real entry of one exercise within one workout. */
function bestOf(kind: MeasureKind, sets: SetLog[]): SetLog | null {
  let best: SetLog | null = null;
  for (const s of sets) {
    if (s.skipped || !scoreOf(kind, s)) continue;
    if (!best || beats(kind, s, best)) best = s;
  }
  return best;
}

/**
 * One row per lift, most recently trained first.
 *
 * GYM-F-04 (2026-09-05): rows were keyed by name+kind, so renaming
 * "Trap bar DL" to "Trap Bar Deadlift" split one lift into two rows. Rows are
 * matched by identity now (the library key when both sides carry one, else the
 * name), and a merged row wears the LATEST name the lift was logged under,
 * because that is the name the athlete just chose. A workout logged before the
 * library has no key and still matches by name, so nothing already in the list
 * splits apart.
 */
export function exerciseHistory(workouts: Workout[]): HistoryRow[] {
  const out: HistoryRow[] = [];
  const sorted = [...workouts].sort((a, b) => a.data.date.localeCompare(b.data.date));
  for (const w of sorted) {
    for (const ex of w.data.exercises) {
      const sessionBest = bestOf(ex.kind, ex.sets);
      if (!sessionBest) continue; // Done-only and skipped work leaves no numbers
      const entry = { date: w.data.date, text: formatSet(ex, sessionBest) };
      const row = out.find((r) => sameLift(r, ex));
      if (!row) {
        out.push({
          name: ex.name, ...(ex.exerciseKey ? { exerciseKey: ex.exerciseKey } : {}),
          kind: ex.kind, unit: ex.unit, timeUnit: ex.timeUnit,
          sessions: 1,
          first: { set: sessionBest, date: w.data.date, unit: ex.unit },
          best: { set: sessionBest, date: w.data.date, unit: ex.unit },
          last: { set: sessionBest, date: w.data.date, unit: ex.unit },
          entries: [entry],
        });
      } else {
        row.sessions++;
        row.name = ex.name; // the newest name this lift was logged under
        row.unit = ex.unit; // and the newest unit it was logged in (GYM-F-06)
        if (ex.exerciseKey) row.exerciseKey = ex.exerciseKey;
        row.last = { set: sessionBest, date: w.data.date, unit: ex.unit };
        if (beats(ex.kind, sessionBest, row.best.set, { of: ex.unit, than: row.best.unit })) {
          row.best = { set: sessionBest, date: w.data.date, unit: ex.unit };
        }
        row.entries.push(entry);
      }
    }
  }
  for (const r of out) r.entries.reverse(); // newest first for the receipts list
  out.sort((a, b) => b.last.date.localeCompare(a.last.date));
  return out;
}

/**
 * The trend line. One session: just the numbers. More: "first -> latest",
 * with the honest span when it covers real time. Never a percentage, never a
 * decline framing: the numbers ARE the story, whichever way they moved.
 */
export function trendLine(row: HistoryRow): string {
  const ex = { kind: row.kind, unit: row.unit, timeUnit: row.timeUnit };
  // GYM-F-06: both ends of the arrow in the row's current unit.
  const shown = (e: { set: SetLog; unit?: string }) => inUnit(row.kind, e.set, e.unit, row.unit);
  // A fact on the History row, so the whole rule's casing ("115 Lb × 8 →
  // 135 Lb × 8 Over 8 Weeks"; Dave 2026-09-26, the pass-off).
  if (row.sessions === 1) return lineCase(formatSet(ex, shown(row.last)));
  const span = daysBetween(row.first.date, row.last.date);
  const weeks = Math.round(span / 7);
  const arrow = `${formatSet(ex, shown(row.first))} → ${formatSet(ex, shown(row.last))}`;
  return lineCase(weeks >= 2 ? `${arrow} over ${weeks} weeks` : arrow);
}

/** The same trend for a line whose right-hand edge already says the latest set (24 December 2026): where it started, or that it holds.
 *  "From 160 × 8 Over 8 Weeks", "Same for 4 Weeks". Whichever way the number moved it only says where it came from. */
export function trendFrom(row: HistoryRow): string | null {
  if (row.sessions === 1) return null;
  const ex = { kind: row.kind, unit: row.unit, timeUnit: row.timeUnit };
  const at = (e: { set: SetLog; unit?: string }) => shortSet(ex, inUnit(row.kind, e.set, e.unit, row.unit));
  const weeks = Math.round(daysBetween(row.first.date, row.last.date) / 7);
  if (at(row.first) === at(row.last)) return weeks >= 2 ? `Same for ${weeks} Weeks` : null;
  return `From ${at(row.first)}${weeks >= 2 ? ` Over ${weeks} Weeks` : ""}`;
}

/** The latest set, in the lift's own unit. */
export const lastShort = (row: HistoryRow): string => shortSet({ kind: row.kind, unit: row.unit, timeUnit: row.timeUnit }, inUnit(row.kind, row.last.set, row.last.unit, row.unit));

/**
 * THE `done` BLIND SPOT FIX (catalog §4.8): "you've done this 14 times" for
 * work that produces no numbers at all. A COUNT of things that happened --
 * never a streak (no "in a row"), never red, never a target to hit.
 * exerciseHistory skips done-kind work entirely (scoreOf(done) is null, so it
 * has no best to rank), so this counts it separately by name.
 */
export function doneCount(workouts: Workout[], lift: LiftLike): number {
  let n = 0;
  for (const w of workouts) {
    for (const ex of w.data.exercises) {
      if (ex.kind !== "done" || ex.skipped || !sameLiftAnyKind(lift, ex)) continue;
      if (ex.sets.some((s) => s.done && !s.skipped)) n++;
    }
  }
  return n;
}

/**
 * HOW IT MOVED, as a fact (catalog §4.5). Counts observable events already
 * logged against an exercise -- never a prescription, never a percentage,
 * never phrased as decline. Null when nothing has ever been marked, so a
 * screen that reads null renders nothing rather than "0 grinds".
 */
export function movedFact(workouts: Workout[], lift: LiftLike): string | null {
  let grind = 0, missed = 0, total = 0;
  for (const w of workouts) {
    for (const ex of w.data.exercises) {
      if (ex.skipped || !sameLiftAnyKind(lift, ex)) continue;
      for (const s of ex.sets) {
        if (s.skipped || !s.moved) continue;
        total++;
        if (s.moved === "grind") grind++;
        else if (s.moved === "missed") missed++;
      }
    }
  }
  if (total === 0) return null;
  const bits: string[] = [];
  // Live-render audit 2026-09-01 (Dave's screenshot): "a grind 1 of the last
  // 3 sets" is not a sentence, and "1 marked sets" is not a plural. Copy
  // reads as written, so it gets the same review the numbers do.
  if (grind > 0) bits.push(`a grind in ${grind} of the last ${total} ${total === 1 ? "set" : "sets"}`);
  if (missed > 0) bits.push(`missed ${missed} of ${total}`);
  if (bits.length === 0) return total === 1 ? "All clean across the last marked set" : `All clean across the last ${total} marked sets`;
  return bits.map((b, i) => (i === 0 ? b.charAt(0).toUpperCase() + b.slice(1) : b)).join(", ");
}

// THE SESSIONS SEGMENT (Health Push E, H-32). Every finished workout, newest
// first, grouped by the week it fell in: This Week, Last Week, then the
// month (with the year once it is not this one). Minutes exclude a parked
// stretch, the way the receipt counts them; sets are working sets logged.
export interface SessionRow {
  workout: Workout;
  date: string;
  minutes: number;
  sets: number;
}
export interface SessionGroup { label: string; rows: SessionRow[] }

function mondayOfDay(day: string): string {
  const d = new Date(day + "T00:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function weekLabel(date: string, today: string): string {
  const thisMonday = mondayOfDay(today);
  const monday = mondayOfDay(date);
  if (monday === thisMonday) return "This Week";
  if (daysBetween(monday, thisMonday) === 7) return "Last Week";
  const d = new Date(date + "T00:00:00");
  const month = d.toLocaleDateString([], { month: "long" });
  return d.getFullYear() === new Date(today + "T00:00:00").getFullYear() ? month : month + " " + d.getFullYear();
}

export function sessionGroups(workouts: Workout[], today: string): SessionGroup[] {
  const sorted = [...workouts].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.data.startedAt - a.data.startedAt);
  const groups: SessionGroup[] = [];
  for (const w of sorted) {
    const label = weekLabel(w.data.date, today);
    const sets = w.data.exercises.reduce((n, ex) => ex.skipped ? n : n + ex.sets.filter((s) => !s.skipped && !s.warmup && !s.drop).length, 0);
    const minutes = Math.max(1, Math.round((w.data.endedAt - w.data.startedAt - (w.data.pausedMs ?? 0)) / 60000));
    const row: SessionRow = { workout: w, date: w.data.date, minutes, sets };
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.rows.push(row);
    else groups.push({ label, rows: [row] });
  }
  return groups;
}
