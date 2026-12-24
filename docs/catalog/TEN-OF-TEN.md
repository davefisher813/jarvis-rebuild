# The 10/10 program (Astra's specification, ordered by Dave through Alfred, 24 December 2026)

The aim, in her words: a 10/10 HAiGEN is an app Dave can trust to take responsibility for the things he tells it, even after he has forgotten
them. Thirty-one items in six groups, built in her order, each group landed, proven on the live app at phone width and reported once.
Dave's settled picks, tiers and design law govern. Where her spec and his record disagree, his record wins and the report says so.

Her disagreements are part of the program: no new agents until the team is dependable; modules share one interaction model and are reached
through conversation; no invented scores; no cosmetic rounds ahead of interaction fixes.

## Group 01, make every word safe

| Item | What was built | Where |
|---|---|---|
| 01 One composer | One box for the main conversation and the Room. It grows as a copy of its own words in the same cell, so a key measures nothing and moves nothing above it. Incoming replies never touch it. | `src/box/ChatBox.tsx`, `styles/quietHome.css` |
| 02 Two in flight | A tap takes the words at once, frozen with who they were for and their own id, written to the phone before the box clears. A late answer touches only its own message. Sends go one at a time, in order. | `src/box/outbox.ts` (Room), `src/box/saying.ts` (main) |
| 03 A send with an answer | The bubble is drawn at the next paint. Still Sending at 3 s. At 10 s the Room is read for the message before anything is sent again. A send that fails goes back into the box, addressed as it was, or stays in the thread with Try Again and Discard if the box holds newer words. Send is never off while there are words. A recipient who is gone never becomes Everyone. | `outbox.ts`, `hub/RoomScreen.tsx` |
| 04 Where he was | The draft, who it was for and anything attached are kept per account and per conversation, with no expiry. Another account on the same phone sees none of it. A message more than an hour old (ten minutes in the main conversation) is held for him and never sent by itself. Resumed words always ask before they save. | `src/box/keep.ts` |
| 05 See failures first | Every send leaves a trail under its own id: tap, kept on the phone, tried, saved by the server, shown. Times and codes only; no column can hold a word. 0091 flags a send stuck past a minute by the step it stopped at, counts three failures in ten minutes as one flag, clears on recovery, and a monitor that stops raises its own flag through the watchdog. A probe posts and dedupes a message nobody owns every five minutes and rolls it back. Record: `SEND-TRACE.md`. | built, applied live 24 December (Alfred) |

Also in this group: long messages go whole (Room 50000 characters now that 0090 is applied, 24 December; before it the app sent one long message as
numbered parts and draws them as one), pictures and files paste and attach in the box, the mic stays beside Send, a late dictation lands in
the draft, and the keyboard's last height is applied on focus so the box does not slide.

### Proof, 24 December 2026

The real app in a browser at 430 by 932 with an iPhone's safe areas, the keyboard band emulated, processor slowed four times, and a stand-in
Room that can hang, lose its answer and fail (`box.cjs` in the session's scratch, both with and without 0090's `room_post_once`, light and dark):

- 99 keys typed with an emoji while 9 replies arrived: every character kept, focus and caret kept, the dock never moved. Worst key to paint 40 ms.
- Tap to bubble: 46 to 49 ms.
- A hung, B typed for Dot and sent while it hung: B reached Dot only. A came back into the box addressed to Everyone and landed once on the next tap.
- App closed with words in the box: there on reopen, in both conversations.
- 16,691 pasted characters arrived whole (five numbered parts today, one message with 0090) and drew as one bubble.
- A picture pasted into the box showed as a chip and sent.
- Sent with no connection: waited, said so, went when the connection came back.

Not proven, and said plainly: all of this ran in Chromium. No iPhone and no WebKit browser is available to the build, so the keyboard slide,
the dock under a real finger, picture paste from the iOS clipboard and dictation on the phone rest on a phone run. Her "100 replies stream
in" ran with 9. The p95 figures need a far larger sample on his phone.

