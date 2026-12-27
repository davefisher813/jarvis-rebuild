// THE EVIDENCE GATE (the agents' brainstorm of 22 December 2026, Dot: "A suggestion should pass an evidence gate: real source, action Dave
// can take, deadline/impact, not already handled"; Alfred's order of 26 December 2026 puts it in the build: "suggest only with a real
// source, an action he can take, and a deadline or impact").
//
// One question, asked of anything the app would bring him that he did not ask for: does it say where it comes from, is there something
// he can do about it with a tap, does it say what it costs or when it bites, and has he not already dealt with it. Anything short of all
// four is not shown. Nothing here asks a model, and nothing here is a threshold on how sure anything is: a thing is counted in his records
// or it is not.
//
// IT GATES SUGGESTIONS ONLY. A task that is due, a bill, a question waiting on him are records, not suggestions: they are in Needs You
// whatever he has waved off here, and nothing in this folder is read by that list (suggest/gate.test.ts holds that).

export interface Evidence {
  /** Where it was counted, in his words ("From Times You Changed in Plan My Day"). Null: nothing in his records backs it. */
  source: string | null;
  /** What one tap does about it ("Remember It", "Add to Today"). Null: there is nothing for him to do. */
  action: string | null;
  /** What it costs or when it bites ("100 Min Added Across 4 Plans", "Due Today"). Null: nothing can be said from the records. */
  impact: string | null;
  /** He already answered it, or the thing it is about is already done. */
  handled: boolean;
}
export type Missing = "source" | "action" | "impact" | "handled";

/** What it lacks, in the gate's own order. Empty: it earns its place. */
export function missing(e: Evidence): Missing[] {
  const out: Missing[] = [];
  if (!e.source?.trim()) out.push("source");
  if (!e.action?.trim()) out.push("action");
  if (!e.impact?.trim()) out.push("impact");
  if (e.handled) out.push("handled");
  return out;
}
export const earnsItsPlace = (e: Evidence): boolean => missing(e).length === 0;

// A WAVED-OFF KIND GOES QUIETER (Alfred, 22 December 2026: "A waved-off suggestion is remembered: that kind gets quieter, and the same one
// never nags twice."). Each Dismiss of a kind makes that whole kind rest longer and ask for more evidence before it speaks again. It is
// never stopped for him: Stop Suggesting This Kind is his own answer (his ruling of 26 December 2026), and so is turning it back up.
export const QUIET_DAYS = [0, 7, 14, 28, 56] as const;
/** How long a kind rests after its n-th Dismiss in a row. */
export const quietDays = (n: number): number => QUIET_DAYS[Math.min(Math.max(0, n), QUIET_DAYS.length - 1)]!;
/** How many times a thing must have been counted before a kind waved off n times speaks: two, and one more for each, to five. */
export const countNeeded = (n: number): number => 2 + Math.min(Math.max(0, n), 3);
