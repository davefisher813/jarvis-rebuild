# Report: the chat's follow-on work

For Alfred and Dave, from the chat seat, the night of 27 December 2026. The orders: "wrap it up now. Finish the chat rebuild follow-on work completely, land it all in one shot", and at 8:58 PM
"every outstanding item gets finished right now", with migration 0105 and the full battery as part of it.

This file went to main in the same push as the code it is about, so the build that carries it is the build it describes: `/version.json` and About HAiGEN give the number.
The rules a later session needs are in `CHAT-REBUILD-2026-12-26.md` and `AGENT-INTAKE.md`. The battery, line by line, is `BATTERY-2026-12-27.md`. What landed earlier the same evening (`cb5a203e`), his
agents looking at his day the moment they come in, is `REPORT-2026-12-27-AGENT-INTAKE.md`.

## In the app now

- **An answer arrives as it is written**, a sentence at a time. Only a sentence that will stand is drawn, so "Done, I added it" is never on the screen for a moment when nothing was added.
- **He can say it any way it comes out.** Shorthand, typos, one long breath with the reason first and the talk around it, the thing turned round. "So tomorrow I got elite squad that's uh 10:30 to 12:30 and then
  right after that a lesson with Ryan Lem 12:30 to 1:30 so yeah put both of those on there for me" is the same two events as the plain sentence.
- **An hour said in words is an hour**, in the chat and in Quick Capture. "Remind me at nine to call the bank" used to be a task called "Nine to Call the Bank" with no time on it.
- **The last thing he says is the one that counts.** "Dinner at 6, no wait, 7 tomorrow" is 7. It used to be 6.
- **One thing and when to be told of it is one reminder.** "Call the bank, hit me up at 9" used to be two tasks.
- **Where a thing goes is no part of its name.** "Dinner with Marco Friday at 7, put it on my calendar" is Dinner with Marco.
- **A piece of a sentence is never saved as a name**, and never said back to him as if it were a subject. Where one would be, nothing from that line is saved by code: the AI reads the whole line, or it is held.
- **Something he asked for is never answered "Got it · Nothing was saved."** That line is only for talk now.
- **What his records do not hold goes to the AI when it is on.** "No Bill Called X" used to be the end of it.
- **What an assistant is told about its own earlier questions reads right.** It used to say "You raised 5 reminders you raised."

## How it was checked

| What | Result |
|---|---|
| The battery: Duet's 50, Dot's 8 and Dave's own sentence, with the AI on, off and out of reach | 57 right, 0 wrong, 2 honestly did not know (37, 40), 0 asked when it should have known. The answer is the same all three ways |
| Sixty of the same meanings in words nobody here had seen, before anything was fixed because of them | AI on: 29 right by the app itself, 23 handed to the AI, 8 wrong or asked for nothing. AI off: 29 right, 16 held, 7 waved off, 8 wrong or asked for nothing |
| The whole suite, once, on the reading work (1,384 files) | 23,181 passed and 15 failed: three real slips in new code and six lines marked wrongly in a test file. All fixed |
| Everything those fixes touch, after them: chat, capture, laws, AI, intake, the agents' door | 298 files, 9,954 passed, none failed |
| GitHub's own whole suite on the same code | 23,193 passed, 1 failed: a stand-in in a recording test that loses a race on a busy machine. Not the app. The stand-in is mended, and the race was forced to prove it |
| 2,523 kept conversations, read back | As written. 134 are new; of the older ones six changed, each read, each better |
| Walks at 430, light and dark: the chat, an answer arriving, the agents' intake | 32, 15 and 26 checks, all passed both ways |
| Walks at 430: the message menu, the handover, problems, a bad connection, a server that never answers, a ping that opens the exact thing | No fault |
| Build, the catalog and top bar gates, types, lint, the legal pages | Clean |

The walks are Chromium with a stand-in account and a scripted model. Nothing of Dave's was opened or changed.

## Not in the app

- **Migration 0105 is not run on the live database.** It was given to this seat, and this seat cannot reach that database: the Supabase connection here is signed in to another account and shows two other projects.
  Either somebody pastes `jarvis-core/supabase/migrations/0105_intake_repeats.sql` in the live project's SQL Editor (it checks itself, and is safe to run twice), or the connection is signed in again with the account that owns
  the live project, and this seat runs it. Until then an assistant's check-in can be wrong about an event on "the first Monday" and a reminder that has ended. The app itself is right either way.
  **Since then (28 December 2026): it is run.** Alfred ran it himself in the live project's SQL Editor and Supabase answered "Success. No rows returned". That is his report; this seat cannot read that database.
- **Lines 31 to 40 are not graded against his real life.** The true answers were not in the Room when this was written. They are graded on made-up records.
- **A ringing alarm, and a reminder when he gets somewhere or leaves.** An alarm is a reminder with a time. "When I leave tonight" is saved for 8:00 PM and says so.
- **With the AI off, a long dictated line it cannot read for sure is held**, not answered. It says so, and goes by itself when the AI is back.
- The dictation ("Nothing Heard") and black screen faults of the same evening are P1's and are not in this.

## In the app and not proven

- **Signed in as Dave, on his iPhone.** There is no test account and none was made.
- **The live model.** It cannot be called from here, so how well it answers what it is handed, and how the arriving words look on a real connection, are not measured.

## For the run on his account

- Say, in one breath: "so tomorrow I got elite squad that's uh ten thirty to twelve thirty and then a lesson with Ryan Lem till one thirty put both of those on there". Two events, Undo Both.
- "Remind me at nine to call the bank", then "call the bank, hit me up at 9".
- Anything only the AI can answer: the words should arrive a sentence at a time.
- The battery's fifty-eight, with the true answers for 31 to 40.

Catalog: checked, no drift.
