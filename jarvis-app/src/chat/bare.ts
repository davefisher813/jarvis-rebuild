// THE BARE RECORD (R1, his pick "Keep minimal receipts", 18 December 2026): when a chat or a message that changed something is deleted, his words go and
// so does the way back; what kind of thing was done, when, and whether it was taken back stays. Pure.
import { actOf, askOf, didThings } from "./ask";
import { deletedNoun } from "./tools/changes";
import type { ProposalContent } from "./tools/proposals";
import type { ChatMessageData } from "./types";

type Operation = NonNullable<NonNullable<ChatMessageData["provenance"]>["operation"]>;
const SAVED: Record<string, string> = { task: "Task Added", event: "Event Added", note: "Note Added", person: "Contact Added", decision: "Decision Saved", expense: "Expense Added", bill: "Bill Added", fact: "Something Remembered" };
/** What kind of thing it was, and nothing of what it said. */
function kindOf(c: ProposalContent | null): string {
  switch (c?.kind) {
    case "create_task": return "Task Added";
    case "update_task": case "correct": return "Task Changed";
    case "delete_tasks": return `${deletedNoun(c)} Deleted`;
    case "save": return c.plan.length === 1 ? SAVED[c.plan[0]!.kind] ?? "Change Saved" : `${c.plan.length} Things Saved`;
    case "move_event": return "Event Moved";
    case "cancel_events": return "Event Cancelled";
    case "draft_message": return "Message Prepared";
    case "edit": return c.of === "task" ? "Task Changed" : c.of === "event" ? "Event Changed" : "Change Saved";
    default: return "Change Saved";
  }
}
/** The record that stands in for this line once it is gone. Null: it changed nothing, and nothing is kept. */
export function bareOf(id: string, d: ChatMessageData): { text: string; operation: Operation } | null {
  if (d.receipt) return null;
  const a = askOf({ id, data: d }), op = d.provenance?.kind === "action" ? d.provenance.operation : undefined;
  if (a) return didThings({ id, data: d }) ? { text: kindOf(actOf(a.act)), operation: { id, tool: a.tool ?? "own", state: a.state === "undone" ? "undone" : "saved" } } : null;
  return op ? { text: op.tool === "create_task" ? "Task Added" : op.tool === "update_task" ? "Task Changed" : "Change Saved", operation: op } : null;
}
