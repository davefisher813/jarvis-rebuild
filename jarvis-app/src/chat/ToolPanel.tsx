import { LineGlyph, type LineIcon } from "../shared/lineIcons";
import { useState } from "react";
import OptionsSheet from "../shared/OptionsSheet";
import { READ_TOOL_NAMES, WRITE_TOOL_NAMES, TOOL_NAMES, type ToolName } from "./tools/registry";
import type { ProposalStore } from "./tools/proposals";
import { showToast } from "../shared/toast";
import { ByFreedom, CoreSheet, type FreedomRow } from "../core/picks";
import { POWER_ACTIONS, POWER_SCOPE, POWER_WORDS, TIER_MEANS, TIER_WORDS, usePower, type PowerAction, type Tier } from "./power";

const labels: Record<ToolName, string> = {
  search_items: "Search Across Areas", read_document: "Open Documents", get_schedule: "Read Schedule",
  search_email: "Search Email", recall_facts: "Recall Facts", get_activity: "Read Activity",
  create_task: "Add Tasks", update_task: "Change Tasks", capture_decision: "Record Decisions",
};

const ICON: Record<ToolName, LineIcon> = {
  search_items: "search", read_document: "file", get_schedule: "calendar", search_email: "mail", recall_facts: "brain", get_activity: "history",
  create_task: "add", update_task: "task", capture_decision: "flag",
};

