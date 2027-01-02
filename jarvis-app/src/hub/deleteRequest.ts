// AN ASSISTANT'S DELETE REQUEST, READ AND CARRIED OUT (migration 0121, 2 January 2027). The order: "build the agent delete path so the 4
// approved HAiGEN junk items can be cleaned out (Dave approved 'Clean it out' on Dec 30)."
//
// His law did not move: delete is never a free power and always a card. An assistant asks, naming each record by id, kind and the name it
// saw; the Hub draws ONE card naming every record; only his tap deletes, and it deletes the way his own pages do: a task or a reminder
// through TasksService.deleteTask (the one store keeps its 30 day copy in the Trash, data/trash.ts), a note through NotesService.trashNote
// (Recently Deleted, the same 30 days). Nothing here is called from anywhere but the card's own button.
//
// A NAME IS CHECKED, NEVER GUESSED. Each record is read once for the card and once more at the tap. One that is already gone, whose name
// is no longer the one the assistant saw, or that is not the kind it was called (a reminder named as a task, a bill) is skipped and said
// so. Nothing else is deleted in its place, and a record that could not be read is left alone: no signal is not gone.
//
// UNDO. What was deleted is put back under its own id: a note is taken out of Recently Deleted, a task or a reminder is made again from
// the record as it was (held here while the page is open, read from the Trash after a refresh). The ids ride in the request's own settled
// record, so the Room's Done card keeps the same Undo on another device.

import type { NoteData, TaskData } from "../notes/types";
import type { TrashEntry } from "../data/trash";
import { TRASH_DAYS } from "../data/trash";
import { titleCase } from "../shared/casing";

export const DELETE_OPERATION = "record.delete";
export const DELETE_KINDS = ["task", "reminder", "note"] as const;
export type DeleteKind = (typeof DELETE_KINDS)[number];
export interface DeleteItem { id: string; kind: DeleteKind; title: string }
export interface DeletePayload { items: DeleteItem[]; reason: string }
/** The gateway's and the database's own limits (protocol.ts DELETE_LIMITS, 0121). */
const MAX_ITEMS = 20, MAX_TITLE = 200;

/** The services a delete is read and made through: the pages' own. */
export interface DeleteDeps {
  tasks: { task(id: string): Promise<TaskData | null>; deleteTask(id: string): Promise<void>; recreateFrom(t: TaskData, id?: string): Promise<string | null> };
  notes: { note(id: string): Promise<NoteData | null>; trashNote(id: string): Promise<boolean>; untrashNote(id: string): Promise<boolean> };
  /** The Trash, for an Undo after the page was closed. */
  trash?: { list(): Promise<TrashEntry[]> } | null;
}

const isKind = (k: unknown): k is DeleteKind => (DELETE_KINDS as readonly unknown[]).includes(k);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The stored payload, or null when it is not exactly named records and a reason: a card is never drawn from a shape it does not know. */
export function readDeletePayload(payload: unknown): DeletePayload | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const p = payload as { items?: unknown; reason?: unknown };
  if (Object.keys(p).some((k) => k !== "items" && k !== "reason")) return null;
  if (typeof p.reason !== "string" || !p.reason.trim() || !Array.isArray(p.items) || p.items.length < 1 || p.items.length > MAX_ITEMS) return null;
  const items: DeleteItem[] = [];
  for (const raw of p.items as unknown[]) {
    const i = raw as { id?: unknown; kind?: unknown; title?: unknown } | null;
    if (!i || typeof i !== "object" || Object.keys(i).some((k) => k !== "id" && k !== "kind" && k !== "title")) return null;
    if (typeof i.id !== "string" || !UUID.test(i.id) || !isKind(i.kind) || typeof i.title !== "string" || !i.title.trim() || i.title.length > MAX_TITLE) return null;
    items.push({ id: i.id, kind: i.kind, title: i.title });
  }
  if (new Set(items.map((i) => i.id.toLowerCase())).size !== items.length) return null;
  return { items, reason: p.reason.trim() };
}

export const isDeleteRequest = (r: { operation: string }): boolean => r.operation === DELETE_OPERATION;

/** Where a named record stands now. `unread` is a record that could not be looked up: it is left alone, never called gone. */
export type LineState = "there" | "gone" | "changed" | "unread";
export interface DeleteLine extends DeleteItem { state: LineState }

/** A name as it is compared: its spaces evened out, and no longer than an assistant could have sent it. */
const named = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE).trim();
const sameName = (now: string, saw: string): boolean => named(now) === named(saw);

