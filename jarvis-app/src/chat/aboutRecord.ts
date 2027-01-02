import { useSyncExternalStore } from "react";
import { COACH_THREAD } from "./coachThread";

// THE OPEN RECORD AS WHAT THE CHAT IS ABOUT (T1 and T3; Dave, 2026-12-22, all of his picks). "Ask HAiGEN About This" on a record names it above
// the box. It stays with the unsent words, changes only when he names another record or takes it off, and is dropped when a different person
// signs in. It says what "it" means; it grants nothing.
//
// `once`: it is in a private area, and his Send This Once was for one send (ai/sendOnce.ts). The next line he sends takes it with it and uses it up.
export interface AboutRecord { kind: string; id: string; label: string; once?: true }
interface Kept extends AboutRecord { owner: string }

const KEY = "jarvis.chat.about.v1";
const read = (): Kept | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<Kept> | null;
    return v && [v.kind, v.id, v.label, v.owner].every((x) => typeof x === "string") ? (v as Kept) : null;
  } catch { return null; }
};
let now: Kept | null = read();
let opened = 0;
const heard = new Set<() => void>();
const put = (v: Kept | null) => {
  now = v;
  try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch { /* it holds while the app is open */ }
  heard.forEach((f) => f());
};
const subscribe = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };

// A workout is talked over in the coach's own chat (24 December 2026); everything else in the main conversation.
let where: string | null = null;
export const askThread = () => where;
export const askAbout = (owner: string, r: AboutRecord) => { opened += 1; where = r.kind === "workout" ? COACH_THREAD : null; put({ ...r, owner }); };
/** The coach chat, with nothing named. */
export const openCoach = () => { opened += 1; where = COACH_THREAD; put(null); };
/** One of his conversations, by name of nothing: a starred message lives in it. Null is the main conversation. */
export const openChat = (thread: string | null) => { opened += 1; where = thread; heard.forEach((f) => f()); };
export const clearAbout = () => { if (now) put(null); };
export function useAboutRecord(owner: string | null): AboutRecord | null {
  const v = useSyncExternalStore(subscribe, () => now);
  return v && owner && v.owner === owner ? v : null;
}
/** Counts the asks, so the shell can bring the conversation up on each one. */
export const useAboutAsks = () => useSyncExternalStore(subscribe, () => opened);

/** "Move it to Friday" with a record named reads as "Move Call Henry to Friday". Only the first "it", "this" or "that", and only one that
 *  stands for a thing: "this week" and "that day" are left as they are. */
export function readAbout(text: string, about: AboutRecord | null): string {
  if (!about) return text;
  return text.replace(/\b(?:it|(?:this|that)(?: (?:one|task|event|note|goal|project|person|reminder|bill))?)\b(?! (?:week|weekend|month|year|day|morning|afternoon|evening|time|is|was|will|afternoon)\b)/i, () => about.label);
}
