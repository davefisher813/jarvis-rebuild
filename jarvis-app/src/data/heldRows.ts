import type { QueuedOp } from "@core";

// WHICH ROWS ARE STILL ON THE PHONE (M096 "Show pending beside each change > Retry"; fine:48; Dave, 22 December 2026). The Store says how
// many writes are held, never which. Its queue is handed whole to the persistence seam every time it changes (data/store.ts), so the ids are
// read there. A create and an edit both leave a row on the screen; a delete leaves none to mark.
let ids: ReadonlySet<string> = new Set();
const subs = new Set<() => void>();

export function publishHeld(queue: readonly QueuedOp[]): void {
  const next = new Set(queue.filter((op) => op.op !== "delete").map((op) => op.id));
  // Set-asides save as a single replacement array. Only the latest array
  // survives replay, so retry the profile write from each of its visible rows.
  const current = new Map<string, unknown>();
  for (const op of queue) {
    if (op.op === "delete") { current.delete(op.id); continue; }
    const patch = op.op === "create" ? op.data : op.patch;
    if ("envelopes" in patch) current.set(op.id, patch.envelopes);
  }
  for (const rows of current.values()) if (Array.isArray(rows)) {
    for (const row of rows) if (typeof row?.id === "string") next.add("envelope:" + row.id);
  }
  if (next.size === ids.size && [...next].every((id) => ids.has(id))) return;
  ids = next;
  for (const fn of subs) fn();
}
export const isHeld = (id: string): boolean => ids.has(id);
export function subscribeHeld(fn: () => void): () => void {
  subs.add(fn);
  return () => { subs.delete(fn); };
}
