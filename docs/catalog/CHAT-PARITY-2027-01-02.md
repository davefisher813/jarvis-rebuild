# The chat box does what Muse's does, and what he says is read whole (chat seat, 2 January 2027)

Dave, 28 December 2026, 9:54 PM: "THE CHAT BOX. Dave speaks to HAiGEN and it must operate exactly the way Muse operates, in every way." And the one complete prompt after it: land the chat brain, fix two
classes Alfred found, bring the box to parity, and keep a bench of everything that could be thought of running against a copy.

This is the record for whoever comes next: what the rules are now, where each one lives, and what holds it. What it does for him, in plain words, is `REPORT-2027-01-02-CHAT.md`. The reading of a line is
`CHAT-REBUILD-2026-12-26.md`.

## A line he sends again takes the place of the first (`chat/inPlaceOf.ts`)

Edit and Resend put his words back in the box and sent them as one more line, so "remind me to call Kim at 9", changed to 10, was two reminders. Try Again left the first answer standing above the second.

- **What the first line did is taken back by its own Undo, and the two lines leave together.** They are never both on the screen, not for a frame.
- **What cannot be taken back stays**, with the line that asked for it: he changed it since, it went to his agents, he starred or pinned it.
- **"In Place of: ..." stands over the box while he changes it, and Keep Both is on that line.** Keep Both keeps both. It is kept with the draft, by account and conversation.
- **What the first line hands on goes with the send itself** (`takesOn`, worked out in the tap): its picture, what it was a reply to, his star and pin. An app closed the instant after Send used to leave both lines and both reminders.
- **A card he had answered in words asks again with the new words** (`ask.said`, `asks.reopen`). "Which Jesse?", "Reed", changed to "Miller", saved a task called Miller.
- **Somebody else's words stay somebody else's.** Pasted words he put right in a place or two still ask first (`pastedWords.ts` `mostlyPasted`).
- **A line from another day is only where the words came from.** Nothing it did is touched.
- **Where nobody can read the new line yet, the first stands until somebody can.** Changing a line by voice works the same way.
- **Try Again leaves one answer**, on the phone and on the server. An answer he marked is his to keep.
- **A first line the server will not let go of never holds up the new one.** It stays where it is, said to be undone, and the changed line is done.

Left on purpose: a line an agent already has, a plan's own card and a flagged suggestion are not opened again.

Held by `ChatFlow.resend.test.tsx`, `inPlaceOf.test.ts`, `asks.test.ts` and `stress/resend.test.kit.ts` (the app closed after every single write). `{ resend: "new words", of: /his line/, keep?: true }` is the turn for it.

## The walk of the box (`tools/speech/parity.mjs`, 30 checks at 430, light and dark)

The app closed 0, 15, 60 and 200 ms after Send; three lines sent with no wait; Copy; Try Again; Stop, then Try Again; Edit and Resend; the app closed 0, 40 and 150 ms into it; Keep Both; a line changed by talking. It
writes to a stand-in server and reads what is there after. A change to sending, to the box or to what stands in the thread runs it.

## Several lines are one thing, several things, or nobody's list

- **A block is about one thing** (`paste/block.ts`): an invite, a flyer, a bill, a receipt, a contact card, a roster, a week of practices under their name. "Team dinner / Friday Jan 8, 7:00 PM / Olive Garden, Route 1" was a task
  called Team Dinner, two events called 7:00 PM and a task called Olive Garden, with the AI on too. What people wrote to each other is no list either, and only somebody who can read it says what is in it.
- **A list is a list** (`paste/listRows.ts`, `chat/listFollow.ts`): on one line or under each other, with a heading or without, and a line that only says more about the one above it belongs to that one. What is on his list
  already is said and not added again.
- **What he says about a list on the screen is about that list** (`chat/listTake.ts`): "add them all", "the first three", "all but the last", "separate tasks", "make it one task". None of them is the name of a task.
- **Lines he typed under each other are each their own**, without a mark in front. "Move dinner with Marco to 8pm / buy cones" was one event by both names.

## Days and hours

- **His day stays his word.** "Email Josh about Friday", said on a Friday, is due today and is still called Email Josh About Friday (`hisDayBack`, Duet's, with the rest of the class).
- **No year on a card's due line, ever** (`tools/proposals.ts`). `proposals.test.ts` crosses a year boundary. A due date a year off therefore shows only by its weekday.
- **A day, a comma and a clock is one thing** (`paste/when.ts`): "dentist January 5, 2:15 PM" was saved twice, at 5:00 PM and at 2:15 PM.
- **A month said once goes for every day after it** (`restOfIt`): "January 5, 7 and 9" is three days. "January 5, 7pm" is a day and a clock.
- **"Tues", "weds", "thurs" are one day**, never every week, unless one beside them is plainly every week ("mons and weds").
- **"What's due by Wednesday" is everything up to Wednesday** (`chat/askSpan.ts`), what is late included. Two days in one question are two answers (`records/severalDays.ts`).
- **Every day but one** (`chat/again.ts`): "no Wednesdays" takes Wednesday off. It had turned the whole repeat into Wednesdays.

## Names, people and money

- **"Too", "as well" and "also" on the end are no part of a name** (`paste/deterministic.ts` `JOINS_ON`), and "buy cones for Saturday too", right after "buy cones", is another one. "Watch Me Too" keeps its name.
- **What is known about somebody is a whole thing said** (`paste/personLine.ts` through `parts.ts`): "Kim's number is 555-201-9999. buy cones" put the cones on the phone number.
- **What it was for, and where** (`chat/spendFix.ts`): "that was for the team", "no, it was Home Depot", said after a purchase, land on that purchase.

## Getting a thing back

"I deleted buy milk by accident" made a new task called Buy Milk by Accident, and "get buy milk out of the trash" one called Get Buy Milk Out of the Trash. Now they are read as what he wants: the thing is back, with its receipt and Undo, and the AI
is not asked (`otherWay.ts` `GONE_BY_MISTAKE` and `DONE_BY_MISTAKE`, `getBack.ts`).

- Deleted, finished or ticked, by accident, by mistake, or never meant: each is the same ask. "Put it back" on the end is the same one.
- **Only in the app's own words for it.** "I threw away my retainer by accident" and "I closed the garage by accident" are his day.
- "Get X out of the trash" is this only when something by that name is in his Trash. Otherwise it is something he does with his hands.
- "Didn't", "isn't" and "not" in these are what the change is, so they do not send the line to the AI (`certain.ts` `inAnotherForm`).

## Kept or left as it is, and why

- With the AI off: "paid 60 to the ump for saturday", "40 at lowes for the net", "so tired today call the printer tomorrow", and a list with no heading and no mark are held or kept as one. He is told, and it goes when the AI is back.
- "It was home depot", with no "not", after a purchase, is answered "Got it" with the AI off.
- The same event pasted twice before a yes makes two cards.
- "Buy milk and bread" after "buy milk and eggs" is a second task. Edit and Resend is the way to change the line itself.
- A cancel asks at any setting, a day taken off a repeating event included.

## The bench

`chat/stress/` has four more files: `lists`, `follows`, `blocks` and `resend`. `open.test.kit.ts` is empty: nothing in the bench is known to be wrong. That is not the same as nothing being wrong. A line that was right and is wrong
now is never put there.

It is a copy with made-up records and a scripted AI. Nothing of his was opened. Not checked by any of it: the live model, a signed-in account, his iPhone.
