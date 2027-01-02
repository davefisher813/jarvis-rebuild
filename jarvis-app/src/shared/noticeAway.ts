import { useSyncExternalStore } from "react";
import { showToast } from "./toast";

// A NOTICE SWIPED AWAY (Dave, 22 December 2026: "Users should be able to swipe notifications away."). Out of view, and nothing else:
// never a yes, never a no, and no record is touched. What was wrong is still wrong and still said where it belongs (Needs You, Connections).
// It stays away through closing and reopening the app, for a day at most: a notice that returned on every open would be a nag, and one gone
// for good could hide something still broken. It comes back when its condition changes (`sign`), or when the trouble cleared and then happened again
// (`noticesOver`, called by whoever sees it clear). A swipe can be a slip, so it says so once, with the Undo every other change has: Undo
// sets the notice back as it stood (31 December 2026).
const KEY = "jarvis.notices.away.v1";
const subs = new Set<() => void>();
let version = 0;

type Away = Record<string, { sign: string; at: number }>;
const DAY = 24 * 60 * 60_000;
function load(): Away {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Away).filter(([, v]) => Date.now() - v.at < DAY)); } catch { return {}; }
}
let away = load();
function save(next: Away) {
  away = next;
  version++;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* kept in memory for the visit */ }
  subs.forEach((f) => f());
}

export const isAway = (id: string, sign = ""): boolean => away[id]?.sign === sign && Date.now() - away[id]!.at < DAY;
/** Put away, and the way back: what was known of this notice before, exactly. */
export function putAway(id: string, sign = ""): () => void {
  const was = away[id];
  save({ ...away, [id]: { sign, at: Date.now() } });
  return () => { const { [id]: _now, ...rest } = away; save(was ? { ...rest, [id]: was } : rest); };
}
/** The one line after a notice, or a card (shared/cardAway.ts), is dismissed. */
export const saidAway = (back: () => void, message = "Notice Dismissed"): void => showToast({ message, actionLabel: "Undo", onAction: back });
/** These notices' trouble is over: if it happens again it is a new notice. */
export function noticesOver(over: (id: string) => boolean): void {
  const left = Object.entries(away).filter(([id]) => !over(id));
  if (left.length !== Object.keys(away).length) save(Object.fromEntries(left));
}
/** Re-renders its caller whenever a notice goes away or comes back. */
export function useAway(): void {
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => version, () => version);
}