### Where his record won

- Read position (item 04): his ruling stands, the day's first open is on the day and later opens are on the newest message (`chat/dayOpen.ts`).
- A failed send (item 03): his order was "A send that fails stays in the box with a retry", so it returns to the box before it is a card.
- The draft in the box replaces pick f, Draft Preview and Resume, by his later word ("the draft is still there when he comes back").

### Waiting on Alfred

Apply 0089, then 0090 (`docs/catalog/AGENT-ROOM-LONG.md`). Without 0090 the app works as above; with it a repeated send is refused by the
database itself and a long message is one message.

## The ping system (Dave, 24 December: "The ping system has to be flawless though. We really, really have to focus on that.")

Moved to the top with the chat box by his word. The record, leg by leg, with what is proven and what is not, is `PING-STATE.md`. Built this
day: his phone's leg (0092, the app's own web push sender, a receipt from the phone, the board, the failures that show). Live since 24 December
(Alfred: 0092, its clock, the key pair); no ping has been proven on his phone. Dot waking and the original Duet chat waking are written there as not working.

## Two builds from his order of 24 December: settings from scratch, and the automatic intake

"What would be the absolute best settings we can fucking have?" and "when an agent goes into HAiGEN there's a handful of things it
automatically does initially, right away." Brainstormed in the Room first, by his rule. What the team settled for the intake: one server
built snapshot at check-in (now, late and due, idle, waiting on him, yours), each block stamped with its source and freshness, unavailable
never shown as empty, every finding answered and claimed once, one digest line to him. Settings: his sign-off on phone renders comes before
a live settings page is replaced.

- **The intake is built** (24 December; `AGENT-INTAKE.md`): 0093, the reading in `jarvis-app/src/intake/`, `checkin` leading with it,
  "See Your Day at Check-In" on each assistant's page, one line in Needs You. Applied live 24 December; Alfred applied 0093 and ran
  `ops/intake_day_on.sql` for Dave's account.
- **Settings is designed and rendered, not signed** (`SETTINGS-DESIGN.md`, artifact "HAiGEN Settings, for Sign-Off"). Nothing live moved.

## Dave's ruling of 24 December, for item 08 and every permission question after it

"That in my opinion is settings, like the amount of power the user allows the app and the AI agents to have, that's what it should boil down to.
I don't want to fucking decide that for people." Power is each user's own setting in the Never / Ask Me / You're Free tiers. His own level
stands as built. It is not the default for anyone else, and no basic permission question of this kind goes back to him. Built in group 02
(item 08): the own-event save is a per-user tier (`chat/power.ts`), a new account starting at Ask Me and an account that lived under
the old rule keeping You're Free. The whole table, cell by cell with its test, is `POWER-MATRIX.md`.

## Group 02, make the front-door AI trustworthy

Built 24 December 2026, item by item against her pass-when lines. Each has a test file named here that runs the real conversation.

