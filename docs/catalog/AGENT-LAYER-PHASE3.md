# The agent layer, Phase 3: execution behind his card

HAiGEN code seat, 2026-12-19. Astra's build order, step 3: "connect execution to the existing approval flow, permissions, record and
Undo." Built on Phases 1 and 2 (`AGENT-LAYER-PHASE1.md`, `AGENT-LAYER-PHASE2.md`). Dave's ruling of 18 December governs: "Keep unattended
remote execution off." So an outside agent never writes. It asks; the request waits on the AI Hub as a card; Dave's tap decides; the app
makes the change with the same executor, record and Undo as a chat card.

## What landed

| Part | Where | Proof |
| --- | --- | --- |
| Schema | `jarvis-core/supabase/migrations/0076_agent_execution.sql` (needs 0074 and 0075) | `jarvis-core/supabase/tests/execution.sh`: 56 checks on a local Postgres 16, the whole chain, rollback and forward. `continuity.sh` and `coordination.sh` still pass. |
| Rollback | `jarvis-core/supabase/rollback/0076_agent_execution_down.sql` | In `execution.sh`. |
| Gateway | `preflight`, `request`, `request.status`, `request.withdraw` in `src/substrate/gateway/` | `src/substrate/gateway/execution.test.ts` |
| The card | Requests lead Waiting on You on the Hub's Agents tab; a tap opens `src/hub/RequestSheet.tsx` | `src/hub/RequestSheet.test.tsx` (8), light and dark renders at 390 |
| The write | `chat/tools/agentRequests.ts` (the card's content), `approveRequestAndRun` in `chat/tools/approval.ts`, `useAgentRequests` in `chat/tools/useChatTools.ts` | `src/chat/tools/agentRequests.test.ts` holds the order: the server's yes, then the write, from one Approve |

## What an agent can ask for

Three operations, the chat's own three proposals and nothing else: `task.create` (words, a due date, high or low priority),
`task.update` (the task as the agent saw it, and the change), `decision.capture`. Anything else is `SCOPE_DENIED`. Delete, contacting a
person, spending and calendar changes are not on the menu at all (the ruling keeps them behind a card; for an agent, they are not offered).

## The rules, in the database

- **Ask first, see the answer.** `preflight` says whether an operation is allowed for this assistant and that it needs his card, before
  anything is asked: `NOT_OFFERED`, `CAPABILITY_UNVERIFIED`, `MODE_CEILING` (read-only), `HELD`.
- **One request, one id.** The same `request_id` with the same payload is a replay; with a different payload it is `IDEMPOTENCY_CONFLICT`.
  A payload carrying `status` or `approved` is refused.
- **His tap is bound to what he saw.** The card sends back the payload's hash; a different hash is `REVIEW_CHANGED`. Seven days, one
  use. A double tap is a replay.
- **A stale request never runs.** Expired, a revoked connection, a hold on its work, or any ruling or hold recorded after it was asked:
  the tap is refused (`APPROVAL_EXPIRED`, `CONNECTION_REVOKED`, `HELD`, `STALE_SCOPE`) and the request is marked stale with the reason.
  Revoking a connection cancels its pending requests.
- **The AI switch.** Off, or off by an admin, refuses the tap.
- **The agent hears back.** The app settles every approved request: done (with the receipt), failed (with the reason), or changed. Undo
  marks it undone. A tap whose page closed before it reported is checked against the record on the next visit and settled; it is never
  run a second time.

## On the card

The change in its own words, what it is (Add a Task, Change a Task, Save a Decision), who asked, for which work, and why. Each line of the
change (a due date with what it was, a priority, done) on its own row. A change to a task is drawn against the task as it is now: a task
that is gone, already done, or no longer what the agent saw cannot be approved, and the card says so. Approve is named for what it does
(Add Task, Move Task, Save Decision); Decline stands by itself under the card. A new task records the request it came from (source
"Asked for by an assistant").

## Found and fixed while building

- The request record carried an `error` field, null when fine. The app's command reader takes any top-level `error` key as a refusal,
  so every approval would have read "Couldn't Reach HAiGEN". The record's own failure words now ride as `failure`.
- Priority is the app's two (high, low); 0076 and the gateway had a third.

## Not done here

- 0074, 0075 and 0076 are not applied to the live database. Whoever holds it applies them in order after a backup (Alfred's lane).
  Until then the Hub shows no requests and the gateway's new methods answer unavailable.
- Phase 4 (verification: approved, implemented, tested, merged, deployed, verified; While You Were Away as proof) is next.
