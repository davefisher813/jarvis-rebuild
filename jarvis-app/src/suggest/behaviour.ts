import { inPrivateArea } from "../categories/privateAreas";
import type { ProfileData } from "../profile/types";
import { patternObservation } from "../today/patterns";
import { durationLeader, planningPatternObservation, type DurationCorrection } from "../today/planningPatterns";
import { readMirror, writeMirror, type SettingsService } from "../data/SettingsService";
import { countNeeded, earnsItsPlace, quietDays } from "./gate";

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
export type SuggestKind = "planning" | "weekday" | "clash" | "bill" | "follow" | "late" | "moved" | "birthday" | "raised" | "ownEvents";
export const KIND_NAME: Record<SuggestKind, string> = {
  planning: "How Long Tasks Take", weekday: "Heavy Days of the Week",
  clash: "Two Things at Once", bill: "Bills Coming Up", follow: "Follow-Ups", late: "Late Tasks", moved: "Tasks You Keep Moving", birthday: "Birthdays",
  // What his assistants found in his day and put to him (chat/raised.ts, 27 December 2026). Stopped, it stays a line in Needs You and is not said here.
  raised: "What Your Assistants Flag",
  // The one offer about his own settings (suggest/ownEvents.ts, 28 December 2026): he approves his own typed events as written.
  ownEvents: "Asking Before Your Own Events",
};

export interface Seen {
  /** The same id the older notices use (today/patterns), so one observation is one thing everywhere. */
  id: string;
  kind: SuggestKind;
  /** How many times it was counted. Never estimated. */
  count: number;
  /** What was seen, as a line: "Work Tasks Run 25 Min Long". It is also the preference he confirms, word for word: scoped as observed. */
  saw: string;
  /** THE EVIDENCE GATE (suggest/gate.ts). Where it was counted, in his words. */
  source: string;
  /** What it adds up to, counted from the same records. Null when the records say nothing more than the count, and then it is not offered. */
  impact: string | null;
  /** What Confirm does, when it is not "Remember It": the one offer that changes a setting of his says which, in its own words. */
  action?: string;
}

const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

/** Everything countable right now. The thresholds are the detectors' own (three changes of at least ten minutes; a weekday heavy every time). */
export function seenNow(input: { checkin: ProfileData["checkin"] | undefined; corrections: DurationCorrection[]; now: number; today: string }): Seen[] {
  const out: Seen[] = [];
  // A PRIVATE AREA IS NEVER SUGGESTED ABOUT (categories/privateAreas.ts: private areas stay out of search, suggestions and AI). Its
  // corrections are left out before anything is counted, so they can neither lead nor add to another area's count.
  const open = input.corrections.filter((c) => !inPrivateArea({ category: c.category }));
  const leader = durationLeader(open, input.now), planning = planningPatternObservation(open, input.now);
  if (leader && planning) {
    const total = leader.deltas.reduce((n, d) => n + Math.abs(d), 0), plans = leader.deltas.length;
    out.push({ id: planning.id, kind: "planning", count: plans, saw: planning.text, source: "From Times You Changed in Plan My Day",
      impact: total > 0 ? `${total} Min ${leader.deltas[0]! > 0 ? "Added" : "Cut"} Across ${plans} Plans` : null });
  }
  const evening = patternObservation(input.checkin, input.today), dow = evening ? /^heavy-(\d)$/.exec(evening.id) : null;
  if (evening && dow && evening.count) out.push({ id: evening.id, kind: "weekday", count: evening.count, saw: `${DAYS[Number(dow[1])]} Run Heavy`,
    source: "From Your Evening Check-Ins", impact: `Every ${DAYS[Number(dow[1])]!.slice(0, -1)} You Answered Was Heavy` });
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
  /** A WAVED-OFF KIND GOES QUIETER (suggest/gate.ts). How many times in a row he dismissed one of a kind, and the day of the last. */
  waved?: Partial<Record<SuggestKind, { n: number; last: string }>>;
  /** What he answered and when, newest last: the record of his answers, kept so "quieter" is never a guess. The last forty. */
  log?: { id: string; kind: SuggestKind; day: string; answer: "confirm" | "dismiss" | "stop" }[];
}
export const DISMISS_DAYS = 30;
/** Where it was kept before it followed his account. Read once, when there is nothing newer. */
const OLD = (owner: string) => "haigen.suggest.v1." + owner;
/** The account's id is in it, so the phone's copy is that account's alone. */
export const suggestKey = (owner: string): string => `suggest.v1:${owner}`;

