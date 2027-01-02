# Two things in one breath, and an app closed halfway, 31 December 2026

From the stress bench of December 29 (C05, C09, C11, C15, D39, K09, Q10, Q11, Q13).

## The phone puts the app away halfway through a save

iOS closes an app without asking. A line of three things ("add buy cones, call the printer and order jerseys"), closed on halfway, could lose one, two or all
three, and its card said Working or Next for good. `chat/stress/killed.test.kit.ts` closes the app after every single write of six kinds of save: 24 of 86 lost something.

- A plan's jobs are written in the plan itself, before its lines. What was never written is written when the app opens (`Plan.all`, `Asks.resume`).
- This phone remembers what it was doing (`chat/turnMark.ts`, `beginDoing`), so what it left goes on at once. It waited a minute before, and was only looked at once, on opening.
- What another device is doing still gets its minute, and is then looked at again.
- Everything goes under the ids it already had, so nothing is saved twice. All 86 are right.

## Two things in one breath

- `paste/parts.ts`: "what do I have tomorrow, and add buy cones" is a question and a job. "What do I need to add and put away" is one question.
- `chat/roundIt.ts`, first in the line reader after `toThePoint`: talk around the one thing that matters ("the thing I can't forget is to send the form Monday"), what somebody else is doing
  ("Marco is buying the cones, I need to call the printer"), and a day counted from the one before it ("and the day after send the clips").
- "9pm to midnight" and "10 to noon" are hours. The end was part of the name.
- More for the note he just made ("add pizza to that note", "and salad"): `moreForNote` in `chat/oneThing.ts`.
- The same expense said twice within ten minutes is asked about. "Another 42 on gas" is another one.

## Counts

`chat/stress/two.test.kit.ts`, with the AI off and out of reach. Before any of it was built, 27 of the first 72 lines were right. A second set of 48 fresh lines was right on 44 the first time it was run.
122 of 125 are right now. The three that are not are in `open.test.kit.ts`: a night that ends after midnight loses its end and nothing says so (two), and "day before" with no "the".

The 212 scenarios: 162 right, from 154. What is left is mostly lists and "add them all", which Astra has.

Not checked by any of this: the real AI, a signed-in account, his iPhone.

## After it, the same evening

- **Two people with one name** (`chat/twoPeople.ts`): "Jesse's number is 555-201-9999", with two of them in his contacts, was saved as a task by that name. He is asked which one, and what he picks is the same line with the
  whole name in it. 7 of 23 lines were right before, 23 of 23 after (`chat/stress/same.test.kit.ts`).
- **An event that ends after midnight** (`pastMidnight` in `paste/smartPaste.ts`): an event has one day here, so "game Friday 10pm to 1am" lost its end and nothing said so. It says "Ends at 1:00 AM" on the event and on the receipt now.
- **The AI's slips** (`chat/tools/turnWords.ts`, `ChatFlow`, the sheet): "All seven are saved" beside a card that still waits is taken out, and the same thing asked for twice off one paste is on the card once.
- **Typed fast and said out loud** (`slips` in `chat/spelled.ts`, and `chat/roundIt.ts`): "dentist mon @ 330pm", "3;30pm", "ad buy cones to my list", "Tuesday the twenty ninth", "I spent twelve fifty on lunch", two
  things run together with nothing between them, "tomorrow I need to buy cones and call the printer". `chat/stress/loose.test.kit.ts`: 40 of the first 51 lines were right before. Of 26 more, 24 were right the first time they were run. The other two
  were the answer written for them and not the app: a week said out of order goes on to the next one (`weekInOrder`), and a place stays in an event's name.
- **A day that says which one** (`WHOSE_DAY` in `paste/deterministic.ts`): "email Josh about Friday's game" was named Email Josh About Game and was due that Friday. It keeps its words now and has no day, unless he gives one. 9 of 9 lines.
- **The day he said stays in the name** (`hisDayBack` in `paste/when.ts`, `WHICH_DAYS` in `paste/deterministic.ts`): after midnight "Friday" is read as today, and that word was what got saved: "email Josh re Friday" was Email Josh Re Today. The line is
  read our way and named his way now, for all seven days at any hour. "Finish Friday's report" keeps which report, "send Friday's film by Monday" is due Monday and not Friday, and "remind me at 9 to email Josh about Friday" rings today at 9 and not on Friday.
- **Said about today is not asking the date** (`theClock` in `chat/askRecords.ts`): "note: today is the big one" and "rest day today" were answered with the date, and nothing was saved.
- **The year on a card** (`dayLabel` in `chat/tools/proposals.ts`): a due date within six months says no year, so January 2 on New Year's Eve is "Due Sat, Jan 2". Further off than that, in another year, it still does, because the nearest day of that name is the one
  he would take it for. One expectation was changed on purpose: January 8 seen from October had its year pinned. Both: `HIS_DAY` in `chat/stress/loose.test.kit.ts`, `whenItSays.test.ts`, `proposals.test.ts`.
- **The tests in 2027**: ten of them were written for 2026 and failed from January 1. They are set in the year they are about. Two showed something real: a mail deadline with no day in it ("sometime soon") read as due on January 1 and 2, and "about Friday",
  said just after midnight on a Friday, was named About Today.
- **After the merge of January 1, 2027**: GitHub's check was red on main with seven chat tests. Five were the test that kills the app: it kept in memory what a page loaded again has lost (`box/saying.ts`), so the line was never sent again. Nothing was lost in the
  app. One was a list with dashes, read without the AI now. One was real: "make them all due Monday" after three things off one line moved the last of them (`listTarget` in `chat/listFollow.ts`). It is every one of them now.
