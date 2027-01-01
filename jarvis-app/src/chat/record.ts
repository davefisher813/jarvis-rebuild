// WHAT HAiGEN DID, FOR THE PAGES THAT LIST IT (Needs You's While You Were Away; What HAiGEN May Do; the conversation's own Recent Receipts). His
// picks for that list, 18 December 2026: W1 each result stands until its receipt is opened or marked reviewed, W2 changes and prepared work, W3 one
// group for each thing he asked, W4 the first three with a time and a count. Every row is a line of the conversation, read here and never copied.
//
// A receipt is one of two shapes. An ask (ask.ts) is a line that became its own receipt and carries its own way back. An `operation` is how an
// older build wrote one, and his account holds plenty of them: they are read, and undone, exactly as they were.
import type { ChatMessage, ChatService } from "./ChatService";
import type { useTasks } from "../data/NotesProvider";
import { hashPayload } from "../substrate/canonical";
import type { Json } from "../substrate/contracts";
import { actOf, askOf, canUndo, didThings } from "./ask";
import { outcomeOf } from "./build";
import { ownInbox } from "./tools/freedom";
import { showToast } from "../shared/toast";

const WEEK = 7 * 86_400_000;
/** He is still there this long after his last word in a conversation: what happens in it then happened in front of him. */
const THERE_MS = 2 * 60_000;

export interface DoneRow {
  m: ChatMessage;
  /** The receipt's first line, and what it says under that. */
  text: string;
  rest: string[];
  /** When it was done. */
  at: number;
  undo: boolean;
  /** It is a result he has not had in front of him: done after he had gone, brought back by one of his agents, or HAiGEN's own idea with no tap of
   *  his. What he said and watched happen, and what he tapped, is on the record and is not news. */
  news: boolean;
}

/** Everything on the record, the newest first: what was changed, what was prepared, what his agents brought back, and what was looked at. */
export function recordRows(history: readonly ChatMessage[], now = Date.now()): DoneRow[] {
  const seen = new Set<string>(), last = new Map<string, number>(), there = new Map<string, number>();
  for (const m of [...history].sort((a, b) => a.data.ts.localeCompare(b.data.ts))) {
    if (m.data.role === "user") last.set(m.data.chat ?? "", Date.parse(m.data.ts)); else there.set(m.id, last.get(m.data.chat ?? "") ?? 0);
  }
  const gone = (m: ChatMessage, at: number) => at - (there.get(m.id) ?? 0) > THERE_MS;
  return [...history].reverse().flatMap((m): DoneRow[] => {
    const { role, reads, ts, provenance: p, text } = m.data, at = Date.parse(ts);
    if (role === "user") return reads?.length ? [{ m, text: "Read · " + reads.join(", ").replaceAll("_", " "), rest: [], at, undo: false, news: false }] : [];
    const a = askOf(m), h = p?.hand;
    if (a) {
      if (!didThings(m)) return [];
      const [head, ...rest] = text.split("\n").filter(Boolean), draft = a.state === "done" && actOf(a.act)?.kind === "draft_message";
      return [{ m, text: draft ? "Prepared · " + (head ?? "").replace(/ · Not sent$/i, "") : head ?? "", rest: draft ? [] : rest, at: a.at, undo: canUndo(a, now), news: a.state === "done" && !!p!.free && (!a.own || gone(m, a.at)) }];
    }
    if (h && (h.state === "done" || h.state === "answered" || h.state === "cannot")) {
      return [{ m, text: outcomeOf(h.job), rest: [`${h.who ?? "Your Team"} ${h.state === "done" ? "Finished It" : h.state === "answered" ? "Answered" : "Couldn’t Do It"}`], at: h.at, undo: false, news: gone(m, h.at) }];
    }
    const op = p?.operation;
    if (p?.kind !== "action" || !op || seen.has(op.id)) return [];
    seen.add(op.id);
    const age = now - at, [head, ...rest] = text.split("\n").filter(Boolean);
    return [{ m, text: head ?? text, rest, at, undo: op.state === "saved" && !!p.inverse && age >= 0 && age < WEEK, news: !m.data.receipt }];
  }).filter(r => now - r.at < 365 * 86_400_000).sort((x, y) => y.at - x.at);
}

/** One thing he asked for, and everything that came of it, in the order it was done. */
export interface DoneGroup { id: string; title: string; at: number; rows: DoneRow[]; news: boolean }
/** His pick W3: one group for each request, the one finished last first. */
export function doneGroups(history: readonly ChatMessage[], now = Date.now()): DoneGroup[] {
  const byId = new Map(history.map((m) => [m.id, m])), out = new Map<string, DoneGroup>();
  for (const r of recordRows(history, now)) {
    const plan = askOf(r.m)?.plan, id = plan && byId.has(plan.id) ? plan.id : r.m.id, had = out.get(id);
    if (had) { had.rows.unshift(r); had.at = Math.max(had.at, r.at); had.news ||= r.news; } else out.set(id, { id, title: byId.get(id)?.data.provenance?.plan?.title ?? r.text, at: r.at, rows: [r], news: r.news });
  }
  for (const g of out.values()) if (g.rows.length > 1) g.rows.sort((a, b) => (askOf(a.m)?.plan?.n ?? 0) - (askOf(b.m)?.plan?.n ?? 0));
  return [...out.values()].sort((a, b) => b.at - a.at);
}

/** What was done in the last seven days with no card shown: his own words where his setting says free, and what his live grant covers. Newest first,
 *  each once; one he has undone is not still done. */
export function doneWithoutAsking(history: readonly ChatMessage[], now = Date.now()): { m: ChatMessage; text: string; undo: boolean }[] {
  const rows = new Map(recordRows(history, now).map((r) => [r.m.id, r]));
  const undone = new Set(history.flatMap((m) => (m.data.provenance?.operation?.state === "undone" ? [m.data.provenance.operation.id] : [])));
  return [...history].reverse().flatMap((m) => {
    const p = m.data.provenance, a = askOf(m), age = now - Date.parse(m.data.ts);
    if (m.data.role !== "jarvis" || !(age >= 0 && age < WEEK)) return [];
    if (a ? a.state !== "done" || !p!.free || !didThings(m) : p?.kind !== "action" || (!p.free && !(p.inverse && p.operation?.state === "saved" && !undone.has(p.operation.id)))) return [];
    return [{ m, text: m.data.text.split("\n")[0]!, undo: rows.get(m.id)?.undo ?? false }];
  });
}

// An older receipt's Undo: the same checks from either surface.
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
    await chat.append({ role: "jarvis", text: "Undone · " + row.m.data.text, provenance: { kind: "action", operation: { ...op, state: "undone" } } });
    if (current()) await reload();
  } catch { showToast({ message: "Check the task · Undo unverified" }); }
  finally { running.delete(op.id); }
}
