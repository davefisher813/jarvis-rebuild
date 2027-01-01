// One executor for card taps and the scoped personal inbox grant (Dave, Dec 18).
//
// This is the one module that imports execute.ts, and the hook calls it from the card's button and from nowhere else. It asks the store to
// approve the proposal against the hash the card drew (proposals.ts: open, inside five minutes, the same content, once), and only a yes
// goes on to execute. Every other answer is a reason in words and nothing was changed.
//
// The proposal is not finished here. The thread has still to write its receipt, and the card stays on screen, working, until it has, so
// the person never sees the card vanish before the line that says what happened. The screen ends it (the hook's `settle`) once it has.

import { alwaysAsks } from "../ownRule";
import { eligible } from "./freedom";
import { executeProposal, type Executed, type WriteDeps } from "./execute";
import type { ApprovalVerdict, ProposalContent, ProposalStore } from "./proposals";

type Refused = Extract<ApprovalVerdict, { ok: false }>["reason"];

/** What the person is told when a tap does nothing. Every one of them says nothing was changed, because that is true. */
export const REFUSED_WORDS: Record<Refused, string> = {
  gone: "That card is gone · Nothing was changed",
  not_open: "That one was already handled · Nothing was changed",
  expired: "That card timed out · Nothing was changed",
  changed: "That card changed since you saw it · Nothing was changed",
  superseded: "A newer card replaced that one · Nothing was changed",
};

export type Approved =
  | (Extract<Executed, { ok: true }> & { proposalId: string })
  | { ok: false; reason: Refused | "failed"; message: string };

/** The person tapped a card. `shownHash` is the hash of the content that card drew. */
export async function approveAndRun(store: ProposalStore, id: string, shownHash: string, deps: WriteDeps, freeVersion?: number): Promise<Approved> {
  if (freeVersion !== undefined) {
    const p = store.get(id);
    if (!p || !store.allowed(p) || p.state !== "open" || p.hash !== shownHash ||
        !store.limits.remaining || freeVersion !== store.limits.version) {
      return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
    }
    const t = p.content.kind === "update_task" ? await deps.task(p.content.taskId) : null;
    if (!eligible(p.content, t)) return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
  }
  const verdict = await store.approve(id, shownHash);
  if (!verdict.ok) return { ok: false, reason: verdict.reason, message: REFUSED_WORDS[verdict.reason] };
  if (!store.allowed(verdict.proposal)) {
    store.finish(id, false);
    return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
  }
  const content = verdict.proposal.content;
  // Always reserve the local slot before asking for the account-wide slot.
  if (freeVersion !== undefined && !store.limits.reserve(freeVersion)) {
    store.finish(id, false);
    return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
  }
  const reservation = freeVersion === undefined ? undefined : await store.limits.take(freeVersion,
    content.kind === "create_task" ? "add" : content.kind === "update_task" && content.change.done ? "complete" : "move");
  if (freeVersion !== undefined && !reservation) {
    store.finish(id, false);
    return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
  }
  const done = await executeProposal(verdict.proposal.content, deps, freeVersion === undefined ? undefined :
    () => store.allowed(verdict.proposal) && store.limits.version === freeVersion);
  if (!done.ok) {
    await reservation?.release();
    return { ok: false, reason: "failed", message: done.message };
  }
  return { ...done, proposalId: id };
}

/** The server's answer to his tap on an agent's card (0076 request_decide): approved, or why not, in words. */
export type RequestVerdict = { ok: true } | { ok: false; message: string };

/** An outside agent's request (the agent layer, Phase 3). The card is the Hub's; the server holds the approval (the exact payload under its
 *  hash, seven days, one use, the AI switch, a revoked connection, a hold or a newer ruling), and only its yes goes on to the same executor,
 *  with the same record and Undo, as a chat card. `content` is what the card drew (agentRequests.ts). */
export async function approveRequestAndRun(decide: () => Promise<RequestVerdict>, content: ProposalContent, deps: WriteDeps): Promise<Executed> {
  const verdict = await decide();
  if (!verdict.ok) return { ok: false, message: verdict.message };
  return executeProposal(content, deps);
}

/** HIS OWN WORDS, DONE AT ONCE (Dave, 26 December 2026). What he said himself, under a setting of his own that says free (chat/ownRule.ts):
 *  no card, the same executor, the same receipt and Undo. `allowed` reads his setting at this moment, so one he changed a second ago holds.
 *  What always asks can never come in by this door, whoever calls it. */
export async function runOwnWords(content: ProposalContent, deps: WriteDeps, allowed: () => boolean): Promise<Executed> {
  if (alwaysAsks(content) || !allowed()) return { ok: false, message: "That one needs your OK · Nothing was changed" };
  return executeProposal(content, deps);
}
