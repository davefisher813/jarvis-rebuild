# A date put right, and the stress lines in every build (Duet, 31 December 2026)

## The one standing failure

"The due date is Friday, not tomorrow" was Alfred's one failing line on the stress run of December 31, 12:08 AM, and it failed again in GitHub's full run that day. That test reads the real clock. December 31, 2026
is a Thursday, so the Friday it asked for WAS tomorrow, and nothing could change. It passed the day before and would have passed the day after. It says a day three away now.

The class behind it was broken all the same. Of 94 lines written before the fix, HAiGEN got 44 right. Said one line later it asked "What Time?" about something called The Due Date. "Wrong day, it's Friday" put
Wrong Day on the calendar. Said after two things, it moved the one that was right.

## What it does now

- `chat/putRight.ts` reads the words: the day that is right, the one that is not, and the thing if he named it. Under its shapes is a net: a line about a date with only small words and a day in it is about the date, and one that names the due date in words it can't
  follow asks when. It is never saved as a thing of that name.
- `puttingRight` (`chat/oneThing.ts`) settles which one. **The day he says is wrong says which he means.** What the last turn put on that day is changed, and nothing on another day is. Something put there a few
  lines ago is still the one when nothing else of his is on that day. Anything else is asked, by name, and with several on that day "Both of Them" is one tap.
- `chat/wholeLine.ts` reads it first, from his own words. The step that drops "not tomorrow" from a line used to run before it, and took the useful half away.
- Only what is wrong ("it's not due tomorrow", "wrong day") asks "When Is It Due?".
- On a Thursday, "Friday, not tomorrow" says that Friday is tomorrow and offers the Friday after.
- With nothing said of a due date it can be news: "Kim's birthday is January 5, not January 6", "the game is Friday, not tomorrow". A task that only mentions it is never moved. It is read as news, or he is asked.
- The day it is not can be one that has gone: "Friday, not yesterday" asks about the late one.
- It never renames: "I meant for it to be due Friday" used to rename the task For It to Be Due Friday.

## Counts

334 lines, all right, with the AI off and with it out of reach. 94 were written before the fix. The other 240 were written after it, in ten lots, each before it was run on them. How each lot did the first time, before
anything it showed was fixed: 50 of 64, 19 of 28, 15 of 20, 16 of 21, 35 of 37, 6 of 6, 25 of 35, 2 of 5, 7 of 8, 13 of 15. So words nobody has tried yet are read about three times in four with the AI off, and the rest are held or asked.

Three lines were wrong until the end, and none was a date put right. "I'm away until Friday" was saved on Friday, and "wrong number" was saved as a task: both are fixed (below). "Friday works for me", said right after
something is added, moves it to Friday. That is the app's own rule (`justWhen`), so the answer written down for that line was the wrong one, and it was changed.
47 lines with a day in them that are about something else ("I have a date Friday") must never move anything. All hold.

## Fixed on the way

- **Away until a day** (`awayUntil`, `chat/alsoHeard.ts`). "I'm away until Friday" was put on Friday alone. It is today up to the day before, as it is for "practice is off until Friday" already, and "through Friday" has Friday in it.
- "I'm out of town Friday" was read like "I'm out of milk", and saved a task called Get Town.
- "Wrong number", "wrong list": something is wrong, and he is asked which part. It was saved as a task.

## The stress lines are in every build

`chat/stress/`: the 212 scenarios of December 29, the 334 above, the two pasted lists of December 29 with every name in them made up, and 42 ways to say a day at six doors. What is graded is the records, never the
words on the screen. `open.test.kit.ts` names the ones known to be wrong; they run and do not fail a build. Fix one, take it out, and it can never break again.
`STRESS_ALL=1` runs each with the AI on, off and out of reach. `STRESS_ONLY=<pattern>` runs some. `STRESS_STRICT=1` names the open ones that are right now. `STRESS_OUT=<path>` writes what was said and saved.

Not checked by any of this: the real AI, a signed-in account, his iPhone.