const clean = (m: Partial<SuggestMemory> | null | undefined): SuggestMemory => ({ stopped: Array.isArray(m?.stopped) ? m.stopped.filter((k) => k in KIND_NAME) : [], dismissed: m?.dismissed && typeof m.dismissed === "object" ? m.dismissed : {}, confirmed: Array.isArray(m?.confirmed) ? m.confirmed : [],
  ...(m?.waved && typeof m.waved === "object" ? { waved: m.waved } : {}), ...(Array.isArray(m?.log) ? { log: m.log } : {}) });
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

/** How long a kind he waved off still rests, in days from `today`; 0 when it may speak. */
export function quietLeft(m: SuggestMemory, kind: SuggestKind, today: string): number {
  const w = m.waved?.[kind];
  return w ? Math.max(0, Math.ceil(quietDays(w.n) - daysBetween(w.last, today))) : 0;
}
/** The day a waved-off kind may speak again, or null when it already may. */
export function quietUntil(m: SuggestMemory, kind: SuggestKind, today: string): string | null {
  const left = quietLeft(m, kind, today);
  if (!left) return null;
  const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() + left);
  return d.toLocaleDateString("en-CA");
}

/** AT MOST ONE, THROUGH THE GATE. The first observation that says where it comes from and what it adds up to, that he has not answered, of
 *  a kind he has not stopped and that is not resting after a Dismiss, counted as often as that kind now needs. Nothing is queued behind it. */
export function pickOne(seen: Seen[], m: SuggestMemory, today: string): Seen | null {
  return seen.find((s) => {
    const answered = m.confirmed.includes(s.id) || !!(m.dismissed[s.id] && daysBetween(m.dismissed[s.id]!, today) < DISMISS_DAYS);
    if (!earnsItsPlace({ source: s.source, action: s.action ?? "Remember It", impact: s.impact, handled: answered })) return false;
    return s.count >= countNeeded(m.waved?.[s.kind]?.n ?? 0) && !m.stopped.includes(s.kind) && quietLeft(m, s.kind, today) === 0;
  }) ?? null;
}

const logged = (m: SuggestMemory, s: { id: string; kind: SuggestKind }, day: string, answer: "confirm" | "dismiss" | "stop") =>
  [...(m.log ?? []), { id: s.id, kind: s.kind, day, answer }].slice(-40);
const without = (w: SuggestMemory["waved"], kind: SuggestKind) => { const next = { ...(w ?? {}) }; delete next[kind]; return next; };

/** Confirm: remembered, and the kind is heard as usual again (he found one useful). */
export const confirmed = (m: SuggestMemory, s: Seen, today = ""): SuggestMemory => ({ ...m, confirmed: [...new Set([...m.confirmed, s.id])], waved: without(m.waved, s.kind), ...(today ? { log: logged(m, s, today, "confirm") } : {}) });
/** Dismiss: this one rests its thirty days, and its whole kind goes quieter (suggest/gate.ts). */
export const dismissed = (m: SuggestMemory, s: Seen, today: string): SuggestMemory => ({ ...m, dismissed: { ...m.dismissed, [s.id]: today },
  waved: { ...(m.waved ?? {}), [s.kind]: { n: (m.waved?.[s.kind]?.n ?? 0) + 1, last: today } }, log: logged(m, s, today, "dismiss") });
export const stopped = (m: SuggestMemory, kind: SuggestKind, today = ""): SuggestMemory => ({ ...m, stopped: [...new Set([...m.stopped, kind])], ...(today ? { log: logged(m, { id: kind, kind }, today, "stop") } : {}) });
/** Suggest Again, or Suggest as Usual: the kind is his to turn back up, and it comes back at full voice. */
export const resumed = (m: SuggestMemory, kind: SuggestKind): SuggestMemory => ({ ...m, stopped: m.stopped.filter((k) => k !== kind), waved: without(m.waved, kind) });
