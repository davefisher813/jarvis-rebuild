import { guardTaskCandidate } from "../money/ledger/guard";
import type { Store, Item, ItemData } from "@core";
import type { EventInput } from "../events";
import { setCategories as setCategoriesOf } from "./categories";
import { ENTITY_TASK, type TaskData, type Recurrence, type BillInfo, type ReminderInfo, type ReminderEvent, type LinkedItem, type ContextTriggerConfig, type TaskStep } from "../notes/types";
import { groupFor, todayISO, nextDue, type TaskGroup } from "./grouping";
import { nextStreak } from "./lifecycle";
import { recordCompletion } from "../shared/timeSense";
import { countEnactment } from "./automaticity";
import { withEvent, repeatRuleOf, scheduleKindOf, runsOn } from "./reminders";
import { isUsable, type IfThen } from "./ifThen";
import { madeBy } from "../shared/provenance";
import { addWorked } from "./progress";
import { shownOn } from "../schedule/eventClock";
import { calendarZone } from "../travel/calendarZone";
import { phoneZone } from "../travel/zones";
import type { EventData } from "../schedule/types";

export interface TaskItem {
  id: string;
  data: TaskData;
}

// Blank lines never survive a write (matches NotesService's checklist
// items: a step left empty on blur is gone before it ever round-trips).
function cleanSteps(steps: TaskStep[] | undefined): TaskStep[] {
  return (steps ?? []).filter((s) => s.text.trim().length > 0).map((s) => ({ text: s.text.trim(), done: s.done }));
}

// UP-CORE-02 (2026-09-05): a length is minutes, whole, and inside the day.
// A corrupt or absurd number is dropped rather than clamped into one he
// never chose, the same refusal PlanDaySheet applies to a duration rule.
const MAX_ESTIMATE_MIN = 8 * 60;
function isLength(min: number | null | undefined): min is number {
  return typeof min === "number" && Number.isFinite(min) && Number.isInteger(min) && min > 0 && min <= MAX_ESTIMATE_MIN;
}
/** What a one-step writer reports: whether anything changed, the list as it
 *  was (for an exact Undo) and the list now. */
export interface StepWrite { changed: boolean; before: TaskStep[]; steps: TaskStep[] }
export interface GroupedTasks {
  today: TaskItem[];
  upcoming: TaskItem[];
  done: TaskItem[];
}

// The real Tasks feature, backed by the verified engine Store. Each task is a
// Store item of entity type "task". Tasks created from a note checklist are the
// same item type (NotesService.tasksFromChecklist writes them), so they appear
// here automatically. onEvent feeds the gaming event bus (no-op in tests).
export class TasksService {
  undoSnapshot(prior: TaskData) {
    return {
      done: prior.done, due: prior.due, slips: prior.slips, moved: prior.moved,
      lastDone: prior.lastDone, runLen: prior.runLen, bestRun: prior.bestRun,
      doneCount: prior.doneCount, lastCounted: prior.lastCounted,
    };
  }

  constructor(
    private store: Store,
    private ownerId: string,
    private onEvent: (e: EventInput) => void = () => {},
  ) {}

  pending(): boolean {
    return this.store.pending();
  }

  private async getTask(id: string): Promise<TaskData | null> {
    const item = await this.store.read(this.ownerId, id);
    if (!item || item.entityType !== ENTITY_TASK) return null;
    return item.data as unknown as TaskData;
  }

  async task(id: string): Promise<TaskData | null> {
    return this.getTask(id);
  }

