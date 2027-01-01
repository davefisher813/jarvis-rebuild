import { useEffect, useState } from "react";
import { useOptionalNotes, useOptionalTrash } from "./NotesProvider";
import type { TrashEntry } from "./trash";
import { ENTITY_NOTE, type NoteData, type TaskData } from "../notes/types";
import { onlyAReminder } from "../tasks/reminders";

// HOW MANY OF ONE KIND WAIT IN THE TRASH (E1, the easy-for-users list of 28 December 2026: "Every list ends the same way: Done, and
// Recently Deleted ... each drawn only when it has something"). One read for every list's last line, so no page counts the Trash its own way.
//
// "reminder" is a task that carries a reminder: it is deleted as a task, and its own list asks for it by its own name. A note is not in
// the Trash's store at all: it carries its own deleted date (data/trash.ts), so it is counted from the notes.
export const KIND_REMINDER = "reminder";
const TASK = "task";
/** What a page of Finances deletes: its bills and its accounts. And the Tracker's: its accounts and its subscriptions. */
export const KIND_FINANCES = "finances", KIND_TRACKER = "tracker";

/** Whether a Trash entry is of the kind a list asked for. */
export function ofKind(e: Pick<TrashEntry, "entityType" | "data">, kind: string): boolean {
  if (kind === KIND_REMINDER) return e.entityType === TASK && !!(e.data as { reminder?: unknown }).reminder;
  // The Deleted Tasks count follows All Tasks. Standalone reminders and bills have their own lists.
  if (kind === TASK && e.entityType === TASK) {
    const task = e.data as unknown as TaskData;
    return !task.bill && !onlyAReminder(task);
  }
  // A bill kept as a task (before the ledger) is deleted as one, and Finances asks for it as a bill.
  if (kind === "money_bill") return e.entityType === kind || (e.entityType === TASK && !!(e.data as { bill?: unknown }).bill);
  if (kind === KIND_FINANCES) return e.entityType === "account" || ofKind(e, "money_bill");
  if (kind === KIND_TRACKER) return e.entityType === "money_account" || e.entityType === "money_sub";
  return e.entityType === kind;
}

/** 0: nothing of that kind is deleted. Null: it could not be counted (offline, a read that failed), which is never said as zero. */
export function useDeleted(kind: string | null, stamp?: unknown): number | null {
  const trash = useOptionalTrash(), notes = useOptionalNotes();
  const [n, setN] = useState<number | null>(0);
  useEffect(() => {
    if (!kind) return;
    let live = true;
    const count = kind === ENTITY_NOTE
      ? (notes ? notes.listNotes({ includeDeleted: true }).then((l) => l.filter((i) => (i.data as unknown as NoteData).deletedAt).length) : Promise.resolve(0))
      : (trash ? trash.list().then((l) => l.filter((e) => ofKind(e, kind)).length) : Promise.resolve(0));
    count.then((c) => { if (live) setN(c); }, () => { if (live) setN(null); });
    return () => { live = false; };
  }, [kind, trash, notes, stamp]);
  return kind ? n : 0;
}
