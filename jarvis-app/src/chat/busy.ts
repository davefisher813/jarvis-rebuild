// WHILE HE IS TALKING OR TYPING, NOTHING COMES UP (Dave's order, 26 December 2026: "Nothing pops up or asks for approval while he is
// speaking, typing or mid-capture; anything needing him parks in Needs You and surfaces when he stops").
//
// One small fact for the whole page: is he in the middle of saying something. The box tells it (box/ChatBox.tsx): the microphone, from the
// touch that opens it until its words are down, and every key. A card, a suggestion or a passing message waits on `isBusy`; an answer to
// what he asked does not, and neither does a failure he has to know about.

/** How long after the last key he is still typing: longer while there are unsent words in the box, because a pause there is him thinking. */
export const TYPING_MS = 6_000, DRAFT_MS = 25_000;

let mic = false, until = 0, was = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const ears = new Set<() => void>();
const waiting: (() => void)[] = [];

export const isBusy = (): boolean => mic || Date.now() < until;
export function hearBusy(fn: () => void): () => void { ears.add(fn); return () => { ears.delete(fn); }; }

function tell(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  const now = isBusy();
  if (!mic && now) timer = setTimeout(tell, Math.max(0, until - Date.now()) + 5);
  if (now !== was) { was = now; ears.forEach((fn) => fn()); }
  if (!now) while (waiting.length) waiting.shift()!();
}

/** A key went down. `words`: there is something unsent in the box. */
export function typing(words: boolean): void { until = Date.now() + (words ? DRAFT_MS : TYPING_MS); tell(); }
/** The box is his no more: he sent it, or emptied it and left. */
export function doneTyping(): void { until = 0; tell(); }
/** The microphone: true from the touch that opens it until the words are in the box. */
export function talking(on: boolean): void { mic = on; tell(); }

/** Now if he is free, or the moment he is. */
export function whenFree(fn: () => void): void { if (isBusy()) waiting.push(fn); else fn(); }

/** For tests: as if the page had just opened. */
export function resetBusy(): void { mic = false; until = 0; waiting.length = 0; tell(); }