  // `id` is for restores only (recreateFrom): a task put back by an Undo
  // takes its OLD id, so the note connections, the Where You Were spot and
  // anything else holding that id still open it. NotesService.restoreNote
  // set the precedent; Store.create takes the id straight through.
  async createTask(
    text: string,
    opts: { category?: string; extraCategories?: string[]; due?: string | null; fromNote?: string; fromThread?: string; recurrence?: Recurrence; eventId?: string; projectId?: string; goalId?: string; bill?: BillInfo; reminder?: ReminderInfo; source?: import("../shared/provenance").Source; plan?: IfThen; steps?: TaskStep[]; estimateMin?: number; priority?: "high" | "low"; personId?: string; owedTo?: string; done?: boolean; lastDone?: string; proposedDate?: string; notes?: string } = {},
    id?: string,
  ): Promise<string | null> {
    if (!text || !text.trim()) return null;
    // BILLS NEVER BECOME TASKS (Money ledger, hard rule 1). The door itself is
    // shut, so no screen, parser or email path can make a bill a task by going
    // around a button. A bill belongs to LedgerService.addBill.
    if (!guardTaskCandidate({ bill: opts.bill }, "TasksService.createTask").ok) return null;
    const data: TaskData = { text: text.trim(), category: opts.category ?? "", done: false };
    // Only written when there genuinely are extras, so a single-category task
    // stores exactly what it always did.
    const extras = (opts.extraCategories ?? []).filter((c) => c && c !== data.category);
    if (extras.length) data.extraCategories = [...new Set(extras)];
    if (opts.due) data.due = opts.due;
    // E-31 / law 6 (2026-09-12): a proposed day is what a task carries when
    // the user named one the app could not resolve. A real due date beats
    // it, and the two never sit on one record: a row with both would be a
    // deadline and a guess about the same day at once.
    if (opts.proposedDate && !data.due) data.proposedDate = opts.proposedDate.trim().slice(0, 24);
    if (opts.fromNote) data.fromNote = opts.fromNote;
    if (opts.notes && opts.notes.trim()) data.notes = opts.notes.trim();
    // Pick 26: the thread this task came from, so its siblings can teach the
    // next one where it belongs.
    if (opts.fromThread) data.fromThread = opts.fromThread;
    // EVENTS ARE FIRST-CLASS (2026-09-09): the event this task belongs to, the
    // same way projectId below files it to a project. Written at creation
    // because that is when the link is known: a task added from an event's own
    // page IS that event's task, and inferring it later from a title is the
    // exact wrong link (see life/parent.ts on tags versus where a thing lives).
    if (opts.eventId) data.eventId = opts.eventId;
    // UP-CORE-17 / UP-MIND-10 (2026-09-05): who this task is about. Set from
    // the bounded chooser, or from the sender when the task was born out of
    // a thread. Written at creation either way, because the person is known
    // then and guessing it later from a task title is exactly the wrong link.
    // Both features wrote this line; it is one field and one write.
    if (opts.personId) data.personId = opts.personId;
    if (opts.owedTo?.trim()) data.owedTo = opts.owedTo.trim();
    if (opts.recurrence) data.recurrence = opts.recurrence;
    if (opts.projectId) data.projectId = opts.projectId;
    // The goal, picked on the sheet (2026-09-26); written at creation like
    // the project it usually came from.
    if (opts.goalId) data.goalId = opts.goalId;
    if (opts.bill) data.bill = opts.bill;
    if (opts.reminder) data.reminder = opts.reminder;
    if (opts.source) data.source = opts.source;
    if (opts.plan && isUsable(opts.plan)) data.plan = opts.plan;
    if (isLength(opts.estimateMin)) data.estimateMin = opts.estimateMin;
    if (opts.priority === "high" || opts.priority === "low") data.priority = opts.priority;
    // UP-CORE-13 (2026-09-05): a receipt is a record of something ALREADY
    // paid, so the bill it becomes is born done, with the receipt's own date
    // as its lastDone. The only caller that passes these is the receipt read;
    // everything else creates open work, as it always has.
    if (opts.done) data.done = true;
    if (opts.lastDone) data.lastDone = opts.lastDone;
    const steps = cleanSteps(opts.steps);
    if (steps.length) data.steps = steps;
    const newId = await this.store.create(this.ownerId, ENTITY_TASK, data as unknown as ItemData, id);
    this.onEvent({ type: "entity.created", entityType: ENTITY_TASK, entityId: newId });
    return newId;
  }

  // B1-3 (2026-09-04): the one function every Undo-after-delete site should
  // call. A snapshot of a deleted task carries its project, its checklist,
  // its if-then plan, its extra areas, its bill amount and where it came
  // from; Undo restoring only text/category/due/recurrence was silently
  // stripping every one of those, seven call sites deep, wherever the fix
  // had not happened to be copied by hand. One function, called everywhere,
  // is what keeps a new eighth site from reintroducing the same bug.
  //
  // LIFE-F-15 (2026-09-05): with the deleted row's id, the task comes back as
  // itself rather than as a copy, so a note linked to it still opens it.
  //
  // 2026-09-11: routed through createTask's whitelist it still dropped done,
  // lastDone, the run and slips, so Undo on a completed task brought it back
  // open. A snapshot is a whole record and is written back as one, the way
  // ScheduleService.recreateFrom (SCHED-F-09) does for events.
  async recreateFrom(t: TaskData, id?: string): Promise<string | null> {
    if (!t.text || !t.text.trim()) return null;
    const data: TaskData = { ...t, text: t.text.trim() };
    const newId = await this.store.create(this.ownerId, ENTITY_TASK, data as unknown as ItemData, id);
    this.onEvent({ type: "entity.created", entityType: ENTITY_TASK, entityId: newId });
    return newId;
  }

  // ONE COMPLETION IN FLIGHT PER TASK (Dave, 30 December 2026, on his phone:
  // "I had to click the done box 6 times for this to clear"). A completion is
  // a read, a beat, then a write, so a second tap that lands while the first
  // is still underway used to run the whole thing again against state the
  // first had not finished changing: on a plain task the second flip reopened
  // what the first had just finished, and on a repeating task two calls that
  // both read the un-rolled row could roll it twice. Every completion verb
  // (toggleDone, completeTask) now goes through this: a call for a task whose
  // completion is already underway JOINS it and takes its answer, so one tap
  // or six land exactly one completion. A tap that comes after the first has
  // settled is a new call and behaves as it always did.
  private completionInFlight = new Map<string, Promise<unknown>>();
  private async oneCompletion<T>(id: string, run: () => Promise<T>): Promise<T> {
    const existing = this.completionInFlight.get(id) as Promise<T> | undefined;
    if (existing) return existing;
    const p = run();
    this.completionInFlight.set(id, p);
    try { return await p; } finally { if (this.completionInFlight.get(id) === p) this.completionInFlight.delete(id); }
  }

  // The flip: a ring tap. Open becomes finished (or rolls, if it repeats);
  // finished becomes open. This is the right verb for a ring, whose whole
  // meaning is "the other state". It is the WRONG verb for anything that means
  // "make this finished" (the sheet's Mark Done, issue 102): that is
  // completeTask below, which cannot reopen what is already finished.
  async toggleDone(id: string): Promise<boolean> {
    return this.oneCompletion(id, async () => {
      const t = await this.getTask(id);
      if (!t) return false;
      if (!t.done) return (await this.finish(id, t)).ok;
      // Reopen. A write the store refused (false: the row went missing or the
      // write lost) is not a reopen; "queued" and true both mean it is written
      // or will be on reconnect.
      const written = await this.store.update(this.ownerId, id, { done: false });
      if (written === false) return false;
      this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
      return true;
    });
  }

