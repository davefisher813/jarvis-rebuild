// EVERY CHANGE A CARD CAN HOLD (the team's Ask card agreement, 22 December 2026; Dave's order of 26 December 2026).
//
// The chat had two kinds of card. The model's three writes were data with a hash; everything the app read for itself (an event moved, a day
// cancelled, a capture, a revoke) was a question held open in memory, with the write waiting in the code behind it. A card like that cannot
// wait: his next message answered it "no", another device never saw it, and closing the app lost it. So each of those changes is data here
// too, beside the three (proposals.ts, ProposalContent), and there is one card, one hash, one approval and one executor for all of them.
//
// WHAT IT HOLDS IS WHAT THE CARD SHOWS. A change to a record carries the few facts he was shown of it (`was`), never a copy of the record: the
// executor reads the record again just before it is touched, compares those facts, and builds the Undo from the record as it was then.
//
// NEARLY RIGHT IS ENOUGH: a day or a time on a card is a part he can tap (capturePlan.ts, CardPart). `applyEdit` makes the new exact version,
// which has its own hash, and that version is what his tap approves.
//
// Pure: no service, no clock but the one handed in.

import { phoneText } from "../../people/contactMethods";
import type { PlannedSave } from "../../paste/smartPaste";
import type { Correction } from "../../paste/correction";
import type { EventData, EventItem } from "../../schedule/types";
import type { SpokenSet } from "../../capture/spokenSet";
import { setWords } from "../../capture/spokenSet";
import type { TaskData } from "../../notes/types";
import { planRows, rowText, slotParts, type CardRow } from "../capturePlan";
import { slotWords, type Slot } from "../eventChange";
import { clashWords, trueClashes } from "../../schedule/reality";
import { fmtTime, isAllDay } from "../../schedule/calendar";
import { lineCase, titleCase } from "../../shared/casing";
import { weekdayShortDate } from "../../shared/dateFormat";
import { describeRepeat, repeatRuleOf, scheduleKindOf } from "../../tasks/reminders";
import { plain } from "./plain";
import { EDIT_NOUN, saysOf, type EditOf, type RecordSet } from "./edits";
import { isOther, OTHER_KINDS, otherFace, otherLeft, otherSlot, otherSubject, type OtherChange } from "./otherChanges";
import type { StrandCategory, StrandType } from "../../brain/strands/types";
import type { Lesson } from "../../rules/lesson";

/** What a card shows of an event. */
export interface EventFacts { title: string; date: string; start: string; end?: string; repeats?: true }
/** What a card shows of a task. `rings`: it is a reminder, and this is when it goes off: two of one name are told apart by it. */
export interface TaskFacts { text: string; due: string | null; done: boolean; rings?: string }

