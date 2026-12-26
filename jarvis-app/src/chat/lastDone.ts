// WHAT THE LAST TURN DID (26 December 2026). "No, Josh Rudd" right after a save is about that save; "actually 5:30" right after a move is
// about that move. Both were held in the screen's memory, so they were forgotten by a reload and never known on his other device. They are read
// from the conversation now: the lines between what he said before and what he has just said. Another turn in between, or ten minutes, and it
// is a new line like any other.
import { actOf, askOf } from "./ask";
import type { ChatMessage } from "./ChatService";

export interface LastSaved { id: string; of: "task" | "event"; title: string; personId?: string }
export interface LastDone { saved: LastSaved | null; moved: { id: string; title: string } | null }

export const LAST_FOR_MS = 10 * 60_000;

/** `msgs` ends with the line he has just said. */
export function lastDone(msgs: readonly ChatMessage[], now: number): LastDone {
  const users = msgs.flatMap((m, i) => (m.data.role === "user" ? [i] : []));
  const end = users.at(-1) ?? msgs.length, start = users.at(-2) ?? -1;
  const saved: LastSaved[] = [];
  let moved: LastDone["moved"] = null, several = false;
  for (const m of msgs.slice(start + 1, end)) {
    const a = askOf(m), c = actOf(a?.act), ref = m.data.provenance?.refs?.[0];
    if (a?.state !== "done" || !c || now - a.at > LAST_FOR_MS) continue;
    if (c.kind === "move_event") { moved = ref ? { id: ref.id, title: c.was.title } : null; continue; }
    if (!ref || (ref.kind !== "task" && ref.kind !== "event")) continue;
    if (c.kind === "save") {
      if (c.plan.length > 1) several = true;
      const p = c.plan[0]!.result?.personId;
      saved.push({ id: ref.id, of: ref.kind, title: ref.label, ...(p ? { personId: p } : {}) });
    } else if (c.kind === "create_task") saved.push({ id: ref.id, of: "task", title: ref.label, ...(c.personId ? { personId: c.personId } : {}) });
    else if (c.kind === "correct") saved.push({ id: c.id, of: c.of, title: ref.label, ...(c.fix.kind === "person" ? { personId: c.fix.personId } : c.fix.kind !== "unlink" && c.personId ? { personId: c.personId } : {}) });
  }
  // A correction is about one thing. After several it is not known which, and it is not guessed.
  const ids = new Set(saved.map((s) => s.id));
  return { saved: !several && ids.size === 1 ? saved.at(-1)! : null, moved };
}
