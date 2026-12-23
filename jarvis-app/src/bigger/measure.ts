import type { TaskItem } from "../tasks/TasksService";
import type { Project } from "../projects/types";
import type { Goal } from "../life/types";
import type { GoalReach } from "./reach";
import type { Workout } from "../gym/types";
import type { LiftMeasure, TrainingMeasure } from "../gym/goalMeasures";
import { liftMeasureState, trainingMeasureState } from "../gym/goalMeasures";
import type { MetricLog } from "../gym/metrics";
import type { MetricMeasure } from "../gym/metricGoals";
import { metricMeasureState } from "../gym/metricGoals";
import { daysBetween } from "../upnext/upnext";
import { lineCase, capAfterNumber } from "../shared/casing";
import { clearsDoneAutomatically } from "./doneClearing";
import type { PaceTone } from "./progress";

// ---------------------------------------------------------------------------
// A GOAL WITH A FINISH LINE (Dave's picks 13, 14, 15, built 2026-08-24).
//
// "Run three times a week" had no idea what three times a week meant. "Read
// twelve books" did not know about twelve. Every goal in the app was a title
// and a bar derived from whatever tasks happened to sit under it, so a goal
// could be at 100% of its tasks and nowhere near the thing it named.
//
// Four finish lines, and each is DERIVED from evidence the app already has:
//   count     a number of things done       ("read 12 books")
//   cadence   N times per week or month     ("run 3 times a week")
//   projects  every project under it done   ("ship the launch")
//   amount    a dollar target               (Money v1's moneyTarget, older
//             than this module and left exactly where it is)
//
// THE HISTORY PROBLEM, AND WHY `since` EXISTS
// Architecture C established that a tag may never feed done/total, because an
// ordinary task carries no completion date and a freshly tagged goal would
// inherit every task in that category ever closed. A count measure has the
// same exposure from the other direction: set "read 12 books" on a goal that
// watches Reading and it would open at 40 of 12. So a count measure stamps
// the day it was set and counts TAGGED completions from that day forward,
// using the Time Sense samples that already carry timestamps. Filed work
// counts in full, because filing a task under a project is deliberate.
//
// Cadence needs no stamp: a window is a window.
// Projects needs no stamp: the record itself says done or not.
// ---------------------------------------------------------------------------

export type Cadence = "week" | "month";

export interface CountMeasure { kind: "count"; target: number; since?: string }
export interface CadenceMeasure { kind: "cadence"; times: number; per: Cadence }
export interface ProjectsMeasure { kind: "projects" }
// C-36 (Astra, 2026-09-12): a list of named steps, ticked on the goal page.
// Progress is done of total; a milestone's done is the day it was ticked.
/** `actual`: what was really reached, in his words, recorded when it is ticked (M079). */
export interface MilestoneItem { id: string; text: string; done?: string; actual?: string }
export interface MilestonesMeasure { kind: "milestones"; items: MilestoneItem[] }
// D12-A/C (Training Catalog V2, approved 2026-08-31): a goal set from the
// gym rides this SAME union rather than inventing a parallel goal system.
// LiftMeasure/TrainingMeasure and their state functions live in
// gym/goalMeasures.ts (workouts are a gym concern; this module composes
// goals across the whole app and does not know how a set is logged), and
// are re-exported here so a caller importing "the measure kinds" finds all
// five in one place.
// A GOAL ON A READING (Dave's ask 2026-09-12): the sixth finish line,
// alongside D12-A/C's lift and training measures. Same reasoning as those
// two -- a metric goal is set FROM THE METRIC (its own log sheet knows the
// unit and the running history; this module composes goals across the whole
// app and does not know how a reading is logged), so MetricMeasure and its
// state function live in gym/metricGoals.ts and are re-exported here.
export type Measure = CountMeasure | CadenceMeasure | ProjectsMeasure | MilestonesMeasure | LiftMeasure | TrainingMeasure | MetricMeasure;

