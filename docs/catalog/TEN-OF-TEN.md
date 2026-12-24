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
| 05 See failures first | Every send leaves a trail under its own id: tap, kept on the phone, tried, saved by the server, shown. Times and codes only; no column can hold a word. 0091 flags a send stuck past a minute by the step it stopped at, counts three failures in ten minutes as one flag, clears on recovery, and a monitor that stops raises its own flag through the watchdog. A probe posts and dedupes a message nobody owns every five minutes and rolls it back. Record: `SEND-TRACE.md`. | built, not applied live |

Also in this group: long messages go whole (Room 50000 characters once 0090 is applied; until then the app sends one long message as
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
day: his phone's leg (0092, the app's own web push sender, a receipt from the phone, the board, the failures that show). Not live until
Alfred applies 0092, starts its clock and sets the key pair. Dot waking and the original Duet chat waking are written there as not working.

## Two builds from his order of 24 December: settings from scratch, and the automatic intake

"What would be the absolute best settings we can fucking have?" and "when an agent goes into HAiGEN there's a handful of things it
automatically does initially, right away." Brainstormed in the Room first, by his rule. What the team settled for the intake: one server
built snapshot at check-in (now, late and due, idle, waiting on him, yours), each block stamped with its source and freshness, unavailable
never shown as empty, every finding answered and claimed once, one digest line to him. Settings: his sign-off on phone renders comes before
a live settings page is replaced.

- **The intake is built** (24 December; `AGENT-INTAKE.md`): 0093, the reading in `jarvis-app/src/intake/`, `checkin` leading with it,
  "See Your Day at Check-In" on each assistant's page, one line in Needs You. Not applied live; Alfred applies 0093 and runs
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
- 0094 (a card under Never goes stale) is not applied live.

## Groups 03 to 06

Not started as groups. Already in the build from earlier orders: the Room's delivery record and claims (items 14 and 15). Each is still
to be run against her pass-when tests before its group is called landed. The workout redesign (item 23) waits on Dave's sign-off of the renders.
