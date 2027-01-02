# Builder E: the morning report, the timed purge, receipts across devices

Branch `p1b-e`. Nothing here is committed past the WIP commit, pushed, or run on a live database. Migration numbers held: 0114 to 0117.
The order of work was the coordinator's: (a) K1 to K5, (b) M5 and R2, (c) G2 and W1. No file under `jarvis-app/src/chat/` or `jarvis-app/src/box/` was edited.

## 1. Built

### (a) K1 to K5, the 7:00 AM digest. Built, server and app.

Server (`jarvis-core/supabase/migrations/0114_morning_digest.sql`, rollback `rollback/0114_morning_digest_down.sql`, clock `ops/digest_cron.sql`):
- K1: one report a day for an account (`owner_digest`, unique on owner and day), made at his local time, and made on a day nothing ran too. It holds ids, times and counts, never a word.
- K2: 07:00 in the zone the account saved (`owner_clock`, 0093), unless he set his own time or zone (`owner_digest_rule`). An account whose zone is not known gets none: UTC is never guessed.
- K3: the three newest changes his assistants made (`work_event`), each with the job it belongs to, and every unresolved thing as it stands when he reads it: open flags, his unanswered questions, requests waiting on him.
- K4: a report unread for 12 hours pauses new runs and raises ONE Needs You item (flag `digest_unread`, which owes one `trouble` ping through 0092's own trigger).
- K5: a report that cannot be made, or whose ping failed, pauses new runs at the due time, is tried once more after 5 minutes under the same incident, and is then raised as that same one flag.
- The pause is enforced at the gateway (`substrate/gateway/handler.ts`, step 4d): `claim`, `claim.start`, `handoff.accept`, `offer.urgent`, `effect.begin` and a `checkpoint` that opens a new job answer `RUNS_PAUSED` (409, not retryable). Reading, the Room, questions, requests and finishing work in hand go on. An unreadable pause fails closed; a database with no 0114 pauses nothing.
- Its ping is one more kind (`digest`) on 0092's ledger, so quiet hours, his per-kind switch and the receipt from his phone apply as they are. It goes to the owner's own devices and nowhere else. `api/_pingWorker.ts` was not changed.

App (none of it in the chat):
- `today/digest.ts`, `today/MorningReport.tsx`: the report is one line at the head of While You Were Away on Needs You. Opening it is the acknowledgment (`digest_ack`), told to the server once. Under it: the three changes, "All Changes on Assistants" with how many more, and each unresolved thing, which goes to its own line in the list above (or to its card on Assistants when it waits there). A day nothing ran is one line, "Nothing Ran Since the Last Report". Paused is said on the line in the warn colour.
- Its switch and its time are a line in Needs You, This Page, under "Say What Needs You in the Chat" (an `OptionsSheet`, which closes by its handle and by Done). Not in Settings.
- The `digest_unread` line in Needs You reads "Your Morning Report Is Waiting · New Work Is Paused Until You Open It"; its tap opens the report, and it leaves the list the moment the report is opened.
- A tapped alert for a report opens Needs You with the report open. Its locked-screen words are the server's fixed ones: "Your Morning Report", then "3 Changes · 1 Needs You" or "Nothing Ran Since the Last Report". No word of his.
- With no 0114: no report, no control, no error. With 0114 and no clock (`ops/digest_cron.sql` not run): the control is not drawn, because no report would come.


### (b) M5 and R2, the timed purge. Built: server, and the phone's side outside the chat.

His picks: M5 "Within 24 hours: block retrieval immediately. Purge live derived copies within 24 hours." R2 "365 days: expire each resolved receipt 365 days after resolution."

Server (`migrations/0115_timed_purge.sql`, rollback `rollback/0115_timed_purge_down.sql`, clock `ops/timed_purge_cron.sql`):
- A forget is a hard delete of one of three kinds (`strand`, `brain_memory`, `learned_rule`); the row and its values are gone in that statement (0060). 0115 adds a trigger that writes one mark per forget (`forgotten_item`: ids and a time, never a word), taken off if the same id is put back.
- `forgotten_list(since)` (signed in, his own only) hands a phone the ids forgotten anywhere, so it drops its own copies.
- `timed_purge()` (server only), for every mark 12 hours old: blanks what is left of that record in `item_change`, strips the Undo that still holds the whole record from his own chat receipt (`provenance.ask.undo`, and nothing else on that message), deletes the stored snapshot of any assistant package that named it and revokes the package. 12 is inside his 24, so a clock that is late once is still on time.
- R2 in the same run: a bare chat receipt (`receipt: true`, what a deleted chat leaves) goes 365 days after its own time; the `receipt_event` rows of an action that ended (confirmed, failed, cancelled) go 365 days after its last event. An action whose outcome is unknown is not resolved and is kept.
- Every run is recorded as a count and a time (`purge_log`, what kind and how many; `purge_summary()` reads his own). Never content. The Trash's 30 days is not touched.

App (`data/forgotten.ts`, and a few lines in `data/CachedAdapter.ts` and `data/NotesProvider.tsx`):
- "Block retrieval immediately" on his OTHER phone: the list of what HAiGEN remembers was handed back from that phone's own copy first. For the three kinds it now waits up to 1.5 s for the server's list and uses it; past that, or with no signal, the copy answers as before.
- On open and each time the app comes back (at most once a minute), the phone asks `forgotten_list` and deletes those ids from its copies, then tells the pages.
- With no 0115: the first bullet still holds (it needs no migration); the second asks, gets nothing and does nothing.

### (c) G2 and W1, receipts and reviewed marks across devices. Built: server whole; W1 and mail receipts in the app; G2's one app change is handed on.

His picks: W1 "Include each result until its receipt is opened or explicitly marked reviewed. Opening Today changes nothing." G2 "One assistant × account × workspace × action. New workspaces require their own grant."

Server (`migrations/0116_receipts_across_devices.sql`, rollback `rollback/0116_receipts_across_devices_down.sql`; no ops file):
- `receipt_mark`: receipt id, reviewed at, how (`opened` or `marked`). `receipt_marks_put` takes up to 200, the first review of a receipt stands, a phone's clock is held to five minutes ahead. `receipt_marks_read(since)`.
- `mail_receipt`: which move (archive or trash), when, and message ids. Never a subject or a sender. `mail_receipts_put` is one row however often it is sent; `mail_receipts_drop`; `mail_receipts_read` (24 hours, the same as the phone shows them).
- `owner_grant` and `owner_grant_use`: one row for one assistant in one workspace for one action of one account. `grant_give` (30 days, five changes: G4, G5), `grant_end`, `grant_read`, and `grant_use(…, use id)`, which counts the five in one place and counts a use asked twice once. Only `inbox_task` can be granted (G3). The migration gives nobody anything.
- Every function is the signed-in owner's own; the tables cannot be read or written directly. Marks go at 365 days (R2), on his next write or by 0115's clock when it is there.

App:
- W1 (`today/reviewed.ts`, used by `today/QuietHome.tsx`): a mark is the phone's at once, as before, and now carries when and how (a single result tapped is `opened`; Mark These Reviewed is `marked`). It is sent once and stays owed until the server has it; marks made elsewhere are read when Needs You opens and when the app comes back. What a phone held before (a bare list of ids) is kept and uploaded once.
- Mail (`email/mailJobsSync.ts`, a few lines in `email/MailJobs.tsx`): a move made here is owed to the account and sent; a message taken back leaves the account's copy; the account's moves become the tab's list when While You Were Away opens. So the way back is on his other phone, and on this one after the tab closed.
- With no 0116: both behave exactly as before. What is owed waits on the phone.

G2, what was found: every tier and grant in the app is already the account's on the server (`scalar_setting` for his own words, the hub's tiers, `build_grant`, `intake_grant`) except ONE: the free inbox grant, which is `chat/tools/limits.ts`, in the phone's storage. Given on one phone it does not exist on the other, and each phone counts its own five. What changed: the server store above exists and is proven. What did NOT change: that file is the chat seat's, so it still reads the phone. No tier's meaning or default moved.

