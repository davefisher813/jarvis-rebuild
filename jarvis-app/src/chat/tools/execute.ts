// MAKING THE CHANGE (chat box order, 2026-10-24). This is the only place a proposal becomes a write, and it is reached from exactly one
// place: the person's tap on the card, through ProposalStore.approve (proposals.ts), which has already checked the proposal is open, inside
// its five minutes, and bound to the content the card showed. Nothing the model says reaches this file: it never receives a proposal, only
// a note that one is waiting.
//
// What it returns is the dispatcher's own account of what happened, and the thread draws its receipt from that and from nothing else
// (law 3: "action claims render ONLY from dispatcher states, never from the model's words"). Every write brings its own Undo, built from the
// record as it was just before, so Undo puts back what was there and not what the card guessed.
//
// The record is looked at once more before it is touched. A card is a promise about a task as the person saw it; if the task has changed since
// (edited, finished, deleted somewhere else) the change is not made, and the person is told, instead of a stale card overwriting something new.
//
// The three writes the model may propose are made here. What the app reads from his own words (changes.ts) is made by carryOut.ts, which only
// this file calls: one road to a write, whoever asked.
//
// HONESTY ABOUT WHAT WAS DONE. A write the service refuses (it answers false), or that did nothing, is not a success and gets no receipt. A
// change that fails part-way is put back step by step, and if a step cannot be put back the person is told it was saved in part, never that
// nothing changed. An Undo that cannot put a step back says so too (it throws, and the screen's standard failure toast speaks).

import { isDuplicateKey } from "@core";
import { eligible } from "./freedom";
import type { TaskData } from "../../notes/types";
import { titleCase } from "../../shared/casing";
import { weekdayShortDate } from "../../shared/dateFormat";
import type { RecordRef } from "./dispatcher";
import { carryOut, taught, type OwnWrites } from "./carryOut";
import { isAppChange, type AppChange } from "./changes";
import { LINE_UNDO_ROOM, undoSpec, type JobUndo } from "./jobUndo";
import { fingerprint } from "./undoSteps";
import { plain, type Priority, type ProposalContent } from "./proposals";

/** The writes a proposal may make, and the reads that check the record first. Handed in by the hook; nothing else reaches the services. */
export interface WriteDeps {
  task(id: string): Promise<TaskData | null>;
  createTask(text: string, opts: { due?: string; priority?: Priority; personId?: string; agentRequest?: string; id?: string }): Promise<string | null>;
  deleteTask(id: string): Promise<void>;
  restoreMove?(id: string, before: TaskData): Promise<boolean>;
  setDue(id: string, due: string | null): Promise<boolean>;
  /** `changed` is false when nothing was written (a repeating task already ticked off today); `rolled` when it moved to `nextDue` instead of finishing. */
  completeTask(id: string): Promise<{ ok: boolean; rolled: boolean; changed: boolean; nextDue?: string }>;
  restoreCompletion(id: string, before: TaskData): Promise<boolean>;
  editText(id: string, text: string): Promise<boolean>;
  setPriority(id: string, priority: Priority | null): Promise<boolean>;
  createDecision(d: { decision: string; why?: string; ruledOut?: string; id?: string; from?: string; /** The one this takes the place of. */ replaces?: string }): Promise<string | null>;
  removeDecision(id: string): Promise<void>;
  /** The writes behind the app's own changes. Absent where only the three above are in play (the AI Hub). */
  own?: OwnWrites;
}

export type Executed =
  | {
      ok: true;
      /** The thread's receipt line, from what was done. */
      receipt: string;
      /** The toast's words, with Undo. */
      toast: string;
      refs: RecordRef[];
      undo: () => Promise<void>;
      before?: TaskData;
      /** The same Undo as data, for the line in the conversation (jobUndo.ts). Absent when there is nothing to put back. */
      kept?: JobUndo;
      /** What the line says once it is undone. */
      back?: string;
      /** What of it could not be done, exactly, so trying again does only that. */
      rest?: AppChange;
      /** The saved rows for follow-up actions on this receipt, excluding failed writes. */
      written?: Extract<AppChange, { kind: "save" }>["plan"];
      /** A write returned an id but the record could not be read back. */
      unverified?: true;
    }
  | { ok: false; message: string };

const failed = (message: string): Executed => ({ ok: false, message });

