// WHAT HE SAYS TO AN EARLIER MESSAGE IS ABOUT THAT MESSAGE (Dave, 26 December 2026: "Reply to that message, quoting it", and the order's item 6, "It
// resolves references and corrections from context"). "Make it Saturday" answered to this morning's receipt is about that receipt, and not about
// whatever was said last. So his line is read as if the message he answers, and what he had said to get it, stood right before it.
//
// IT IS A WAY OF READING AND NOTHING ELSE. The conversation keeps its own order and its own times, what is searched and what the AI is sent is the
// true one, and a card drawn an hour ago is still an hour old: only a finished change is read as just done. Pure, and nothing in here is ever saved.
import type { ChatMessage } from "./ChatService";
import type { Prior } from "./answers";
import { askOf } from "./ask";

export interface Quoted {
  /** The message he answers, as it is. */
  to: ChatMessage;
  /** His line it belongs to and what came of that, as they are, the message he answers last where it is the app's. */
  turn: ChatMessage[];
  /** The whole conversation with those right before his line. */
  history: ChatMessage[];
  /** What had been asked there, for "and tomorrow?". */
  prior: Prior | null;
}

/** The message his line answers, while it is still in this conversation. */
export function quotedBy(history: readonly ChatMessage[], from: string): ChatMessage | null {
  const q = history.find((m) => m.id === from)?.data.reply;
  return (q && history.find((m) => m.id === q.id)) || null;
}

/** What stands with it: one of several things done from one line is that one alone; a plan, or his own line, is all of what came of it. */
function turnOf(history: readonly ChatMessage[], to: ChatMessage): ChatMessage[] {
  const i = history.indexOf(to);
  if (to.data.role === "user") {
    let end = i + 1;
    while (end < history.length && history[end]!.data.role !== "user") end++;
    return history.slice(i, end);
  }
  const his = [...history.slice(0, i)].reverse().find((m) => m.data.role === "user");
  return [...(his ? [his] : []), to, ...(to.data.provenance?.plan ? history.filter((m) => askOf(m)?.plan?.id === to.id) : [])];
}

/** His line read from the message it answers. Null: it answers none, or the one it answered is gone. */
export function readFrom(history: readonly ChatMessage[], from: string, at: number): Quoted | null {
  const to = quotedBy(history, from), line = history.find((m) => m.id === from);
  if (!to || !line) return null;
  const turn = turnOf(history, to), away = new Set([...turn.map((m) => m.id), from]);
  const near = turn.map((m, n): ChatMessage => {
    const a = askOf(m), ts = new Date(at - (turn.length - n) * 1000).toISOString();
    return { id: m.id, data: { ...m.data, ts, ...(a?.state === "done" ? { provenance: { ...m.data.provenance!, ask: { ...a, at } } } : {}) } };
  });
  const asked = turn[0]!.data.role === "user" ? turn[0]! : null, answer = turn.find((m) => m.data.role === "jarvis" && !askOf(m) && !m.data.provenance?.plan && m.data.provenance?.kind !== "error");
  return { to, turn, history: [...history.filter((m) => !away.has(m.id)), ...near, line], prior: asked && answer ? { question: asked.data.text, ...(answer.data.provenance?.refs ? { refs: answer.data.provenance.refs } : {}) } : null };
}