export type AppChange =
  | OtherChange
  /** What was read from his words, exactly as it will be written (paste/smartPaste.ts). `names`: its areas and people, by id, for the card. */
  | { kind: "save"; plan: PlannedSave[]; names?: Record<string, string>; list?: true; remaining?: string; /** A name he put right in the line it came from (chat/lesson.ts). */ learn?: Lesson }
  | { kind: "delete_tasks"; tasks: { id: string; was: TaskFacts }[]; /** Bills and reminders were asked for too, and stay. */ stay?: true; /** One task: its area's name. */ area?: string }
  /** `on`: the day of a repeat this is about, and `copyId` the id that one day will have on its own. `instead`: the one repair after a move
   *  ran into something. */
  | { kind: "move_event"; id: string; was: EventFacts; to: Slot; scope?: "one" | "all"; on?: string; copyId?: string; instead?: { clash: string; costs: string[] } }
  | { kind: "cancel_events"; verb: "cancel" | "delete"; events: { id: string; was: EventFacts }[]; /** How many that day repeat, and so stay. */ stay?: number; /** One day of a repeat. */ on?: string; /** With `on`: that day and every one after it. */ rest?: true; /** The days of one repeat that are off ("no practice for the rest of the month"). */ days?: string[] }
  /** What somebody owes him, or he owes them. `watch`: a reply he asked to be told about. */
  | { kind: "track"; side: "owed" | "owe"; id?: string; what: string; title: string; who: string; personId?: string; due?: string; said?: string; watch?: string; at: string }
  | { kind: "revoke_decision"; id: string; decision: string; says: string }
  /** The same change to one record he has, or to several (edits.ts). `on`: only that day of an event that repeats, which becomes an event of its
   *  own with the change in it, under `copyId`; the rest stay as they were. */
  | { kind: "edit"; of: EditOf; items: { id: string; title: string }[]; set: RecordSet; on?: string; copyId?: string; /** They are reminders, every one, and are called that. */ reminders?: true;
      /** What this fix of his teaches, kept once the change stands and taken back with it (chat/lesson.ts). */ learn?: Lesson }
  /** Lines put on the end of a note, as the next items when it ends in a list. `make`: there is no such note yet, so it starts here. */
  | { kind: "add_to_note"; id?: string; title: string; lines: string[]; make?: true }
  /** One thing of his by its name. Always a card. */
  | { kind: "delete_record"; of: DeletedOf; id: string; title: string }
  /** One thing he deleted, put back under its own id: out of the Trash (data/trash.ts), or a note out of its own Recently Deleted. His own words
   *  put it back at once, with its Undo: a restore is not on the list of what asks (chat/ownRule.ts). */
  | { kind: "restore"; of: RestoredOf; id: string; title: string }
  /** What he told it to know (chat/memory.ts). `self`: it is about him, so it belongs with what the app knows of him. `was`: the one it takes the
   *  place of, in the words it was kept in, so there is never an old answer beside the new one. */
  | { kind: "remember"; id?: string; text: string; self?: StrandCategory; type?: StrandType; rule?: true; was?: FactRef }
  | { kind: "log_set"; set: SpokenSet; why: string }
  | { kind: "amend_set"; from: SpokenSet; to: SpokenSet; name: string; where: "session" | "quick"; at: { idx?: number; workoutId?: string; ids: string[] }; why: string }
  /** A correction of the thing just saved (paste/correction.ts). */
  | { kind: "correct"; id: string; of: "task" | "event"; title: string; personId?: string; fix: Exclude<Correction, { kind: "unresolved" }>; said: string; learn?: Lesson }
  /** A message about a change, left in the composer. Nothing here sends. `about`: the event it is about, as the message says it stands. */
  | { kind: "draft_message"; personId: string; name: string; email: string; subject: string; body: string; about?: { id: string; now: EventFacts | null }; /** Said over it in place of "Draft for X". */ note?: string;
      /** He asked for this message itself, so its words are on the card first. A text opens in Messages, an email in the composer. */
      medium?: "text" | "email"; phone?: string };

/** One thing he told it, and which list holds it. */
export interface FactRef { of: "strand" | "memory"; id: string; text: string }
/** What can be deleted by its name besides a task and an event, which have kinds of their own. The last two are things he told it. */
export type DeletedOf = "note" | "project" | "goal" | "person" | "bill" | "expense" | "waiting" | "strand" | "memory";
export const DELETED_WORD: Record<DeletedOf, string> = { note: "Note", project: "Project", goal: "Goal", person: "Contact", bill: "Bill", expense: "Expense", waiting: "Follow-Up", strand: "Memory", memory: "Memory" };
const isFact = (of: DeletedOf) => of === "strand" || of === "memory";
/** What can come back: everything the Trash keeps a copy of, and a note. */
export type RestoredOf = "task" | "reminder" | "event" | "note" | "project" | "goal" | "person" | "bill" | "decision";
export const RESTORED_WORD: Record<RestoredOf, string> = { task: "Task", reminder: "Reminder", event: "Event", note: "Note", project: "Project", goal: "Goal", person: "Contact", bill: "Bill", decision: "Decision" };

