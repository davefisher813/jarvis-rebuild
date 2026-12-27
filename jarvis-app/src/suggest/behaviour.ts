import { inPrivateArea } from "../categories/privateAreas";
import type { ProfileData } from "../profile/types";
import { patternObservation } from "../today/patterns";
import { durationLeader, planningPatternObservation, type DurationCorrection } from "../today/planningPatterns";
import { readMirror, writeMirror, type SettingsService } from "../data/SettingsService";

// BEHAVIOUR SUGGESTIONS (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "at most one card at a natural seam, only with a real
// observation and its count; answers are Confirm, Dismiss, or Stop suggesting this kind; a confirmed suggestion becomes a user-owned preference
// behind the Settings 'correct me' door, scoped exactly as observed.").
//
// This is the whole rule in code, and none of it asks a model. An observation is something the app counted in his own records. It is offered
// only as a standing preference he could confirm, so a passing state (a hard week, a good streak) is never one. One is picked, never a queue.
//
// The written ruling could not be read from the repo when this was built; the kinds and the seam are the plainest reading of the app as it is,
// and docs/catalog/VISUAL-UPGRADE-2026-12-26.md says so.

/** A kind is what "Stop Suggesting This Kind" stops, so it is named in words he would use. The first two are what was noticed about how he works, and stand
 *  at the foot of Needs You. The rest are about one thing of his that wants settling, and are put to him in the conversation (chat/ideas.ts, his order of 26
 *  December 2026). One list of what he stopped, and one place to turn a kind back on. */
export type SuggestKind = "planning" | "weekday" | "clash" | "bill" | "follow" | "late" | "moved" | "birthday";
export const KIND_NAME: Record<SuggestKind, string> = {
  planning: "How Long Tasks Take", weekday: "Heavy Days of the Week",
  clash: "Two Things at Once", bill: "Bills Coming Up", follow: "Follow-Ups", late: "Late Tasks", moved: "Tasks You Keep Moving", birthday: "Birthdays",
};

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

// WHAT HE ANSWERED. Per account, and on every device of his since 26 December 2026 ("The same conversation, cards and state on phone and computer"): kept
// with his settings, with a copy on the phone that is read first. Another account on the same phone starts with none.
export interface SuggestMemory {
  /** Kinds he stopped, until he turns one back on behind the correct-me door. */
  stopped: SuggestKind[];
  /** Observations he dismissed, and the day he did. */
  dismissed: Record<string, string>;
  /** Observations he confirmed: remembered already, so never offered again. */
  confirmed: string[];
}
export const DISMISS_DAYS = 30;
/** Where it was kept before it followed his account. Read once, when there is nothing newer. */
const OLD = (owner: string) => "haigen.suggest.v1." + owner;
/** The account's id is in it, so the phone's copy is that account's alone. */
export const suggestKey = (owner: string): string => `suggest.v1:${owner}`;

const clean = (m: Partial<SuggestMemory> | null | undefined): SuggestMemory => ({ stopped: Array.isArray(m?.stopped) ? m.stopped.filter((k) => k in KIND_NAME) : [], dismissed: m?.dismissed && typeof m.dismissed === "object" ? m.dismissed : {}, confirmed: Array.isArray(m?.confirmed) ? m.confirmed : [] });
export function readMemory(owner: string): SuggestMemory {
  try { return clean(readMirror<Partial<SuggestMemory>>(suggestKey(owner))?.value ?? (JSON.parse(localStorage.getItem(OLD(owner)) || "null") as Partial<SuggestMemory> | null)); } catch { return clean(null); }
}
/** The phone's copy first, so the very next look obeys it; the account's follows. */
export function writeMemory(owner: string, m: SuggestMemory, settings?: SettingsService | null): void {
  writeMirror(suggestKey(owner), { value: m, updatedAt: 0 });
  if (settings?.synced) void settings.set(suggestKey(owner), m).catch(() => {});
}
/** What he answered on his other device. An answer of this phone's that never went up goes up first, so it is not read over. */
export async function pullMemory(owner: string, settings: SettingsService | null | undefined): Promise<void> {
  if (!settings?.synced) return;
  const mine = readMirror<SuggestMemory>(suggestKey(owner)), old = mine ? null : localStorage.getItem(OLD(owner));
  if (mine && mine.updatedAt === 0) { await settings.set(suggestKey(owner), mine.value); return; }
  const had = await settings.pull<SuggestMemory>(suggestKey(owner));
  if (had === undefined && old) await settings.set(suggestKey(owner), readMemory(owner));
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
