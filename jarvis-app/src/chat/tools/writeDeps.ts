// THE WRITES A CARD MAY MAKE, AND THE ONLY PLACE THE TOOL LAYER TOUCHES A SERVICE'S WRITE (chat box order, 2026-10-24).
//
// execute.ts is handed this and nothing else: small functions over the app's own services, each the very call the rest of the app makes for
// the same act (a finished task rolls or completes through completeTask, a date moves through setDue, an Undo puts back what a tick changes
// through restoreCompletion). Nothing here is reachable from the model: the file is imported by the hook, the hook hands it to the approval
// path, and the approval path calls it only after a yes, or for his own words under his own settings (laws/chatTools.test.ts holds that).
//
// `own` is the other half (26 December 2026): what the app itself reads from his words, written through the same services.

import type { TasksService } from "../../tasks/TasksService";
import type { DecisionService } from "../../decisions/DecisionService";
import type { PasteDeps, SavedEntity } from "../../paste/smartPaste";
import { undoSaved, writePlanned } from "../../paste/smartPaste";
import type { GymService } from "../../gym/GymService";
import type { WaitingService } from "../../substrate/waiting/WaitingService";
import type { EventData } from "../../schedule/types";
import type { ScheduleService } from "../../schedule/ScheduleService";
import { isDuplicateKey } from "@core";
import { amendLogged, logSpokenSet, removeLogged, setScene } from "../../capture/logSpokenSet";
import { composeDraftHolds, putComposeDraft } from "../composeDraft";
import { madeBy } from "../../shared/provenance";
import type { ProjectsService } from "../../projects/ProjectsService";
import type { GoalService } from "../../life/GoalService";
import type { PeopleService } from "../../people/PeopleService";
import type { LedgerService } from "../../money/ledger/LedgerService";
import type { NotesService } from "../../notes/NotesService";
import type { StrandsService } from "../../brain/strands/StrandsService";
import type { BrainMemoryService } from "../../ai/brainMemoryService";
import type { CategoriesService } from "../../categories/CategoriesService";
import type { TrackerService } from "../../money/TrackerService";
import type { MoneyService } from "../../money/MoneyService";
import type { MetricsService } from "../../gym/MetricsService";
import type { RoutineService } from "../../routine/RoutineService";
import { COLOR_SLOTS } from "../../categories/types";
import { fileTrackerPayment } from "../../money/paymentTx";
import { isPaid } from "../../money/ledger/status";
import { METRIC_PRESETS, newMetricDefData } from "../../gym/metrics";
import { shortDate } from "../../shared/dateFormat";
import { refileProject, unfileProject } from "../../projects/unfile";
import { refileGoal, unfileGoal } from "../../life/unfileGoal";
import { refilePerson, unfilePerson } from "../../people/unfile";
import { morningTime } from "../../tasks/quickReminder";
import { taskFields } from "../again";
import type { OwnWrites } from "./carryOut";
import type { DeletedOf } from "./changes";
import type { TrashService } from "../../data/trash";
import type { OtherChange } from "./otherChanges";
import type { WriteDeps } from "./execute";
import { dropLesson, keepLesson, type Learns } from "../../rules/lesson";

/** A decision that named a contact he deleted, among the links kept for the way back. Every other one is a task. */
const DECIDED = "decision:";

/** What `own` is made from: the services a capture already writes to, his training, and what he is waiting on. */
export interface OwnServices {
  schedule: ScheduleService;
  /** Smart Paste's own dependencies: the same writes, the same rules. Asked for at each save, so his areas and people are today's. */
  paste: () => Promise<PasteDeps>;
  today: () => string;
  gym: () => GymService | null;
  /** What it learned from his fixes (rules/). Absent where nothing is learned (a test with no provider). */
  rules?: () => Learns | null;
  waiting: () => WaitingService | null;
  /** What he deleted and can still take back. Absent where nothing keeps a copy (a test with no provider): a restore then says it is not there. */
  trash?: () => Pick<TrashService, "list" | "restore"> | null;
  /** What can be deleted by its name. Asked for at the moment of the change; absent where that kind is not reached from here. */
  kept: { notes: NotesService; projects?: ProjectsService; goals?: GoalService; people?: PeopleService; ledger?: LedgerService; strands?: StrandsService; memory?: BrainMemoryService; areas?: CategoriesService; tracker?: TrackerService; accounts?: MoneyService; metrics?: MetricsService; routine?: RoutineService };
}