/** A step that did not land, ending the change. `said` is what the person is told when everything before it was put back cleanly. */
class StepStopped extends Error {
  constructor(readonly said = "That change could not be saved · Nothing was changed") { super("step stopped"); }
}

/** Put steps back, last first, every one of them even if one will not go. True when any step could not be put back. */
async function putBack(steps: readonly (() => Promise<unknown>)[]): Promise<boolean> {
  let missed = false;
  for (const undo of steps) {
    try { if ((await undo()) === false) missed = true; } catch { missed = true; }
  }
  return missed;
}

export async function executeProposal(c: ProposalContent, deps: WriteDeps, free?: () => boolean): Promise<Executed> {
  try {
    if (free && (!free() || (c.kind !== "update_task" && !eligible(c, null)))) return failed("Review required");
    if (isAppChange(c)) return deps.own ? await carryOut(c, deps.own) : failed("That cannot be done from here · Nothing was changed");
    // Our own id is there already: an earlier try landed and its answer was lost. That is this very thing, made.
    const once = async (id: string | undefined, make: () => Promise<string | null>): Promise<string | null> => {
      try { return await make(); } catch (e) { if (id && isDuplicateKey(e)) return id; throw e; }
    };
    switch (c.kind) {
      case "create_task": {
        const id = await once(c.id, () => deps.createTask(c.text, { ...(c.due ? { due: c.due } : {}), ...(c.priority ? { priority: c.priority } : {}), ...(c.personId ? { personId: c.personId } : {}), ...(c.origin ? { agentRequest: c.origin.agentRequest } : {}), ...(c.id ? { id: c.id } : {}) }));
        if (!id) return failed("That task could not be saved · Nothing was added");
        const saved = await deps.task(id).catch(() => null), title = plain(saved?.text ?? c.text);
        const made: Extract<Executed, { ok: true }> = {
          ok: true, ...(!saved ? { unverified: true as const } : {}),
          // What was put on it stands on its receipt, as it does on every other one, from the record as it was saved: a day nobody was shown is a day nobody can put right.
          receipt: [`Added: ${title}`, ...onIt(saved ?? { due: c.due, priority: c.priority }), ...(c.personName && (!saved || saved.personId === c.personId) ? [`About ${plain(c.personName)}`] : [])].join("\n"),
          toast: "Task added",
          refs: [{ kind: "task", id, label: title }],
          undo: () => deps.deleteTask(id),
          kept: { kind: "delete_task", id },
          back: `Undone · Added: ${title}`,
        };
        return c.learn && deps.own ? await taught(c.learn, made, deps.own) : made;
      }

      case "update_task": {
        const now = await deps.task(c.taskId);
        if (free && (!free() || !eligible(c, now))) return failed("Review required");
        if (!now) return failed("That task is gone · Nothing was changed");
        if (now.done) return failed("That task is already done · Nothing was changed");
        if (now.bill || now.reminder) return failed("That one is changed somewhere else · Nothing was changed");
        // The record must still be what the card was drawn from.
        if (now.text !== c.basis.text || (now.due ?? null) !== c.basis.due || (now.priority ?? null) !== c.basis.priority) {
          return failed("That task changed since this card was drawn · Nothing was changed");
        }
        const ch = c.change;
        // Each step is recorded as it lands, with the way to put it back, so a failure part-way undoes what did land.
        const landed: (() => Promise<unknown>)[] = [];
        const land = (ok: boolean, undo: () => Promise<unknown>) => { if (!ok) throw new StepStopped(); landed.unshift(undo); };
        let ticked: { rolled: boolean; nextDue?: string } | null = null;
        try {
          if (ch.text !== undefined) land(await deps.editText(c.taskId, ch.text), () => deps.editText(c.taskId, now.text));
          if (ch.priority !== undefined) land(await deps.setPriority(c.taskId, ch.priority), () => deps.setPriority(c.taskId, (now.priority ?? null) as Priority | null));
          if (ch.due !== undefined) land(await deps.setDue(c.taskId, ch.due), () => deps.restoreMove ? deps.restoreMove(c.taskId, now) : deps.setDue(c.taskId, now.due ?? null));
          if (ch.done) {
            const r = await deps.completeTask(c.taskId);
            // Nothing written is not a tick: no receipt for it.
            land(r.ok && r.changed, () => deps.restoreCompletion(c.taskId, now));
            ticked = { rolled: r.rolled, ...(r.nextDue ? { nextDue: r.nextDue } : {}) };
            // The card promised a next date. A different one (the day turned over since) is not what was shown, so it is put back.
            if (c.rollsTo && r.nextDue !== c.rollsTo) throw new StepStopped("That repeating task's next date is not the one this card showed · Nothing was changed");
          }
        } catch (e) {
          const missed = await putBack(landed);
          return failed(missed
            ? "That change was only saved in part · Check the task"
            : e instanceof StepStopped ? e.said : "That change could not be saved · Nothing was changed");
        }
        const saved = await deps.task(c.taskId).catch(() => null);
        const title = plain(saved?.text ?? ch.text ?? now.text);
        const refs = [{ kind: "task", id: c.taskId, label: title }];
        const kept = undoSpec(c, refs, now, LINE_UNDO_ROOM), v = await fingerprint(saved);
        const receipt = receiptFor(c, ticked, title, saved);
        return {
          ok: true,
          ...(free ? { before: now } : {}),
          ...(kept ? { kept: kept.kind === "restore_task" && v ? { ...kept, v } : kept } : {}),
          back: `Undone · ${receipt}`, receipt, ...(!saved ? { unverified: true as const } : {}),
          toast: ticked?.rolled ? "Ticked off for today" : ch.done ? "Task completed" : ch.due !== undefined ? "Task moved" : "Task changed",
          refs,
          undo: async () => { if (await putBack(landed)) throw new Error("undo incomplete"); },
        };
      }

      case "capture_decision": {
        const id = await once(c.id, () => deps.createDecision({ decision: c.decision, ...(c.why ? { why: c.why } : {}), ...(c.ruledOut ? { ruledOut: c.ruledOut } : {}), ...(c.id ? { id: c.id } : {}), ...(c.from ? { from: c.from } : {}), ...(c.replaces ? { replaces: c.replaces.id } : {}) }));
        if (!id) return failed("That decision could not be saved · Nothing was added");
        return {
          ok: true,
          receipt: `Saved decision · ${c.decision}${c.replaces ? `\nTakes the Place of · ${c.replaces.text}` : ""}`,
          toast: "Saved decision",
          refs: [{ kind: "decision", id, label: c.decision }],
          undo: () => deps.removeDecision(id),
          kept: { kind: "remove_decision", id },
          back: `Undone · Saved decision · ${c.decision}`,
        };
      }
    }
  } catch {
    return failed("Couldn't Save · Check Your Connection");
  }
}