  // MARK DONE IS A SET, NOT A FLIP (issue 102). The sheet used to call
  // toggleDone, so a task finished behind the sheet's back (another surface,
  // another device, a swipe) was REOPENED by the tap, and the Done filter's
  // own sheet reopened what it listed. This makes the task finished and is a
  // no-op on one that already is, so tapping it twice, or late, or retrying
  // after a partial failure, lands on the same answer.
  //
  // A repeating task still ROLLS to its next occurrence rather than finishing
  // (LIFE-F-03, by design: it pauses, never dies). `rolled` and `nextDue` say
  // so, so the caller can tell him; before, the sheet closed in silence and the
  // task simply vanished from Today. Once it has rolled for today, a second call
  // does not roll it again and skip an occurrence (the once-a-day rule
  // countEnactment already keeps for the count).
  //
  // ok is false only when nothing was written: the task is gone, or the store
  // refused the write. `changed` is false when there was nothing to do.
  async completeTask(id: string): Promise<{ ok: boolean; rolled: boolean; changed: boolean; nextDue?: string }> {
    return this.oneCompletion(id, async () => {
      const t = await this.getTask(id);
      if (!t) return { ok: false, rolled: false, changed: false };
      if (t.done) return { ok: true, rolled: false, changed: false };
      const today = todayISO();
      if (t.recurrence && t.lastDone === today && !!t.due && t.due > today) {
        return { ok: true, rolled: true, changed: false, nextDue: t.due };
      }
      return this.finish(id, t);
    });
  }

  // The completion itself, shared by the flip and the set so the two cannot
  // drift: a repeating task rolls, anything else is marked done (a bill stamps
  // lastDone), then the time-sense sample and the semantic events. Nothing is
  // recorded when the write is refused.
  private async finish(id: string, t: TaskData): Promise<{ ok: boolean; rolled: boolean; changed: boolean; nextDue?: string }> {
    let rolled = false;
    let rolledTo: string | undefined;
    if (t.recurrence) {
      // completing a recurring task rolls it to the next occurrence instead of
      // finishing it, and advances the streak (pauses, never dies: lifecycle.ts)
      const today = todayISO();
      const streak = nextStreak(t, today);
      // LIFE-F-03 (2026-09-05): the roll advanced exactly ONE period from the
      // stored due, so a weekly task last done three weeks ago came back due
      // two weeks ago and sat on Today wearing a TODAY chip: three ticks to
      // clear it, five for a daily missed five days. It rolls past today in
      // one tick now, keeping the weekday or month-day anchor, which is what
      // rollAutopayBills (below) has always done for bills.
      let due = t.due || today;
      let guard = 0;
      do { due = nextDue(due, t.recurrence); } while (due <= today && guard++ < 400);
      // BAN-1 (2026-09-05): the count the area pages render, kept the same
      // way reminders have kept theirs since D1 (countEnactment, idempotent
      // per day). It rides alongside the run rather than replacing it: the
      // comeback line still needs runLen, nothing shows it any more.
      const counted = countEnactment(t.doneCount, t.lastCounted, today);
      const written = await this.store.update(this.ownerId, id, {
        due,
        lastDone: streak.lastDone,
        runLen: streak.runLen,
        bestRun: streak.bestRun,
        doneCount: counted.doneCount,
        lastCounted: counted.lastCounted,
      });
      if (written === false) return { ok: false, rolled: false, changed: false };
      rolled = true;
      rolledTo = due;
    } else {
      // One-time bills stamp lastDone on completion: it is the "Paid Jul 28"
      // receipt that kills the did-I-already-pay loop (Money v1).
      const patch: ItemData = { done: true };
      if (t.bill) patch.lastDone = todayISO();
      const written = await this.store.update(this.ownerId, id, patch);
      if (written === false) return { ok: false, rolled: false, changed: false };
    }
    // Time Sense (silent, Phase 1): every completion logs an hour-of-day sample
    // so Phase 2 launches with a real energy curve instead of self-report.
    recordCompletion(t.category ?? "", new Date(), id);
    // Semantic event for the durable log: completions are what the Brain's
    // completion-window and plan-vs-done derivations read.
    //
    // Section 5 (Astra, 2026-09-12; C-45): scheduled against actual. n is
    // the signed minutes from the block JARVIS planned this task into today
    // to the minute it was ticked, present only when such a block exists;
    // kind says how often the task had been pushed before it got done,
    // moved0 through moved3plus, read off the local log. Both are numbers
    // about the task's path, never words about the task.
    const planned = await this.plannedStartToday(id);
    const now = new Date();
    const n = planned === null ? undefined : now.getHours() * 60 + now.getMinutes() - planned;
    const moved = await this.timesPushed(id);
    const kind = moved >= 3 ? "moved3plus" : `moved${moved}`;
    this.onEvent({ type: "task.completed", entityType: ENTITY_TASK, entityId: id, props: { category: t.category ?? "", kind, ...(n === undefined ? {} : { n }) } });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return { ok: true, rolled, changed: true, ...(rolledTo ? { nextDue: rolledTo } : {}) };
  }

