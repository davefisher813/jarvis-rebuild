# The agent layer, Phase 3: execution behind his card

HAiGEN code seat, 2026-12-19. Astra's build order, step 3: "connect execution to the existing approval flow, permissions, record and
Undo." Built on Phases 1 and 2 (`AGENT-LAYER-PHASE1.md`, `AGENT-LAYER-PHASE2.md`). Dave's ruling of 18 December governs: "Keep unattended
remote execution off." So an outside agent never writes. It asks; the request waits on the AI Hub as a card; Dave's tap decides; the app
makes the change with the same executor, record and Undo as a chat card.

## What landed

| Part | Where | Proof |
| --- | --- | --- |
| Schema | `jarvis-core/supabase/migrations/0076_agent_execution.sql` (needs 0074 and 0075) | `jarvis-core/supabase/tests/execution.sh`: 55 checks on a local Postgres 16, the whole chain, rollback and forward. `continuity.sh` and `coordination.sh` still pass. |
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

## The delete request (2 January 2027)

The order: build the agent delete path so the four approved junk items can be cleaned out (Dave approved "Clean it out" on 30 December
2026). His law did not move: delete is "not offered to an assistant at all" as a power, and "Delete always requires a card". So there
is still no method that deletes. An assistant ASKS, he sees ONE card naming every record, and only his tap deletes.

**The ask.** `request` with operation `record.delete` and payload `{ items: [{ id, kind, title }], reason }`: 1 to 20 items, `kind` one
of task, reminder, note, `title` the name as the assistant saw it (200 characters at most), each id once. Never an event, a person,
money, a decision or a message: the gateway, the database and the app each refuse any other kind.

**The database: migration 0121** (`0121_agent_delete_request.sql`, rollback `rollback/0121_agent_delete_request_down.sql`). It needs
0076 and is written independent of 0108: it does NOT redefine `continuity_request` or `continuity_preflight`. It widens the
`operation` check on `work_request`, adds the `record.delete` branch to `jarvis_request_shape_ok` (0076's three branches word for
word), and adds two functions for the service role only: `continuity_request_delete(p_owner, p_connection, p_request)` and
`continuity_preflight_delete(p_owner, p_connection, p_work)`. They do for a delete what 0076's do for a change: the same capability and
mode checks, the same idempotency by `request_id` and payload hash, the same `work_event` line, the same answer through
`jarvis_request_json`. His tier is read where 0078 is present (Never refuses, anything else is a card; it is never free). Every named id
must be a record of his of that kind, or the whole ask is `NOT_FOUND`. `request_decide`, `request_settle`, `request_undone`,
`continuity_request_status` and `continuity_request_withdraw` are untouched and work on the new rows: the proof compares their text
before and after. Safe to run twice. It writes nothing to `schema_migrations`.

**The door.** `protocol.ts` validates the payload first (`requestPairs`: a delete payload only under `record.delete`, and the reverse);
`handler.ts` sends `request` and `preflight` for a delete to the two new functions and everything else where it always went. A database
without 0121 answers `NOT_OFFERED` to the preflight and `SCOPE_DENIED` to the ask. `request` was already on the stop switch's list and
under his `request` tier (step 4c); nothing was added to either.

**The card** (`hub/DeleteRequestSheet.tsx`, opened by `HubFlow` for this operation only). Its title is the count asked for ("Delete 4
Things?"). Each record is a plain line under its kind's icon, by the name the assistant saw, with its kind, or where it stands now:
Already Gone, Changed Since It Was Asked, Could Not Be Read. Then who asked, why, and that they wait in the Trash for 30 days. Not Now
turns the ask down; the destructive button says how many will really go ("Delete 3"); Close and the pull-down leave it waiting. In the
Room the job's chip says Review and opens this card: a delete is never approved from a chip.

**His tap** (`hub/deleteRequest.ts`, `runDelete`; no file under `src/chat` or `src/box` was edited, and the three older operations
still go through `chat/tools/approval.ts`). The server is asked first (`request_decide`: the hash the card drew, seven days, one use,
his tier, a hold, a newer ruling). Then each record is read AGAIN and deleted only if it is still there, still that kind, and still
under that name, through the pages' own delete: `TasksService.deleteTask` for a task or a reminder (a reminder is a task record, so
the one store keeps its 30 day copy in the Trash), `NotesService.trashNote` for a note (Recently Deleted). A bill is never deleted by
this road. A record that could not be read is left alone: no signal is not gone. The request is then settled: `done` with the receipt
("3 Deleted · 1 Already Gone"), the ids Undo needs and the list of what was skipped and why; `changed` when every record was gone or
no longer what was asked; `failed` when nothing could be read or written. The sheet closes before the toast.

**Undo.** The toast's Undo puts every deleted record back under its own id (a task or reminder made again from the record as it was, a
note taken out of Recently Deleted) and reports `request_undone`. The same Undo stands on the Room's Done Today card from the stored
record, and on a fresh page it restores from the Trash. If one cannot be put back (its 30 days ran out, or he deleted it for good) the
job stays done and the toast says how many were and were not restored.

**Approved and never settled** (the page closed between his tap and the delete): the records say what went (`checkDelete`). Nothing is
run again, and no Undo is written for it, because a record gone now may have been gone before his tap; it still waits in the Trash.

**Proof.** `tests/agentdelete.sh`: 123 checks on a local Postgres (the guard without 0076, twice-run safety, who may call, 20 shape
refusals, ids that are not his or not that kind, ask, card, tap, settle, undo, decline, withdraw, stale reasons, revocation, AI Off,
tier Never with 0078 and 0094 loaded, 0076's three operations unchanged, rollback and forward again).
`substrate/gateway/deleteRequest.test.ts`: 13 tests. `hub/deleteRequest.test.tsx`: 15 tests through the real `HubFlow`, the real
services and the real Trash. The card was also looked at in Chromium at 430, 390 and 375, light and dark.

**Not proven, and not to be claimed.** 0121 is NOT applied live. Nothing here ran against the live database, the live door or his
iPhone. 0121 beside 0108 was reasoned from 0108's text (it touches neither the operation check nor the shape function) and is not
proven by a test, because 0108 is not merged; after 0108, a delete ask does not carry 0108's `alternative`. The four junk items are
not deleted by this build: an assistant asks for them once 0121 is live, and he taps.
