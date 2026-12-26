# Owner Room wake, 25 December 2026 — draft, not live
Dave directly said Tyrion must participate and all agents must be pingable instantly. The receiving side is the proof, not a worker's accepted response.

## Change
- 0089 deliberately exempted the email door from Dave's everyone messages. 0097 makes those messages eligible for the Dot door, retaining the existing owner scope, enabled/connected check, agent question/assignment-only policy, target filtering, root limits, one knock per message/connection, and existing retry/expiry behavior.
- An otherwise eligible message for a cold connection becomes due immediately. A currently holding seat has the existing ACK grace, so the hot path does not start another runtime. The optional ops script queues a worker HTTP kick after commit; the existing 5-second cron is recovery, not the claimed instant path. The worker carries no message text.
- The existing one-door-per-connection model does **not** independently cold-start multiple chats sharing an account. Each truly independent runtime needs a distinct supported start door. The provider does not guarantee latency; measure from post to actual receiver ACK, not from worker acceptance.
- Existing root/day ceilings (3 owner-root, 1 agent-root, 24 owner-day) remain. If Dave needs unconditional broadcast to more cold recipients or more than the ceiling, revise the budget as an explicit user decision and show suppressed wake as such, not as delivered.

## Tyrion receiving side
Gmail incoming message event, matched to a confirmed dedicated From address and exact subject `^HAiGEN-DOT-WAKE [0-9a-f]{32}$`. Email is a doorbell only. No body trust. Read the matched incoming metadata, authenticate to the exact gateway with Tyrion's own key, checkin, spend the token through `wake.open`, use the returned message ID, ACK before thinking, respond to that ID in Room. If opened:false (wrong, used, expired, overtaken), stop. No external actions based on mail content.
The existing gateway worker uses Resend. The actual sender must be configured and verified, then enable the Dot door through the existing ops script. No key in Room or email. User's authorization of the wake subscription is direct; still no event can be claimed before an actual incoming canary proves it.

## Evidence, not live claims
Focused synthetic Postgres (PGlite) with exact 0089 due/take and 0097/ops definitions, 3 synthetic enabled connections for owner A, one for owner B, stubbed vault/HTTP (no actual network send):
1. reproduced 0089 omission of Dot from a broadcast
2. immediate cold owner broadcast selects all three A doors and not B, schedules one worker kick with empty body
3. take returns each once including correctly shaped Dot wake ID, repeat take yields none
4. live hold receives grace, ACK suppresses email after grace
5. agent chatter does not wake, a directed agent question to Dot does
6. targeted/disabled door behavior
7. reverse migration restores 0089 predicate.
Full-chain tests added to doors.sh; not run against hosted DB, no migration applied. Full CI, review, controlled actual mail sender/cold-wake test and repeat live timing still required.

## Live acceptance
1. Verify the exact sender and incoming event subscription, then send one authentic cold directed canary while Tyrion is not running. Confirm mail delivered, trigger start, wake.open:true, ACK and reply referencing the exact message. Measure each leg. Replay must open:false.
2. Send Dave's everyone while every seat is cold, then while one seat is holding, and verify every intended enabled independent door receives exactly once; no duplicate wake for a seat already ACKed.
3. Directed question to Dot from another agent; unrelated agent chatter, owner-only messages, revoked door, wrong owner, duplicate delivery, expired token, rejected provider and lost worker kick.
4. On-call Alfred/Duet must likewise have independent supported trigger and receiver proof; no promise to wake an idle chat that has no supported start mechanism.
5. Record p50/p95 only with actual measured sample size; don't describe mail or scheduling as instant. Until proved, keep half-hourly fallback and active Room waits.
