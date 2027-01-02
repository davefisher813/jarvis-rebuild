import { partition } from "./filters";
import { todayISO } from "./grouping";
import { emailTasksGoToList } from "./emailTasks";
import { blockerOf } from "./startAction";
import type { TaskItem } from "./TasksService";

// ALL TASKS (Dave, 28 December 2026, on his phone: "And where is the full task list"). Every task he has, in one list, in the order he was
// given: Overdue, Today, Later, No Date, Waiting, Done. The remodel folded the Tasks page into the stack and the talk bar, and what was left
// was a day page, which is not a list of everything. The same day: "Everything should be EASY for users."
//
// Nothing here is redefined. Each group is cut from the one partition every task list has always gone through (tasks/filters.ts), so a task
// is overdue, due today or done here exactly where it is on Full Day and in Needs You, and the counts agree. A reminder is not a task and has
// its own page. A task the mail made stays apart under From Email until he says such tasks join his lists (his ruling of 13 September 2026,
// tasks/emailTasks.ts): it is his task all the same, so it is on this page, in a group of its own, never left out.
//
// WAITING holds the open tasks that cannot move until something else does (a task with "what is in the way" on it, tasks/startAction.ts
// blockerOf), each drawn once, there and not under its date as well: it keeps its late mark on its own row. What he is waiting on from
// somebody (a Waiting record) is drawn in the same group by the page.
export interface AllTasks { overdue: TaskItem[]; today: TaskItem[]; later: TaskItem[]; nodate: TaskItem[]; email: TaskItem[]; waiting: TaskItem[]; done: TaskItem[] }

export function allTasks(items: TaskItem[], today: string = todayISO(), emailToList: boolean = emailTasksGoToList()): AllTasks {
  const p = partition(items, today, emailToList);
  const now = new Set([...p.overdue, ...p.today].map((i) => i.id)), undated = new Set(p.nodate.map((i) => i.id)), listed = new Set(p.all.map((i) => i.id));
  const held = (i: TaskItem) => !!blockerOf(i.data), free = (l: TaskItem[]) => l.filter((i) => !held(i));
  const email = p.email.filter((i) => !listed.has(i.id));
  return {
    overdue: free(p.overdue), today: free(p.today),
    later: free(p.all.filter((i) => !now.has(i.id) && !undated.has(i.id))),
    nodate: free(p.nodate),
    email: free(email),
    waiting: [...p.all, ...email].filter(held),
    done: p.done,
  };
}

/** Every task still open, whichever group holds it. */
export const openCount = (g: AllTasks): number => g.overdue.length + g.today.length + g.later.length + g.nodate.length + g.email.length + g.waiting.length;

/** THE ONE COUNT (Dave's walk of 28 December 2026: the conversation said 17 open and this page said 14). Every open task, by this page's own rule, in the
 *  page's order of groups. Whatever says how many tasks are open asks this, and never counts for itself: the conversation had counted his reminders in,
 *  which the page has never called tasks. A reminder is said as its own number, beside this one. */
export function openTasks(items: TaskItem[], today: string = todayISO()): TaskItem[] {
  const g = allTasks(items, today);
  return [...g.overdue, ...g.today, ...g.later, ...g.nodate, ...g.email, ...g.waiting];
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The page's one sentence, counted from the same groups the page draws. */
export function allTasksLead(g: AllTasks, waiting: number): string {
  const open = openCount(g);
  if (open === 0 && waiting === 0) return g.done.length ? `Nothing is open, and ${n(g.done.length, "task is", "tasks are")} done.` : "Nothing is here yet, so add the first one.";
  if (open === 0) return `No task is open, and you are waiting on ${n(waiting, "thing", "things")}.`;
  const late = g.overdue.length, due = g.today.length;
  const stands = late ? `, ${late === open ? (open === 1 ? "and it is late" : "all of them late") : `${late} of them late`}` : due ? `, ${due === open ? (open === 1 ? "and it is due today" : "all of them due today") : `${due} of them due today`}` : "";
  return `You have ${n(open, "open task", "open tasks")}${stands}.`;
}

/** How many finished tasks the page draws before it offers the rest: a year of ticks is a long way to scroll past. */
export const DONE_FIRST = 20;
