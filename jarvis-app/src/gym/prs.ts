import type { Workout, SetLog, SetEntry, MeasureKind, WorkoutExercise } from "./types";
import { beats, hasVolume, setVolume, formatSet, scoreOf, inUnit, LB_PER_KG } from "./measures";
import { loadStyleOf, type LoadStyle } from "./equipment";
import { liftRef, sameLift, type LiftLike } from "./identity";

// PRs and the finish receipt. Every number here is DERIVED from logged work.
// The app never prescribes ("try 140"); it reports what happened and what the
// user's own best is.

/** GYM-F-06 (2026-09-05): the best carries the unit it was logged in, so a
 *  caller rendering it in the lift's CURRENT unit converts rather than
 *  printing last session's number under this session's label. */
export interface BestEntry {
  set: SetLog;
  date: string;
  unit?: string;
  /** How that set was counted (2026-09-14). Carried with the record, not
   *  read off the exercise as it stands today, because the whole point is
   *  that the convention may since have changed. */
  style?: LoadStyle;
}

/**
 * The best prior entry for one lift.
 *
 * GYM-F-04 (2026-09-05): `lift` is the exercise itself where the caller has
 * it, so a rename keeps its history through the library's exerciseKey; a bare
 * name still works and still matches by name, exactly as before.
 *
 * distance_time compares only against the SAME distance: a faster mile is not
 * a record against a slower ten-miler.
 */
export function bestBefore(
  history: Workout[],
  lift: LiftLike,
  kind: MeasureKind,
  opts: { sameDistanceAs?: number } = {},
): BestEntry | null {
  const ref = liftRef(lift, kind);
  let best: BestEntry | null = null;
  for (const w of history) {
    for (const ex of w.data.exercises) {
      if (!sameLift(ref, ex)) continue; // kind change = fresh history
      for (const s of ex.sets) {
        if (s.skipped) continue;
        const style = loadStyleOf(ex);
        if (!scoreOf(kind, s, ex.unit, style)) continue;
        if (kind === "distance_time" && opts.sameDistanceAs != null && (s.v ?? 0) !== opts.sameDistanceAs) continue;
        // GYM-F-06: both sides in pounds before they are compared at all.
        // 2026-09-14: and counted the same way before they are compared at
        // all -- a lift moved from a stack to a plate machine must not hand
        // out a record for the change of machine, and an assisted lift's
        // best is its LIGHTEST set, not its heaviest.
        if (!best || beats(kind, s, best.set, { of: ex.unit, than: best.unit }, { of: style, than: best.style })) {
          best = { set: s, date: w.data.date, unit: ex.unit, style };
        }
      }
    }
  }
  return best;
}

/** Is this entry a new personal best? A first-ever measured entry counts. */
export function isPR(history: Workout[], lift: LiftLike, kind: MeasureKind, candidate: SetLog): boolean {
  if (candidate.skipped) return false;
  // GYM-F-06: the candidate's own unit rides on the lift the caller handed in,
  // so 105 kg x 5 is judged against a 225 lb best as the 231 lb it is.
  const unit = typeof lift === "string" ? undefined : lift.unit;
  const style = typeof lift === "string" ? {} : loadStyleOf(lift);
  if (!scoreOf(kind, candidate, unit, style)) return false;
  const best = bestBefore(history, lift, kind, kind === "distance_time" ? { sameDistanceAs: candidate.v ?? 0 } : {});
  if (!best) return true; // first time on this exercise is its own moment
  return beats(kind, candidate, best.set, { of: unit, than: best.unit }, { of: style, than: best.style });
}

export interface PRHit { name: string; text: string; from: string | null }

export interface Receipt {
  minutes: number;
  exercises: number;
  volume: number; // 0 when nothing had weight; the tile hides rather than lying
  volumeUnit: string | null;
  prs: PRHit[];
  /** THE `done` BLIND SPOT FIX (catalog §4.8). Sets logged in a kind other
   *  than weight_reps and done -- reps, rounds, timed or measured work. A
   *  second receipt tile so a speed or conditioning day is not left with
   *  nothing to show for itself just because it moved no weight. */
  otherSets: number;
  /** `done`-kind exercises logged this session, by NAME -- arm care and
   *  mobility get a receipt line of their own, not just folded into the
   *  exercise count. */
  doneNames: string[];
  /** D12: any goal (lift or training) that crossed from not-met to met
   *  BECAUSE of this session -- the celebration. receiptFor itself has no
   *  idea goals exist (it is a pure function of the workout + history, same
   *  as always); GymFlow.finish computes this separately, against the SAME
   *  before/after evidence goalMeasures.ts already reads, and attaches it
   *  here so ReceiptSheet has one Receipt to read, not two data sources. */
  /*  ...and it carries the goal's id because hitting the number is no longer
   *  the same as closing the goal out. Dave 2026-09-09: "Projects and goals
   *  are automatically clearing as done without my consent. Unless the user
   *  says otherwise a done confirmation should be MANDATORY to clear items."
   *  The receipt celebrates the hit and offers the close-out; he taps it. */
  goalHits: { id: string; title: string; line: string }[];
}

