import { useSyncExternalStore } from "react";

// WHAT IS WAITING, FOR THE SIDEBAR'S MARK (F3, Dave 2026-12-22). The day message reads the questions and flags the server holds; it leaves
// their count here, and the top bar adds what this device can count for itself (open cards, tasks due). Nothing is stored.
let asked = 0;
const ears = new Set<() => void>();
export function setAsked(n: number): void { if (n !== asked) { asked = n; ears.forEach((f) => f()); } }
export function useAsked(): number {
  return useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => asked, () => 0);
}

// ONE COUNT FROM EVERY WAY IN (10/10 item 19, Astra: "Same order, counts and actions"). The top bar counts tasks due for itself, so the
// mark is right on a page that holds no list. Where Needs You's own list is running (behind the conversation, and on its page) it says
// how many task lines it holds, and that number is the one used: the mark and the page then cannot disagree. Null when no list runs.
let listed: number | null = null;
export function setListed(n: number | null): void { if (n !== listed) { listed = n; ears.forEach((f) => f()); } }
export function useListed(): number | null {
  return useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => listed, () => null);
}
