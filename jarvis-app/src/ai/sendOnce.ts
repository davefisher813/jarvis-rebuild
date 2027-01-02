import { inPrivateArea } from "../categories/privateAreas";

// ONE PRIVATE ITEM, ONE TIME, ON HIS YES (fine:96 "Exclude private spaces unless unlocked"; Dave, 22 December 2026: where a pick and the
// current app disagree, the pick wins). A private area stays out of search and out of every list the AI is handed (categories/privateAreas,
// ai/whatItSees.forAI). What was left: an AI action he taps on ONE record (a first step for this task, Shorten on this note, a draft to this
// contact) sent that record with no word said, private or not. Now every such action comes through `sendThisOnce` first. A record in a
// private area opens one small question, and nothing leaves the phone until he says Send This Once.
//
// The yes is for that one action on that one record. It is held in nothing: not on the record, not on the area, not on the phone. The next
// tap asks again, and the area is exactly as private as it was. Turning the area's own switch off is still the only unlock.
//
// Where there is nowhere to ask (no shell on the screen), or a question is already up, the answer is no: nothing is sent.
//
// A call nobody tapped (a background read) has no one to ask, so it uses `keptFromAI` and a private record is simply not read.
// A workout's notes are not this file's: they never reach the AI at all, and no question is offered for them (laws/workoutNotes.test.tsx).
export const SEND_ONCE = {
  says: "In a Private Area \u00b7 Sends This One Item to the AI, This One Time",
  yes: "Send This Once",
  /** What a page says when he chose Cancel and it had already said it was working. */
  kept: "Not Sent \u00b7 Nothing Was Changed",
} as const;

let waiting: ((yes: boolean) => void) | null = null;
let hosts = 0;
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());

/** The host's: whether the question is up. */
export const sendOnceOpen = (): boolean => waiting !== null;
export function onSendOnce(f: () => void): () => void { heard.add(f); return () => { heard.delete(f); }; }
/** The host's: his answer. The first one stands; a second is nothing. */
export function answerSendOnce(yes: boolean): void {
  const w = waiting;
  if (!w) return;
  waiting = null;
  tell();
  w(yes);
}
/** The host says it is on the screen. While none is, a private record is never sent. Leaving answers an open question with no. */
export function hostSendOnce(): () => void {
  hosts++;
  return () => { hosts--; if (hosts === 0) answerSendOnce(false); };
}

/** True when any of these records sits in a private area by its own link. */
export const keptFromAI = (...records: (object | null | undefined)[]): boolean => records.some((r) => !!r && inPrivateArea(r));

/** THE ONE GATE for an AI action on one record. Hand it the record, and whatever else of his the action would send (the project it is
 *  under, the contact it is to). True at once when none of it is private. Otherwise it asks, and is true only on his Send This Once. */
export async function sendThisOnce(...records: (object | null | undefined)[]): Promise<boolean> {
  if (!keptFromAI(...records)) return true;
  if (hosts === 0 || waiting) return false;
  return new Promise<boolean>((resolve) => { waiting = resolve; tell(); });
}
