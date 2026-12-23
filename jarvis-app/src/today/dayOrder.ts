import { useState } from "react";

// THE ORDER OF THE DAY'S SECTIONS (fine:2, "Pin and reorder sections"; Dave, 2026-12-22: all of his picks go into the build). Kept on this
// device. A section can be moved, never lost: anything the saved order does not name is drawn after it.
export type DayPart = "needs" | "day" | "brief" | "away";
export const DAY_PARTS: { key: DayPart; name: string }[] = [
  { key: "needs", name: "Needs You" }, { key: "day", name: "Your Day" }, { key: "brief", name: "The Briefing" }, { key: "away", name: "While You Were Away" },
];
const KEY = "jarvis.day.order.v1";
const ALL = DAY_PARTS.map((p) => p.key);

export function readDayOrder(): DayPart[] {
  let saved: unknown = [];
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { /* the standing order */ }
  const kept = (Array.isArray(saved) ? saved : []).filter((k, i, a): k is DayPart => ALL.includes(k as DayPart) && a.indexOf(k) === i);
  return [...kept, ...ALL.filter((k) => !kept.includes(k))];
}

export function useDayOrder(): { order: DayPart[]; up: (key: DayPart) => void; reset: () => void } {
  const [order, set] = useState(readDayOrder);
  const save = (next: DayPart[]) => { set(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* it holds for this visit */ } };
  return {
    order,
    up: (key) => { const i = order.indexOf(key); if (i > 0) { const n = [...order]; [n[i - 1], n[i]] = [n[i]!, n[i - 1]!]; save(n); } },
    reset: () => save(ALL),
  };
}
