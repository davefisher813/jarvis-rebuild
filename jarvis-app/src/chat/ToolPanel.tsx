import { LineGlyph } from "../shared/lineIcons";
import { useState } from "react";
import OptionsSheet from "../shared/OptionsSheet";
import { TOOL_NAMES, type ToolName } from "./tools/registry";
import { TOOL_GROUPS } from "./tools/toolGroups";
import type { ProposalStore } from "./tools/proposals";
import { showToast } from "../shared/toast";
import { ByFreedom, CoreSheet, type FreedomRow } from "../core/picks";
import { POWER_ACTIONS, POWER_WORDS, usePower, type PowerAction } from "./power";
import { InboxGrantSheet, TierSheet } from "./powerSheets";

export default function ToolPanel({ store, history, close, agents }: {
  agents?: () => void; store: ProposalStore; history: () => void; close: () => void;
}) {
  const [grant, setGrant] = useState(false);
  const [target, setTarget] = useState<{ keys: readonly ToolName[]; block: boolean } | null>(null);
  // His own typed words (24 December 2026: how much the app does without asking is each user's setting, in his three tiers).
  const power = usePower();
  const [own, setOwn] = useState<PowerAction | null>(null);
  const limits = store.limits;
  const version = limits.version;
  const allowed = (name: ToolName) => limits.allows(name, version);
  /** A switch is on while every tool behind it is. */
  const on = (keys: readonly ToolName[]) => keys.every(allowed);
  if (own) return <TierSheet action={own} power={power.power} set={power.set} onClose={close} onDone={() => setOwn(null)} />;
  if (grant) return <InboxGrantSheet store={store} onClose={close} onDone={() => setGrant(false)} />;
  if (target) return <OptionsSheet title={target.block ? "Turn Off Tools" : "Restore Tools"} onClose={close} rows={[
    { key: "scope", icon: "browser", label: "This browser only · Commands and model context unchanged" },
    { key: "impact", icon: "info", label: "Pending cards close · Started work may finish" },
    { key: "confirm", icon: target.block ? "off" : "check", label: target.block ? "Turn Off" : "Restore Standard Access", onClick: () => {
      if (limits.restrict(target.keys, target.block)) store.invalidate();
      else showToast({ error: true, message: "Couldn’t save tool settings" });
      setTarget(null);
    } },
    { key: "cancel", icon: "cancel", label: "Cancel", onClick: () => setTarget(null) },
  ]} />;
  // h · Permissions, A, By freedom (Dave's final picks, 2026-12-18): "Show Free first, then Ask me and Never. Expand the exact account
  // and actions in each." Every row is a fact this panel already holds, sorted by what can happen without a tap. The four "always the
  // card" lines are Dave's "You're free" ruling of 2026-12-18, item 2, in his words.
  const acct = "HAiGEN on this browser";
  const inboxFree = (allowed("create_task") || allowed("update_task")) && !!limits.remaining;
  const freedom: FreedomRow[] = [
    ...TOOL_GROUPS.filter((g) => g.reads).map((g): FreedomRow => ({ key: g.key, account: acct, action: g.label, freedom: on(g.tools) ? "free" : "never", onTap: () => setTarget({ keys: g.tools, block: on(g.tools) }) })),
    // HIS OWN WORDS ARE DONE AT ONCE (Dave, 26 December 2026: "his own words save tasks, notes, reminders, paid expenses and Waiting items at once"),
    // with a receipt and an Undo. Only his calendar has a tier of its own below.
    { key: "own-rest", account: "Your own words", action: "Tasks, Reminders, Notes, Facts, Decisions, What You Spent and What You’re Waiting On", freedom: "free" },
    ...(inboxFree ? [{ key: "inbox", account: acct, action: "Add, Move or Complete My Own Inbox Tasks · " + limits.remaining + " Left", freedom: "free" as const, onTap: () => setGrant(true) }] : []),
    // The same kinds of work when the idea is not his: a card, always.
    ...TOOL_GROUPS.filter((g) => !g.reads).map((g): FreedomRow => ({ key: "w-" + g.key, account: "What HAiGEN thinks of by itself", action: g.label + (inboxFree && g.key === "tasks" ? " Outside My Inbox" : ""), freedom: on(g.tools) ? "ask" : "never", onTap: () => setTarget({ keys: g.tools, block: on(g.tools) }) })),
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
    { key: "stop", icon: "off" as const, label: "Turn Off All Tools", onClick: () => setTarget({ keys: TOOL_NAMES, block: true }) },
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