/**
 * The finish receipt. Volume is the secret weapon (a real number that feels
 * enormous, and a beginner racks it up on day one), but it is only spoken when
 * real weight work happened: a speed day does not get an invented "lbs moved".
 */
export function receiptFor(
  exercises: WorkoutExercise[],
  history: Workout[],
  startedAt: number,
  endedAt: number,
  /** H-52: parked time, excluded from the minutes. */
  pausedMs = 0,
): Receipt {
  let volume = 0;
  let volumeUnit: string | null = null;
  const prs: PRHit[] = [];
  const doneNames: string[] = [];
  let done = 0;
  let otherSets = 0;

  for (const ex of exercises) {
    const logged = ex.sets.filter((s) => !s.skipped);
    if (ex.skipped || logged.length === 0) continue;
    done++;
    if (hasVolume(ex.kind)) {
      // GYM-F-06: every set is summed in pounds and the total is converted
      // once, into the unit of the session's first weighted lift. A day with
      // Bench in lb and Squat in kg used to add the two raw numbers together
      // and print the sum under one label.
      // 2026-09-14: counted the way the lift is counted, so a pair of
      // dumbbells is the pair and a per-side machine is both sides.
      for (const s of logged) volume += setVolume(ex.kind, s, ex.unit, loadStyleOf(ex));
      volumeUnit = volumeUnit ?? ex.unit ?? "lb";
    } else if (ex.kind === "done") {
      doneNames.push(ex.name);
    } else {
      otherSets += logged.length;
    }
    // One PR line per exercise: the best entry of the session, if it beat
    // everything before it.
    let bestOfSession: SetLog | null = null;
    const exStyle = loadStyleOf(ex);
    // A warm-up or a drop holds no best (scoreOf), so it cannot stand first and shut the real sets out: a lift warmed up for never earned its
    // record until 24 December 2026.
    for (const s of logged) if (scoreOf(ex.kind, s, ex.unit, exStyle) && (!bestOfSession || beats(ex.kind, s, bestOfSession, {}, { of: exStyle, than: exStyle }))) bestOfSession = s;
    if (bestOfSession && isPR(history, ex, ex.kind, bestOfSession)) {
      const prior = bestBefore(history, ex, ex.kind, ex.kind === "distance_time" ? { sameDistanceAs: bestOfSession.v ?? 0 } : {});
      prs.push({
        name: ex.name,
        text: formatSet(ex, bestOfSession),
        // The old best is spoken in THIS session's unit (GYM-F-06).
        from: prior ? formatSet(ex, inUnit(ex.kind, prior.set, prior.unit, ex.unit)) : null,
      });
    }
  }

  return {
    minutes: Math.max(1, Math.round((endedAt - startedAt - pausedMs) / 60000)),
    exercises: done,
    volume: Math.round(volumeUnit === "kg" ? volume / LB_PER_KG : volume),
    volumeUnit: volume > 0 ? volumeUnit : null,
    prs,
    otherSets,
    doneNames,
    goalHits: [], // GymFlow.finish attaches the real list once it has the goal list
  };
}

/**
 * The in-session PR pill (audit 2026-08-25). isPR judges against SAVED
 * history only, so on a new exercise every set wore the pill: the second
 * 135 x 8 "beat" a best that had not been written yet, and three pills on
 * one screen said more than the receipt, which correctly counts one. A set
 * earns the pill only if it also beats every EARLIER set logged this
 * session; a tie keeps the first pill and no other.
 */
export function isSessionPR(
  history: Workout[],
  lift: LiftLike,
  kind: MeasureKind,
  sets: SetLog[],
  i: number,
): boolean {
  const s = sets[i];
  if (!s || !isPR(history, lift, kind, s)) return false;
  for (let j = 0; j < i; j++) {
    const prev = sets[j];
    if (!prev || prev.skipped || !scoreOf(kind, prev)) continue;
    if (!beats(kind, s, prev)) return false; // an earlier set already stands
  }
  return true;
}

/**
 * LAST TIME, ALWAYS IN SIGHT -- D2 (Training Catalog V2, approved
 * 2026-08-31). The most recent session that actually trained this exercise:
 * its date, its logged sets in order (skipped chips filtered -- there is
 * nothing to match against a set that didn't happen), and the format
 * context to render them with. Per-set ghosts pair positionally: ghost for
 * chip i is sets[i], the Hevy convention.
 */
export interface LastSessionHit {
  date: string;
  fx: { kind: MeasureKind; unit?: string; timeUnit?: string };
  sets: SetEntry[];
}

/** THE WEEK PRIOR FIRST (2026-09-27, Dave: "autofill while logging during
 *  workouts should default to the week prior when there's nothing there and
 *  then to the prior set once you are working out"). Given `preferDayId`,
 *  the last time THIS workout day trained the lift wins over a more recent
 *  session of some other day: a light bench on Thursday is not what Push
 *  Day's first set should open at. With no such session, the most recent one
 *  of any day answers, exactly as before. */