export function makeWriteDeps(s: { tasks: TasksService; decisions: DecisionService; own?: OwnServices }): WriteDeps {
  return {
    task: (id) => s.tasks.task(id),
    // Words the model wrote and the person approved: the task says where it came from, as the chat's other model-made tasks (a split) do.
    // A task an outside agent asked for and Dave approved says so, with the request it came from (the agent layer, Phase 3).
    createTask: (text, o) => s.tasks.createTask(text, { source: o.agentRequest ? madeBy("agent", o.agentRequest) : madeBy("chat"), ...(o.due ? { due: o.due } : {}), ...(o.priority ? { priority: o.priority } : {}), ...(o.personId ? { personId: o.personId } : {}) }, ...(o.id ? [o.id] as const : [])),
    deleteTask: (id) => s.tasks.deleteTask(id),
    restoreMove: (id, before) => s.tasks.restoreMove(id, before),
    setDue: (id, due) => s.tasks.setDue(id, due),
    completeTask: (id) => s.tasks.completeTask(id),
    restoreCompletion: (id, before) => s.tasks.restoreCompletion(id, before),
    editText: (id, text) => s.tasks.editText(id, text),
    setPriority: (id, priority) => s.tasks.setPriority(id, priority),
    createDecision: async ({ decision, why, ruledOut, id, from, replaces }) => {
      const made = await s.decisions.create({
        decision,
        ...(why ? { why } : {}),
        ...(ruledOut ? { ruledOut: [ruledOut] } : {}),
        ...(replaces ? { supersedesId: replaces } : {}),
        source: { kind: "chat", ...(from ? { entityId: from } : {}), at: new Date().toISOString() },
      }, ...(id ? [id] as const : []));
      // The older one leaves what is in force as this one comes in. Taking this one back (remove) puts it back.
      if (made && replaces) await s.decisions.update(replaces, { supersededById: made });
      return made;
    },
    removeDecision: (id) => s.decisions.remove(id),
    ...(s.own ? { own: ownWrites(s.tasks, s.decisions, s.own) } : {}),
  };
}

