import type { TaskItem } from "../../tasks/TasksService";
import type { Project } from "../../projects/types";
import type { Goal } from "../../life/types";
import { nextActionOf } from "../../bigger/related";
import { liveGoals, reachLine, reachOf } from "../../bigger/reach";
import { projectProgress, rankProjects } from "../../bigger/progress";
import { goalStatus } from "../../bigger/goalStatus";
import { measureState, type MeasureContext } from "../../bigger/measure";
import { titleCase } from "../../shared/casing";

// THE BRIEFING, STUCK OR MOVING (26 December 2026). The team's pick of the four drawn directions (P1 and Dot, in the Room), on Dave's word:
// "finish brainstorming then apply all of them". The Briefing listed his goals and then his projects, every one the same size, so what was
// behind looked like what was fine. It now sorts them by what each one asks of him: what is stuck says why, what is moving shows how far,
// and what is steady is one sentence.
//
// It is one reading of the same derivations the Goals and Projects pages draw (P1's read.ts, the part this page needs), so the Briefing can
// never say what those pages would not. No model writes it: it works with the AI off. It stays a section of Needs You (his ruling of
// 23 December 2026: one page), and it holds no tasks, because the list above it is the one queue he acts from (Dot's rule).

export type State = "stuck" | "moving" | "steady";
export interface Pushed { id: string; kind: "project" | "goal"; title: string; state: State; /** Why it is stuck, or how it stands. */ why?: string; /** Its next step, by name. */ next?: string; done?: number; total?: number }

export function readPush(x: { tasks: TaskItem[]; projects: Project[]; goals: Goal[]; samples: { id?: string; t: number }[]; today: string; now: number; seen?: Pick<MeasureContext, "workouts" | "metricLogs"> }): Pushed[] {
  const projects = rankProjects(x.projects.filter((p) => p.data.status === "active"), x.tasks, x.samples, x.now).map((r): Pushed => {
    const p = projectProgress(x.tasks, r.project.id), next = nextActionOf(x.tasks, r.project.id), open = !!p && p.done < p.total;
    // Stuck is work left and nothing moving it: untouched for three weeks, or no open step at all.
    const stuck = r.stalled || (open && !next);
    return { id: r.project.id, kind: "project", title: titleCase(r.project.data.title), state: stuck ? "stuck" : open && p.done > 0 ? "moving" : "steady",
      ...(stuck ? { why: r.stalled ? "Not Touched in Three Weeks" : "No Next Step" } : !p ? { why: "No Tasks Yet" } : p.done === p.total ? { why: "Everything Is Done" } : {}),
      ...(p ? { done: p.done, total: p.total } : {}), ...(next ? { next: titleCase(next.data.text) } : {}) };
  });
  const goals = liveGoals(x.goals).slice().sort((a, b) => (a.data.order ?? 1e9) - (b.data.order ?? 1e9)).map((g): Pushed => {
    const ctx: MeasureContext = { reach: reachOf(x.tasks, x.projects, g), tasks: x.tasks, projects: x.projects.filter((p) => p.data.goalId === g.id), samples: x.samples, today: x.today, now: x.now, ...x.seen };
    const m = measureState(g.data.measure, ctx), word = goalStatus(g, ctx), line = m ? m.line : reachLine(ctx.reach);
    // A GOAL NAMES ITS NEXT STEP TOO (the 10/10 list's item 27 left it at projects). A goal's work is what is filed under its projects
    // (reach.ts), so its next step is the soonest open one of those, by the rule a project's own next step is picked by (related.ts).
    const filed = new Set(ctx.reach.filedIds);
    const next = x.tasks.filter((t) => filed.has(t.id) && !t.data.done).sort((a, b) => (a.data.due ?? "9999-99-99").localeCompare(b.data.due ?? "9999-99-99"))[0];
    return { id: g.id, kind: "goal", title: titleCase(g.data.title), state: word?.tone === "warn" ? "stuck" : m && m.done > 0 ? "moving" : "steady",
      ...(word ? { why: word.text } : line ? { why: line } : {}), ...(m && g.data.measure?.kind !== "projects" ? { done: m.done, total: m.target } : {}),
      ...(next ? { next: titleCase(next.data.text) } : {}) };
  });
  return [...projects, ...goals];
}

const NUM = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const count = (n: number) => NUM[n] ?? "More than twelve";

/** The Briefing in two short sentences, said before anything is listed. Nothing to say is said as nothing. */
export function pushSays(all: Pushed[]): string {
  const stuck = all.filter((t) => t.state === "stuck").length, moving = all.filter((t) => t.state === "moving").length, steady = all.length - stuck - moving;
  if (all.length === 0) return "";
  const parts = [stuck > 0 && `${count(stuck)} ${stuck === 1 ? "thing needs" : "things need"} a push.`, moving > 0 && `${count(moving)} ${moving === 1 ? "is" : "are"} moving.`].filter(Boolean);
  if (parts.length === 0) return `${count(steady)} ${steady === 1 ? "thing is" : "things are"} holding steady.`;
  return parts.join(" ");
}
