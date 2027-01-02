# Report: the chat box works the way Muse's does, and it reads all of what he says

For Dave and Alfred, from the chat seat, 2 January 2027. The order is the one complete prompt: land the chat brain, fix Alfred's two classes, bring the box to parity, and run every scenario that could be thought of against a copy.

This file went to main in the same push as the code it is about, so the build that carries it is the build it describes: `/version.json` and About HAiGEN give the number. The rules a later session needs are in
`CHAT-PARITY-2027-01-02.md` and `CHAT-REBUILD-2026-12-26.md`.

## In the app now: the box

- **Edit and Resend changes the line.** What the first one did is taken back, and the new one stands in its place. It used to leave both: two reminders, two lines. Keep Both is over the box when he wants both.
- **Try Again leaves one answer**, not the old one above the new one.
- **A line he sends is never lost and never done twice**, closed the instant after Send included.
- **Stop keeps what he was reading.** Try Again after it gives the whole answer, once.
- **Copy** takes an answer, or his own line, word for word.
- **Dictation**: both stretches land, in order; a stretch that fails is tried again from the recording; nothing is sent without its words.
- **A receipt is what was written**, read back from the record. Changing a line by voice works the same as by hand.

## In the app now: what he says

- **Alfred's two classes are fixed.** His day stays his word: "email Josh about Friday", said on a Friday, is Email Josh About Friday, due today. No card says a year on its due line, ever. One thing follows from that: a due date a whole
  year off shows only by its weekday.
- **What he pastes is looked at whole.** An invite, a flyer, a bill, a receipt, somebody's card, a roster, a text thread: each is one thing, or nobody's list. They used to be taken apart line by line.
- **Lists, every way he writes them**: on one line, under each other, with or without a heading, with a day on some. What he has already is said and not added twice. "Add them all", "the first three", "all but the last", "separate tasks",
  "make it one task" are about the list on the screen.
- **Several days in one line.** "Practice January 5, 7 and 9 at 6" is three days. "What's due by Wednesday" is everything up to Wednesday, and what is late.
- **The app settles a line by itself only when all of it is plain.** Every number, day and length of time he said has to be in what comes of it, and a name has to be a name. Otherwise the AI reads the whole line. Nothing is made from half
  of what he said.
- **News that finishes something finishes it.** "Boyle paid the deposit" takes it off his waiting list. It used to be a new task.
- **What he says right after a thing is about that thing**: what a purchase was for, where it was, a day taken out of a repeat, a detail for a note.
- **The AI has his day, his lists and who he is waiting on in front of it** with every line, so it does not ask for what it could have read.
- **A name his phone wrote down by ear is the one he has.** "Carrigan" is Kerrigan when he has a Kerrigan.
- **A purchase keeps what it was for.** "51.20 for gas at Hilltop" is Hilltop, for gas, on the record.

## Failure classes found, and fixed in this push

| What he would have seen | Where it was |
|---|---|
| "Dentist January 5, 2:15 PM" saved twice, once at 5:00 PM | live before this, confirmed on a clean copy |
| "Tues" or "weds" in a pasted line or Quick Capture read as every week | live before this, confirmed on a clean copy |
| A pasted invite, bill, card or text thread taken apart as a list | live before this |
| Edit and Resend kept both; a changed line lost its picture; Try Again kept both answers | live before this |
| "Kim's number is 555-201-9999. buy cones": the cones went on the phone number | live before this |
| "January 5, 7 and 9" kept only the first day | live before this |
| "No Wednesdays" turned the whole repeat into Wednesdays | live before this |
| "Buy cones for Saturday too" moved the first one; "too" stayed in names | live before this |
| Lines typed under each other with no marks read as one thing | live before this |
| A question of its own answered in words, then put right, saved a task by that name | live before this |
| "I deleted buy milk by accident" and "get buy milk out of the trash" each made a new task of his words | live before this |

"Live before this" is the same code read on main, and the fault seen in the copy. Only the first two were replayed on a clean copy of main.

## How well it reads words nobody had thought of

New lines about a made-up coach's life, written by Claude agents that had not seen the code. Each set was kept sealed until the work it measures was done and scored once, on 28 December. Claude agents played the model with the app's real
instructions and tools. **It was not the live connection.** The grades are this seat's, and this seat built it.

| With the AI | Right | Close | Asked when it should have known | Wrong |
|---|---|---|---|---|
| 136 lines, before the app had to show it read all of a line | 118 (87%) | 2 | 5 | 11 (8%) |
| 100 new lines, after | 86 (86%) | 7 | 4 | 3 (3%) |