function ownWrites(tasks: TasksService, decisions: DecisionService, s: OwnServices): OwnWrites {
  const events = () => s.schedule;
  const expense = async (id: string) => (await s.kept.tracker?.load())?.txs.find((t) => t.id === id)?.data ?? null;
  /** A create under an id chosen before the card went up: there already means an earlier try made it. */
  const once = async (id: string | undefined, make: () => Promise<string | null>): Promise<string | null> => {
    try { return await make(); } catch (e) { if (id && isDuplicateKey(e)) return id; throw e; }
  };
  return {
    read: async (of, id) => {
      const k = s.kept;
      switch (of) {
        case "task": return tasks.task(id);
        case "event": return events().event(id);
        case "note": return k.notes.note(id);
        case "waiting": return (await s.waiting()?.get(id))?.data ?? null;
        case "project": return (await k.projects?.get(id))?.data ?? null;
        case "goal": return (await k.goals?.get(id))?.data ?? null;
        case "area": return (await k.areas?.get(id))?.data ?? null;
        case "expense": return await expense(id);
        case "bill": return (await k.ledger?.getBill(id))?.data ?? null;
      }
    },
    // The receipt and the guard on its Undo use the same snapshot.
    readSaved: async (e) => {
      switch (e.kind) {
        case "event": return events().event(e.id);
        case "task": return !e.bill && !e.expense ? tasks.task(e.id) : undefined;
        case "note": return s.kept.notes.note(e.id);
        case "decision": return (await decisions.get(e.id))?.data ?? null;
        case "expense": return expense(e.id);
        case "bill": return (await s.kept.ledger?.getBill(e.id))?.data ?? null;
        default: return undefined;
      }
    },
    save: async (p) => {
      const saved: SavedEntity[] = [];
      let full = false, note: string | undefined;
      const r = await writePlanned(p, { ...await s.paste(), from: "chat", onFactRefused: () => { full = true; }, onBillNote: (m) => { note = m; } }, saved);
      return { saved: r === "saved" ? saved : [], ...(full ? { full: true as const } : {}), ...(note ? { note } : {}) };
    },
    unsave: async (e) => undoSaved(e, await s.paste()),
    learn: async (l) => { const rules = s.rules?.(); return rules ? keepLesson(rules, l) : null; },
    unlearn: async (k, to) => { const rules = s.rules?.(); return rules ? dropLesson(rules, k, to) : true; },
    drop: async (of, id) => {
      const k = s.kept;
      switch (of) {
        case "task": await tasks.deleteTask(id); break;
        case "event": await events().deleteEvent(id); break;
        case "note": await k.notes.deleteNote(id); break;
        case "waiting": await s.waiting()?.remove(id); break;
        case "project": await unfileProject(id, tasks); await k.projects?.remove(id); break;
        case "goal": if (k.projects) await unfileGoal(id, k.projects); await k.goals?.remove(id); break;
        case "area": await k.areas?.remove(id); break;
        case "expense": await k.tracker?.removeTx(id); break;
        case "bill": await k.ledger?.removeBill(id); break;
      }
    },
    put: async (of, id, data) => !!(of === "task" ? await tasks.recreateFrom(data as never, id) : await events().recreateFrom(data as unknown as EventData, id)),
    fields: async (of, id, data) => {
      const k = s.kept;
      switch (of) {
        case "task": return tasks.putBack(id, data);
        case "event": return events().putBack(id, data);
        case "note": return k.notes.putBack(id, data);
        case "waiting": return await s.waiting()?.putBack(id, data) ?? false;
        case "project": return await k.projects?.update(id, data as never) ?? false;
        case "goal": return await k.goals?.update(id, data as never) ?? false;
        case "expense": { const now = await expense(id); return !!now && !!await k.tracker!.saveTx(id, { ...now, ...data } as never); }
        case "bill": return (await k.ledger?.correctBill(id, { ...(typeof data.amountCents === "number" ? { amount: data.amountCents / 100 } : {}), dueDate: (data.dueDate as string | null | undefined) ?? null }))?.ok ?? false;
      }
    },
    edit: async (of, id, set) => {
      const ok = async (write: Promise<boolean | void>) => ({ ok: (await write) !== false, changed: true });
      const same = { ok: true, changed: false }, no = { ok: false, changed: false }, today = s.today(), k = s.kept;
      if (of === "note") {
        const notes = k.notes;
        switch (set.act) {
          case "rename": return ok(notes.editTitle(id, set.to));
          case "area": return ok(notes.fileUnder(id, set.area));
          case "note": return ok(notes.addLines(id, [set.add]));
          case "pin": return !!(await notes.note(id))?.pinned === set.on ? same : ok(notes.setPinned(id, set.on));
          case "tick": return ok(notes.tickLine(id, set.line, set.done));
          case "reword": return ok(notes.rewordLine(id, set.line, set.to));
          default: return no;
        }
      }
      if (of === "waiting") {
        const svc = s.waiting(), w = await svc?.get(id);
        if (!svc || !w) return no;
        const open = w.data.status === "open";
        switch (set.act) {
          case "done": return open ? ok(svc.resolve(id)) : same;
          case "reopen": return open ? same : ok(svc.reopen(id));
          case "due": return ok(svc.setFollowUp(id, set.due));
          case "rename": return ok(svc.putBack(id, { title: set.to }));
          default: return no;
        }
      }
      if (of === "project") {
        const p = await k.projects?.get(id);
        if (!p || !k.projects) return no;
        const to = (status: "active" | "on_hold" | "done") => (p.data.status === status ? same : ok(k.projects!.update(id, { status, ...(status === "done" ? {} : { closedOn: null as never }), ...(status === "active" ? { holdUntil: null as never } : {}) })));
        switch (set.act) {
          case "done": return to("done");
          case "reopen": return to("active");
          case "hold": return to(set.on ? "on_hold" : "active");
          case "due": return ok(k.projects.update(id, { due: set.due as never }));
          case "rename": return ok(k.projects.update(id, { title: set.to }));
          case "area": return ok(k.projects.update(id, { category: set.area }));
          default: return no;
        }
      }
      if (of === "goal") {
        const g = await k.goals?.get(id);
        if (!g || !k.goals) return no;
        switch (set.act) {
          case "done": return g.data.state === "achieved" ? same : ok(k.goals.update(id, { state: "achieved" }));
          case "reopen": return g.data.state === "achieved" ? ok(k.goals.update(id, { state: "on_track", achievedOn: null })) : same;
          case "due": return ok(k.goals.update(id, { by: set.due as never }));
          case "rename": return ok(k.goals.update(id, { title: set.to }));
          case "area": return ok(k.goals.update(id, { tags: [...new Set([set.area, ...(g.data.tags ?? [])])] }));
          case "saved": return ok(k.goals.update(id, { saved: [...(g.data.saved ?? []), { d: set.on, amount: set.cents / 100 }] }));
          default: return no;
        }
      }
      if (of === "bill") {
        const r = set.act === "amount" ? await k.ledger?.correctBill(id, { amount: set.cents / 100 }) : set.act === "due" ? await k.ledger?.correctBill(id, { dueDate: set.due }) : null;
        return r?.ok ? { ok: true, changed: r.changed !== false } : no;
      }
      if (of === "expense") {
        const x = await expense(id);
        if (!x || !k.tracker) return no;
        const put = async (change: Partial<typeof x>) => ok(k.tracker!.saveTx(id, { ...x, ...change }).then((r) => !!r));
        switch (set.act) {
          case "amount": return x.amountCents === (x.amountCents < 0 ? -set.cents : set.cents) ? same : put({ amountCents: x.amountCents < 0 ? -set.cents : set.cents });
          case "category": return put({ category: set.to });
          // What it was for is kept beside where it was (name), and a new name for where it was leaves it alone.
          case "note": return put({ name: set.add });
          case "rename": return put({ merchant: set.to, ...(x.name === x.merchant ? { name: set.to } : {}) });
          case "due": return set.due ? put({ date: set.due }) : no;
          default: return no;
        }
      }
      if (of === "event") {
        const ev = events();
        switch (set.act) {
          case "rename": return ok(ev.editTitle(id, set.to));
          case "place": return ok(ev.editLocation(id, set.to));
          case "length": return ok(ev.editEnd(id, set.end));
          case "alert": return ok(ev.editRemind(id, set.mins));
          case "area": return ok(ev.editCategory(id, set.area));
          case "note": return ok(ev.editMeeting(id, { notes: [(await ev.event(id))?.notes, set.add].filter(Boolean).join("\n") }));
          case "person": return ok(ev.editPerson(id, set.person));
          case "until": case "repeat": { const now = await ev.event(id); return !now || (set.act === "repeat" && set.again) ? no : (now.until ?? "") === set.day ? same : ok(ev.editUntil(id, set.day)); }
          default: return no;
        }
      }
      const t = await tasks.task(id);
      if (!t) return no;
      switch (set.act) {
        case "done": {
          if (t.reminder) return t.reminder.lastDone === today ? same : ok(tasks.tickReminder(id, today));
          const r = await tasks.completeTask(id);
          return { ok: r.ok, changed: r.changed, ...(r.nextDue ? { next: r.nextDue } : {}) };
        }
        case "reopen": return t.reminder ? (t.reminder.lastDone === today ? ok(tasks.untickReminder(id)) : same) : t.done ? ok(tasks.putBack(id, { done: false })) : same;
        case "due": return (t.due ?? null) === set.due ? same : ok(tasks.setDue(id, set.due));
        case "priority": return (t.priority ?? null) === set.priority ? same : ok(tasks.setPriority(id, set.priority));
        case "rename": return ok(tasks.editText(id, set.to));
        case "note": return ok(tasks.setNotes(id, [t.notes, set.add].filter(Boolean).join("\n")));
        case "area": return ok(tasks.setCategory(id, set.area));
        case "remind": {
          // A task that never rang becomes one that does, at the time he said.
          if (!t.reminder) return ok(tasks.putBack(id, { reminder: { time: set.time, repeat: { kind: "once" }, startDate: set.date ?? today }, due: set.date ?? today }));
          // One that is turned off goes off at the time he gives it: he is told it will.
          const on = t.reminder.paused ? await tasks.pauseReminder(id, false) : true;
          if (!on) return no;
          if (set.date) return ok(tasks.moveOccurrence(id, set.from ?? set.date, set.date, set.time));
          return ok(tasks.editReminder(id, { time: set.time, movedTimes: undefined, snoozedTo: undefined, snoozeDate: undefined }));
        }
        // The ring comes off and the day stays: null takes the field off (TasksService.putBack).
        case "unring": return t.reminder ? ok(tasks.putBack(id, { reminder: null, due: set.due, done: false })) : same;
        case "snooze": return t.reminder ? ok(tasks.snoozeReminder(id, set.to, today)) : no;
        case "pause": return t.reminder ? (!!t.reminder.paused === set.paused ? same : ok(tasks.pauseReminder(id, set.paused))) : no;
        case "person": return ok(tasks.setPerson(id, set.person));
        case "repeat": case "until": case "skip": { const put = taskFields(t, set, { today, morning: morningTime() }); return put ? ok(tasks.putBack(id, put as Parameters<typeof tasks.putBack>[1])) : no; }
        case "steps": return ok(tasks.setSteps(id, [...(t.steps ?? []), ...set.add.map((text) => ({ text, done: false }))]));
        case "tick": {
          const i = (t.steps ?? []).findIndex((x) => x.text.trim().toLowerCase() === set.line.trim().toLowerCase());
          return i < 0 ? no : t.steps![i]!.done === set.done ? same : ok(tasks.setSteps(id, t.steps!.map((x, n) => (n === i ? { ...x, done: set.done } : x))));
        }
        default: return no;
      }
    },
    addLines: async (id, title, lines, make) => {
      const notes = s.kept.notes;
      if (!make) return await notes.addLines(id, lines) ? id : null;
      const made = await once(id || undefined, () => notes.createNote(title, "", [], madeBy("chat"), ...(id ? [id] as const : [])));
      // Made on an earlier try: its lines are looked for before they are written again.
      if (!made) return null;
      const now = await notes.note(made);
      return now?.doc || await notes.addLines(made, lines, true) ? made : null;
    },
    cut: (id, lines) => s.kept.notes.cutLines(id, lines),
    tick: (id, line, done) => s.kept.notes.tickLine(id, line, done),
    reword: (id, line, to, after) => s.kept.notes.rewordLine(id, line, to, after),
    other: (c) => makeOther(c, s, once),
    putOther: (c, id, was) => putOther(c, id, was, s),
    remove: async (of, id) => {
      const k = s.kept, whole = (data: object | undefined | null, links: string[] = []) => (data ? { data: data as Record<string, unknown>, links } : null);
      switch (of) {
        case "note": { const n = await k.notes.note(id); return n && await k.notes.trashNote(id) ? whole(n) : null; }
        case "project": {
          const p = await k.projects?.get(id);
          if (!p || !k.projects) return null;
          const under = await unfileProject(id, tasks);
          await k.projects.remove(id);
          return whole(p.data, under.tasks.map((t) => t.id));
        }
        case "goal": {
          const g = await k.goals?.get(id);
          if (!g || !k.goals) return null;
          const under = k.projects ? await unfileGoal(id, k.projects) : { projects: [] };
          await k.goals.remove(id);
          return whole(g.data, under.projects.map((p) => p.id));
        }
        case "person": {
          const p = await k.people?.get(id);
          if (!p || !k.people) return null;
          // Off every task and decision that names them first, as their own page does it, so nothing is left pointing at nobody.
          const under = await unfilePerson(id, tasks, decisions);
          await k.people.remove(id);
          return whole(p.data, [...under.tasks.map((t) => t.id), ...under.decisions.map((d) => DECIDED + d.id)]);
        }
        case "bill": { const b = await k.ledger?.removeBill(id); return whole(b?.data); }
        case "expense": { const x = await expense(id); if (!x || !k.tracker) return null; await k.tracker.removeTx(id); return whole(x); }
        case "waiting": { const w = await s.waiting()?.remove(id); return whole(w?.data); }
        case "strand": { const x = (await k.strands?.list())?.find((y) => y.id === id); if (!x || !k.strands) return null; await k.strands.remove(x); return whole(x.data); }
        case "memory": { const x = await k.memory?.get(id); if (!x || !k.memory) return null; await k.memory.unfile(id); return whole(x.data); }
      }
    },
    restore: async (of: DeletedOf, id, data, links) => {
      const k = s.kept, refs = links.map((l) => ({ id: l }));
      try {
        switch (of) {
          case "note": return await k.notes.untrashNote(id);
          case "project": if (!k.projects) return false; await k.projects.create(data as never, id); await refileProject(id, { tasks: refs }, tasks); return true;
          case "goal": if (!k.goals) return false; await k.goals.create(data as never, id); if (k.projects) await refileGoal(id, { projects: refs }, k.projects); return true;
          case "person": {
            if (!k.people) return false;
            await k.people.create(data as never, id);
            await refilePerson(id, { tasks: refs.filter((r) => !r.id.startsWith(DECIDED)), decisions: refs.filter((r) => r.id.startsWith(DECIDED)).map((r) => ({ id: r.id.slice(DECIDED.length), label: String(data.name ?? "") })) }, tasks, decisions);
            return true;
          }
          case "bill": if (!k.ledger) return false; await k.ledger.restoreBill({ id, data: data as never }); return true;
          case "expense": if (!k.tracker) return false; await k.tracker.restoreTx({ id, data: data as never }); return true;
          case "waiting": { const svc = s.waiting(); if (!svc) return false; await svc.create(data as never, id); return true; }
          case "strand": if (!k.strands) return false; await k.strands.putBack({ id, data: data as never }); return true;
          case "memory": return !!await k.memory?.file(data as never, id);
        }
        // Back already, on another try or another device.
      } catch (e) { if (isDuplicateKey(e)) return true; throw e; }
    },
    unTrash: async (of, id) => {
      // A note is never in the Trash: it carries the day it was deleted, and comes back by losing it.
      if (of === "note") return s.kept.notes.untrashNote(id);
      const trash = s.trash?.(), e = trash ? (await trash.list()).find((x) => x.id === id) : undefined;
      if (!trash || !e) return false;
      // Back already, on another try or another device.
      try { return await trash.restore(e); } catch (err) { if (!isDuplicateKey(err)) throw err; return true; }
    },
    // Deleted the way its own page deletes it, so the one store keeps the copy again (data/trash.ts, withTrash).
    reTrash: async (of, id) => {
      const k = s.kept;
      switch (of) {
        case "task": case "reminder": await tasks.deleteTask(id); return true;
        case "event": await events().deleteEvent(id); return true;
        case "note": return k.notes.trashNote(id);
        case "project": if (!k.projects) return false; await unfileProject(id, tasks); await k.projects.remove(id); return true;
        case "goal": if (!k.goals) return false; if (k.projects) await unfileGoal(id, k.projects); await k.goals.remove(id); return true;
        case "person": if (!k.people) return false; await k.people.remove(id); return true;
        case "bill": return !!await k.ledger?.removeBill(id);
        case "decision": await decisions.remove(id); return true;
      }
    },
    moveEvent: async (id, was, to) => {
      const ev = events();
      return (to.date === was.date || await ev.moveDay(id, to.date)) && (to.start === was.start || await ev.editTime(id, to.start)) && (!to.end || to.end === was.end || await ev.editEnd(id, to.end));
    },
    moveOneDay: async (id, day, copy, copyId) => {
      const ev = events();
      if (!await ev.addExdate(id, day)) return null;
      const made = await once(copyId, () => ev.createEvent(copy.title, copy.opts, ...(copyId ? [copyId] as const : []))).catch(() => null);
      if (!made) await ev.removeExdate(id, day);
      return made;
    },
    repeatFrom: async (id, set) => {
      const ev = events(), e = await ev.event(id), a = set.again;
      if (!e || !a) return null;
      const series = set.cut ? await ev.splitFrom(id, set.cut) : id;
      return series && await ev.putBack(series, { date: set.day, recurrence: a.recurrence, days: a.recurrence === "weekly" && (a.days?.length ?? 0) > 1 ? a.days! : null, interval: a.interval ?? null, nth: a.nth ?? null,
        ...(set.until ? { until: set.until } : {}), ...(set.start ? { start: set.start, end: set.end ?? null } : {}) }) ? series : null;
    },
    moveFrom: async (id, day, to) => {
      const ev = events(), later = await ev.splitFrom(id, day);
      return later && await ev.editTime(later, to.start) && (!to.end || await ev.editEnd(later, to.end)) ? later : null;
    },
    skipDay: (id, day) => events().addExdate(id, day),
    taskIn: (title, projectId, area, id) => once(id, () => tasks.createTask(title, { projectId, ...(area ? { category: area } : {}) }, id)),
    endFrom: async (id, day) => !!await events().endBefore(id, day),
    track: async (c) => {
      if (c.side === "owe") return once(c.id, () => tasks.createTask(c.what, { ...(c.due ? { due: c.due } : {}), ...(c.personId ? { personId: c.personId } : { owedTo: c.who }) }, ...(c.id ? [c.id] as const : [])));
      const svc = s.waiting();
      if (!svc) return null;
      return once(c.id, () => svc.create({ title: c.title, waitingFor: c.what, counterpartyDisplay: c.who, ...(c.personId ? { contactId: c.personId } : {}), status: "open", startedAt: c.at,
        ...(c.said ? { said: c.said } : {}), ...(c.due ? { dueOn: c.due, followUpOn: c.due } : {}), ...(c.watch ? {} : { zone: Intl.DateTimeFormat().resolvedOptions().timeZone }) }, c.id));
    },
    remember: async (c) => {
      const { strands, memory } = s.kept, today = s.today();
      // About him: with what the app knows of him, while there is room there. That list is short on purpose, so what does not fit is kept with the rest.
      if (strands && (c.self || c.rule || !memory)) {
        const id = await once(c.id, () => strands.add(c.text, c.self ?? "values", today, c.rule ? "rule" : "influence", c.type, undefined, c.id));
        if (id) return { of: "strand", id };
      }
      const id = memory && await once(c.id, () => memory.file({ category: "fact", state: "LEARNED", text: c.text, source: "manual-chat", date: today }, c.id));
      return id ? { of: "memory", id } : null;
    },
    fact: async (of, id) => (of === "strand" ? (await s.kept.strands?.list())?.find((x) => x.id === id)?.data.text : (await s.kept.memory?.get(id))?.data.text) ?? null,
    setFact: async (of, id, text) => {
      if (of === "memory") return !!await s.kept.memory?.update(id, { text, date: s.today() });
      const x = (await s.kept.strands?.list())?.find((y) => y.id === id);
      if (!x) return false;
      await s.kept.strands!.edit(x, text, s.today());
      return true;
    },
    dropFact: async (of, id) => { if (of === "strand") await s.kept.strands?.letGo(id); else await s.kept.memory?.unfile(id); },
    revoke: (id) => decisions.revoke(id),
    unrevoke: (id) => decisions.unrevoke(id),
    logSet: async (set) => {
      const gym = s.gym();
      if (!gym) return null;
      const made = await logSpokenSet(set, { gym, library: (await setScene(gym)).library, today: s.today() });
      return made && { where: made.where, name: made.name, at: made.at };
    },
    amendSet: async (l, patch) => !!await amendLogged({ ...l, undo: async () => {} }, patch, () => s.gym()),
    removeSet: (l) => removeLogged({ ...l, undo: async () => {} }, s.gym()),
    draft: (d) => { putComposeDraft(d); return composeDraftHolds(d.body); },
  };
}

