import { useSyncExternalStore } from "react";

// THE CONVERSATION'S OWN TOOLS (Dave, 26 December 2026: "Search inside the conversation", "Jump to a date", "starred messages in one
// place", "Mark a conversation unread"). Which one is open is said here, so a message's menu, a chat's own tools and the sidebar all open
// the same sheet in the conversation that is on the screen. Nothing of his is held here but which conversations he marked to come back to.
export type ChatTool = "search" | "date" | "starred" | "pins";
let open: ChatTool | null = null;
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());
const subscribe = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export const openChatTool = (t: ChatTool) => { open = t; tell(); };
export const closeChatTool = () => { if (open) { open = null; tell(); } };
export const useChatTool = (): ChatTool | null => useSyncExternalStore(subscribe, () => open);

// A message to go to, in the conversation on the screen or in one about to open. The open conversation takes it.
let jumper: ((id: string) => boolean) | null = null;
let owed: string | null = null;
export const setJumper = (f: ((id: string) => boolean) | null) => { jumper = f; };
/** False: it is not in the conversation on the screen. */
export function jumpToMessage(id: string): boolean { return jumper ? jumper(id) : false; }
export const oweJump = (id: string) => { owed = id; };
export const takeOwedJump = (): string | null => { const id = owed; owed = null; return id; };

// MARKED TO COME BACK TO. A conversation he marks unread says so on its line in the menu until he opens it again. Kept on the phone, per
// account (data/phoneOwner.ts: a store that holds a person's work carries the account in its key). It is a mark, never a count.
const KEY = "jarvis.chat.unread.v1";
const read = (owner: string | null): string[] => {
  if (!owner) return [];
  try { const v: unknown = JSON.parse(localStorage.getItem(KEY + ":" + owner) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
};
let cache: { owner: string | null; list: string[] } = { owner: null, list: [] };
const listFor = (owner: string | null): string[] => { if (cache.owner !== owner) cache = { owner, list: read(owner) }; return cache.list; };
/** `thread`: null for the main conversation, a chat's id, or "room". */
export const threadKey = (thread: string | null | undefined): string => thread ?? "main";
export function markUnread(owner: string | null, thread: string | null | undefined, on: boolean): void {
  if (!owner) return;
  const k = threadKey(thread), had = listFor(owner), next = on ? [...new Set([...had, k])] : had.filter((x) => x !== k);
  if (next.length === had.length && on === had.includes(k)) return;
  cache = { owner, list: next };
  try { if (next.length) localStorage.setItem(KEY + ":" + owner, JSON.stringify(next)); else localStorage.removeItem(KEY + ":" + owner); } catch { /* it holds while the app is open */ }
  tell();
}
export const useUnread = (owner: string | null): string[] => useSyncExternalStore(subscribe, () => listFor(owner));
