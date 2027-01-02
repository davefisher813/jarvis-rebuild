// A CHANGE TO SOMETHING HE ALREADY HAS (Dave, 26 December 2026: "everything Dave can say to Alfred in Muse chat and have done, the HAiGEN chat
// does too"). One thing set on a record, or the same thing on several ("mark the first two done"): finished or not, its day, its name, how much it
// matters, its area, words added, when a reminder rings, where an event is, when it ends, how long before it he hears. The same words close what he
// is waiting on, finish or park a project, reach a goal, and put right what he spent.
//
// What is set, what the receipt says of it, and which fields the Undo puts back. The writes themselves are the services' own (writeDeps.ts), so a
// tick here rolls a repeating task and counts a run exactly as the tick on the page does. Pure.
import { fmtTime } from "../../schedule/calendar";
import { againWords, type Again } from "../../shared/rhythm";
import { lineCase } from "../../shared/casing";
import { weekdayShortDate } from "../../shared/dateFormat";
import { formatMoney } from "../../money/types";
import { plain } from "./plain";

export type EditOf = "task" | "event" | "note" | "waiting" | "project" | "goal" | "expense" | "bill";
/** What money was for, said after the word for it: "For the Team". */
export const forWhat = (s: string): string => `For ${s.replace(/^(?:The|My|Our|An?)\b/, (m) => m.toLowerCase())}`;
export const EDIT_NOUN: Record<EditOf, string> = { task: "Task", event: "Event", note: "Note", waiting: "Follow-Up", project: "Project", goal: "Goal", expense: "Expense", bill: "Bill" };
export type RecordSet =
  | { act: "done" } | { act: "reopen" }
  | { act: "due"; due: string | null }
  | { act: "priority"; priority: "high" | "low" | null }
  | { act: "rename"; to: string }
  | { act: "note"; add: string }
  /** When a reminder rings. `date`: only that day of one that repeats, `from` the day it leaves. */
  | { act: "remind"; time: string; date?: string; from?: string }
  /** A reminder made into a plain task: nothing rings for it any more, and it is due the day it would have rung (the receipt's Make It a Task). */
  | { act: "unring"; due: string | null }
  | { act: "snooze"; to: string }
  | { act: "pause"; paused: boolean }
  | { act: "area"; area: string; name: string }
  | { act: "place"; to: string }
  | { act: "length"; end: string }
  /** Told this long before an event. Below zero nothing rings for it, and null is back to the usual ones (schedule/eventRemind.ts). */
  | { act: "alert"; mins: number | null }
  /** A project put down for now, or picked up again. */
  | { act: "hold"; on: boolean }
  /** Whose it is. Null takes the person off. */
  | { act: "person"; person: string | null; name: string }
  | { act: "steps"; add: string[] }
  /** One line of a list ticked off, or a step of a task. */
  | { act: "tick"; line: string; done: boolean }
  /** One line of a note as it stands, and as it will read. Nothing in `to`: the line comes out. Nothing in `line`: `to` goes in under `after`, or at the top. */
  | { act: "reword"; line: string; to: string; after?: string }
  | { act: "pin"; on: boolean }
  /** What something he bought really cost, and what it was for. */
  | { act: "amount"; cents: number }
  | { act: "category"; to: string }
  /** How often it comes back from `day` on (again.ts). Null: it does not any more, and `day` is the last of it. `cut`: where a repeat that has
   *  begun is parted, so the days gone keep what they had. */
  | { act: "repeat"; again: Again | null; day: string; cut?: string; start?: string; end?: string; until?: string }
  /** The last day it runs. */
  | { act: "until"; day: string }
  /** One day of it left out. `next`: where a task that holds one day at a time goes. */
  | { act: "skip"; day: string; next?: string }
  /** Money put toward a goal, on a day. */
  | { act: "saved"; cents: number; on: string };

