import { useState } from "react";
import OptionsSheet from "../shared/OptionsSheet";
import { READ_TOOL_NAMES, WRITE_TOOL_NAMES, TOOL_NAMES, type ToolName } from "./tools/registry";
import type { ProposalStore } from "./tools/proposals";
import { showToast } from "../shared/toast";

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
  return <OptionsSheet title={agents ? "Permissions" : "Chat Tools"} onClose={close} rows={[
    ...(agents ? [{ key: "agents", label: "Connected AIs", onClick: agents }] : []),
    { key: "inbox", label: "My Task Inbox", value: !allowed("create_task") && !allowed("update_task") ? "Off" : limits.remaining ? "Free · " + limits.remaining + " Left" : "Ask me", onClick: () => setGrant(true) },
    { key: "history", label: "Recent Receipts", onClick: history },
    { key: "read", label: "Lookups", value: String(READ_TOOL_NAMES.filter(allowed).length), onClick: () => setGroup("reads") },
    { key: "write", label: "Changes", value: "Tool access", onClick: () => setGroup("writes") },
    { key: "stop", label: "Turn Off All Nine Tools", onClick: () => setTarget({ keys: TOOL_NAMES, block: true }) },
  ]} />;
}
