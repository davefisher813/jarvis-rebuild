// "ADD THEM ALL", "ADD THE FIRST THREE", "SEPARATE TASKS", "MAKE IT ONE TASK" (2 January 2027). What he says about a list that is on the screen is about that list and is never the name of a
// task. It used to be: "Separate Tasks" and "All Six" were saved on his list, and "Add them all" under the AI's own six was told to paste a list.
//
//   the AI listed them   the ones he points at are saved at once, from its own lines (listFollow.ts, offeredIn). Telling it to is his word.
//   just saved as one    "separate tasks" puts each thing in it on its own line and takes the one back, and "make it one task" is the other way round.
//   waiting for the AI   "cones and jerseys for opening day", held, is two tasks when he says so, and nothing waits any more.
//
// The order is always the new ones first and then what they take the place of, so nothing is ever lost in between. Everything it does goes in through what it is handed.
import { titleCase } from "../shared/casing";
import { askOf, canUndo, jobsOf } from "./ask";
import type { ChatMessage } from "./ChatService";
import { apart, listPreview, offeredIn, saysApart, saysOne, takes } from "./listFollow";
import type { LineContext, Refs } from "./oneThing";
import { lastShown } from "./pointing";
import type { TaskItem } from "../tasks/TasksService";

export type ListRead = NonNullable<Awaited<ReturnType<typeof listPreview>>>;
export interface TakeDeps {
  ready(): Promise<{ today: string; c: LineContext; tasks: TaskItem[] }>;
  /** Saves it in his own words, and says what of it he has already. False: it did not get there. */
  save(list: ListRead): Promise<boolean>;
  one(title: string, due?: string): Promise<boolean>;
  undo(id: string): Promise<void>;
  /** The line that waited has been filed, so it waits no more. */
  filed(id: string): Promise<void>;
  say(text: string, refs?: Refs): Promise<unknown>;
}

const joined = (rows: readonly string[]) => (rows.length < 2 ? rows.join("") : `${rows.slice(0, -1).join(", ")} and ${rows.at(-1)}`);
const count = (n: number) => `${n === 2 ? "Both" : `All ${n}`}`;

/** True: his line was about what was listed, and it is answered. */
export async function takeFromList(text: string, today: string, before: readonly ChatMessage[], said: readonly ChatMessage[], now: number, d: TakeDeps): Promise<boolean> {
  const save = async (rows: readonly string[], day?: string): Promise<boolean> => {
    const { today: on, c, tasks } = await d.ready(), list = await listPreview(`Tasks:\n${rows.map((r) => `- ${r}`).join("\n")}`, on, c, null, tasks);
    if (!list) return false;
    return d.save(day ? { ...list, save: { ...list.save, plan: list.save.plan.map((p) => (p.result && !p.result.date ? { ...p, result: { ...p.result, date: day } } : p)) } } : list);
  };
  const offer = offeredIn(said), take = offer ? takes(text, today, offer) : null;
  if (offer && take) {
    if (!take.indices.length) { await d.say("Which Ones? \u00b7 Say Them by Number"); return true; }
    const rows = take.indices.map((i) => offer.rows[i]!);
    if (take.one && rows.length > 1) await d.one(titleCase(joined(rows)), take.day);
    else await save(rows, take.day);
    return true;
  }
  const parts = saysApart(text), one = !parts && saysOne(text);
  if (!parts && !one) return false;
  const last = said.at(-1), ask = askOf(last), waits = last?.data.provenance?.later;
  // Every task the line before this one came to, each with the line that made it.
  const plan = ask?.plan?.id, made = plan ? jobsOf(before, plan).filter((j) => canUndo(j.ask, now)) : ask && last && canUndo(ask, now) ? [{ id: last.id, ask }] : [];
  const shown = made.length ? lastShown(before, ["task"]) : [];
  if (parts && waits && !waits.pasted && last) {
    const bits = apart(waits.left?.join(", ") ?? waits.text);
    if (bits && await save(bits)) { await d.filed(last.id); return true; }
  }
  if (parts && shown.length === 1 && made.length === 1) {
    const bits = apart(shown[0]!.label);
    if (bits && await save(bits)) { await d.undo(made[0]!.id); return true; }
  }
  if (parts && shown.length > 1) { await d.say(`${count(shown.length)} Are Separate Tasks Already\n${shown.map((s) => s.label).join("\n")}`, shown); return true; }
  if (one && shown.length > 1 && made.length === shown.length) {
    if (await d.one(titleCase(joined(shown.map((s, i) => (i ? s.label : s.label)))))) for (const m of [...made].reverse()) await d.undo(m.id);
    return true;
  }
  return false;
}
