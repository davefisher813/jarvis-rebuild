import type { Workout } from "../gym/types";
import type { MetricDef, MetricLog } from "../gym/metrics";
import { lineCase } from "../shared/casing";
import { periodFor, periodOverview, previousPeriod, hoursLabel } from "../insights/analytics";
import { comparableGain, gainLine, type RepGain } from "../insights/findings";
import { chartableExercises } from "../gym/chartData";
import type { BriefRow } from "./stackLife";

// HEALTH SPEAKS IN THE BRIEFING, IN WORDS (remodel stage 6, Alfred's audit item 14: "Insights belong in the Briefing, in words.
// Raw numbers stay one tap inside the module."). Up to three lines about the last seven days, each one the same derivation the
// Health page's own findings draw (insights/findings, insights/analytics), so the Briefing never says what Health would not:
//   1. the lift that moved most at a comparable rep count, in words ("Up 10 Lb at 5 Reps Since Dec 2");
//   2. sleep over the nights he logged, once there are three;
//   3. the week's training against the week before.
// Nothing is said about a week with nothing logged, and nothing claims a cause. A tap opens Health, where the numbers live.

export function healthBrief(workouts: Workout[], metricDefs: MetricDef[], logs: MetricLog[], today: string): BriefRow[] {
  const week = periodFor("7d", today);
  const sleepDef = metricDefs.find((d) => d.data.presetKey === "sleep" && !d.data.hidden) ?? null;
  const out: BriefRow[] = [];

  let best: RepGain | null = null;
  for (const ex of chartableExercises(workouts)) {
    if (ex.kind !== "weight_reps") continue;
    const g = comparableGain(workouts, ex);
    if (!g || g.delta === 0 || g.to.date < week.from || g.to.date > week.to) continue;
    if (!best || g.sessions > best.sessions || (g.sessions === best.sessions && Math.abs(g.delta) > Math.abs(best.delta))) best = g;
  }
  if (best) out.push({ id: "health-lift", title: best.lift.name, facts: [gainLine(best, "word")] });

  const now = periodOverview(workouts, sleepDef, logs, week);
  if (now.sleep.nights >= 3 && now.sleep.avgHours != null) {
    out.push({
      id: "health-sleep",
      title: "Sleep",
      facts: [lineCase(`${hoursLabel(now.sleep.avgHours)} a night`), lineCase(`${now.sleep.nights} of ${week.days} nights logged`)],
    });
  }

  if (now.workouts > 0) {
    const before = periodOverview(workouts, sleepDef, logs, previousPeriod(week));
    const n = now.workouts;
    const facts = [lineCase(`${n} ${n === 1 ? "workout" : "workouts"} this week`)];
    if (before.workouts > 0) {
      const d = now.workingSets - before.workingSets;
      const n2 = Math.abs(d);
      facts.push(d === 0 ? lineCase("same sets as last week") : lineCase(`${n2} ${d > 0 ? "more" : "fewer"} ${n2 === 1 ? "set" : "sets"} than last week`));
    }
    out.push({ id: "health-training", title: "Training", facts });
  }
  return out;
}
