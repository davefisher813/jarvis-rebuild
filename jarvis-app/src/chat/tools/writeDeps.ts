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
import type { OwnWrites } from "./carryOut";
import type { WriteDeps } from "./execute";

/** What `own` is made from: the services a capture already writes to, his training, and what he is waiting on. */
export interface OwnServices {
  schedule: ScheduleService;
  /** Smart Paste's own dependencies: the same writes, the same rules. Asked for at each save, so his areas and people are today's. */
  paste: () => Promise<PasteDeps>;
  today: () => string;
  gym: () => GymService | null;
  waiting: () => WaitingService | null;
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
    read: async (of, id) => (of === "task" ? tasks.task(id) : of === "event" ? events().event(id) : (await s.waiting()?.get(id))?.data ?? null),
    // Only what the app reads back today: the rest are taken back by their own rules (undoSaved).
    readSaved: async (e) => (e.kind === "event" ? events().event(e.id) : e.kind === "task" && !e.bill && !e.expense ? tasks.task(e.id) : undefined),
    save: async (p) => {
      const saved: SavedEntity[] = [];
      let full = false, note: string | undefined;
      const r = await writePlanned(p, { ...await s.paste(), onFactRefused: () => { full = true; }, onBillNote: (m) => { note = m; } }, saved);
      return { saved: r === "saved" ? saved : [], ...(full ? { full: true as const } : {}), ...(note ? { note } : {}) };
    },
    unsave: async (e) => undoSaved(e, await s.paste()),
    drop: async (of, id) => { if (of === "task") await tasks.deleteTask(id); else if (of === "event") await events().deleteEvent(id); else await s.waiting()?.remove(id); },
    put: async (of, id, data) => !!(of === "task" ? await tasks.recreateFrom(data as never, id) : await events().recreateFrom(data as unknown as EventData, id)),
    fields: (of, id, data) => (of === "task" ? tasks.putBack(id, data) : events().putBack(id, data)),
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
    track: async (c) => {
      if (c.side === "owe") return once(c.id, () => tasks.createTask(c.what, { ...(c.due ? { due: c.due } : {}), ...(c.personId ? { personId: c.personId } : { owedTo: c.who }) }, ...(c.id ? [c.id] as const : [])));
      const svc = s.waiting();
      if (!svc) return null;
      return once(c.id, () => svc.create({ title: c.title, waitingFor: c.what, counterpartyDisplay: c.who, ...(c.personId ? { contactId: c.personId } : {}), status: "open", startedAt: c.at,
        ...(c.said ? { said: c.said } : {}), ...(c.due ? { dueOn: c.due, followUpOn: c.due } : {}), ...(c.watch ? {} : { zone: Intl.DateTimeFormat().resolvedOptions().timeZone }) }, c.id));
    },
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
