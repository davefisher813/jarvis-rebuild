// THE FOUR DELIVERY LANES (the agents' brainstorm of 22 December 2026, Dot: "Four delivery lanes share the same item: (1) quiet done
// receipt, (2) parked Needs row, (3) contextual handover when Dave opens a conversation, (4) true interrupt only if a deadline or
// irreversible loss would beat his next likely opening."; ordered into the build by Alfred, 26 December 2026).
//
// One question, asked of every thing the app could bring him: how loud does it get to be. The answer is read from the record, never
// from who raised it. "No interruption quota override just because an agent labels something urgent" (Dot): nothing here reads a
// label, a tone or a count of exclamation marks. A thing interrupts only when it carries a real clock time and that time falls before
// he is next likely to open the app.
//
//   receipt     News with nothing for him to do. While You Were Away, and a receipt where the thing was done. Never a line that asks.
//   needs       It needs him and it can wait for him to look. A line on Needs You, counted on the menu's mark.
//   handover    The one thing that leads. Said once, in one line, when he opens the conversation (chat/HandoverLine.tsx).
//   interrupt   The lead, with a clock time that arrives before his next likely opening. The same one line, drawn at once and not only
//               on an open. Still one at a time, and still never while he is talking or typing (box/capturing.ts).
//
// THE LANES SHARE THE ITEM. A handover or an interrupt is also a line on Needs You: swiping the line in the conversation takes the line
// out of view and nothing else. A due record is never hidden by anything here.
//
// NOT HERE, AND SAID SO: "irreversible loss" has no caller. Nothing the app holds today marks a thing as lost for good if missed (a
// bill's late fee and a booking's cut-off are not records it keeps), so the only door to the interrupt lane is a clock time. With the
// app shut the same lane is the server's ping (0092), at a moment this phone left it (0112, deliver/moments.ts): the server still does
// not compute his day. On a server without 0112 an interrupt is in the app only, as it was.
import type { Need } from "../today/needsQueue";

export type Lane = "receipt" | "needs" | "handover" | "interrupt";

export interface LaneCtx {
  /** Now, in milliseconds. */
  now: number;
  /** When he is next likely to open the app (deliver/opens.ts). */
  nextOpen: number;
  /** It is the one line that leads the queue. Only the lead is ever handed over or interrupts: one at a time. */
  lead: boolean;
}

/** Whether a thing's time is a real clock time that will pass before he is next likely here. A day-grain due date ("Due Today") is
 *  not one: its hour was never said. */
export const beatsNextOpen = (n: Pick<Need, "clock" | "due">, c: Pick<LaneCtx, "now" | "nextOpen">): boolean =>
  !!n.clock && n.due !== undefined && n.due > c.now && n.due <= c.nextOpen;

export function laneOf(n: Need, c: LaneCtx): Lane {
  if (n.cls === "update") return "receipt";
  if (!c.lead) return "needs";
  return beatsNextOpen(n, c) ? "interrupt" : "handover";
}

/** Every lane but the receipt keeps its line on Needs You. */
export const staysInNeeds = (lane: Lane): boolean => lane !== "receipt";
