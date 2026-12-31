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
