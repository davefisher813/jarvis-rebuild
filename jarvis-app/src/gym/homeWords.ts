import type { Exercise, ProgramDay, SetLog, Workout } from "./types";
import type { GymSettings } from "./settings";
import { openingFor } from "./opening";
import { fillable } from "./progression";
import { groupsIn } from "./fit";
import { planChip, shortSet } from "./measures";
import { mondayOf } from "./summary";
import { liftTitle, lineCase } from "../shared/casing";

// WHAT TRAINING SAYS BEFORE HE STARTS (24 December 2026, the workout redesign). The page is the next workout: its lifts with the number
// each one opens at, and one sentence. Every number comes from the same place the page he logs on reads (gym/opening.ts), so the home can
// never promise a weight the bar will not be asked for.

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty"];
/** Small counts read as words at the head of a sentence; past twenty, digits. */
export const countOf = (n: number, one: string, many = one + "s"): string => `${WORDS[n] ?? n} ${n === 1 ? one : many}`;

export interface HomeLift { key: string; pair: boolean; name: string; facts: string[]; right: string }

interface At { dayId: string; date: string; history: Workout[]; settings: GymSettings; backOffWeek?: boolean }

const open = (e: Exercise, at: At) => openingFor({
  live: { dayId: at.dayId, date: at.date }, exercise: e, exerciseId: e.id, logged: [], history: at.history, settings: at.settings,
  ...(at.backOffWeek ? { backOffWeek: true } : {}),
});

const both = (list: Exercise[], seeds: (SetLog | null)[]): string => {
  const same = list.every((e, i) => e.kind === "weight_reps" && seeds[i]?.w && seeds[i]?.r === seeds[0]?.r);
  if (same) return `${seeds.map((x) => x!.w).join(", ")} \u00d7 ${seeds[0]!.r}`;
  return seeds.every(Boolean) ? list.map((e, i) => shortSet(e, seeds[i]!)).join(", ") : "";
};

/** The day's lifts as lines, in order; lifts done back to back stand on one. */
export function homeLifts(day: ProgramDay, at: At): HomeLift[] {
  const groups = groupsIn(day);
  const seen = new Set<string>();
  const out: HomeLift[] = [];
  for (const e of day.exercises) {
    if (seen.has(e.id)) continue;
    const list = groups.find((g) => g.includes(e)) ?? [e];
    list.forEach((x) => seen.add(x.id));
    const seeds = list.map((x) => open(x, at).workSeed);
    const plan = planChip(e);
    const warm = !!e.ramp || e.sets.some((s) => s.warmup);
    out.push({
      key: e.id, pair: list.length > 1, name: list.map((x) => liftTitle(x.name)).join(" and "),
      facts: [list.length > 1 ? lineCase(`${plan.count} ${plan.count === 1 ? "round" : "rounds"}`) + ", Back to Back" : lineCase(`${plan.count} ${plan.noun}`) + (warm ? " After Warm-Ups" : "")],
      right: list.length > 1 ? both(list, seeds) : seeds[0] ? shortSet(e, seeds[0]) : "",
    });
  }
  return out;
}

const trim = (n: number) => String(Number(n.toFixed(2)));

/** "Five exercises, about 52 minutes. Front Hack Squat goes up 5 today." Only what is true today: a step he has turned down, or one that
 *  waits on his answer, is not promised here. */
export function homeLead(day: ProgramDay, at: At, o: { minutes: number; when?: string | null }): string {
  const lifts = day.exercises.filter((e) => !e.filler).length;
  const first = countOf(lifts, "exercise") + (o.minutes > 0 ? `, about ${o.minutes} ${o.minutes === 1 ? "minute" : "minutes"}.` : ".");
  const ups = day.exercises.flatMap((e) => {
    const a = open(e, at);
    const up = a.prefillStep && fillable(a.suggestion) && !a.suggestion.lighter && e.kind === "weight_reps" ? (a.suggestion.next.w ?? 0) - (a.suggestion.from.w ?? 0) : 0;
    return up > 0 ? [{ name: liftTitle(e.name), up }] : [];
  });
  const step = ups.length === 1 ? ` ${ups[0]!.name} goes up ${trim(ups[0]!.up)}.` : ups.length > 1 ? ` ${countOf(ups.length, "exercise")} go up.` : "";
  const when = o.when && o.when !== "today" ? ` Planned for ${o.when}.` : "";
  return first + step + when;
}

/** "Two workouts done this week, three to go." Counted by day, so training the same day twice is one of them. */
export function weekLead(dayIds: string[], history: Workout[], today: string): string {
  const monday = mondayOf(today);
  const done = new Set(history.filter((w) => w.data.date >= monday && w.data.date <= today && dayIds.includes(w.data.dayId)).map((w) => w.data.dayId)).size;
  const left = dayIds.length - done;
  if (dayIds.length === 0) return "Add the first day and it's ready to train.";
  if (done === 0) return `${countOf(dayIds.length, "day")}, none trained yet this week.`;
  if (left === 0) return "Every day trained this week.";
  return `${countOf(done, "workout")} done this week, ${countOf(left, "to go", "to go").toLowerCase()}.`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Eleven workouts in December so far." With none this month it says how many there are at all. */
export function historyLead(history: Workout[], today: string): string {
  if (history.length === 0) return "Each workout you log will show its sets, its time and any new best.";
  const month = history.filter((w) => w.data.date.slice(0, 7) === today.slice(0, 7)).length;
  if (history.length > 20) return `You've logged ${history.length.toLocaleString()} workouts, ${month > 0 ? `${(WORDS[month] ?? String(month)).toLowerCase()} in ${MONTHS[Number(today.slice(5, 7)) - 1]}` : "none yet this month"}.`;
  return month > 0 ? `${countOf(month, "workout")} in ${MONTHS[Number(today.slice(5, 7)) - 1]} so far.` : `${countOf(history.length, "workout")} logged, none yet this month.`;
}
