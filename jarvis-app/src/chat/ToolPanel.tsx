import { useState } from "react";
import OptionsSheet from "../shared/OptionsSheet";
import { READ_TOOL_NAMES, WRITE_TOOL_NAMES, TOOL_NAMES, type ToolName } from "./tools/registry";
import type { ProposalStore } from "./tools/proposals";
import { showToast } from "../shared/toast";
import { ByFreedom, CoreSheet, type FreedomRow } from "../core/picks";

const labels: Record<ToolName, string> = {
  search_items: "Search Across Areas", read_document: "Open Documents", get_schedule: "Read Schedule",
  search_email: "Search Email", recall_facts: "Recall Facts", get_activity: "Read Activity",
  create_task: "Add Tasks", update_task: "Change Tasks", capture_decision: "Record Decisions",
};

export default function ToolPanel({ store, history, close, agents }: {
  agents?: () => void; store: ProposalStore; history: () => void; close: () => void;
}) {
  const [grant, setGrant] = useState(false);
  const [group, setGroup] = useState<"reads" | "writes" | null>(null);
  const [target, setTarget] = useState<{ keys: readonly ToolName[]; block: boolean } | null>(null);
  const limits = store.limits;
  const version = limits.version;
  const allowed = (name: ToolName) => limits.allows(name, version);
  if (grant) return <OptionsSheet title="My Task Inbox" onClose={close} rows={[
    { key: "scope", label: "HAiGEN on this browser · Add, move or complete my own inbox tasks" },
    { key: "others", label: "Everything else still needs approval" },
    { key: "time", label: "Up to five changes in 30 days · Review again to renew" },
    { key: "allow", label: "You’re Free", onClick: () => {
      if (limits.grantInbox(true)) store.invalidate();
      else showToast({ message: "Couldn’t save tool settings" });
      setGrant(false);
    } },
    { key: "revoke", label: "Ask Me", onClick: () => {
      if (limits.grantInbox(false)) store.invalidate();
      else showToast({ message: "Couldn’t save tool settings" });
      setGrant(false);
    } },
  ]} />;
  if (target) return <OptionsSheet title={target.block ? "Turn Off Tools" : "Restore Tool"} onClose={close} rows={[
    { key: "scope", label: "This browser only · Commands and model context unchanged" },
    { key: "impact", label: "Pending cards close · Started work may finish" },
    { key: "confirm", label: target.block ? "Turn Off" : "Restore Standard Access", onClick: () => {
      if (limits.restrict(target.keys, target.block)) store.invalidate();
      else showToast({ message: "Couldn’t save tool settings" });
      setTarget(null);
    } },
    { key: "cancel", label: "Cancel", onClick: () => setTarget(null) },
  ]} />;
  if (group) return <OptionsSheet title={group === "reads" ? "Lookups" : "Changes"} onClose={close} rows={[
    ...(group === "reads" ? READ_TOOL_NAMES : WRITE_TOOL_NAMES).map(k => ({
      key: k, label: labels[k], value: allowed(k) ? (group === "reads" ? "On" : "Ask me") : "Off",
      onClick: () => setTarget({ keys: [k], block: allowed(k) }),
    })),
    { key: "back", label: "Back", onClick: () => setGroup(null) },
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
    ...["Delete Anything", "Anything That Contacts Another Person", "Anything That Spends Money"].map((a): FreedomRow => ({ key: a, account: "Always the approval card", action: a, freedom: "ask" })),
    // W15 (Alfred, 2026-12-19, under Dave's "Anything you can decide on, do it"): the calendar row is a proposal right only. "His rule
    // stands that any calendar change takes the approval card unless he orders it himself in plain words, so the card must not claim a
    // freedom the rule denies."
    { key: "Any Calendar Change", account: "Always the approval card", action: "Propose Calendar Changes", freedom: "ask" },
  ];
  const more = [
    ...(agents ? [{ key: "agents", label: "Connected AIs", onClick: agents }] : []),
    { key: "inbox", label: "My Task Inbox", value: !allowed("create_task") && !allowed("update_task") ? "Off" : limits.remaining ? "Free · " + limits.remaining + " Left" : "Ask me", onClick: () => setGrant(true) },
    { key: "history", label: "Recent Receipts", onClick: history },
    { key: "stop", label: "Turn Off All Nine Tools", onClick: () => setTarget({ keys: TOOL_NAMES, block: true }) },
  ];
  return <CoreSheet title={agents ? "Permissions" : "Chat Tools"} onClose={close}>
    <ByFreedom rows={freedom} empty={{ free: "Nothing Runs Without Your Tap", ask: "Nothing Waits for Your Approval", never: "Nothing Is Turned Off" }} />
    <div className="card list-card-ruled hg-freedom-more">
      {more.map((r) => <div key={r.key} className="row" role="button" tabIndex={0} onClick={r.onClick}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); r.onClick(); } }}>
        <div className="row-grow"><div className="conn-name">{r.label}</div></div>
        {"value" in r && r.value && <span className="opt-val">{r.value}</span>}<div className="chev" />
      </div>)}
    </div>
  </CoreSheet>;
}
