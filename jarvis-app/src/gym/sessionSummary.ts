import type { Exercise, Program, SetEntry, SetLog, Workout, WorkoutExercise } from "./types";
import { lastSessionFor, receiptFor } from "./prs";
import { beats, formatSet, inUnit, loadStyleOf, scoreOf, shortSet } from "./measures";
import { sameLift, liftRef } from "./identity";
import { suggestFor, type SuggestOptions } from "./progression";
import { nextDayFor } from "./nextDay";
import { todayDow } from "./pins";
import { workoutMinutes } from "./summary";
import { durationOf } from "../insights/analytics";
import { lineCase, liftTitle, workoutTitle } from "../shared/casing";
import { shortDate } from "../shared/dateFormat";

// THE SESSION SUMMARY, READ FROM THE RECORDS (24 December 2026). One finished workout said back: how long, how many sets, what beat a best,
// each lift against the last time it was trained, and what the step rule will open it at next. Nothing is stored and nothing is new
// arithmetic: a best is the receipt's own (prs.ts), last time is the one the live workout names, and Next Time is the same rule under the
// same settings the next workout reads, so the page cannot promise a number the workout does not open at.
//
// Facts, never a verdict. A lift that went down shows both numbers and no word for it (history.ts: "never a decline framing"), and there
// is no reading of the person anywhere here.

export interface LiftLine { key: string; name: string; best: boolean; facts: string[] }
export interface NextLine { key: string; name: string; facts: string[]; /** The step rule leaves this one to him on the day. */ call?: boolean }
export interface SessionSummary {
  title: string;
  /** Working sets he did. */
  sets: number;
  bests: number;
  /** Minutes trained, or null when the record cannot say (typed in later, or a quick log with no length). */
  minutes: number | null;
  /** The recorded length runs far past the last set, so it is not repeated as a fact. */
  flagged: boolean;
  lead: string;
  lifts: LiftLine[];
  next: NextLine[];
  /** The step rule will offer a lighter workout before these (it asks, once, on the day). */
  lighter: boolean;
  /** The workout that comes after this one, only on the newest workout. */
  upNext: { dayId: string; name: string; facts: string[] } | null;
}

export interface SummaryInput {
  workout: Workout;
  /** Every saved workout, this one included, oldest first. */
  workouts: Workout[];
  programs: Program[];
  /** The program the next workout is read from. */
  active: Program | null;
  today: string;
  /** Celebrations off means no best is called out, as on the receipt. */
  celebrations?: boolean;
  options: (ex: Exercise, at: { dayId: string; today: string; backOffWeek?: boolean }) => SuggestOptions;
}

const done = (s: SetEntry) => !s.skipped && !s.warmup && !s.drop;
/** Earlier than this one: by its day, then by when it started. */
const order = (a: Workout, b: Workout) => a.data.date.localeCompare(b.data.date) || a.data.startedAt - b.data.startedAt;
const trim = (n: number) => String(Number(n.toFixed(2)));
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** The best of some sets, counted the way the lift is counted: on an assisted machine the lighter number is the better one. */
export const bestSet = (e: WorkoutExercise, sets: readonly SetLog[]): SetLog | null => {
  const style = loadStyleOf(e);
  return sets.reduce<SetLog | null>((b, s) => (s.skipped || !scoreOf(e.kind, s, e.unit, style) || (b && !beats(e.kind, s, b, {}, { of: style, than: style })) ? b : s), null);
};

/** THE WORKOUT IN ONE LINE (drawing A, 30 December 2026): its first two lifts with a number, each with its best set. The name is cut to
 *  the word he would say ("Bench 185 × 5"), never when that would make two lifts read the same. */
export function headLifts(w: Workout): string[] {
  const said = w.data.exercises.flatMap((e) => {
    const top = e.skipped ? null : bestSet(e, e.sets.filter((s) => !s.warmup && !s.drop));
    return top ? [{ name: liftTitle(e.name), set: shortSet(e, top) }] : [];
  }).slice(0, 2);
  const short = said.map((x) => sayLift(x.name));
  return said.map((x, i) => `${new Set(short).size === short.length ? short[i] : x.name} ${x.set}`);
}
/** "Incline Dumbbell Press" is "Incline", "Barbell Row" is "Row". A press named for its muscle or machine keeps the word: "Leg" is no lift. */
export function sayLift(name: string): string {
  const bare = name.replace(/\b(?:Barbell|Dumbbell|Kettlebell|Cable|Machine|Smith)\b/g, " ").replace(/\s+/g, " ").trim();
  return bare.replace(/^((?:Incline |Decline )?Bench|Incline|Decline) Press$/, "$1") || name;
}

