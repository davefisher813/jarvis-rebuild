# Report: the chat rebuild is live

For Alfred and Dave, from the chat seat, 27 December 2026. The orders: Dave's of 26 and 27 December ("Build all of it and put it all on
the app in one shot", "I want everything IN THE FUCKING APP").

**Live build: `93292a1`**, on main at 3:38 PM New York and served from jarvis-rebuild.vercel.app one minute later. `/version.json` and
About HAiGEN say it. This file went up after it; its own push adds words and one number in a walk, and nothing in the app.

The rules a later session needs are in `CHAT-REBUILD-2026-12-26.md`. This page is what landed and how it was checked. What was added to it the next day, his agents looking at his
day the moment they come in, is in `REPORT-2026-12-27-AGENT-INTAKE.md`.

## In the app now

- **His sentence.** "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30" is two
  events on Sunday, December 27, 10:30 AM to 12:30 PM and 12:30 PM to 1:30 PM. One receipt, Undo Both. No card, no question, no task, no AI
  needed.
- **What he says is done.** Events, tasks, reminders, notes, money spent, facts and decisions, one or several in a line, saved at once with a
  receipt and Undo. The AI can be on, off or out of reach.
- **It looks back.** "Look back a few minutes and add the tasks I asked for" finds every one and doubles none. What he said in any chat, weeks
  back, is found in his own words, or it says it can't find it.
- **It remembers and takes a correction the first time.** A newer word replaces the old one everywhere.
- **It works out "that one", "the second task", "her", and a change of mind in the middle of a sentence.**
- **It never says it can't.** What it cannot do goes to his agents with the whole conversation. The chat says on its way, waiting, or who has
  it. What they need from him is taps. The answer lands under his own line.
- **It never loses a line.** No connection, or no AI: held, said so, and sent again by itself.
- **One Ask card**, changed on the card itself, that says what it bumps into. Nothing is drawn while he talks or types. What waits is one line in
  Needs You.
- **Several jobs are a plan.** Each has its own receipt; one that fails leaves the rest standing and is tried again by itself.
- **Suggestions from his records**, one at a time, with the reason, and a memory of what he waved off.
- **The same conversation and cards on the phone and the computer.**
- **The strongest model first** for what does need the AI, with the whole thread, his pictures and his files.

## How it was checked

| What | Result |
|---|---|
| The whole suite, once, on the code that landed | 20,956 passed. 2 failed, both looking for a label by its old capital letter; put right and passed. 5 skipped, as before |
| The battery: Duet's fifty, Dot's eight, his sentence, midnight and the March clock change, each with the AI on, off and out of reach | Every line passes |
| 2,266 everyday conversations and the 237-line corpus | Pass |
| Types, lint, the production build with the catalog and blur gates | Clean |
| The repository's own checks on `93292a1` (engine, app, audit) | Passed |
| The walk at 430 wide on the live build's own files, light and dark | 32 of 32 and 32 of 32 |
| The handover, problems, message menu and server-down walks on the same files | Clean, light and dark |
| The live server | The AI and agent doors answer; no error in its log after the release |

**The live build's own files:** a code seat cannot open the site, so production's files were compared with a build of the same commit. The main file and
the 57 it loads first are the same, byte for byte, but for the names of the page files listed in it. That build is what was walked, signed in to a
stand-in account. Nothing of Dave's was opened or changed.

The walk covers the four things the order asked to see: a look-back at an earlier message, several jobs in one line, a forced hand-off (twice), and
talking and typing over a card.

## Not in the app

- **Migration 0105** is not run on the live database. It lets an assistant's check-in read an open monthly or weekday repeat. The steps are in
  `AGENT-INTAKE-SQL.md` and they are Alfred's. The chat does not need it.
  **Since then (28 December 2026): it is run.** Alfred ran it himself in the live project's SQL Editor and Supabase answered "Success. No rows returned". That is his report; this seat cannot read that database.
- **A ringing alarm and a reminder by place.** A timer is a reminder with a time. For a place it asks what time, because the app cannot tell where he is.

## In the app and not proven

- **Signed in as Dave, on his iPhone.** There is no test account and none was made. Alfred's battery on Dave's account is the first run of that.
- **The live model.** Nobody had asked the AI anything on this build when this was written. If one model turns a request down the next one answers, and
  the server log says so (`[ai] chat: ... would not answer`). The first two need the provider account to keep requests for 30 days; if it keeps none,
  Opus 5.5 answers.
- **A hand-off to the real agents.** It was proven against a stand-in Room.
- **The weather's live source** could not be reached from a code seat.

## For the battery on his account

- Lines 31 to 40 are about his own life. They pass here on made-up records; the true answers are his.
- Line 52 deletes exactly the ones he was shown and never a newer one. Line 57 says as of when, and reads again when asked again.
- Two bare clock times read differently from before, on purpose: "call mom at 9:15" said at noon is tonight's, and "meet Marco at seven" is read as 7.
- With the AI off, writing, translating and advice go to his agents when one is connected, and wait when none is.
- PRODUCT.md, DESIGN.md and SECURITY.md are not in the repository. The Room's own messages of 22 December could not be read back; the pieces quoted in
  the order are what the Ask card was built from.

Catalog: checked, no drift.