  // The start, in minutes from midnight, of the block this task was planned
  // into TODAY, or null when no such block exists. Read off the calendar's
  // own rows (an event whose sourceTaskId is this task), which is the one
  // place a planned time is ever stored.
  private async plannedStartToday(id: string): Promise<number | null> {
    try {
      const today = todayISO();
      const events = await this.store.listForUser(this.ownerId, "event");
      // On the phone's own clock, as the calendar hands every event out (schedule/eventClock.ts): this reads the rows itself, so it
      // puts them on that clock itself. Away from home, the block's stored day and time are another wall's.
      const calendar = calendarZone(this.ownerId), phone = phoneZone();
      const mine = events.map((e) => shownOn(e.data as unknown as EventData, calendar, phone, today))
        .find((d) => d.sourceTaskId === id && d.date === today && typeof d.start === "string");
      if (!mine) return null;
      const p = mine.start.split(":");
      return Number(p[0] ?? 0) * 60 + Number(p[1] ?? 0);
    } catch {
      return null;
    }
  }

  // How many times this task has been pushed, from the device's own log.
  // Best effort and never fatal: a log that cannot be read counts as never.
  private async timesPushed(id: string): Promise<number> {
    try {
      const { eventLog } = await import("../events");
      return eventLog.all().filter((e) => e.type === "task.pushed" && e.entityId === id).length;
    } catch {
      return 0;
    }
  }

