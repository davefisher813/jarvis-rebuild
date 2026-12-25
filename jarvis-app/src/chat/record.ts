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

/** What was done in the last seven days with no card shown: an inbox task under his free grant, or an event of his own words where he set
 *  that to You're Free. Newest first, each once; one he has undone is not still done. */
export function doneWithoutAsking(history: ChatMessage[], now = Date.now()): { m: ChatMessage; text: string; undo: boolean }[] {
  const rows = new Map(recordRows(history, now).map((r) => [r.m.id, r]));
  const undone = new Set(history.flatMap((m) => (m.data.provenance?.operation?.state === "undone" ? [m.data.provenance.operation.id] : [])));
  return [...history].reverse().flatMap((m) => {
    const p = m.data.provenance, age = now - Date.parse(m.data.ts);
    if (m.data.role !== "jarvis" || p?.kind !== "action" || !(age >= 0 && age < 7 * 86400000)) return [];
    if (!p.free && !(p.inverse && p.operation?.state === "saved" && !undone.has(p.operation.id))) return [];
    return [{ m, text: m.data.text.split("\n")[0]!, undo: rows.get(m.id)?.undo ?? false }];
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
