// THE SET HE JUST SAID, HELD FOR A FEW MINUTES (10/10 item 23). Two jobs. A correction ("Actually six") needs to know which set it is
// about after the box has closed, and the same words arriving twice inside a few seconds (a retried upload, a double tap on Done
// Talking) are one set, not two. Kept in memory only: it is about this visit to the gym, and a reload forgets it on purpose.
import type { SpokenSet } from "./spokenSet";
import type { SetLogged } from "./logSpokenSet";

/** `where` is the place the receipt was shown: one conversation, or the capture box. A correction said somewhere else is not about
 *  this set (Dot's review of group 05, 24 December 2026: "only a uniquely identified last receipt in its context"). */
export interface LastSet { text: string; set: SpokenSet; logged: SetLogged; at: number; where?: string }
/** A correction is about the last set for this long. Past it, "actually six" is read as a new line. */
export const CORRECT_FOR_MS = 5 * 60_000;
/** The same words again inside this long are the same set arriving twice. A real second set takes longer than this to do. */
export const REPEAT_MS = 10_000;

let last: LastSet | null = null;
export function rememberSet(l: LastSet): void { last = l; }
export function forgetSet(): void { last = null; }
export function recallSet(now: number = Date.now(), where?: string): LastSet | null {
  if (!last || now - last.at > CORRECT_FOR_MS) return null;
  return where !== undefined && last.where !== where ? null : last;
}

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** True when this line is the last set's own words arriving again too soon to be a second set. */
export function repeatedSet(text: string, now: number = Date.now()): boolean {
  return !!last && now - last.at <= REPEAT_MS && flat(last.text) === flat(text);
}
