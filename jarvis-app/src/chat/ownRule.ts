// WHICH CHANGES ASK (Dave, 26 December 2026: "Respect his settled tiers exactly: his own words save tasks, notes, reminders, paid expenses
// and Waiting items at once, and his own calendar events save directly; agent-proposed events, delete, contacting someone and spending take
// the approval card."). One table, read by every door his words come in by, so a change is never free at one and a card at another.
//
//   card    always a card, whatever he has set: a delete, a cancel, a decision taken back, a bill or a subscription (it is money owed), and words to somebody
//           (the card is where he reads exactly what they will get, and his tap on it is what opens Messages or the draft).
//   free    done at once, with its receipt and its Undo. What a person tells the app to keep is kept, for every account: it is the app doing
//           what it was told, as the capture box always has, and it is not one of his tiers given to other people (docs/catalog/POWER-MATRIX.md).
//   ask     a card, because he has set that kind to Ask Me. The two kinds with a setting are adding and moving an event he typed.
//   never   not done, and the line says where to change it.
//
// It is about HIS OWN words. A paste, a guessed reading and anything an assistant came up with is a card (`own: false`). Pure: the tiers are
// handed in at the moment of the change.
import type { Power, PowerAction, Tier } from "./power";
import type { ProposalContent } from "./tools/proposals";

export type Rule = Tier | "card";
export interface Ruled { rule: Rule; /** Which of his settings decided, when one did. */ by?: PowerAction }

const STRICT: Rule[] = ["never", "card", "ask", "free"];
const strictest = (all: Ruled[]): Ruled => all.reduce((a, b) => (STRICT.indexOf(b.rule) < STRICT.indexOf(a.rule) ? b : a), { rule: "free" });

/** What always asks, whatever he has set and whoever's words it is made of. The conversation goes by it (ruleFor), and so does the last door before
 *  the change is made (tools/approval.ts), so the two can never come to differ. */
export function alwaysAsks(c: ProposalContent): boolean {
  switch (c.kind) {
    case "delete_tasks": case "cancel_events": case "revoke_decision": case "delete_record": return true;
    // A subscription is a bill that keeps coming, and is asked about as a bill is.
    case "add_sub": return true;
    // The word about a move he asked for in the same breath is put in the composer behind the move, and nothing leaves until he sends it.
    case "draft_message": return !!c.medium;
    // What a bill comes to, or when it is due, is money owed: it is read before it changes, as adding one is.
    case "edit": return c.of === "bill";
    case "save": return c.plan.some((p) => p.kind === "bill");
    default: return false;
  }
}

/** A tap on a SUGGESTION is his yes to being shown it, and never his yes to one of these (the team's agreement, 22 December 2026: "a tap on a suggestion never
 *  silently becomes an approval for delete, contact, spend or calendar"). It opens the card for it, whatever he has set. */
export const ownCard = (c: ProposalContent): boolean => alwaysAsks(c) || c.kind === "move_event" || c.kind === "protect" || c.kind === "draft_message" || (c.kind === "edit" && c.of === "event") || (c.kind === "save" && c.plan.some((p) => p.kind === "event"));

export function ruleFor(c: ProposalContent, power: Power, own: boolean): Ruled {
  const tier = (by: PowerAction): Ruled => ({ rule: power[by], by });
  const said = ((): Ruled => {
    // Several things in one save: the strictest of them holds for the whole. An event whose day or time was a guess is not his words yet.
    if (c.kind === "save") return strictest(c.plan.map((p) => p.kind === "event" ? (p.unsure ? strictest([tier("eventAdd"), { rule: "card" }]) : tier("eventAdd")) : { rule: p.kind === "bill" ? "card" as const : "free" as const }));
    if (alwaysAsks(c)) return { rule: "card" };
    switch (c.kind) {
      case "move_event": return tier("eventMove");
      // Its name, its place or how long it runs: a change to his calendar by his own words, under the same setting as its hour.
      case "edit": return c.of === "event" && c.set.act !== "note" && c.set.act !== "alert" ? tier("eventMove") : { rule: "free" };
      // A task, a change to one, what he waits for, a set he says between two lifts, a decision, a correction, and words put in the composer
      // for him to read: nothing leaves, and every one of them can be taken back.
      default: return { rule: "free" };
    }
  })();
  // "Adding an event you typed" set to Never says nothing about words he pasted: those are a card at every setting, and his tap is his own hand.
  // A change to one already on his calendar is refused under Never whoever's words they are (POWER-MATRIX.md, table 2).
  const refused = said.rule === "never" && (own || said.by !== "eventAdd");
  return own || refused || (c.kind === "draft_message" && !c.medium) ? said : { ...said, rule: "card" };
}
