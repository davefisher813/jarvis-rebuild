// WHAT THE MODEL ASKS TO HAVE CHANGED, FINISHED OR TAKEN AWAY (26 December 2026). The record is read first and the change is made from what it says
// now, so a change that is already so is no change, one day of a repeat is never confused with all of it, and what is named is what is touched.
//
// Each part of a change that needs a write of its own is a change of its own: the parts stand by themselves, and a new name goes last, because the
// ones before it are checked against the name the card showed. Nothing here writes, and nothing here decides whether it asks.
import type { TaskData } from "../../notes/types";
import { addDays, addMinutes, isAllDay, minutesBetween, nextOccurrence, occursOn, shiftFitsDay } from "../../schedule/calendar";
import { isPaid } from "../../money/ledger/status";
import { linesIn } from "../../notes/docModel";
import { titleCase } from "../../shared/casing";
import { movedFrom, scheduleKindOf } from "../../tasks/reminders";
import { weekdayOf } from "../../shared/rhythm";
import { eventRepeat, skipOf, taskComesBack, taskRepeat } from "../again";
import { alertFor, repeats } from "../alertFor";
import { NO_REMINDER } from "../../schedule/eventRemind";
import { cancelOf, moveOf, repeatMove } from "../build";
import { revokePreview } from "../rules";
import type { Slot } from "../eventChange";
import { ToolFailure } from "./dispatcher";
import { taskFacts, type DeletedOf } from "./changes";
import type { EditOf, RecordSet } from "./edits";
import type { Priority, ProposalContent } from "./proposals";
import { above, againOf, areaNamed, centsOf, checkDay, checkPast, clean, cleanLines, cleanList, contact, dayOr, deskOf, gone, idOf, refOf, rollOf, type Proposed, type ProposeDeps, type Proposer } from "./proposeKit";

export type ChangeName = "update_task" | "capture_decision" | "update_event" | "add_to_note" | "update_record" | "delete_items";

const NOTHING_NEW = "That would not change anything about this";
const editOf = (of: EditOf, id: string, title: string) => (set: RecordSet, on?: string): ProposalContent => ({ kind: "edit", of, items: [{ id, title }], set, ...(on ? { on } : {}) });
/** One part of a call is one change; several are several, a new name last. */
const parts = (all: ProposalContent[], what: string): Proposed => {
  if (!all.length) throw new ToolFailure("nothing_to_change", `${NOTHING_NEW} ${what}.`);
  const named = (c: ProposalContent) => (c.kind === "edit" && c.set.act === "rename" ? 1 : 0);
  return all.length === 1 ? all[0]! : [...all].sort((a, b) => named(a) - named(b));
};

/** The one line of a note that holds these words, with the others in their place. Nothing in their place takes them out, and a line left with nothing goes. */
export function rewordOf(lines: readonly string[], find: string, put: string): Extract<RecordSet, { act: "reword" }> {
  const low = find.toLowerCase(), hit = lines.flatMap((l, i) => (find && l.toLowerCase().includes(low) ? [i] : []));
  if (!hit.length) throw new ToolFailure("not_in_note", "Those words are not in the note as given. Open it with read_document and give them exactly as they stand in it.");
  const line = lines[hit[0]!]!, at = line.toLowerCase().indexOf(low);
  if (hit.length > 1 || line.toLowerCase().indexOf(low, at + 1) >= 0) throw new ToolFailure("which_one", `Those words are in it more than once: ${hit.slice(0, 4).map((i) => lines[i]).join(" | ")}. Give more of the line, or the whole of it.`);
  const to = (line.slice(0, at) + put + line.slice(at + find.length)).replace(/\s+([,.;:!?])/g, "$1").replace(/\s+/g, " ").trim(), gone = !/[\p{L}\p{N}]/u.test(to), after = lines[hit[0]! - 1];
  if (to === line) throw new ToolFailure("nothing_to_change", "It says that already.");
  return { act: "reword", line, to: gone ? "" : to, ...(gone && after ? { after } : {}) };
}

