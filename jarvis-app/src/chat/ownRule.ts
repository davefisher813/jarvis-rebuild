// WHICH CHANGES ASK (Dave, 26 December 2026: "Respect his settled tiers exactly: his own words save tasks, notes, reminders, paid expenses
// and Waiting items at once, and his own calendar events save directly; agent-proposed events, delete, contacting someone and spending take
// the approval card."). One table, read by every door his words come in by, so a change is never free at one and a card at another.
//
//   card    always a card, whatever he has set: a delete, a cancel, a decision taken back, a bill (it is money owed).
//   free    done at once, with its receipt and its Undo.
//   ask     a card, because he has set that kind to Ask Me.
//   never   not done, and the line says where to change it.
//
// It is about HIS OWN words. A paste, a guessed reading and anything an assistant came up with is a card before this is ever asked
// (`own: false`). Pure: the tiers are handed in at the moment of the change.
import type { Power, PowerAction, Tier } from "./power";
import type { ProposalContent } from "./tools/proposals";

export type Rule = Tier | "card";
export interface Ruled { rule: Rule; /** Which of his settings decided, when one did. */ by?: PowerAction }

const STRICT: Rule[] = ["never", "card", "ask", "free"];
const strictest = (all: Ruled[]): Ruled => all.reduce((a, b) => (STRICT.indexOf(b.rule) < STRICT.indexOf(a.rule) ? b : a), { rule: "free" });

export function ruleFor(c: ProposalContent, power: Power, own: boolean): Ruled {
  const tier = (by: PowerAction): Ruled => ({ rule: power[by], by });
  const said = ((): Ruled => {
    switch (c.kind) {
      case "delete_tasks": case "cancel_events": case "revoke_decision": return { rule: "card" };
      case "move_event": return tier("eventMove");
      // Several things in one save: the strictest of them holds for the whole.
      case "save": return strictest(c.plan.map((p) => p.kind === "event" ? tier("eventAdd") : p.kind === "bill" ? strictest([{ rule: "card" }, tier("save")]) : tier("save")));
      // A set he says between two lifts is written as he says it, as it was before there were settings for this: a card there would cost him
      // his rest. The one thing his setting can do is stop it.
      case "log_set": case "amend_set": return power.save === "never" ? tier("save") : { rule: "free" };
      // Words put in the composer for him to read. Nothing leaves.
      case "draft_message": return { rule: "free" };
      default: return tier("save");
    }
  })();
  return own || said.rule === "never" || c.kind === "draft_message" ? said : { ...said, rule: "card" };
}
