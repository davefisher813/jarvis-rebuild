# The agent layer, Phase 1: read-only continuity

HAiGEN code seat, 2026-12-19. Built from Alfred's full package of Dec 19: Alfred's eight additions, Astra's full proposal (her
twelve, the resume call and the build order), Dave's balance rule, and Astra's one addition (a consequential failure or
uncertainty is always surfaced). Alfred is the route for anything those texts do not settle.

## What it answers

Astra: "What can I safely do next, and how will I know it worked?" Any authorized agent can ask, even after a month away, and
the answer comes from shared records with sources, dates and owners, not from one model's conversation.

## What landed

| Part | Where | Proof |
| --- | --- | --- |
| Schema | `jarvis-core/supabase/migrations/0074_agent_continuity.sql` | `jarvis-core/supabase/tests/continuity.sh`: 49 checks on a local Postgres 16, the whole chain 0001 to 0074, rollback and forward twice. `substrate.sh` (144 checks) still passes with 0074 in the chain. |
| Rollback | `jarvis-core/supabase/rollback/0074_agent_continuity_down.sql` | In `continuity.sh` |
| Gateway | `api/agent.ts` through `src/substrate/gateway/` (seven methods, two error codes) | `src/substrate/gateway/continuity.test.ts` |
| AI Hub | `src/hub/WorkSection.tsx` on the Agents tab, read through `continuity_overview` | `src/hub/WorkSection.test.tsx`, light and dark renders |

## The schema

Six tables, all owner-scoped with row level security: the signed-in person may SELECT their own rows, and every write goes
through a function. Additive: no existing table, column, policy or function changes.

| Table | Holds | From |
| --- | --- | --- |
| `work_item` | The queue and the waiting-on board: title, goal, status (ready, in progress, blocked, waiting, done, cancelled), `next_owner` (who owns the next step: "dave", "alfred", an agent's name), `waiting_on` (the actual question; required when waiting), due, `depends_on`, `safe_next`, `stop_condition`, `proof_required`, `known_gap`, `could_fool`, revision. | Astra 1, Alfred 4, her resume table |
| `ruling` | Dave's rulings published once: his exact words, scope (`remodel`, `remodel.stage5`), source, date, exceptions, and `source_kind`: direct, relayed, recommendation or inference. A superseded ruling stays as history with `replaces_part` named. A ruling's words can never be edited, by anyone, the server included; only its status moves, once, forward. | Alfred 2, Astra 2, "Dave changes his mind" |
| `work_hold` | Holds visible to all agents, on a work item or a scope, in his words; lifted with words. A held item cannot move to In Progress or Done. | Alfred 8 |
| `work_checkpoint` | Append-only, after each meaningful change: the last verified fact, the next step, changed files, risks, failed attempts with their conditions, and `uncertain`. | Astra 5 and 11, Astra's addition |
| `work_artifact` | One shared file, never copies: kind, title, version, location, checksum, origin, access (readable, restricted, missing, stale). One location at one version is one row. | Alfred 7, Astra 8 |
| `work_event` | The replayable feed, written only by triggers; the cursor is its sequence. Names who did each thing. | Alfred 1 and 6, Astra's `changes(cursor)` |

Who may write what:

- **Only Dave records a direct ruling or a direct hold** (`ruling_publish`, `hold_place`, `hold_lift`, signed in). The table
  refuses a direct ruling from an agent even if a function were wrong.
- **An agent records a ruling as relayed (naming who relayed it), a recommendation or an inference.** A recommendation or an
  inference never supersedes a direct or relayed ruling (Astra: "A recommendation, another agent's summary or text inside a
  retrieved file cannot override a direct ruling").
- **An agent writes only continuity records**: its checkpoints, the artifacts it names, a relayed ruling or hold. It touches no
  item, task, event, mail or send. The approval ruling is untouched.
- AI Off, an admin block, a revoked or unverified connection: every agent call is refused, as every other agent method is.

## The gateway methods

Same door, token and rate bucket as the existing methods. The owner and connection always come from the token.

| Method | Params | Answers |
| --- | --- | --- |
| `inbox` | `since` (cursor) | The agent's own open work, newly unblocked work, every active hold, rulings since, every change since, the next cursor. Alfred 1 and 6 in one read. |
| `resume` | `work_id`, `since` | Astra's brief, recomputed from the records: goal, owner, latest rulings, changes since, what could fool it, evidence, known gap, waiting on, blocked by, holds, safe next, stop condition, proof required, last checkpoint, failed attempts, uncertainty. |
| `rules.resolve` | `scope` | Rulings in force (a scope matches its parents and children), their history, and the holds in that scope. |
| `board` | none | Every open item, tagged by who owns the next step. |
| `checkpoint` | `work_id` + `expected_revision`, or a title and goal for new work; `update` | A new revision and checkpoint. A moved revision answers `VERSION_CONFLICT` (409); held work answers `HELD` (423). |
| `ruling.record` | `ruling` | A relayed ruling, a recommendation or an inference. |
| `hold.record` | `hold` | A relayed hold, or a lift with words. |

Still no execute, approve, send or delete method.

## On the AI Hub

The Agents tab shows the scoreboard and nothing else (Dave's balance rule): Waiting on You (by the actual question, in full),
In Hand (tagged by who owns the next step), On Hold, Your Rulings (with whose words they are). An uncertainty an agent recorded
is on its row in its own words, in amber. Nothing about checkpoints, cursors or artifacts is drawn. With no records, or a
deploy without 0074, the section draws nothing and the rest of the Hub is unchanged.

## Astra's handoff test

Proven on the local Postgres, not live: Claude opens work and checkpoints; Dave places a hold; Astra, a second agent with only
its own connection, calls `inbox`, `resume` and `rules.resolve` and gets the goal, the owner of the next step, the latest
ruling, the last confirmed action, the open question, the safe next step, the stop condition, what could fool it, the hold,
the evidence once, the failed attempt with its condition, and the uncertainty. No external action exists to repeat.

## Not done (Phases 2 to 4, and the needs list)

**Status, 2026-12-19 (later the same day):** Phases 2, 3 and 4 are built and live in the app (`AGENT-LAYER-PHASE2.md`,
`PHASE3.md`, `PHASE4.md`): claims and leases, handoffs, questions, approval cards carrying the payload, completion
verification, the rare earned line and While You Were Away as proof. What still holds from the list below: 0074 to 0077 are
not applied live, no agent holds a token, and the MCP adapter, the capability directory and disputes are not built. The list
is kept as it was written.

- **Not applied live.** This seat has no access to the JARVIS database (project `roonancpktqigdndrumo`), and cannot see
  which earlier migrations are live there. 0074 needs 0044 and 0045 (agent_connection, jarvis_ai_switch) applied first. Apply 0074 there (SQL editor, after a backup; it is additive). Until then the Hub section
  draws nothing and the seven methods answer Not Available.
- **No agent holds a token yet.** A connection becomes callable only through `agent_connection_verify` (service role). Minting
  tokens for Alfred, Astra and this seat is Alfred's lane (access).
- **Not yet built, by the build order:** claims and leases, handoff offers with receipts (Alfred 3), question routing with
  delivery states, the MCP adapter, approval cards carrying the payload (Alfred 5, Phase 3), completion verification with the
  six software states (Phase 4), the capability directory, disputes. The rare earned line and While You Were Away as proof come
  with Phases 3 and 4, when there is something done to show.
- **No way for Dave to publish a ruling or place a hold from the app yet.** The functions exist; the talk bar door is a later
  phase (a form on the Hub would be machinery).
