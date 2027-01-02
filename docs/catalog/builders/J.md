# Builder J: the agent delete request

The order (2 January 2027): "build the agent delete path so the 4 approved HAiGEN junk items can be cleaned out (Dave approved 'Clean it
out' on Dec 30)." The law it was built inside: delete is "not offered to an assistant at all" as a power, and "Delete always requires a
card". The full record is `docs/catalog/AGENT-LAYER-PHASE3.md`, "The delete request (2 January 2027)".

## 1. Built

An assistant asks with `request`, operation `record.delete`, payload `{ items: [{ id, kind, title }], reason }` (1 to 20 tasks,
reminders or notes). He sees ONE card on the Hub naming every record. His tap asks the server first, then moves each record that is
still there under that name to the Trash, settles the request with what happened, and shows a toast with Undo.

| Part | Where |
|---|---|
| Migration (needs 0076, independent of 0108, safe twice) | `jarvis-core/supabase/migrations/0121_agent_delete_request.sql` |
| Rollback | `jarvis-core/supabase/rollback/0121_agent_delete_request_down.sql` |
| SQL proof | `jarvis-core/supabase/tests/agentdelete.sh` |
| Gateway: payload shape and the pairing rule | `jarvis-app/src/substrate/gateway/protocol.ts` (`requestPairs`, `DELETE_*`) |
| Gateway: routing to the two new functions | `jarvis-app/src/substrate/gateway/handler.ts` (`request`, `preflight`, `noSuchFunction`) |
| Connector tool words | `jarvis-app/src/substrate/gateway/mcp.ts` |
| The reader, the executor, the receipt, the Undo | `jarvis-app/src/hub/deleteRequest.ts` |
| The card | `jarvis-app/src/hub/DeleteRequestSheet.tsx` |
| Wiring (open, approve, Room chip, Room undo, unsettled) | `jarvis-app/src/hub/HubFlow.tsx` |
| Words for the Hub row and the Room's cards | `jarvis-app/src/hub/jobWords.ts`, `WorkSection.tsx`, `RoomScreen.tsx`, `hubClient.ts` |
| Guide for assistants | `docs/catalog/AGENT-GUIDE.md` |

Nothing under `jarvis-app/src/chat/` or `jarvis-app/src/box/` was edited. The three older operations still go through
`chat/tools/approval.ts`; `HubFlow` branches on the operation before it reaches them.

## 2. Proof

| Proof | Count | Result |
|---|---|---|
| `tests/agentdelete.sh` (local Postgres) | 123 checks | all pass |
| `src/substrate/gateway/deleteRequest.test.ts` | 13 tests | pass |
| `src/hub/deleteRequest.test.tsx` (real HubFlow, services, Trash) | 15 tests | pass |
| `src/substrate/gateway` (whole folder) | 381 tests, 18 files | pass |
| `src/hub` (whole folder) | 284 tests, 24 files | pass |
| `laws/sheetCloses`, `laws/signedLook`, `laws/laws` | 346 tests | pass |
| `npx tsc --noEmit -p .` | | clean |
| `node tools/catalog-gate.mjs` | | passes |
| The card in Chromium at 430, 390 and 375, light and dark | by eye and by measured boxes | as built |

`laws/shortCopy.test.ts` fails on this branch for three lines that were here before this build (`schedule/ScheduleCore.tsx:95`,
`settings/TrashPage.tsx:99`, `tasks/screens/AllTasksPage.tsx:135`, all from the swipe build's quoted order). None is from this build.

## 3. Not proven

- 0121 is NOT applied live. Nothing ran against the live database, the live door, a real assistant or his iPhone.
- 0121 beside 0108 is reasoned from 0108's text, not tested: 0108 is not in this branch. A delete ask does not carry 0108's
  `alternative`.
- The Room's Done Today Undo was proven in jsdom with the real Trash, not in a browser.
- The four junk items are still there. This build is the road, not the delete.

## 4. Readings made while building

- A reminder is a task record (`data.reminder`), so it has a Trash copy like a task. No kind was dropped for want of a way back.
- `title` is capped at 200 characters (the brief gave no number) so 20 items and a reason fit 0076's 8192 character payload.
- The button says "Delete 4", not "Delete 4 Things": the longer words broke onto two lines beside Not Now at 390.
- A record named under the wrong kind (a reminder as a task, a bill as a task) reads as Changed and is never deleted.
- A note already in Recently Deleted reads as Already Gone: its 30 days are not started again.
- A delete approved and never settled is settled from the records with no Undo (the Trash still holds what went).
- With 0078 absent the database's own tier check is skipped (the gateway's step 4c still fails closed when it cannot read the tier).

## 5. Alfred's run step

1. Back up. Confirm 0076 is live (it is) and that `select to_regprocedure('continuity_request_delete(uuid,uuid,jsonb)')` is null.
2. Run `jarvis-core/supabase/migrations/0121_agent_delete_request.sql` in the SQL Editor. It needs 0076 only and may go before or
   after 0108. It stops with "0121 stopped, nothing changed. It needs 0076." if 0076 is missing. It is safe to run twice.
3. Verify: `select jarvis_request_shape_ok('record.delete', '{"items":[{"id":"00000000-0000-0000-0000-000000000001","kind":"task","title":"x"}],"reason":"x"}'::jsonb);`
   answers true, and both `continuity_request_delete` and `continuity_preflight_delete` are executable by `service_role` only.
4. Record it in `schema_migrations` as the others were. Deploy the app build that carries the card BEFORE an assistant asks: an
   older build would draw a delete request with the change card's words.
5. An assistant then calls `preflight` with `record.delete` (expects `allowed: true, approval: "card"`), and `request` with the four
   items by id, kind and title. He approves on the Hub.

Rollback: `rollback/0121_agent_delete_request_down.sql` (cancels waiting delete asks, keeps decided ones and the wide check if any
remain).