/** Which fields a change can touch, so the Undo puts back those and nothing else. */
export function fieldsOf(of: EditOf, set: RecordSet, reminder: boolean): string[] {
  if (of === "waiting") return set.act === "due" ? ["followUpOn"] : set.act === "rename" ? ["title"] : ["status", "resolvedAt", "resolutionNote", "evidence"];
  if (of === "project" && set.act !== "due" && set.act !== "rename" && set.act !== "area") return ["status", "closedOn", "holdUntil"];
  if (of === "goal" && set.act !== "rename") return set.act === "due" ? ["by"] : set.act === "area" ? ["tags"] : set.act === "saved" ? ["saved"] : ["state", "achievedOn"];
  if (of === "expense") return ["merchant", "name", "amountCents", "category", "date", "month"];
  if (of === "bill") return ["amountCents", "dueDate"];
  switch (set.act) {
    case "done": return reminder ? ["reminder", "done"] : ["done", "due", "lastDone", "runLen", "bestRun", "doneCount", "lastCounted"];
    case "reopen": return reminder ? ["reminder", "done"] : ["done"];
    case "due": return of === "task" ? ["due", "slips", "moved"] : ["due"];
    case "priority": return ["priority"];
    case "rename": return [of === "task" ? "text" : "title"];
    case "person": return ["personId"];
    case "steps": return ["steps"];
    case "tick": return of === "task" ? ["steps"] : [];
    case "reword": return [];
    case "pin": return ["pinned"];
    case "hold": case "amount": case "category": case "saved": return [];
    case "note": return ["notes"];
    case "remind": return ["reminder", "due", "done", "slips", "moved"];
    case "unring": return ["reminder", "due", "done"];
    case "snooze": case "pause": return ["reminder", "done"];
    case "area": return of === "task" ? ["category", "extraCategories"] : ["category"];
    case "place": return ["location"];
    case "length": return ["end"];
    case "alert": return ["remindMin"];
    case "repeat": return of === "task" ? ["recurrence", "due", "reminder"] : ["date", "start", "end", "recurrence", "days", "interval", "nth", "until"];
    case "until": return of === "task" ? ["recurrence", "due", "reminder"] : ["until"];
    case "skip": return ["due", "reminder"];
  }
}

const at = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
export const spanWords = (mins: number): string => mins % 1440 === 0 ? `${mins / 1440} ${mins === 1440 ? "Day" : "Days"}`
  : mins % 60 === 0 ? `${mins / 60} ${mins === 60 ? "Hour" : "Hours"}` : mins > 60 ? `${Math.floor(mins / 60)} Hr ${mins % 60} Min` : `${mins} Minutes`;

/** The change in a few words: "Due Fri, Jan 1", "Reminder Off". */
export function saysOf(set: RecordSet): string {
  switch (set.act) {
    case "done": return "Done";
    case "reopen": return "Open Again";
    case "due": return set.due ? `Due ${weekdayShortDate(set.due)}` : "No Due Date";
    case "priority": return set.priority === "high" ? "High Priority" : set.priority === "low" ? "Low Priority" : "No Priority";
    case "rename": return `Named ${plain(set.to)}`;
    case "note": return `Adds ${plain(set.add)}`;
    case "remind": return `Reminds You ${set.date ? weekdayShortDate(set.date) + ", " : "at "}${at(set.time)}`;
    case "unring": return set.due ? `Now a Task, Due ${weekdayShortDate(set.due)}` : "Now a Task";
    case "snooze": return `Snoozed Until ${at(set.to)}`;
    case "pause": return set.paused ? "Reminder Off" : "Reminder On";
    case "area": return `In ${set.name}`;
    case "place": return `At ${plain(set.to)}`;
    case "length": return `Ends at ${at(set.end)}`;
    case "alert": return set.mins === null ? "Reminder On" : set.mins < 0 ? "Reminder Off" : `Alert ${spanWords(set.mins)} Before`;
    case "repeat": return set.again ? againWords(set.again, set.day) : "Does Not Repeat";
    case "until": return `Through ${weekdayShortDate(set.day)}`;
    case "skip": return `Skipped ${weekdayShortDate(set.day)}`;
    case "hold": return set.on ? "On Hold" : "Active Again";
    case "person": return set.person ? `With ${set.name}` : "No Person";
    case "steps": return set.add.length === 1 ? `Step: ${plain(set.add[0]!)}` : `Steps: ${set.add.map(plain).join(", ")}`;
    case "tick": return `${plain(set.line)} ${set.done ? "Checked Off" : "Back On"}`;
    case "reword": return set.to ? `Now Says ${plain(set.to)}` : `Takes Out ${plain(set.line)}`;
    case "pin": return set.on ? "Pinned" : "Unpinned";
    case "amount": return formatMoney(set.cents / 100, { always: true });
    case "category": return `In ${set.to}`;
    case "saved": return `${formatMoney(set.cents / 100, { always: true })} Saved Toward It`;
  }
}

