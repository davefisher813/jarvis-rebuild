import OptionsSheet from "../shared/OptionsSheet";
import { showToast } from "../shared/toast";
import type { ProposalStore } from "./tools/proposals";
import { POWER_SCOPE, POWER_WORDS, TIER_MEANS, TIER_WORDS, type Power, type PowerAction, type Tier } from "./power";

// THE TWO SHEETS THAT SET HOW MUCH IT DOES WITHOUT ASKING. They were drawn inside the chat's own Permissions sheet; What HAiGEN May Do
// (Settings B, 25 December 2026) sets the same two things, so they are one place now and neither screen has a copy.

/** His own typed words, in his three tiers (Dave, 24 December 2026). */
export function TierSheet({ action, power, set, onClose, onDone }: { action: PowerAction; power: Power; set: (a: PowerAction, t: Tier) => void; onClose: () => void; onDone: () => void }) {
  return <OptionsSheet title={POWER_WORDS[action]} onClose={onClose} rows={[
    { key: "scope", icon: "text", label: POWER_SCOPE[0] },
    { key: "floor", icon: "hand", label: POWER_SCOPE[1] },
    ...(["free", "ask", "never"] as Tier[]).map((t) => ({
      key: t, icon: t === "free" ? "check" as const : t === "ask" ? "hand" as const : "off" as const,
      label: TIER_WORDS[t], value: power[action] === t ? "Now" : TIER_MEANS[t],
      onClick: () => { set(action, t); onDone(); },
    })),
  ]} />;
}

/** The free inbox grant (his approval ruling of 18 December, item 2). */
export function InboxGrantSheet({ store, onClose, onDone }: { store: ProposalStore; onClose: () => void; onDone: () => void }) {
  const grant = async (on: boolean) => {
    if (await store.limits.syncGrant(on ? "allow" : "revoke")) store.invalidate();
    else showToast({ error: true, message: "Couldn’t save tool settings" });
    onDone();
  };
  return <OptionsSheet title="My Task Inbox" onClose={onClose} rows={[
    { key: "scope", icon: "task", label: "HAiGEN · Add, move or complete my own inbox tasks" },
    { key: "others", icon: "hand", label: "Everything else still needs approval" },
    { key: "time", icon: "clock", label: "Up to five changes in 30 days · Review again to renew" },
    { key: "report", icon: "clock", label: "Morning Report at 7 AM · Review within 12 hours" },
    { key: "allow", icon: "check", label: "You’re Free", onClick: () => grant(true) },
    { key: "revoke", icon: "hand", label: "Ask Me", onClick: () => grant(false) },
  ]} />;
}
