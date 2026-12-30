// A LINE THAT WAITED FOR SIGNAL NEVER WINS OVER WHAT WAS DONE SINCE (30 December 2026). "Move dinner to 8", said with no signal, is held and goes by itself
// when there is one. Moved to 9 on his other phone in between, it was moved back to 8. What a held line would change is looked at first, and a record
// written after he said it is put to him as a card, as it stands now, instead of being changed. Pure: the look is handed in.
import { isAppChange } from "./tools/changes";
import type { ProposalContent } from "./tools/proposals";

/** The records of his that a change is made to. What it makes is not one of them. */
export function touches(c: ProposalContent): string[] {
  if (!isAppChange(c)) return c.kind === "update_task" ? [c.taskId] : [];
  switch (c.kind) {
    case "delete_tasks": return c.tasks.map((t) => t.id);
    case "cancel_events": return c.events.map((e) => e.id);
    case "edit": return c.items.map((i) => i.id);
    case "move_event": case "correct": case "delete_record": return [c.id];
    default: return [];
  }
}
/** Was any of them written at or after `said`? `at`: when it was last written, by the server's clock. One that cannot be looked at counts as written since. */
export async function changedSince(c: ProposalContent, said: number, at: (id: string) => Promise<number | undefined>): Promise<boolean> {
  for (const id of touches(c)) { const t = await at(id).catch(() => Infinity); if (t !== undefined && t >= said) return true; }
  return false;
}