export function lastSessionFor(history: Workout[], lift: LiftLike, kind: MeasureKind, opts: { preferDayId?: string } = {}): LastSessionHit | null {
  if (opts.preferDayId) {
    const sameDay = history.filter((w) => w.data.dayId === opts.preferDayId);
    const hit = sameDay.length ? lastSessionFor(sameDay, lift, kind) : null;
    if (hit) return hit;
  }
  const ref = liftRef(lift, kind);
  for (let i = history.length - 1; i >= 0; i--) {
    const w = history[i]!;
    const ex = w.data.exercises.find((e) => sameLift(ref, e));
    // Working sets only: a warm-up is not what happened last time (D3-A).
    const logged = ex?.sets.filter((s) => !s.skipped && !s.warmup && !s.drop) ?? [];
    if (ex && logged.length) {
      // GYM-F-06 (2026-09-05): spoken in the unit the lift is in NOW, so the
      // "Last:" line under each ghost, and tap-to-match, cannot hand back a kg
      // number wearing an lb label. A caller that named no unit gets the
      // session's own, exactly as before.
      const to = ref.unit ?? ex.unit;
      return {
        date: w.data.date,
        fx: { kind: ex.kind, unit: to, timeUnit: ex.timeUnit },
        sets: logged.map((s) => inUnit(ex.kind, s, ex.unit, to) as SetEntry),
      };
    }
  }
  return null;
}

/** HIS OWN WARM-UPS, FROM LAST TIME (Dave 2026-10-15; defect I, 2026-10-17).
 *  The Warm-Up side of the Now card opened on a computed ramp (40, 60, 85
 *  percent) while the warm-ups he actually did last session sat in history
 *  with `warmup: true`, dropped by lastSessionFor because they are not the
 *  work. They are exactly what a warm-up should open at. The same session
 *  the Last line and the prefill read (this workout day's own first, else the
 *  newest), its warm-ups in order, skipped ones left out, spoken in the unit
 *  the lift is in now. Empty when that session logged none, or when nothing
 *  has ever been logged. */
export function lastWarmupsFor(history: Workout[], lift: LiftLike, kind: MeasureKind, opts: { preferDayId?: string } = {}): SetEntry[] {
  if (opts.preferDayId) {
    const sameDay = history.filter((w) => w.data.dayId === opts.preferDayId);
    if (sameDay.length && lastSessionFor(sameDay, lift, kind)) return lastWarmupsFor(sameDay, lift, kind);
  }
  const ref = liftRef(lift, kind);
  for (let i = history.length - 1; i >= 0; i--) {
    const w = history[i]!;
    const ex = w.data.exercises.find((e) => sameLift(ref, e));
    const logged = ex?.sets.filter((s) => !s.skipped && !s.warmup && !s.drop) ?? [];
    if (!ex || !logged.length) continue;
    const to = ref.unit ?? ex.unit;
    return ex.sets.filter((s) => s.warmup && !s.skipped).map((s) => inUnit(ex.kind, s, ex.unit, to) as SetEntry);
  }
  return [];
}

/**
 * The D2-C header line: the whole last session, compact, plus the all-time
 * best. A same-weight strip compresses to "275 lb × 5, 5, 4"; anything else
 * lists every set. Best stays quiet for
 * distance_time -- records there are per-distance, and one line must not
 * compare a mile to a ten-miler.
 */
export interface LastHeader { last: string; date: string; best: string | null }

export function lastHeader(history: Workout[], lift: LiftLike, kind: MeasureKind, opts: { preferDayId?: string } = {}): LastHeader | null {
  const hit = lastSessionFor(history, lift, kind, opts);
  if (!hit) return null;
  const { fx, sets } = hit;
  let last: string;
  const sameWeight = kind === "weight_reps" && sets.length > 1 &&
    sets.every((s) => (s.w ?? 0) > 0 && s.w === sets[0]!.w && (s.r ?? 0) > 0);
  if (sameWeight) {
    last = formatSet(fx, sets[0]!) + sets.slice(1).map((s) => `, ${s.r}`).join("");
  } else {
    last = sets.map((s) => formatSet(fx, s)).join(", ");
  }
  // GYM-F-06 (2026-09-05): the all-time best used to be printed with the LAST
  // session's unit label glued onto whatever number it was logged in, so
  // "Best: 225 kg x 5" showed a 225 lb best on a lift now in kg. Converted.
  const best = kind === "distance_time" ? null : bestBefore(history, lift, kind);
  return { last, date: hit.date, best: best ? formatSet(fx, inUnit(kind, best.set, best.unit, fx.unit)) : null };
}

// GYM-F-28 (2026-09-05): lastTimeLine had no caller. lastHeader above
// supersedes it: same last session, plus the date and the all-time best the
// header actually draws.
