import type { TaskItem } from "../tasks/TasksService";
import { isIn } from "../tasks/categories";
import { pickNext } from "../upnext/upnext";
import { lineCase } from "../shared/casing";
import type { Fact } from "../messages/factsLine";

// AREAS SHOW HAiGEN'S WORK (remodel stage 2b, Alfred's audit item 6: "Areas become how HAiGEN shows its work, not shelves he
// browses"). An area card said how many tasks, goals and projects were filed in it: a shelf's label. It says what HAiGEN sees in it
// now: what is late, what is due today, what was done this week, and the one task it would deal next there. Every number is read
// from the records the same way the stack reads them (a task in the area by isIn, the next by upnext.pickNext, done by the
// completion log's area), so the card and the area's own page cannot disagree.

export interface AreaWords { facts: Fact[]; next: string | null; nextId?: string; late: number; due: number; /** Open tasks in the area, late and due included. */ open?: number }

const WEEK_MS = 7 * 86400000;

export function areaWords(categoryId: string, tasks: TaskItem[], samples: { t: number; cat: string }[], today: string, now: number): AreaWords {
  const open = tasks.filter((t) => !t.data.done && isIn(t.data, categoryId));
  const late = open.filter((t) => !!t.data.due && t.data.due < today).length;
  const due = open.filter((t) => t.data.due === today).length;
  const doneWeek = samples.filter((s) => s.cat === categoryId && s.t > now - WEEK_MS && s.t <= now).length;
  const facts: Fact[] = [];
  if (late > 0) facts.push({ text: lineCase(`${late} late`), tone: "red" });
  if (due > 0) facts.push({ text: lineCase(`${due} due today`), tone: "warn" });
  if (doneWeek > 0) facts.push({ text: lineCase(`${doneWeek} done this week`) });
  if (late === 0 && due === 0) facts.push({ text: open.length > 0 ? lineCase(`${open.length} open`) : "Nothing Open" });
  const next = pickNext(open, today);
  return { facts, next: next ? next.data.text : null, nextId: next?.id, late, due, open: open.length };
}
