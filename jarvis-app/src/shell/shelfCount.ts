import { useSyncExternalStore } from "react";

// WHAT IS WAITING, FOR THE SIDEBAR'S MARK (F3, Dave 2026-12-22). The day message reads the questions and flags the server holds; it leaves
// their count here, and the top bar adds what this device can count for itself (open cards, tasks due). Nothing is stored.
let asked = 0;
const ears = new Set<() => void>();
export function setAsked(n: number): void { if (n !== asked) { asked = n; ears.forEach((f) => f()); } }
export function useAsked(): number {
  return useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => asked, () => 0);
}
