import type { TaskItem } from "../tasks/TasksService";
import type { Project } from "../projects/types";
import type { Goal } from "../life/types";
import { lineCase, titleCase } from "../shared/casing";
import { nextActionOf } from "../bigger/related";
import { liveGoals, reachLine, reachOf } from "../bigger/reach";
import { rankProjects, type Progress } from "../bigger/progress";
import { goalStatus } from "../bigger/goalStatus";
import { savingsLine } from "../bigger/savings";
import { measureState, type MeasureContext } from "../bigger/measure";
import { todayISO } from "../schedule/calendar";

// THE STACK CARRIES LIFE (remodel stage 2, Alfred's audit 2026-12-19, items 7 to 10: "Done work is While You Were Away, what is
// waiting on Dave is Needs You, and anything else is a question for the talk bar"). Goals and Projects fold in, so The Briefing
// says where they stand in words, and the work finished today is reported under While You Were Away. Every number here is the
// same derivation the Life pages draw (bigger/reach, bigger/progress): nothing is claimed that the tasks do not show.

export interface BriefRow { id: string; title: string; facts: string[] }
export interface BriefLife { goals: BriefRow[]; projects: BriefRow[] }
export interface DoneRow { id: string; text: string; next?: string; count?: number }

/** How many of each kind The Briefing names. The rest is a question for the talk bar. */
export const BRIEF_EACH = 3;

function progressFacts(p: Progress | null): string[] {
  // A goal or project with no tasks reports nothing measured, never 0% (bigger/progress: "Callers must render that as no tasks yet").
  if (!p) return ["No Tasks Yet"];
  if (p.done === p.total) return [lineCase(`all ${p.total} done`)];
  return [lineCase(`${p.done} of ${p.total} done`)];
}

function nextFact(tasks: TaskItem[], projectId: string, p: Progress | null): string[] {
  if (!p || p.done === p.total) return [];
  const next = nextActionOf(tasks, projectId);
  return [next ? "Next: " + titleCase(next.data.text) : "No Next Step"];
}

/** What a goal's own page says about it: its measure ("0 of 12 Done"), then its status word. A goal with no measure falls back to the work
 *  under it. A measure whose source was not handed in (a lift goal with no workouts read) says nothing rather than "No Tasks Yet". */
function goalFacts(g: Goal, ctx: MeasureContext): string[] {
  const state = measureState(g.data.measure, ctx);
  const line = state ? state.line : reachLine(ctx.reach) || (g.data.moneyTarget ? savingsLine(g.data.moneyTarget, g.data.saved) : null);
  const word = goalStatus(g, ctx)?.text;
  const facts = [line, word].filter((f): f is string => !!f);
  return facts.length || g.data.measure ? facts : ["No Tasks Yet"];
}

export function briefLife(goals: Goal[], projects: Project[], tasks: TaskItem[], samples: { id?: string; t: number }[], now: number, each = BRIEF_EACH, read: Pick<MeasureContext, "workouts" | "metricLogs"> = {}): BriefLife {
  const today = todayISO(new Date(now));
  const goalRows = liveGoals(goals)
    .slice()
    .sort((a, b) => (a.data.order ?? Number.MAX_SAFE_INTEGER) - (b.data.order ?? Number.MAX_SAFE_INTEGER))
    .slice(0, each)
    .map((g) => ({ id: g.id, title: g.data.title, facts: goalFacts(g, { reach: reachOf(tasks, projects, g), tasks, projects: projects.filter((p) => p.data.goalId === g.id), samples, today, now, ...read }) }));
  const projectRows = rankProjects(projects.filter((p) => p.data.status === "active"), tasks, samples, now)
    .slice(0, each)
    .map((r) => ({
      id: r.project.id,
      title: r.project.data.title,
      // A PROJECT SAYS ITS NEXT STEP (10/10 item 27, Astra: "Give goals and projects a next action"): the same task the project's own
      // page names (bigger/related.nextActionOf). A project with work left and nothing open has no next step, and says so, because
      // that is what stuck looks like.
      facts: [...progressFacts(r.progress), ...(r.stalled ? ["Stalled"] : []), ...nextFact(tasks, r.project.id, r.progress)],
    }));
  return { goals: goalRows, projects: projectRows };
}

/** Tasks ticked off today, newest first: the completion log's ids for the day, joined to tasks still marked done. */
export function doneToday(tasks: TaskItem[], samples: { id?: string; t: number }[], dayStart: number, dayEnd: number): DoneRow[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const seen = new Set<string>();
  const out: DoneRow[] = [];
  const counts = new Map<string, number>();
  for (const s of samples) if (s.id && s.t >= dayStart && s.t < dayEnd) counts.set(s.id, (counts.get(s.id) ?? 0) + 1);
  for (const s of samples.slice().sort((a, b) => b.t - a.t)) {
    if (!s.id || s.t < dayStart || s.t >= dayEnd || seen.has(s.id)) continue;
    seen.add(s.id);
    const t = byId.get(s.id);
    if (t?.data.bill) continue;
    if (t && t.data.recurrence && !t.data.done && t.data.due) {
      const date = new Date(dayStart);
      const day = [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
      if (t.data.lastDone === day || t.data.lastCounted === day)
        out.push({id:t.id,text:t.data.text,next:t.data.due,count:counts.get(t.id)});
    } else if (t && t.data.done) out.push({ id: t.id, text: t.data.text });
  }
  return out;
}

// PROMISES WITH NO DAY (10/10 item 20, Astra: "unscheduled promises"). What he said he would do for a named person, with no day on it:
// the kind of thing that is never late and never done. Read off the same records the conversation answers "what do I owe" from
// (chat/commitments.ts); nothing is stored. Three at most, the rest counted on the last line.
export function promisesNoDay(owe: readonly { kind: string; id: string; who: string; what: string; due: string | null }[]): BriefRow[] {
  const open = owe.filter((c) => c.kind === "task" && !c.due);
  return open.slice(0, 3).map((c, i) => ({ id: c.id, title: c.what, facts: [`For ${c.who}`, "No Day Yet", ...(i === 2 && open.length > 3 ? [`${open.length - 3} More`] : [])] }));
}