/** The first milestone not yet ticked, or null. */
export function nextMilestone(m: Measure | undefined): MilestoneItem | null {
  if (!m || m.kind !== "milestones") return null;
  return m.items.find((i) => !i.done) ?? null;
}
export type { LiftMeasure, TrainingMeasure } from "../gym/goalMeasures";
export type { MetricMeasure } from "../gym/metricGoals";

// LIFE-F-22 (2026-09-05): CADENCE_LABEL and measureLabel both went. The
// cadence sheet writes "a week" and "a month" inline where it draws them,
// and the goal eyebrow reads measureState().line, which is the honest line
// this module exists to produce rather than a restatement of the target.

export interface MeasureState {
  done: number;
  target: number;
  pct: number;      // 0-100
  met: boolean;
  /** The one honest line. Never a percentage of an invented denominator. */
  line: string;
}

export interface MeasureContext {
  reach: GoalReach;
  tasks: TaskItem[];
  projects: Project[];   // filed under this goal
  /** Time Sense completions. Device-local: absence is not evidence of absence. */
  samples: { id?: string; t: number }[];
  today: string;
  now: number;
  /** D12: finished gym sessions, for lift/training measures only. Optional
   *  and additive -- every existing call site (Bigger Picture, Category
   *  Detail's non-health pages) builds a MeasureContext with no idea a gym
   *  exists, and none of that breaks: a lift/training goal simply reads as
   *  unmeasured until a caller that HAS the workout list (the Health page)
   *  passes it. */
  workouts?: Workout[];
  /** The same optional-and-additive contract as `workouts`, for a metric
   *  measure (Dave's ask 2026-09-12): absent, a weight goal reads as
   *  unmeasured rather than guessing at a reading it was never handed. */
  metricLogs?: MetricLog[];
}

const DAY = 86400000;

/** Start of the cadence window holding `now`. Weeks run Monday to Sunday. */
export function windowStart(per: Cadence, now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (per === "month") { d.setDate(1); return d.getTime(); }
  const dow = d.getDay();              // 0 Sun .. 6 Sat
  const back = dow === 0 ? 6 : dow - 1; // Monday-first
  return d.getTime() - back * DAY;
}

/** Task ids this goal reaches, both routes. */
export function reachedIds(reach: GoalReach): Set<string> {
  return new Set([...reach.filedIds, ...reach.taggedIds]);
}

/**
 * How many of this goal's tasks were completed inside [from, now]. Counts only
 * what Time Sense actually SAW, which is the whole reason a cadence measure
 * can be trusted: it is evidence, not a status.
 */
export function completionsIn(ctx: MeasureContext, from: number): number {
  const ids = reachedIds(ctx.reach);
  let n = 0;
  for (const s of ctx.samples) {
    if (!s.id || s.t < from || s.t > ctx.now) continue;
    if (ids.has(s.id)) n++;
  }
  return n;
}

