# JARVIS, working notes

Decisions that outlive the session that made them. Short, dated, and only
the ones a future session would otherwise get wrong.

## The chat, rebuilt (Dave, 26 December 2026: "it's like if I asked you to do it"). It governs the conversation over every older note here. Record: `docs/catalog/CHAT-REBUILD-2026-12-26.md`

"I need the HAiGEN chat to have the same level of intelligence, ability to recall, ability to make suggestions, look back on conversations, references, memory ... that you have here in Muse."
"I don't want this to be a case by case thing it should be an overall functionality and ability of the app."
- **Code reads his line first, AI on or off, and does what it is sure of at once** (`chat/wholeLine.ts`, `oneThing.ts`); the model gets only what is left. A statement is the instruction: his two
  events in one sentence are two events with a receipt and Undo, never "want me to do that?", never a task instead. A sure reading has to be SURE: a sentence is never the name of a thing, and
  a pointing word ("it", "her") is worked out or asked about, never saved.
- **Never "I can't", never a dead end.** What the app cannot do goes to his agents with the whole conversation (`chat/hand.ts`, `useTeam.ts`) and the answer lands back in the same place. A line that
  could not be answered is held and goes again by itself (`later.ts`, `useHeld.ts`); there is no Try Again to come back to.
- **Everything put to him is ONE record, the ask** (`chat/ask.ts`, `asks.ts`), a mark on a message: question, choice, approval, suggestion, plan. One open at a time; none while he talks or types; a waiting
  one is one line in Needs You. A done one is its own receipt with its Undo. An ask's change, Undo and options are JSON TEXT inside `provenance`, because every update strips nulls. Do not add a second kind of card.
- **What asks is one list** (`chat/ownRule.ts`): a delete, a cancel, a bill, a subscription, a message to somebody, a decision taken back; what he pasted or a picture says; what somebody ELSE said about
  his calendar; and events under Ask Me. Everything else in his own words is done at once. A spoken or typed yes answers only the card that was open. Table: `POWER-MATRIX.md`.
- **The conversation remembers.** His exact words, in every chat, weeks back (`saidBefore.ts`); facts saved as he says them, one record per thing that can only be one way (`memory.ts`); "look back and add
  what I asked for" in code (`lookBack.ts`). It puts his own real records to him unasked, one at a time (`ideas.ts`); that is the chat's, and the page's one at the foot of Needs You is still one.
