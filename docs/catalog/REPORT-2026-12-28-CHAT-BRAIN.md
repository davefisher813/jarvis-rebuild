# Report: the chat reads all of what he says

For Alfred and Dave, from the chat seat, 28 December 2026. The order: "Keep going and finish the chat brain job you were given. No questions back, no sign-off stalls. Dave's standing order: builders build
and land it, he judges it in the app."

This file went to main in the same push as the code it is about, so the build that carries it is the build it describes: `/version.json` and About HAiGEN give the number.
The rules a later session needs are in `CHAT-REBUILD-2026-12-26.md` ("His line in plain words", "Was all of it read"). What the AI can reach is `docs/jarvis-unified/CHAT-TOOLS.md`.

## In the app now

- **Nothing is made from half of what he said.** Before anything is done, two things are asked of every line: was all of it read, and is what it would be called really a name. If not, the AI reads the whole line, or it
  is held as he said it. "Get rid of that batting tunnel thing, Hank's guys are handling it" used to go on his list under all of those words.
- **A long line, the way it comes out.** The stops his phone puts in, no stops at all, or five things in one breath: "Remind me, tomorrow, around 7 PM to charge the camera." is one reminder, and a line with several things
  in it is cut where he stopped, never in the middle of one.
- **News that finishes something finishes it.** "Boyle paid the deposit" takes it off his waiting list. "New wipers are on" ticks that task when the AI is on. They used to be saved as new tasks, or answered "Got it".
- **The AI has his day, his lists and who he is waiting on in front of it**, with every line. It used to have to go and look first, and asked him for an hour it could have read.
- **Fewer cards for what he had just said.** How often ("Monday nights"), how much it matters ("that's the number one thing"), "just that one", "stop asking me things I already told you": his own words, done at once, with Undo.
- **More ways to ask.** "What's the next Saturday I've got with absolutely nothing on it", "anything the weekend of the 23rd", "how much on gas since Thanksgiving", "what exactly did Andre say about Saturday".
- **What he decided is kept when he also has somebody told.** "I decided lessons are 80 now, and text Karen that" is a decision and a text. The decision used to be lost.
- **With the AI off, it holds what it cannot read for sure.** It used to guess, or wave him off.

## How well it does

136 lines, written by somebody who had not seen the code, about a made-up coach's life. They were kept sealed until the work was done, then scored once, before anything was changed because of them. A model stood behind the
chat: Claude agents given the app's real prompt and tools. **It was not the live connection.**

| 136 lines nobody here had seen | With the AI | With it off |
|---|---|---|
| Right | **118 (87%)** | about 19 |
| Held as he said it, nothing lost | 0 | 73 |
| Wrong, half done or waved off | 11 | 44 |
| Asked, or put on a card, when it should have known | 5 | in the 44 |
| Did not find what was there, or only close | 2 | in the 44 |

The 11 wrong ones were all the app's own code being too sure of itself, mostly a whole sentence taken for a name. Those shapes were then fixed. **118 is the number to go by**: after the fixes these lines are tests, not a
measure. For the record, the same 44 with the AI off are now 21 right, 20 held, 2 done in part with the rest held, and 1 left alone on purpose.

The measure of the night before, on sixty lines, was about 1 in 8 wrong.

## How it was checked

| What | Result |
|---|---|
| The battery: Duet's 50, Dot's 8 and Dave's own sentence, with the AI on, off and out of reach | BATTERY_RESULT |
| Every kept conversation, read back | KEPT_RESULT |
| 874 older wordings, with the AI on and off, against what is live | OLDER_RESULT |
| The whole suite, once, on the code that landed | SUITE_RESULT |
| Walks of the real app at 430, light and dark | WALK_RESULT |
| Build, the catalog and top bar gates, types, lint, the legal pages | GATES_RESULT |

The walks are Chromium with a stand-in account and a scripted model. Nothing of Dave's was opened or changed.

## Not in the app

- **Lines 31 to 40 are not graded against his real life.** They are right on made-up records.
- **A ringing alarm, and a reminder when he gets somewhere or leaves.** An app on the Home Screen cannot do either. An alarm is a reminder with a time.
- **With the AI off, a long or roundabout line is held**, not answered. It says so, and goes by itself when the AI is back.
- **0100 (the email read guard) and 0102 (a build says it is a build)** are not on the list of what was run on the live database, and nothing here says they were. Neither is part of the chat.

## In the app and not proven

- **Signed in as Dave, on his iPhone.** There is no test account and none was made.
- **The live model.** It cannot be called from here. The 118 is what the same prompt and tools did with a stand-in for it.

## For the run on his account

- "I'm back to lifting Monday Wednesday Friday six to seven in the morning at the Y every week so get that on there." One event, those three days.
- "What's the next Saturday I've got with absolutely nothing on it."
- Any task of his that is finished, said as news ("the bases are ordered"). It should be ticked, never added.
- A long one with three things in it, spoken, with no care taken. Every piece done, asked about once, or held. None missing.
- Lines 31 to 40, with the true answers.

Catalog: checked, no drift.