export type AppChangeKind = AppChange["kind"];
const APP_KINDS: readonly string[] = ["save", "delete_tasks", "move_event", "cancel_events", "track", "revoke_decision", "log_set", "amend_set", "correct", "draft_message", "edit", "add_to_note", "delete_record", "restore", "remember"] satisfies AppChangeKind[];
export const isAppChange = (c: { kind: string }): c is AppChange => APP_KINDS.includes(c.kind) || OTHER_KINDS.includes(c.kind);

export const eventFacts = (e: Pick<EventData, "title" | "date" | "start" | "end" | "recurrence">): EventFacts =>
  ({ title: e.title, date: e.date, start: e.start, ...(e.end ? { end: e.end } : {}), ...(e.recurrence && e.recurrence !== "none" ? { repeats: true as const } : {}) });
export const sameEvent = (a: EventFacts, b: EventFacts): boolean =>
  a.title === b.title && a.date === b.date && a.start === b.start && (a.end ?? "") === (b.end ?? "") && !!a.repeats === !!b.repeats;
/** When it goes off, in a few words. */
const ringsWhen = (r: NonNullable<TaskData["reminder"]>): string => {
  const rule = repeatRuleOf(r), day = rule.kind === "once" ? (r.startDate ? weekdayShortDate(r.startDate) : "") : describeRepeat(rule);
  return [day, r.time && scheduleKindOf(r) !== "unscheduled" ? at(r.time) : ""].filter(Boolean).join(", ") || "No Time Set";
};
export const taskFacts = (t: Pick<TaskData, "text" | "due" | "done" | "reminder">): TaskFacts => ({ text: t.text, due: t.due ?? null, done: !!t.done, ...(t.reminder ? { rings: ringsWhen(t.reminder) } : {}) });
/** What these are called: his reminders, or his tasks. */
/** The card that takes these off his list, each kept as it stands so an Undo puts it back whole. */
export const deletionOf = (rows: readonly { id: string; data: TaskData }[], area?: string): Extract<AppChange, { kind: "delete_tasks" }> => ({ kind: "delete_tasks", tasks: rows.map((t) => ({ id: t.id, was: taskFacts(t.data) })), ...(area ? { area } : {}) });
export const deletedNoun = (c: Extract<AppChange, { kind: "delete_tasks" }>): "Reminder" | "Task" => (c.tasks.every((t) => t.was.rings !== undefined) ? "Reminder" : "Task");
export const sameTask = (a: TaskFacts, b: TaskFacts): boolean => a.text === b.text && a.due === b.due && a.done === b.done;

/** What the change is of, so a newer card for the same thing takes the older one's place. */
export function slotOfChange(c: AppChange): string {
  if (isOther(c)) return otherSlot(c);
  switch (c.kind) {
    case "save": return "save:" + c.plan.map((p) => `${p.kind}=${p.title.trim().toLowerCase()}`).join("|");
    case "delete_tasks": return c.tasks.length === 1 ? `update:${c.tasks[0]!.id}` : "delete:" + c.tasks.map((t) => t.id).join(",");
    case "move_event": return `event:${c.id}`;
    case "cancel_events": return c.events.length === 1 ? `event:${c.events[0]!.id}` : "cancel:" + c.events.map((e) => e.id).join(",");
    case "track": return `track:${c.side}:${c.who.toLowerCase()}:${c.title.toLowerCase()}`;
    case "revoke_decision": return `revoke:${c.id}`;
    case "log_set": return `set:${setWords(c.set, c.set.name).toLowerCase()}`;
    case "amend_set": return `set:${c.at.ids.join(",")}`;
    case "correct": return `correct:${c.id}`;
    case "draft_message": return `draft:${c.personId}:${c.subject.toLowerCase()}`;
    // Two things changed about one record are two changes: its new name never took the place of where it is (28 December 2026, "her office, 40 mill st").
    case "edit": return `edit:${c.of}:${c.set.act}:${c.items.map((i) => i.id).join(",")}`;
    case "add_to_note": return `note:${(c.make ? c.title : c.id ?? c.title).toLowerCase()}`;
    case "delete_record": return `delete:${c.of}:${c.id}`;
    case "restore": return `restore:${c.id}`;
    case "remember": return `fact:${c.was?.id ?? c.text.toLowerCase()}`;
  }
}