// ---- A PROJECT, A GOAL OR AN AREA MADE; A BILL PAID; A NUMBER SET (otherChanges.ts) ----

type Once = (id: string | undefined, make: () => Promise<string | null>) => Promise<string | null>;
const NOT_HERE = "That isn’t available right now · Nothing was changed";

async function makeOther(c: OtherChange, s: OwnServices, once: Once): Promise<{ id: string; was?: Record<string, unknown> | null } | { no: string }> {
  const k = s.kept, made = (id: string | null, was: Record<string, unknown> | null = null) => (id ? { id, was } : { no: "" });
  switch (c.kind) {
    case "create_record": {
      if (c.of === "project") return k.projects ? made(await once(c.id, () => k.projects!.create({ title: c.title, status: "active", order: Date.now(), ...(c.area ? { category: c.area } : {}), ...(c.due ? { due: c.due } : {}) }, c.id))) : { no: NOT_HERE };
      if (c.of === "goal") return k.goals ? made(await once(c.id, () => k.goals!.create({ title: c.title, state: "on_track", order: Date.now(), ...(c.area ? { tags: [c.area] } : {}), ...(c.due ? { by: c.due } : {}), ...(c.target ? { moneyTarget: c.target } : {}) }, c.id))) : { no: NOT_HERE };
      if (!k.areas) return { no: NOT_HERE };
      const all = await k.areas.list(), had = all.find((a) => a.data.name.trim().toLowerCase() === c.title.trim().toLowerCase());
      if (had && had.id !== c.id) return { no: `You Have an Area Called ${had.data.name} Already · Nothing Was Changed` };
      // The next colour nobody has yet, in the picker's own order.
      const used = new Set(all.map((a) => a.data.color)), color = COLOR_SLOTS.find((x) => !used.has(x)) ?? COLOR_SLOTS[all.length % COLOR_SLOTS.length]!;
      return made(await once(c.id, () => k.areas!.create(c.title, color, undefined, c.id)));
    }
    case "pay_bill": {
      const b = await k.ledger?.getBill(c.id);
      if (!b || !k.ledger) return { no: "That Bill Is Gone · Nothing Was Changed" };
      if (isPaid(b.data)) return { no: `${b.data.vendor} Is Paid Already${b.data.paidAt ? ` · ${shortDate(b.data.paidAt.slice(0, 10))}` : ""}` };
      // The payment goes in the tracker and is the bill's evidence, as Mark Paid does it (money/useMarkBillPaid.tsx). With no amount, or a tracker that
      // will not take it, his word is the evidence and nothing is filed.
      const cents = c.amountCents, tx = k.tracker && cents > 0 ? await once(c.txId, () => fileTrackerPayment(k.tracker!, { merchant: b.data.vendor, amountCents: cents, date: c.on }, c.txId)).catch(() => null) : null;
      let ok = tx ? (await k.ledger.approveBillMatch(c.id, tx).catch(() => ({ ok: false }))).ok : false;
      if (tx && !ok) await k.tracker!.removeTx(tx).catch(() => {});
      const filed = ok ? tx : null;
      if (!ok) ok = (await k.ledger.markBillPaidByUser(c.id, c.on)).ok;
      return ok ? { id: c.id, was: { tx: filed } } : { no: "" };
    }
    case "set_budget": {
      if (!k.tracker) return { no: NOT_HERE };
      const had = (await k.tracker.load()).budgets.find((b) => b.data.month === c.month), limits = { ...(had?.data.allocations ?? {}) }, name = Object.keys(limits).find((n) => n.toLowerCase() === c.name.toLowerCase()) ?? c.name;
      const was = { cents: limits[name] ?? null, name };
      if (c.cents === null) delete limits[name]; else limits[name] = c.cents;
      return made(await k.tracker.saveBudget({ month: c.month, expectedIncomeCents: 0, savingsTargetCents: 0, ...(had?.data ?? {}), allocations: limits }), was);
    }
    case "set_balance": {
      if (c.where === "new") return k.accounts && c.id ? made(await once(c.id, () => k.accounts!.create({ name: c.name, balance: c.cents / 100, kind: /credit|card/i.test(c.name) ? "credit" : /saving/i.test(c.name) ? "savings" : "cash", order: Date.now(), asOf: c.on }, c.id))) : { no: NOT_HERE };
      if (c.where === "typed") {
        const a = await k.accounts?.get(c.id);
        return a && await k.accounts!.update(c.id, { balance: c.cents / 100, asOf: c.on }) ? { id: c.id, was: { balance: a.data.balance, asOf: a.data.asOf ?? null } } : { no: "That Account Is Gone · Nothing Was Changed" };
      }
      const a = (await k.tracker?.load())?.accounts.find((x) => x.id === c.id);
      if (!a || !k.tracker) return { no: "That Account Is Gone · Nothing Was Changed" };
      return made(await k.tracker.saveAccount(c.id, { ...a.data, currentBalanceCents: c.cents, ...(a.data.type === "credit card" ? {} : { availableBalanceCents: c.cents }), balanceUnknown: false }), { ...a.data });
    }
    case "add_sub": return k.tracker ? made(await once(c.id, () => k.tracker!.saveSub(null, { merchantName: c.name, amountCents: c.cents, frequency: c.every, status: "active" }, c.id))) : { no: NOT_HERE };
    case "log_metric": {
      const m = k.metrics, preset = c.key === "custom" ? { name: c.name, type: "number" as const, unit: c.unit, key: undefined } : METRIC_PRESETS.find((p) => p.key === c.key);
      if (!m || !preset) return { no: NOT_HERE };
      const defs = await m.listDefs(), def = defs.find((d) => (preset.key ? d.data.presetKey === preset.key : d.data.name.toLowerCase() === c.name.toLowerCase()))?.id ?? await m.createDef(newMetricDefData(preset.name, preset.type, preset.unit, preset.key, s.today(), defs.length));
      if (!def) return { no: "" };
      const before = (await m.listLogs()).find((l) => l.data.metricId === def && l.data.date === c.on)?.data, had = c.add ? before?.value ?? 0 : 0;
      return made(await m.logMetric(def, c.on, { value: Math.round((had + c.value) * 100) / 100 }), before ? { value: before.value ?? null } : null);
    }
    case "protect": {
      if (!k.routine || !c.id) return { no: NOT_HERE };
      const now = await k.routine.get(), blocks = now.protectedBlocks ?? [];
      if (!blocks.some((b) => b.id === c.id)) await k.routine.save({ protectedBlocks: [...blocks, { id: c.id, label: c.label, startMin: c.startMin, endMin: c.endMin, days: c.days, mode: "protects" }] });
      return { id: c.id };
    }
  }
}

