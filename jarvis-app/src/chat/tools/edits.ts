// A CHANGE TO SOMETHING HE ALREADY HAS (Dave, 26 December 2026: "everything Dave can say to Alfred in Muse chat and have done, the HAiGEN chat
// does too"). One thing set on a record, or the same thing on several ("mark the first two done"): finished or not, its day, its name, how much it
// matters, its area, words added, when a reminder rings, where an event is, when it ends, how long before it he hears.
//
// What is set, what the receipt says of it, and which fields the Undo puts back. The writes themselves are the services' own (writeDeps.ts), so a
// tick here rolls a repeating task and counts a run exactly as the tick on the page does. Pure.
import { fmtTime } from "../../schedule/calendar";
import { lineCase } from "../../shared/casing";
import { weekdayShortDate } from "../../shared/dateFormat";
import { plain } from "./plain";

export type EditOf = "task" | "event" | "note";
export type RecordSet =
  | { act: "done" } | { act: "reopen" }
  | { act: "due"; due: string | null }
  | { act: "priority"; priority: "high" | "low" | null }
  | { act: "rename"; to: string }
  | { act: "note"; add: string }
  /** When a reminder rings. `date`: only that day of one that repeats, `from` the day it leaves. */
  | { act: "remind"; time: string; date?: string; from?: string }
  | { act: "snooze"; to: string }
  | { act: "pause"; paused: boolean }
  | { act: "area"; area: string; name: string }
  | { act: "place"; to: string }
  | { act: "length"; end: string }
  | { act: "alert"; mins: number };

/** Which fields a change can touch, so the Undo puts back those and nothing else. */
export function fieldsOf(of: EditOf, set: RecordSet, reminder: boolean): string[] {
  switch (set.act) {
    case "done": return reminder ? ["reminder", "done"] : ["done", "due", "lastDone", "runLen", "bestRun", "doneCount", "lastCounted"];
    case "reopen": return reminder ? ["reminder", "done"] : ["done"];
    case "due": return ["due", "slips", "moved"];
    case "priority": return ["priority"];
    case "rename": return [of === "task" ? "text" : "title"];
    case "note": return ["notes"];
    case "remind": return ["reminder", "due", "done", "slips", "moved"];
    case "snooze": case "pause": return ["reminder", "done"];
    case "area": return of === "task" ? ["category", "extraCategories"] : ["category"];
    case "place": return ["location"];
    case "length": return ["end"];
    case "alert": return ["remindMin"];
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
    case "snooze": return `Snoozed Until ${at(set.to)}`;
    case "pause": return set.paused ? "Reminder Off" : "Reminder On";
    case "area": return `In ${set.name}`;
    case "place": return `At ${plain(set.to)}`;
    case "length": return `Ends at ${at(set.end)}`;
    case "alert": return `Alert ${spanWords(set.mins)} Before`;
  }
}

/** The receipt. `next`: a repeating task went to its next day instead of finishing. */
export function editReceipt(set: RecordSet, names: string[], next?: string): string {
  const many = names.length > 1, list = "\n" + names.map(plain).join("\n"), one = plain(names[0] ?? "");
  const count = `${names.length} ${set.act === "due" || set.act === "done" ? "Tasks" : "Things"}`;
  switch (set.act) {
    case "done": return many ? `Done: ${count}${list}` : next ? `Done for today: ${one} · Next ${weekdayShortDate(next)}` : `Done: ${one}`;
    case "reopen": return many ? `Open Again: ${count}${list}` : `Open Again: ${one}`;
    case "due": return set.due ? (many ? `Moved ${count} to ${weekdayShortDate(set.due)}${list}` : `Moved to ${weekdayShortDate(set.due)}: ${one}`) : `Cleared the date: ${many ? count + list : one}`;
    case "rename": return `Renamed: ${plain(set.to)}\nWas ${one}`;
    case "note": return `Added to ${one}\n${plain(set.add)}`;
    default: return many ? `${saysOf(set)}: ${count}${list}` : lineCase(`${one} · ${saysOf(set)}`);
  }
}
