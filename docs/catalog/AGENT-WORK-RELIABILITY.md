# Claims, actions and the watchdog: migration 0084

Dave's order, 21 December 2026, through Alfred: build 0084 under Astra's corrected design. Needs 0075 and 0083. Not applied until
Alfred applies it; until then every path answers as before.

## Astra's blockers, answered

| Blocker | What 0084 does |
|---|---|
| 1. Lease renewal apart from progress | A normal claim is a 10 minute lease renewed every 2 minutes. An urgent claim is 3 minutes, renewed every 30 seconds. Renewing never counts as progress: a checkpoint, a stage or a settled action does. A renewal after 30 minutes with no progress is refused (`STALLED`); the claim lapses and is flagged for review. |
| 3. Idempotency, uncertain outcome | `effect.begin` writes an action under a permanent key before it happens; `effect.settle` says done, failed or uncertain. The same key again: done answers "Already done. Do not do it again."; failed lets a retry begin; anything begun under an older claim is `UNCERTAIN` and cannot be begun again until someone settles it with evidence. A new claim lists what the last worker left uncertain. Where the outside service cannot be checked (`verifiable: false`), it is flagged for Dave. |
| 4. Available is not occupied | A connection's live claims are counted against its capacity (1). `room_state()` gives each seat `live_claims`, `occupied`, `available`. Urgent work needs a Holding seat that is not occupied (`NOT_HOLDING`, `BUSY`); conversation is never blocked. |
| 5. Independent watchdog | `room_watchdog_tick()` runs every 5 seconds by pg_cron (every minute if that pg_cron takes no seconds; nothing without pg_cron). It writes its own heartbeat; `room_state()` reports `watchdog.overdue` after 30 seconds of silence, read on Dave's side apart from the watchdog. |
| 8. Urgent start ack | `claim.start` inside 30 seconds of an urgent claim, or the watchdog ends the claim so it can be taken and flags it. |
| Her 5 second warning | A message handed over and not acknowledged for 5 seconds raises one `unacknowledged` flag per seat, cleared when the seat catches up. |

Flags (`agent_flag`): one per incident; a repeat counts on the open flag. Dave's acknowledgment (`room_flag_ack`) quiets repeats and
keeps the flag until its cause is gone. Generations only increase: the database refuses any update that lowers `lease_version`.
An old worker is refused in words (`CLAIM_SUPERSEDED`); 0075's checkpoint rule still refuses its checkpoints.

The action ledger grants nothing. Dave's approval rules govern every effect, and an agent still never changes his things directly.

## Proof

`jarvis-core/supabase/tests/workreliability.sh`, real Postgres: ALL OK (claims, stall, urgent, capacity, start ack and escalation,
the shared read, idempotency and uncertainty, superseded writes, revocation mid-work, the 5 second warning, Dave's acknowledgment,
the doors, rollback and forward again). Gateway: `jarvis-app/src/substrate/gateway/reliability.test.ts`.

## Not in 0084, said plainly (the first two landed in 0085, `AGENT-ONE-STATE.md`)

- The 60 second urgent offer routed to another Holding agent.
- The Needs You card and the Room and Hub drawn from `room_state()` (the next step, on one state).
- Her sixteen tests as a live run, and the five live tests with median, p95, p99, worst and missing.

## Apply

Alfred's lane: `0084_work_reliability.sql`, recorded in schema_migrations. If pg_cron is present, it schedules
`haigen-room-watchdog`; check `select * from cron.job` after. Rollback: `rollback/0084_work_reliability_down.sql` (unschedules it,
restores 0075's claim word for word, keeps every claim).
