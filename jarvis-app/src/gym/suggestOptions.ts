import type { Exercise } from "./types";
import type { SuggestOptions } from "./progression";
import { loadStyleOf, plateMath, styleSummary, weightStep } from "./equipment";
import { rackIn } from "./ramp";
import { overloadTargetsOf, rackFrom, readGymSettings } from "./settings";
import { readHealthSettings } from "../health/settings";

/** WHAT THE STEP RULE IS READ UNDER, one place (24 December 2026). The live workout, the Session Summary's Next Time and the coach all ask
 *  progression.ts the same question, so they hand it the same settings: the number the summary names is the number the next workout opens at. */
export function suggestOptionsFor(exercise: Exercise, at: { dayId: string; today: string; backOffWeek?: boolean }): SuggestOptions {
  const settings = readGymSettings(), style = loadStyleOf(exercise);
  return {
    mode: readHealthSettings().progression,
    // The session the Last header names, this workout day's own first (2026-09-29), so "Last" and "Suggested" are built on the same lift.
    preferDayId: at.dayId,
    // The smallest real jump: a PAIR of the smallest plates on anything you load plates onto (2026-09-14), the stack's own step on a
    // machine, and the engine's 2.5 default for anything that named no equipment.
    ...(plateMath(style).offer ? { smallestJump: Math.min(...rackIn(rackFrom(settings), exercise.unit).plates) * 2 } : style.equipment ? { smallestJump: weightStep(style, exercise.unit) } : {}),
    ...(style.equipment ? { equipmentLabel: styleSummary(style) } : {}),
    // The program week's word, the sets setting, and the day the week is counted from (section 10, 2026-10-17).
    ...(at.backOffWeek ? { backOffWeek: true } : {}),
    targets: overloadTargetsOf(settings),
    today: at.today,
  };
}
