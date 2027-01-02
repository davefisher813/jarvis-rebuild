# Builder D: the ping system, finished for everyone

Nothing here is applied or proven live. Every SQL proof ran on a throwaway local Postgres; every app proof is a unit test. No phone,
no live site, no live database, no real account. `docs/catalog/PING-STATE.md` has the leg-by-leg state ("Finished for everyone, as built").

## 1. Built, per item

1. **A leading @Name to everyone knocks that name's door, counts unchanged.** He writes "@P1 are you there" to everyone and P1's door
   is pressed, in the lead door's place on that connection, so a message costs no more knocks than before and the day's 24 did not move.
   An assistant's question or assignment that leads with @Name knocks that door too, counted 1 against its chain as before.
   Files: `migrations/0110_knock_for_everyone.sql`, `ops/knock_kick.sql` (its WHEN), `ops/wake_proof_named.sql` (read-only).
2. **A question owes a short answer first.** The knock sentence ends "It is a question. Answer it first, in one short line, before
   anything else." only when the message is a question. Files: `api/_knockWorker.ts` (`ASK_TAIL`, `knockSentence`).
3. **The nightly proof.** Once a night the server asks each door one question by name and times landing to ANSWER (the ack is kept
   apart). He sees, on the Hub's Agents tab under Nightly Wake Check, one line a name: "Answered in 25 Seconds", "Took Over a Minute",
   "No Answer", "No Door Yet", "No Wakes Left" or "Checking…". Each ping's knock is one of the day's 24, counted like any other: a night
   they were spent (or the one rule held the knock another way, "Wake Held Back") is written `held`, never a pass, never a miss, and
   raises no flag. A miss is one line in Needs a Look ("P1 Missed the Nightly Wake Check"), never a buzz on
   his phone. The proof's question and replies to it are not drawn in his Room. Files: `migrations/0111_wake_proof.sql`,
   `ops/wake_proof_cron.sql`, `hub/hubClient.ts` (`withoutProof`, `wakeProofBoard`), `hub/agentState.ts` (`proofLines`, flag words),
   `hub/AgentsTab.tsx`, `hub/HubFlow.tsx`.
4. **Doors for Dot, Alfred and Astra.**
   - Dot (mail): the worker sends the wake mail with the knock sentence when the three settings exist. They do not, so with 0110 the
     door reads not ready: Who Is Here says "Can't Be Woken Yet", the line under his name says the same, and Needs You carries
     "Dot Can't Be Woken Yet · Its Wake Email Has No Sender" with Hand It to the Team. No address was invented.
   - Alfred: a `poll` door (his loop calls the new gateway method `knock.wait`; the Room says "Picked Up at Its Next Look") or a
     `webhook` door (https only, public host name, no redirect followed).
   - Astra: nothing in code names her. The moment a connection exists she is pickable in the Room; with no door her line says
     "Reads It at Its Next Check-In".
   Files: 0110, `ops/knock_doors_more.sql`, `api/_knockWorker.ts`, `api/agent.ts`, `substrate/gateway/{protocol,handler,mcp}.ts`,
   `hub/doors.ts`, `hub/RoomScreen.tsx`, `today/Remodel.tsx`, `intake/words.ts` (`DOOR_NEEDS`), `docs/catalog/AGENT-GUIDE.md`.
