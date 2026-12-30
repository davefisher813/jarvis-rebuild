// NEEDS YOU EARNS ITS SPACE (10/10 item 18, Astra: "Include only a decision, a blocker Dave can resolve or an imminent consequence.
// Rank by deadline, consequence and dependencies. Show one lead card and a count. Explain why now. Collapse duplicate signals by
// underlying event. Keep the same card state everywhere.").
//
// Everything that could stand under Needs You is one shape here, and one order. Each line says what it is ABOUT (the record or event
// underneath it), so two signals about one thing are one line, and says why it is in front of him now. A routine update is no line at
// all: it belongs to While You Were Away. Pure: no reads, no clock but the one handed in.
//
// HIS RECORD GOVERNS THE FORM (the redesign, 23 December 2026: "lines on the page, never boxes"): her "one lead card" is the first line,
// which the page's opening sentence names, and the count is the one already beside Needs You in the sidebar.
import type { RowKind } from "../shared/anatomy";

/** conflict: two things of his collide, soon. decision: only his word settles it. consequence: something is late or due and costs
 *  him if it slips. blocker: something he can clear that holds other things up. update: news, with nothing for him to do. */
export type NeedClass = "conflict" | "decision" | "consequence" | "blocker" | "update";
export interface Need {
  /** One line, one key. */
  key: string;
  /** The thing underneath: "task:<id>", "waiting:<id>", "question:<id>", "flag:<id>", "clash:<a>+<b>". Two needs about one thing are one line. */
  about: string;
  cls: NeedClass; kind: RowKind; title: string;
  /** What it is called where a sentence says to start with it, when its title is a sentence itself: "Start with What Dot Flagged". `why` is then what it holds. */
  called?: string;
  /** Why now, in a few words. */
  why?: string; tone?: "warn" | "red";
  /** When it bites, in milliseconds. Past means it already has. */
  due?: number;
  /** `due` is a real clock time (a question's deadline, an event's start), not the edge of a day. Only such a thing can ever interrupt
   *  (deliver/lanes.ts): the hour of "Due Today" was never said. */
  clock?: boolean;
  /** Other work is waiting on it. */
  blocks?: boolean;
  /** Never held back by the page's limit: trouble that must show itself. */
  always?: boolean;
  /** Something he asked for himself, left half done on one answer of his: a card still waiting in a conversation (chat/askNeeds.ts). It stands ahead
   *  of what is late, where he will see it, and it never leads: "Which One?" is no way to open a day. */
  half?: boolean;
  /** Which list holds it, for the one door to what did not fit. */
  list: string;
}

const DAY = 86_400_000;
/** 0 a collision; 1 his word or his one tap, on a clock or holding work up; then what he left half done himself; 2 late or due; 3 the rest. */
function tier(n: Need, now: number): number {
  if (n.cls === "conflict") return 0;
  const soon = n.due !== undefined && n.due <= now + DAY;
  if (n.half) return 1.5;
  if (n.always || (n.cls === "decision" && (soon || n.blocks || n.tone === "red"))) return 1;
  if (n.cls === "consequence" || soon) return 2;
  return 3;
}
/** A collision, his decision on a clock, or trouble that must show: what the page's opening sentence names ahead of his next task. */
export const pressing = (n: Need, now: number): boolean => tier(n, now) <= 1;
const TONE = { red: 0, warn: 1 } as const;
const weight = (n: Need) => (n.tone ? TONE[n.tone] : 2);

/** Which of two needs leads. Negative: `a`. */
export function before(a: Need, b: Need, now: number): number {
  return tier(a, now) - tier(b, now)
    || (a.due ?? Infinity) - (b.due ?? Infinity)
    || weight(a) - weight(b)
    || Number(!!b.blocks) - Number(!!a.blocks);
}

export interface Queue {
  /** Every line that earns its place, the lead first. */
  queue: Need[];
  /** How many signals were folded into a line about the same thing. */
  merged: number;
  /** How many were news with nothing for him to do, and are not here. */
  routine: number;
}
/** The one order. Routine updates are left out, signals about one thing become one line (the one that ranks highest; where they tie,
 *  the first given), and what is left is ranked: a collision first, then his decisions on a clock, then what is late or due, then the rest. */
export function rankNeeds(all: readonly Need[], now: number): Queue {
  const real = all.filter((n) => n.cls !== "update");
  const byThing = new Map<string, Need>();
  let merged = 0;
  for (const n of real) {
    const had = byThing.get(n.about);
    if (!had) { byThing.set(n.about, n); continue; }
    merged++;
    if (before(n, had, now) < 0) byThing.set(n.about, n);
  }
  const order = new Map([...byThing.values()].map((n, i) => [n.key, i]));
  const queue = [...byThing.values()].sort((a, b) => before(a, b, now) || order.get(a.key)! - order.get(b.key)!);
  return { queue, merged, routine: all.length - real.length };
}

/** What the page draws: the first `limit` lines, plus any that must always show, and how many of each list did not fit. */
export function fit(queue: readonly Need[], limit: number): { shown: Need[]; left: Record<string, number> } {
  const shown: Need[] = [], left: Record<string, number> = {};
  let used = 0;
  for (const n of queue) {
    if (n.always || used < limit) { shown.push(n); if (!n.always) used++; }
    else left[n.list] = (left[n.list] ?? 0) + 1;
  }
  return { shown, left };
}