| Item | What it is now | Held by |
|---|---|---|
| 06 Know the actual team | The roster is read from the server every time (`chat/team.ts`, `chat/useTeam.ts`): every assistant that is not revoked, how each stands (here, waiting, scheduled, late, not connected) in the Room's own words, and what each may do from his tiers. "Who can do this?" is answered from that on Home and in the Room (`hub/roomCan.ts`). The four hard-coded names are gone. Out of reach: "I can't reach your agents list right now · I won't guess". A revoked connection answers 410 at `/api/agent` and 401 at `/mcp` on every method. | `chat/team.test.ts`, `chat/ChatFlow.typing.test.tsx`, `hub/agentState.test.tsx`, `substrate/gateway/tierMatrix.test.ts` (162) |
| 07 Understand casual language | A line the app's own reader is sure of is handled before the model, with the AI on or off (his pick B). The reader takes the asking words off, stops treating a day that is the topic as a due date, a bare "monthly" as a repeat, a change to something that is not there as a new event, a bare verb or "send it" as a task. With no model, a meeting with a day and no time is asked "What time?" once. | `chat/casualLanguage.test.tsx` with `casualLanguage.corpus.txt`: 203 labelled lines, AI off and AI on |
| 08 Enforce his rules at execution | Landed first, at 44ae6b7. `POWER-MATRIX.md`. | `chat/power.test.tsx`, `tierMatrix.test.ts`, `tests/requestnever.sh` |
| 09 One request, separate effects | `chat/plan.ts`: a calendar change, a message about it and a watch for the reply are read into ordered steps. Everything is found before anything is done, one summary names each step, each protected step has its own card, a step that does not happen holds the ones after it, and Try Again resumes at the missing step. | `chat/plan.test.tsx` (18) |
| 10 Proof and honest Undo | A change is read back after it is written. "Done" is only for one read back from his records; one still on the phone says "On This Phone"; one the read-back does not show says "Not Confirmed". An Undo puts back only what is still as the app left it; edited since, it is left alone and the thread says so. Undoing a plan's move after its message was drafted offers a correction draft. | `chat/proof.test.tsx` (8) |
| 11 Useful when AI fails | `chat/later.ts`: the line is written into his conversation first with the day and time he said it, and "Saved for later" shows only after that. When the AI is back it is put to him once, read against the day he said it. A day that has passed is shown and the words go back in the box; it is never run. | `chat/later.test.tsx` (10) |

### What the 95% does and does not measure

`casualLanguage.test.tsx` types each labelled line into the real conversation over one small life, approves every card, and compares
what was written with the label. With the AI out of reach every outcome is the app's own: 203 of 203 as labelled, no wrong write.
With the AI on, the model in that test is a stub: the app finishes 78 lines itself, the same as with the AI off, answers 32 from his
records, and hands the other 93 to the model untouched, and nothing is written wrong on the way. **How well the live model then reads
those 93 is not measured here.** That needs the real model on his account, and is part of the 14-day test. With the AI off, 112 lines
end in a write and 91 in none; 59 lines are labelled nothing-written outright (questions, sends, things too vague to file), and a
further 28 allow it beside a write, for a line a person might mean two ways.

### Where his record won

