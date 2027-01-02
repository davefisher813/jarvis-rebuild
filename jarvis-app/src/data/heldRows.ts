import type { QueuedOp } from "@core";

// WHICH ROWS ARE STILL ON THE PHONE (M096 "Show pending beside each change > Retry"; fine:48; Dave, 22 December 2026). The Store says how
// many writes are held, never which. Its queue is handed whole to the persistence seam every time it changes (data/store.ts), so the ids are
// read there. A create and an edit both leave a row on the screen; a delete leaves none to mark.
//
// WHAT IS HELD, AS WELL AS WHICH (Dave, 28 December 2026: Pending on set-asides and on the day card's rows). A set-aside and a protected
// block are entries inside one record, so "the record is held" would mark every one of them. The held value of each field is kept too, the
// last one in the order the writes were made, so a reader can set it beside the copy the server last gave (data/heldEntries.ts).
let ids: ReadonlySet<string> = new Set();
let last: readonly QueuedOp[] = [];
let fields: ReadonlyMap<string, ReadonlyMap<string, unknown>> = new Map();
let created: ReadonlyMap<string, string> = new Map();
let version = 0;
const subs = new Set<() => void>();

export function publishHeld(queue: readonly QueuedOp[]): void {
  // The Store never changes a queued write in place: a queue that differs holds a different write somewhere.
  if (queue.length === last.length && queue.every((op, i) => op === last[i])) return;
  last = [...queue];
  const gone = new Set<string>(), nextFields = new Map<string, Map<string, unknown>>(), nextCreated = new Map<string, string>();
  for (const op of queue) {
    if (op.op === "delete") { gone.add(op.id); nextFields.delete(op.id); nextCreated.delete(op.id); continue; }
    gone.delete(op.id);
    if (op.op === "create") nextCreated.set(op.id, op.entityType);
    const of = nextFields.get(op.id) ?? new Map<string, unknown>();
    for (const [k, v] of Object.entries(op.op === "create" ? op.data : op.patch)) of.set(k, v);
    nextFields.set(op.id, of);
  }
  ids = new Set(queue.filter((op) => op.op !== "delete").map((op) => op.id));
  fields = nextFields;
  created = nextCreated;
  version++;
  for (const fn of subs) fn();
}
export const isHeld = (id: string): boolean => ids.has(id);
export function subscribeHeld(fn: () => void): () => void {
  subs.add(fn);
  return () => { subs.delete(fn); };
}

/** Moves every time what is held changes: what a reader may keep an answer against. */
export const heldVersion = (): number => version;
/** Every held record that carries this field, with the last value held for it. */
export function heldWith(key: string): { id: string; value: unknown }[] {
  const out: { id: string; value: unknown }[] = [];
  for (const [id, of] of fields) if (of.has(key)) out.push({ id, value: of.get(key) });
  return out;
}
/** The kind of a record that was made on this phone and has not reached the server, or null for one the server has. */
export const heldCreateKind = (id: string): string | null => created.get(id) ?? null;
