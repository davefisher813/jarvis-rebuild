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
import { refileProject, unfileProject } from "../../projects/unfile";
import { refileGoal, unfileGoal } from "../../life/unfileGoal";
import type { OwnWrites } from "./carryOut";
import type { DeletedOf } from "./changes";
import type { WriteDeps } from "./execute";

/** What `own` is made from: the services a capture already writes to, his training, and what he is waiting on. */
export interface OwnServices {
  schedule: ScheduleService;
  /** Smart Paste's own dependencies: the same writes, the same rules. Asked for at each save, so his areas and people are today's. */
  paste: () => Promise<PasteDeps>;
  today: () => string;
  gym: () => GymService | null;
  waiting: () => WaitingService | null;
  /** What can be deleted by its name. Asked for at the moment of the change; absent where that kind is not reached from here. */
  kept: { notes: NotesService; projects?: ProjectsService; goals?: GoalService; people?: PeopleService; ledger?: LedgerService; strands?: StrandsService; memory?: BrainMemoryService };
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
    createDecision: ({ decision, why, ruledOut, id, from }) => s.decisions.create({
      decision,
      ...(why ? { why } : {}),
      ...(ruledOut ? { ruledOut: [ruledOut] } : {}),
      source: { kind: "chat", ...(from ? { entityId: from } : {}), at: new Date().toISOString() },
    }, ...(id ? [id] as const : [])),
    removeDecision: (id) => s.decisions.remove(id),
    ...(s.own ? { own: ownWrites(s.tasks, s.decisions, s.own) } : {}),
  };
}

function ownWrites(tasks: TasksService, decisions: DecisionService, s: OwnServices): OwnWrites {
  const events = () => s.schedule;
  /** A create under an id chosen before the card went up: there already means an earlier try made it. */
  const once = async (id: string | undefined, make: () => Promise<string | null>): Promise<string | null> => {
    try { return await make(); } catch (e) { if (id && isDuplicateKey(e)) return id; throw e; }
  };
  return {
    read: async (of, id) => (of === "task" ? tasks.task(id) : of === "event" ? events().event(id) : of === "note" ? s.kept.notes.note(id) : (await s.waiting()?.get(id))?.data ?? null),
    // Only what the app reads back today: the rest are taken back by their own rules (undoSaved).
    readSaved: async (e) => (e.kind === "event" ? events().event(e.id) : e.kind === "task" && !e.bill && !e.expense ? tasks.task(e.id) : undefined),
    save: async (p) => {
      const saved: SavedEntity[] = [];
      let full = false, note: string | undefined;
      const r = await writePlanned(p, { ...await s.paste(), onFactRefused: () => { full = true; }, onBillNote: (m) => { note = m; } }, saved);
      return { saved: r === "saved" ? saved : [], ...(full ? { full: true as const } : {}), ...(note ? { note } : {}) };
    },
    unsave: async (e) => undoSaved(e, await s.paste()),
    drop: async (of, id) => { if (of === "task") await tasks.deleteTask(id); else if (of === "event") await events().deleteEvent(id); else if (of === "note") await s.kept.notes.deleteNote(id); else await s.waiting()?.remove(id); },
    put: async (of, id, data) => !!(of === "task" ? await tasks.recreateFrom(data as never, id) : await events().recreateFrom(data as unknown as EventData, id)),
    fields: (of, id, data) => (of === "task" ? tasks.putBack(id, data) : of === "note" ? s.kept.notes.putBack(id, data) : events().putBack(id, data)),
    edit: async (of, id, set) => {
      const ok = async (write: Promise<boolean | void>) => ({ ok: (await write) !== false, changed: true });
      const same = { ok: true, changed: false }, no = { ok: false, changed: false }, today = s.today();
      if (of === "note") {
        const notes = s.kept.notes;
        return set.act === "rename" ? ok(notes.editTitle(id, set.to)) : set.act === "area" ? ok(notes.fileUnder(id, set.area)) : set.act === "note" ? ok(notes.addLines(id, [set.add])) : no;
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
          if (set.date) return ok(tasks.moveOccurrence(id, set.from ?? set.date, set.date, set.time));
          return ok(tasks.editReminder(id, { time: set.time, movedTimes: undefined, snoozedTo: undefined, snoozeDate: undefined }));
        }
        case "snooze": return t.reminder ? ok(tasks.snoozeReminder(id, set.to, today)) : no;
        case "pause": return t.reminder ? (!!t.reminder.paused === set.paused ? same : ok(tasks.pauseReminder(id, set.paused))) : no;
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
        case "person": { const p = await k.people?.get(id); if (!p || !k.people) return null; await k.people.remove(id); return whole(p.data); }
        case "bill": { const b = await k.ledger?.removeBill(id); return whole(b?.data); }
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
          case "person": if (!k.people) return false; await k.people.create(data as never, id); return true;
          case "bill": if (!k.ledger) return false; await k.ledger.restoreBill({ id, data: data as never }); return true;
          case "strand": if (!k.strands) return false; await k.strands.putBack({ id, data: data as never }); return true;
          case "memory": return !!await k.memory?.file(data as never, id);
        }
        // Back already, on another try or another device.
      } catch (e) { if (isDuplicateKey(e)) return true; throw e; }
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
    moveFrom: async (id, day, to) => {
      const ev = events(), later = await ev.splitFrom(id, day);
      return later && await ev.editTime(later, to.start) && (!to.end || await ev.editEnd(later, to.end)) ? later : null;
    },
    skipDay: (id, day) => events().addExdate(id, day),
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
