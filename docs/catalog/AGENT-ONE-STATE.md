# One state, the urgent offer and Dave's stop: migration 0085

Dave's order, 21 and 22 December 2026 ("I want this done"), on Astra's design. Needs 0083 and 0084. Until it is applied the app reads
0084's `room_state()`: presence and flags draw, and the three new things (settling, stopping, the urgent offer) answer that they cannot be reached.

| What | How |
|---|---|
| Urgent work reaches a second assistant | `offer.urgent`; `jarvis_offer_next` picks one Holding, free, permitted assistant and sends a private assignment; the watchdog moves it on after 20 s, inside 60; then one `urgent_unclaimed` flag. |
| Dave settles what nobody can check | `room_flag_settle(flag, happened)`: It Happened or It Did Not, in the Room and Needs You. |
| Dave stops a job | `work_cancel(work)`, on the job's sheet, asked twice. The claim ends, the holder is told privately, done actions stay recorded, one underway is uncertain. |
| A hold stops the next action | `jarvis_claim_check` asks it before every start and every action. |
| Flags clear with their cause | claimed again and moving, finished, or cancelled. An uncertain action outlives the job. |
| No acknowledgment loops | 12 linked replies, or 40 changes of speaker in ten minutes, without Dave: `TURN_BUDGET`. A message to Dave always goes. |
| One go per action | 0084 told a second session on the same claim to go again, so two sessions on one seat could both send one email (found by `roomload.sh`, Astra's test 4). `effect.begin` on a key already begun now answers `go: false`; an action that did not happen is settled failed, then begun again. |
| One state on three screens | the Room (Needs a Look, Who Is Here), the Hub (the Room's row), Needs You. |
| The Room says when it is not current | an older read never replaces a newer one; a failed or hung read says Not Current; a dropped live channel says Live Updates Paused while the 15 second read carries on. |
| Check-in states the receipt contract | `receipt` on every `checkin` (Dot, 22 December). |

Proof: `jarvis-core/supabase/tests/onestate.sh`, ALL OK; load and latency `tests/roomload.sh`, ALL OK. App: `hub/agentState.test.tsx`, `gateway/reliability.test.ts`.

Not here: Astra's strike rule for an unjustified urgency, the working summary on reconnect, and the alternate route for a warning when HAiGEN
itself is down.

Apply (Alfred): `0085_one_state.sql`, recorded in schema_migrations. Rollback: `rollback/0085_one_state_down.sql`. The cron job is unchanged: it
calls `room_watchdog_tick()`, which now moves offers too.
