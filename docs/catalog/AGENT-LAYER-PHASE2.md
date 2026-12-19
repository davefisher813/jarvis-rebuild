# The agent layer, Phase 2: coordination

HAiGEN code seat, 2026-12-19. Astra's build order, step 2: "Add claims, accepted handoffs, question routing, response receipts
and replayable events. Test an offline receiver, two simultaneous claims and an answer delivered twice." Built on Phase 1
(`AGENT-LAYER-PHASE1.md`). Alfred is the route for anything the proposals do not settle.

## What landed

| Part | Where | Proof |
| --- | --- | --- |
| Schema | `jarvis-core/supabase/migrations/0075_agent_coordination.sql` (needs 0074) | `jarvis-core/supabase/tests/coordination.sh`: 88 checks on a local Postgres 16, the whole chain, rollback and forward twice. `continuity.sh` (49) and `substrate.sh` still pass. |
| Rollback | `jarvis-core/supabase/rollback/0075_agent_coordination_down.sql` | In `coordination.sh`: it gives 0074's functions their names back. |
| Gateway | eight methods, three error codes, in `src/substrate/gateway/` | `src/substrate/gateway/coordination.test.ts` |
| AI Hub | Dave's questions lead Waiting on You; a tap opens `src/hub/QuestionSheet.tsx` | `src/hub/QuestionSheet.test.tsx`, light and dark renders at 390 |

## The three hard cases, proven

- **Two simultaneous claims.** Two sessions claim the same item at once; exactly one wins lease 1, the other is refused.
- **An offline receiver.** Astra offers a handoff to Gemini, which has never connected. Nothing moves: the work stays Astra's,
  visible, and Astra stays accountable. When Gemini checks in, the offer is in its inbox with the objective, what changed, the
  last verified state, the remaining steps and the proof required.
- **An answer delivered twice.** The same answer again is a replay: it changes nothing, writes no event and wakes nothing. A
  different answer to an answered question is refused.

## The schema (additive)

| Table | Holds | From |
| --- | --- | --- |
| `work_claim` | One lease per work item: holder, lease version, expiry. Kept beside the item so renewing it every two minutes never moves the item's revision. | Astra: claims are atomic with a renewable lease |
| `work_handoff` | Objective, what changed, last verified, remaining steps, proof required, accept-by deadline; status offered, accepted, declined, withdrawn (and reads as expired past its deadline); the receiver's confirmation that it can open the sources, its stated next step, or a specific reason to decline. One open offer per item. | Alfred 3, Astra's handoff case |
| `work_question` | The question, the named decision maker, the exact alternatives and what each unblocks, the recommendation, the cost of delay, the deadline, the permitted fallback, the blocked work; status queued, delivered, seen, answered, applied. One open question per wording. | Astra's question case |

`work_event` takes four more kinds (claim, handoff, question, answer). 0074's inbox, resume, checkpoint and overview are wrapped,
not edited, and the rollback puts them back.

How each rule holds:

- **Claims.** Ten minutes, renewed by claiming again with the version held. A new owner gets a higher lease version. While a
  lease is live only its holder checkpoints the item (`CLAIMED`); a holder whose lease ran out writes nothing (`LEASE_EXPIRED`)
  until it claims again, by which time another agent may hold it. Reading never stops. A hold on the item stops a claim. An
  unclaimed item checkpoints exactly as in Phase 1.
- **Handoffs.** Only the one who has the work offers it (its live lease holder, or its owner when nobody holds one), to a
  connected agent. Accepting is a confirmation, not a click: the sources open and the next step is said, against the revision
  read. Ownership, the next-step owner and a fresh lease move in one statement. Accepting twice is a replay. A decline needs a
  reason. A lapsed offer cannot be accepted, and the work stays owned and visible.
- **Questions.** Asking searches for the same open question first (case, spacing and the closing mark do not make a new one) and
  attaches the new blocked work to it. The item it is asked from waits on the actual question, owned by the decision maker.
  Queued until it reaches the decision maker; delivered when it is on Dave's screen; seen only when he opens it; answered; applied
  when the asker says so. An answer wakes every waiting item tied to it, unless another open question still holds that item;
  whoever picks the work up checks permissions afresh. A passed deadline is said and never answers anything. An agent answers
  only a question it is named for; Dave answers only his own; neither can answer for the other.

## The gateway methods

| Method | Params | Answers |
| --- | --- | --- |
| `claim` | `work_id`, `expected_version` | The lease, its version and expiry, whether it renewed, and the item's revision. `CLAIMED` (409, retryable) while another holds it. |
| `release` | `work_id`, `version` | Ends the caller's lease. |
| `handoff.offer` | `work_id`, `to_connection`, `offer` | The offer id; the sender stays the owner until accepted. |
| `handoff.accept` | `handoff_id`, `expected_revision`, `sources_confirmed: true`, `next_step` | The work, its revision and the new lease. `OFFER_EXPIRED` (410) past the deadline. |
| `handoff.decline` | `handoff_id`, `reason` | Declined; the work stays with the sender. |
| `ask` | `question` (text, alternatives, decision maker, recommendation, delay cost, deadline, fallback, blocked work) | The question id, and whether it was an existing one. |
| `answer` | `question_id`, `answer_key`, `words` | For a question an agent is named for. A replay answers 200. |
| `question.applied` | `question_id` | The asker marks the answer applied. |

`inbox` now also carries the handoffs offered to the agent, its own offers and how they ended, the questions it must decide, and
the answers to its own questions. `resume` carries the claim, the latest handoff and the item's questions. Still no execute,
approve, send or delete method.

## On the AI Hub

A question routed to Dave leads Waiting on You, in full, with who asked it; an item that waits on it is not drawn again. Past
its deadline it says so in amber and stays his to answer. A tap opens Your Call: the question, the alternatives with the
recommendation marked in green and what each unblocks, an optional line of his own words, what waiting costs and what happens
with no answer. Answer is dim until one is picked. The receipt says what the answer set moving ("Answered · 2 Items Ready").
Questions for an agent never reach his screen. The routing itself (statuses, decision makers, leases, offers) is never drawn
(Dave's balance rule).

Catalog: checked, no drift. One grey per row, key colours only for meaning (amber past deadline, green recommended), Title
Case, rows 63 to 88 px, the question wraps rather than clipping (one new rule, `.conn-name.work-q` in `hub.css`).

## Not done, and the needs list

- **Not applied live.** 0074 and 0075 are prepared and rehearsed locally only. This seat has no access to the JARVIS database
  (`roonancpktqigdndrumo`). Apply 0074 then 0075, in order, after a backup. Until then the Hub section draws nothing and the
  fifteen agent methods answer Not Available.
- **No agent holds a token yet** (Alfred's lane): a connection becomes callable only through `agent_connection_verify`.
- **`gateway.sh` fails 29 checks on main before this work** (0052 stamps new accounts with the admin AI switch off, and that
  script's fixtures predate it). Not touched here; it is the same fix `continuity.sh` carries (allow AI for the fixture owners).
- **Not yet built:** Phase 3 (execution: approval cards carrying the payload, permission preflight, the action record with a
  request id, timeouts after a possible write, stale approvals, mid-job revocation) and Phase 4 (verification: approved,
  implemented, tested, merged, deployed, verified as separate states). The MCP adapter, the capability directory, disputes and a
  talk-bar door for Dave's own rulings and holds also wait.
- **A ruling change does not yet invalidate dependent approvals** (Astra's "Dave changes his mind"): there are no approvals in
  this layer until Phase 3.
