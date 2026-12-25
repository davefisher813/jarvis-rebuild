import type { Goal } from "../life/types";
import { comebackLine, goalEvidenceDays, heavyWord } from "../review/life";
import { openWorkOf } from "../today/goalPulse";
import { HEALTH_LABEL, healthOf, measureState, type MeasureContext } from "./measure";

// ONE READING OF A GOAL (25 December 2026). Goals said "0 of 12, On Track" and "0 of 3 This Week, Behind" while Needs You said
// "No Tasks Yet" for the same two goals, because Needs You counted tasks and never read the goal's own measure. What a goal's row
// says is decided here, once, and every page that names a goal asks this.

export interface GoalWord { text: string; tone: "good" | "warn" }

/** Only what is out of the ordinary: a comeback, work that is not moving, Behind or Idle. Null when nothing is. */
function goalExtra(goal: Goal, ctx: MeasureContext): GoalWord | null {
  const back = comebackLine(goalEvidenceDays(goal, ctx.reach, ctx.samples), ctx.today);
  if (back) return { text: back, tone: "good" };
  const open = openWorkOf(ctx.reach);
  const health = healthOf(goal, measureState(goal.data.measure, ctx), goal.data.measure, ctx, open);
  const heavy = heavyWord(health, open > 0);
  if (heavy) return { text: heavy, tone: "warn" };
  return health === "behind" || health === "idle" ? { text: HEALTH_LABEL[health], tone: "warn" } : null;
}

/** The goal's one status word: what is out of the ordinary, or On Track or Done. Null for a goal with no measure and no work. */
export function goalStatus(goal: Goal, ctx: MeasureContext): GoalWord | null {
  const extra = goalExtra(goal, ctx);
  if (extra) return extra;
  const health = healthOf(goal, measureState(goal.data.measure, ctx), goal.data.measure, ctx, openWorkOf(ctx.reach));
  return health === "done" || health === "on_track" ? { text: HEALTH_LABEL[health], tone: "good" } : null;
}