const n = (count: number, one: string) => `${count} ${count === 1 ? one : one + "s"}`;
const at = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const dayOf = (s: { date: string; start: string }) => slotWords(s).split(",").slice(0, 2).join(",");
const only = (text: string): CardRow => [{ text }], said = (text: string): CardRow => [{ text, his: true }];
const lookup = (names?: Record<string, string>) => ({ area: (id: string) => names?.[id], person: (id: string) => names?.[id] });
const staying = (k: number | undefined) => (k ? `${k} That ${k === 1 ? "Repeats Stays" : "Repeat Stay"}` : "");

export interface Face { title: string; rows: CardRow[]; yes: string; danger?: true }

/** The card: its question, its lines, and its button named for what it does. */
export function faceOf(c: AppChange): Face {
  if (isOther(c)) return otherFace(c);
  switch (c.kind) {
    case "save": return { ...planRows(c.plan, lookup(c.names)), yes: "Approve" };
    case "delete_tasks": {
      const one = c.tasks.length === 1 ? c.tasks[0]! : null, noun = deletedNoun(c);
      if (one) return { title: `Delete This ${noun}?`, rows: [only(plain(one.was.text)), only(one.was.rings !== undefined ? `${c.area ? `${c.area} · ` : ""}${one.was.rings}` : `${c.area || "My Inbox"} · ${one.was.due ? weekdayShortDate(one.was.due) : "No due date"}`)], yes: `Delete ${noun}`, danger: true };
      const k = c.tasks.length, done = c.tasks.filter((t) => t.was.done).length;
      return {
        title: `Delete ${n(k, noun)}?`, yes: `Delete ${n(k, noun)}`, danger: true,
        rows: [...(done && done < k ? [only(`${k - done} Open · ${done} Done`)] : []), ...c.tasks.slice(0, 5).map((t) => only(plain(t.was.text))), ...(k > 5 ? [only(`${k - 5} More`)] : []), ...(c.stay ? [only("Bills and Reminders Stay")] : [])],
      };
    }
    case "move_event": {
      if (c.instead) return { title: lineCase(`Move ${c.was.title} to ${at(c.to.start)} Instead?`), rows: [only(c.instead.clash), only(c.instead.costs.join(" · "))], yes: `Move to ${at(c.to.start)}` };
      if (c.scope === "all") return { title: lineCase(`Move Every ${c.was.title}?`), rows: [[{ text: `Every One · ${at(c.to.start)} From ${dayOf(c.to)}` }]], yes: "Move Every One" };
      const from = only((c.scope === "one" ? "This One · " : "") + slotWords({ date: c.on ?? c.was.date, start: c.was.start }));
      return { title: lineCase(`Move ${c.was.title}?`), yes: "Approve", rows: [[...from, { text: "to" }, ...slotParts({ date: c.to.date, start: c.to.start }, { date: "date", start: "start" })]] };
    }
    case "cancel_events": {
      const verb = titleCase(c.verb), one = c.events.length === 1 && !c.stay ? c.events[0]! : null;
      if (one && c.rest) return { title: lineCase(`${verb} Every ${one.was.title}?`), rows: [only(`From ${dayOf({ date: c.on!, start: one.was.start })} On`), only("The Ones Before Stay")], yes: `${verb} Every One`, danger: true };
      if (one && c.days) return { title: lineCase(`${verb} ${one.was.title} on ${n(c.days.length, "Day")}?`), rows: [...c.days.slice(0, 5).map((d) => only(slotWords({ date: d, start: one.was.start }))), ...(c.days.length > 5 ? [only(`${c.days.length - 5} More, Through ${weekdayShortDate(c.days.at(-1)!)}`)] : []), only("The Rest Stay as They Were")], yes: `${verb} ${n(c.days.length, "Day")}`, danger: true };
      if (one) return { title: lineCase(`${verb} ${one.was.title}?`), rows: [only((c.on ? "Just This One · " : "") + slotWords({ date: c.on ?? one.was.date, start: one.was.start }))], yes: c.verb === "delete" ? "Delete Event" : "Approve", danger: true };
      return { title: `${verb} ${n(c.events.length, "Event")}?`, rows: [...c.events.map((e) => only(`${e.was.title} · ${slotWords(e.was)}`)), ...(c.stay ? [only(staying(c.stay))] : [])], yes: `${verb} ${n(c.events.length, "Event")}`, danger: true };
    }
    case "track": {
      if (c.watch) return { title: "Watch for a Reply?", rows: [only(c.who), only(`About ${c.watch}`)], yes: "Watch" };
      return {
        title: "Track This?", yes: "Track",
        rows: [only(c.side === "owed" ? `Waiting on ${c.who}` : `You owe ${c.who}`), only(c.title), c.due ? [{ text: "Due" }, { text: weekdayShortDate(c.due), edit: { key: "due", kind: "day", value: c.due, label: "Change the Day" } }] : only("No date")],
      };
    }
    case "revoke_decision": return { title: "Revoke This Decision?", rows: [only(c.says)], yes: "Revoke" };
    case "log_set": return { title: `Log ${setWords(c.set, c.set.name)}?`, rows: [only(c.why)], yes: "Log It" };
    case "amend_set": return { title: `Log ${setWords(c.to, c.name)}?`, rows: [only(c.why)], yes: "Log It" };
    case "correct": return { title: "Apply Correction", rows: [only(`${c.title} · ${c.said}`)], yes: "Approve" };
    case "edit": {
      const noun = c.reminders ? "Reminder" : EDIT_NOUN[c.of], many = c.items.length > 1;
      return { title: many ? `Change ${n(c.items.length, noun)}?` : `Change This ${noun}?`, rows: [...c.items.slice(0, 8).map((i) => only(plain(i.title))), ...(c.items.length > 8 ? [only(`${c.items.length - 8} More`)] : []), only(saysOf(c.set)), ...(c.on ? [only(`Just This One · ${weekdayShortDate(c.on)}`)] : [])], yes: "Approve" };
    }
    case "add_to_note": return { title: lineCase(c.make ? `Start a Note Called ${c.title}?` : `Add to ${c.title}?`), rows: c.lines.map((l) => said(plain(l))), yes: "Approve" };
    case "remember": return { title: c.was ? "Change What I Know?" : "Remember This?", rows: [said(c.text), ...(c.was ? [said(`Was ${c.was.text}`)] : [])], yes: "Remember It" };
    case "delete_record": if (isFact(c.of)) return { title: "Forget This?", rows: [only(c.title)], yes: "Forget It", danger: true };
      return { title: lineCase(`Delete ${c.title}?`), rows: [only(DELETED_WORD[c.of])], yes: `Delete ${DELETED_WORD[c.of]}`, danger: true };
    case "restore": return { title: lineCase(`Put ${c.title} Back?`), rows: [only(`${RESTORED_WORD[c.of]} · Deleted`)], yes: "Put Back" };
    case "draft_message": {
      if (!c.medium) return { title: lineCase(`Draft a Message to ${c.name}?`), rows: [only(c.subject)], yes: "Write Draft" };
      // Who it goes to is said by where it goes, before the tap: a name can be on two cards, an address cannot.
      const text = c.medium === "text", none = text ? !c.phone : !c.email, to = text ? (c.phone ? phoneText(c.phone) : "") : c.email;
      return { title: lineCase(`${text ? "Text" : "Email"} ${c.name}?`), rows: [...(to ? [only(`To ${to}`)] : []), ...c.body.split(/\n+/).filter(Boolean).slice(0, 6).map((l) => said(l)), ...(none ? [only(text ? "No Number Saved · You Pick Them in Messages" : "No Email Saved · You Add It in the Draft")] : [])], yes: text ? "Open in Messages" : "Open the Draft" };
    }
  }
}

