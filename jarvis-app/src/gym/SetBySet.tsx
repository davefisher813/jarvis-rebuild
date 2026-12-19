import type { SetEntry, SetLog, WorkoutExercise } from "./types";
import { formatSet } from "./measures";
import { lineCase, liftTitle } from "../shared/casing";

// PICK k, SET BY SET (Dave's final picks, 2026-12-19, "My pick. See exactly
// where the reps changed without opening another screen."). The spec, word for
// word: "Keep the original prescription above each set strip. One cell per
// logged set, in order. Mark changed values with a filled cell. Show a skipped
// exercise once."
//
// The original prescription is the plan the session was started with
// (`WorkoutExercise.plan`, copied in at start, so a later program edit never
// rewrites it). An older record with no plan shows no plan line: a row with
// nothing to say shows nothing.

const working = (s: SetEntry) => !s.warmup && !s.drop && !s.skipped;

/** The numbers a set is compared on. */
const same = (a: SetLog, b: SetLog) =>
  (a.w ?? null) === (b.w ?? null) && (a.r ?? null) === (b.r ?? null) && (a.v ?? null) === (b.v ?? null) && (a.t ?? null) === (b.t ?? null);

export interface SetCell { key: string; text: string; changed: boolean; kind: "work" | "warm" | "drop" }

/** One cell per logged set, in order. A working set is compared against the
 *  planned working set at the same position; a set past the plan is changed;
 *  warm-ups and drops are logged work but were never prescribed, so they are
 *  never marked. */
export function setCells(e: WorkoutExercise): SetCell[] {
  const plan = (e.plan ?? []).filter(working);
  const fx = { kind: e.kind, unit: e.unit, timeUnit: e.timeUnit, sided: e.sided };
  let n = 0;
  return e.sets.filter((s) => !s.skipped).map((s) => {
    const text = lineCase(formatSet(fx, s));
    if (s.warmup) return { key: s.id, text, changed: false, kind: "warm" };
    if (s.drop) return { key: s.id, text, changed: false, kind: "drop" };
    const p = plan[n++];
    return { key: s.id, text, changed: plan.length > 0 && (!p || !same(p, s)), kind: "work" };
  });
}

/** The prescription above the strip: "3 Sets · 90 Lb × 8" when every planned
 *  set is the same, else each planned set in order. Empty for no plan. */
export function planFacts(e: WorkoutExercise): string[] {
  const plan = (e.plan ?? []).filter(working);
  if (plan.length === 0) return [];
  const fx = { kind: e.kind, unit: e.unit, timeUnit: e.timeUnit, sided: e.sided };
  const words = plan.map((s) => lineCase(formatSet(fx, s)));
  if (words.every((w) => w === words[0])) return [plan.length === 1 ? "1 Set" : `${plan.length} Sets`, words[0]!];
  return words;
}

/** Skipped outright: the exercise is marked skipped, or nothing was logged. */
const skippedWhole = (e: WorkoutExercise) => e.skipped === true || e.sets.every((s) => s.skipped);

/** `inset` keeps the page's side margin; a sheet that already has one passes false. */
export default function SetBySet({ exercises, inset = true }: { exercises: WorkoutExercise[]; inset?: boolean }) {
  if (exercises.length === 0) return null;
  const card = (
    <div className="card sbs">
      {exercises.map((e, i) => {
        const name = liftTitle(e.name);
        if (skippedWhole(e)) {
          return (
            <div className="sbs-ex sbs-skipped" key={e.exerciseId + i}>
              <span className="sbs-name">{name}</span>
              <span className="sbs-skip">Skipped</span>
            </div>
          );
        }
        const plan = planFacts(e);
        const cells = setCells(e);
        return (
          <div className="sbs-ex" key={e.exerciseId + i}>
            <div className="sbs-name">{name}</div>
            {plan.length > 0 && (
              <div className="sbs-plan" aria-label={"Plan: " + plan.join(", ")}>
                <span className="sbs-plan-k">Plan</span>
                <span className="sbs-facts">{plan.map((f, j) => <span key={j}>{f}</span>)}</span>
              </div>
            )}
            <ol className="sbs-cells">
              {cells.map((c) => (
                <li key={c.key} className={"sbs-cell" + (c.changed ? " is-changed" : "") + (c.kind !== "work" ? " is-" + c.kind : "")}
                  aria-label={c.text + (c.changed ? ", Changed" : "") + (c.kind === "warm" ? ", Warm-Up" : c.kind === "drop" ? ", Drop" : "")}>
                  {c.text}
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
  return inset ? <div className="pad-x">{card}</div> : card;
}