- **A message is a draft, never a send** (the chat's hands, 24 October: "a send is never the agent's: it ends in the composer"). Her
  item 09 test says "retrying sends once". Here the step parks a draft for Compose and the plan reads "Message drafted, not sent"; the
  failure line is her own words, "Moved · Message unsent".
- **Clear local requests first** (his pick B, 20 December) over "interpret the whole utterance before shortcuts": a line the app's
  reader is sure of does not go to the model. A line holding more than one thing still goes whole.
- **His own typed event is each user's tier** (24 December), so in a plan the move runs at once under You're Free and on a card under Ask Me.
- **A watch for a reply is a Waiting item on its own card**, an unlisted effect under the 18 December ruling.

### Not done, said plainly

- The plan reads one shape: a calendar change, then a message about it, then a watch. Other combinations still go to the model.
- The message goes by email only. A contact with no email holds the step and says so.
- "On This Phone" stays on a receipt after the change has gone up; the receipt is not rewritten.
- A saved-for-later line run by the model depends on the model honouring the note that says when it was said.
- 0094 (a card under Never goes stale) is applied live (Alfred, 24 December).

## Group 03, close the loop across people and agents

Built 24 December 2026, item by item against her pass-when lines.

| Item | What it is now | Held by |
|---|---|---|
| 12 A commitment with an end condition | Three states in plain speech, read from records he already has (`chat/commitments.ts`): what he is waiting on is a Waiting record, what he owes is his own task with that person on it, a job handed to an assistant is its work item. "Who owes me something this week?" is answered from them, with the AI on or off, and each line opens what it rests on in one tap. "Kim owes me the contract by Friday" and "I owe Dana the budget by Monday" are tracked on a card. Handled keeps what closed it (`WaitingService.resolve` takes the evidence). A draft is never a reply. | `chat/commitments.test.tsx` (18) |
| 13 Follow-up that stops itself | `email/followUp.ts`, `email/followUpRead.ts`: a due follow-up is checked against its own thread and its own person before it is put to him. A real reply shows "They Replied" and stops the nudge; an automatic reply and a vague one are told apart and neither closes it; mail read more than 20 minutes ago is read again first, and if it cannot be, the line says "Cannot Verify", never "No Reply". One line for one thing across mail, tasks and the Room. | `email/followUp.test.ts` (26), `today/NeedsFollowUp.test.tsx` (9) |
| 14 A dependable handoff | No new migration. Her scenario is run start to end on a real Postgres over the whole chain: an agent crashes after it acts and before it reports, the job is recovered with its proof, the action is not done twice, a seen question stays open, a second seat on the same connection gets its own ping, a stale claim is refused on every side effect. | `tests/handoff.sh` (29 checks) |
| 15 Reachability people can trust | Holding is said only off a wait the server sees now; a scheduled assistant reads "Scheduled, Not Live"; urgent work goes to one live seat, then the next, then to him once at 60 seconds; repeated failures are one incident; a killed listener is caught and the knock is the other route. The phone now measures its own arrivals (`hub/roomTiming.ts`): 400 samples kept, and no 95th is quoted under 200. | `tests/reach.sh` (22 checks), `hub/roomTiming.test.ts` (10) |
| 16 Decisions that survive a new chat | A decision has a scope (who or which area it is for), the day it starts, and can be revoked and put back (`decisions/scope.ts`, `chat/rules.ts`). "What did I decide about receipts for Kim?" picks the narrowest one in force, says what it set aside, and asks when two apply in different places. "Why did you do that?" answers from the last thing done in this chat, with a link. "Revoke that" is a card; a revoked decision leaves his answers, search, and what the AI is told, and stays on the Decisions page under No Longer in Force. | `decisions/scope.test.ts` (13), `chat/rules.test.tsx` (15), `decisions/DecisionsFlow.revoke.test.tsx` (2), `tests/revoke.sh` (12 checks) |
| 17 One place to find anything | One finder (`search/find.ts`) ranks tasks, events, notes, contacts, projects, goals, decisions, files, facts, Waiting, bills, receipts, mail the app holds, and his own earlier lines in the conversation. Each hit carries the exact line that matched with the field it came from, and its day. A query that names a contact never returns a record linked to somebody else; a name two contacts fit is asked about first. What was not covered is said (`search/coverage.ts`). The sidebar's as-you-type list reads through the same finder. | `search/find.test.ts` (18, the fifty known answers), `chat/findAll.test.tsx` (7) |

Also in this group, from Dot's note on the intake: a block's cap of twelve no longer holds back anything urgent. Every late, clashing,
happening-now or flagged finding is in the first read; the rest wait behind `next`, twelve at a time (`intake/build.ts`, `intake` takes `after`).

### What her numbers do and do not measure here

- **Item 17, fifty known answers:** 50 of 50 with the answer in the first three rows he sees, zero results linked to another client, over
  a fixed set of records in the test. It measures the finder. It does not measure his real data, and mail is only what the app already holds.
- **Item 15, 200 deliveries a route, p95 under 1 second and under 2 on the phone:** NOT measured. It needs the real HAiGEN, his phone and
  0092 applied. What exists is the sampler on the phone, the server's ledger, and the local proofs above. `PING-STATE.md` has each leg.
- **Item 13's replay** (early, late, unrelated, out-of-office, ambiguous, disconnected) runs in tests against made-up mail, not his inbox.

### Where his record won

- **Nothing closes on its own.** Her item 13 says "cancel pending prompts on confirmed resolution". A reply shows "They Replied" and the
  nudge stops; the Waiting record is closed by him. No answer changes a record of his (the intake's rule, and the 18 December ruling).
- **A name in the words never picks a person** (27 October). Two contacts fitting a name are asked about, in search and in a decision's scope.
- **Search-overflow C** (his pick) stays the form of a search answer: the best group open, three links, Show All. Item 17 adds the line and the day to each row.
- **A decision's scope is set on its page**, never guessed from the words he typed in chat.
- **Revoking is a card** (an unlisted effect, 18 December ruling), with Undo.

### Not done, said plainly

- 0095 (a revoked decision leaves an assistant's project brief) is applied live (Alfred, 24 December). `tests/revoke.sh` also covers a handoff that was already waiting when he revoked.
- Other separate chats are not searched: no route opens one message inside another chat.
- The Needs You follow-up line was proven in tests, not seen in a browser: local mode has no connected mailbox.
- Item 15's live numbers, as above.
- Item 14 and 15 were proven on a local Postgres with every migration in the repository, not on the live database.

## Group 04, give Dave a quiet day

Built 24 December 2026, item by item against her pass-when lines.

| Item | What it is now | Held by |
|---|---|---|
| 18 Needs You earns its space | One ranked queue (`today/needsQueue.ts`). A conflict is first, then a decision on a clock or red trouble, then what is late or due, then the rest. Each line says why now ("Late 2 Days", "Blocks Dot", "Overlaps Dinner at 6:00 PM"). The same thing raised by two sources is one line, and the stronger wording is kept. A thing settled anywhere is gone everywhere on the next look and does not come back on a refresh. Each list past the limit is a door with its count. | `today/needsQueue.test.ts` (her seed: 30 signals, 1 conflict, 5 duplicates, 7 routine), `today/NeedsQueue.test.tsx` |
| 19 One Home and three building blocks | Verified and one hole closed: the count beside Needs You in the menu was fed only once the page had been opened, so questions and flags were missing from it until then. It is now computed behind the conversation with the same code as the page (`shell/shelfCount.ts`, `Needs countOnly`). Same order, same count, same actions from the menu, the top bar's mark and the page. | `today/NeedsQueue.test.tsx` ("one count from every way in"), `today/QuietHome.test.tsx` |
| 20 A day that reflects reality | A clash is worked out in real instants (`schedule/reality.ts`): time zones, both clock changes, the skipped hour, and the drive he typed are counted. A chat move into a clash says what it overlaps, on the card and on the receipt, then offers one repair with what it costs ("60 Min Later"). A repeating event always asks Just This One or Every One, each with its preview and its own Undo. The next commitment and a promise with no day are in The Briefing. An agent still cannot write to the calendar: its change is a card. | `schedule/reality.test.ts`, `chat/realDay.test.tsx`, `today/dayHelpers.test.ts`, `today/stackLife.test.ts` |
| 21 Freshness and quiet notifications | One table of how old each source may be, by purpose (`shared/freshness.ts`). Needs You never says nothing needs him on a source it did not read: it says "that HAiGEN can see", which source, and as of when. His quiet hours now reach the ping the server sends (0096): held pings are settled as QUIET and not sent later, trouble rings only if he let it through, a test always rings. Quiet Hours is drawn for any phone that gets alerts (it was native only, and his phone is the Home Screen app). A phone that blocks alerts has its line in Needs You. Mail trouble was already one alert per incident; that is now pinned in her words. | `shared/freshness.test.ts`, `push/quietRule.test.ts`, `tests/pingquiet.sh` (33 checks), `connections/incidentLedger.test.ts` (five retries, one alert, reconnect clears), `today/NeedsPhone.test.tsx`, `settings/NotificationsPage.test.tsx` |
| 22 One visual system in every state | The route inventory is read from the running app's own sidebar and every route is rendered in four passes (`tools/route-states.mjs`). Two things it found were real and are fixed for the whole app: a sheet did not tell a screen reader it was a dialog (67 of 86 places), and a picked chip only looked picked (39 places). | `docs/catalog/STATE-COVERAGE.md`, `shared/sheetDialog.test.ts` |

### What her tests do and do not measure here

- **Item 18's seed** is run against the ranking and the real Needs You list in tests, with made-up signals. "Resolve in Room and watch Home
  and the source agree" is held by a test where the flag is settled on the server's side and the page drops it on its next look; it was
  not run against the live Room, which I cannot sign in to.
- **Item 19's five-second glance test with ten people** is NOT done. It needs people. What stands in for it is the sentence the page opens
  with, which names the next decision or says there is none.
- **Item 20's daylight-saving case** is a London series against a New York day across the March 2026 gap, and the skipped hour, as fixed
  dates handed to pure functions. The day view still draws such a series at its written clock on the weeks the zones disagree; the
  clash check and its words are right, the drawing is not changed.
- **Item 21, "disconnect mail and Money":** Money has no connector to disconnect. Its balances are typed by him and stamped with that day.
  Mail's part is held in tests; local mode has no mailbox, so it was not seen in a browser.
- **Item 22, "real phones, VoiceOver":** not done and cannot be from here. The walk is Chromium at 390 x 844 and 375 x 667, large text
  at 1.4, and offline. Loading, a server error and a denied permission cannot be reached from outside a local build.

### Where his record won

- **"Show one lead card and a count"** (18). His redesign of 23 December: lines on the page, never boxes. The lead is the first line, and
  the page's opening sentence names it ("Start with Pay Ticket").
- **"One Home ... the Today guide with scrolling on"** (19). His later words: the app opens on the conversation with nothing stacked on it,
  Needs You is its own page, and TV Guide Scroll starts off (On brings it back). The frozen guide is untouched.
- **"No agent calendar write before approval"** stands as built. His own exact typed move still saves at once at his level, even into a
  clash: the flag and the one repair come after, with Undo. A repeat asks at any level, because which one he meant is not known.
- **"and smaller"** (22). 320 is not a supported width (Dave, 20 September 2026). The smaller pass is 375 x 667.

### Not done, said plainly

- 0096 is applied live (Alfred, 24 December). It has not been seen holding a real ping yet.
- A held ping is not summed up in a morning alert. It is in the app and in Needs You.
- A typed line never makes a repeating event (a repeat is filed as a reminder, group 02), so Just This One and Every One are reached
  only for events made on the Schedule sheet.
- The glance test, VoiceOver and a real iPhone, as above.

## Group 05, prove the system in real work

Built 24 December 2026. Astra's items 23 to 27. Report: `TEN-OF-TEN-GROUP-05-REPORT.md`.

| Item | What it is now | Where | Held by |
| --- | --- | --- | --- |
| 23 A set by voice | The engine, in both doors. A lift named with its numbers is logged from the one chat box and from the capture box: the kind of set is heard ("warm-up", "drop set"), a variant said in front of a lift is kept ("Front Hack Squat"), one receipt. Right after it, "Actually six" changes that set where it sits and Undo puts it back; "Scratch that" takes back that set and no other. An unlikely number (nobody lifts it, or twice his heaviest) asks first. The same spoken words inside ten seconds are one set; typed twice is two. In a workout, a set logged from the box no longer leaves its words in the box. The workout PAGES are not changed. | `capture/spokenSet.ts`, `setCorrection.ts`, `lastSet.ts`, `logSpokenSet.ts`, `ChatFlow.sayASet`, `QuickCapture.tsx` | `capture/voiceSet.test.tsx`, `chat/ChatFlow.set.test.tsx` |
| 24 Coach and client record | Verified on the desk that exists, and one hole closed. Three asked, two done and a swap reads the same on both phones after the file crosses, with no third set; a signed session keeps the plan it was done against. New: Stop Sharing, which closes the only door a session leaves by and says what was already sent stays with the coach. | `gym/TrainingDesk.tsx`, `gym/coaching.ts` | `gym/TrainingDesk.test.tsx` (three new) |
| 25 A person's whole thread | Verified, and one check added. A drafted message that states an amount found in neither what he asked for nor that person's open records says so in one line before he sends it; the model is also told to supply none. Two people fitting a name are asked about ("Which one?", each with its area). His notes about a person are not in what the model is sent. Nothing is sent from the sheet. | `people/draftFacts.ts`, `MessageDraftSheet.tsx`, `messageDraft.ts` | `people/draftFacts.test.tsx` |
| 26 Capture beyond typing | The same invoice twice. An exact repeat is still one record and the file that came with it is now kept on it. The same vendor and day under two totals was saved twice in silence: both rows say Two Totals, the save says so, each sheet links the other. Worked out at read time, nothing merged. Words in an attachment are read as four fields and nothing else. | `money/ledger/sameInvoice.ts`, `LedgerService.addReceipt`, `ReceiptsSection.tsx`, `ReceiptDetailSheet.tsx` | `money/ledger/sameInvoice.test.ts`, `MoneyFlow.test.tsx` |
| 27 Unfinished work obvious | A tracker account saved with the balance left blank says No Balance Yet and is never drawn as $0.00. A project in The Briefing names its next step, or says it has none. | `money/tracker.ts` (`balanceWords`), `TrackerScreen.tsx`, `today/stackLife.ts` | `money/doubleTap.test.tsx`, `today/stackLife.test.ts` |

### Where his record won over her spec

- **Item 23, the page.** "Lead with the current lift ... Poppins, black, white and gold, solid header." His order is that he signs the
  workout renders before a live workout page is replaced. The engine is built; no workout page moved.
- **Item 24, sync.** She asks for records synced across devices with revocation. His desk (picks M085 to M089) is a file he sends
  himself, by consent given first: "Nothing is sent until you share a signed session yourself." That stands. Revocation is therefore
  stopping the next send, and a file already sent is a copy the coach holds.
- **Item 27, one order on every area.** Her "what needs me, what's next, what happened" on every area is a change to page form. No
  area page was reordered: that is design, and her own rule is no redesign round ahead of interaction fixes.

### Not done, said plainly

- Gym noise and a real microphone: the reader is tested on words, not on sound. A phone run is the proof.
- The correction window lives in memory for five minutes. A reload forgets it, on purpose.
  Since Dot's review (24 December): it is also this conversation's own. "Actually six" said in another chat, or in the chat after a
  set from the capture box, changes nothing and is read as a new line. A second set arriving makes the newest one the subject.
- Item 24: no account-to-account sync, by his record above.
- Item 25: the amount check reads money only, not dates. The chat's own draft sheet checks against what he asked for and not
  against the person's records. Mail history is not searched for a donation's amount.
- Item 26: on an iPhone, a Home Screen web app cannot be a share destination, so "share a link or a photo to HAiGEN" from another
  app needs the native app. Attach in the chat box is the door that exists. A deleted receipt leaves its second copy as a file.
- Item 27: area pages are not reordered. Goals do not name a next step yet, only projects.

## Group 06, onboarding, recovery and daily usefulness

Built 24 December 2026. Astra's items 28 to 31. Report: `TEN-OF-TEN-GROUP-06-REPORT.md`.

| Item | What it is now | Where | Held by |
| --- | --- | --- | --- |
| 28 First win in a minute | A new account's conversation opens on one line, "Tell me one thing you don't want to forget." One approval saves it, and the next line says where it went, how to fix it and how to find it again, once. "What's due Friday?" and "What's open?" are answered from his records with the AI on or off. First run is still his two steps and asks for no microphone, contacts or calendar | `chat/firstWin.ts`, `chat/readLine.ts` (`readDueAsk`), `ChatFlow` | `firstWin.test.ts`, `ChatFlow.firstWin.test.tsx`, `readLine.test.ts`, journey 1 |
| 29 Control, portability and recovery | Two accounts on one phone no longer cross: drafts are per account, the last account's unsent mail, logs and workouts are set aside under its name, a signed-out phone gets no pings, and an account that follows another in one tab reloads. A restore leaves what he deleted in the Trash | `data/phoneOwner.ts`, `shared/draftStore.ts`, `shared/webPush.ts`, `backup/BackupService.ts`. Record: `ACCOUNT-ISOLATION.md` | `phoneOwner.test.ts`, `draftStore.test.ts`, `webPush.signOut.test.ts`, `restoreDeleted.test.ts` |
| 30 A release that proves itself | Eight recorded journeys walk the real app at 390 wide on every change: allowed, denied, ambiguous, malicious, a double tap, a set, offline, interrupted. A stop switch on the deploy refuses every assistant method that starts a change and leaves reading, the Room and questions on | `laws/journeys.test.ts`, `substrate/gateway/protocol.ts` (`STARTS_A_CHANGE`), `api/agent.ts` (`HAIGEN_WRITES_STOPPED`) | The journeys themselves, `stopSwitch.test.ts`, `ChatBox.doubleTap.test.tsx` |
| 31 The 14-day test | Not started. The protocol is written: what is counted, from where, who judges, raw counts only | `FOURTEEN-DAY-TEST.md` | Nothing to hold yet |

### Found by the journeys

The first run of them found a real duplicate action: the second tap of a double tap on Send landed on the microphone, which stands
where the arrow was the moment the box empties. It started a recording, or the first time opened the microphone's explainer over the
thread. The mic holds for a beat after a send (`SEND_BEAT_MS`). Send itself is never held.

A regression was planted to prove the stop (the beat set to zero): four of eight journeys failed and the run exited 1. Restored.

### Where his record won over her spec

- **Item 28, the offer.** His redesign says nothing is stacked on the conversation: no greeting, no card. So her offer is the
  conversation's own first line, for a new account only, in place of the example chips, and it is gone for good after the first save.
  First run stays his pick M094, two steps. No setup tour, by her own list and his.
- **Item 28, agents.** "Introduce other agents when there is a real job for them." Nothing was added: the first run names no agent.
- **Item 29, one place in the Hub.** Sources, what each assistant sees, storage and retention on one page is the settings shape that
  waits on his sign-off (`SETTINGS-DESIGN.md`: What It Sees, Your Assistants, What It Remembers). No live settings page was replaced.
  Today they are real and in separate places: Email's accounts, each assistant's What It May Do, Backup, Trash, Delete Account.
- **Item 31, the scorecard.** Internal, and no screen draws it. No score is invented anywhere: raw counts.

### Not done, said plainly

- Item 28: ten real new people starting unassisted was not run; one fresh account was, in Chromium, four taps to the first save.
  Declining the microphone, contacts and calendar on a real phone was not run (first run asks for none; the mic asks on its first
  tap). Returning tomorrow on a real account was not run; the item is read back the same session and after a reload.
  "Find dentist" with the AI off is still kept for later (a bare Find stays a capture by an earlier call). "What did I just save?"
  needs the AI.
- Item 29: no run with two real accounts on two real phones against the live server. Revoke mid-job was not run live; the gateway
  asks the tier on every call and every second of a held wait (`doorbell.test.ts`, `hub.test.ts`). A note or health log deleted
  after a backup comes back on a restore (the Trash keeps seven kinds, thirty days). Attached files stay on the phone after sign-out,
  unreachable but there.
- Item 30: the journeys run with no model, so they prove the app's own lines; a model's lines are the 93 live-model lines, not yet
  measured four ways. Journeys against production with controlled test accounts need those accounts (Alfred). Nothing mechanical
  stops a push to main on a red run: the suite is run on the exact commit before it ships and CI goes red, and a required check on
  main (a repository setting) would make it a lock. There is no percentage rollout: one production deploy, every earlier deploy kept
  and one step back. The stop switch takes effect on a redeploy, about a minute. Migration rollback is rehearsed against a local
  database in 44 proof scripts (apply, roll back, apply), never on live.
- Item 31: not started. 0091, 0092 and 0093 are live; a ping landing on his phone is not proven, and the start is his word.
