// KEEP THE MIC READY IS THE USER'S SWITCH (speech, 26 December 2026). The only way a word begun BEFORE the tap can be whole is a microphone that is
// already open when the tap comes. That is a power: the phone shows its orange dot the whole time, music drops to call quality while it is open, and
// headphones change to their call mode. Dave's standing ruling governs it ("the amount of power the user allows the app ... I don't want to decide
// that for people"): it is each person's own switch, per account and per phone, OFF until they turn it on, and never turned on for them.
//
// Off (everyone, until they choose): the microphone opens at the first touch of the mic button and closes when the words are in.
// On: it is open while a box that asked for it is on the screen and the app is in front. Only the last half second is in hand, in memory
// (speech/mic.ts); nothing is recorded, written or sent until he taps. It is never opened by this switch on a phone that has not already said yes
// to the microphone, so the switch by itself never raises the phone's own question.
import { holdMic } from "./mic";

const KEY = "haigen.mic.ready.v1:";

export function readMicReady(owner: string | null | undefined): boolean {
  if (!owner) return false;
  try { return localStorage.getItem(KEY + owner) === "on"; } catch { return false; }
}

/** On stores the word; off removes it, so the default is always the absence of a key. */
export function writeMicReady(owner: string | null | undefined, on: boolean): void {
  if (!owner) return;
  try {
    if (on) localStorage.setItem(KEY + owner, "on");
    else localStorage.removeItem(KEY + owner);
  } catch { /* private mode: nothing is kept, so it is off */ }
  for (const f of heard) f();
}
const heard = new Set<() => void>();
export function hearMicReady(f: () => void): () => void { heard.add(f); return () => { heard.delete(f); }; }

/** Has this phone already said yes to the microphone? Unknown is no. */
export async function micAllowed(): Promise<boolean> {
  try {
    const p = (navigator as unknown as { permissions?: { query: (d: { name: string }) => Promise<{ state: string }> } }).permissions;
    if (!p) return false;
    return (await p.query({ name: "microphone" })).state === "granted";
  } catch { return false; }
}

/** Said yes in this visit (a recording was made), which is as good as the phone's own answer where the phone will not give one. */
let saidYes = false;
export const micWasUsed = (): void => { if (!saidYes) { saidYes = true; for (const f of heard) f(); } };

/**
 * Holds the microphone open while the switch is on, the page is in front, and the phone has already allowed it. Returns the way to stop.
 * Going to another app lets it go at once (the phone takes it anyway); coming back opens it again.
 */
export function keepMicReady(owner: string | null | undefined): () => void {
  let release: (() => void) | null = null, over = false, asking = false;
  const look = () => {
    const want = !over && readMicReady(owner) && (typeof document === "undefined" || document.visibilityState !== "hidden");
    if (!want) { release?.(); release = null; return; }
    if (release || asking) return;
    asking = true;
    void (saidYes ? Promise.resolve(true) : micAllowed()).then((yes) => {
      asking = false;
      if (yes && !release && !over && readMicReady(owner) && document.visibilityState !== "hidden") release = holdMic();
    });
  };
  look();
  const off = hearMicReady(look);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", look);
  return () => { over = true; off(); if (typeof document !== "undefined") document.removeEventListener("visibilitychange", look); release?.(); release = null; };
}