/** A receipt names this many, and counts the rest. */
const NAMED = 8;
/** The receipt. `next`: a repeating task went to its next day instead of finishing. `reminders`: every one of them is a reminder, and is called that. */
export function editReceipt(set: RecordSet, names: string[], next?: string, of: EditOf = "task", reminders = false): string {
  const many = names.length > 1, list = "\n" + [...names.slice(0, NAMED).map(plain), ...(names.length > NAMED ? [`${names.length - NAMED} More`] : [])].join("\n"), one = plain(names[0] ?? "");
  // What each of these is called when it is finished: a thing he waits for arrives, and a goal is reached.
  if (!many && set.act === "done" && of === "waiting") return `Off Your Waiting List: ${one}`;
  if (!many && set.act === "reopen" && of === "waiting") return `Waiting Again: ${one}`;
  if (!many && of === "bill") return lineCase(`${one} · ${saysOf(set)}`);
  if (!many && set.act === "done" && of === "goal") return `Goal Achieved: ${one}`;
  if (!many && set.act === "saved") return `${formatMoney(set.cents / 100, { always: true })} Toward ${one}\n${weekdayShortDate(set.on)}`;
  if (set.act === "steps") return `Added to ${one}\n${set.add.map(plain).join("\n")}`;
  if (set.act === "tick") return `${saysOf(set)} · ${one}`;
  const count = `${names.length} ${reminders ? "Reminders" : set.act === "due" || set.act === "done" ? "Tasks" : "Things"}`;
  switch (set.act) {
    case "done": return many ? `Done: ${count}${list}` : next ? `Done for today: ${one} · Next ${weekdayShortDate(next)}` : `Done: ${one}`;
    case "reopen": return many ? `Open Again: ${count}${list}` : `Open Again: ${one}`;
    case "pause": return many ? `${set.paused ? "Turned Off" : "Turned On"}: ${count}${list}` : lineCase(`${one} · ${saysOf(set)}`);
    case "due": return set.due ? (many ? `Moved ${count} to ${weekdayShortDate(set.due)}${list}` : `Moved to ${weekdayShortDate(set.due)}: ${one}`) : `Cleared the date: ${many ? count + list : one}`;
    case "rename": return `Renamed: ${plain(set.to)}\nWas ${one}`;
    case "note": return `Added to ${one}\n${of === "expense" ? forWhat(plain(set.add)) : plain(set.add)}`;
    case "reword": return set.to ? `Changed ${one}\n${plain(set.to)}${set.line ? `\nWas ${plain(set.line)}` : ""}` : `Taken Out of ${one}\n${plain(set.line)}`;
    case "repeat": return `${lineCase(`${one} · ${saysOf(set)}`)}\n${set.again ? `From ${weekdayShortDate(set.day)}${set.start ? `, ${at(set.start)}` : ""}${set.until ? ` · Through ${weekdayShortDate(set.until)}` : ""}` : `The Last One Is ${weekdayShortDate(set.day)}`}`;
    case "skip": return many ? `${saysOf(set)}: ${count}${list}` : `${lineCase(`${one} · ${saysOf(set)}`)}${set.next ? `\nNext Is ${weekdayShortDate(set.next)}` : ""}`;
    default: return many ? `${saysOf(set)}: ${count}${list}` : lineCase(`${one} · ${saysOf(set)}`);
  }
}
