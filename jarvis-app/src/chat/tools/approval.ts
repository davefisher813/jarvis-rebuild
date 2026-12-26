// One executor for card taps and the scoped personal inbox grant (Dave, Dec 18).
//
// This is the one module that imports execute.ts, and the hook calls it from the card's button and from nowhere else. It asks the store to
// approve the proposal against the hash the card drew (proposals.ts: open, inside five minutes, the same content, once), and only a yes
// goes on to execute. Every other answer is a reason in words and nothing was changed.
//
// The proposal is not finished here. The thread has still to write its receipt, and the card stays on screen, working, until it has, so
// the person never sees the card vanish before the line that says what happened. The screen ends it (the hook's `settle`) once it has.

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

/** HIS OWN TASK, SAVED AT ONCE (Dave, 26 December 2026; his five calls of 21 December: his own words save a task at once). A new task,
 *  and only a new task, asked for in his own typed or spoken line. It takes the same road a tap takes (the store's approve, bound to the
 *  content's hash, once), so it carries the same receipt and Undo, and it needs no grant and spends none: the five-a-grant inbox limit
 *  (18 December) was written for what an assistant proposes, and it is what put a card in front of him while he was still talking. Chat
 *  Tools switched off for adding tasks is still his no. Never a change to a task, never a decision, never a task that names a contact. */
export async function saveOwnAdd(store: ProposalStore, id: string, deps: WriteDeps): Promise<Approved> {
  const p = store.get(id);
  if (!p || p.state !== "open" || !store.allowed(p) || p.content.kind !== "create_task" || p.content.personId || p.content.origin) {
    return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
  }
  return approveAndRun(store, id, p.hash, deps);
}

/** HE CORRECTS WHAT HE JUST SAID ("the due date is this Friday, not tomorrow"). A correction edits, it never creates (27 October 2026), and
 *  right after a set "Actually six" changes that set: the same for a task. `justMade` is the tasks his own words added in the last few
 *  minutes on this phone, and only one of those is changed this way, and only its day, its words or its priority. Ticking a task off,
 *  and any change to a task he did not just add, is a card as before. */
export async function saveOwnFix(store: ProposalStore, id: string, deps: WriteDeps, justMade: (taskId: string) => boolean): Promise<Approved> {
  const p = store.get(id);
  if (!p || p.state !== "open" || !store.allowed(p) || p.content.kind !== "update_task" || p.content.change.done || !justMade(p.content.taskId)) {
    return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
  }
  return approveAndRun(store, id, p.hash, deps);
}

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
  if (freeVersion !== undefined && !store.limits.reserve(freeVersion)) {
    store.finish(id, false);
    return { ok: false, reason: "changed", message: REFUSED_WORDS.changed };
  }
  const done = await executeProposal(verdict.proposal.content, deps, freeVersion === undefined ? undefined :
    () => store.allowed(verdict.proposal) && store.limits.version === freeVersion);
  if (!done.ok) return { ok: false, reason: "failed", message: done.message };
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