/** A few words for the change: the row a waiting card folds to, and the line kept when it is set aside. */
export function subjectOfChange(c: AppChange): string {
  if (isOther(c)) return otherSubject(c);
  switch (c.kind) {
    case "save": return c.plan.length === 1 ? c.plan[0]!.title : n(c.plan.length, "Item");
    case "delete_tasks": return c.tasks.length === 1 ? plain(c.tasks[0]!.was.text) : n(c.tasks.length, deletedNoun(c));
    case "move_event": return c.was.title;
    case "cancel_events": return c.events.length === 1 ? c.events[0]!.was.title : n(c.events.length, "Event");
    case "track": return c.title;
    case "revoke_decision": return titleCase(c.decision);
    case "log_set": return setWords(c.set, c.set.name);
    case "amend_set": return setWords(c.to, c.name);
    case "correct": return c.title;
    case "draft_message": return lineCase(`${c.medium === "text" ? "Text" : c.medium === "email" ? "Email" : "Message"} to ${c.name}`);
    case "edit": return c.items.length === 1 ? plain(c.items[0]!.title) : n(c.items.length, c.reminders ? "Reminder" : EDIT_NOUN[c.of]);
    case "add_to_note": case "delete_record": case "restore": return c.title;
    case "remember": return c.text;
  }
}

