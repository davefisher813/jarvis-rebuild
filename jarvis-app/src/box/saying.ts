// WHAT HE SAID TO HAiGEN, UNTIL IT IS SAVED (Dave, 23 December 2026: "I can't even send messages"). Send is live while an answer is on the way, so a line
// can wait its turn; and a line whose save is refused, or is still going when iOS closes the app, is not lost. Each one is on this phone from the tap until
// the conversation holds it. One list per conversation, outside the page, so leaving the page stops nothing.
import { BoxStorageError, newId, readBox, keepBox, type BoxFile } from "./keep";
import { code, mark } from "./trace";
import type { ChatQuote } from "../chat/types";
import type { TakesOn } from "../chat/inPlaceOf";

export interface Saying {
  id: string; text: string; files: BoxFile[]; pasted: string | null; at: number;
  /** The earlier message it answers, as it was when he sent it: what he picks after that is the next line's. */
  reply?: ChatQuote;
  /** The earlier line of his it is sent in place of, and what it takes on from it. */
  instead?: TakesOn;
  /** What his phone wrote down, where he has put it right since (ChatBox's `heard`). */
  heard?: string;
  /** next: waiting its turn. saving: said, and the save has not answered. again: the app closed on that save. failed: his to send again. */
  state: "next" | "saving" | "again" | "failed";
}
const KEY = "haigen.saying.v1:";
/** An app opened hours later does not run an old line by itself. */
const STALE_MS = 10 * 60_000;
const NONE: Saying[] = [];
const lists = new Map<string, Saying[]>();
const ears = new Set<() => void>();
export const hearSaying = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };

export function saying(key: string | null): Saying[] {
  if (!key) return NONE;
  let list = lists.get(key);
  if (!list) {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY + key) ?? "[]") as Saying[];
      list = (Array.isArray(kept) ? kept : []).map((s) => ({ ...s, state: s.state === "saving" ? "again" : s.state === "next" && Date.now() - s.at > STALE_MS ? "failed" : s.state }));
    } catch { list = []; }
    lists.set(key, list);
  }
  return list;
}
const put = (key: string, list: Saying[], required = false) => {
  try { if (list.length) localStorage.setItem(KEY + key, JSON.stringify(list)); else localStorage.removeItem(KEY + key); } catch { if (required) throw new BoxStorageError(); }
  lists.set(key, list);
  ears.forEach((f) => f());
};
export function sayNext(key: string, m: { text: string; files?: BoxFile[]; pasted?: string | null; reply?: ChatQuote | null; instead?: TakesOn | null; heard?: string | null }, again?: string, required = false): Saying {
  // `again`: a line that came back and is sent again as it was. Its save may have landed after all, so it goes under the same id and is never there twice.
  const s: Saying = { id: again && !saying(key).some((x) => x.id === again) ? again : newId(), text: m.text, files: m.files ?? [], pasted: m.pasted ?? null, at: Date.now(), state: "next", ...(m.reply ? { reply: m.reply } : {}), ...(m.heard ? { heard: m.heard } : {}), ...(m.instead ? { instead: m.instead } : {}) };
  // Its trail (box/trace.ts): times and codes under this id, never a word of it.
  mark(s.id, "tap", { kind: "chat" });
  put(key, [...saying(key), s], required);
  mark(s.id, "local");
  return s;
}
/** It could not be done and it is his again: in the box if that is empty, and in the thread with Try Again if it is not. */
export function cameBack(key: string, m: { text: string; files: BoxFile[] }): void {
  put(key, [...saying(key), { id: newId(), text: m.text, files: m.files, pasted: null, at: Date.now(), state: "failed" }]);
}
export const setSaying = (key: string, id: string, state: Saying["state"]) => {
  if (state === "saving") mark(id, "try"); else if (state === "failed") mark(id, "failed", { reason: code("SAVE_REFUSED") });
  put(key, saying(key).map((s) => (s.id === id ? { ...s, state, ...(state === "next" ? { at: Date.now() } : {}) } : s)));
};
/** Out of the list: the conversation holds it, or it went back to him. */
export const saidIt = (key: string, id: string) => { if (saying(key).some((s) => s.id === id)) { mark(id, "gone"); put(key, saying(key).filter((s) => s.id !== id)); } };
/** The conversation's store answered that it is saved. */
export const savedIt = (key: string, id: string) => { mark(id, "server"); saidIt(key, id); };
/** For tests: as if the app had been closed. */
export const forgetSaying = () => { lists.clear(); };

/** Unsent words from before this box, moved into it once and never dropped for being old. */
export function bringOver(owner: string | null | undefined, key: string | null): void {
  if (!owner || !key) return;
  const old = "jarvis.chat.parked.v1:" + owner;
  try {
    const v = JSON.parse(localStorage.getItem(old) ?? "null") as { text?: string } | null;
    if (v?.text?.trim() && (readBox(key).text.trim() || readBox(key).files.length || !keepBox(key, { text: v.text, files: [] }))) return;
    localStorage.removeItem(old);
  } catch { /* nothing to bring */ }
}
