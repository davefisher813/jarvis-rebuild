// WHAT THE LAST TURN DID (26 December 2026). "No, Josh Rudd" right after a save is about that save; "actually 5:30" right after a move is
// about that move. Both were held in the screen's memory, so they were forgotten by a reload and never known on his other device. They are read
// from the conversation now: the lines between what he said before and what he has just said. Another turn in between, or ten minutes, and it
// is a new line like any other.
import { actOf, askOf } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { ProposalContent } from "./tools/proposals";

export interface LastSaved { id: string; of: "task" | "event"; title: string; personId?: string }
export interface LastDone {
  saved: LastSaved | null;
  /** Every task and event the last turn put there, however many: "those are due Friday" is about all of them. */
  made: LastSaved[];
  /** And every one this conversation put there in the last ten minutes, whatever was said since. It is never enough by itself to say which he means. */
  lately: LastSaved[];
  /** `was`: the day and time it left. */
  moved: { id: string; title: string; was?: { date: string; start: string } } | null;
  /** What he said he spent, or came in: "actually that was 54" is about it. */
  spent?: { id: string; title: string } | null;
}

export const LAST_FOR_MS = 10 * 60_000;

/** "Buy the milk" and "buy milk" are one errand. */
const plainName = (s: string) => s.trim().toLowerCase().replace(/\u2019/g, "'").replace(/\b(?:the|a|an|my|our|some)\s+(?=\S)/g, "").replace(/\s{2,}/g, " ").replace(/^(?:buy|grab|pick up)\s+(?=\S)/, "get ").replace(/[.!]+$/, "");
/** A thing he says again is on his list once: the open task of that very name, on that day, or any day when he gave none. */
export function onList<T extends { data: { text: string; due?: string | null; done?: boolean; reminder?: unknown } }>(title: string, due: string | null | undefined, tasks: readonly T[]): T | null {
  return tasks.find((t) => !t.data.done && !t.data.reminder && plainName(t.data.text) === plainName(title) && (!due || (t.data.due ?? null) === due)) ?? null;
}

/** The same task, on the same day, that this conversation put on his list a few minutes ago and that still stands: he said his list again
 *  because he was not sure it was heard, and it is there once. */
export function madeJustNow(msgs: readonly ChatMessage[], c: ProposalContent, now: number): ChatMessage | null {
  if (c.kind !== "create_task") return null;
  const same = (text: string, due: string | null | undefined) => text.trim().toLowerCase() === c.text.trim().toLowerCase() && (due ?? null) === (c.due ?? null);
  return msgs.find((m) => {
    const a = askOf(m), was = a?.state === "done" && now - a.at < LAST_FOR_MS ? actOf(a.act) : null;
    return was?.kind === "create_task" ? same(was.text, was.due) : was?.kind === "save" && was.plan.length === 1 && was.plan[0]!.kind === "task" && same(was.plan[0]!.title, was.plan[0]!.result?.date);
  }) ?? null;
}

const puts = (c: ProposalContent) => c.kind === "save" || c.kind === "create_task" || c.kind === "correct" || (c.kind === "edit" && c.set.act !== "done");
const itsOwn = (m: ChatMessage): LastSaved[] => (m.data.provenance?.refs ?? []).flatMap((r) => (r.kind === "task" || r.kind === "event" ? [{ id: r.id, of: r.kind, title: r.label } as LastSaved] : []));
const once = (all: readonly LastSaved[]): LastSaved[] => [...new Map(all.map((x) => [x.id, x] as const)).values()];

/** `msgs` ends with the line he has just said. */
export function lastDone(msgs: readonly ChatMessage[], now: number): LastDone {
  const users = msgs.flatMap((m, i) => (m.data.role === "user" ? [i] : []));
  const end = users.at(-1) ?? msgs.length, start = users.at(-2) ?? -1;
  const saved: LastSaved[] = [], made: LastSaved[] = [], lately = msgs.slice(0, end).flatMap((m) => { const a = askOf(m), c = actOf(a?.act); return a?.state === "done" && c && now - a.at <= LAST_FOR_MS && puts(c) ? itsOwn(m) : []; });
  let moved: LastDone["moved"] = null, several = false, spent: LastDone["spent"] = null;
  for (const m of msgs.slice(start + 1, end)) {
    const a = askOf(m), c = actOf(a?.act), ref = m.data.provenance?.refs?.[0];
    if (a?.state !== "done" || !c || now - a.at > LAST_FOR_MS) continue;
    if (c.kind === "move_event") {
      // Moved twice in a row, it left the first place: that is the one a message about the change names.
      const before = moved as LastDone["moved"], first = before?.id === ref?.id ? before?.was : undefined;
      moved = ref ? { id: ref.id, title: c.was.title, was: first ?? { date: c.on ?? c.was.date, start: c.was.start } } : null;
      continue;
    }
    if (puts(c)) made.push(...itsOwn(m));
    if (ref && (ref.kind === "expense" || ref.kind === "transaction") && (c.kind === "save" || c.kind === "edit")) spent = { id: ref.id, title: ref.label };
    if (!ref || (ref.kind !== "task" && ref.kind !== "event")) continue;
    if (c.kind === "save") {
      if (c.plan.length > 1) several = true;
      const p = c.plan[0]!.result?.personId;
      saved.push({ id: ref.id, of: ref.kind, title: ref.label, ...(p ? { personId: p } : {}) });
    } else if (c.kind === "create_task") saved.push({ id: ref.id, of: "task", title: ref.label, ...(c.personId ? { personId: c.personId } : {}) });
    else if (c.kind === "correct") saved.push({ id: c.id, of: c.of, title: ref.label, ...(c.fix.kind === "person" ? { personId: c.fix.personId } : c.fix.kind === "retitle" && c.fix.personId !== undefined ? (c.fix.personId ? { personId: c.fix.personId } : {}) : c.fix.kind !== "unlink" && c.personId ? { personId: c.personId } : {}) });
  }
  // A correction is about one thing. After several it is not known which, and it is not guessed.
  const ids = new Set(saved.map((s) => s.id));
  return { saved: !several && ids.size === 1 ? saved.at(-1)! : null, made: once(made), lately: once(lately), moved, spent };
}
