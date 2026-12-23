// WHAT THIS CONVERSATION SAYS, ON OPEN (the Inbox pick, "summarise when a message is opened"; Dave, 22 December 2026: "ALL of his picks go
// into the build"). The reading is the thread brief the app already makes (messages/threadBrief.ts ensureThreadBrief): one call per
// content revision, cached by mailbox, shared with every other caller. The gate is the composer's own (coverageGate): AI Off or the
// admin's switch shows nothing at all, not even a cached reading, and On Request shows a cached reading and never makes one, because
// opening a message is not asking for AI. A read that fails says nothing: the message itself is on screen.
import { useEffect, useMemo, useState } from "react";
import type { SourceInput } from "../messages/briefSource";
import { ensureThreadBrief, type ThreadBriefAI } from "../messages/threadBrief";
import type { RpcClient } from "../substrate/commands/errors";
import { coverageGate, threadSources } from "./useEmailReplyRequirements";

export function useThreadSummary(a: {
  client: RpcClient | null;
  ai: ThreadBriefAI | null | undefined;
  userId: string;
  account: string;
  threadId: string | null;
  selfEmails: readonly string[];
  /** The message's own text has landed, so the thread's words are there to read. */
  ready: boolean;
}): string | null {
  const gate = coverageGate(a.ai);
  const key = gate.show && a.ready && a.client && a.threadId ? [a.userId, a.account, a.threadId, gate.read ? "r" : "c"].join("␟") : "";
  const [found, setFound] = useState<{ key: string; summary: string | null } | null>(null);
  const selfKey = useMemo(() => a.selfEmails.join(","), [a.selfEmails]);
  useEffect(() => {
    if (!key || !a.client || !a.ai || !a.threadId) return;
    let on = true;
    const client = a.client, ai = a.ai, threadId = a.threadId;
    void (async () => {
      const t = await threadSources(client, threadId, () => on);
      if (!on || !t) return;
      const read = (messages: SourceInput[], available: boolean) => ensureThreadBrief({
        ai: { available, complete: ai.complete }, scope: { userId: a.userId, account: a.account }, threadId, subject: t.subject, messages, selfEmails: a.selfEmails,
      });
      // The cache first, with no call and no bodies fetched.
      const hit = await read(t.quick, false);
      const b = hit.brief ?? (gate.read ? (await read(await t.full(), true)).brief : null);
      if (on) setFound({ key, summary: b?.summary.trim() || null });
    })();
    return () => { on = false; };
  }, [key, selfKey]);
  return found && found.key === key ? found.summary : null;
}
