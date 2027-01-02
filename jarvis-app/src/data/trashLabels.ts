import type { LineIcon } from "../shared/lineIcons";
import { ENTITY_NOTE } from "../notes/types";
import type { TrashEntry } from "./trash";

// The Trash page and both searches must agree on what each deleted row is called.
const KIND: Record<string, { word: string; icon: LineIcon; name: string; kind: string }> = {
  task: { kind: "task", word: "Task", icon: "task", name: "text" }, event: { kind: "event", word: "Event", icon: "calendar", name: "title" },
  project: { kind: "project", word: "Project", icon: "project", name: "title" }, goal: { kind: "goal", word: "Goal", icon: "goal", name: "title" },
  money_bill: { kind: "bill", word: "Bill", icon: "receipt", name: "vendor" }, person: { kind: "person", word: "Contact", icon: "account", name: "name" },
  decision_record: { kind: "decision", word: "Decision", icon: "check", name: "decision" },
  category: { kind: "category", word: "Area", icon: "project", name: "name" }, account: { kind: "account", word: "Account", icon: "money", name: "name" },
  money_account: { kind: "account", word: "Tracker Account", icon: "money", name: "name" }, money_sub: { kind: "subscription", word: "Subscription", icon: "receipt", name: "merchantName" },
  // A message he deleted from a conversation (26 December 2026). A whole chat he deletes is still deleted for good, as it always was.
  chat_message: { kind: "said", word: "Message", icon: "words", name: "text" },
  [ENTITY_NOTE]: { kind: "note", word: "Note", icon: "words", name: "title" },
};
export const kindOf = (e: Pick<TrashEntry, "entityType">) => KIND[e.entityType] ?? { kind: "item", word: "Item", icon: "trash" as LineIcon, name: "title" };
export const nameOf = (e: { entityType: string; data: Record<string, unknown> }) => { const v = e.data[kindOf(e).name]; const one = typeof v === "string" ? v.trim().split("\n")[0]! : ""; return one ? (one.length > 90 ? one.slice(0, 88).trimEnd() + "…" : one) : `Untitled ${kindOf(e).word}`; };

/** Notes keep their own deletion time. Their copy here is a view, never a second write. */
export function deletedNotes(rows: readonly Pick<TrashEntry, "id" | "data">[]): TrashEntry[] {
  return rows.flatMap(({ id, data }) => {
    const at = data.deletedAt;
    if (typeof at !== "number" || !at || !Number.isFinite(new Date(at).getTime())) return [];
    return [{ id, data, entityType: ENTITY_NOTE, deletedAt: new Date(at).toISOString() }];
  });
}