export function measureState(m: Measure | undefined, ctx: MeasureContext): MeasureState | null {
  if (!m) return null;

  // D12: lift/training goals read the workout list, never Time Sense --
  // a gym session already carries its own dated record. Without
  // ctx.workouts (a caller that has not wired the gym in) this reads as no
  // measure at all rather than guessing; healthOf() still shows "Achieved"
  // correctly regardless, because it checks goal.data.state first.
  if (m.kind === "lift") return ctx.workouts ? liftMeasureState(m, ctx.workouts) : null;
  if (m.kind === "training") return ctx.workouts ? trainingMeasureState(m, ctx.workouts, ctx.now) : null;
  if (m.kind === "metric") return ctx.metricLogs ? metricMeasureState(m, ctx.metricLogs) : null;

  // C-36: milestones are their own evidence. Nothing here reads Time Sense;
  // a tick on the goal page is the completion.
  if (m.kind === "milestones") {
    const target = m.items.length;
    // An empty measure has no line (§AK, 2026-09-26): "No milestones yet"
    // was a grey placeholder under the goal on its row, its card and its
    // page, stating nothing. Every reader draws nothing for "".
    if (target === 0) return { done: 0, target: 0, pct: 0, met: false, line: "" };
    const done = m.items.filter((i) => !!i.done).length;
    return {
      done, target, met: done >= target,
      pct: Math.round((done / target) * 100),
      line: lineCase(`${done} of ${target} milestones`),
    };
  }

  if (m.kind === "cadence") {
    const done = completionsIn(ctx, windowStart(m.per, ctx.now));
    const target = Math.max(1, m.times);
    const met = done >= target;
    return {
      done, target, met,
      pct: Math.min(100, Math.round((done / target) * 100)),
      line: lineCase(`${done} of ${target} this ${m.per}`),
    };
  }

  if (m.kind === "projects") {
    const target = ctx.projects.length;
    // No line, for the same reason as an empty milestones measure above.
    if (target === 0) return { done: 0, target: 0, pct: 0, met: false, line: "" };
    const done = ctx.projects.filter((p) => p.data.status === "done").length;
    return {
      done, target, met: done >= target,
      pct: Math.round((done / target) * 100),
      // "0 of 1 Done" (2026-10-05, the perfect bar). "0 of 1 Projects Done" was wrong for one and, for any count, left the word
      // "Done" alone on a second line of a narrow card; "0 of 1 Project Done" read no better. The noun is already on the line
      // under it ("1 Linked Project") and on the page ("Projects"), so the one grey says only the count, as every other measure does.
      line: lineCase(`${done} of ${target} done`),
    };
  }

  // count: filed completions in full, tagged completions from `since` forward.
  const target = Math.max(1, m.target);
  const filedDone = ctx.reach.progress?.done ?? 0;
  let taggedDone = 0;
  if (m.since) {
    const from = new Date(m.since + "T00:00:00").getTime();
    const tagged = new Set(ctx.reach.taggedIds);
    for (const s of ctx.samples) {
      if (!s.id || s.t < from || s.t > ctx.now) continue;
      if (tagged.has(s.id)) taggedDone++;
    }
  }
  const done = filedDone + taggedDone;
  // TO-DATE FOR NEW GOALS, TO-GO FOR COMMITTED ONES (Life View pick 8,
  // 2026-08-25). While commitment is still forming, what is banked proves
  // the goal is real; once it is established, what remains creates the pull
  // that finishes it (Koo & Fishbach 2008). The measure's own `since` stamp
  // is the age; a measure without one keeps the neutral line.
  const line = (() => {
    if (done >= target) return lineCase(`${done} of ${target} done`);
    if (m.since) {
      const age = (ctx.now - new Date(m.since + "T00:00:00").getTime()) / 86400000;
      if (age < COMMIT_DAYS) {
        if (done > 0) return lineCase(`${done} done already`);
      } else {
        return capAfterNumber(lineCase(`${target - done} to go`)); // "11 To Go" (2026-10-05)
      }
    }
    return lineCase(`${done} of ${target} done`);
  })();
  return {
    done, target, met: done >= target,
    pct: Math.min(100, Math.round((done / target) * 100)),
    line,
  };
}

// --- PICK 14: A GOAL WITH A DATE ------------------------------------------
//
// A date on its own is a wish. A date plus a finish line is arithmetic, and
// arithmetic is the only thing that can tell him on a Tuesday in September
// whether December is still real.

/**
 * The pace, or null when there is nothing to pace: no date, no measure,
 * already met, or a cadence goal (a cadence has no end, it has a rhythm).
 *
 * THE DATE ALONE, WEARING ITS MEANING (the Colour Key, §AM, 2026-09-26). This
 * returned "8 To go · Due in 6 days", one grey with the middle dot typed in,
 * as a second grey under the measure line. The count went: it only restated
 * the measure line right above it. What is left says one thing and wears the
 * key's colour for it, as `tone` (the fact variant, the same four the
 * project page's pace takes): past its date red, due today or tomorrow amber,
 * a date with room to spare small caps, a rate the app worked out sky.
 */
export interface GoalPace { when: string; tone: PaceTone }

