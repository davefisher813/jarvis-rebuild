import type { ChatMessage, ChatService } from "./ChatService";
import type { useTasks } from "../data/NotesProvider";
import { hashPayload } from "../substrate/canonical";
import type { Json } from "../substrate/contracts";
import { ownInbox } from "./tools/freedom";
import { showToast } from "../shared/toast";

export function recordRows(history: ChatMessage[], now = Date.now()) {
  const seen = new Set<string>();
  return [...history].reverse().flatMap(m => {
    const { role, reads, ts, provenance: p, text } = m.data;
    if (role === "user" && reads?.length)
      return [{ m, text: "Read · " + reads.join(", ").replaceAll("_", " "), undo: false }];
    const op = p?.operation;
    if (role !== "jarvis" || p?.kind !== "action" || !op || seen.has(op.id)) return [];
    seen.add(op.id);
    const age = now - Date.parse(ts);
    return [{ m, text, undo: op.state === "saved" && !!p.inverse && age >= 0 && age < 7 * 86400000 }];
  });
}

// Use the same authoritative receipt and version checks from either surface.
const running = new Set<string>();
export async function undoRecord(m: ChatMessage, chat: ChatService, tasks: ReturnType<typeof useTasks>,
  current: () => boolean, reload: () => Promise<unknown>) {
  const op = m.data.provenance?.operation;
  if (!op || running.has(op.id)) return;
  running.add(op.id);
  try {
    const row = recordRows(await chat.list()).find(r => r.m.id === m.id && r.undo);
    const inv = row?.m.data.provenance?.inverse;
    if (!row || !inv || JSON.stringify(row.m.data) !== JSON.stringify(m.data) || !current()) {
      showToast({ message: "Undo unavailable · Check the record" });
      return;
    }
    const task = await tasks.task(inv.task);
    if (!ownInbox(task) || await hashPayload(1, task as unknown as Json) !== inv.version || !current()) {
      showToast({ message: "Task changed · Undo unavailable" });
      return;
    }
    if (inv.effect === "add" && op.tool === "create_task") await tasks.deleteTask(inv.task);
    else if (inv.before && op.tool === "update_task") {
      const ok = inv.effect === "move" ? await tasks.restoreMove(inv.task, inv.before) :
        inv.effect === "complete" && await tasks.restoreCompletion(inv.task, inv.before);
      if (!ok) throw Error();
    } else return;
    await chat.append({ role: "jarvis", text: "Undone · " + row.text, provenance: { kind: "action", operation: { ...op, state: "undone" } } });
    if (current()) await reload();
  } catch { showToast({ message: "Check the task · Undo unverified" }); }
  finally { running.delete(op.id); }
}