  // LIFE-F-02 / SHARED-F-03 (2026-09-05): Undo on a completion toast used to
  // call toggleDone a second time, and toggleDone is not its own inverse. On
  // a recurring task every call rolls due forward and extends the run, so
  // Undo on a weekly task pushed it out a SECOND week with a run of 2. On a
  // plain task a second toggle flips whatever state the row is in NOW, so an
  // Undo tapped after he had already un-ticked by hand re-completed it. Undo
  // puts back exactly the fields a tick changes, to what the caller read
  // before the tick, and nothing else: the same end state however many times
  // or in whatever order it is tapped. Every completion Undo calls this.
  async restoreCompletion(
    id: string,
    before: Pick<TaskData, "done" | "due" | "lastDone" | "runLen" | "bestRun" | "doneCount" | "lastCounted">,
  ): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    const written = await this.store.update(this.ownerId, id, {
      done: before.done,
      due: before.due ?? null,
      lastDone: before.lastDone ?? null,
      runLen: before.runLen ?? null,
      bestRun: before.bestRun ?? null,
      // BAN-1 (2026-09-05): the count is one of the fields a tick changes, so
      // it is one of the fields Undo puts back. Without it an undone tick
      // still counted, which is exactly the farming countEnactment prevents.
      doneCount: before.doneCount ?? null,
      lastCounted: before.lastCounted ?? null,
    });
    if (written === false) return false;
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  /**
   * Money v1: edit a bill's facts directly. Deliberately NOT setDue: pushing a
   * bill's date from the edit sheet must not count a slip or emit task.pushed,
   * or bill edits would poison the Brain's slip-by-category derivation.
   */
  async updateBillTask(
    id: string,
    patch: { text?: string; due?: string | null; recurrence?: Recurrence | null; bill?: BillInfo },
  ): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t || !t.bill) return false;
    const next: ItemData = {};
    if (patch.text?.trim()) next.text = patch.text.trim();
    if (patch.due !== undefined) next.due = patch.due;
    if (patch.recurrence !== undefined) next.recurrence = patch.recurrence;
    if (patch.bill) next.bill = patch.bill as unknown as ItemData;
    await this.store.update(this.ownerId, id, next);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  /**
   * Money v1: autopay bills whose date has passed roll themselves forward.
   * Nobody taps an autopay bill, so without this it would sit "overdue",
   * which reads as a lie. lastDone records the date the payment was
   * SCHEDULED (the old due); the copy layer says "Autopay scheduled", never
   * "paid". No slips, no task.pushed, no task.completed: nothing happened
   * that the app can honestly claim.
   */
  async rollAutopayBills(today: string = todayISO()): Promise<number> {
    const all = await this.listTasks();
    let rolled = 0;
    for (const t of all) {
      const d = t.data;
      if (!d.bill?.autopay || d.done || !d.due || d.due >= today) continue;
      const scheduledOn = d.due;
      // HMN-F-11 (2026-09-05): a bill that repeats rolls to its next date; a
      // ONCE bill on autopay has no next date, and this loop used to skip it
      // entirely, so it sat in the list saying "Set to autopay" on a day
      // gone by, with no checkbox to clear it and Delete the only exit. Its
      // payment was scheduled and its date has passed: it is handled, with
      // lastDone as the day it went, so the copy layer says "Autopay
      // scheduled Sep 3" and activeBills lets it go 30 days later. Still no
      // task.completed: nothing the app can honestly claim happened.
      if (!d.recurrence) {
        await this.store.update(this.ownerId, t.id, { done: true, lastDone: scheduledOn });
        this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: t.id });
        rolled++;
        continue;
      }
      let due = d.due;
      let guard = 0;
      while (due < today && guard++ < 400) due = nextDue(due, d.recurrence);
      await this.store.update(this.ownerId, t.id, { due, lastDone: scheduledOn });
      this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: t.id });
      rolled++;
    }
    return rolled;
  }

  async setRecurrence(id: string, recurrence: Recurrence | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { recurrence: recurrence ?? null });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  async editText(id: string, text: string): Promise<boolean> {
    if (!text || !text.trim()) return false;
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { text: text.trim() });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // --- Reminders (2026-08-19). A reminder is a task wearing reminder facts;
  // these are the only writes that touch them, so the shape stays honest.
  async createReminder(text: string, r: ReminderInfo, category = "", due: string | null = null): Promise<string | null> {
    return this.createTask(text, { category, reminder: r, due: due ?? r.startDate ?? null });
  }

  // THE REMINDERS REBUILD (2026-09-15). Every event that happens to a
  // reminder is written to its history; the doctrine that done is derived
  // from lastDone stands, and history is the record beside it.
  async logReminderEvent(id: string, kind: ReminderEvent["kind"], meta?: Record<string, unknown>): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t?.reminder) return false;
    const next = withEvent(t.reminder, kind, new Date().toISOString(), meta);
    return this.patchReminder(id, { history: next.history });
  }
  // Pause stops every future occurrence and alert; resume brings them back.
  async pauseReminder(id: string, paused: boolean): Promise<boolean> {
    const ok = await this.patchReminder(id, { paused: paused || undefined });
    if (ok) await this.logReminderEvent(id, paused ? "paused" : "resumed");
    return ok;
  }
  // Skip this occurrence: that date runs no more; the series continues.
  async skipReminderOccurrence(id: string, date: string): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t?.reminder) return false;
    const skipped = [...new Set([...(t.reminder.skippedDates ?? []), date])].slice(-60);
    const ok = await this.patchReminder(id, { skippedDates: skipped });
    if (ok) await this.logReminderEvent(id, "skipped", { date });
    return ok;
  }
  // Reschedule this occurrence: that date, another time; the series untouched.
  async rescheduleReminderOccurrence(id: string, date: string, time: string): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t?.reminder) return false;
    const moved = { ...(t.reminder.movedTimes ?? {}), [date]: time };
    const ok = await this.patchReminder(id, { movedTimes: moved });
    if (ok) await this.logReminderEvent(id, "rescheduled", { date, time });
    return ok;
  }
  async setReminderLink(id: string, linkedItem: LinkedItem | null): Promise<boolean> {
    return this.patchReminder(id, { linkedItem: linkedItem ?? undefined });
  }
  // A context prompt shown, continued past or snoozed: the trigger's own
  // lastShownAt carries it (tasks/contextPrompts.ts computes the value).
  async markPromptShown(id: string, contextTrigger: ContextTriggerConfig): Promise<boolean> {
    return this.patchReminder(id, { contextTrigger });
  }
  async clearPrompt(id: string): Promise<boolean> {
    return this.patchReminder(id, { contextTrigger: undefined });
  }
  // CHOOSE A BETTER TIME (push E): one occurrence, moved. The same day is a
  // new time for that day; another day is that day instead of this one. A
  // one-off simply moves; a series skips this day and runs on the other
  // (its own rule, or an extra day when the rule would not).
  async moveOccurrence(id: string, fromDate: string, toDate: string, time: string): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t?.reminder) return false;
    const r = t.reminder, once = repeatRuleOf(r).kind === "once", loose = scheduleKindOf(r) === "unscheduled";
    let ok: boolean;
    // A new hour on a day it already runs on. One with no time runs on no day, and a one-time one runs on its own day and no other: until 27 December 2026
    // both took the hour here, kept the day they had, and never went off.
    if (toDate === fromDate && !loose && !(once && r.startDate !== toDate)) {
      ok = await this.patchReminder(id, { movedTimes: { ...(r.movedTimes ?? {}), [fromDate]: time }, snoozedTo: undefined, snoozeDate: undefined });
    } else if (once || loose) {
      ok = await this.patchReminder(id, { scheduleKind: "timed", startDate: toDate, time, repeat: { kind: "once" }, days: undefined, skippedDates: undefined, movedTimes: undefined, snoozedTo: undefined, snoozeDate: undefined }, { due: toDate });
    } else {
      const skipped = [...new Set([...(r.skippedDates ?? []), fromDate])].slice(-60);
      const extra = runsOn({ ...r, skippedDates: skipped }, toDate) ? (r.extraDates ?? []) : [...new Set([...(r.extraDates ?? []), toDate])].slice(-60);
      ok = await this.patchReminder(id, { skippedDates: skipped, extraDates: extra, movedTimes: { ...(r.movedTimes ?? {}), [toDate]: time } });
    }
    if (ok) await this.logReminderEvent(id, "rescheduled", { date: toDate, time });
    return ok;
  }
  // Restore a skipped occurrence: that day runs again.
  async restoreOccurrence(id: string, date: string): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t?.reminder) return false;
    return this.patchReminder(id, { skippedDates: (t.reminder.skippedDates ?? []).filter((d) => d !== date) });
  }

  // The two forms save the name, schedule and area together. A refused write
  // cannot leave the new date on a reminder that still has the old time.
  async saveReminderDetails(id: string, text: string, reminder: ReminderInfo, due: string | null, category: string): Promise<boolean> {
    if (!text.trim()) return false;
    return this.patchReminder(id, reminder, { text: text.trim(), category, due });
  }

  private async patchReminder(id: string, patch: Partial<ReminderInfo>, fields?: { due: string | null; text?: string; category?: string }): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t?.reminder) return false;
    const next: ReminderInfo = { ...t.reminder, ...patch };
    // undefined survives a spread, so strip cleared keys rather than storing
    // an explicit undefined the adapter would have to reason about.
    (Object.keys(next) as (keyof ReminderInfo)[]).forEach((k) => { if (next[k] === undefined) delete next[k]; });
    // SELF-HEALING (Dave 2026-09-16: a reminder pinged fine on Today but had
    // vanished from Life > Reminders). Root cause: CategoryDetail's Up Next
    // shares TaskRow with plain tasks, and its checkbox called the generic
    // toggleDone -- which sets the TASK's own done, never touched by this
    // service's reminder writes -- for a reminder row same as any other.
    // That's fixed at the source (CategoryDetail.tsx now ticks/unticks a
    // reminder row instead), but it can't undo a reminder that got stuck
    // that way already. Every write that touches a reminder through its own
    // mechanism clears the stray flag, so the next tick, snooze, edit or
    // pause on an affected reminder repairs it without a data migration.
    const data: ItemData = { done: false };
    if (fields) {
      // Keep activity that arrived while the form was open.
      if (fields.text) {
        data.text = fields.text;
        data.category = fields.category ?? "";
        if (fields.category !== t.category) data.extraCategories = t.extraCategories?.filter((c) => c !== fields.category) ?? null;
        next.history = withEvent(t.reminder, "edited", new Date().toISOString()).history;
      }
      data.reminder = next as unknown as ItemData;
      return this.writeDay(id, t, fields.due, null, data);
    }
    return (await this.store.update(this.ownerId, id, { reminder: next, done: false } as unknown as ItemData)) !== false;
  }

  // Restore just the fields a single tap changed. A tick is still part of
  // the activity history and counts once, even when the row is reopened.
  async undoReminder(id: string, before: TaskData, after: TaskData): Promise<boolean> {
    const current = await this.getTask(id);
    if (!current?.reminder || !before.reminder || !after.reminder) return false;
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const patch: ItemData = {};
    for (const key of ["text", "category", "extraCategories", "due", "slips", "moved"] as const) {
      if (same(before[key], after[key])) continue;
      if (!same(current[key], after[key])) return false;
      patch[key] = (before[key] ?? null) as ItemData[string];
    }
    const next = { ...current.reminder };
    const keys = Object.keys({ ...before.reminder, ...after.reminder }) as (keyof ReminderInfo)[];
    for (const key of keys) {
      if (key === "history" || key === "lastCounted" || key === "doneCount") continue;
      if (same(before.reminder[key], after.reminder[key])) continue;
      if (!same(current.reminder[key], after.reminder[key])) return false;
      if (before.reminder[key] === undefined) delete next[key];
      else Object.assign(next, { [key]: before.reminder[key] });
    }
    patch.reminder = next as unknown as ItemData;
    if ((await this.store.update(this.ownerId, id, patch)) === false) return false;
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // Ticking is a date write, never a boolean: done-ness is derived, so the
  // reminder resets itself at midnight with nothing scheduled to do it.
  // D1: a tick is also an ENACTMENT, counted once per day. Untick clears the
  // done date but NEVER decrements the count: what he did, he did, and a
  // count that can be walked backwards is a streak wearing a disguise.
  async tickReminder(id: string, today: string): Promise<boolean> {
    const t = await this.getTask(id);
    const prev = t?.reminder;
    const counted = countEnactment(prev?.doneCount, prev?.lastCounted, today);
    const ok = await this.patchReminder(id, { lastDone: today, doneCount: counted.doneCount, lastCounted: counted.lastCounted });
    // The one writer in this service that never called onEvent (audit
    // 2026-08-25). Its own durable type, NOT task.completed: the reminder
    // doctrine keeps ticks out of the day's numbers, and the log keeps the
    // same promise. An untick is a correction and stays local.
    if (ok) {
      this.onEvent({ type: "reminder.ticked", entityType: ENTITY_TASK, entityId: id });
      await this.logReminderEvent(id, "completed", { date: today });
    }
    return ok;
  }
  untickReminder(id: string): Promise<boolean> {
    return this.patchReminder(id, { lastDone: undefined });
  }
  async snoozeReminder(id: string, to: string, today: string): Promise<boolean> {
    const ok = await this.patchReminder(id, { snoozedTo: to, snoozeDate: today });
    if (ok) await this.logReminderEvent(id, "snoozed", { date: today, to });
    return ok;
  }
  editReminder(id: string, patch: Partial<ReminderInfo>): Promise<boolean> {
    return this.patchReminder(id, patch);
  }

  // UP-CORE-05 (2026-09-05): movedBy is set ONLY by an automated move
  // (Auto-Sweep today, re-flow when a task-level re-flow exists). Every other
  // caller is a person moving their own task, and that write clears the
  // stamp, which is what "cleared on the next user edit" means: the date is
  // his again, so the line about a machine touching it is no longer true.
  async restoreMove(id: string, before: Pick<TaskData, "due" | "slips" | "moved">): Promise<boolean> {
    if (!await this.getTask(id)) return false;
    return (await this.store.update(this.ownerId, id, {
      due: before.due ?? null, slips: before.slips ?? null, moved: before.moved ?? null,
    } as unknown as ItemData)) !== false;
  }

  async setDue(id: string, due: string | null, movedBy?: "sweep" | "reflow"): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    return this.writeDay(id, t, due, movedBy ? madeBy(movedBy) : null);
  }

  private async writeDay(id: string, t: TaskData, due: string | null, moved: TaskData["moved"] | null, fields: ItemData = {}): Promise<boolean> {
    // Pushing a due date later counts as a slip (First Step watches for 3).
    const slipped = !!t.due && !!due && due > t.due;
    // A refused write (false: the row went missing or a newer write beat this
    // one) is not a move. "queued" and true both mean the date is written, or
    // will be on reconnect. Ignoring this made the sweep count a task as moved
    // that kept its old date (issue 102).
    const written = await this.store.update(this.ownerId, id, { ...fields, due, moved, ...(slipped ? { slips: (t.slips ?? 0) + 1 } : {}) } as unknown as ItemData);
    if (written === false) return false;
    // Semantic event: slips-by-category is a Brain launch derivation.
    if (slipped) this.onEvent({ type: "task.pushed", entityType: ENTITY_TASK, entityId: id, props: { category: t.category ?? "" } });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // Set Aside (lifecycle): clear the due date of long-overdue tasks so nothing
  // on screen is a shame wall. The old due survives in asideFrom for Undo.
  async setAside(ids: string[]): Promise<void> {
    for (const id of ids) {
      const t = await this.getTask(id);
      if (!t || t.done) continue;
      await this.store.update(this.ownerId, id, { due: null, asideFrom: t.due ?? null });
      this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    }
  }

  // Undo for Set Aside: restore the remembered due dates.
  async restoreAside(ids: string[]): Promise<void> {
    for (const id of ids) {
      const t = await this.getTask(id);
      if (!t || !t.asideFrom) continue;
      await this.store.update(this.ownerId, id, { due: t.asideFrom, asideFrom: null });
      this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    }
  }

  // Session 6: the goal -> project -> task chain. Progress is derived from this
  // link, so it must be settable and clearable.
  async setProject(id: string, projectId: string | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { projectId: projectId ?? null });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // THE GOAL IS A PICK (Dave's pass-off, 2026-09-26). The goal a task is for,
  // settable and clearable from the task sheet the same way setProject above
  // is. Null clears it.
  async setGoal(id: string, goalId: string | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { goalId: goalId ?? null });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // EVENTS ARE FIRST-CLASS (2026-09-09). The event a task belongs to, settable
  // and clearable from the task sheet the same way setProject above is. Null
  // clears it: a task that stops belonging to Saturday is a real edit, and
  // leaving a stale eventId behind would keep it on that event's page forever.
  async setEvent(id: string, eventId: string | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { eventId: eventId ?? null });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // A1: the if-then plan. Null clears it; an unusable one is never stored,
  // because a plan that will not work is worse than no plan (it feels like
  // one and carries no effect).
  async setPlan(id: string, plan: IfThen | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    const next = plan && isUsable(plan) ? plan : null;
    await this.store.update(this.ownerId, id, { plan: next } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // STEPS: one writer for the whole ordered list, exactly like
  // setCategories -- the sheet edits them locally and this commits the
  // whole set on Save, never a partial write mid-edit. Display-only rollup;
  // it never touches the task's own `done`.
  async setSteps(id: string, steps: TaskStep[]): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    const clean = cleanSteps(steps);
    await this.store.update(this.ownerId, id, { steps: clean.length ? clean : null } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // ONE STEP, EXACTLY. setSteps replaces the whole list from whatever copy the
  // caller holds, which is right for a sheet editing the list and wrong for a
  // tap on one step: a stale copy, a second tap or a second device could tick
  // the wrong row or tick one twice. These writers address a step by its
  // position AND the words the caller saw there, read the task fresh, and set
  // an exact state, so the same call twice is one change (the second answers
  // changed: false) and a step that moved or was edited elsewhere is refused
  // instead of guessed at. Each returns the list as it was, for an Undo that
  // sets that exact list back rather than toggling.
  async setStepDone(id: string, index: number, expectedText: string, done: boolean): Promise<StepWrite | null> {
    const t = await this.getTask(id);
    if (!t) return null;
    const before = (t.steps ?? []).map((x) => ({ ...x }));
    const at = before[index];
    if (!at || at.text.trim() !== expectedText.trim()) return null;
    if (at.done === done) return { changed: false, before, steps: before };
    const steps = before.map((x, i) => (i === index ? { ...x, done } : x));
    const ok = await this.setSteps(id, steps);
    return ok ? { changed: true, before, steps } : null;
  }

  /** Rewrite the words of one open step. A done step is history and is not
   *  edited; blank words are refused rather than silently deleting the step. */
  async setStepText(id: string, index: number, expectedText: string, text: string): Promise<StepWrite | null> {
    const next = text.trim();
    if (!next) return null;
    const t = await this.getTask(id);
    if (!t) return null;
    const before = (t.steps ?? []).map((x) => ({ ...x }));
    const at = before[index];
    if (!at || at.done || at.text.trim() !== expectedText.trim()) return null;
    if (at.text.trim() === next) return { changed: false, before, steps: before };
    const steps = before.map((x, i) => (i === index ? { ...x, text: next } : x));
    const ok = await this.setSteps(id, steps);
    return ok ? { changed: true, before, steps } : null;
  }

  /** The person's own smaller first move goes in front of the step it makes
   *  smaller, so it becomes the next thing Start offers. */
  async insertStepBefore(id: string, index: number, text: string): Promise<StepWrite | null> {
    const next = text.trim();
    if (!next) return null;
    const t = await this.getTask(id);
    if (!t) return null;
    const before = (t.steps ?? []).map((x) => ({ ...x }));
    const at = Math.max(0, Math.min(index, before.length));
    const steps = [...before.slice(0, at), { text: next, done: false }, ...before.slice(at)];
    const ok = await this.setSteps(id, steps);
    return ok ? { changed: true, before, steps } : null;
  }

  // WORKED ON IT: partial progress, recorded and kept apart from completion.
  // It touches nothing but its own list: no step, no `done`, no event that a
  // gaming layer could count. The same note twice inside half a minute is one
  // entry (a double tap), see progress.addWorked.
  async logWorkedOn(id: string, note?: string, now: Date = new Date()): Promise<{ changed: boolean } | null> {
    const t = await this.getTask(id);
    if (!t) return null;
    const { list, changed } = addWorked(t.worked, note, now);
    if (!changed) return { changed: false };
    await this.store.update(this.ownerId, id, { worked: list } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return { changed: true };
  }

  // THE TASK'S NOTES (wave 3c): the longer text, whole, or null to clear.
  async setNotes(id: string, notes: string | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    const clean = notes?.trim() ?? "";
    await this.store.update(this.ownerId, id, { notes: clean ? clean : null } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // WHAT IS IN THE WAY (Start Now, 2026-09-16). Written only by Something's
  // in the Way on the working surface, in the user's own words, and cleared
  // by passing null. Nothing in the app infers a blocker, so a task reading
  // as blocked always means a person said it was.
  async setBlocked(id: string, blockedBy: { what: string; since: string; taskId?: string } | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    const what = blockedBy?.what.trim() ?? "";
    await this.store.update(this.ownerId, id, {
      blockedBy: what ? { what, since: blockedBy!.since, ...(blockedBy!.taskId ? { taskId: blockedBy!.taskId } : {}) } : null,
    } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // UP-CORE-02: how long this one takes, in minutes. Null clears it and the
  // learned category median takes over again, so there is always an answer
  // and never an invented one.
  async setEstimate(id: string, minutes: number | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { estimateMin: isLength(minutes) ? minutes : null });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // How much this one matters. Normal clears the field, so a task nobody ever
  // marked and a task marked back to Normal are the same stored shape.
  async setPriority(id: string, priority: "high" | "low" | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { priority: priority === "high" || priority === "low" ? priority : null });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  // UP-CORE-17: the contact this task is about. Null clears it. Never a
  // name: the chooser hands back an id, so a person who gets renamed keeps
  // their tasks and a task never claims a person the app cannot open.
  /** Undo: fields put back as they were just before a change. null takes a field off again. */
  async putBack(id: string, fields: Record<string, unknown>): Promise<boolean> {
    if (!await this.getTask(id)) return false;
    if (await this.store.update(this.ownerId, id, fields as ItemData) === false) return false;
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  async setPerson(id: string, personId: string | null): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    await this.store.update(this.ownerId, id, { personId: personId ?? null });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  async setCategory(id: string, category: string): Promise<boolean> {
    return this.setCategories(id, category ? [category] : []);
  }

  // MULTIPLE CATEGORIES (2026-08-21). One writer for the whole set: the
  // primary and the tags are two halves of one fact, and writing them
  // separately is how they drift. `extraCategories: undefined` is written
  // explicitly on the single-category case so dropping back to one really
  // clears the old tags instead of leaving them behind.
  async setCategories(id: string, list: string[]): Promise<boolean> {
    const t = await this.getTask(id);
    if (!t) return false;
    const { category, extraCategories } = setCategoriesOf(list);
    await this.store.update(this.ownerId, id, { category, extraCategories } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_TASK, entityId: id });
    return true;
  }

  async deleteTask(id: string): Promise<void> {
    await this.store.delete(this.ownerId, id);
    this.onEvent({ type: "entity.deleted", entityType: ENTITY_TASK, entityId: id });
  }

  async listTasks(): Promise<TaskItem[]> {
    const items: Item[] = await this.store.listForUser(this.ownerId, ENTITY_TASK);
    return items.map((i) => ({ id: i.id, data: i.data as unknown as TaskData }));
  }

  // Tasks split into Today / Upcoming / Done and sorted soonest-first within
  // each (no-date tasks sort last in Upcoming). "today" defaults to the real
  // current date; tests pass a fixed value for repeatability.
  async grouped(today: string = todayISO()): Promise<GroupedTasks> {
    const all = await this.listTasks();
    const g: GroupedTasks = { today: [], upcoming: [], done: [] };
    for (const t of all) {
      const which: TaskGroup = groupFor(t.data, today);
      g[which].push(t);
    }
    const dueKey = (t: TaskItem) => t.data.due ?? "9999-99-99";
    g.today.sort((a, b) => dueKey(a).localeCompare(dueKey(b)));
    g.upcoming.sort((a, b) => dueKey(a).localeCompare(dueKey(b)));
    return g;
  }

  // LIFE-F-22 (2026-09-05): KEPT, with the reason written down. These three
  // are pass-throughs to the Store and the app never calls them: offline is
  // wired at the Store, through data/offlineSync.ts. Their caller is
  // tasksSpec.ts step T11, "Offline changes queue and sync on reconnect",
  // which is a written spec people read as well as run, and it exercises the
  // queue through the service the rest of the spec uses. Deleting them would
  // cost that step its subject.
  goOffline(): void {
    this.store.goOffline();
  }
  reconnect(): Promise<void> {
    return this.store.reconnect();
  }
  queueLen(): number {
    return this.store.queueLen();
  }
}