/** The day and the priority a new task has, each on a line of its own. */
const onIt = (t: { due?: string | null; priority?: string | null }): string[] => [...(t.due ? [`Due ${weekdayShortDate(t.due)}`] : []), ...(t.priority ? [`${titleCase(t.priority)} Priority`] : [])];
/** The thread's line for an update, from the change that was made. */
function receiptFor(c: Extract<ProposalContent, { kind: "update_task" }>, ticked: { rolled: boolean; nextDue?: string } | null, title: string, saved: TaskData | null): string {
  const ch = c.change;
  const keys = Object.keys(ch).filter((k) => (ch as Record<string, unknown>)[k] !== undefined);
  // A repeating task is done for today and moves on; the line says that, with the date it actually moved to.
  if (keys.length === 1 && ch.done && ticked?.rolled) return `Done for today: ${title}${ticked.nextDue ? ` · Next ${weekdayShortDate(ticked.nextDue)}` : ""}`;
  if (keys.length === 1 && ch.done) return `Done: ${title}`;
  if (keys.length === 1 && ch.due !== undefined) {
    const due = saved ? saved.due : ch.due;
    return due ? `Moved to ${weekdayShortDate(due)}: ${title}` : `Cleared the date: ${title}`;
  }
  if (keys.length === 1 && ch.text !== undefined) return `Renamed: ${title}`;
  // "Changed: Book the Hotel" said nothing of what was changed. What it says is what the record holds now.
  const is = saved ?? { due: ch.due ?? undefined, priority: ch.priority ?? undefined };
  const says = [...(ch.priority !== undefined ? [is.priority ? `${titleCase(is.priority)} Priority` : "No Priority"] : []), ...(ch.done ? ["Done"] : []), ...(ch.due !== undefined ? [is.due ? `Due ${weekdayShortDate(is.due)}` : "No Due Date"] : [])];
  return `Changed: ${title}${says.length ? ` · ${says.join(" · ")}` : ""}`;
}
