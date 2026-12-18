import type { TaskData } from "../../notes/types";
import type { ProposalContent } from "./proposals";

// Dave, 2026-12-18. The service that resolves the ID is scoped to the current
// owner. Never treat a missing record, an event, or a linked record as inbox.
export function ownInbox(t: TaskData | null): t is TaskData {
  return !!t && t.category === "" && !t.extraCategories?.length && !t.bill &&
    !t.reminder && !t.eventId && !t.projectId && !t.goalId && !t.personId &&
    !t.fromThread && !t.fromNote && !t.recurrence;
}

export function eligible(c: ProposalContent, t: TaskData | null): boolean {
  if (c.kind === "create_task") return !c.personId && !c.personName;
  if (c.kind !== "update_task" || !ownInbox(t) || t.done || c.basis.done) return false;
  if (t.text !== c.basis.text || (t.due ?? null) !== c.basis.due ||
    (t.priority ?? null) !== c.basis.priority) return false;
  const fields = Object.keys(c.change);
  return fields.length === 1 && (fields[0] === "done" && c.change.done === true ||
    fields[0] === "due" && c.change.due !== undefined && c.change.due !== (t.due ?? null));
}