export default function ToolPanel({ store, history, close, agents }: {
  agents?: () => void; store: ProposalStore; history: () => void; close: () => void;
}) {
  const [grant, setGrant] = useState(false);
  const [group, setGroup] = useState<"reads" | "writes" | null>(null);
  const [target, setTarget] = useState<{ keys: readonly ToolName[]; block: boolean } | null>(null);
  // His own typed words (24 December 2026: how much the app does without asking is each user's setting, in his three tiers).
  const power = usePower();
  const [own, setOwn] = useState<PowerAction | null>(null);
  const limits = store.limits;
  const version = limits.version;
  const allowed = (name: ToolName) => limits.allows(name, version);
  if (own) return <OptionsSheet title={POWER_WORDS[own]} onClose={close} rows={[
    { key: "scope", icon: "text", label: POWER_SCOPE[0] },
    { key: "floor", icon: "hand", label: POWER_SCOPE[1] },
    ...(["free", "ask", "never"] as Tier[]).map((t) => ({
      key: t, icon: t === "free" ? "check" as const : t === "ask" ? "hand" as const : "off" as const,
      label: TIER_WORDS[t], value: power.power[own] === t ? "Now" : TIER_MEANS[t],
      onClick: () => { power.set(own, t); setOwn(null); },
    })),
  ]} />;
  if (grant) return <OptionsSheet title="My Task Inbox" onClose={close} rows={[
    { key: "scope", icon: "task", label: "HAiGEN on this browser · Add, move or complete my own inbox tasks" },
    { key: "others", icon: "hand", label: "Everything else still needs approval" },
    { key: "time", icon: "clock", label: "Up to five changes in 30 days · Review again to renew" },
    { key: "allow", icon: "check", label: "You’re Free", onClick: () => {
      if (limits.grantInbox(true)) store.invalidate();
      else showToast({ error: true, message: "Couldn’t save tool settings" });
      setGrant(false);
    } },
    { key: "revoke", icon: "hand", label: "Ask Me", onClick: () => {
      if (limits.grantInbox(false)) store.invalidate();
      else showToast({ error: true, message: "Couldn’t save tool settings" });
      setGrant(false);
    } },
  ]} />;
  if (target) return <OptionsSheet title={target.block ? "Turn Off Tools" : "Restore Tool"} onClose={close} rows={[
    { key: "scope", icon: "browser", label: "This browser only · Commands and model context unchanged" },
    { key: "impact", icon: "info", label: "Pending cards close · Started work may finish" },
    { key: "confirm", icon: target.block ? "off" : "check", label: target.block ? "Turn Off" : "Restore Standard Access", onClick: () => {
      if (limits.restrict(target.keys, target.block)) store.invalidate();
      else showToast({ error: true, message: "Couldn’t save tool settings" });
      setTarget(null);
    } },
    { key: "cancel", icon: "cancel", label: "Cancel", onClick: () => setTarget(null) },
  ]} />;
  if (group) return <OptionsSheet title={group === "reads" ? "Lookups" : "Changes"} onClose={close} rows={[
    ...(group === "reads" ? READ_TOOL_NAMES : WRITE_TOOL_NAMES).map(k => ({
      key: k, icon: ICON[k], label: labels[k], value: allowed(k) ? (group === "reads" ? "On" : "Ask me") : "Off",
      onClick: () => setTarget({ keys: [k], block: allowed(k) }),
    })),
    { key: "back", icon: "back", label: "Back", onClick: () => setGroup(null) },
  ]} />;
  // h · Permissions, A, By freedom (Dave's final picks, 2026-12-18): "Show Free first, then Ask me and Never. Expand the exact account
  // and actions in each." Every row is a fact this panel already holds, sorted by what can happen without a tap. The four "always the
  // card" lines are Dave's "You're free" ruling of 2026-12-18, item 2, in his words.
  const acct = "HAiGEN on this browser";
  const inboxFree = (allowed("create_task") || allowed("update_task")) && !!limits.remaining;
  const freedom: FreedomRow[] = [
    ...READ_TOOL_NAMES.map((k): FreedomRow => ({ key: k, account: acct, action: labels[k], freedom: allowed(k) ? "free" : "never", onTap: () => setTarget({ keys: [k], block: allowed(k) }) })),
    ...(inboxFree ? [{ key: "inbox", account: acct, action: "Add, Move or Complete My Own Inbox Tasks · " + limits.remaining + " Left", freedom: "free" as const, onTap: () => setGrant(true) }] : []),
    ...WRITE_TOOL_NAMES.map((k): FreedomRow => ({ key: "w-" + k, account: acct, action: labels[k] + (inboxFree && k !== "capture_decision" ? " Outside My Inbox" : ""), freedom: allowed(k) ? "ask" : "never", onTap: () => setTarget({ keys: [k], block: allowed(k) }) })),
    ...POWER_ACTIONS.map((k): FreedomRow => ({ key: "own-" + k, account: "Your own words", action: POWER_WORDS[k], freedom: power.power[k], onTap: () => setOwn(k) })),
    ...["Delete Anything", "Anything That Contacts Another Person", "Anything That Spends Money"].map((a): FreedomRow => ({ key: a, account: "Always the approval card", action: a, freedom: "ask" })),
    // W15 (Alfred, 2026-12-19, under Dave's "Anything you can decide on, do it"): the calendar row is a proposal right only. "His rule
    // stands that any calendar change takes the approval card unless he orders it himself in plain words, so the card must not claim a
    // freedom the rule denies."
    { key: "Any Calendar Change", account: "Always the approval card", action: "Propose Calendar Changes", freedom: "ask" },
  ];
  const more = [
    ...(agents ? [{ key: "agents", icon: "ai" as const, label: "Connected AIs", onClick: agents }] : []),
    { key: "inbox", icon: "task" as const, label: "My Task Inbox", value: !allowed("create_task") && !allowed("update_task") ? "Off" : limits.remaining ? "Free · " + limits.remaining + " Left" : "Ask me", onClick: () => setGrant(true) },
    { key: "history", icon: "history" as const, label: "Recent Receipts", onClick: history },
    { key: "stop", icon: "off" as const, label: "Turn Off All Nine Tools", onClick: () => setTarget({ keys: TOOL_NAMES, block: true }) },
  ];
  return <CoreSheet title={agents ? "Permissions" : "Chat Tools"} onClose={close}>
    <ByFreedom rows={freedom} empty={{ free: "Nothing Runs Without Your Tap", ask: "Nothing Waits for Your Approval", never: "Nothing Is Turned Off" }} />
    <div className="card list-card-ruled hg-freedom-more">
      {more.map((r) => <div key={r.key} className="row" role="button" tabIndex={0} onClick={r.onClick}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); r.onClick(); } }}>
        <LineGlyph name={r.icon} />
        <div className="row-grow"><div className="conn-name">{r.label}</div></div>
        {"value" in r && r.value && <span className="opt-val">{r.value}</span>}<div className="chev" />
      </div>)}
    </div>
  </CoreSheet>;
}