## 2. Migrations and ops files, in the order to run them

Each is safe to run twice and was proven only on a local throwaway Postgres. None needs another of these three; any order works, this one is the tested one.

1. `migrations/0114_morning_digest.sql`. Needs 0074, 0075, 0076, 0084, 0085, 0092 (all live by the record). Until run: no report, no control, no pause.
2. `ops/digest_cron.sql`. Needs 0114 and pg_cron. For the push it also needs `ops/owner_ping_cron.sql` already running (0092's own clock). Until run: 0114 makes nothing and the app draws no control.
3. `migrations/0115_timed_purge.sql`. Needs 0001, 0044 (actions, receipts, packages) and 0060 (`item_change`), and stops with nothing changed if one is missing. Until run: a forget is still gone from the server at once, and a phone's copy is corrected by the fresh-first read; nothing is purged on a clock.
4. `ops/timed_purge_cron.sql`. Needs 0115 and pg_cron; no secret, no network. Every 15 minutes. Until run: marks are written and nothing is purged.
5. `migrations/0116_receipts_across_devices.sql`. Needs 0044 (`jarvis_is_server`), and stops with nothing changed without it. No ops file: its yearly clearing rides 0115's clock when that is there, and his own rows clear on his next write without it. Until run: marks and mail receipts stay per phone.

0117 was not used. If 0101 is ever run again after 0114, run 0114 again after it (0114 says so at its head; `digest_today` answers `push: false` meanwhile).

## 3. New environment variables

None.

## 4. Not built, and the exact thing missing

- G2 in effect. Missing: the change in `chat/tools/limits.ts` and `useChatTools.ts` (fenced). See "Handed to the chat brain seat".
- M5 for what the conversation itself holds. A forget's receipt line keeps the memory's words in its text, and `chat/saidBefore.ts` can still recall his own earlier sentence about it. Missing: a ruling on whether "forget" reaches his own words in the conversation (M4 governs a chat's delete, not this), and then a chat-seat change.
- R2 for a receipt line still standing in a live conversation. Only bare receipts and substrate receipts expire. Missing: a ruling on what a 365-day-old receipt line in a conversation becomes, and a chat-seat change.
- A screen that shows the purge record. `purge_summary()` is there and nothing draws it. Missing: where he wants it (Your Data is two doors by his ruling).
- A phone with no signal cannot learn what was forgotten elsewhere until it has signal. Nothing can fix that.
- Mail section-move receipts (`email/sections.ts`) stay per phone, because the section override they undo is itself phone-only.
- The Chromium walk at 430 for the report, and any phone. Not run.

## 5. Readings

- (a) A report is on by default only for an account with a connected assistant, or one that set its own time, and only with a known zone. "Starts a run" is the six calls named above. More than 6 hours late is not sent. K4 and K5 share one flag kind so Needs You never holds two lines for one report. A ping skipped by quiet hours or his switch is not a failure.
- (b) The purge runs at 12 hours, not 24. So the Undo on a chat forget stops working 12 hours after the forget, where R3 gives an Undo 7 days: M5 is the narrower pick for a forget. Stripping `provenance.ask.undo` is a server-side change to chat rows, tied to the chat's stored shape (JSON text under that path); if the chat seat changes the shape, 0115's one `update` must follow. Waiting up to 1.5 s for a fresh list applies only to the three memory kinds.
- (c) The first review stands, and `how` is whichever phone's mark reached the server first. The phone keeps its newest 200 marks (as before); the server keeps the year. Mail receipts on the server live the 24 hours the phone already shows them. The grant's workspace is a label (`personal`) because the app has one workspace today; a second one gets its own row by the key.

## 6. Checks

- `npx tsc --noEmit -p .`: clean.
- `node tools/catalog-gate.mjs`: passes.
- SQL, local Postgres, each from an empty database: `tests/digest.sh` ALL OK (81 checks); `tests/timedpurge.sh` ALL OK (45); `tests/receiptmarks.sh` ALL OK (46). Stub plus every migration 0001 to 0116 applies in order with no error.
- vitest, `--maxWorkers=2`: `src/today src/email src/data src/hub src/push src/substrate/gateway src/substrate/commands`, `shared/swPush.test.ts`, `laws/laws.test.ts`, `laws/signedLook.test.ts`, `laws/sheetCloses.test.ts`: 213 files, 3112 tests, all pass. Thirty more law files with `src/brain src/ai src/rules src/backup` and `shell/AppShell.serverSilent.test.tsx`: 116 files, 1230 tests, all pass. The whole suite was not run.
- My own tests: `today/digest.test.ts`, `today/MorningReport.test.tsx`, `substrate/gateway/digestPause.test.ts`, `data/forgotten.test.ts`, `today/reviewed.test.ts`, `email/mailJobsSync.test.ts`, plus one case each in `push/pingTarget.test.ts` and `shared/swPush.test.ts`.
- One existing test was changed by nothing: `today/dayHelpers.test.ts` (marks stay within 200) still passes as written.
- NOT proven: anything on a phone, the live site, the live database. Neither cron file has ever run (the local Postgres has no pg_cron or pg_net). No push was sent. The report, the setting sheet and While You Were Away were not walked in Chromium.

## Shared files touched, all small and additive

`substrate/gateway/handler.ts`, `protocol.ts`, `substrate/commands/errors.ts`, `api/agent.ts` (one name added to `QUICK`), `docs/catalog/AGENT-GUIDE.md`, `hub/hubClient.ts`, `hub/agentState.ts`, `hub/HubFlow.tsx`, `today/Remodel.tsx`, `today/QuietHome.tsx`, `push/pingTarget.ts`, `shell/AppShell.tsx`, `public/sw.js` (one kind in `plainWords`), `data/CachedAdapter.ts`, `data/NotesProvider.tsx`, `today/reviewed.ts` (rewritten, same two exports kept), `email/MailJobs.tsx`. Builder D's `api/_pingWorker.ts` and the named doors were not edited.

## Handed to the chat brain seat

Done on 2 January 2027 (`docs/catalog/CHAT-STICKS-2027-01-02.md`); kept here as it was handed over.

1. G2, the grant on the server. Move `docs/catalog/builders/handed/ownerGrants.ts` and `ownerGrants.test.ts` to `jarvis-app/src/grants/` (they are kept outside the app because a module nothing imports fails `laws/laws.test.ts`; the test passed, 7 cases, while it stood there). Then in `jarvis-app/src/chat/tools/limits.ts` and `useChatTools.ts`:
   - `grantInbox(true)` also calls `giveGrant(client)`; `grantInbox(false)` also calls `endGrant(client)`.
   - `reserve(version)` asks `useGrant(client, useId)` with a fresh uuid per change and goes on only when `allowed(answer)`; an answer of null (no 0116, no signal) falls back to the phone's own count as today, which can only say no more often than the server would.
   - On open, `readGrants(client)`: a live grant on the server is adopted here (until, and 5 minus `left` as the count); an ended or expired one ends the phone's.
   - Nothing in this widens the grant: the server says yes only while his own grant is live and under five.
2. M5 in the conversation. After 0115's purge a done forget has no `provenance.ask.undo`; `ChatFlow` already draws no Undo then. Still open: the receipt's own text names what was forgotten, and `chat/saidBefore.ts` recalls his earlier sentence. Whether either should change is a ruling, then a chat change. If the stored shape of an ask's Undo ever changes, tell whoever holds 0115.
3. R2 in the conversation: what a receipt line older than 365 days becomes in a live chat. Nothing on the server touches it.

## Mended by the seat that merged this (2 January 2027)

- The setting sheet's time field wears the app's time field (it was the browser's raw one: the sheet is outside `.ruled`).
- A failed save closes the sheet before its toast, which would otherwise be painted behind it.
- The walk this file says was not run now exists and passes: `tools/speech/morningReport.mjs`, 13 checks at 430, light and dark.
- Merged over builder D's ping system: `sw.js`, `agentState.ts`, `hubClient.ts`, `pingTarget.ts`, `AppShell.tsx`, the gateway's `handler.ts` and `Remodel.tsx` keep both sides.

## Changed after this record (2 January 2027)

Reading (b) above was put to Dave. His words, relayed by Alfred: "Keep my 7 days — change 0115's window to 7 days before running it." The purge mark is 7 days (`forget_hours` 168), so wherever this record says 12 hours for the purge, read 7 days. `tests/timedpurge.sh` runs on the new clock, 45 of 45.
