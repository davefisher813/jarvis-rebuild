import { inPrivateArea } from "../categories/privateAreas";
import type { ProfileData } from "../profile/types";
import { patternObservation } from "../today/patterns";
import { durationLeader, planningPatternObservation, type DurationCorrection } from "../today/planningPatterns";

// BEHAVIOUR SUGGESTIONS (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "at most one card at a natural seam, only with a real
// observation and its count; answers are Confirm, Dismiss, or Stop suggesting this kind; a confirmed suggestion becomes a user-owned preference
// behind the Settings 'correct me' door, scoped exactly as observed.").
//
// This is the whole rule in code, and none of it asks a model. An observation is something the app counted in his own records. It is offered
// only as a standing preference he could confirm, so a passing state (a hard week, a good streak) is never one. One is picked, never a queue.
//
// The written ruling could not be read from the repo when this was built; the kinds and the seam are the plainest reading of the app as it is,
// and docs/catalog/VISUAL-UPGRADE-2026-12-26.md says so.

/** A kind is what "Stop Suggesting This Kind" stops, so it is named in words he would use. */
export type SuggestKind = "planning" | "weekday";
export const KIND_NAME: Record<SuggestKind, string> = { planning: "How Long Tasks Take", weekday: "Heavy Days of the Week" };

export interface Seen {
  /** The same id the older notices use (today/patterns), so one observation is one thing everywhere. */
  id: string;
  kind: SuggestKind;
  /** How many times it was counted. Never estimated. */
  count: number;
  /** What was seen, as a line: "Work Tasks Run 25 Min Long". It is also the preference he confirms, word for word: scoped as observed. */
  saw: string;
}

const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

/** Everything countable right now. The thresholds are the detectors' own (three changes of at least ten minutes; a weekday heavy every time). */
export function seenNow(input: { checkin: ProfileData["checkin"] | undefined; corrections: DurationCorrection[]; now: number; today: string }): Seen[] {
  const out: Seen[] = [];
  // A PRIVATE AREA IS NEVER SUGGESTED ABOUT (categories/privateAreas.ts: private areas stay out of search, suggestions and AI). Its
  // corrections are left out before anything is counted, so they can neither lead nor add to another area's count.
  const open = input.corrections.filter((c) => !inPrivateArea({ category: c.category }));
  const leader = durationLeader(open, input.now), planning = planningPatternObservation(open, input.now);
  if (leader && planning) out.push({ id: planning.id, kind: "planning", count: leader.deltas.length, saw: planning.text });
  const evening = patternObservation(input.checkin, input.today), dow = evening ? /^heavy-(\d)$/.exec(evening.id) : null;
  if (evening && dow && evening.count) out.push({ id: evening.id, kind: "weekday", count: evening.count, saw: `${DAYS[Number(dow[1])]} Run Heavy` });
  return out;
}

/** "Seen 4 Times". A count of one is not a pattern and is never offered, so the plural is the only form. */
export const countWords = (n: number): string => `Seen ${n} Times`;

// WHAT HE ANSWERED. Per account, on this phone: his answers are his, and another account on the same phone starts with none.
export interface SuggestMemory {
  /** Kinds he stopped, until he turns one back on behind the correct-me door. */
  stopped: SuggestKind[];
  /** Observations he dismissed, and the day he did. */
  dismissed: Record<string, string>;
  /** Observations he confirmed: remembered already, so never offered again. */
  confirmed: string[];
}
export const DISMISS_DAYS = 30;
const KEY = (owner: string) => "haigen.suggest.v1." + owner;
const EMPTY: SuggestMemory = { stopped: [], dismissed: {}, confirmed: [] };

export function readMemory(owner: string): SuggestMemory {
  try {
    const m = JSON.parse(localStorage.getItem(KEY(owner)) || "null") as Partial<SuggestMemory> | null;
    return { stopped: Array.isArray(m?.stopped) ? m!.stopped! : [], dismissed: m?.dismissed && typeof m.dismissed === "object" ? m.dismissed : {}, confirmed: Array.isArray(m?.confirmed) ? m!.confirmed! : [] };
  } catch { return { ...EMPTY }; }
}
export function writeMemory(owner: string, m: SuggestMemory): void {
  try { localStorage.setItem(KEY(owner), JSON.stringify(m)); } catch { /* private mode: the answer holds for this visit */ }
}

const daysBetween = (from: string, to: string) => (new Date(to + "T12:00:00").getTime() - new Date(from + "T12:00:00").getTime()) / 86_400_000;

/** AT MOST ONE. The first observation he has not answered, of a kind he has not stopped, counted at least twice. Nothing else is queued behind it. */
export function pickOne(seen: Seen[], m: SuggestMemory, today: string): Seen | null {
  return seen.find((s) => s.count >= 2 && !m.stopped.includes(s.kind) && !m.confirmed.includes(s.id)
    && !(m.dismissed[s.id] && daysBetween(m.dismissed[s.id]!, today) < DISMISS_DAYS)) ?? null;
}

export const confirmed = (m: SuggestMemory, s: Seen): SuggestMemory => ({ ...m, confirmed: [...new Set([...m.confirmed, s.id])] });
export const dismissed = (m: SuggestMemory, s: Seen, today: string): SuggestMemory => ({ ...m, dismissed: { ...m.dismissed, [s.id]: today } });
export const stopped = (m: SuggestMemory, kind: SuggestKind): SuggestMemory => ({ ...m, stopped: [...new Set([...m.stopped, kind])] });
export const resumed = (m: SuggestMemory, kind: SuggestKind): SuggestMemory => ({ ...m, stopped: m.stopped.filter((k) => k !== kind) });