export function makeChanges(deps: ProposeDeps): Record<ChangeName, Proposer> {
  const today = () => deps.today();

  // ---- A TASK OR A REMINDER ----
  const update_task: Proposer = async (input) => {
    const taskId = idOf(input.ref, "task"), t = await deps.task(taskId);
    if (!t) throw new ToolFailure("not_found", "That task no longer exists.");
    if (input.due !== undefined && input.clear_due === true) throw new ToolFailure("bad_input", "Give a new due date or clear it, not both.");
    if (input.mark_done === false || input.mark_open === false) throw new ToolFailure("bad_input", "mark_done and mark_open can only be true.");
    if (input.mark_done === true && input.mark_open === true) throw new ToolFailure("bad_input", "Mark it done or open it again, not both.");
    const old = !t.done && !t.reminder && !t.bill && !["mark_open", "time", "reminder_on", "area", "person_ref", "add_note", "add_steps", "repeat", "every", "days", "which_week", "until", "stop_repeating", "skip_day"].some((k) => input[k] !== undefined);
    return old ? onTask(taskId, t, input) : onRow(taskId, t, input);
  };

  /** The day, the words, how much it matters and whether it is done, of an ordinary task: one card with all of it. */
  const onTask = (taskId: string, t: TaskData, input: Record<string, unknown>): Proposed => {
    const basis = { text: t.text, due: t.due ?? null, done: false as const, priority: (t.priority ?? null) as Priority | null };
    const change: { due?: string | null; done?: true; text?: string; priority?: Priority | null } = {};
    let rollsTo: string | undefined;
    if (input.mark_done === true) {
      change.done = true;
      // A repeating task is not finished by a tick: it is done for today and moves to its next date (TasksService.completeTask). The card says
      // that, with the date, and a tick that would change nothing (already ticked today) gets no card.
      if (t.recurrence) {
        if (input.due !== undefined || input.clear_due === true || input.text !== undefined || input.priority !== undefined) throw new ToolFailure("bad_input", "A repeating task moves to its next date when it is ticked off, so ask for that on its own.");
        const next = rollOf(t, today());
        if (!next) throw new ToolFailure("already_done", "That repeating task has already been ticked off today.");
        rollsTo = next;
      }
    }
    if (input.due !== undefined) {
      const due = checkDay(String(input.due), today());
      if (due !== basis.due) change.due = due;
    }
    if (input.clear_due === true && basis.due !== null) change.due = null;
    if (input.text !== undefined) {
      const text = clean(input.text);
      if (!text) throw new ToolFailure("bad_input", "The new words are empty.");
      if (text !== basis.text) change.text = text;
    }
    if (input.priority !== undefined) {
      const p = input.priority === "none" ? null : (input.priority as Priority);
      if (p !== basis.priority) change.priority = p;
    }
    // A change that is already true is not a change. If nothing is left the card would do nothing, so there is no card.
    if (Object.keys(change).length === 0) throw new ToolFailure("nothing_to_change", `${NOTHING_NEW} task.`);
    return { kind: "update_task", taskId, title: t.text, basis, change, ...(rollsTo ? { rollsTo } : {}) };
  };

  /** Everything else that can be said about one, a reminder's clock and its on and off among it. */
  const onRow = async (taskId: string, t: TaskData, input: Record<string, unknown>): Promise<Proposed> => {
    const set = editOf("task", taskId, t.text), out: ProposalContent[] = [], day = today(), r = t.reminder, clock = input.time as string | undefined;
    if (t.done && input.mark_open !== true) throw new ToolFailure("already_done", "That task is already done. mark_open opens it again.");
    if (input.mark_open === true) {
      if (!t.done && r?.lastDone !== day) throw new ToolFailure("nothing_to_change", "That is open already.");
      out.push(set({ act: "reopen" }));
    }
    if (input.mark_done === true) {
      if (r ? r.lastDone === day : t.recurrence ? !rollOf(t, day) : false) throw new ToolFailure("already_done", "That has already been ticked off today.");
      out.push(set({ act: "done" }));
    }
    const due = dayOr(input.due, day);
    // How often it comes back takes the day it begins and its hour with it.
    const rule = againOf(input), until = dayOr(input.until, day), stop = input.stop_repeating === true, skip = dayOr(input.skip_day, day), often = rule || until || stop || skip;
    if (often) {
      if ([stop, !!rule || (!!until && !stop), !!skip].filter(Boolean).length > 1) throw new ToolFailure("bad_input", "Change how often it comes back, stop it, or leave one day out: one of the three.");
      const m = { today: day, now: deps.desk?.().now ?? "00:00" };
      const again = stop ? taskRepeat(t, null, m) : rule ? taskRepeat(t, { ...rule, text: "" }, m, { ...(due ? { from: due } : {}), ...(clock ? { start: clock } : {}), ...(until ? { until } : {}) })
        : skip ? skipOf(t, skip) : until && taskComesBack(t) && until >= day ? { act: "until" as const, day: until } : null;
      if (!again) throw new ToolFailure("nothing_to_change", skip ? "It does not come round on that day." : rule ? `${NOTHING_NEW} task.` : "It does not repeat. To make it, say how often with repeat.");
      out.push(set(again));
    }
    // A reminder is moved by when it rings. One that repeats moves that one day; the rest ring as they did.
    if (often) { /* said above */ } else if (r && (due || clock)) {
      // One with no time set, and a one-time one whose day has gone, goes off the next time that hour comes: the clock by itself would leave it where it never rings.
      const once = r.repeat?.kind === "once", at = clock || r.time || deps.morning?.() || "08:00", now = deps.desk?.().now ?? "00:00", adrift = scheduleKindOf(r) === "unscheduled" || (once && !!r.startDate && r.startDate < day);
      const on = due ?? (adrift ? (at > now ? day : addDays(day, 1)) : once && r.startDate ? r.startDate : undefined);
      if (on && (on < day || (on === day && at <= now))) throw new ToolFailure("past_time", `That has gone already: it is ${now} on ${day}. Take the next time that fits what they said, or ask.`);
      if (!(at === r.time && (!on || on === r.startDate))) out.push(set({ act: "remind", time: at, ...(on ? { date: on, from: movedFrom(r, { date: on, time: at }, day, now) } : {}) }));
    } else if (clock) out.push(set({ act: "remind", time: clock, ...(due ?? t.due ? { date: due ?? t.due! } : {}) }));
    else if (due && due !== (t.due ?? null)) out.push(set({ act: "due", due }));
    if (input.clear_due === true && t.due) out.push(set({ act: "due", due: null }));
    if (input.reminder_on !== undefined) {
      if (!r) throw new ToolFailure("not_a_reminder", "That is a task with no reminder on it. Give a time to add one.");
      if (!!r.paused === input.reminder_on) out.push(set({ act: "pause", paused: !input.reminder_on }));
    }
    if (input.priority !== undefined) {
      const p = input.priority === "none" ? null : (input.priority as Priority);
      if (p !== (t.priority ?? null)) out.push(set({ act: "priority", priority: p }));
    }
    const area = await areaNamed(input.area, deskOf(deps));
    if (area && area.id !== t.category) out.push(set({ act: "area", area: area.id, name: area.name }));
    if (input.person_ref !== undefined) { const p = await contact(input.person_ref, deskOf(deps)); if (p.id !== t.personId) out.push(set({ act: "person", person: p.id, name: p.data.name })); }
    const note = cleanLines(input.add_note), steps = cleanList(input.add_steps), text = clean(input.text);
    if (note) out.push(set({ act: "note", add: note }));
    if (steps.length) out.push(set({ act: "steps", add: steps }));
    if (text && text !== t.text) out.push(set({ act: "rename", to: text }));
    return parts(out, "task");
  };

  const capture_decision: Proposer = async (input) => {
    const decision = clean(input.decision), why = clean(input.why), ruledOut = clean(input.ruled_out);
    if (!decision) throw new ToolFailure("bad_input", "The decision has no words.");
    let replaces: { id: string; text: string } | undefined;
    if (input.replaces_ref !== undefined) {
      const id = idOf(input.replaces_ref, "decision"), was = (await deskOf(deps).decisions()).find((d) => d.id === id && !d.data.revokedAt && !d.data.supersededById);
      if (!was) throw new ToolFailure("not_found", "The decision it takes the place of is not in force any more. Save it as a new one.");
      replaces = { id, text: was.data.decision };
    }
    return { kind: "capture_decision", decision, ...(why ? { why } : {}), ...(ruledOut ? { ruledOut } : {}), ...(replaces ? { replaces } : {}) };
  };

  // ---- AN EVENT ----
  const update_event: Proposer = async (input) => {
    const desk = deskOf(deps), id = idOf(input.ref, "event"), ev = (await desk.events()).find((e) => e.id === id), t = today();
    if (!ev) throw gone("event");
    const e = ev.data, again = repeats(ev), on = input.on === undefined ? nextOccurrence(e, t) ?? e.date : String(input.on);
    if (input.on !== undefined && !(again ? occursOn(e, on) : on === e.date)) throw new ToolFailure("not_that_day", `${e.title} is not on ${on}.`);
    const scope = input.scope as "this_one" | "every_one" | undefined, change = editOf("event", id, e.title), one = again && scope !== "every_one" && (scope === "this_one" || input.on !== undefined) ? on : undefined;
    const date = dayOr(input.date, t) ?? on, start = (input.start as string | undefined) ?? e.start, end = input.end as string | undefined, moves = date !== on || start !== e.start;
    const out: ProposalContent[] = [];
    // How often it comes back is a change of its own: what the days gone keep, and where the new way begins, are worked out as they are for his words.
    const rule = againOf(input), until = dayOr(input.until, t), stop = input.stop_repeating === true;
    if (rule || until || stop) {
      if (stop && (rule || until)) throw new ToolFailure("bad_input", "Stop it or change how often it comes back, not both.");
      if (["title", "location", "alert_minutes", "person_ref", "add_note", "scope", "on"].some((k) => input[k] !== undefined)) throw new ToolFailure("one_at_a_time", "Change how often it comes back in a call of its own, then use the ref that comes back for the rest.");
      const m = { today: t, now: desk.now }, from = dayOr(input.date, t);
      // A day off with a last day is the days from the one through the other.
      const stay = !rule && !again && until && isAllDay(e) && until > e.date ? { act: "repeat" as const, again: { recurrence: "daily" as const }, day: e.date, until } : null;
      const set = stay ?? (stop ? eventRepeat(e, null, m) : rule ? eventRepeat(e, { ...rule, text: "" }, m, { ...(from ? { from } : {}), ...(input.start !== undefined ? { start, ...(end ? { end } : !isAllDay(e) && e.end && shiftFitsDay(start, start, minutesBetween(e.start, e.end)) ? { end: addMinutes(start, minutesBetween(e.start, e.end)) } : {}) } : {}), ...(until ? { until } : {}) })
        : again && until! >= e.date ? { act: "until" as const, day: until! } : null);
      if (!set) throw new ToolFailure("nothing_to_change", rule ? `${NOTHING_NEW} event.` : "It is on their calendar once. To make it repeat, say how often with repeat.");
      return change(set);
    }
    if (moves) {
      // It keeps how long it is unless they said otherwise. All day stays all day until it is given an hour.
      const long = !isAllDay(e) && e.end ? minutesBetween(e.start, e.end) : null;
      if (end ? end <= start : long !== null && long > 0 && !shiftFitsDay(start, start, long)) throw new ToolFailure("past_midnight", "It would run past midnight, and an event is on one day. Ask for an end before midnight, or an earlier start.");
      const to: Slot = { date, start, ...(end ? { end } : long ? { end: addMinutes(start, long) } : {}) };
      if (again && !scope) return { choose: repeatMove(ev, on, to) };
      if (again && scope === "every_one" && date !== on) {
        // Every one of them on another day: the same repeat, on that day of the week or of the month from then on.
        if (e.recurrence !== "weekly" || (e.days?.length ?? 0) > 1) throw new ToolFailure("say_how_often", "For that repeat, say the new way with repeat and its fields, and the first day of it with date.");
        const set = eventRepeat(e, { recurrence: "weekly", days: [weekdayOf(date)], ...(e.interval ? { interval: e.interval } : {}), text: "" }, { today: t, now: desk.now }, { from: date, ...(start !== e.start || end ? { start: to.start, ...(to.end ? { end: to.end } : {}) } : {}) });
        if (!set) throw new ToolFailure("nothing_to_change", `${NOTHING_NEW} event.`);
        // The one it was moved from goes with the rest of them. Those before it stay.
        const { cut: _from, ...rest } = set;
        return change({ ...rest, ...(on > e.date ? { cut: on } : {}) });
      }
      out.push(moveOf(ev, to, again ? { scope: scope === "every_one" ? "all" : "one", on } : undefined));
    } else if (end && end !== e.end) {
      if (end <= e.start) throw new ToolFailure("bad_input", "It has to end after it starts.");
      if (again && !scope && input.on === undefined) { const c = repeatMove(ev, on, { date: on, start: e.start, end }); return { choose: { ...c, title: `${e.title} Until When?` } }; }
      out.push(again && scope === "every_one" ? moveOf(ev, { date: on, start: e.start, end }, { scope: "all", on }) : change({ act: "length", end }, one));
    }
    // What else is changed about that one day goes with it: the day it leaves the repeat it is an event of its own.
    const place = clean(input.location), note = cleanLines(input.add_note), title = clean(input.title), alert = input.alert_minutes as number | undefined;
    if (again && !scope && input.on === undefined && place) throw new ToolFailure("which_ones", "It repeats. Say scope: this_one with on, or every_one. If they did not say which, ask with offer_choices.");
    if (place && place !== e.location) out.push(change({ act: "place", to: titleCase(place) }, one));
    if (input.person_ref !== undefined) { const p = await contact(input.person_ref, desk); if (p.id !== e.personId) out.push(change({ act: "person", person: p.id, name: p.data.name }, one)); }
    if (note) out.push(change({ act: "note", add: note }, one));
    if (alert !== undefined && alert < 0) out.push(change({ act: "alert", mins: NO_REMINDER }, one));
    else if (alert !== undefined) {
      const a = alertFor({ ...ev, data: { ...e, date: moves && !again ? date : e.date, start } }, moves ? date : on, alert, { today: t, now: desk.now, morning: deps.morning?.() ?? "08:00", one: !!one });
      if ("past" in a) throw new ToolFailure("past_time", `${a.past}, so it could not ring.`);
      out.push(a.change);
    }
    if (title && title !== e.title) out.push(change({ act: "rename", to: title }, one));
    if (one && out.length > 1) throw new ToolFailure("one_at_a_time", "For one day of a repeat, change one thing, then use the ref that comes back for the rest: that day is an event of its own from then on.");
    return parts(out, "event");
  };

  const add_to_note: Proposer = async (input) => {
    const id = idOf(input.ref, "note"), n = (await deskOf(deps).notes()).find((x) => x.id === id && !x.data.deletedAt), lines = cleanList(input.lines);
    if (!n) throw gone("note");
    if (!lines.length) throw new ToolFailure("bad_input", "There are no lines to add.");
    return { kind: "add_to_note", id, title: n.data.title || "Untitled", lines };
  };

  // ---- A BILL, SOMETHING OWED, A PROJECT, A GOAL, A NOTE, AN EXPENSE ----
  const update_record: Proposer = async (input) => {
    const desk = deskOf(deps), { kind, id } = refOf(input.ref), t = today(), out: ProposalContent[] = [];
    if (input.done === true && input.open_again === true) throw new ToolFailure("bad_input", "Finish it or open it again, not both.");
    if (input.done === false || input.open_again === false) throw new ToolFailure("bad_input", "done and open_again can only be true.");
    const due = dayOr(input.due, t), title = clean(input.title), cents = input.amount === undefined ? undefined : centsOf(input.amount), takes = (names: string[]) => {
      const no = Object.keys(input).find((k) => k !== "ref" && !names.includes(k));
      if (no) throw new ToolFailure("bad_input", `${no} is not something a ${kind} has.`);
    };
    if (kind === "bill") {
      takes(["done", "amount", "due", "on"]);
      const b = (await desk.bills()).find((x) => x.id === id);
      if (!b) throw gone("bill");
      if (input.done === true) {
        if (isPaid(b.data)) throw new ToolFailure("already_done", `${b.data.vendor} is paid already.`);
        return { kind: "pay_bill", id, vendor: b.data.vendor, amountCents: cents ?? b.data.amountCents, on: input.on === undefined ? t : checkPast(String(input.on), t) };
      }
      const set = editOf("bill", id, b.data.vendor);
      if (cents !== undefined && above(cents) !== b.data.amountCents) out.push(set({ act: "amount", cents }));
      if (due && due !== b.data.dueDate) out.push(set({ act: "due", due }));
      return parts(out, "bill");
    }
    if (kind === "waiting") {
      takes(["done", "open_again", "title", "due"]);
      const w = (await desk.waiting()).find((x) => x.id === id);
      if (!w) throw gone("follow-up");
      const set = editOf("waiting", id, w.data.title), open = w.data.status === "open";
      if (input.done === true && open) out.push(set({ act: "done" }));
      if (input.open_again === true && !open) out.push(set({ act: "reopen" }));
      if (due && due !== w.data.followUpOn) out.push(set({ act: "due", due }));
      if (title && title !== w.data.title) out.push(set({ act: "rename", to: title }));
      return parts(out, "follow-up");
    }
    if (kind === "project") {
      takes(["done", "open_again", "title", "due", "area", "on_hold"]);
      const p = (await desk.projects()).find((x) => x.id === id);
      if (!p) throw gone("project");
      const set = editOf("project", id, p.data.title), area = await areaNamed(input.area, desk);
      if (input.done === true && p.data.status !== "done") out.push(set({ act: "done" }));
      if (input.open_again === true && p.data.status !== "active") out.push(set({ act: "reopen" }));
      if (input.on_hold !== undefined && (p.data.status === "on_hold") !== input.on_hold) out.push(set({ act: "hold", on: input.on_hold === true }));
      if (due && due !== p.data.due) out.push(set({ act: "due", due }));
      if (area && area.id !== p.data.category) out.push(set({ act: "area", area: area.id, name: area.name }));
      if (title && title !== p.data.title) out.push(set({ act: "rename", to: title }));
      return parts(out, "project");
    }
    if (kind === "goal") {
      takes(["done", "open_again", "title", "due", "area", "saved", "on"]);
      const g = (await desk.goals()).find((x) => x.id === id);
      if (!g) throw gone("goal");
      const set = editOf("goal", id, g.data.title), area = await areaNamed(input.area, desk), reached = g.data.state === "achieved";
      if (input.saved !== undefined) out.push(set({ act: "saved", cents: above(centsOf(input.saved)), on: input.on === undefined ? t : checkPast(String(input.on), t) }));
      if (input.done === true && !reached) out.push(set({ act: "done" }));
      if (input.open_again === true && reached) out.push(set({ act: "reopen" }));
      if (due && due !== g.data.by) out.push(set({ act: "due", due }));
      if (area && !g.data.tags?.includes(area.id)) out.push(set({ act: "area", area: area.id, name: area.name }));
      if (title && title !== g.data.title) out.push(set({ act: "rename", to: title }));
      return parts(out, "goal");
    }
    if (kind === "note") {
      takes(["title", "area", "pinned", "find", "put"]);
      const n = (await desk.notes()).find((x) => x.id === id && !x.data.deletedAt);
      if (!n) throw gone("note");
      const set = editOf("note", id, n.data.title || "Untitled"), area = await areaNamed(input.area, desk);
      if (input.find === undefined && input.put !== undefined) throw new ToolFailure("bad_input", "Say which words to change with find. To put new lines on the end, use add_to_note.");
      if (input.find !== undefined) out.push(set(rewordOf(linesIn(n.data), clean(input.find), clean(input.put))));
      if (input.pinned !== undefined && !!n.data.pinned !== input.pinned) out.push(set({ act: "pin", on: input.pinned === true }));
      if (area && area.id !== n.data.category) out.push(set({ act: "area", area: area.id, name: area.name }));
      if (title && title !== n.data.title) out.push(set({ act: "rename", to: title }));
      return parts(out, "note");
    }
    if (kind === "expense" || kind === "receipt") {
      takes(["title", "due", "amount", "category", "on", "what_for"]);
      const x = (await desk.money()).txs.find((r) => r.id === id);
      if (!x) throw new ToolFailure("not_found", kind === "receipt" ? "That receipt is kept on Money, and what it says is changed there." : "That expense is not there any more.");
      const set = editOf("expense", id, x.data.merchant), day = input.on ?? input.due, category = titleCase(clean(input.category)), what = titleCase(clean(input.what_for));
      if (cents !== undefined && above(cents) !== Math.abs(x.data.amountCents)) out.push(set({ act: "amount", cents }));
      if (category && category !== x.data.category) out.push(set({ act: "category", to: category }));
      if (day !== undefined && checkPast(String(day), t) !== x.data.date) out.push(set({ act: "due", due: String(day) }));
      if (title && titleCase(title) !== x.data.merchant) out.push(set({ act: "rename", to: titleCase(title) }));
      if (what && what !== x.data.name) out.push(set({ act: "note", add: what }));
      return parts(out, "expense");
    }
    throw new ToolFailure("bad_ref", kind === "task" ? "Use update_task for a task." : kind === "event" ? "Use update_event for an event." : kind === "person" ? "Use save_contact for a contact." : kind === "fact" ? "Use remember with replaces_ref to put a fact right." : kind === "decision" ? "Use capture_decision with replaces_ref for a decision that changed." : "That is not something this can change.");
  };

  // ---- TAKEN AWAY ----
  const delete_items: Proposer = async (input) => {
    const desk = deskOf(deps), all = (input.refs as string[]).map(refOf), t = today(), verb = input.word === "cancel" ? "cancel" as const : "delete" as const, out: ProposalContent[] = [];
    const of = (kind: string) => [...new Set(all.filter((r) => r.kind === kind).map((r) => r.id))];
    const tasks = of("task"), events = of("event");
    if (tasks.length) {
      const rows = (await desk.tasks()).filter((x) => tasks.includes(x.id));
      if (!rows.length) throw gone("task");
      out.push({ kind: "delete_tasks", tasks: rows.map((x) => ({ id: x.id, was: taskFacts(x.data) })) });
    }
    if (events.length) {
      const rows = (await desk.events()).filter((x) => events.includes(x.id));
      if (!rows.length) throw gone("event");
      const series = rows.filter(repeats);
      if (series.length) {
        if (rows.length > 1) throw new ToolFailure("one_at_a_time", `${series[0]!.data.title} repeats, so ask for it on its own.`);
        const ev = series[0]!;
        if (input.every_one === true) {
          const from = input.on === undefined ? nextOccurrence(ev.data, t) ?? ev.data.date : checkDay(String(input.on), t);
          out.push({ ...(cancelOf(ev, verb, from) as Extract<ProposalContent, { kind: "cancel_events" }>), rest: true });
        } else {
          if (input.on === undefined) throw new ToolFailure("which_ones", `${ev.data.title} repeats. Say which day with on, or every_one. If they did not say which, ask with offer_choices: just the next one, or every one.`);
          if (!occursOn(ev.data, String(input.on))) throw new ToolFailure("not_that_day", `${ev.data.title} is not on ${String(input.on)}.`);
          out.push(cancelOf(ev, verb, String(input.on)));
        }
      } else out.push({ kind: "cancel_events", verb, events: rows.map((x) => ({ id: x.id, was: (cancelOf(x, verb) as Extract<ProposalContent, { kind: "cancel_events" }>).events[0]!.was })) });
    }
    const drop = (kind: DeletedOf, id: string, title: string | undefined, what: string) => { if (title === undefined) throw gone(what); out.push({ kind: "delete_record", of: kind, id, title }); };
    for (const id of of("note")) { const n = (await desk.notes()).find((x) => x.id === id && !x.data.deletedAt); drop("note", id, n && (n.data.title || "Untitled"), "note"); }
    for (const id of of("project")) drop("project", id, (await desk.projects()).find((x) => x.id === id)?.data.title, "project");
    for (const id of of("goal")) drop("goal", id, (await desk.goals()).find((x) => x.id === id)?.data.title, "goal");
    for (const id of of("person")) drop("person", id, (await desk.people()).find((x) => x.id === id)?.data.name, "contact");
    for (const id of of("bill")) drop("bill", id, (await desk.bills()).find((x) => x.id === id)?.data.vendor, "bill");
    for (const id of of("expense")) drop("expense", id, (await desk.money()).txs.find((x) => x.id === id)?.data.merchant, "expense");
    for (const id of of("waiting")) drop("waiting", id, (await desk.waiting()).find((x) => x.id === id)?.data.title, "follow-up");
    for (const id of of("fact")) { const k = (await desk.facts()).find((x) => x.id === id); drop(k?.of ?? "memory", id, k?.text, "fact"); }
    for (const id of of("decision")) {
      const d = (await desk.decisions()).find((x) => x.id === id && !x.data.revokedAt && !x.data.supersededById);
      if (!d) throw new ToolFailure("not_found", "That decision is not in force any more.");
      out.push({ kind: "revoke_decision", id, decision: d.data.decision, says: revokePreview(d) });
    }
    const other = all.find((r) => ["file", "thread", "receipt", "message"].includes(r.kind));
    if (other && !out.length) throw new ToolFailure("not_available", other.kind === "thread" ? "Mail is not deleted from here. Hand it to the team with hand_off if they want it gone." : other.kind === "message" ? "A line of the conversation is deleted by holding it." : "That is deleted on its own page. Say where it is, or hand it to the team with hand_off.");
    if (!out.length) throw new ToolFailure("not_found", "None of those is there any more.");
    return out.length === 1 ? out[0]! : out;
  };

  return { update_task, capture_decision, update_event, add_to_note, update_record, delete_items };
}
