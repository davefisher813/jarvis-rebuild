// AN AGENT'S DONE JOB KEEPS ITS UNDO (Build 1, the merged free-reign list, Dec 21: "job cards: who took it, what changed, Undo where
// reversible"; the done test: "a phone refresh shows the same receipt; Undo reverts the record itself"). The toast's Undo is a closure and
// dies with the page, so what Undo needs is written down at settle time, as data, in the request's own record (request_settle's `result`,
// bounded at 4096 characters), and played back here against the same writes the approval used. Nothing in this file decides anything: it is
// handed the writes by the hook (useChatTools), and it only ever puts back what the approved change itself changed.
//
// Every operation an agent may ask today is reversible: an added task is removed, a saved decision is removed, a changed task gets back the
// fields that change touched, as they were just before. An undo that cannot be written down (too large to store) is not offered at all:
// a card never shows an Undo it could not keep.

import type { TaskData } from "../../notes/types";
import type { WriteDeps } from "./execute";
import type { Priority, ProposalContent } from "./proposals";

type Kept = Pick<TaskData, "text" | "priority" | "due" | "slips" | "moved" | "done" | "lastDone" | "runLen" | "bestRun" | "doneCount" | "lastCounted">;
export type JobUndo =
  | { kind: "delete_task"; id: string }
  | { kind: "remove_decision"; id: string }
  | { kind: "restore_task"; id: string; fields: Array<"text" | "priority" | "due" | "done">; before: Partial<Kept> };

/** The room an Undo may take in the settled record: the receipt and the bound's margin come first. */
export const UNDO_ROOM = 3000;

const KEPT = ["text", "priority", "due", "slips", "moved", "done", "lastDone", "runLen", "bestRun", "doneCount", "lastCounted"] as const;

/** What Undo will need, from what was approved, the ids it made and the task as it was just before. Null when it cannot be kept. */
export function undoSpec(c: ProposalContent, made: Array<{ kind: string; id: string }>, before: TaskData | null): JobUndo | null {
  let spec: JobUndo | null = null;
  if (c.kind === "create_task" && made[0]?.kind === "task") spec = { kind: "delete_task", id: made[0].id };
  else if (c.kind === "capture_decision" && made[0]?.kind === "decision") spec = { kind: "remove_decision", id: made[0].id };
  else if (c.kind === "update_task" && before) {
    const fields = (["text", "priority", "due", "done"] as const).filter((k) => (c.change as Record<string, unknown>)[k] !== undefined);
    const kept: Partial<Kept> = {};
    for (const k of KEPT) if (before[k] !== undefined) (kept as Record<string, unknown>)[k] = before[k];
    if (fields.length) spec = { kind: "restore_task", id: c.taskId, fields, before: kept };
  }
  return spec && JSON.stringify(spec).length <= UNDO_ROOM ? spec : null;
}

/** A stored Undo, read back from the record: anything that is not exactly one of the three shapes is no Undo. */
export function readUndo(v: unknown): JobUndo | null {
  if (!v || typeof v !== "object") return null;
  const u = v as Record<string, unknown>;
  if (typeof u.id !== "string" || !u.id) return null;
  if (u.kind === "delete_task" || u.kind === "remove_decision") return { kind: u.kind, id: u.id };
  if (u.kind === "restore_task" && Array.isArray(u.fields) && u.fields.length > 0 && u.fields.every((f) => ["text", "priority", "due", "done"].includes(f as string))
    && u.before && typeof u.before === "object") return { kind: "restore_task", id: u.id, fields: u.fields as JobUndo extends { fields: infer F } ? F : never, before: u.before as Partial<Kept> };
  return null;
}

/** Put it back. Throws when a step could not be written, so the screen's standard failure toast speaks and the request stays done. */
export async function playUndo(u: JobUndo, deps: WriteDeps): Promise<void> {
  if (u.kind === "delete_task") return deps.deleteTask(u.id);
  if (u.kind === "remove_decision") return deps.removeDecision(u.id);
  const b = u.before;
  const steps: Array<() => Promise<boolean>> = [];
  if (u.fields.includes("done")) steps.push(() => deps.restoreCompletion(u.id, b as TaskData));
  if (u.fields.includes("due")) steps.push(() => deps.restoreMove ? deps.restoreMove(u.id, b as TaskData) : deps.setDue(u.id, b.due ?? null));
  if (u.fields.includes("priority")) steps.push(() => deps.setPriority(u.id, (b.priority ?? null) as Priority | null));
  if (u.fields.includes("text") && typeof b.text === "string") { const text = b.text; steps.push(() => deps.editText(u.id, text)); }
  for (const s of steps) if (!await s()) throw new Error("undo incomplete");
}