export function paceLine(
  state: MeasureState | null,
  m: Measure | undefined,
  by: string | undefined,
  today: string,
): GoalPace | null {
  // A rhythm has no end to pace against, whichever goal kind carries one:
  // task cadence, or a "twice a week" training goal (block still counts
  // down like an ordinary count, so it is not excluded here).
  if (!by || !state || !m || m.kind === "cadence") return null;
  if (m.kind === "training" && m.per !== "block") return null;
  if (state.met) return null;
  const left = state.target - state.done;
  const days = daysBetween(today, by);
  // Each one leads with a WORD so the number-lead law reads as English. "2 a
  // week" becomes "2 A week" under the rule, and "6 days left" becomes
  // "6 Days left", which is the capitalized UNIT the rule's own exemption
  // list exists to avoid. Leading with a word instead costs nothing.
  if (days < 0) return { when: "Past Its Date", tone: "red" };
  if (days === 0) return { when: "Due Today", tone: "warn" };
  if (days === 1) return { when: "Due Tomorrow", tone: "warn" };
  if (days <= 14) return { when: `Due in ${days} Days`, tone: "date" };
  const weeks = days / 7;
  const per = Math.ceil((left / weeks) * 10) / 10;
  const rate = Number.isInteger(per) ? String(per) : per.toFixed(1);
  return { when: `About ${rate} a Week`, tone: "est" };
}

// --- PICK 15: HEALTH IS DERIVED, NEVER TYPED ------------------------------
//
// GoalData.state has held "on_track" since Session 6 and nothing has ever
// updated it: it is whatever the goal was created with, months ago. A
// self-reported dashboard decays into confident nonsense, which is the oldest
// rule on this surface, and this was the last place still breaking it.
//
// Nothing here is written back to the record. It is computed at read time
// from the same evidence everything else on the page uses.

export type Health = "done" | "on_track" | "behind" | "idle" | "unmeasured";

export const HEALTH_LABEL: Record<Health, string> = {
  done: "Done", on_track: "On Track", behind: "Behind", idle: "Idle", unmeasured: "No Measure",
};
// Reuses the fact classes the app already ships; invents no colour.
export const HEALTH_CLASS: Record<Health, string> = {
  done: "fact-good", on_track: "fact-good", behind: "fact-warn", idle: "fact-warn", unmeasured: "",
};

/** Days before a young measure starts speaking to-go instead of to-date. */
export const COMMIT_DAYS = 21;

/** Days without a seen completion before a goal with open work reads idle. */
export const IDLE_DAYS = 14;