type Seen = { state: "there"; task?: TaskData } | { state: Exclude<LineState, "there"> };
async function look(i: DeleteItem, deps: DeleteDeps): Promise<Seen> {
  try {
    if (i.kind === "note") {
      const n = await deps.notes.note(i.id);
      // A note already in Recently Deleted is already gone: it is not deleted a second time, and its 30 days are not started again.
      if (!n || n.deletedAt) return { state: "gone" };
      return sameName(n.title ?? "", i.title) ? { state: "there" } : { state: "changed" };
    }
    const t = await deps.tasks.task(i.id);
    if (!t) return { state: "gone" };
    // A bill is money, and a reminder is not a task: what the card would name is not what this record is.
    if (t.bill || !!t.reminder !== (i.kind === "reminder")) return { state: "changed" };
    return sameName(t.text ?? "", i.title) ? { state: "there", task: t } : { state: "changed" };
  } catch {
    return { state: "unread" };
  }
}

/** The card's lines: every record the assistant named, each with where it stands now. Nothing is changed. */
export async function readDeleteCard(p: DeletePayload, deps: DeleteDeps): Promise<DeleteLine[]> {
  const out: DeleteLine[] = [];
  for (const i of p.items) out.push({ ...i, state: (await look(i, deps)).state });
  return out;
}

const things = (n: number): string => (n === 1 ? "Thing" : "Things");
export const DELETE_WORDS = {
  /** The card's name: the count the assistant asked for. */
  title: (n: number) => `Delete ${n} ${things(n)}?`,
  /** The button: the count that will really go. Two words, so it stays on one line beside Not Now at 375. */
  act: (n: number) => `Delete ${n}`,
  asked: (by: string) => titleCase(`Asked by ${by}`),
  why: (w: string) => `Why: ${titleCase(w)}`,
  notNow: "Not Now",
  working: "Deleting…",
  keeps: `They Wait in the Trash for ${TRASH_DAYS} Days · You Can Undo Right After`,
  none: "Nothing Here Can Be Deleted · Say Not Now to Clear It",
  bad: "This Ask Cannot Be Read · Nothing Can Be Deleted",
  unreached: "Couldn’t Reach Your Records · Nothing Was Deleted",
  state: { gone: "Already Gone", changed: "Changed Since It Was Asked", unread: "Could Not Be Read" } as Record<Exclude<LineState, "there">, string>,
  kind: { task: "Task", reminder: "Reminder", note: "Note" } as Record<DeleteKind, string>,
  undone: (n: number) => `${n} Restored`,
  notUndone: (back: number, left: number) => `${back} Restored · ${left} Could Not Be Restored`,
  /** The Room's cards. */
  ask: (n: number) => `Delete ${n} ${things(n)}`,
  past: (n: number) => `Deleted ${n} ${things(n)}`,
  review: "Review",
  op: "Delete Things",
} as const;

export type SkipWhy = "gone" | "changed" | "unread" | "failed";
export interface Counts { deleted: number; gone: number; changed: number; unread: number; failed: number }

/** What happened, as two fragments: "3 Deleted · 1 Already Gone", "4 Deleted", "Nothing Deleted · 2 Changed". */
export function deleteReceipt(c: Counts): string {
  const first = c.deleted > 0 ? `${c.deleted} Deleted` : "Nothing Deleted";
  const left = c.gone + c.changed + c.unread + c.failed;
  if (left === 0) return first;
  const one = c.gone === left ? "Already Gone" : c.changed === left ? "Changed" : c.unread + c.failed === left ? "Not Deleted" : "Left Alone";
  return `${first} · ${left} ${one}`;
}

/** What Undo needs, as data, in the request's own settled record (0076's `result`, 4096 characters): ids and kinds, never a word of his. */
export interface DeleteUndo { kind: "undelete"; items: { id: string; kind: DeleteKind }[] }
export function readDeleteUndo(v: unknown): DeleteUndo | null {
  const u = v as { kind?: unknown; items?: unknown } | null;
  if (!u || typeof u !== "object" || u.kind !== "undelete" || !Array.isArray(u.items) || u.items.length < 1 || u.items.length > MAX_ITEMS) return null;
  const items: DeleteUndo["items"] = [];
  for (const raw of u.items as unknown[]) {
    const i = raw as { id?: unknown; kind?: unknown } | null;
    if (!i || typeof i.id !== "string" || !UUID.test(i.id) || !isKind(i.kind)) return null;
    items.push({ id: i.id, kind: i.kind });
  }
  return { kind: "undelete", items };
}

export interface UndoDone { back: number; left: number }
/** Puts back what a delete request deleted, each under its own id. A record that is already back counts as back; one whose copy is gone
 *  (past its 30 days, or deleted for good by him) cannot be, and is counted as left. `held` is the records as they were, while the page
 *  that deleted them is still open. */
