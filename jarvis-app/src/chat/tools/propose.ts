// WHAT A WRITE TOOL TURNS THE MODEL'S REQUEST INTO (chat box order, 2026-10-24; the whole menu, 26 December 2026). Tier 1. A proposer does not write
// and has no way to: it checks the request against the live record and hands back the exact content, for his card or, where his own words asked for
// it, for the change itself (own.ts, ownRule.ts). The write happens somewhere else entirely (execute.ts, through approval.ts).
//
// proposeNew.ts is what is made, proposeChange.ts what is changed or taken away, proposeKit.ts what both of them check by.
import { makeChanges } from "./proposeChange";
import { makeNew } from "./proposeNew";
import type { ProposeDeps, Proposer } from "./proposeKit";
import type { WriteToolName } from "./registry";

export { rollOf, type Choice, type ProposeDeps, type Proposed, type Proposer } from "./proposeKit";

export function makeProposers(deps: ProposeDeps): Record<WriteToolName, Proposer> {
  return { ...makeNew(deps), ...makeChanges(deps) };
}