function against(e: WorkoutExercise, before: Workout[], dayId: string): string[] | null {
  const top = bestSet(e, e.sets);
  if (!top) return e.kind === "done" && e.sets.some((s) => s.done && !s.skipped) ? ["Done"] : null;
  const said = lineCase(formatSet(e, top));
  const hit = lastSessionFor(before, e, e.kind, { preferDayId: dayId });
  // Both numbers in this workout's unit, or 100 kg against 225 lb reads as a change it was not.
  const was = hit ? bestSet(e, hit.sets.map((s) => inUnit(e.kind, s, hit.fx.unit, e.unit))) : null;
  if (!hit || !was) return [said, "First Time Logged"];
  const on = shortDate(hit.date), then = lineCase(formatSet(e, was));
  if (then === said) return [said, `Same as ${on}`];
  const w = (top.w ?? 0) - (was.w ?? 0), r = (top.r ?? 0) - (was.r ?? 0);
  // Only a gain is counted out loud. Anything else is the two numbers, side by side.
  const style = loadStyleOf(e);
  const up = !beats(e.kind, top, was, {}, { of: style, than: style }) ? null
    : e.kind === "weight_reps" && w > 0 ? lineCase(`up ${trim(w)} ${e.unit ?? "lb"}`)
      : (e.kind === "weight_reps" || e.kind === "reps") && w === 0 && r > 0 ? lineCase(`up ${plural(r, "rep")}`) : null;
  return [said, ...(up ? [up] : []), `${on} Was ${then}`];
}

/** The lift as his program plans it now, wherever it sits, or as it was planned on the day. Never planned, there is nothing to step. */
function planned(e: WorkoutExercise, w: Workout, programs: Program[]): { ex: Exercise; backOff: boolean } | null {
  const ref = liftRef(e, e.kind);
  const own = programs.filter((p) => p.id === w.data.programId);
  for (const p of own) for (const week of p.data.weeks) for (const d of week.days) {
    if (d.id !== w.data.dayId) continue;
    const hit = d.exercises.find((x) => x.id === e.exerciseId) ?? d.exercises.find((x) => sameLift(ref, x));
    if (hit) return { ex: hit, backOff: !!week.backOff };
  }
  if (!e.plan?.length) return null;
  const { exerciseId, name, kind, unit, timeUnit, exerciseKey, equipment, counted, sided } = e;
  return { ex: { id: exerciseId, name, kind, sets: e.plan, ...(unit ? { unit } : {}), ...(timeUnit ? { timeUnit } : {}), ...(exerciseKey ? { exerciseKey } : {}), ...(equipment ? { equipment } : {}), ...(counted ? { counted } : {}), ...(sided ? { sided } : {}) } as Exercise, backOff: false };
}

/** The lifts that beat a best in this workout. A first time has nothing to beat, so it is not one. The history's count and this page's own
 *  sentence both read it here, so the list never promises a best the workout does not show. */
export const newBests = (w: Workout, before: Workout[]) =>
  receiptFor(w.data.exercises, before, w.data.startedAt, w.data.endedAt, w.data.pausedMs ?? 0).prs.filter((h) => h.from !== null);

export function sessionSummary(o: SummaryInput): SessionSummary {
  const { workout: w, today } = o;
  const all = [...o.workouts.filter((x) => x.id !== w.id), w].sort(order);
  const at = all.findIndex((x) => x.id === w.id);
  const before = all.slice(0, at), after = all.slice(at + 1);
  const did = w.data.exercises.filter((e) => !e.skipped && e.sets.some((s) => !s.skipped));
  const hits = o.celebrations === false ? [] : newBests(w, before);
  const sets = did.reduce((n, e) => n + e.sets.filter(done).length, 0);
  const dur = durationOf(w.data);
  const timed = !w.data.backdated && w.data.endedAt - w.data.startedAt >= 60_000;
  const minutes = timed && !dur.flagged ? workoutMinutes(w.data) : null;
  const lead = (minutes ? "Trained for " : "Logged ") + [minutes ? plural(minutes, "minute") : "", plural(sets, "set"), hits.length ? plural(hits.length, "new best", "new bests") : ""].filter(Boolean).join(", ") + ".";

  const lifts: LiftLine[] = [];
  const next: NextLine[] = [];
  let lighter = false;
  did.forEach((e, i) => {
    const facts = against(e, before, w.data.dayId);
    const key = e.exerciseId + i, name = liftTitle(e.name);
    if (facts) lifts.push({ key, name, best: hits.some((h) => h.name === e.name), facts });
    // Trained again since: what came next is already in the log, so nothing is promised for it here.
    const ref = liftRef(e, e.kind);
    if (after.some((x) => x.data.exercises.some((y) => sameLift(ref, y) && !y.skipped && y.sets.some(done)))) return;
    const p = planned(e, w, o.programs);
    if (!p) return;
    const s = suggestFor(all, p.ex, o.options(p.ex, { dayId: w.data.dayId, today, ...(p.backOff ? { backOffWeek: true } : {}) }));
    if (!s) return;
    const open = lineCase(formatSet(p.ex, s.next));
    next.push({ key, name, ...(s.kind === "stall" ? { call: true, facts: ["Your Call on the Day", s.reason[1]!] } : { facts: [open, s.reason[1]!] }) });
    lighter ||= !!s.lighter;
  });

  const dow = todayDow(new Date(today + "T12:00:00"));
  const coming = after.length === 0 ? nextDayFor(o.active, all, dow, today) : null;
  const upNext = coming && coming.day.exercises.length > 0
    ? { dayId: coming.day.id, name: workoutTitle(coming.day.name), facts: ["Next Workout", ...(coming.when ? [lineCase(coming.when)] : []), lineCase(plural(coming.day.exercises.length, "exercise"))] }
    : null;
  return { title: workoutTitle(w.data.dayName), sets, bests: hits.length, minutes, flagged: timed && dur.flagged, lead, lifts, next, lighter, upNext };
}