export async function playDeleteUndo(u: DeleteUndo, deps: DeleteDeps, held?: ReadonlyMap<string, TaskData>): Promise<UndoDone> {
  let back = 0, left = 0, trash: TrashEntry[] | null = null;
  for (const i of u.items) {
    try {
      if (i.kind === "note") { if (await deps.notes.untrashNote(i.id)) back++; else left++; continue; }
      if (await deps.tasks.task(i.id)) { back++; continue; }
      let was = held?.get(i.id) ?? null;
      if (!was && deps.trash) {
        trash ??= await deps.trash.list();
        const kept = trash.find((e) => e.id === i.id && e.entityType === "task");
        was = kept ? (kept.data as unknown as TaskData) : null;
      }
      if (was && (await deps.tasks.recreateFrom(was, i.id))) back++; else left++;
    } catch { left++; }
  }
  return { back, left };
}

export interface DeleteDone {
  /** done: at least one record went to the Trash. changed: every record was gone or no longer what was asked. failed: nothing could be read or written. */
  outcome: "done" | "changed" | "failed";
  counts: Counts;
  receipt: string;
  /** For the server's record when done: the receipt, what Undo needs, and which records were left and why. */
  result: { receipt: string; undo?: DeleteUndo; skipped: { id: string; why: SkipWhy }[] };
  /** His Undo, while this page is open. */
  undo: () => Promise<UndoDone>;
}

/** HIS TAP. Called after the server has said yes to it (request_decide), and from nowhere else. Each record is read again, and only one
 *  that is still there under the name on the card is deleted, through the page's own delete. */
export async function runDelete(p: DeletePayload, deps: DeleteDeps): Promise<DeleteDone> {
  const counts: Counts = { deleted: 0, gone: 0, changed: 0, unread: 0, failed: 0 };
  const deleted: DeleteUndo["items"] = [];
  const skipped: { id: string; why: SkipWhy }[] = [];
  const held = new Map<string, TaskData>();
  for (const i of p.items) {
    const seen = await look(i, deps);
    if (seen.state !== "there") { counts[seen.state]++; skipped.push({ id: i.id, why: seen.state }); continue; }
    try {
      if (i.kind === "note") { if (!(await deps.notes.trashNote(i.id))) { counts.gone++; skipped.push({ id: i.id, why: "gone" }); continue; } }
      else { if (seen.task) held.set(i.id, seen.task); await deps.tasks.deleteTask(i.id); }
      counts.deleted++; deleted.push({ id: i.id, kind: i.kind });
    } catch {
      held.delete(i.id); counts.failed++; skipped.push({ id: i.id, why: "failed" });
    }
  }
  const receipt = deleteReceipt(counts);
  const undo: DeleteUndo | undefined = deleted.length ? { kind: "undelete", items: deleted } : undefined;
  return {
    outcome: counts.deleted > 0 ? "done" : counts.gone + counts.changed > 0 && counts.unread + counts.failed === 0 ? "changed" : "failed",
    counts, receipt,
    result: { receipt, ...(undo ? { undo } : {}), skipped },
    undo: () => (undo ? playDeleteUndo(undo, deps, held) : Promise.resolve({ back: 0, left: 0 })),
  };
}

/** A DELETE APPROVED AND NEVER SETTLED (the page closed between his tap and the write). The records say what happened; nothing is run
 *  again. Null when they could not be read: it is looked at again later, never guessed. No Undo is written here, because a record that is
 *  gone now may have been gone before his tap; what was deleted still waits in the Trash. */
export async function checkDelete(p: DeletePayload, deps: DeleteDeps): Promise<{ outcome: "done"; result: { receipt: string } } | { outcome: "failed"; error: string } | null> {
  const lines = await readDeleteCard(p, deps);
  if (lines.some((l) => l.state === "unread")) return null;
  const gone = lines.filter((l) => l.state === "gone").length;
  if (gone === 0) return { outcome: "failed", error: "Not made: the page closed first" };
  const left = lines.length - gone;
  return { outcome: "done", result: { receipt: left === 0 ? `${gone} Gone Before the Page Closed` : `${gone} Gone Before the Page Closed · ${left} Left Alone` } };
}

/** The names asked for, for a one-line row: the first, and how many more. */
export function deleteNames(payload: unknown): string {
  const p = readDeletePayload(payload);
  if (!p) return "";
  const first = named(p.items[0]!.title);
  return p.items.length === 1 ? first : `${first} and ${p.items.length - 1} More`;
}
export const deleteCount = (payload: unknown): number => readDeletePayload(payload)?.items.length ?? 0;
