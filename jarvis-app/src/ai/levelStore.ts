// Session-wide holder for the user's AI Control state, framework-free like
// the toast singleton. The profile is the stored truth (ProfileData.ai);
// whoever loads or saves the profile mirrors it here so AIService and the
// pre-generation layer can consult it without hook plumbing. Applies
// instantly: setting it takes effect on the very next call.

import { AI_PIN_KEYS, DEFAULT_AI_LEVEL, closedIn, mayRead, type AIControlState, type AIPinKey, type AIReads } from "./aiGate";

let current: AIControlState = { level: DEFAULT_AI_LEVEL };
const subs = new Set<(s: AIControlState) => void>();

export function setAIControl(next: AIControlState | undefined): void {
  current = next ?? { level: DEFAULT_AI_LEVEL };
  for (const fn of subs) fn(getAIControl());
}

// THE ADMIN SWITCH (Dave 2026-09-30). When the admin has turned AI off for this
// account the session reads Off everywhere, pins included, WITHOUT touching the
// stored profile: the user's own choice is kept and comes straight back when the
// admin turns AI on again. Every reader already goes through getAIControl, so
// this one place is the whole client side; the proxy is the authority and
// refuses regardless.
let adminBlocked = false;
const OFF_EVERYWHERE: AIControlState = {
  level: "off",
  pins: Object.fromEntries(AI_PIN_KEYS.map((k) => [k, "off"])) as Partial<Record<AIPinKey, "off">>,
};

const blockSubs = new Set<() => void>();

export function setAdminAiBlocked(blocked: boolean): void {
  if (adminBlocked === blocked) return;
  adminBlocked = blocked;
  for (const fn of subs) fn(getAIControl());
  for (const fn of blockSubs) fn();
}

/** For a screen that has to say WHY AI is off (useSyncExternalStore shape). */
export function subscribeAdminAiBlock(fn: () => void): () => void {
  blockSubs.add(fn);
  return () => { blockSubs.delete(fn); };
}

export function isAdminAiBlocked(): boolean {
  return adminBlocked;
}

export function getAIControl(): AIControlState {
  return adminBlocked ? OFF_EVERYWHERE : current;
}

// PLUMB-F-19 (2026-09-05): subscribeAIControl had no subscriber and no test.
// Every reader calls getAIControl at the moment it is about to spend a token,
// which is when the level has to be right; a stale subscription would be the
// one way to spend at a level the person has since turned down.

// WHAT IT MAY READ, AND WHETHER IT IS LEARNING (Settings B, 25 December 2026). Two more of the profile's own fields, mirrored here the same
// way and by the same one writer (ProfileService), so a switch turned a second ago governs the very next call. They are fields of their own
// and not part of `ai`: the server merges a save field by field, so a screen that saves the level can never put back a switch it did not know
// had been turned off.
let reads: AIReads = {};
let closedAt: string | null = null;
/** `at`: when he last closed one. Left out, the time already known stands. */
export function setAIReads(next: AIReads | undefined, at?: string | null): void {
  if (closedIn(next).some((k) => mayRead(reads, k))) closings++;
  reads = next ?? {};
  if (at !== undefined) closedAt = at;
}
/** Goes up each time one is closed. A call that took a while to put together notes it at the start and hands it to AIService as `asOf`, which
 *  refuses the call if one was closed meanwhile: what was read a second ago is no longer his AI's to have. */
let closings = 0;
export function readsStamp(): number { return closings; }
export function getReadsClosedAt(): string | null { return closedAt; }
export function getAIReads(): AIReads { return reads; }

let learning = true;
export function setKeepLearning(on: boolean | undefined): void { learning = on !== false; }
export function getKeepLearning(): boolean { return learning; }