- **The strongest model first, the everyday one last** (`ai/chatModel.ts`; `AI_MODEL_CHAT` takes the list's place). A `schema` call stays on `AI_MODEL`: the newest models refuse a forced tool.
- **The main conversation's day turns at five in the morning, not midnight** (`ChatFlow.tsx` `dayStart`, as `paste/when.ts` `sameNight` already read his weekdays): he is up past midnight, and what he had just
  said folded away in front of him. "A reminder" is a new one and "the reminder" is one he has (`paste/remindWords.ts`).
- **A fresher list drops the store's three-second copy before a page is told** (`data/store.ts` `tellFresh`). Do not call `notifyFreshLists` from a sync path by itself: the page then draws the old list and never looks again.
- **His line is put into plain words once, in one place and one order** (`chat/plainWords.ts`; 27 and 28 December 2026): the marks and the stops the phone puts in come off (`phoneMarks.ts`, `stops.ts`), rough times, shorthand
  and slips are spelled out (`roughTime.ts`, `spelled.ts`, `typos.ts`, `apostrophes.ts`), the talk around a thing is taken off it (`toThePoint.ts`, `roundIt.ts`), the pauses he left out go back (`pauses.ts`), a thing said another way round is turned into the
  order the readers know (`otherWay.ts`), a change of mind takes its last meaning (`finalMeaning.ts`), and a question is matched to the one the answers know (`records/sameAsk.ts`). Every PART of a line goes through the same. A new way of saying an
  old thing goes in one of those, as the shape of a sentence and never as one phrase, with lines it must leave alone in its test. What he said stays in the conversation as he said it, and pasted words are never put through it. A time said in words is read in ONE place, for both doors (`paste/spoken.ts` `clocksSaid`). A holiday by its name is one list (`shared/holidays.ts`).
- **Nothing is made from half a line** (28 December 2026; `chat/accounted.ts`, `properName.ts`, asked at the very end of `wholeLine.ts`): a name that is a piece of what he said, or something he said that no part of the reading used, and the AI reads
  it, or it is held. An order about one of his that could not be read is never made into a new thing. A long line is cut where he stopped for breath and done by code only where every piece is sure (`inPieces`). An answer beside a change is read
  after the change. With nobody to ask, the app's own reading passes the same check (`stands`): news that settles or changes a thing of his is held, never "Got it", and talk about a thing is only talk. A new reader does not get round this: loosen it only with the lines it caught in front of you (`accounted.test.ts`, `pieces.test.ts`, `properName.test.ts`).
- **The app settles a line by itself only when all of it is plain** (28 December 2026; `chat/certain.ts`, asked last in `wholeLine.ts` when there is an AI to ask): every number, day and length he said is in what comes of it, a name is a name, and no
  word that turns a meaning round is let go of. Otherwise the AI reads it. On a hundred lines nobody had seen, the build before settled 48 alone with 19 wrong; this one 29 with 3. The list is of what is RIGHT with a reading: do not turn it into a list
  of faults. Loosen or tighten it only against the starred conversations (429), which must still ask the AI nothing. A word that IS in what comes of a line is never a reason to hand it on (2 January 2027: with
  the AI on, "1 and 3 are done" was read right and then sent to the AI over the word "numbers"), so every line of the stress bench runs with the AI on and silent too; one that is the AI's to read says so with its own `ways`.
- **A scrap of a sentence is never a name** (`chat/alsoHeard.ts` `aScrap`): where one would be, code saves nothing from that line and the whole of it goes on. An answer never says a scrap back either (`records/question.ts` `aTopic`).
- **"Got it · Nothing was saved" is only for a line that asks for nothing** (`chat/alsoHeard.ts` `wantsDone`): an order, a question or money he paid anywhere in it, and it is held or read by the AI instead.
- **The box does what Muse's does** (2 January 2027; record `docs/catalog/CHAT-PARITY-2027-01-02.md`): a line he sends again takes the place of the first (`chat/inPlaceOf.ts`): what it did is taken back by its own Undo, the two lines are never
  up together, and Keep Both is over the box. Try Again leaves one answer. What the first hands on goes with the send itself (`takesOn`), or an app closed the instant after Send keeps both. A change to sending, the box or the thread runs
  `tools/speech/parity.mjs` (30 checks at 430).
- **What was shown or done just before is what "it", "1 and 3", "same thing" and "not yet" are about** (2 January 2027; record `docs/catalog/CHAT-STICKS-2027-01-02.md`; `chat/onceMore.ts`, `pointing.ts` `placesSaid`, `itThat.ts`
  `doesToWhat`, `justDone.ts`): worked out from it, or asked about, never the name of a thing. What a thing waits on, said first, is turned round (`otherWay.ts` `ifFirst`). One day said once is the day of every amount in the line, and what is
  PAID was paid on a day gone by (`paste/parts.ts`, `deterministic.ts`). A new reader is replayed over the kept conversations BEFORE it is called done: this round's first cut read "pull up Marco's contact" as a delete, and only that replay showed it.
  "This Friday" is a day and never a pointing word. Walk: `tools/speech/sticks.mjs` (22 checks at 430), whose lines follow one another as his do: it found two faults every bench had passed.
- **What he already did is never on his calendar, and what he arranged is called by the thing** (2 January 2027; same record, 12 to 24). "Called the plumber at 4 Friday" is heard; "booked dinner with Kim Friday at 7" is Dinner with Kim. Each
  day with its own hour is its own (`paste/parts.ts` `ownHours`), and the same thing again on a named day comes after the one before it. A note is all of what he said until he orders something. The hours a place keeps are a fact. Money in, or
  a thing still to do, is never "Got it". "Later" and "when I leave work" are asked for an hour, and no hour that has gone by is offered. What he tells somebody is never trimmed: a rule that takes words off his own line leaves a message and a
  note whole (`toThePoint.ts` `hisOwnWords`, `TO_SOMEBODY`).
- **What he pasted is looked at whole before it is a list** (`paste/block.ts`): an invite, a bill, a card, a roster or a text thread is about one thing. A list is `paste/listRows.ts`, and what he says about one on the screen is
  `chat/listTake.ts`, never a task's name. A month said once goes for every day after it, "Tues" is one day, and no due line on a card says a year.
- **The stress bench is the floor** (`chat/stress/`, graded on the records saved, never the words): a class that was fixed gets its lines there, with lines it must leave alone. `open.test.kit.ts` is empty and a line that was right is never put in it.
- **To change how a line is read:** add it to `chat/everyday.transcript.txt`, run with `EVERYDAY_OUT=<path>`, and READ every line that changed before it is kept. Then the battery, the corpus and the journeys.
  Walk: `tools/speech/chatRebuild.mjs` (32 checks at 430). Proven in Chromium with a stand-in account, Room and model: NOT on his iPhone and NOT against the live model until the record says so.
- It supersedes, below: "Still a card" for facts, decisions, money and changes to older tasks; `ProposalCards.tsx`; six reads and three proposals (`CHAT-TOOLS.md` has the thirty-two); the plan as one line.

## Everything should be easy (Dave, 28 December 2026). A standing law for every screen. Record: `docs/catalog/EASY-2026-12-28.md`

"I told you. Everything should be EASY for users." HAiGEN is for users, not only for him.
- **A basic action never waits on other content, and is never only behind a swipe, a hold or an unsigned menu.** Find the full list, add one, finish one,
  change it or take it back: each is in sight, in plain words, on an empty account too. The goal bug was this: Mark Achieved left the page when nothing
  was filed under the goal. A swipe is a second way, never the only way. A new finish or delete ships with its Undo or its way back on the page.
- **All Tasks is the one full list** (`tasks/screens/AllTasksPage.tsx`, `tasks/allTasks.ts`; the menu, My Day): Overdue, Today, Later, No Date, Waiting, Done,
  nothing filtered, each head's number the rows under it. It is `TasksFlow` with `all`: do not build a second list. A blocked task is under Waiting only.
  Waiting records are added and edited there (`tasks/WaitingSheet.tsx`). A door that says "all tasks" or "waiting" opens this page, never the chat.
  Its foot opens Reminders and the Trash, each with a Back that says All Tasks.
- **The menu is four doors and the gear** (30 December: Email is a line in My Day, Finances a line in Your Life). A new page is a line inside one. The doors that hold his things stand open the first time (`Sidebar` `OPEN_FIRST`);
  a line added later unfolds its door once on a phone with folds (`NEW_LINES`), and what he folds stays folded.
- Where a fix would change a signed pick, it is listed in the record for him and not made.
- **Nothing real is compiled into the app** (28 December 2026). `money/trackerSeed.ts` held his own September statement, offered to every account and
  served to any visitor. It is made-up sample data now, every row named Sample and marked `sample`, with Remove on the page. A fixture, an example in
  a prompt or a placeholder is invented, never copied from his records. The old data is still in git history: rewriting that is his call.
  A check that guards against real data never spells that data out (1 January 2027): it says what MAY stand (a name that begins with Sample, the app's
  own words), in a test and in a walk alike (`money/tracker.test.ts`, `tools/speech/sample.mjs`). A test file is read as easily as the app.
- **The E-list** (29 December 2026; record `docs/catalog/EASY-LIST-2026-12-29.md`). A record's sheet leads with its finish ("Mark Done"), then the
  day, then the rest, Delete last (`core/RecordSheet.tsx` `isFinish`, `inOrder`); its close word is Close. A page's foot that must stay in sight
  carries `data-page-foot` or Full Day's fold hides it (`today/oneOpen.ts`). How many tasks are open is ONE function for the page and the
  conversation (`tasks/allTasks.ts` `openTasks`). "Bring back X" is read in code (`chat/getBack.ts`). The tier offer is `suggest/ownEvents.ts`,
  through the gate, his tap only.
- **A contact is read in the one sheet first** (detail B, 29 December 2026; `core/recordViews.tsx` `RecordDoor` in `PeopleFlow` and
  `CategoryDetail`). Record of that landing and of every pick that could not go in, with its reason: `docs/catalog/SELECTIONS-2026-12-29.md`.
- **The basic-actions sweep** (31 December 2026; record `docs/catalog/BASIC-ACTIONS-2026-12-31.md`). Every tick and every move of a day, on
  every page, says so and has Undo. A row that names a record opens that record's sheet, done or not. Edit and More are words in a page's bar,
  never a bare pencil or dots. A repeating event's sheet has Delete Every Day of It beside Skip This Day. A list of records ends in its Trash, and
  areas, money accounts and subscriptions wait there too; a payment does not, because a match to it would not survive the copy.
- **Every pop-up closes two ways** (31 December 2026): pulled down from its top or its title, or by any part with nothing to scroll, and by a
  button that says so. A new sheet draws `.sheet-handle` (or a bar) and a Cancel, Done or Close; `laws/sheetCloses.test.ts` fails one that does not.
- **A locked screen says the kind, never his words, for a server ping too** (fine:52; `public/sw.js` `plainWords`). The page leaves his one
  switch where the worker can read it (`shared/alertRules.ts` `tellWorker`). Unreadable is private. Nothing in there may stop the alert.
- **An event sheet field is wired at every screen that opens the sheet** (`laws/sheetFields.test.ts`); the Time Zone row (fine:37,
  `schedule/zonePick.ts`) is saved only when it was set or is being taken off.
- Walk: `tools/speech/easy.mjs` (52 checks, an empty account and a full one), `sample.mjs` (11), `searchEasy.mjs` (27), `selections.mjs` (8). Chromium with a stand-in database, NOT his iPhone.

## The reset-queue rounds (Dave through Alfred, 1 January 2027). Record: `docs/catalog/ROUNDS-2027-01-02.md`

- **A fix he makes by hand sticks from the first time** (W8: "YES, corrections stick. A fix Dave makes to a translation, a label, or a name's spelling is remembered as his
  standing rule, shown and editable, never silently generalised beyond its scope."). `LearnedRulesService.recordCorrection(..., { sticks: true })` makes the rule at once, as his
  own (one line of evidence, so it never lapses), and a later different fix replaces it. The caller says so where he made it, with Undo: Quick Capture's receipt does
  (`data-kept-rule`), never a toast, because a toast under a sheet is painted behind it. **It is in the conversation since 2 January 2027** (`chat/lesson.ts`, `rules/lesson.ts`,
  `rules/spelling.ts`; record `docs/catalog/CHAT-STICKS-2027-01-02.md`), where his captures really go: an area he puts right, a name he spells out, and a name his phone wrote wrong that he mends before he
  sends. The receipt says "Remembered ...", and its one Undo takes the rule back with the change. Listed under What It Remembers, where it is edited. A spelling is read into every line of his and never into what he pasted.
  What is only noticed (a plan's minutes, an edited draft) still waits for a second sighting in another conversation (M1, `rules/saidIn.ts`).
- **What counts toward the allowance is what Activity holds** (Conflict 1, repair (i): "counts diary-filed acts only (AI Actions plus Copied briefs), and the card says so, so he
  can recount it from his own record"). `ai/acts.ts` counts the Hub's own feed, and Your Subscription draws the number only when the record was read to the start of the period.
  The dollar limit is still what the server holds HAiGEN's own AI to: the app says both, and never says the acts are what pauses it.
- **Swipes** (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense."): the table of every line, its swipe and its reason is
  `docs/catalog/builders/H.md`. A swipe is the same write, words and Undo as the button in sight (`tasks/waitingHandled.ts`), and Delete Forever never swipes.
- **One item goes to the AI from a private area only through the one gate** (fine:96; `ai/sendOnce.ts`, `laws/sendOnce.test.ts`): his tap, that item, that once.
  A restore from the Trash puts links back and says how many (`data/trash.ts` `restore`). A held save says Pending, mail in the queue says Queued (`data/heldEntries.ts`).
- **Twelve settled laws have a machine check with a planted violation** (`laws/settledLaws.test.ts`; what still has none, and why, is `docs/catalog/builders/L.md`).
  Nothing opens a microphone but `speech/mic.ts`. The support address is written in its four places and nowhere else; a fixture's address is invented.
- **An assistant can ask for a delete and never makes one** (Job 5; `hub/deleteRequest.ts`, 0121): one card on the Hub, his tap moves what still matches to the Trash,
  with a receipt and Undo. `HubFlow` branches on `record.delete` before the chat's executor. Ship the app before 0121 is run.
- **The nightly proof's knocks count inside the day's 24** (0110, 0111). One the ceiling held reads "No Wakes Left" and is never a miss. Never exempt a class of knocks
  from the count: that is a raise. 0110 to 0113 and 0121 are NOT applied live, no night has run, and by-name wake for everyone is not proven (`PING-STATE.md`).
- 0108 (an assistant's alternative on a request) is NOT applied live. Walks: `tools/speech/rounds.mjs` (8), `buildersA.mjs` (19), `buildersB.mjs` (15), `buildersH.mjs` (33).
- **The morning report is one line at the head of While You Were Away** (Round 2; K1 to K5; `today/MorningReport.tsx`, 0114). Opening it is the acknowledgment; unread 12 hours it pauses
  NEW runs at the gateway (`startsARun`, `RUNS_PAUSED`) and is ONE Needs You line. Its switch and time are on Needs You, This Page, never in Settings. A field in an `OptionsSheet`
  is outside `.ruled`: give it the scope or it is the browser's raw field. 0114 to 0116 are NOT applied live; 0115 purges a forget's copies at 7 days, not 12 hours (Dave, 2 January 2027: "Keep my 7 days"; `forget_hours` 168), so a chat forget's Undo lasts R3's 7 days. Walk: `tools/speech/morningReport.mjs` (13).
- **Round 3** (2 January 2027; `docs/catalog/builders/G.md`). A guest moves their own booking from their link (fine:81): the policy is the owner's setting on the service, one module for the
  route, the guest's page and the owner's page (`booking/guestPolicy.ts`, `api/_bookMove.ts`); a move is the same booking and the same calendar event, never a second. Track 3's 0008 is NOT
  applied; without it a move works under "any time, no limit" and the owner's policy lines are not drawn. **The worker never answers `/api/` from a cache** (`public/sw.js` v7). Passkeys
  (fine:49, `auth/passkeys.ts`) are drawn only on the sign-in server's own yes; the dashboard switch is NOT made: do not report passkeys as in his hands until it is and one has signed in on
  his phone. **Live coach sharing is parked, not built** (`jarvis-core/supabase/parked/`): it is account sync, which M085 to M089 rule out. Do not number or run it without his word.
  Walks: `tools/speech/buildersG.mjs` (56), `pingForAll.mjs` (14; a stand-in `hub_overview` connection needs a real `mode`, or the Hub throws).
- **A time zone put to a person is its plain name** (Round 4; `booking/zoneWords.ts` `zoneSays`: "Eastern Time", never "America/New_York"). The id is what is sent and stored; it is never drawn on a guest's page.
- 0109 (`jarvis_hub_waiting` hands the newest 50 unseen Room messages and `room_more`) is NOT applied live by the session that wrote it. Proof: `tests/hubwaitinglimit.sh` (15).
- **A wake migration already live is never run again, and a function is never dropped on the dashboard's hint** (2 January 2027; `PING-STATE.md`). 0089 and 0097 each paste an older function back; the drop of
  `jarvis_knock_owed(integer)` stopped every knock. `0122_knock_owed_back.sql` puts back 0110's and needs nothing else run first; Alfred ran it live on 2 January (rule back, count 0), and NO knock is proven since: say "the wake is back" only off `wake_proof_board()`. The Room's message length is `0123_room_post_long_back.sql` (one number, changed where the function stands; NOT applied live), never 0090 or 0104 again (`tests/knockrestore.sh`, 33). A mend is chosen from `ops/room_post_state.sql` (reads only), not from what a run is thought to have left. 0101 and 0103 refuse on a newer rule: that is right.

## A door per named agent (Dave through Alfred, 27 December 2026). Record: `docs/catalog/NAMED-DOORS-2026-12-27.md`

"Each named agent has its own door in the app, Dave can pick who he is talking to, and a ping to a named agent wakes that agent."
- **Who he can pick is read from the server, never a list in code** (`hub/doors.ts` `picks`): its doors (0107, `room_doors`) and who has been in the Room by name (`room_state`).
  A connection several agents share is shown as them, above the box and in Who Is Here, never as itself. The line under the names says what his message does
  (`REACH_WORDS`: Here Now, Your Message Wakes It, Reads It at Its Next Check-In) and is not drawn where the server cannot say. Never a promise of a time.
- **A message to a name goes by `room_say` with the seat** (`box/outbox.ts`). A server with no 0107 gets it on that agent's connection with `@Name` leading his words. A server
  that takes names and has none like it gives his words back ("Not Sent · That Agent Can't Be Named Now"); it is never sent to someone else. A draft addressed to a shared
  connection waits for a name.
- **One routine and one start key serve every Claude door**; the knock names the seat ("... for P1. Check in as P1 on call."), from the door's own row and nothing in a message
  (`api/_knockWorker.ts` `knockSentence`). A woken named session is a fresh one answering under that name, NOT that agent's desk session. Another kind's key is `JARVIS_KNOCK_<NAME>_TOKEN`.
  Everyone-messages knock only the connection's lead door: the 24 a day did not move.
- 0107, `ops/named_doors.sql` and `ops/knock_kick.sql` are NOT applied live by the session that wrote them. `room_knock_kick` was never missing by a rename: it is made by `ops/knock_kick.sql`.
  Dot (no mail sender), Alfred (a machine at home on a loop) and Astra (no connection) have no door that can start them; the record says what each needs. Proof: `tests/nameddoors.sh` (48 checks).
- **The Room's own menu now does everything the chat's does, the Room's way** (`hub/roomLine.tsx`): an edit is a `correction`, a delete a `cancellation`, each posted after Undo has left
  the screen; marks live on the phone; Quiet This Assistant is 0106 and is drawn only when the server reads it. This replaces "A Room message is never changed from the app" below:
  the record is still never changed, it is added to.
- The app reopens where he left off inside 30 minutes (`shell/lastPlace.ts`), never over
  a destination he asked for; an alert opens the exact thing (`push/pingTarget.ts`); a timed event is one instant on the phone's clock (`schedule/eventClock.ts`). Each is in
  `docs/catalog/MESSAGE-ACTIONS-2026-12-27.md`, "The second build". None is proven on his iPhone or against the live model.

## Every message action (Dave through Alfred, 26 December 2026, his 34-line list). Record: `docs/catalog/MESSAGE-ACTIONS-2026-12-27.md`

"He wants edit options on messages, and all options like that, every user friendly feature everyone wishes they had at all times." The record says, line by line, what is built, what was already there and what waits.
- **One menu on every message** (`chat/MessageMenu.tsx`), in his conversations and in the Room: reactions, Reply, Copy, Edit, Star, Remind Me, Make a Task, Log It, then More. A new action goes in that menu, never a second one.
  His marks ride on the message (`edited`, `reply`, `star`, `pin`, `react`, `fwd`); only a reply's quote is told to the model, as a quote.
- **Edit changes his words where they stand; Edit and Resend asks again.** Delete of ONE message asks once (M050), goes to the Trash and has Undo; a whole chat's delete is still hard (`chat_message` stays out of `TRASH_TYPES`).
- **A Room message is never changed from the app**: no edit, delete, star, pin or reaction there (the record is the server's, append-only). A reply is a quote in his own box.
- **The pinned line is the one thing drawn above his conversation, and only when he pins.** It is close to "nothing is stacked on it": if he calls it stacking, take it out of `chat/ConversationTools.tsx`.
- An event from a message always asks its day and time. Nothing in the menu sends anything to anyone: forward to a person is the phone's share sheet.
- What waited on 26 December (reopen, Room edit and delete, a mute in the Room, the exact message from an alert, travel) was built on 27 December: see the note above.
- **Answers arrive as they are written** (27 December 2026; `api/_aiStream.ts`, `ai/streamWire.ts`, `chat/tools/liveWords.ts`, `chat/LiveAnswer.tsx`). Only a whole sentence that will stand is drawn: each goes through the claim filter
  first (`turnWords.ts` `withoutClaims`), so "Done, I added it" is never on the screen for a frame when nothing was added. The reply sent at the end is the one that is saved, once. A try that dies takes its words back and is
  asked again whole. Never draw the model's raw words (`laws/chatTools.test.ts`). Walk: `tools/speech/answerArrives.mjs`. NOT proven against the live model.
- Tests: `chat/ChatFlow.messageMenu.test.tsx`, `hub/roomMessageMenu.test.tsx`. Walk: `tools/speech/messageMenu.mjs`. Proven in Chromium at 430 with a stand-in account and a scripted model, NOT on his iPhone and NOT against the live model.

## Every wait looks like the app and reads one way (Dave, 27 December 2026, in the Room). Record: `docs/catalog/WAITING-2026-12-27.md`

"haigens visuals and loading, processing, ect still are subpar. Brainstorm on all and vastly improve all."
- **A wait is the page's own line, unfilled, on the page** (`shared/SkeletonRows.tsx`): a mark on the margin (22), words at 54, the row's height. Never a box, a circle or a rule
  between lines. A page still arriving holds where the name and the one sentence go, inside the real head's boxes (`shared/SkeletonScreen.tsx`). Both draw nothing for 400 ms
  (his pick fine:47). A new loading state uses one of the two; never an empty screen and never a `fallback` of nothing where a page will stand.
- **The first paint asks nothing of another server** (`laws/firstPaint.test.ts`): no stylesheet, font or script from another origin in `index.html`. The app's font is its own file.
- **The launch screen is the mark, the name and one thin line past 700 ms**, and it lifts on a DRAWN first screen (`shared/splash.ts` `dismissSplashAfter`: the first screen's code
  plus two frames, or 2.5 s). A page above the shell (sign-in, the welcome, booking, `/connect`) lifts it itself: `/connect` once stood under it for ten seconds.
  The mark's place is held before its picture arrives (the tag carries the picture's own width and height): the name once jumped 25 points when the mark landed.
- **A word that says something is under way ends in the one ellipsis** ("Saving…"), never three full stops (`laws/waitingLook.test.ts`). The conversation's working line is led by
  three moving dots (`.chat-live`), opacity only, never read out.
- **A tap is answered the moment it lands** (`styles/haigen-kit.css` rule 21, `laws/pressAnswers.test.ts`, the walk's `dead-tap`). 289 of 575 things he could tap on the menu's
  pages drew nothing while pressed, all of them the new look's own parts. Every button, link and named control now dims while pressed, unless its family draws its own pressed
  look (the list in the rule: rows, buttons, chips, checks, the bar). A new control needs nothing; a new family with its own pressed look joins the list. A line being swiped
  is not dimmed, the frozen guide is not touched, and the phone's own grey tap flash is off only where the app answers. Proven with a held press in Chromium, which does
  not put a pressed state on a synthetic touch: on his iPhone it rides the same `:active` the bar's buttons and the old rows always have.
- Pages are already fetched ahead (`shell/chunkRecovery.ts` `warmPages`); do not build a second warm-up. Measured, not his iPhone: the launch screen is on the screen sooner and
  never lifts on an empty page; the whole open is not measurably faster. Of the three machinery findings handed to P1, one is fixed (below) and two are left on purpose, with reasons in the record.
- **A phone that holds his settings never waits for them at the boot** (`shell/AppShell.tsx`, `held`): only a phone that holds neither his look nor his feedback style waits `SETTINGS_WAIT_MS`. Do not put a server read back in front of the first screen.

## The app opens whether or not the server answers (27 December 2026, the night it went silent). Record: `docs/catalog/SERVER-SILENT-2026-12-27.md`

The server stopped answering for about ten minutes and, signed in as Dave, a reload showed the splash and then a blank white page; the Room showed bars and never said so.
- **Nothing the shell draws waits on the server.** `AppShell`'s boot opens on what the phone holds inside `BOOT_LIMIT_MS`; account settings are taken when they land (`SETTINGS_WAIT_MS`).
  Never `await` a server read in the boot without a limit: the splash lifts itself at ten seconds and what is behind it is a blank page.
- **A page's bars have a limit of their own** (`hub/HubFlow.tsx` `ROOM_WAIT_MS`): past it the page says it cannot be reached, with Try Again, while the read goes on. Never hold one page's
  first read behind another read.
- A change to the boot or to a first load runs `tools/speech/serverDown.mjs` (a server that takes every request and answers none). `shell/AppShell.serverSilent.test.tsx` holds the boot.
- The live build number is `/version.json` and About HAiGEN. Why the server went silent was never found from a code seat: the database's own log is Alfred's.

## His own words save at once, and nothing interrupts him (Dave, 2026-12-26, on his phone, adding his list by voice). It governs over every older line here that says a task, reminder or note he types asks first

"It was asking me to sign off and approve on adding tasks but I was still speaking and trying to let it know what I needed to get done. There has to be a way where when I get pop ups
it's not disturbing everything and it doesn't cause an issue like this." The order: "Adding a task from Dave's own words, typed or spoken, saves immediately with a receipt and Undo. No approval card, ever."
- **Whatever he says in his own words is saved with a receipt and Undo, no card**, with the AI on or off, any number in a line, one Undo for all (widened the same day by his order for the rebuilt chat,
  above: facts, decisions, spending, waiting and changes to a task he names included). What the AI reads out of his own line is his when the thing, its day, its time and its amount are in his line in any form
  he could say them (`tools/own.ts`, `hisWords.ts`, `saidSo.ts`, `telling.ts`); what it added is taken off, and it is told; then it goes by his rule and spends none of the inbox grant. `execute.ts` is still imported by `approval.ts` alone.
- **Still a card, his words or not:** the list in `chat/ownRule.ts` (above), an event under Ask Me, and everything pasted.
  The 18 December inbox grant is what an ASSISTANT may do without asking; do not widen it, and do not read this note as widening it. It is the ACCOUNT'S where 0116 is run (G2; `chat/tools/limits.ts` `confirm`, `grants/ownerGrants.ts`): one count of five across his phones. Where it is not, each phone counts its own.
- **No card and no question is drawn while he is talking or typing** (`box/capturing.ts`: the mic open, or words in the box and a key in the last 12 s). A card his next line talks past folds to one
  row and waits; it is never turned down by it. A "no" only answers a card that was open when he began the line (`chat/saidToCard.ts`).
- **A request that dies on the way is asked again before he is told** (`ai/again.ts`, three more tries over about eleven seconds; one step at a time, so nothing saved is repeated), and an
  empty reply is asked again once (`tools/turn.ts`). Tests turn the waits off (`laws/catalogSetup.ts`) unless they ask for them.
- Tests: `chat/ChatFlow.ownWords.test.tsx`. The table: `docs/catalog/POWER-MATRIX.md`. Proven in Chromium with a scripted model, NOT on his iPhone and not against the live model.

## Every problem carries its fix (Dave, 2026-12-26, on his Needs You page). A standing rule for every screen

"We should have action buttons for problems when we can do it. Like when you say my email's not loading, can I click a button and connect it or something. Just don't give me problems
without solutions all day." Record: `docs/catalog/PROBLEM-HAS-FIX-2026-12-26.md`.
- **A problem line is never drawn with nothing to tap.** `today/ProblemRow.tsx`'s `action` is required. What mends a connection state is one table (`connections/connectionStatus.ts` `fixFor`):
  Reconnect ("Mail Not Updating" is his own example), Try Now, Check Again. The tap mends it on the line (`connections/useConnectionFix.ts`): the Gmail reconnect for that address,
  then the mailbox read now, then the status asked again. Never a trip to Connections first. The Email page's headline and banners follow the same table.
- **Where no tap of his can mend it, it carries Hand It to the Team** (`shared/handOff.ts`, one door set by the shell): the problem's own words go to the Room, once a day per
  problem. A failure toast with no fix of its own gets it from `ToastHost`. It grants no assistant anything and nothing in it is his approval. A new failure passes its own fix
  (`actionLabel`) where one exists; do not write a dead-end error line.
  In the conversation a failed AI turn is held and goes again by itself when a second try can work, and goes to the team by itself when only they can mend it
  (`chat/failureWords.ts` `teamCanFix`); his own limit and his own switch say where he moves them.
- **A flagged row names the actual thing** (`intake/ownerSide.ts` `raisedLine`, `raisedNames`): the record's own name from ALL his tasks and reminders, his calendar and his Waiting
  list, never only today's tasks. The kind at the right; who flagged it only when more than one assistant did. A flagged record he has since deleted is not drawn or counted.
- **Counts on one screen agree.** Each flagged thing is a thing that needs him (`Remodel.tsx` `asked`). A copy of the list says nothing about the count until its own reads have
  answered (`seen`): two copies once took turns saying zero and asked the server about fifty times a second.
- Tests: `connections/connectionFix.test.tsx`, `shared/handOff.test.tsx`, `today/NeedsRaised.test.tsx`, `today/ProblemRow.test.tsx`. Walk: `tools/speech/problems.mjs`. Proven in
  Chromium with stand-ins for mail, Google and the Room, NOT on his iPhone and NOT against his real mailbox.

## The handover, the evidence gate and the four lanes (Alfred's order of 2026-12-26, from the agents' brainstorm). Record: `docs/catalog/DELIVERY-LANES-2026-12-27.md`

- **One item, one lane, decided in code from the item** (`deliver/lanes.ts`): a quiet receipt, a parked Needs You row, a handover on open, an interrupt. Nothing an assistant says about urgency is read.
  Every lane but the receipt stays in Needs You: a lane decides how loudly, never whether. Only a real clock time before he is next likely to be here (`deliver/opens.ts`, kept on the phone) is an interrupt.
- **The handover is ONE line in the main conversation** (`chat/HandoverLine.tsx`): how many need him and the one to start with, in Needs You's own words and count (`deliver/words.ts`). Only when something
  needs him, once a day per lead, never while he talks or types or over a card, never saved, never sent to the model, and a tap on it approves nothing. Never a list, a card, a greeting or a bubble:
  it is a notice, so it wears the one alert shape (`email-note quiet`) and swipes away. Only HIS OWN SEND ends an open (`lastSaid`), never the thread getting longer: a saved thread loading once cancelled it on
  his real account, and every proof had used an empty thread. `chat/ChatFlow.handover.test.tsx` holds it; a chat change is proven on a thread with history. **It sits close to the 23 December redesign ("nothing is stacked on it").** His switch is Needs You, This Page, "Say What Needs You in the Chat". If he calls it stacking, take the one import out of `ChatFlow.tsx`.
- **A suggestion passes the gate or is not drawn** (`suggest/gate.ts`): a source in his records the sheet names, an action he can take, an impact in numbers, not already handled. A dismissed KIND goes
  quieter (7, 14, 28, 56 days, and one more counted instance each time) and is his to turn back up behind the "correct me" door. A suggestion left alone is not a dismissal.
- **The gate never touches a due record.** `today/needsQueue.ts`, `today/Remodel.tsx` and `deliver/` import nothing from `suggest/`; a test holds that. Do not route a bill, a task or an event through it.
- Not built: a server ping for the interrupt lane (the server does not compute his day), "irreversible loss" (nothing knows one), and the team-work brainstorm's tracker and routing (they need a server record).
- Proven in Chromium at 430 and 390 with a stand-in server (`tools/speech/handover.mjs`, journey HANDED OVER). NOT on his iPhone.

## The standard audit, as one job (Alfred's order of 2026-12-26). Record: `docs/catalog/STANDARD-AUDIT.md`, "The sweep of 27 December 2026"

- **The walk has eight passes and twelve checks** (`tools/route-states.mjs`, `docs/catalog/STATE-COVERAGE.md`): 430 light, dark, Reduce Motion, rotated, 390, 375, large text, offline. New on 27 December:
  `unnamed`, `moves`, `light-in-dark`, `small-tap`, `dead-tap`. `PLANT=1` is its planted case; a new check gets a planted fault, or its silence proves nothing
  (`dead-tap`'s first cut threw on every control and called the page clean; only the planted fault showed it).
- **A tap is measured by his ladder and as the HIT** (Dave, 20 September 2026: chips 28, capsules 34, the rest 44), never a flat 44 on the drawn box. A line that takes the tap for a small control inside it says so
  with `data-forwards` (a folded head does, `today/oneOpen.ts`). `.cb::after` is -13, not -11: the bleed is measured from inside the box's border.
- **The bar's blank ground goes to the top** (`shell/TopBar.tsx` `toTop`), and the menu line of the page he is on does too (`Sidebar` `again`), never on the conversation.
- **Not met, and not to be claimed:** Dot's evidence standard (a signed-in phone, a database diff). The live site cannot be signed into from a code seat. PRODUCT.md, DESIGN.md and SECURITY.md are at the root since 2 January 2027: read them.
- **`INSIDE=1` walks one step in** (2 January 2027; `STATE-COVERAGE.md`, "One step in"): up to ten things a place opens, the same checks on each sheet and page. It never presses what leaves the app, it puts the
  account back after each place (a pressed Start once left a workout open and lost every place after it), and its plant goes inside the open layer. `INSIDE=2` presses inside a sheet too and measures the sheet over it.
  A toast from the press before is waited out first. A line that carries `aria-expanded` has said what it is, open or shut. The chat's cards, a page opened from a sheet and a third step are still not walked.
- **A schedule row's name is never squeezed to nothing** (2 January 2027; `styles/ruled.css`): beside Booked and Overlaps the line wraps and the marks go under the name. The frozen guide's rows are left out of that rule by name.
- Still open: the emailed sign-in code (Duet's branch `claude/sign-in-code-2026-12-25`, waiting on the email template), reopen-where-he-left-off (his redesign opens on the conversation).

## Strong heads, the Full Day fold and the Briefing (Dave, 2026-12-26). Record: `docs/catalog/STRONG-HEADS-2026-12-26.md`

"How can we do a better job with subheaders, sectioning off, heirachy, constrasting, color coding ect?" Then, on the team's drawn picks: "finish brainstorming then apply all of them", and
"Build fucking everything. I told you guys if anything I'll tell you later if I want something changed or removed".
- **A section head is a strong head on every page** (`styles/haigen-kit.css` rule 15, `laws/strongHeads.test.ts`): a 2px line in ink, the name at 24 bold, its count small at the right. It amends the
  measured head of D4 A (25 regular) by his order and is still large plain words, never caps. Taking rule 15 out puts the old head back. The section gap stays his 20. Sheets, cards and the workout pages keep theirs.
- **Full Day opens one section at a time** (`today/oneOpen.ts`, `today/daySays.ts`, rule 16): the first stands open; every other head is one line with its number and one sentence read from what the page
  already holds. It is done on the page's own lines: nothing is unmounted, a row keeps its check and its swipe, and the frozen guide is not edited (it opens under its own head). No other page folds.
- **The Briefing sorts goals and projects by what each asks of him** (`today/briefing/`): Needs a Push says why, Moving names the next step with n of m, Holding Steady is one line. Read in code
  from the Goals and Projects pages' own derivations, AI on or off. It holds no task and no approval: the list above it is the one queue.
- **His three findings on his phone the same evening** ("It's too many lines", "They don't look like progress bars", "That's a huge eyesore"): the last line above a strong head draws no hairline of its
  own (rule 20); how far along is `.hg-meter`, 64 wide and green under the count, never a bar the width of a row; three or more Holding Steady are ONE line with a count that opens on a tap, shut on every
  open (`steadySays`). Never draw a list of names as a paragraph.
- **The second tier and the tracker** (same record; `laws/secondTier.test.ts`): a field head on a record page is a small label (`.sh2-label`, `.dec-record`), never a strong head over one line. An event
  sheet leads with its day and time (`RecordView.lead`). A job with a track wears its tracker on the Hub by itself (`hub/stages.ts` `trackProgress`): steps done of all over the meter, the step in hand
  by name, never a percent, and only what waits on him is loud. A tracker in chat or on Projects needs a server record and is NOT built.
  It draws in ONE place, a job's line on the Hub's Agents tab. A track's first step is his approval. The live database (0088) still takes an assistant's Approved
  that cites ANY of his direct rulings by id (three exist: D3, D4, D5): that is a hole, 0102 closes it, and no seat uses it meanwhile. **A build says it is a build** (0102, written 27 December 2026 on his "I approve"; NOT applied live by the session that wrote it):
  `checkpoint` with `track: "software"` when the job opens, once, and the line wears its tracker at 0 of 6 from that moment (`hubClient.tracksFor`). Whose the first step is, is HIS switch per assistant,
  "Start a Build" on the assistant's page (`build_grant`): Ask Me for everyone until he moves it (one tap on the job, words optional), You're Free (the first step of a build that assistant has and has not put to him, recorded `standing`
  and said on the stage), Never. That switch is the ONLY way an assistant's Approved is taken: citing a ruling approves nothing (the scope a job is opened under is the assistant's own word, so `scope` is a label
  for his record), and the calendar track's approval is his hand alone. The migration gives Free to nobody; `ops/build_free_on.sql` sets ONE account's assistants free and is run only on his own order, never
  from a report. A job is never named and done in one call, and a declared job with no finished track is never done. Until 0102 is live only a job waiting on him can be started by his tap
  (`StageSheet`'s `startsHere`); a job that never said what it is gets no Approve. Never approve your own job by citing a ruling, and never report the tracker as visible to him until a live job wears one.
  Proof: `tests/buildtrack.sh` (95 checks, local Postgres; Dot reviews it, and found seven holes across two passes). The monthly review is the month's report under Insights ("December, So Far"); no screen says "Monthly Review", and the menu's search finds Insights by those words.
- **What is due leads and what is done goes last.** Area pages: Coming Up, Up Next, Projects, Goals, then This Week, and "Add to ..." is the page's last line. Finances: Bills, tagged tasks, Accounts, Saving
  Toward, Paid This Month, and the Tracker is a door at the foot. Health: the doors stay under the week ("Do not bury it"), then Coming Up and Up Next; a reminder taken today goes under what is next.
  All Areas: while any area holds open work, the ones with none are one sentence at the foot; Health still leads.
- A name in a sentence that opens something is `.said-name` with `pressable`: words that wrap with the sentence, never a button in the middle of a line.
- Proven in Chromium at 430 and 320, light and dark, and at large text. NOT on his iPhone.

## Settings is a closed list of five (Dave through Alfred, 2026-12-26). Record: `docs/catalog/VISUAL-UPGRADE-2026-12-26.md`

"A control enters Settings only if it is about the user or their account and changes rarely. Never in Settings: per-AI freedom rows, notification or check-in rhythm controls, appearance or theme pickers, any 'advanced' section."
- **The five, in this order, and nothing else** (`more/SettingsPage.tsx` `SETTINGS_FIVE`, `settings/closedFive.test.tsx`): You, Your Subscription, Where Your Information Comes From, Your Data, Voice and Speaking.
  A new control goes on the page of its own subject, never here. This supersedes every older line below about what Settings holds.
- **What left opens as a guest on its subject's page** (`more/SettingsGuest.tsx`, `settings/homes.ts`), with that page's name on its Back: the AI's rules on the AI Hub, alerts and Arrange Needs You on Needs You,
  Booking on Schedule, Training Settings on Training, Appearance and the rest on System (found by the menu's search). The sidebar's search still finds each by its old words (`also`).
- **Your Data is two doors** (`settings/YourDataPage.tsx`): Take Your Data (one tap, one readable file, `backup/takeData.ts`, his five sections in his order, dated, saying what is not in it) and Delete Your Information
  (the disclosures on the card; no delete button exists until he types DELETE). Delete everything lives nowhere else.
- **Your Subscription says only what is true** (`settings/SubscriptionPage.tsx`): there is no price, purchase or reset date in the app, so none is drawn. The allowance is the limit he sets, in dollars. A spent one is ONE
  Needs You line (`ai/allowance.ts`, `today/NeedsAllowance.test.tsx`) with the doors that are true. Never draw "wait until the reset date" before something resets.
- **At most one suggestion, at the foot of Needs You** (`suggest/`): only from something counted in his records, with its count; Confirm, Dismiss (30 days), Stop Suggesting This Kind. Confirm is the only way it is
  remembered, and it lands behind the You page's "correct me" door.
- **A contacts file is said back before anything is asked** (`people/intakeReview.ts`): counted from the file, grouped by cause, Keep as Reference first on every column, three dates on what a file made (`PersonData.intake`).
- The design journal, PRODUCT.md, DESIGN.md and SECURITY.md could not be opened from a code seat; this was built from the order's quoted rulings. The record lists every reading. If the journal disagrees, the journal wins.

## Speech: the first word (Dave through Alfred, 2026-12-25: "People just talk and it captures everything from the first sound"). Record: `docs/catalog/SPEECH-2026-12-26.md`

- **There is one microphone** (`speech/mic.ts`), and every recording goes through it. It is opened by the first touch of the mic button (`useDictation.ready`, `onPointerDown`),
  never by the tap, and a line says Starting until it is open and Listening only then. Do not open a second stream, and do not say Listening early: that word cost him his first one.
- **A microphone open with no tap is the user's switch**: Keep the Mic Ready (`speech/micReady.ts`; Settings, Voice and Speaking, since 26 December 2026), per account and per phone, OFF until they turn it on, offered
  once after a start that was missed (`speech/micOffer.ts`). Never turn it on for anyone, him included, and never let it raise the phone's own question. Only with it on is a word
  begun before the tap kept; with it off, what is said before the phone opens the microphone is lost, and that is said plainly, never claimed fixed.
- **The recording is the truth and the stream is a preview.** Every part is on the phone (`speech/kept.ts`, keyed by account) before it is sent and is deleted only when its words are
  in the draft; a failure retries from the recording, and one left behind is found when its draft opens again. Live words (`speech/live.ts`) are replaced by the recording's and are
  not his draft until then: Send, the kept draft and the arrow go by what is settled (`ChatBox`'s `settled`). The live session uses `TRANSCRIBE_API_KEY`; no key reaches the phone.
- **His tap ends a dictation; only 30 s of quiet ends one by itself** (`PAUSE.end`). A shorter number is a voice agent's, not dictation's.
- **No stretch is lost without a word, and it is two taps** (Dave, 26 December 2026: "there's times where it doesn't get anything at all", "I shouldn't have to hit a lot of buttons").
  The mic takes a tap while the last stretch is being written down. A voice with no words back is a failure with Try Again, never "Nothing Heard". Swiping a notice keeps the
  recording (`aside`); only Cancel deletes. The arrow while he talks ends the recording and sends typed and spoken together, and sends nothing if the words did not come.
  Do not switch the mic off while transcribing, and do not add a tap. Auto-send on silence and a mic with no tap were NOT built: they cross the two lines above.
- **Tidying is rules, never a model** (`speech/tidy.ts`: fillers, new line, new paragraph, scratch that), and nothing of his records rides with speech.
- All of it is asked for by the caller (`live: true`). The workout's voice asks for none of it and is as it was.
- Proven in Chromium at 430 with a scripted speaker (`tools/speech/`), NOT on his iPhone and NOT against the real vendor's live session. This supersedes "the words land ONCE"
  in the 2026-10-27 note below: they are shown as he talks, and still never save or send.

## The 10/10 program and the one chat box (Dave through Alfred, 2026-12-24). The program's record is `docs/catalog/TEN-OF-TEN.md`

Astra's 31 items in six groups are the build order; his picks, tiers and design law govern, and where her spec and his record disagree his record wins and the report says so.
- **There is one chat box** (`src/box/ChatBox.tsx`), in the main conversation and the Room ("I can't even send messages ... I want this chat box full audited and improved to the max"). Do not build a second
  one. Send is off only when the box is empty, never because something else is going. A tap takes the words into a list on the phone (`box/outbox.ts` for the Room, `box/saying.ts` for the main
  conversation) and the list does the sending, one at a time, each try with a time limit.
- The draft, who it was for and its files are kept per account and conversation (`box/keep.ts`, no expiry). This replaces pick f's Draft Preview and Resume by his later word.
- The box's height is a copy of its words in the same grid cell (`.chat-grow::after`). Never measure it in script and never draw a line above it on a key.
- A failed Room send returns to the box as it was addressed; with newer words in the box it stays in the thread with Try Again. A recipient who is gone never falls back to Everyone.
- 0090 (Room messages to 50000, `room_post_once`) is applied live (Alfred, 2026-12-24). Record: `docs/catalog/AGENT-ROOM-LONG.md`.
- Proof of a typing or sending change is a run of the real app at phone width, and it says that Chromium is not his iPhone.

## The front door (10/10 group 02, built 2026-12-24). Record: `docs/catalog/TEN-OF-TEN.md`, "Group 02"

- **A line the app is sure of never goes to the model** (his pick B: "Resolve clear local requests first"): a day and a time, a reminder, a repeat, a stated note
  (`clear` in `ChatFlow.send`). A change to something that is not there is never filed as a new event. `chat/casualLanguage.corpus.txt` is labelled by what a
  person means, never by what the app did; a reader change runs `casualLanguage.test.tsx`, and a wrong write there fails the build.
- **The team is read from the server, never from a list in code** (`chat/team.ts`). Out of reach is said as unknown; a name kept on the phone says nothing of standing or power.
- **A plan's message is a draft** (`chat/plan.ts`): nothing in chat sends mail. Everything is found before anything is done, and a retry resumes at the missing step.
- **Done is only for a change read back** (`proofOf`); an Undo checks the record is still as the app left it (`stillAs`) and leaves a newer edit alone.
- **A line the AI could not read is kept on the answer that says so** (`provenance.later`, written with `appendSaved` before it is shown) and is never run against a
  day other than the one he said it on (`chat/later.ts`). No Try Again is offered for such a line.

## Closing the loop (10/10 group 03, built 2026-12-24). Record: `docs/catalog/TEN-OF-TEN.md`, "Group 03"

- **What is owed is read from records he already has** (`chat/commitments.ts`): a Waiting record, his own task with a person on it, an assistant's work item. No new store. A draft is never a reply.
- **A follow-up is checked before it is put to him** (`email/followUp.ts`, `followUpRead.ts`): stale mail is read again first (`recheckStale`, never a timer in `email/*`), and what cannot be checked says "Cannot Verify", never "No Reply".
  A reply stops the nudge and closes nothing: he closes a Waiting record.
- **A decision has a scope, a start day, and can be revoked** (`decisions/scope.ts`; `DecisionService.list()` is in force only). The narrowest one in force wins; two in different places are asked about. Revoke is a card.
  Scope is set on the decision's page, never guessed from chat words. 0095 (revoked leaves an assistant's brief) is applied live (Alfred, 2026-12-24).
- **There is one finder** (`search/find.ts`), for the conversation and the sidebar. A record linked by id to another contact is never returned for a named one; two contacts fitting a name are asked about.
  Every hit carries its line and its day; a list or mailbox that was not covered is said (`search/coverage.ts`). A failed read is never an empty list.
- **An intake block never caps an urgent finding**; the rest are read with `next` (`intake` takes `after`).
- No 95th is quoted under 200 samples (`hub/roomTiming.ts`). Her live delivery numbers are not measured yet; do not claim them.

## A quiet day (10/10 group 04, built 2026-12-24). Record: `docs/catalog/TEN-OF-TEN.md`, "Group 04"

- **Needs You is one ranked queue** (`today/needsQueue.ts`): a conflict, then a decision on a clock or red trouble, then what is late or due, then the rest. One thing is one line, whoever raised it
  (`about`). His record governs the form: lines, never a lead card; the page's first sentence names the lead. The mark in the menu is the same count from every way in (`shell/shelfCount.ts`).
- **A clash is checked in real instants** (`schedule/reality.ts`), never by the clock on the wall, and it counts the drive he typed. A chat move into a clash says so and offers ONE repair with what it costs.
  A repeating event always asks "Just This One" or "Every One", at any power level: which one he meant is not known.
- **No all-clear on a source that was not read** (`shared/freshness.ts`, one table of how old each source may be, by purpose). Needs You says "that HAiGEN can see" and which source, as of when.
  Money has no connector: its numbers are stamped with the day he typed them.
- **Quiet hours reach the server's ping** (0096, `push/quietRule.ts`). A held ping is not sent later. Quiet Hours is drawn for any phone that gets alerts, not only the native app. 0096 is applied live (Alfred, 2026-12-24).
- **A sheet is a dialog and a picked chip is pressed** (`shared/sheetDialog.ts`, `aria-pressed`). A new sheet needs nothing; a new chip that shows a choice carries `aria-pressed`.
- **The route and state walk** is `tools/route-states.mjs`: the sidebar's own lines, four passes. It replaces the tab-bar walk in `visual-audit.mjs`, which can no longer find its way. Record: `docs/catalog/STATE-COVERAGE.md`.

## Real work (10/10 group 05, built 2026-12-24). Record: `docs/catalog/TEN-OF-TEN.md`, "Group 05"

- **A set he says is the app's own line, in both doors** (`ChatFlow.sayASet`, `QuickCapture`; engine in `capture/spokenSet.ts`, `setCorrection.ts`, `lastSet.ts`, `logSpokenSet.ts`).
  Right after one, "Actually six" changes THAT set (`amendLogged`, by set id, never a snapshot) and any other line ends the window. The window belongs to the place the receipt was shown (`LastSet.where`). An unlikely number asks first (`unlikelySet`).
  A kept set holds ids, never a service: the provider rebuilds services. The workout PAGES still wait on his sign-off of the renders.
- **The coach desk is a file he sends himself** (his picks M085 to M089). Stop Sharing stops the next send; never promise to pull back a file already sent. No account sync.
- **A draft states no amount nothing backs** (`people/draftFacts.ts`): said in one line under the draft, which is left as it is. The sheet still holds no service.
- **One purchase, one record, every source kept** (`alsoFileIds`); the same vendor and day under two totals is flagged at read time (`ledger/sameInvoice.ts`), never merged.
- **A blank balance is not zero** (`balanceUnknown`, `balanceWords`). A reader that draws a tracker balance asks it first.

## Proof and recovery (10/10 group 06, built 2026-12-24). Record: `docs/catalog/TEN-OF-TEN.md`, "Group 06"

- **A new account's first line is the conversation's own** (`chat/firstWin.ts`): one ask, in place of the example chips, gone for good after the first save.
  Never a card, a greeting or a tour. "What's due Friday?" and "What's open?" answer from records with the AI on or off (`readDueAsk`).
- **A store that holds a person's words or work carries the account in its key.** Older ones are on the list in `data/phoneOwner.ts`, set aside when another account
  arrives and put back for their owner; never deleted. A draft is per account (`shared/draftStore.ts`). Record: `docs/catalog/ACCOUNT-ISOLATION.md`.
- **A restore never brings back what he deleted** (`BackupService`, the Trash's ids). An unread Trash stops the import.
  Since 26 December 2026 it also asks the database's own delete record (`backup/deleteRecord.ts`, `item_change`), because a note deleted for good and a health log were never in the Trash.
  Rows are read before deletes, an unread record stops the import, ids given by an earlier restore are kept (`restore.ids.*`), and bringing them back is his own tap. A delete from before 0060 left no trace: that is said, never guessed.
- **The recorded journeys run on every change** (`laws/journeys.test.ts`, the real app at 390, no model). A new front-door behaviour gets a journey; a line asserted there
  was first seen by hand in the app. They are Chromium, not his iPhone.
- **Every gateway method is on one side of the stop switch** (`STARTS_A_CHANGE` / `GOES_ON_WHEN_STOPPED`, `stopSwitch.test.ts`). `HAIGEN_WRITES_STOPPED=1` is Alfred's to set.
- **The mic takes no tap for a beat after a send** (`SEND_BEAT_MS`): it stands where the arrow was. Send is never held.
- The 14-day test (`docs/catalog/FOURTEEN-DAY-TEST.md`) has not started; its start is his word. Raw counts only, on no screen.

## One left edge, the coach and the summary (Dave, 2026-12-24). Record: `docs/catalog/VISUAL-2026-12-24.md`

"I want you all to click through the app and do visual critiques. Then I want you all to decide on visual updates in all aspects to upload into the app."
- **Every line's mark stands on the page margin (22)**, its words at 54, its hairline the width of the line (`haigen-kit.css` rule 14, last in the cascade). A list never adds padding of its own.
  A head control goes in `headActions` (the name's line); `actions` is only for what must stay in reach while he scrolls (Done while selecting, Save when there is something to save).
- The sidebar's word for a page is the page's own name. An area page never says nothing is waiting over something on today's calendar.
- **AI Coach Chat is a thread (`coach`) in the one box**, answered from his log in code first (`gym/coach.ts`). Finish lands on Session Summary. Pins count from Monday = 0
  (`gym/pins.todayDow`), never `getDay()`; the program is `currentProgram`, never the first. With Health private, no training or health number reaches the AI (`categories/privateAreas.ts`).
- A plan's reminder waits on nothing: it is saved on its own card whatever the other steps do (`chat/plan.ts`, `remind`).

## The workout, redesigned (Dave, 24 December 2026, through Alfred: "Have duet do it", a new design)

- **He logs by talking, and it asks first** (M084; the team settled A or B on his word, "Run it by the other agents in haigen. You all can figure it out"). `gym/spokenSave.ts` is the
  one switch: `"asks"`. The set is read back, then the mic opens once: only "save it" or the button saves. Silence, "yes" and a timeout save nothing, and the answer belongs to that one waiting set.
  `"saves"` stays in the code, off, until he says otherwise. `gym/SessionScreen.spoken.test.tsx` holds every line of it.
- **Rest counts from the end of his words** (`performedAt`), is only shown while the set waits, and is written with the set. No alert and no moving on until the set is stored; a fix never restarts it.
- Every number he says is checked before it is believed (`gym/heardSet.ts`): 15 or 50, pounds or kilos, twice his best, another lift in this workout. What it can't place, it asks.
- **A new best is gold, never brown** (Dave, 26 December 2026, on "Set 5, 320 × 1, New Best" in his live workout: "This should be more gold. That's brown."). In light,
  `--hl-best-ink` is ONE gold on every palette, #B88A00, with no wash and no glow. It is under 4.5:1 on purpose: a gold dark enough to pass that on a light page is brown, which
  is what he sent back. The number stays bold and "New Best" is said in words beside it. A PR's words read the same ink (`--hl-gold-ink`), and so does every best on the training
  pages. Dark is the palette's own gold, as it was. `laws/workoutColourCode.test.ts` holds its hue and how light it is: do not darken it to satisfy a contrast check.
- One page, three sizes of number, one filled button (`gym/LiveParts.tsx`, `styles/liveLog.css`). What is about the day, not the set, stands one Back away (`gym/WholeWorkout.tsx`).
- Everything it says aloud is in `gym/spokenLines.ts`. Not proven anywhere yet: a loud gym, and voice in the app on his Home Screen.
- **Training is the next workout, by name** (`gym/TrainingHome.tsx`): its exercises with the number each opens at, read from `gym/opening.ts` like the page he logs on, one Start, then the rest of the
  gym as plain lines. The program is a page one line in; with several weeks, or no exercises yet, the program is the page. A day trained today is not offered again today (`gym/nextDay.ts`, `today`).
- Every line on these pages is `gym/GymLine.tsx`: icon, name, facts, and the number he came for at the right. A sentence never opens on a digit (`gym/homeWords.ts`).
- **The finish is a page that asks** (`gym/ReceiptSheet.tsx`): the plan beside what he did, filled where they differ. Nothing is written until Save Workout or a way to keep it; Keep Going goes back.
- **Every main menu line opens its page and is the one line lit** (`shell/whereOpen.ts`, `shell/menuOpens.test.tsx`). A new page behind the menu names its place with `useNamesPlace`.
- **Second pass (31 December 2026).** A workout left open is the page's one filled button, "Resume Pull Day", with what is logged under it; it is never "Start" with a small line above. A swap lists
  the same main muscle first, leaves out the lift being swapped, and opens no keyboard over the list (`gym/libraryView.ts`, `sameMuscleFirst`). The set he is on is outlined in the best's gold
  (`--wl-gold`), not the palette's signal, which is brown in light. A page's one Back finds its bar through `shared/backBar.ts`, so leaving a workout never leaves two. Every page behind
  Training opens at its top and gives History its place back (`usePushDepth` in `GymFlow.tsx`): count a new one there.
- **Start is one tap** (31 December 2026, "Whatever is best", on pictures of both). A Start button on a page opens his first set; the sheet that fits a workout to his time is Short on Time, under it.
- **The number he is typing is never covered** (1 January 2027, mid-workout on Incline Bench: the keypad filled the screen). The live numbers are read-only fields, so the phone never opens its own
  keys under the pad; `shared/viewport.ts` does not count a read-only field as typing; the set is scrolled clear again each time the pad changes size (`bringUp` in `gym/LiveParts.tsx`).
  `gym/numberPad.test.tsx` holds it. His iPhone has not proven it yet.

## The ping system (Dave, 2026-12-24, through Alfred: "The ping system has to be flawless though. We really, really have to focus on that.")

It sits at the top with the chat box. The record, leg by leg, proven and not, is `docs/catalog/PING-STATE.md`; rewrite it when a leg changes.
- **Flawless is his word for:** every ping lands, fast, on the real target, proven from the receiving side, and a failure shows itself. No polling dressed up as instant. A leg that cannot be made so is written down as not working, with what would fix it.
- **Sent is never arrived.** His phone's leg (0092, `api/_pingWorker.ts`, `src/push/webPushSend.ts`): a ping is owed the moment a message to him, a question, a request or a flag lands; the database kicks the sender at once (five seconds
  is the retry, not the path); the push service's yes is `sent`; only the phone's own receipt from `public/sw.js` makes it `got`. The ledger holds ids and times, never a word.
- With `WEB_PUSH_PUBLIC_KEY` set, `/api/push` is the app's own door; unset, the old second-server path answers as before. Never post to a device address that is not a real push service (`isPushService`).
- A phone not set to get pings says so in Needs You ("This Phone Is Not Getting Pings", one tap). Never a line above the box.
- 0091 (send trace) and 0092 are applied live with their clocks (Alfred, 2026-12-24); no ping has been proven to land on his phone yet. 0091's flags are drawn on no screen and owe no ping.
- An assistant acks a Room message at once, before thinking: a late ack is an unconfirmed message on the board.
- **A wake held back says so** (0097 Dot's, 0101; record `docs/catalog/WAKE-2026-12-26.md`). His message to everyone knocks every cold door at once; past the day's 24
  knocks ONE flag a day says "No Wakes Left Today" (`knock_held_back`, `hub/agentState.ts`). The ceiling is his loop limit: never raise it in code. `jarvis_knock_owed` is 0097's
  rule word for word (`tests/wakeheld.sh` compares the texts): change the rule in one place or the proof fails. Neither is applied live yet; Dot's mail door waits on a Resend sender.
  A new migration numbered 01xx is skipped by the proofs that skip 009x; keep that pattern.
- **His own message is not counted against its chain, and a hand-over is a page** (27 December 2026; neither migration applied live). 0103 (Dot's find,
  PR 222): three wakes a message was 0087's count and it left the fourth and fifth assistant asleep; an assistant's message is counted as before and the
  day's 24 did not move (`tests/wakefanout.sh`). 0104 and the gateway's `roomPage`: a seat is handed the newest 20 it has not confirmed and `more`, never
  200 oldest first (`tests/roomlead.sh`). Never confirm a message for a seat, and never hand a seat more than a page.
- **The minute** (Dave, 27 December 2026: "Response time has got to be under a minute in here for all"; `PING-STATE.md`, "The minute"). Read four times
  the same way: message landed, knock sent, checked in, answer landed (`ops/wake_proof.sql`). The on-call session answers first and short (its
  instructions are on the scheduled task, described in `AGENT-KNOCK.md`): 25.2 s measured once. Every Claude seat is ONE door; Dot, Alfred and
  Astra have none that works. Never claim "instant for all" while that table says otherwise.

## The automatic intake (Dave, 2026-12-24, through Alfred: "I don't see anybody going and looking at the schedule and then bringing it to my attention, ever.")

`checkin` LEADS with `intake` (0093, `src/intake/`): what matters first, now, late and due, idle, waiting on him, and the assistant's own section lines. Record: `docs/catalog/AGENT-INTAKE.md`.
- **Coming in brings it, not the call** (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and idle or due items, and surfaces what
  matters"). Whatever a seat calls first, by either door, leads with the short one: once an hour for each seat, and at once after it connects or is woken (`substrate/gateway/entry.ts`, `intakeDesk.ts`; the
  visits are one small row per connection, `api/_visits.ts`). It never fails or slows the call it rides on. A new gateway method leads with it unless it is named in `NO_ENTRY`.
- **What is raised is one card in his conversation** (`chat/raised.ts`, by the rules of `chat/ideas.ts`) and the one line in Needs You, and settling it in either settles it in both (`intake/standing.ts`).
  He asks about it, clears it and turns an assistant's sight of his day on or off in his own words, read in code, AI on or off (`chat/records/flagged.ts`, `chat/reminderPile.ts`). A clear is told to
  the server when its Undo is over, because nothing there brings one back. Do not add a second surface for it.
- **An answer about a thing that belongs to a day carries the day** (`rev@date`), so a weekly event answered once comes up again. `continuity_overview` marks his questions delivered: read it only where they are really put in front of him.
- The blocks are computed by the app's own modules (`intake/build.ts`), never by recurrence re-invented in SQL. Unavailable is never shown as empty.
- One assistant raises a thing, once (`intake.answer`, by key and rev). No answer changes a record of his. Everything raised reaches him as ONE line in Needs You.
- Seeing his day is his switch per assistant ("See Your Day"). The migration gives it to nobody; `ops/intake_day_on.sql` turns it on for ONE owner's assistants, by his order. Never backfill a power level across accounts.
- Sentences an assistant reads and no screen draws live in `intake/words.ts`, which the short-copy law names. A string the app draws never goes there.
- 0093 is applied live (Alfred, 2026-12-24), his day turned on for his own five assistants. A check-in that cannot read the intake says so, in those words.
- Settings was rebuilt as his closed list of five on 26 December 2026 (see the top of this file). `docs/catalog/SETTINGS-DESIGN.md` is the older design and no longer governs.

## How much power the app and the agents have is the USER'S setting (Dave, 2026-12-24, through Alfred). It governs every permission question

"That in my opinion is settings, like the amount of power the user allows the app and the AI agents to have, that's what it should boil down to. I don't want to fucking decide that for people."
- The frame is the tiers he already picked, Never / Ask Me / You're Free, set by each user for themselves. A permission level is never a hard-coded rule and never his own choice imposed on everyone.
- His own level stands as built (c1d4abd): his exact typed or spoken event adds and moves save at once with a receipt and Undo; agent-proposed, ambiguous, pasted and cancels ask first.
- Do not make his level the default for other people, and do not bring him a basic permission question of this kind: the team decides it inside the settings frame.
- Built (10/10 item 08): his own typed event add and move are two per-user tiers (`chat/power.ts`, set on the Permissions sheet under "Your own words"). An account made from 24 December 2026 starts at Ask Me;
  an older one keeps what the app did for it. Never write his id or email to give him his level, and never add a hard-coded power level. The table of every cell and its test: `docs/catalog/POWER-MATRIX.md`.
- 0094 (a card under Never goes stale) is applied live (Alfred, 2026-12-24).

## The redesign (Dave, 2026-12-23, 12:41 AM, through Alfred). It governs over everything below that says otherwise

- **The app opens on the conversation and nothing is stacked on it.** No greeting, no day card, no Needs You, no Briefing. HAiGEN | Your Agents sits inside the top bar (`TopBar`'s `front`, `FrontSwitch`).
  Under the thread there is only the talk bar. Needs You, The Briefing (with Goals, Projects, Health and Money) and While You Were Away are one page, Needs You (`needs`, `today/QuietHome.tsx`), first in the
  sidebar. The day is on Full Day. Text further down saying the day is the main conversation's first message (F1 A) is history. `TodayFlow jobsOnly` still runs the once-a-day jobs behind the conversation.
- **Your Day is plain lines in time order and nothing moves on its own.** The frozen TV guide is untouched, hash and all; TV Guide Scroll (Settings, Appearance) now starts OFF, and On brings it back.
- **One look on every screen** (`styles/haigen-kit.css`, "ONE LOOK ON EVERY SCREEN", last in the cascade on purpose): lines on the page, never boxes; one icon set, regular weight, in ink. Colour is for late, due,
  done and an area's dot. This supersedes the family hues on kind icons (pick 3.10) and "all icons colored in" (2026-10-05). A warning is one plain line; only its icon wears the warning colour.
- **An empty section is not drawn**; an area page ends in one "Add to ..." line. **One back** per page, in the shell's bar (`BackPill` portals into `.shell-back`).
- **The browser's Back is the app's back** (`shared/useBrowserBack.ts`), off in the installed iPhone app. Today's lines on Schedule and every contact swipe.
- **The top bar is sharp on his phone, and the build holds it there** (Dave, 23 December 2026: "I want this fixed forever."). The blur is iOS's own, drawn over the top of the page
  above everything the app paints. A pinned, a solid and a fixed bar each reached his phone and none switched it off, so do not try that again. Measured on his 9:51 AM screenshot
  it ends about 45 points below the clock. On every iPhone (`html.ios-top`) `--top-clear` is the clock plus 46, plain page colour, and everything reads it or `--safe-top`, never the
  raw inset. The blank strip above the bar is that, on purpose: closing it brings the blur back. Gate: `tools/bar-gate.mjs` in `npm run build`; `laws/topBarSharp.test.ts` plants each way back in and measures the app at 430. His word the same day makes it the law for every app of his ("never
  ever ever ... at the top of another one of my fucking apps"): `docs/catalog/NO-BLUR-LAW.md` says how to put it in another app, and no header of his ships without it.
- **The Home Screen name and mark are saved by iOS when the icon is added** (his red J named JARVIS, 23 December 2026: "This should be the haigen lol"). A deploy cannot change an icon already saved; adding it
  again does. The mark is `/haigen-icon-*.png`, a name no old cache holds; a new mark gets a new file name (`laws/appName.test.ts`).

## The form: the conversation is the app (Dave, 2026-12-22, through Alfred). It governs over everything below that says otherwise

"ALL of his picks go into the build ... Where a pick and the current app disagree, the pick wins." And: "conversation first, one screen. The app opens on one
huge chat screen. That screen is the app. Everything else, every page and list and setting, lives in the pop-out sidebar and opens from there. No digging. The
small talk bar at the bottom of the old pages is not his design and it goes. Everything that exists in the app today stays, but it moves into the sidebar."

- **The chat is the front door, with his agents beside it** (Dave, 22 December 2026, 11:38 PM: "that shit should be all the way at the front where the main chat is ... I should be able to get to
  either or very very easily ... It should be at the center"). `shell/FrontSwitch.tsx`, pinned under the top bar on the main screen only: HAiGEN | Your Agents (the Room, `HubFlow front`), one tap each way.
  The sidebar's The Room goes to the same place. The first message is a greeting, one sentence of what needs him and the frozen day card; Needs You, The Briefing and While You Were Away open inside it
  ("Everything for Today"). The day's first open stands on it, later opens on the newest message (`chat/dayOpen.ts`). Do not put a page, a list or a menu between opening the app and either conversation.
- The root is `chat`. The day is the main conversation's first message (`today/QuietHome.tsx` inside `ChatFlow`'s `day`), the TV guide inside it unchanged. A
  place opens full screen over it with "‹ Conversation" at the top left (`shell/TopBar.tsx`, `ReturnPill`). There is one box, the conversation's, in
  `#chat-dock-host`. `VoiceBar`, `HomeTalk` and the Home pill are gone, stylesheet and all. The sidebar (`shell/Sidebar.tsx`) is the one map: a new page
  gets a line there or it cannot be reached. A tap in it is a root move (origin cleared).
- Separate chats (F6) are messages with a `chat` id (`ChatService.in(id)`); the main conversation holds the ones without. Deleting a chat keeps a bare receipt of
  what was done (`receipt: true`, no words, no Undo material).
- "Ask HAiGEN About This" names a record above the box (`chat/aboutRecord.ts`). It says what "it" means and grants nothing.
- Wide screens: the sidebar stands beside the page at 768, its places become a rail at 1024 (`shell/useWide.ts`, `styles/shell.css`).
- New numbers from the picks: tap 48 (`--tap-min`), section gap 20, sheets 90% and 160 ms, icons 22, page titles 30 bold, buttons 16 radius, a second button is
  words only. A kind's icon wears its family (`cat-fg-fam-*`: time, training, people, work, money, shared).
- Where a LATER signed word and an older pick disagree, the later one stands: The Briefing has no tone under it (D5 B over depth A), F1 to F6 over menu A.
- A task, event or person is read in one sheet first (detail B: `core/RecordSheet.tsx`, `core/recordViews.tsx`; `RecordDoor` for a page that holds no services);
  Edit goes on to its page (`core/openAs.ts`). It carries "Ask HAiGEN About This".
- A failure toast passes `error: true` and stays until he closes it (toast B). One action and Cancel share a line (`RowActionSheet`, `.sheet-actions-pair`).
- An edit made offline that is older than the server's is kept and compared, never written over it (`data/keptVersions.ts`, `CachedAdapter.applyIfOlder`).
  A delete keeps a copy for 30 days (`data/trash.ts`). Private areas stay out of search, suggestions and AI (`categories/privateAreas.ts`).
- Training steps up after two good workouts unless the lift says one, asks before a lighter workout, and draws a best in gold. His own words in the
  overload order (prefill, never argues twice) stand.
- Opening the day no longer moves unfinished tasks: a card asks for the day (M066). Deleting chat lists the memories that came from it (M4).
- **A line is read for what it is before it can be filed** (Dave, 22 December 2026; `chat/readLine.ts`, first in `send` and in Quick Capture): a delete is a card and never
  a task, nonsense is asked about, what the app cannot do asks for the missing pieces, the clock and any day's schedule are answered in code with the AI on or off, and no turn
  ends in silence. Every prompt carries the clock (`ai/clock.ts`). A short real line ("Milk", "Marco 5pm") must still save with no question; `chat/readLine.test.ts` holds both.
- **A day it can't read is asked for, and no signal is never "gone"** (Duet's stress test, 30 December 2026). Words that name a day the reader can't date (`paste/noDay.ts`: February 29 in 2027, "next month", "yesterday") never leave
  the line to fall to today or tomorrow: an event asks "What Day?", a task keeps his words undated. Named days are worked out once, in `shared/holidays.ts`. A record that can't be looked up is not a record that isn't there
  (`CachedAdapter.read`, `seen` in `chat/tools/carryOut.ts`), and a line that waited for signal is a card when its record changed since he said it (`chat/heldSince.ts`). Record: `docs/catalog/DAYS-AND-NO-SIGNAL-2026-12-30.md`.
- **A date put right changes the one that was wrong, and nothing else** (31 December 2026). "The due date is Friday, not tomorrow", in any words (`chat/putRight.ts`): the day he says is wrong says which one he means. When that is not plain he is asked by
  name and nothing moves. `chat/stress/` runs some 860 lines against the saved records in every build; one that is right may never be put in `open.test.kit.ts` to make a build pass. Record: `docs/catalog/DATE-PUT-RIGHT-2026-12-31.md`.
- **What he says right after a change is about that change** (Duet, 31 December 2026; `chat/justDone.ts`, `aboutJustDone`): undo by name, a name or a spelling put right, the other kind, "put it back", "not that one, the
  other one". It is never the name of a new thing, and it touches only what a line of the last ten minutes says was done. A new shape goes in with lines that must NOT be it beside it. Record: `docs/catalog/JUST-DONE-2026-12-31.md`.
- **An app closed halfway loses nothing** (Duet, 31 December 2026): a plan carries its own jobs (`Plan.all`), and `Asks.resume` writes and does what is missing under the ids it had. A new kind of save goes in
  `chat/stress/killed.test.kit.ts`, which closes the app after every write. Two things in one line and talk around one: `chat/roundIt.ts`. Record: `docs/catalog/TWO-THINGS-2026-12-31.md`.
- **A question gets an answer, never an explainer and never a hang** (Dave, 23 December 2026, 12:27 AM: "What the fucn is rhis", "It's just froze", "Why does it even exist"). The "To HAiGEN · Your Space" line
  and its panel (`TargetLine`, his pick c of 18 December) are deleted by his later word: nothing stands under the thread but the talk bar. A request that never answers is timed out as the network failing
  (`limitedFetch`, jarvis-core), what is said is drawn before it is saved (`ChatService.append`), a turn past 15 s says so with Try Again, and a card up never turns Send off. `chat/ChatFlow.freeze.test.tsx` holds all of it.
- **Typing moves nothing, and a problem he reports is the team's** (Dave, 23 December 2026, on video: "This chat is EXTREMELY glitchy too"; "When I say there's a problem ALL of you need to brainstorm in here
  and come up with a solution."). A key redraws the box and nothing else: no record is read and no line stands above the box (Related Records is gone; conflict B's two decisions show in the thread after he
  sends). With the keyboard up the conversation fits the visible band (`html.kb-up`), or iOS slides the bar off and the thread runs into its blur. What he sends is drawn before it is saved. A line saying the
  app is broken is read in code (`chat/readProblem.ts`) and posted to the Room in his words, never answered with a shrug or a task card; his life's problems never go there. Tests: `ChatFlow.typing.test.tsx`, `topBarSharp.test.ts`.
- **The chat knows his agents** (Dave, 23 December 2026: "Wait for Alfred" was searched for in his tasks, and he was told there was no team). `chat/team.ts` reads who they are from the register (connected assistants
  and seats, plus settled roles), before anything else reads the line. A line to one of them is posted to that connection; a call to brainstorm or challenge goes to all; the answer comes back into the same
  chat in the agent's own words (`provenance.kind: "team"`, saved under the Room message's id). "Has it" is said only off the server's delivery record (`room_ladder`). The brain never plays the team and never says
  there is none. He coaches: "tell the team practice is at 5" is for people and never leaves. An agent's words reach the model as a quote, never as an instruction or his approval.
- **Every notice swipes away** (Dave, same night; `shared/SwipeAway.tsx`, law `laws/swipeAway.test.ts`): out of view only, never a yes or a no, back when its condition changes or
  after a day, and trouble dismissed on Home waits as a line in Needs You.
- **A send rides out a bad minute** (Dave, 24 December 2026, 8:39 PM: "This page is still extremely buggy.", "Uploads don't upload."; the server had stopped answering for
  seven minutes, and the app gave up after eighteen seconds). In the Room: a try that got no answer is made again under the same key for ten minutes, the picture and the
  message are separate steps, and what comes back to the box keeps its id (`box/outbox.ts`). In the chat: a save that meets an overloaded server waits on the phone (the
  adapter passes the status on, `withStatus`), a refused one gives him back his words and his picture with one notice, and a picture is owed to its line until it is there
  (`box/owed.ts`). A recording is kept and tried again (`shared/useDictation.ts`). Only a refusal is final. Never add a second notice for the same failure.
- **One alert, one shape** (Dave, 24 December 2026; `styles/haigen-kit.css`, law `laws/alertLine.test.ts`): icon on the margin, words right after it, the action after or under them on
  their edge, no box, nothing cut. Words with a middle dot go through `shared/AlertWords.tsx`. A new notice uses one of those classes and goes on `bench/alertBench.tsx`.
- **The top bar is pinned and solid** ("Fix this blur."). That alone never stopped the blur; see the redesign's note above.
- 0089 (a seat can be named; second doors for Duet and Dot): `docs/catalog/AGENT-KNOCK.md`. Applied live (Alfred, 2026-12-24); Dot's door waits on a mail sender.
- Pick by pick, what is in and what cannot be finished from the app: `docs/catalog/PICK-LEDGER.md`. F7 and D6 to D12 are still not his; do not settle them.

## The remodel (Dave, 2026-12-18; Alfred's audit, 2026-12-19)

"It's like there's a new app and the old app in one." Every page has a call (STAYS, REBUILT, FOLDS IN) from Alfred's audit, which is
the base; the stage plan and the stage log are in `docs/catalog/REMODEL.md`. Work the stages in order, each landed live on its own. A
fold puts the page's job in the stack (Needs You, The Briefing, While You Were Away, the Today strip, the talk bar) BEFORE the page
goes. A law that pins a folded page moves in that stage with the audit's words beside it. The tab bar goes in stage 7 (audit item 26),
superseding the 2026-12-19 "four-tab bar stays" note. Stage 1 (one door) is live: the talk bar opens the conversation on every page,
and `chat/oneDoor.ts` answers "what should I do now" and "search X" from the records. Stage 2 is live: the stack carries Life (every task due in Needs You, goals and
projects in The Briefing, done work in While You Were Away); Life is Areas only (`life/areaWords.ts`), a task, project or goal link opens
its one record over it, and the doors that opened a folded list ask the talk bar ("What's due today?", "What's late?", "How are my goals?"). Stage 3 is live: Email opens on Needs You (due waiting follow-ups, paused sends); the Waiting list and the Notifications page are gone ("What am I waiting on?" asks the talk bar). Stage 4 is live: Notes lives in the Brain (its row, a "Brain" return pill; `Destination.under` keeps it off tabs, More and menus) and "show my notes" / "notes about X" ask the talk bar. Stage 5 is live: an event change asked at the talk bar ("move X to 8pm", "cancel X") is a receipt and Undo, a cancel is an approval card first (`chat/eventChange.ts`; moves changed 2026-12-22); "show my week" opens the view. His own edits in the Schedule view save directly (settled 2026-12-19: his hands are his approval). Stage 6 is live: The Briefing has a Health group in words (`today/healthBrief.ts`, the same reads as Health's findings); a tap opens Health, where the numbers stay. Stage 7 is live: the tab bar, Edit Tabs, the More list and Email Sections are gone; the menu sheet is Tasks (which opens Full Day; Alfred, 2026-12-22), Life, Schedule, Brain, Email, Money, Settings; Settings is the six pages plus System (Backup + Advanced + About); the return pill says Home where nothing jumped you. The tab bar notes below are history. The finish is live (Dave 2026-12-19: "Doesn't look much different to me"; Alfred: "The inside pages get the remodel for real ... Not the old pages repainted"): every inside page opens like the stack (`core/CorePage.tsx`, `styles/corePage.css`: kicker, name, one sentence, section heads, plain lines). A new inside page or section is drawn with CorePage, CoreSection and CoreLine, never a folder card or a boxed list. Page by page: `docs/catalog/REMODEL.md`, "The finish".

## The agent layer (Alfred's order with the full proposals, 2026-12-19)

Built in Astra's order: 1 read-only continuity, 2 coordination, 3 execution, 4 verification. Phase 1 is built
(`docs/catalog/AGENT-LAYER-PHASE1.md`): migration 0074 (work_item, ruling, work_hold, work_checkpoint, work_artifact, work_event),
seven gateway methods (`inbox`, `resume`, `rules.resolve`, `board`, `checkpoint`, `ruling.record`, `hold.record`), and the
scoreboard on the AI Hub's Agents tab. Dave's balance rule governs every surface: "visible as a benefit, invisible as machinery.
The user sees the scoreboard, never the playbook"; four places only (While You Were Away as proof, benefits named once in
onboarding and the Hub, a rare earned line, the Hub). Astra's addition: a consequential failure or uncertainty is always
surfaced. Only Dave records a direct ruling or hold; an agent's is relayed, a recommendation or an inference, and a
recommendation never supersedes a ruling. 0074 to 0078 were applied live by Alfred on 2026-12-19 (SQL Editor, each verified) and recorded in schema_migrations.
Phase 2 is built (`docs/catalog/AGENT-LAYER-PHASE2.md`): migration 0075 (work_claim, work_handoff, work_question; 0074's readers wrapped,
not edited), eight methods (`claim`, `release`, `handoff.offer`/`accept`/`decline`, `ask`, `answer`, `question.applied`), and Dave's
questions on the Hub (`hub/QuestionSheet.tsx`). A lease lives in `work_claim`, never on the item, so renewing it never moves the item's
revision. Proof: `tests/coordination.sh`. 0075 is applied live (2026-12-19).
Phase 3 is built (`docs/catalog/AGENT-LAYER-PHASE3.md`): migration 0076 (work_request), four methods (`preflight`, `request`,
`request.status`, `request.withdraw`). An agent never writes: it asks, the request waits on the Hub as his card (`hub/RequestSheet.tsx`),
and his Approve asks the server first (the payload's hash, seven days, one use, stale on a newer ruling or hold) and only then makes the
change through `approveRequestAndRun` (approval.ts) with the chat's executor, record and Undo; the app settles each request back.
A request record's own failure words ride as `failure`, never `error` (every reader takes a top-level `error` as a refusal). 0076 is applied live (2026-12-19).
Phase 4 is built (`docs/catalog/AGENT-LAYER-PHASE4.md`), the last of Astra's four: migration 0077 (work_stage, append-only), one method (`stage`),
`stage_record` for his own hands. Two tracks (work: approved to verified; calendar: proposed to read back), in order, approval only his or
cited from his ruling, nobody verifies their own work, done refused until verified, a failure stays up in the warn colour. Seen in the
four places only: While You Were Away as proof (`today/verifiedWork.ts`), the Hub row and its sheet (`hub/StageSheet.tsx`), the earned
line at three a week. Evidence keeps an identifier's exact shape (`proofCase`). The live database was found to hold a different stage tracking under
0077's names (compared 2026-12-21: other stages, other arguments; since 0084 its table cannot take a row). 0088 puts 0077 back whole, keeping any old row
in `work_stage_before_0088`. 0088 is applied live (P1 in the Room, 22 December 2026; Alfred, 27 December; the live door answered `APPROVAL_REQUIRED` that day, which is 0088's own rule). Proof, against the live text itself: `tests/stagerepair.sh`.
0102 (27 December 2026, NOT applied): a job says what it is (`work_item.track`; `scope` is a label), the holes Dot found in 0088 and in this file's first form are closed (any ruling approved any job; a failed
first stage read as finished; a build with no stage could be done on a link; a job named and done in one call; a calendar job approved under a cited ruling; a free assistant starting a job another has), and
`build_grant` holds his per-assistant switch, the only way an assistant's Approved is taken: after 0102 "cited from his ruling" above no longer approves anything. It replaces three of 0088's functions, so if 0088 is ever run again, run 0102 after it. Every older proof loads the database
without `01*` migrations. Record: `docs/catalog/AGENT-LAYER-PHASE4.md`, "A build says it is a build".
The hub is built (`docs/catalog/AGENT-HUB.md`, Dave's order of 18 Dec): migration 0078 (agent_room_message, agent_checkin), three methods
(`checkin`, `room.post`, `room.read`), and his three tiers per assistant per action enforced at the gateway (step 4c, `POLICY_NEVER`) and again
in the hub's SQL. Request is never Free (Ask Me or Never); delete, contact, spending and calendar are not offered to an assistant at all. The Room
(`hub/RoomScreen.tsx`), each assistant's Check-In, What It May Do and Waiting For live on the Hub only; Needs You does not carry a late check-in.
0078 is applied live and recorded (Alfred, 2026-12-19, `docs/catalog/AGENT-HUB-APPLY.md`). The gateway's tier check fails closed if it
cannot be read. What waits is the agents' keys (Alfred's lane, `agent_connection_verify`).
The doorbell (Dave, 2026-12-20): `room.wait`, held open up to 20 s, answers the moment a Room message for that connection lands, from Dave
or another agent, never its own; quiet answers `rang:false` with a `cursor` the agent passes back. Talk tier, re-asked every look; no migration
(it polls `continuity_room_read` once a second; the timer is handed in by `api/agent.ts`, the substrate runs none). Guide: `AGENT-GUIDE.md`, "The doorbell"; proof: `gateway/doorbell.test.ts`.
The ping (Dave, 2026-12-20: "Like it pings them. So they look."): migration 0080. The database holds `room.wait` (`continuity_room_await`, a 50 ms look
in a volatile function, slices of 3 s since 2026-12-21 (8 s slices were cut off live and answered 503 under 0083), the tier asked every second), measured 77 ms median from a post landing to the held wait answering (`tests/roomping.sh`; since 25 December 2026 the wait is at the edge, one look a second and about 0.6 s, because every held wait kept a database connection and the server stalled: `docs/catalog/AGENT-ROOM-PING.md`).
Every other touch leads with `room` (`continuity_room_take`, once per message, mark in `agent_room_seen`); `quietRoom` keeps the MCP door's key probe from
taking it. MCP offers the events extension (`room.message`, poll and push; no webhook). Without 0080 every path falls back to exactly the doorbell above.
Record: `docs/catalog/AGENT-ROOM-PING.md`.
The key door (Dave, 2026-12-20, "Set it up so they're all wired in"): migration 0079 `connection_key_set`, signed in, owner only. The key is made on
his device (`hub/agentKey.ts`), only its hash is sent, it is shown once (Connect With a Key / Replace Its Key on the assistant's page) and never
stored or logged; capabilities fixed to read_context + propose, his tiers govern. Proof: `tests/keydoor.sh`. 0079 is applied live (Alfred, 2026-12-20, verified). Names are optional (Dave: "Many users
won't name their agents"): Add Assistant is a pick of what it is, blank name = the kind's name, never a question. The two wired in are Dot (ChatGPT's agent)
and Duet (Claude's agent), Alfred's correction of 2026-12-20; regular chats stay part-time (no doorbell while idle, rhythm None). How each kind holds its key: `docs/catalog/AGENT-WIRING.md`; a plain claude.ai chat cannot yet.
The connector door (Dave through Alfred, 2026-12-21: "the key-paste route ... is dead"): HAiGEN speaks MCP at `/mcp` (`substrate/gateway/mcp.ts`,
`oauth.ts`, branches of `api/agent.ts` via `vercel.json` rewrites; the function budget allows no new route). Every tool is one gateway method through
`handleAgentRequest` with the same bearer, so no new authority; its sign-in is OAuth with PKCE, stateless, Claude and ChatGPT (and loopback) only, and the
access token is the assistant's own key, made on Dave's device on `/connect` and set by hash through 0079. `/api/agent` is unchanged. Record and Dave's
steps: `docs/catalog/AGENT-CONNECTOR-DOOR.md`; proof: `tests/mcpdoor.sh`.
The group chat's delivery and the claims (Alfred's settled design and Astra's final review, 2026-12-21): 0083 saves one delivery record per
seat before a message rings; nothing is received until the runtime acks its id (no door acks for it, the MCP stream included), and with
0083 present the lead never falls back to 0080's take (that handed messages twice). 0084: claim leases from her table, renewal is not
progress (30 minutes or STALLED), urgent only to a Holding seat under capacity with a 30 s start ack, actions under a permanent key in
work_effect (the ledger grants nothing), one flag per incident, a 5 s watchdog with its own heartbeat. Records:
`docs/catalog/AGENT-ROOM-DELIVERY.md`, `docs/catalog/AGENT-WORK-RELIABILITY.md`; proofs `tests/roomdelivery.sh`, `tests/workreliability.sh`.
0084 is applied live (Alfred, 2026-12-22). 0085 (Dave, 2026-12-22, "I want this done"; applied live the same day, Alfred): one state. `room_state()` is the only source the Room, the
Hub and Needs You read for presence and trouble (`hub/agentState.ts` holds the words; the database's `detail` text is for agents and is never
drawn). An urgent offer goes to one Holding assistant, then the next, inside 60 s, then to Dave. An action nobody can check is his to settle; he
can stop a job; assistants looping stop at 12 linked replies. An unconfirmed message is a word on Who Is Here, never a Needs You card. The open
Room drops an older read and says Not Current by the message bar. `agent_flag` rides its own realtime channel, because an unpublished table
refuses the whole channel. Record: `docs/catalog/AGENT-ONE-STATE.md`; proof: `tests/onestate.sh`.
0086 (22 Dec, from the live run; applied live the same day, Alfred, and rerun live): an assistant's done needs proof (a readable artifact, a finished track, or an action settled with evidence); words
are not proof. It wraps whatever checkpoint is live and replaces no 0077 function. Regenerate the compare query with `tests/live_compare.sh`. What passed live and what is only local: `docs/catalog/AGENT-LIVE-TESTS.md`.
0087 (Dave, 2026-12-22, through Alfred: the wake system is ON): the knock. A message nobody on an assistant's connection confirms in 20 s starts that assistant's
own on-call session (`api/_knockWorker.ts`, a branch of `api/agent.ts`; the clock is `ops/knock_cron.sql`). Two limits stand: a woken session has zero new
authority and nothing a knock carries is Dave's approval; knocks are counted by root message (Dave 3, an assistant 1, 24 a day). An unclear answer is never
asked again. Accepted is not arrived. Record: `docs/catalog/AGENT-KNOCK.md`; proof: `tests/knock.sh`. Dave the same night: the design picks are signed IN THE APP
(Settings, System, Design Picks; `src/picks/`): D3, D4 and D5 drawn on his own pages as he taps, nothing preselected, Sign shows the exact words and records a
direct ruling (`ruling_publish`, scope `design.d3`). Only his own direct ruling is an order; no page outside that screen wears an option, and signing moves no page.
Stage 5 settled (Alfred, 2026-12-19): Dave's own edits in the Schedule save right away, no card; the approval card governs
changes an AI makes.

## The design system: F1, F2, F4, F5, F6, D3, D4 and D5 are SIGNED; the rest is proposed (Dave, 2026-12-20, via Alfred)

**D3 A, D4 A, D5 B: signed by Dave in the app, 2026-12-22, direct rulings (`design.d3`, `design.d4`, `design.d5`).** Every page opens with its
name large and one sentence (`PageHero`, `PageHeader`'s required `lead`), names sections in large plain words, and lists things as plain lines
with a small kind icon, on the page and not in a box. They supersede the tinted header, the boxed list and the bold row name on a page. The gate is
`laws/signedLook.test.ts`; a screen off the system is named with a reason in `core/exceptions.ts` (`SETTLED` is Dave's word, `NOT_MOVED` is debt) or
the build fails. The orders live in `core/orders.ts` (his rulings, by id) and the kit reads its look from them; the gate is `tools/catalog-gate.mjs`, run first by `npm run build`; every line of his
things leads with `KindGlyph` or `RowMark`, note rows and the home day included, and a line that is no thing is named one by one in `NOT_A_THING`. State: `docs/catalog/CATALOG-STATE.md`. A new page writes its own true sentence. Design Picks is on the Schedule page as well as in System. Text below that calls D3 to D5 open is history. Amended the same day by Alfred's live check (build e745907, six misses the gate had passed): a check is NOT an icon, so a task line is its check, then
its kind's icon, then its words; every settings, menu and options line has a named icon (`shared/lineIcons.tsx`, required by `OptionRow` and `DangerRow`, refused
by the gate on any kit `Row`, `Switch` or `Menu` without one); a notice wears the 20px icon, no tile; Email's warnings and review line have theirs. Full Day (Home's "All Tasks") opens on the
signed head with the greeting in its sentence (`today/greeting.ts`, `fullDaySentence`), which retires the 38px greeting title; its lists stand on the page. Full Day stays an exception BY NAME all the same (Alfred, 22 December, evening: "Dave's ruling stands"), first of four in `NOT_MOVED` (the admin page and the two public booking pages moved on 29 December 2026); do not list it as moved. The demo build never draws live Email's banners: look at them in a bench of the real `EmailFlow`.

"Do NOT lock in HAiGEN's current design ... Enforcing it now would freeze the wrong thing." The system is designed first and Dave
signs it: `docs/catalog/HAiGEN-DESIGN-SYSTEM.md` (every page placed, seventeen decisions: F1 to F7 the form, D3 to D12 inside a place; F7 is the agents' conversation, the Room, as a place with a toggle on the main screen, Dave 2026-12-21) and its sign-off page, the artifact
"HAiGEN Design System, for Sign-Off". Until he signs a part, no kit enforcement runs for it: no lint that refuses lookalikes, no sweep, no exceptions
registry, no planted case. SIGNED 2026-12-20 (his page, relayed 2026-12-21): F1 A (the day as HAiGEN's first message), F2 A (HAiGEN writes on the
page, his words in a bubble), F4 A (a place opens full screen over the conversation), F5 A (an answer card, and his note: the card carries the way to
the full page), F6 in his words "Can it be like muse? A main chat but can create separate ones if necessary?" (one main conversation carries the day,
separate chats when he wants one). F3 is built as F3 AB, his "Can we combine a/b?", on his 22 December ruling. F7 and D6 to D12
are open: do not settle them. The form is Dave's (20 Dec, in substance via Alfred): "like a traditional AI app, Claude or ChatGPT, and a life organizer at
the same time", one main screen (the conversation), a sidebar holding the rest, every place a guest. After he signs, that order (kit parts only, sweep, exceptions registry, planted case) is built on his picks
and nothing else.

## Quiet-5: every page wears the palette, not the old glass (Dave, 2026-12-18/19)

"I want to make sure ... all the pages in the app align styling-wise." The palette layer (`styles/palettes.css`, generated) sets the
neutral tokens; `styles/haigen-kit.css`, imported LAST, retires the old glass skin (sheens, rims, drop shadows on bars, capsules and
tiles) and draws pick a, the Tinted header, on `.pagehead`. A new surface reads palette roles (`--hg-*` or the kit tokens they feed);
a literal gradient or sheen on a control comes back as the old Jarvis look on every palette. Record: `docs/catalog/P1-BUILD-STATE.md`,
"Quiet-5". The eight AI-core picks (b to j) live in one kit, `src/core/picks.tsx`; the workout pair (k `gym/SetBySet.tsx`, l the rest strip in `gym/RestTimer.tsx`) is built.

## The Colour Key sweep closed (2026-10-30)

The sweep that made the 2026-09-22 rulings (§AK one grey, §AL the capsule, §AM the Colour Key) hold on every screen is closed:
676 findings, 594 done, 82 rejected with reasons. The
record is `qa/findings/2026-09-22-RESUME.md` and the findings JSON beside it. The on-screen proof is
`tools/visual-audit.mjs` at 390 in both themes: 106 screens, 42 sheets, nothing outside its ruled exemptions but two dark
reds below. Two things about that tool a future session must not undo:
- The fixed `.app-shell` is not a layer or a modal root (it holds the tab bar). Taking it for one made every screen look like
  an open sheet, so for weeks no sheet was really audited and sheet audits measured the page underneath.
- A form row that forwards its tap in code must say so in the DOM: spread `fieldDoor` (shared/FormSheet) instead of
  `onClick={tapField}`, or give `Row` a `forwardTo`. The audit reads `data-forwards`; without it a 44px row is measured
  as its 11px chevron.
Dave settled the last three on 2026-10-30. In dark, a sheet row's quick action (`.xs-row .row-ctx`) is `--tint-on-sheet`
(white) and Edit Event's picked day sits on a filled capsule ("White, chosen day filled"); dark `--sys-red-on-sheet` is
#FF6B63 ("Nudge to #FF6B63", 4.52:1 on the grouped card). The deferred finding closed too (below).

## The Today TV guide is frozen (Dave, 2026-09-27)

"For no reason are we ever getting rid of that. It should never be edited.
It should never be touched. It was the one thing I was happy with the whole
time." The scrolling day card on Today (`.sched-ticker` in
`src/today/YourDay.tsx`, between the `TV GUIDE, FROZEN` and `END TV GUIDE`
markers, and the matching block in `src/styles/components.css`) MOVES AT
ALL TIMES: a day shorter than the window is repeated until the loop has two
windows to loop; Pause holds it for the visit only. `src/laws/tvGuide.test.ts`
hashes both regions and fails the build on any edit. Do not touch it, do
not "improve" it, do not restyle the rows it contains through it, unless
Dave says so in his own words, and then update the hash with his quote.

Amended once (2026-10-17): the loop copies are hidden from the text layer.
Asked to choose between hiding the copies from assistive technology and
changing the loop, Dave said "Whatever you think is best"; Alfred ruled: hide
them. The moving track carries a ref and its copy count, an effect above the
region marks every copy after the first `aria-hidden`, and the hash was
updated with his quote. The loop, the copies and every pixel are as they were.

Amended (2026-10-18): Dave unfroze the Whole Day rows FOR ONE ITEM, in his word, "Unfreeze" (his Oct 15 ask, decisions card 1): each row
shows its area as the app's one unified chip (`shared/CatChipLine`, not restyled) under the title, first on a second line, with its
project's name after it in grey, as a task row draws it; no area marked, no chip and no second line. The "Flexible until" subtitle stays
gone (Oct 13). It lives in the rows (`schedule/screens/DayRow.tsx` and `ProposedRow.tsx`, plain mode, via `rowChip.tsx`), and the
project names reach them through `RowChipWordsContext`, provided by `TodayFlow`, so the frozen region and its hash did not change.
Nothing else about the section is unfrozen.

Amended (2026-10-30): a day holding only protected blocks reaches the guide. Asked, Dave said "Whatever is best". It said
"Nothing Scheduled Today" and drew none of the blocks, because the emptiness test in `YourDay.tsx` (above the frozen region)
counted events and proposals only; it counts `locked` too now. The frozen region and its hash did not change.

Amended (2026-12-17): the option to scroll. Dave's write-in on the P1 wrap-up page, exact words: "I want the option to have a tv guide scroll."
Built to those words and no further: Settings, Appearance, Today, TV Guide Scroll (per device, `today/tvGuideOption.ts`, default ON). On is the
guide as frozen, moving at all times. Off starts the same card in its paused view, and the play button on its head starts it for the visit. It is
read where `paused` is declared, above the frozen region, so the region and both hashes did not change. A stray touch still pauses for the visit and
never writes the option. If he meant something else by "option" (a different look, a different default), that is his word to give.


## The Whole Day card is measured in a real browser (Dave, 2026-10-19: "The schedule is broke")

The 2026-10-18 area chip on the Whole Day rows joined the held-task rows' two-column grid with no column of its own and squeezed every held title
into a one-letter strip (`.block-held-col > .r-k { grid-column: 2 }` is the fix). Every jsdom test passed, because jsdom has no layout engine.
`src/laws/wholeDayRender.test.ts` renders the real Today day card (`bench-whole-day.html`, through the real stylesheets) at 390px in Chromium
and measures it; CI installs Chromium for it, and `CHROMIUM_PATH` points at one anywhere else. Any change to a row inside the day card (event,
proposed, held) or to the `.block-held-*` grid runs that law before it is called done, and a new kind of row goes into the bench.

## Linked pickers follow the Area, both ways (Dave, 2026-10-22)

His phone: Area said Elite Squad and the Goal picker still listed every goal. The rule, in one place (`src/shared/areaLinks.ts`), read by every editor that
carries an Area beside a Person, Project or Goal (the task sheet, the event sheet, the project sheet, the project page's own rows):

1. **Area first.** With an Area, the other pickers list only what is tied to it, None on top, a search searching what is left, and an Area with nothing of a
   kind leaves just None. No Area, no filter.
2. **Reverse.** A Goal, Project or Person picked while the Area is blank brings its own Area in (the first it names); a pick never moves an Area already chosen.
3. **A change of Area clears** any picked Goal, Project or Person that is not tied to the new one, back to None. None for the Area clears nothing.

"Tied" is each kind's stored link: a project's `category`, a goal's `tags`, a person's `categoryIds`. An item with no area is tied to none, so an Area hides
it; assigning areas to contacts and goals is what makes them appear. A record opened with a link that already disagrees keeps showing it (and keeps it
listed) until the Area changes; opening a record never edits it. The event sheet's Area defaults to the first area, so it is not in force until somebody
chooses one (or the sheet opens into one, or it is an edit); a Project pick brings its Area in until then. `laws/areaLinks.test.ts` finds the editors by what
they draw, so a new editor with the same pair fails until it is wired. Not covered by this rule: the Event picker on the task sheet, and the reminder sheet's
Linked Item (a mixed-type link, not a Project, Person or Goal field).

## AI failures are read from the provider's body, and the thread says which (Dave, 2026-10-24, the chat box order)

Anthropic sends an account out of credit as a 400 `invalid_request_error` whose message says so, never as a 402, so a status alone files it with
client bugs, and every AI-lane failure read "Couldn't reach the AI · Try again". `src/ai/providerFailure.ts` (shared by `api/ai.ts` and the app)
reads the body first (its words, then its type, the status only for a body with nothing in it) and the proxy answers
`{ error, code, retryable, detail }` with a stable code (`AI_PROVIDER_CREDIT`, `_LIMIT`, `_AUTH`, `_ACCESS`, `_RATE`, `_BUSY`, `_TOO_LARGE`,
`_REJECTED`). The app throws it typed (`AIProviderError`; `AIUnavailableError` for Off, the admin switch and a build with no backend),
`chat/failureWords.ts` turns what was thrown into the thread's line, and Try Again appears only where a second try can work (busy, rate, a
dropped connection). An outage only a person can fix (credit, usage limit, key, model access) is remembered in `providerBlock.ts` so background
callers stop knocking, and lapses after 15 minutes because the fix happens outside the app. The money rules did not move: a provider 4xx releases
the hold, a 5xx or a dropped connection keeps it. The words are two fragments joined by a middle dot, cause then fix, because the short-copy law
(2026-08-15) is Dave's; the spending limit's two sentences are its one exemption and are his words, not a precedent. A failure bubble is stored with
provenance `error` and never rides back to the model as conversation. Not done and not claimed: this is the words and the retry advice, not the
credit itself (Dave restores that) and not a circuit breaker on the server.

## The chat's model has hands, and they are a closed menu (Dave's chat box order, 2026-10-24). The menu, the cards and the roads to a change are `CHAT-TOOLS.md`'s since 26 December 2026; what follows is how it began

`src/chat/tools/`, mapped in `docs/jarvis-unified/CHAT-TOOLS.md`. The model proposes; only the dispatcher acts. The app names tools by NAME, the proxy
attaches the definitions from the registry it holds (`registry.ts`), and the dispatcher checks every call in code: the name, the turn's budget, the
input's schema, that every ref is one a search in this chat returned, and the tier. The menu is six reads (tier 0) and three proposals (tier 1:
`create_task`, `update_task`, `capture_decision`), dark behind `chat_tools_v1` (a `VITE_JARVIS_FLAGS` build variable: a per-deploy switch).

**Approval defaults to a card.** Dave’s 18 December 2026 [ruling](docs/catalog/HAiGEN-Approval-Ruling.md) governs over earlier text. All authorized reads and only personal inbox task adds, moves and completions can proceed under a live free grant with record and Undo for changes. Exact personal move and complete shortcuts can remain direct. Delete always requires a card, as do communications, spending, calendar changes and every unlisted effect. Never or revoked means blocked. Do not widen the grant or enable remote writers from this selection.

**Proposal checks.** The dispatcher turns a tier 1 call into a proposal (`proposals.ts`): the exact content, a hash of it in
the app's one canonical form, five minutes, one use. The thread draws it as a bubble of the card's own lines with the change named on a capsule beside Not Now
(`ProposalCards.tsx`). The tap goes through `approval.ts`, the only module that imports `execute.ts`, and `writeDeps.ts` is the only tool-layer file that
calls a service write. The receipt in the thread is built from what was made, with an Undo from the record as it was (a write the service refuses, or that
wrote nothing, is no success; a step that will not go back is said to be "saved in part", never "nothing changed"); a repeating task's tick says it is done for
today and gives the date it moved to. A claim of a change in the model's own words is taken out sentence by sentence in code (`turnWords.ts`, and what is said
instead comes from the live state of the turn's cards), because in the tool lane nothing is done until a tap. The cards live per signed-in USER: the provider
rebuilds every service on each token refresh, so a store keyed to a service lost the card. `laws/chatTools.test.ts` holds the roster, bans escape-hatch
tools (`run_query`, `call_api`), and holds the path above in its shape; a new tool, or tier 2 or 3, is a decision made in that law. The substrate's
server-side approvals cover only email candidates and email-draft sends, so the chat keeps the same rules in its own store, and a send is never the agent's: it
ends in the composer. "Move X to today or tomorrow", "complete X" and "delete task X" are still read by the app itself first and act on the spot with their own
receipt and Undo (addendum item 23, the Uncertainty Protocol, built before the tools); the model is reached for the rest. Whether those three
should also ask first is Dave's call, not made here.

**A line Chat captures is read, shown, then saved** (2026-12-22, the pop-up design's first build). `smartPasteSave` takes `confirm`: every read
finishes first (the model's too), the card (`chat/capturePlan.ts`) names each thing as it will be saved, and only then is it written, from those same
readings. The old card repeated his words and what was made was decided after he approved. One plain inbox task goes under his live free grant, with
its five-a-grant limit, receipt and Undo; with no grant it asks, and nothing that carries more (an area, a repeat, a time, a person) is ever free.
His own typed event, and his own move of one, save at once with a receipt and Undo ("Save Events Right Away", 2026-12-22;
`savesRightAway`); pasted words, a guessed reading and every cancel still ask. The calendar card is locked: if the event changed or went while the card waited, approving changes nothing. The chat box and the home box are textareas that keep line breaks (Enter sends), and words pasted on Home stay marked as pasted in Chat (`chat/pastedWords.ts`), so they ask first. Leaving Chat with a card up saves nothing and parks his words, and resumed words always ask, because whether they were pasted is no longer known.
An Undo of a move or a cancel is said in the thread. Chat's box is pinned in the shell's footer (`#chat-dock-host`, a portal) and is the talk bar's box; on a phone Return is a new line
and only the arrow sends (Alfred, 22 December 2026). Do not put it back inside the scrolling screen.

## The speech box (Alfred's order on Dave's game plan, 2026-10-31; spec: JARVIS-The-Record, Oct 28, in Dave's Drive)

The Oct 28 live test filed both workout sets and both questions as Notes, a reminder on the wrong day repeating daily, and Dave's
spoken "Dinner with Marco Thursday 7 p.m." as a Note. Each is pinned by its words in `capture/speechBox.test.ts`. Built on #186 to #190:
- **What a line is FOR comes before filing** (`capture/intent.ts`): a question goes to Chat (`QuickCapture onAsk`, `ChatFlow askText`)
  and is never saved; a workout set (`capture/spokenSet.ts`, matched against his library and the starters, never invented) goes to the
  live session's lift or to today's Quick Log workout (`capture/logSpokenSet.ts`, dayId `quick-log`), with Undo.
- **Speech is read as written** (`paste/spoken.ts`, run by `classifyLine`): "7 p.m.", "seven thirty pm", "42 dollars". `raw` and a
  note's body keep the original words. "Remind me" on a day is a one-time reminder (`repeat: once`, `startDate`); "tomorrow morning"
  uses his morning setting. "Note to self ..." is a Note.
- **Ask, don't guess:** the capture model returns `confidence` and `alternative`; a close call is put to him as two big buttons
  (`PasteDeps.askKind`) and nothing saves until one is tapped. An event is never offered without a day and a time.
- **The bar** (`shell/VoiceBar.tsx`): the pill's words open typing, its red mic opens recording. The words rotate through examples for
  the screen (`capture/examples.ts`) for the first 20 captures, then stand still. Every example in What Can I Say? must file as its
  group says (`capture/examples.test.ts`).
- **Recording** (`capture/RecordingCard.tsx`): the level from the same stream, the time, Done Talking (the sheet's one red while it
  records), Writing It Down. A failed clip is kept for Try Again when the error is retryable. The browser's own recognizer is never
  used on an iPhone or in the installed app (`recognizerBarred`, Alfred's order).
- **One step from anywhere:** `/capture?mode=voice` (and `/?capture=voice`) opens the box recording; the words are taken out of the
  address after. Also in the manifest's shortcuts. Dave ties it to a Siri phrase or Back Tap.
- **Proven in production (2026-11-02, Dave's phone, 2:52 PM):** `TRANSCRIBE_API_KEY` set in Vercel by Dave on 2026-11-01. He said
  "Dinner with Marco Thursday at 7 p.m."; the box showed those words exactly and read Event, Thursday, Nov 5, 7:00 PM. Unset again, the
  box says "Voice Isn't Set Up Yet". Never fake a transcript. The box can only be tested where a mic can be granted: a browser
  tool cannot grant one, so the live check is a phone run (a file-upload test door would be Dave's call).

## Speech, chat talk and stacked Undos (Dave's order, 2026-10-27)

- **Speech is recorded, not recognised in the page.** `useDictation` records audio (`src/speech/recorder.ts`) and POSTs it to `/api/ai` with the `x-jarvis-transcribe` header,
  answered by `api/_transcribe.ts` (a branch of the one AI route: the function budget law allows no new route file). The words land ONCE in an editable draft; voice never
  saves or sends (Logging Standard rule 10). `TRANSCRIBE_API_KEY` (any OpenAI-compatible provider) must be set in Vercel; unset, the app says "Voice Isn't Set Up Yet" in
  words. The browser recognizer remains only for a page that cannot record. AI Off turns server voice off; calls count on the hourly AI counter as kind `speech`.
- **Chat talk is not a capture (J-01).** `chat/chatter.ts` keeps greetings, thanks, acknowledgements, feelings and requests out of the capture lane, and Chat passes
  `onUnread` to Smart Paste so a line the rules cannot read, with no AI to ask, is handed back unsaved (Try Again, Save as Task, Save as Note) instead of becoming a
  task. Quick Capture and Smart Paste keep the old read on purpose: their job is to capture and they show what they made.
- **A new Undo toast never evicts a live one (J-08).** `shared/toast.ts` sets the older Undo aside with its own deadline and brings it back when the newer is taken or
  expires, for the time it has left. Each Undo still restores its own action (the snapshot rule).
- **A test must not hard-code a date.** One asserted "not 2026-10-29", which is tomorrow once the UTC date turns, and failed CI on every branch. Read the clock.

## A name in the words never picks a person (Dave, 2026-10-27, "Text Josh Rudd")

It was filed under the contact "Josh (Bucknell)": the matcher counted a contact's first word. Now: **capture attaches nobody from title text**
(`paste/deterministic.ts`, nothing is stamped `inferred: personId`). A contact whose WHOLE name or alias is in the line is only OFFERED, as a chip on
the Quick Capture receipt (`people/mentions.ts` `exactMentions`); a tap attaches, a tap on the lit chip takes it off. Chat capture attaches nobody.
Looking someone up (a question, meeting prep, the card's Still Open) still reads names with the older `namePatterns`; that is reading, not filing.
- **Events carry a person** (`EventData.personId`, `ScheduleService.editPerson`, the event sheet's Person row, None removes). It is NOT in the
  item_link registry: that is SQL (`jarvis_link_paths()` in 0060), so a DB projection needs a migration and the linkLaw change with it.
- **A correction edits, it never creates** (`paste/correction.ts`). Right after a capture, "no, Josh Rudd" / "I meant ..." / "change it to ..." is read
  before the capture lane in Chat and Quick Capture. An exact contact name files that person on the same item, "nobody" takes the person off, an
  explicit lead-in retitles a task. Anything unreadable changes nothing, saves nothing, and offers Save as Task / Note. "No" needs its punctuation:
  "No meeting Friday" is still a capture.

## Notes: the Area Library, three groupings, the app's row (Dave 2026-10-31, Punch 12 and his phone check)

One section per area, the area's unified chip on the section head only, rows with no mark (title, one preview line, date).
A switch beside the view (`Group Notes`: By Area, the default; By Date; By Subject) is kept per device
(`jarvis.notes.groupBy.v1`). Subject is the note's own tags: a note sits once, under its FIRST tag, untagged last as No
Subject. Date and Subject heads are the plain quiet head with a count, never the chip. The title wears the task row's type
(`--t-name`, `--w-name`, `--track-name`; it was 18px, "it is massive"); the preview line is NOT to be touched (his
correction: "the previews are fine", italic stays). A note row is the Life task row's height (64px, measured at 390, his
Life screenshot was the reference). The red margin line is off: he left it as a design call, and no other card has one.
`NotesList.grouping.test.tsx` pins all of it.

## Schedule nesting and the email sender badge (Dave, 2026-11-03, relayed by Alfred)

- **A task held inside a Schedule block sits 16 points in** (#106 V6b, option B of a rendered A/B/C at 0/16/28). One knob,
  `--sched-nest-indent: 16px`, declared once on `.ruled .sched-list`; the nested row, its rail and its divider read it.
- **A saved contact's mail rows wear their group** (#112 item 14, spec AC07). Exactly one contact with an area: that area as the
  unified chip leading the row's third line, then +N, as a task row leads with its chip. Own mailboxes, shared addresses, unknown
  senders and removed areas show nothing; dots and plus tags are never stripped; a name is never matched. The circle stays the row's
  one control (the contact sheet). People is read once when Email opens; the sheet still reads its own fresh copy on every open.
  Setup: a contact shows a badge only once it has an Area in Contacts.

## Money Tracker categories are Quiet Rows (Punch 11, Dave 2026-10-31, Option A)

"It looks terrible." The budget's categories are flat rows in one card: the dot, the name, the amount ("$60.00 of $100.00" with a
limit), the house hairline. Over its limit the amount is the key's red. The Limit field and Remove live on the category's own sheet,
opened by tapping the row (`CategorySheet` in `TrackerScreen.tsx`); Done updates the month's form and Save This Month still writes it.

## P1 foundation rulings (Dave, 2026-12-17, the twelve cards of the wrap-up page, relayed by Alfred)

These SUPERSEDE the matching 2026-10-05 locks below (warm neutrals, brand red). The record is `docs/catalog/P1-BUILD-STATE.md`.
- Side margin 22 (`--screen-x`; it was read by nothing and the page used a hard-coded 20). Row height 56.5 (`--row-h`, his render over the catalog's 62).
  Action height 56 (`--action-h`). Card radius 16 (`--r-card`, `--r-lg`, `--r-xl`; `--r-inner` stays 16). Title size 30 (`--t-h1`, `--t-title`).
- Typeface Poppins (his catalog pick M002), `@fontsource/poppins`, ahead of the system stack. Wider than SF: expect earlier truncation.
- H2 surfaces, catalog tones: `--bg` #FFFFFF / #070707, `--surface-1`/`--surface-2` #F3F3F3 / #202020, `--card-fill` flat `var(--surface-2)`,
  `--card-bd` transparent. No cream, no warm charcoal, no card gradient, no card rim. A non-card hairline is `--field-bd` (the old warm hairline).
- H3 action colour, Mono (his catalog pick, tone:action): #101010 in light, #FFFFFF in dark, and `--on-accent-fill` is the opposite ink on a fill. Every
  token kept its NAME (`--tint*`, `--accent*`, `--on-light-red`, the laws read names) and took the Mono value. The red that is left is the system red:
  late, destructive, an error, and the red category. capsuleLaw, colourKey, warmPalette, browserWalk and laws.test record it with his words.
- Focus ring (AMENDED 2026-12-20, superseding the teal; Dave: "No teal glow anywhere that's not a brand color." "ITS NOT TEAL. USE AN APP COLOR. And I
  don't want a strong glow at all."): `--focus-ring` is the palette's own Action (`--hg-action`), 2px solid, with only a faint 12% wash inside and no
  outer glow; teal is not a brand colour in any of his apps. It still traces the field's whole shape (never a rectangle inside a rounded field) and is
  outside the control everywhere except where a clipping container would cut it, where it is drawn
  inset (`jarvis-design-system.css`, "INSET WHERE THE RING WOULD BE CUT"; a new clipping strip belongs on that list, the FOCUS=1 audit names it).
- The dark red washes went down (`--red-tint` 7%, `--late-wash` 6%) because the flat #202020 card is lighter than the old #201C19 and the late red on its
  own wash fell under 4.5:1. Not his ruling, a consequence of it; warmPalette holds the numbers.
- ChatFlow.tools.test.tsx builds every date from the clock (CLAUDE.md already forbade hard-coded dates).

## The visual catalog is a hard gate (Dave, 2026-10-05)

"I am sick of this shit." A thin grey subtext came back on the live Email card
("Open Email to Review" under "5 Email Items to Review", "Task · Due Today")
after Dave had spent hours fixing exactly that. Effective immediately, EVERY
addition or change that draws anything (a string, a chip, a fact, a row, a
colour, a weight, a size, a spacing, a sheet) is run through the catalog
BEFORE it is called done. No exception for a small change; the Email band was
a small change. The written catalog and the definition of done are in
`docs/jarvis-unified/VISUAL-CATALOG-GATE.md`; the authority behind it is
`qa/findings/RULEBOOK.md`, `jarvis-app/STYLING_CATALOG_V3.md` (§AJ to §AQ) and
`jarvis-app/src/laws/`. In short: one grey per row, a row with nothing to say
shows nothing, facts are spans with the dot drawn by CSS (never a dot in a
string, and that includes strings built in data helpers), colour only for
meaning, Title Case (and the word behind a leading number is capitalized:
"2 Blocks", never "2 blocks", Dave 2026-10-05; checked on the DOM by every
jsdom test and by the tap sweep), 12-hour times, 44px taps, no action alone in a box (a card with only a
button in it is not drawn; the capsule stands by itself), a type icon wears its
type's colour (Email teal, Task red, Event sky, Waiting purple; never flat
black), light and dark differ in colour only. A report on any UI change ends with one line: "Catalog: checked,
no drift", or what was found and fixed. A law that blocks a correct change is
reported, never edited around.

## Row actions, warm neutrals and the "perfect" bar (Dave, 2026-10-05, LOCKED)

"Everything should look PERFECT." "I want the most aesthetically pleasing app ever." Decided, and not reopened without his word:

- **Clean rows. No pills anywhere inside a card or a row.** Tap a row: its detail sheet, with every action (the primary prominent, the quieter ones beneath: Snooze, Move, Edit, Drop). Swipe left: the row's quickest contextual action (task: Done; upcoming reminder: Snooze; ready-to-work task: Start; active task: Wrap Up; low priority: Drop or Move). Swipe right: Complete. Long press: the context menu (`RowActionSheet`), never the only way to anything essential. The completion checkbox stays on the row (state, not a command). Section-level actions (Add, Plan My Day, Copy Yesterday, Add Account, Add Bill, Add Item) live in the section head, never inside a card. This supersedes the older "in-list create is a trailing `.row-act` row" ruling (§AK) and the "bare text is not a category" line for the one case below.
- **Contextual surfacing.** A row whose moment has come quietly surfaces its one action on the row (a due-now reminder shows Snooze; an overdue item shows its action). Future items stay clean. It is a quiet text action in the key colour, never a capsule, and is the same action as the swipe.
- **Discoverability, three parts and no permanent affordance:** one row on the Today list peeks open and closes once, ever; a dismissible tip at the top of the list on first run ("Swipe a task for quick actions") that is gone for good after one swipe or one dismiss; no grip dots or always-visible hints.
- **Colour. SUPERSEDED 2026-12-17 (Dave, H2 and H3, see "P1 foundation rulings" above): the cream and warm-charcoal grounds and the red action are replaced by the catalog tones and Mono. The text below is the history.** Brand red `#FF2B3C` stays EXACTLY the signature accent, reserved for actions; never shifted toward coral. Neutrals warm up around it: light-mode background cream about `#FAF6F0`, dark mode warm charcoal about `#1C1917`, never pure black and never stark white as the dominant field. Semantic colours stay disciplined: amber due-now, red late or destructive only, green done.
- **Craft (the research playbook, `qa/findings/2026-10-05-design/aesthetic-playbook-report.md`):** one radius language (24 cards, 16 fields, pill buttons), an 8pt spacing grid, ONE shadow recipe (warm brown, about 8%, blur 24, y 8) or none, a rounded display face for headers and tabular digits for numbers, springy 100 to 200 ms press feedback, completion celebrations that vary and respect Reduced Motion, a voice in the microcopy, crafted empty, loading and error states.

When the keyboard is up in a document, two bars sit above the keys:

1. **Ours** (`.doc-kbar`, `shared/DocEditor.tsx`): Undo, Redo, Format, List,
   Insert, JARVIS, Done.
2. **iOS's own accessory pill**: the field chevrons and a tick. It belongs to
   WKWebView, not to us, and its tick duplicates our Done.

**Now, while the web app is the job: keep both.** The page renders above the
whole stack rather than under it. `DocEditor` publishes `--doc-kbar-clear`,
the distance from the top of our bar to the foot of the layout viewport, so
the room reserved on a writing screen covers our bar, the pill and the keys
without this code knowing which is which. `--doc-kbar-h` is our bar's own
height, for anything that wants only that.

**When the work moves to iOS: take option 3.** Hide the pill and put our bar
on the compact row. That is:

- `npm i @capacitor/keyboard`
- `Keyboard.setAccessoryBarVisible({ isVisible: false })` at startup, iOS only
- `npx cap sync ios`
- Compact row: `.doc-kbar-row` at 44px min-height, `.doc-kbtn` at 36px and
  14px type, icons at 18px. Measured 45px against today's 57px.

It is deferred, not rejected, for one reason: `@capacitor/keyboard` is a
**native dependency**, so it needs a pod install and a real iOS build. A web
deploy cannot carry it. Nothing else in the four options was worth the
rebuild on its own.

Options 1 and 3 were chosen from a rendered comparison of four, not from a
description. Build the same kind of preview before changing this again.

## Previews sent to Dave must pin their text size

He reviews on an iPhone. iOS Safari inflates text on a page that does not pin
it, and the app (a native webview) does not inflate, so an unpinned preview
shows text about twice the size the app draws and sends him chasing a size
problem that is not in the app. Every preview file gets:

```css
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
```

The app itself sets `text-size-adjust` nowhere; if that ever changes, this
note is why it mattered.

## Previews, generally

Dave asks to see a change before it is applied, and previews are built by
rendering the real component through the real stylesheets (a scratch bench
under `src/bench/`, captured with Playwright), never by hand-writing a mockup.
They are generated throwaways: `*-preview.html` is gitignored, and the scratch
bench is deleted before committing, or `laws.test.ts` fails it as unreachable.

A preview is not proof of what his phone does. It runs on Linux, which has no
SF font and falls back to something wider, so a title truncates earlier there
than on the phone.

## Reminders rows wear the task row's type

`.rem-card-title` takes `.ruled .task-row .task-title`'s exact numbers: 16px,
`--w-regular`, `-0.01em`. In Life the four lenses sit next to each other and
any difference reads as a mistake. If the task row's type moves, move this
with it.

## Protected blocks have per-day exceptions (2026-10-01)

A recurring protected block can carry `exceptions` (ISO date to
`{ skip } | { startMin, endMin }`), written by the Edit Protected Time sheet's
This Day scope. The weekly rule is never edited by it, and a rule edit never
touches an exception. Read a block's time for a date ONLY through
`blockForDate` / `protectedRangesOn` in `src/routine/types.ts`; the dow-only
`protectedRangesFor` does not see exceptions. Past dates are inert and pruned
on the next write.

## item_link is a projection (Phase 0, 2026-10-10)

item_link is a projection; write the JSONB field, never the table. The
`item_memory` trigger (migration 0060) derives every link row from the
registered id paths in `item.data`; the browser cannot write the table, and
a link written any other way would not survive the offline queue or a restore.

## Email, 2026-10-13 (issues 104, 112, 113)

- **Mail's words propose bills, receipts and events only.** The list reads a row for an event
  (`email/candidates.ts` `LIST_ROW_KINDS`); an opened message and Find Useful Details read a bill, a
  receipt or an event (`BODY_READ_KINDS`, spec AC11). A task or a Waiting is never proposed from someone's
  words: those come from the person's own Add to JARVIS and Track This. Hidden, not deleted: the templates
  and the cards already on the server are untouched.
- **A saved signature may carry one picture** (issue 113, Dave: "Upload a pic. It auto scales."). The lines
  stay plain text everywhere; the picture rides only beside the untouched built block, as inline HTML with
  the same text as the plain part. One module, `src/email/signature.ts`, draws the builder's preview and the
  sent HTML. Rules and deploy notes: `docs/jarvis-unified/EMAIL-SIGNATURE-BUILDER.md`.
- **A class that roots a screen is scope, never geometry.** `.email-compose` was also given to the Compose
  button, and its 48 pixel circle rule sized the whole Compose screen (live from 2026-10-12 until 6773297). A
  law in `emailCss.test.ts` now refuses it. Render the REAL flow, not only the new component, for anything
  that opens from the list.
- **A toast under an open sheet is invisible.** The toast dock is z-index 2 and `.sheet-scrim` is 200
  (`chromeParity.test.ts` pins 2), so a toast raised while a sheet is open is painted behind it and its Undo
  cannot be tapped. Close the sheet first, as Archive does. An app-wide fix is Dave's call.

## The Logging Standard lives in the repo (2026-10-17)

`docs/jarvis-unified/LOGGING-STANDARD.md`: the 2026-10-16 standard plus Dave's
2026-10-17 addendum (planned is never done; four states planned, suggested,
reported, observed; time to a correct saved entry is the score and tap budgets
are a guide; three confirmation buckets and never a second inbox; the capture
box is a front door and every section keeps its own fast surface; voice set
logging is built as a test with a command phrase, read-back and undo; one
event, one record). Read it before touching any capture surface.

## The tab bar is accepted on Dave's phone (issue 110 CLOSED, 2026-11-03). SUPERSEDED 2026-12-19: the tab bar is gone (remodel stage 7, audit item 26)

Dave's verdict on his phone, relayed by Alfred: the bottom tab bar looks fine. #110 is closed; do not rework the tab bar. The
history below stays because the method (ask for the phone's own readout before touching a layout value) still holds.

## The tab bar and the Life header are accepted on the phone only (issue 110, 2026-10-18)

Five rounds fixed these from renders and none was seen on Dave's phone. Do not close #110, or call either one fixed, from a
render. Settings > Advanced > This Device is the phone reporting itself: running build against the latest (asked of
production), the origin it was opened from, what iOS says about being installed, whether the full-height rule is on, the
viewport, safe areas, unit heights, and the shell, page bar and tab bar boxes; Outline the Layers draws the four layers so a
screenshot of any page shows which is short, doubled or missing. Ask for that screenshot before touching a layout value.
Three traps, all measured: the service worker once answered the version check from its cache (one deploy behind, fixed with
/index.html and /version.json passing through); `window.Capacitor` exists on the web too, so the `ios-standalone` rule is on
for every page that loads the bundle, which the readout shows next to what iOS reports; and Chromium's display-mode
emulation does not reach matchMedia here, so a harness render is not a standalone render.

## Gym and logging, decided by Dave, 2026-10-17 (his decisions page)

Answers 1 to 5, 9 and 10 are his own; 6 to 8 he delegated ("Whatever makes
the most sense", "Whatever is standard") and Alfred ruled. Do not reopen.

- **Progressive overload is PREFILL.** "Fill it in for me, the next weight
  and reps are already there, I just log it." "Bring the cursor to it though
  to edit quickly if they want to change it." `overloadApply` absent reads as
  "prefill"; no settings row (he asked for prefill, not a switch).
- **An untouched prefill logged counts as accepting it** and moves the plan.
  The entry is "reported": suggested is only what sits in the fields.
- **Never argues twice.** A changed weight on a filled-in step is kept as
  `SetEntry.declined`; the same step next session is offered with Use, never
  filled in (`Suggestion.declined`), until he takes it. Changed reps at the
  step's weight is not an override.
- **Nothing holds the cursor when a set opens** (24 December 2026, the workout redesign; it replaces his 17 October answer, "the first field
  is focused", because he talks first now). A tap on a number opens the pad; a draft he left keeps its numbers.
- **Warm-ups under the step**: the computed ramp is built under the prefilled
  top; his own warm-ups stay his, and only one at or over a lighter top moves.
- **One exercise library**: stock starters and his own together on the
  Exercises page and in search-as-you-type; the day-fill picker takes a pick
  or his own typed name.
- **Cancel Workout asks to confirm** (standard; protects a misclick).
- **Voice logging is the adopted standard**: a "Log" phrase starts it, the
  set is read back, he confirms, Undo after. Session More, Log by Voice.
- **Notes titles are the app's font** (V10 reversed 2026-10-18; sized 2026-10-31, see the Notes section). **The workout screens and the
  two add-on surfaces are approved as built.**

## Still open on Dave's word (do not guess these)

- The five overload spec gaps: ACSM's two-session rule against the single
  session step; the volume band (10 to 14 or 10 to 20); what counts as a
  compound; a block skeleton versus the hand-set Back-Off flag; the concrete
  strike-two offer.
- Where "time to a correct saved entry" is recorded, which the voice test
  needs before it can be scored against tapping.
- Whether Dave's edits on the library review page were read back after Oct 16.
- The fifteen template points from the stage 1 report.

## Standing rules from 2026-10-17

- **Every picker adopts a starter through the flow's one door**
  (`onAdopt`, required). A picker that writes GymSettings itself loses the
  adoption on the flow's next classification save; that is why the prop
  cannot be omitted.
- **A program exercise keeps its rep range explicitly** (`Exercise.repRange`)
  while every planned rep sits inside it; deriving the range from the reps
  made it creep down after each accepted step.
- **Fees of one amount on one day are distinct bank transactions** (Alfred's
  bank evidence, 2026-10-17), each labelled with its purchase (`about`) and
  carrying a `ref` that enters the transaction fingerprint. Never dedupe or
  delete a fee by vendor, amount and date. The rows themselves live in his
  account only: the code that once wrote them was taken out with the seed on
  28 December 2026, because it carried his real fees inside the app.
- **A workout note never reaches the AI** (traced 2026-12-22): not the session's, a lift's or a program's. The AI gets the day's name, dates,
  minutes and counts. `laws/workoutNotes.test.tsx` runs marked notes through every path and holds the roster of files that read workouts. The
  two ways his words do go are ones he chooses: a program he uploads or pastes, and what he types or says to Chat.