/** What the thread says when he leaves a card alone. */
export function leftAlone(c: AppChange): string {
  if (isOther(c)) return otherLeft(c);
  switch (c.kind) {
    case "save": return "Left It Alone · Nothing Was Saved";
    case "delete_tasks": return c.tasks.length === 1 ? "Left it alone · Nothing was deleted" : "Left them alone · Nothing was deleted";
    case "move_event": return c.instead ? "Left Where You Put It" : "Not Moved · Nothing Changed";
    case "cancel_events": return c.verb === "delete" ? "Left it alone · Nothing was deleted" : c.events.length > 1 ? "Left them alone · Nothing was cancelled" : "Not Cancelled · Nothing Changed";
    case "track": return c.watch ? "Not Watching for a Reply" : "Not tracked · Nothing saved";
    case "revoke_decision": return "Still in Force · Nothing Changed";
    case "log_set": return "Not Logged · Nothing Changed";
    case "amend_set": return "Nothing Changed";
    case "correct": return "Left it alone · Nothing was changed";
    case "draft_message": return "No Draft Written";
    case "edit": case "add_to_note": case "restore": return "Left it alone · Nothing was changed";
    case "delete_record": return isFact(c.of) ? "Left it alone · Nothing was forgotten" : "Left it alone · Nothing was deleted";
    case "remember": return "Left It Alone · Nothing Was Saved";
  }
}

// ---- EDITING ON THE CARD ----

const DAY = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** A new start keeps the length; one that would run past midnight keeps the start and drops the end. */
function restart<T extends { start?: string; end?: string }>(s: T, start: string): T {
  if (!s.end || !s.start) return { ...s, start };
  const end = mins(start) + mins(s.end) - mins(s.start);
  const { end: _was, ...rest } = s;
  return end > mins(start) && end < 24 * 60 ? { ...s, start, end: hhmm(end) } : { ...(rest as T), start };
}

/** The new exact version of a card after he changed one part of it, or null when that is no change this card can take. */
export function editChange(c: AppChange, key: string, value: string): AppChange | null {
  const day = DAY.test(value), time = TIME.test(value);
  if (c.kind === "move_event" && !c.instead && c.scope !== "all") {
    if (key === "date" && day) return { ...c, to: { ...c.to, date: value } };
    if (key === "start" && time) return { ...c, to: restart(c.to, value) };
    return null;
  }
  if (c.kind === "edit" && c.set.act === "due" && key === "due" && day) return { ...c, set: { act: "due", due: value } };
  if ((c.kind === "track" || c.kind === "create_record") && key === "due" && day) return { ...c, due: value };
  if (c.kind !== "save") return null;
  const [i, field] = [Number(key.split(".")[0]), key.split(".")[1]];
  const p = c.plan[i], r = p?.result;
  if (!p || !r) return null;
  let next: typeof r | null = null;
  if (field === "date" && day) {
    const m = r.reminder;
    next = m ? { ...r, ...(r.date ? { date: value } : {}), reminder: { ...m, ...(m.startDate || m.repeat?.kind === "once" ? { startDate: value } : {}) } } : { ...r, date: value };
  } else if (field === "start" && time) next = restart(r, value);
  else if (field === "end" && time && r.start && mins(value) > mins(r.start)) next = { ...r, end: value };
  else if (field === "time" && time && r.reminder) next = { ...r, reminder: { ...r.reminder, time: value } };
  return next ? { ...c, plan: c.plan.map((x, k) => (k === i ? { ...x, result: next! } : x)) } : null;
}