- **About 1 line in 7 of a kind nobody had thought of is still not fully right.** What moved is how it misses: 8 in 100 came out wrong before, 3 in 100 after. The rest are close, or a question.
- Every wrong one was the app's own code. What the AI read came out wrong 0 times in 178.
- With the AI off, of the same 100: about 29 right, 49 held as he said it and read when the AI is back, 8 close or in part, 14 wrong or waved off.
- Of the 14 misses in the second set, 12 come out right now. One was the test kit's own fault, and one is on purpose. Those lines are tests from here on, not a measure. It has not been measured again on new lines since.

## How it was checked

| What | Result |
|---|---|
| The whole suite, once, on the code that landed | 1,495 files. 27,228 passed, 5 skipped, 1 failed. The one was the test itself: it stopped looking 70 ms before the app asked the AI, on a busy machine. Its wait is mended and its file has run 12 times since, clean. One line of the app was changed after that run, a timer that could turn a green build red; the 58 test files that reach it pass (1,109) |
| The stress bench, AI on, off and out of reach, graded on the records saved | 1,354 scenarios, 2,647 runs, 0 wrong. 19 of them come out right by asking him |
| The battery: Duet's 50, Dot's 8, Dave's own sentence, and the lists of 29 December | 733 tests, 0 wrong |
| Every kept conversation, read back | 2,914 with the AI off, word for word. The 429 everyday ones again with the AI on and with it out of reach: right, and the AI asked 0 times |
| The box, walked in the real app at 430, light and dark | 30 of 30, both |
| The other chat walks at 430 | 20 of 20 walks clean. The chat's own is 32 of 32, light and dark |
| Dictation with a scripted speaker | 8 of 8 kinds of stretch |
| Types, lint, build, the catalog and top bar gates, the legal pages | Clean: types 0 errors, lint 0 errors |

The walks are Chromium with a stand-in account, a scripted model and a scripted voice. Nothing of Dave's was opened or changed.

## Not in the app

- **Three classes found after this code was closed.** Live before this push and still live after it. The fixes are written and are the next round:
  - "It" or "that" with more words after it can be saved as it stands, when nothing was said that it could mean. "Put that under Work" makes a task by that name, AI on or off. "Give it to Kim" does with the AI off.
  - "Call it Tape Run", said right after a thing was made, makes a second one. The first should be renamed.
  - With the AI off, a plain job whose verb the app does not know is held: 9 of 168 tried ("restock the first aid kit"). Two more were told "Got it" and kept nowhere ("map out the spring season").
- **What other builders left for the chat** (`ROUNDS-2027-01-02.md`): a fix of his that sticks from the first time (W8), hidden amounts in the chat's sums, one private item at a time to the AI, links put back on a restore, and the allowance
  counted on the server. They are the next round. Two more on that list need nothing built in the conversation: a receipt already opens its record, and an assistant's request never comes up there.
- **The agents' wake.** No message has woken an agent since about 11:30 PM on 1 January. By Alfred's posts in the Room, the mend was tried at 11:55 PM and its first file stopped itself, so nothing was changed: the live database is missing two
  functions it expects. Alfred has asked P1 for a corrected file. Until it is in, what he hands to the team waits for an agent to check in by itself, and the chat says so.
- **A ringing alarm, and a reminder when he gets somewhere or leaves.** An app on the Home Screen cannot do either.
- **With the AI off, a long or roundabout line is held**, not answered. It says so, and goes by itself when the AI is back.
- **0100 and 0102** are on no list of what was run on the live database. Neither is part of the chat.

## In the app and not proven

- **Signed in as Dave, on his iPhone.** There is no test account and none was made.
- **The live model**, and the real voice service. Neither can be called from here.
- **Lines 31 to 40 of the battery** are right on made-up records. They are not graded against his real life.
- **How long he waits.** More lines go to the AI than before: about 7 in 10 of brand-new ones, where it was about 5. His everyday lines do not. None of it was timed on his iPhone.

## For his own run

- Say a long one with three things in it, with no care taken. Every piece done, asked about once, or held. None missing.
- Send a line, tap it, Edit and Resend with a new time. One reminder.
- Paste an invite somebody texted him. One event, with the place on it.
- Any task of his that is finished, said as news ("the bases are ordered"). Ticked, never added.

Catalog: checked, no drift.