5. **The interrupt ping with the app shut.** His phone leaves the server the moments at which a question's deadline or a clash would
   cross into the interrupt lane (ids, times, a kind, never a word); the server owes ONE ping at each through the 0092 ledger (rate,
   quiet hours, the phone's receipt). The alert says the kind only ("A Question Is Due Soon", "Two Events Overlap Soon"); a tap opens
   that question's sheet, or Needs You for a clash. Answered or moved, the phone's next list takes it off before it is sent.
   Files: `migrations/0112_owner_moments.sql`, `ops/owner_moment_cron.sql`, `deliver/moments.ts`, `deliver/lanes.ts` (comment),
   `today/Remodel.tsx`, `push/pingTarget.ts` (place `needs`), `shell/AppShell.tsx` (one branch), `public/sw.js` (`plainWords`).
6. **Room stars, pins and reactions across his phones.** Owner-only rows; the newer change wins; a mark taken off is learned by the
   other phone; offline marks wait on the phone and settle; marks the phone already held go up once. No assistant can read one and
   the Room's record is never written. Files: `migrations/0113_room_marks.sql`, `hub/roomMarksSync.ts`, `hub/roomMarks.ts`
   (`onRoomMark`, `putRoomMarks`), `hub/RoomScreen.tsx`.

## 2. Migrations and ops files, in run order for Alfred

Earlier and not mine, owed first: **0089 + `ops/knock_doors.sql`**; then **0097, 0101, 0103, 0104, 0106, 0107 + `ops/named_doors.sql`
+ `ops/knock_kick.sql`** (0110 needs 0097, 0101, 0103 and 0107; 0104 and 0106 are needed by nothing of mine). **0102 is ON HOLD for
Dot: it is not in this list, nothing of mine needs it, and the whole chain was run locally without it.**

1. `0110_knock_for_everyone.sql`. Needs 0097, 0101, 0103, 0107; refuses and changes nothing without them. Until run: @Name to
   everyone knocks only the lead door, doors report no `ready`, `knock.wait` answers UNAVAILABLE, the app draws as today.
2. `ops/knock_kick.sql` again (its WHEN gained the @Name case; safe to run twice).
3. `ops/knock_doors_more.sql`. Alfred's poll door can go in now; Dot's block only once the three mail settings are set.
4. `0111_wake_proof.sql`. Needs 0110. Until run: no Nightly Wake Check section, no proof flag.
5. `ops/wake_proof_cron.sql`. Needs 0111 and the knock clock (`ops/knock_cron.sql`).
6. `0112_owner_moments.sql`. Needs 0092 only (works with or without 0101). Until run: an interrupt is in the app only.
7. `ops/owner_moment_cron.sql`. Needs 0112 and `ops/owner_ping_cron.sql`.
8. `0113_room_marks.sql`. Needs the Room with seats (0078, 0089) only. Until run: marks stay on the phone that made them.
Each has `rollback/<name>_down.sql`; undo in reverse order (0110's undo refuses while 0111 or a webhook or poll door is there).

## 3. Environment variable NAMES (no value is in the repo, a log or this record)

Existing, still unset for Dot: `JARVIS_WAKE_EMAIL_KEY`, `JARVIS_WAKE_EMAIL_FROM`, `JARVIS_WAKE_EMAIL_TO`. Existing pattern:
`JARVIS_KNOCK_<NAME>_TOKEN`. New: `JARVIS_KNOCK_<NAME>_URL` (a webhook door's https address).

## 4. Could not be built, and the concrete missing thing

- Dot waking: a mail provider account (the worker posts to Resend's API), a verified sender, the three values in Vercel, and Dave's
  own yes to Dot's mail subscription.
- Alfred waking: his loop calling `knock.wait`, or a public https address and its key.
- Astra: a connection.
- The question tail taking effect: one line in the on-call scheduled task's own instructions, which live outside the repo.
- "By-name wake proven live for everyone" and "the nightly proof passing under a minute for all": not true and not claimed. No
  migration of mine is applied and no night has run.
- Marks are read when the Room opens and when the app comes to the front. A live push of a mark between two open phones is not built.
- Starred Messages in his conversation (`chat/`, fenced) reads the phone's store, so another phone's stars show there after the Room
  has been opened once on this phone.

## 5. Readings I made (each is his to overrule)

- The proof's knock is INSIDE the day's 24 and held by them (the lead's correction, 2 January 2027: "The ceiling is his loop limit:
  never raise it in code", and a kind of knock outside the count is a raise). My first build had it outside; that is taken out. A night
  costs one knock per door that can work, out of the 24. A held proof is `held` on its own board, and alone it does not raise "No Wakes
  Left Today" in the night; a knock owed and never taken is the clock failing and is still timed and flagged as a miss.
- A missed nightly proof is a flag and a Needs You line, never a push: its owed ping is written off on the ledger as `PROOF`.
- "An answer" is the agent's reply to the ping; failing that, its door's seat's next message inside five minutes.
- A poll knock counts against the 24 like any knock; its no-answer window is 300 s plus the door's look interval.
- The wake mail's body is now the knock sentence (Dot's 22 December spec said an empty body).
- A webhook host is checked by name and by a DNS-over-HTTPS lookup (the resolver sees the host name only); it fails closed.
- A moment is owed at the thing's time minus his usual gap between opens (`deliver/opens.ts`), the lane's own rule turned round.
  A thing already inside that stretch while the app is open is the app's to say and is not left for the server. Only the two things
  the lane knows have a clock: a question's deadline and a clash.
- `open=needs` is a third place an alert can open (the first two: room, hub). An older build opens the app and goes nowhere.

## 6. Checks run, and what is not proven

- `npx tsc --noEmit -p .` clean. `node tools/catalog-gate.mjs` clean.
- SQL, local Postgres: `knockforall.sh` 65 of 65, `nameddoors.sh` ALL OK (71), `wakeproof.sh` 45 of 45, `ownermoments.sh` 27 of 27,
  `roommarks.sh` 20 of 20, `mcpdoor.sh` ALL OK (14), `doors.sh`, `wakeheld.sh`, `wakefanout.sh`, `knock.sh` ALL OK, `ownerping.sh`
  162. The whole chain in file order without 0102, each of mine twice, and the four undos in reverse: no error.
- Unit: `hub/wakeForAll.test.tsx` 16, `deliver/moments.test.ts` 13, `hub/roomMarksSync.test.ts` 14, `gateway/knockWait.test.ts` 8,
  `api/_knockWorker.test.ts` 24. One run of `src/hub/HubFlow.test.tsx src/today src/push src/shell/menuOpens.test.tsx
  api/_pingWorker.test.ts api/_knockWorker.test.ts src/substrate/gateway`: 103 files, 1328 passed. Last run, `src/hub src/deliver` and six laws: 33 files, 683 passed.
  The Needs You line for a door that cannot work is covered by `doorTrouble`'s unit test, not by a rendered test of the page.
  Laws: `laws.test.ts`, `signedLook`, `sheetFields`, `shortCopy`, `waitingLook`, `hyphenLaw`, `appName`, `undoLaw`, `savedLaw`,
  `emptyState`, `oneFlow`, `backNav`, `sheetCloses`, `pressAnswers`, `strongHeads`, `secondTier`, `alertLine`, `swipeAway` pass.
- Pins I moved, and why: `api/_knockWorker.test.ts`, the wake mail's body (empty to the knock sentence: the order);
  `tests/mcpdoor.sh`, the tool count 40 to 42 (`knock.wait`, and one tool already on main that the pin had missed).
- A proof I repaired: `tests/mcpdoor.drive.ts` read the first part of a tool's answer as JSON; since the intake leads an answer with
  words (26 December) it could not run on main at all. It reads the last part now. One line.
- Shared files touched, small and additive: `substrate/gateway/{protocol,handler,mcp}.ts`, `api/agent.ts`, `hub/hubClient.ts`,
  `hub/roomMarks.ts`, `shell/AppShell.tsx`, `public/sw.js`, `intake/words.ts`, `ops/knock_kick.sql`, `tests/nameddoors.sh`.
- NOT proven: anything on his iPhone, the live site or the live database; a real wake mail; a real webhook; a real push for a
  moment; two real phones sharing a mark; the worker's DNS lookup from Vercel's edge; the nightly proof against a real door.
  No walk under `tools/speech/` was run and no new page state was walked at 430.