// ---- WHAT IT BUMPS INTO ----

/** What the change runs into on his calendar, said before he taps ("Overlaps Dinner at 6:00 PM"). Empty when it runs into nothing. */
export function clashesOf(c: { kind: string }, events: readonly EventItem[], home: string): string[] {
  if (!isAppChange(c)) return [];
  // The rest of a series, moved, has an id of its own: "Overlaps Practice at 6:30" was said of the very practice that had just been moved there.
  const own_ = "copyId" in c ? c.copyId : undefined;
  const lines = (moving: EventData, to: Slot, ignore?: string, itself: (e: EventItem) => boolean = () => false) => {
    const hits = trueClashes(events.filter((e) => e.id !== own_ && !itself(e)), moving, to, home, ignore);
    return hits[0] ? [clashWords(hits[0]) + (hits.length > 1 ? ` · ${hits.length - 1} More` : "")] : [];
  };
  if (c.kind === "move_event" && !c.instead) {
    const ev = events.find((e) => e.id === c.id);
    // Every one of them, moved from a day on, is a series of its own by now: practice was said to overlap practice.
    return ev ? lines(ev.data, c.to, c.id, (e) => e.data.title === ev.data.title && e.data.start === c.to.start) : [];
  }
  if (c.kind === "save") return c.plan.flatMap((p) => {
    const r = p.result;
    // The whole day overlaps nothing by the clock: it was said to run into itself at midnight.
    if (p.kind !== "event" || !r?.date || !r.start || isAllDay({ start: r.start, end: r.end })) return [];
    return lines({ title: p.title, category: "", date: r.date, start: r.start, ...(r.end ? { end: r.end } : {}) } as EventData, { date: r.date, start: r.start, ...(r.end ? { end: r.end } : {}) }, p.write?.id);
  });
  return [];
}

// ---- THE IDS IT WILL MAKE ----

/** The change with the ids its records will have. A create keeps its id for the try, a retry and an offline replay, so it can never be made
 *  twice, whichever device or run gets there. `id(i)` is asked once for each record that has none yet. */
export function withChangeIds(c: AppChange, id: (i: number) => string): AppChange {
  if (c.kind === "save") return { ...c, plan: c.plan.map((p, i) => (p.write?.id ? p : { ...p, write: { raw: p.title, ...p.write, id: id(i) } })) };
  if (c.kind === "track" || (c.kind === "add_to_note" && c.make) || (c.kind === "remember" && !c.was)) return c.id ? c : { ...c, id: id(0) };
  if (c.kind === "create_record" && c.tasks) return c.id ? c : { ...c, id: id(0), taskIds: c.tasks.map((_t, i) => id(i + 1)) };
  if (c.kind === "create_record" || c.kind === "add_sub" || c.kind === "protect" || (c.kind === "set_balance" && c.where === "new")) return c.id ? c : { ...c, id: id(0) };
  if (c.kind === "pay_bill") return c.txId ? c : { ...c, txId: id(0) };
  if ((c.kind === "move_event" && c.scope === "one") || (c.kind === "edit" && c.on)) return c.copyId ? c : { ...c, copyId: id(0) };
  return c;
}

/** The card's lines as plain words, the question first. */
export const faceLines = (f: Face): string[] => [f.title, ...f.rows.map(rowText)];
