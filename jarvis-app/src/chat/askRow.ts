// A WAITING CARD AS ONE LINE (Dave's order, 26 December 2026: unanswered ones "collapse to compact rows and also live in Needs You without
// duplicating the record"). The row in the conversation and the line in Needs You are the same record, so what they say is worked out once, here.
// Pure.
import type { RowKind } from "../shared/anatomy";
import { actOf, type Ask } from "./ask";
import type { IdeaKind } from "./ideas";
import { subjectOf, type ProposalContent } from "./tools/proposals";
import type { DeletedOf } from "./tools/changes";
import type { EditOf } from "./tools/edits";
import { slotWords } from "./eventChange";

const OF: Record<EditOf | DeletedOf, RowKind> = { task: "task", event: "event", note: "note", project: "project", goal: "goal", person: "person", waiting: "person", bill: "money", expense: "money", strand: "insight", memory: "insight" };
const IDEA_OF: Record<Exclude<IdeaKind, "raised">, RowKind> = { clash: "event", bill: "money", follow: "person", late: "task", moved: "task", birthday: "person" };

/** The kind of thing it is about, for its icon. */
export function kindOfAsk(a: Ask): RowKind {
  // What an assistant flagged is about one kind of thing of his, and wears that thing's icon.
  if (a.idea) return a.idea.kind !== "raised" ? IDEA_OF[a.idea.kind] : a.about?.kind === "waiting" ? "person" : a.about?.kind === "reminder" || a.about?.kind === "event" ? a.about.kind : "task";
  const c = actOf(a.act);
  // A choice is about what its ways lead to, where they lead to one kind of thing: "What Time?" about a dentist is about an event.
  if (!c && a.options?.length) { const led = new Set(a.options.flatMap((o) => { const x = actOf(o.act); return x ? [kindOf(x)] : []; })); if (led.size === 1) return [...led][0]!; }
  return c ? kindOf(c) : a.question || a.by ? "assistant" : "insight";
}
function kindOf(c: ProposalContent): RowKind {
  switch (c.kind) {
    case "move_event": case "cancel_events": return "event";
    case "track": return c.side === "owe" ? "task" : "person";
    case "revoke_decision": case "capture_decision": return "decision";
    case "log_set": case "amend_set": return "gym";
    case "draft_message": return "mail";
    case "edit": case "delete_record": return OF[c.of];
    case "restore": return c.of === "bill" ? "money" : c.of;
    case "pay_bill": case "set_budget": case "set_balance": case "add_sub": return "money";
    case "create_record": return c.of === "area" ? "insight" : c.of;
    case "log_metric": return "health";
    case "protect": return "event";
    case "add_to_note": return "note";
    case "remember": return "insight";
    case "save": {
      const k = c.plan[0]?.kind;
      if (k === "task" && c.plan[0]!.result?.reminder) return "reminder";
      return k === "event" || k === "note" || k === "person" || k === "decision" ? k : k === "bill" || k === "expense" ? "money" : k === "fact" ? "insight" : "task";
    }
    default: return "task";
  }
}

/** Said on the row of an event that is waiting for his yes. */
export const NOT_SAVED = "Not Saved Yet";

/** A line of a card that only says nothing has happened yet: true of every waiting card, so it says nothing about this one. */
const NOTHING_YET = /^(?:nothing (?:was |is |has )?(?:changed|saved)|it is not on your)/i;

/** What it is about, where its title alone does not say: "Delete This Task?" is about one task, and "What Time?" is about one thing. Null when the
 *  title says it. In parts, each a fact of its own. */
export function underAsk(a: Ask): string[] | null {
  if (a.by) return [`From ${a.by}`];
  const c = actOf(a.act), about = c ? subjectOf(c) : "";
  // A message is about what it says; who it is for is in the question.
  if (c?.kind === "draft_message" && c.medium && c.body.trim()) { const says = c.body.trim().split("\n").find(Boolean)!; return [says.length > 80 ? says.slice(0, 79).replace(/\s+\S*$/, "") + "…" : says]; }
  // An event that waits for his yes is not on his calendar, and the row says so with its day and its hour (Dave, 28 December 2026: "Everything should
  // be EASY for users"; two events sat folded and unsaved, each row only "Add to Your Calendar?" over a name). Words on the row, never a button.
  const ev = c?.kind === "save" && c.plan.length === 1 && c.plan[0]!.kind === "event" ? c.plan[0]!.result : null;
  if (ev?.date && ev.start) return [about, slotWords({ date: ev.date, start: ev.start }), NOT_SAVED];
  if (about) return a.title.toLowerCase().includes(about.toLowerCase()) ? null : [about];
  const line = (a.lines ?? []).find((l) => l && !NOTHING_YET.test(l));
  // One of a repeat, or every one: when it is, not the words of the buttons.
  if (line) return line.replace(/^This One \u00b7 /, "").split(" \u00b7 ");
  return a.options?.length ? a.options.slice(0, 3).map((o) => o.label) : null;
}
