import type { Exercise, SetEntry, Workout } from "./types";
import type { LiveSession } from "./liveSession";
import { lastSessionFor, type LastSessionHit } from "./prs";
import { suggestFor, inSessionAdjust, fillable, type Suggestion, type SuggestOptions } from "./progression";
import { suggestOptionsFor } from "./suggestOptions";
import { overloadApplyOf, type GymSettings } from "./settings";
import { nextSetEntry } from "./nextSet";
import { setCount, type SetCount } from "./stateWord";
import { blankEntry } from "./strip";

// WHAT A LIFT OPENS ITS NEXT WORKING SET AT, one answer for every lift that asks (24 December 2026). The session screen worked this
// out for the lift it stood on; two lifts taking turns now stand on one page, so the partner's numbers come from the same place and
// can never be a different guess from the one its own page would make. Nothing here is new arithmetic: it was SessionScreen's.

export interface Opening {
  /** The plan less what was trimmed for today. */
  planEx: Exercise;
  /** His place in the plan: working sets, skipped ones included. */
  workLogged: number;
  count: SetCount;
  /** The last session with this lift, this workout day first. */
  seedHit: LastSessionHit | null;
  suggestOpts: SuggestOptions;
  suggestion: Suggestion | null;
  /** What it would open at without the step: the set before, or last time, or the plan. */
  seededWork: SetEntry | null;
  /** The step is already in the numbers. */
  prefillStep: boolean;
  workSeed: SetEntry | null;
}

export function openingFor(a: {
  live: Pick<LiveSession, "dayId" | "date" | "trims" | "lighter">;
  exercise: Exercise;
  exerciseId: string;
  logged: SetEntry[];
  history: Workout[];
  settings: GymSettings;
  backOffWeek?: boolean;
  /** A stall he answered on this lift, for this workout. */
  stallDone?: boolean;
}): Opening {
  const { live, exercise, logged, history } = a;
  const trim = live.trims?.[exercise.id] ?? 0;
  const planEx = trim > 0 ? { ...exercise, sets: exercise.sets.slice(0, Math.max(0, exercise.sets.length - trim)) } : exercise;
  // A drop segment is not a working set, so it never advances the place in the plan.
  const workLogged = logged.filter((s) => !s.warmup && !s.drop).length;
  const answered = live.lighter?.[a.exerciseId] ?? live.lighter?.week;
  const suggestOpts: SuggestOptions = {
    ...suggestOptionsFor(exercise, { dayId: live.dayId, today: live.date, ...(a.backOffWeek ? { backOffWeek: true } : {}) }),
    // His answer to a proposed lighter workout, kept on the live session.
    ...(answered ? { lighter: answered } : {}),
  };
  const read = workLogged === 0 ? suggestFor(history, exercise, suggestOpts) : inSessionAdjust(history, exercise, logged, suggestOpts);
  const suggestion = read?.kind === "stall" && a.stallDone ? null : read;
  const seedHit = lastSessionFor(history, exercise, exercise.kind, { preferDayId: live.dayId });
  const seededWork = nextSetEntry({ plan: planEx, logged, lastSession: seedHit?.sets ?? null });
  const prefillStep = overloadApplyOf(a.settings) === "prefill" && (workLogged === 0 || workLogged === 1) && fillable(suggestion) && !suggestion.declined;
  const workSeed = prefillStep && fillable(suggestion) ? { ...(seededWork ?? blankEntry()), ...suggestion.next } : seededWork;
  return { planEx, workLogged, count: setCount(logged, planEx.sets.length), seedHit, suggestOpts, suggestion, seededWork, prefillStep, workSeed };
}
