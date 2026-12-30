import { actOf, askOf } from "../chat/ask";
import type { ChatMessage } from "../chat/ChatService";
import type { Tier } from "../chat/power";
import type { Seen } from "./behaviour";

// "SAVE MY OWN EVENTS WITHOUT ASKING" (E8b, the easy-for-users list of 28 December 2026: "After the user has approved a counted number of
// their own typed events unchanged, the one suggestion at the foot of Needs You says so with its count and offers 'Save My Own Events
// Without Asking', through the suggestion gate as it stands. No default moves, nothing changes without the user's tap").
//
// WHAT IS COUNTED. Lines of his own conversation: an approval card that held an event read surely from his own typed or spoken words,
// that he approved as it was written. A card holds one exact change and his yes makes exactly it, so an approved card IS an unchanged
// one; a card he waved off, one he took back with Undo, a paste, a guessed reading and anything an assistant proposed are not counted.
// Nothing here asks a model.
//
// WHAT IT OFFERS. One tier of his own, "Add an Event You Typed" (chat/power.ts), from Ask Me to You're Free. It is offered only while that
// tier is Ask Me: with it on Never he has said no, and with it Free there is nothing to offer. It never touches an assistant's tier, a
// move, a cancel or pasted words, and it is never set by anything but his own tap on the suggestion's sheet.
export const OWN_EVENTS_ID = "own-events-ask";
/** How many he must have approved before it is said at all. The gate then asks for more each time he waves the kind off. */
export const OWN_EVENTS_FIRST = 3;
export const OWN_EVENTS_ACTION = "Save My Own Events Without Asking";

/** How many of his own typed events he approved exactly as the card showed them. */
export function ownEventsApproved(messages: readonly ChatMessage[]): number {
  return messages.filter((m) => {
    const a = askOf(m);
    if (!a || a.kind !== "approval" || a.state !== "done" || !a.own || a.pasted || a.by) return false;
    const c = actOf(a.act);
    return !!c && c.kind === "save" && c.plan.length > 0 && c.plan.every((p) => p.kind === "event" && !p.unsure);
  }).length;
}

/** The observation, or null when there is nothing to say: too few, or the tier is not Ask Me. */
export function ownEventsSeen(messages: readonly ChatMessage[], tier: Tier): Seen | null {
  if (tier !== "ask") return null;
  const n = ownEventsApproved(messages);
  if (n < OWN_EVENTS_FIRST) return null;
  return { id: OWN_EVENTS_ID, kind: "ownEvents", count: n, saw: "You Approve Your Own Events as Written", source: "From Event Cards You Approved in Chat",
    impact: `${n} Extra Taps`, action: OWN_EVENTS_ACTION };
}
