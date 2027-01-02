# Report: his agents look at his day the moment they come in

For Alfred and Dave, from the chat seat, 27 December 2026. The order, from Alfred, 26 December, made formal on the 27th: "automatic agent intake on entry. When an agent
enters HAiGEN it automatically checks the schedule, reminders, and idle or due items, and surfaces what matters", built "for the agents themselves, in the same
conversation, under the same rules as the rest of your build (receipts, Undo, no dead ends)", and in the whole battery.

This file went to main in the same push as the code it is about, so the build that carries it is the build it describes: `/version.json` and About HAiGEN give the number.
The rules a later session needs are in `AGENT-INTAKE.md`. This page is what landed and how it was checked.

## In the app now

**For an agent**

- **Coming in is what brings it.** Whatever an agent calls first, by either door, its answer leads with what matters in Dave's day: what is on, what is late or due, what only
  sits, what waits on him. Once an hour for each agent, and at once when it connects or is woken. Before, only an agent that called check-in ever saw it.
- **Several of a kind are one thing.** "4 Old Reminders, Their Day Gone, Never Done" is one line and one answer.
- **It answers up to forty at once and gets a receipt for each**, by name. It can take an answer back. One that can't be done says why and what to do instead.
- **It is told what came of what it raised:** still with him, done, changed, or taken off his list.
- **What could not be read is said to be unread**, never that nothing is there. It can never slow or fail the call it rides on.

**For Dave**

- **What an agent raises is one card in his conversation**: who, what, why, the agent's own words, and a tap for each way to settle it, with a receipt and Undo. It waits its
  turn: never while he talks or types, and never on top of the opening line about what needs him.
- **The same thing is one line in Needs You.** Settled in either place, it is settled in both.
- **He asks in his own words and gets the record**, with the AI on, off or out of reach: "what did my agents flag", "why did Dot flag the van", "did anybody look at my schedule
  today", "what do my agents need from me", "can Dot see my schedule".
- **He says what to do about it**: "clear them", "mark them done", "delete them" (that one asks first), "don't let Dot see my schedule", "undo".
- **His old reminders in one go**: "I have a bunch of reminders I need to clear out" says what there is, with a tap for each way.
- **A reminder in any words.** Set, moved, turned off and turned back on, in whatever order he says it, for a task or an event. "Remove the reminder from practice" used to offer to
  delete practice. "Leave it" used to take back what he had just saved. "Reminder: practice moved to 6" used to move it.

## How it was checked

| What | Result |
|---|---|
| **The battery for the intake.** Two agents come in through the real edge function and raise a late task, a pile of old reminders and an event with no place. Then every line is typed into the real conversation with the AI on, off and out of reach | **246 of 246 pass** |
| **The battery for his reminders**, the same three ways | **183 of 183 pass** |
| The battery from the chat rebuild: Duet's fifty, Dot's eight, his sentence of 26 December | 210 of 210 pass |
| Everyday conversations held word for word | 2,389 pass. 123 are new since the last report. One older one changed, on purpose: asked to move a reminder he does not have, it offers him the reminder and not a task |
| The whole suite, on the code that landed | 22,110 passed, none failed, 5 skipped as before. The repository's own checks passed on the same code |
| Types, lint, the production build with the catalog and top bar gates | Clean |
| The walk of the intake in the real app at 430 wide | 26 of 26 light, 26 of 26 dark |
| The walk of the whole chat at 430 wide | 32 of 32 light, 32 of 32 dark |
| The walk of a notification opening the exact thing | Clean, light and dark |

The walks are Chromium with a stand-in account and a stand-in Room. Nothing of Dave's was opened or changed.

## Not in the app

- **Migration 0105** is not run on the live database. Until it is, an agent can be told that an event on "the first Monday" falls on another day, and that a reminder that has ended
  still runs. The app itself is right either way. The steps are in `AGENT-INTAKE-SQL.md`, "0105". The chat seat was
  given it the same evening and cannot reach the live database; what unblocks it is in `REPORT-2026-12-27-CHAT-FOLLOW-ON.md`.
  **Since then (28 December 2026): it is run.** Alfred ran it himself in the live project's SQL Editor and Supabase answered "Success. No rows returned". That is his report; this seat cannot read that database.
- **Money, health, goals, notes and private areas** are not shown to an agent. That is on purpose.
- **A ringing alarm.** An alarm is a reminder with a time.

## In the app and not proven

- **Signed in as Dave, on his iPhone.** There is no test account and none was made.
- **When each agent last came in is kept in one small row in his settings table.** That the live server may write it is expected and has not been seen. If it may not, the server
  goes by its own memory, and the worst of it is an agent hearing the same thing twice.
- **The live model.** The intake does not use it. The rest of the chat does, and that is as the last report says.

## For the run on his account

- Have an agent come in by anything but check-in (read the Room, ask for the board). Its answer should open with his day.
- Have it raise one thing. It should be one card in his conversation within a few seconds of him opening it, and one line in Needs You.
- "What did my agents flag", "clear them", "undo", "what did my agents flag" again: the last answer is the first one.

Catalog: checked, no drift.