export function healthOf(
  goal: Goal,
  state: MeasureState | null,
  m: Measure | undefined,
  ctx: MeasureContext,
  openWork: number,
  // 2026-09-12: the other half of his "unless the user says otherwise". Under
  // Clear Automatically a met measure reads done again, which is what this did
  // before the 2026-09-09 ruling. Passed in, so this stays a pure function.
  autoClear: boolean = clearsDoneAutomatically(),
): Health {
  // DONE IS SOMETHING HE SAYS, NOT SOMETHING THE NUMBERS DECIDE (Dave
  // 2026-09-09: "Projects and goals are automatically clearing as done without
  // my consent. Unless the user says otherwise a done confirmation should be
  // MANDATORY to clear items").
  // The first line is his own mark and stays. The second used to call a goal
  // DONE the moment its measure was met -- 12 of 12, target hit -- which is
  // the app closing something on his behalf, from arithmetic, with no tap
  // anywhere. A met measure means it is READY to close, and the goal page's
  // Mark Achieved is where that happens. Until then it is on track, which is
  // true, and nothing anywhere says finished.
  if (goal.data.state === "achieved") return "done";
  if (state?.met) return autoClear ? "done" : "on_track";

  // Behind is only claimable against a date AND a finish line. Without both,
  // there is no pace to be behind of, and saying so would be a guess.
  if (goal.data.by && state && m && m.kind !== "cadence" && state.target > 0) {
    const days = daysBetween(ctx.today, goal.data.by);
    // C-36: a milestones goal has no task completions to pace against
    // either; the date passing is the one claim available.
    if (m.kind === "lift" || m.kind === "training" || m.kind === "metric" || m.kind === "milestones") {
      // seenRate below reads Time Sense TASK completions -- the wrong
      // evidence for a gym goal or a metric goal alike (a weight goal's own
      // tags may legitimately match unrelated Health-category tasks, which
      // is how it surfaces in Bigger Picture at all, see reach.ts, and has
      // nothing to do with the number on the scale). Rather than pace
      // against evidence that has nothing to do with the reading, the only
      // claim available this wave is the undisputed one: the date passed
      // and it is still not met.
      if (days < 0) return "behind";
    } else {
      const total = state.target;
      if (days < 0) return "behind";
      // Straight-line: the share of the run that should be finished by now is
      // unknowable without a start, so this compares what is LEFT against what
      // is left of the time, in the same unit.
      const left = total - state.done;
      if (days > 0 && left > 0) {
        const needPerDay = left / days;
        const seenPerDay = seenRate(ctx);
        if (seenPerDay > 0 && seenPerDay < needPerDay * 0.6) return "behind";
      }
    }
  }

  // A cadence goal is behind when the window is more than half gone and it is
  // not yet half done. Nothing else about a rhythm can be late.
  if (m?.kind === "cadence" && state) {
    const from = windowStart(m.per, ctx.now);
    const span = m.per === "week" ? 7 * DAY : 30 * DAY;
    const through = (ctx.now - from) / span;
    if (through > 0.5 && state.done / state.target < through - 0.2) return "behind";
  }

  // IF THE ROW DRAWS A BAR, IT SAYS ON TRACK (Dave 2026-09-09: "everything
  // with a green bar should say 'on track'. If not, explain why and the logic
  // because it's very confusing to the user why one says on track and others
  // don't").
  //
  // He was right and the old rule was indefensible. "Lock in Premier 17U
  // Team" at 0 of 1 wore ON TRACK because it had a `measure`; "Make apartment
  // aesthetic" at 9 of 11 wore nothing, because its fraction comes from its
  // FILED PROJECTS instead. Both draw the same green bar from the same kind
  // of arithmetic, so the distinction was the data model's, not his, and the
  // less-finished one got the better badge.
  //
  // A bar IS the progress claim. Drawing one and then refusing to say the
  // goal is on track is the page disagreeing with itself. So: measured by a
  // finish line, or measured by the projects filed under it, both count as
  // measured. A goal with neither -- only tagged tasks, only a title -- has
  // no bar, gets no capsule, and that is the whole rule.
  const barred = !!state || !!ctx.reach.progress;
  if (!barred && openWork === 0) return "unmeasured";
  if (idle(ctx)) return "idle";
  if (!barred) return "unmeasured";
  return "on_track";
}

/** Completions per day this goal has actually been seen making, last 28 days. */
export function seenRate(ctx: MeasureContext): number {
  const from = ctx.now - 28 * DAY;
  return completionsIn(ctx, from) / 28;
}

/**
 * True with POSITIVE evidence of neglect: the goal reaches work, Time Sense
 * has seen completions on it before, and the latest is older than IDLE_DAYS.
 * Silence with no history says nothing, exactly as isStalled does for
 * projects: absence of evidence on a device-local log is not evidence.
 */
export function idle(ctx: MeasureContext): boolean {
  const ids = reachedIds(ctx.reach);
  if (ids.size === 0) return false;
  let latest = 0;
  for (const s of ctx.samples) {
    if (s.id && ids.has(s.id) && s.t > latest) latest = s.t;
  }
  if (latest === 0) return false;
  return ctx.now - latest > IDLE_DAYS * DAY;
}

/**
 * PICK 28: the one line the Brain is told about a goal.
 *
 * The AI context has sent `Run three times a week (on_track)` since Session 5,
 * where "on_track" is the stored state nothing has ever updated: the model has
 * been reasoning about statuses that were typed once, months ago. It gets the
 * DERIVED reading now, plus the finish line, which is the half that lets it say
 * something useful instead of something agreeable.
 */
export function goalStatusForAI(health: Health, state: MeasureState | null): string {
  const label = HEALTH_LABEL[health].toLowerCase();
  // An empty measure has no line, and the status then stands alone rather
  // than ending in a comma.
  return state && state.line ? `${label}, ${state.line.toLowerCase()}` : label;
}