async function putOther(c: OtherChange, id: string, was: Record<string, unknown> | null, s: OwnServices): Promise<boolean | "changed"> {
  const k = s.kept;
  switch (c.kind) {
    case "create_record": return false;
    case "pay_bill": {
      if (!k.ledger) return false;
      const b = await k.ledger.getBill(id);
      if (!b || !isPaid(b.data)) return "changed";
      const r = await k.ledger.unmarkBillPaid(id), tx = was?.tx as string | null | undefined;
      if (r.ok && tx) await k.tracker?.removeTx(tx);
      return r.ok;
    }
    case "set_budget": {
      const b = (await k.tracker?.load())?.budgets.find((x) => x.data.month === c.month), name = (was?.name as string | undefined) ?? c.name;
      if (!b || !k.tracker) return "changed";
      if ((b.data.allocations[name] ?? null) !== c.cents) return "changed";
      const limits = { ...b.data.allocations }, cents = was?.cents as number | null | undefined;
      if (typeof cents === "number") limits[name] = cents; else delete limits[name];
      return !!await k.tracker.saveBudget({ ...b.data, allocations: limits });
    }
    case "set_balance": {
      if (c.where === "new") { const a = await k.accounts?.get(id); if (!a) return true; if (a.data.balance !== c.cents / 100) return "changed"; await k.accounts!.remove(id); return true; }
      if (c.where === "typed") {
        const a = await k.accounts?.get(id);
        return !a || a.data.balance !== c.cents / 100 ? "changed" : k.accounts!.update(id, was as never);
      }
      const a = (await k.tracker?.load())?.accounts.find((x) => x.id === id);
      return !a || a.data.currentBalanceCents !== c.cents ? "changed" : !!await k.tracker!.saveAccount(id, was as never);
    }
    case "add_sub": { const x = (await k.tracker?.load())?.subs.find((y) => y.id === id); if (!x) return true; if (x.data.amountCents !== c.cents) return "changed"; await k.tracker!.removeSub(id); return true; }
    case "log_metric": {
      const l = (await k.metrics?.listLogs())?.find((x) => x.id === id);
      if (!l || !k.metrics) return true;
      if (l.data.value !== Math.round(((c.add && typeof was?.value === "number" ? was.value : 0) + c.value) * 100) / 100) return "changed";
      if (was && typeof was.value === "number") return !!await k.metrics.logMetric(l.data.metricId, l.data.date, { value: was.value });
      await k.metrics.removeLog(id);
      return true;
    }
    case "protect": {
      const now = await k.routine?.get(), b = now?.protectedBlocks?.find((x) => x.id === id);
      if (!b) return true;
      if (b.startMin !== c.startMin || b.endMin !== c.endMin) return "changed";
      await k.routine!.save({ protectedBlocks: now!.protectedBlocks!.filter((x) => x.id !== id) });
      return true;
    }
  }
}
