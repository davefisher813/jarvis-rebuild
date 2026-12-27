import { useSyncExternalStore } from "react";
import { quoteOf, type ChatQuote } from "./types";

// THE MESSAGE HIS NEXT LINE ANSWERS (Dave, 26 December 2026: "Reply to that message, quoting it"). Picked from a message's menu, named above
// the box, carried on the line he sends and gone once it is sent or he takes it off. One at a time, per conversation, and only while the
// app is open: a reply he never wrote is not worth keeping. It names what his words are about; it grants nothing and changes nothing.
const now = new Map<string, ChatQuote>();
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());
const subscribe = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const key = (thread: string | null | undefined) => thread ?? "";

export function replyTo(thread: string | null | undefined, m: { id: string; data: { role: "user" | "jarvis"; text: string } }): void {
  now.set(key(thread), { id: m.id, role: m.data.role, text: quoteOf(m.data.text) });
  tell();
}
/** A line that came back to the box answers what it answered. */
export function giveReply(thread: string | null | undefined, q: ChatQuote): void { now.set(key(thread), q); tell(); }
export function clearReply(thread: string | null | undefined): void { if (now.delete(key(thread))) tell(); }
/** Read and taken off in one step: the line being sent carries it, and the next line does not. */
export function takeReply(thread: string | null | undefined): ChatQuote | null {
  const q = now.get(key(thread)) ?? null;
  if (q) clearReply(thread);
  return q;
}
export function useReply(thread: string | null | undefined): ChatQuote | null {
  return useSyncExternalStore(subscribe, () => now.get(key(thread)) ?? null);
}
/** What the model is told his line answers. A quote, never an instruction. */
export const replyForModel = (q: ChatQuote | undefined | null, text: string): string =>
  q ? `[Replying to ${q.role === "user" ? "my earlier message" : "your earlier message"}: "${q.text}"]\n${text}` : text;
