# The handover, the evidence gate and the four lanes

Alfred's order of 26 December 2026, from the agents' usefulness brainstorm in the Room (22 to 25 December): "build what is buildable
now: the handover form (one short handover when Dave opens the conversation, the thing that needs him first, single pop-ups only for
what cannot wait), the suggestion evidence gate with dismissal memory (suggest only with a real source, an action he can take, and a
deadline or impact; a waved-off kind goes quieter, due records never hidden), and the four delivery lanes (quiet receipt, parked Needs
row, handover on open, true interrupt only for deadline or irreversible loss)."

The design is Dot's (Room, 22 December): "Four delivery lanes share the same item ... A suggestion should pass an evidence gate: real
source, action Dave can take, deadline/impact, not already handled ... Never learn that an ignored bill means bills no longer matter
... always preserve urgent due records in Needs. No interruption quota override just because an agent labels something urgent." Duet:
"The conversation shows one line ... not eight cards. The full list is Needs You." "Never while he is typing." Alfred: "A waved-off
suggestion is remembered: that kind gets quieter, and the same one never nags twice."

Built 27 December 2026. No migration, no server change, nothing an assistant can set.

## The four lanes (`src/deliver/lanes.ts`)

One item, one lane, decided in code from the item itself. Nothing an assistant says about urgency is read.

| Lane | What goes there | Where he meets it |
|---|---|---|
| Quiet receipt | something done, with nothing to decide | While You Were Away, the thread's own receipt |
| Parked Needs row | anything that needs him and is not the lead | Needs You, in the ranked queue |
| Handover on open | the lead of the queue | one line when he opens the conversation |
| Interrupt | the lead, only when it has a clock time that falls before he is next likely to be here | the same line, drawn at once instead of on the next open |

- **Every lane but the receipt stays in Needs You** (`staysInNeeds`). A lane decides how loudly, never whether. Nothing here hides a
  due record.
- **"Before he is next likely to be here"** is read from the phone's own note of when he opens the app (`deliver/opens.ts`): the middle
  gap between his last opens, never under 30 minutes or over 8 hours, 4 hours until there are enough. It is kept on the phone, per
  account, and goes nowhere.
- **Only a real clock makes an interrupt:** an event he must leave for, a clash, a question with a deadline (`Need.clock`). A task due
  "today" has no clock time and never interrupts.

## The handover (`src/chat/HandoverLine.tsx`, `src/deliver/handover.ts`)

When he opens the main conversation and something needs him, one line says so: how many, and the one to start with. "Three
things need you. Start with Pay the Electrician, 2 Days Late." The name opens Needs You.

- Only when something needs him. With nothing waiting nothing is drawn: no greeting and no all-clear.
- One line and one thing. Never a list, never a card. The words and the count are Needs You's own (`deliver/words.ts`).
- Once. Sent past, swiped, tapped, or seen on Needs You itself, it is not said again that day unless a different thing leads.
- Never while he is talking or typing, never over a card or a turn in hand. It waits. Once drawn it stays put, so typing moves nothing.
- It is not saved and not sent to the model. A tap on it approves nothing.
- **It is a notice, so it wears the one alert shape** (Dave, 24 December 2026: "One alert, one shape"): the quiet note, its icon in ink
  on the margin and the words right after it. It was first drawn as a bubble in HAiGEN's voice and `laws/alertLine.test.ts` refused
  it, rightly: nothing saved it and no model wrote it, so it must not look like a message. It is on `bench/alertBench.tsx` with the rest.
- **His switch:** Needs You, This Page, "Say What Needs You in the Chat". On for everyone until they turn it off, per account and per
  phone. Off, only the interrupt lane still speaks.

### The conflict, named

The redesign of 23 December 2026 says: "The app opens on the conversation and nothing is stacked on it. No greeting, no day card, no
Needs You, no Briefing." A handover line in the conversation sits close to that. It was built as the smallest thing that is still a
handover: one quiet line in the flow of the thread, in the app's one alert shape, that a swipe takes away and one switch takes out for
good. It is not a block, a card or a greeting. If he reads it as stacking all the same, the fix is the switch for him and one import
(`ChatFlow.tsx`) for the build. Nothing else rests on it.

## The evidence gate (`src/suggest/gate.ts`, `src/suggest/behaviour.ts`)

A suggestion is drawn only when it has all four: a source in his own records that the sheet names, an action he can take, an impact
that can be said in numbers, and it is not already handled. One missing, it is not drawn. The sheet shows the source and the impact
("From Times You Changed in Plan My Day", "45 Min Added Across 6 Plans").

- **A waved-off kind goes quieter.** Each Dismiss of a kind makes that kind wait longer before it is offered again (7, 14, 28, then 56
  days) and need more evidence the next time (one more counted instance each, up to three). The same suggestion never returns inside
  its 30 days, as before.
- **It is his to turn back up.** You, "correct me" (What HAiGEN Remembers), Suggestions You Dismissed: a tap puts a kind back to usual.
  Confirm also clears it.
- **Why he waved it off is kept as what he tapped** (Dismiss, or Stop Suggesting This Kind), with the day, the last forty. Never
  "he ignored it": a suggestion left alone is not a dismissal and changes nothing.
- **It gates suggestions and nothing else.** The Needs You queue, the lanes and the handover import nothing from `suggest/`, and a test
  holds that. A bill he waved a suggestion about is still due, still in Needs You, still the lead when it is.
- The day's AI nudges (`today/TodaySuggestions.tsx`) get the action leg only: a nudge that names no task is not drawn. The other legs
  are not asked there, because Add to Today is built to make the task when none exists (TODAY-F-22).

## Not built, and why

- **A ping that leaves the app for the interrupt lane.** The lane is decided on the phone, from records the app has read. When the app
  is shut, only the server can ping, and the server does not compute his day: the intake law says recurrence is never re-invented in
  SQL. It needs a server job that runs the app's own modules, which is its own build and its own migration.
- **"Irreversible loss".** The lane's second trigger has no caller: nothing in the app today knows that a thing will be lost for good
  at a time (an offer that expires, a refund window). `beatsNextOpen` takes any item with a clock, so a future source needs no new lane.
- **Confidence as a number.** Dot's gate lists confidence. The two suggestion kinds that exist are counted from his records, so the
  count is the confidence. Nothing is scored.
- **Assistants' suggestions through the gate.** An assistant raises things through the intake (0093), which has its own rule: one
  assistant, once, by key. Putting the same gate on the intake is the chat seat's job ("Agent intake on entry"), not this one.
- **The team-work brainstorm of 25 and 26 December** (Alfred's five proposals, Dot's routing, claim and capability cards, Duet's
  tracker card). A tracker in chat or on Projects, routing by capability and a claim made the moment a build is asked for each need a
  server record that does not exist (CLAUDE.md, Strong Heads: "needs a server record and is NOT built"). The Hub's own tracker is live.

## Proof

- `deliver/lanes.test.ts`, `chat/HandoverLine.test.tsx`, `suggest/behaviour.test.tsx`, `today/TodaySuggestions.test.tsx`.
- Journey HANDED OVER in `laws/journeys.test.ts`: the real app at 390, a task due today, back after an hour, one line, its name opens
  Needs You, not said twice.
- `tools/speech/handover.mjs`: a signed-in stand-in account at 430, light and dark. "Three things need you. Start with Pay the
  Electrician, 2 Days Late.", one line, in view, typing moved it 0 points, the menu's mark and the page's count agree, swiped it is
  gone and the task is still on Needs You, the switch off and the next open says nothing.
- Chromium with a stand-in server. NOT his iPhone and NOT his real records.

## Found on Dave's own account the same night, and mended (27 December 2026)

Alfred signed in on Dave's account and loaded the main conversation three times. The switch was on, Needs You said "More than twelve
things need you. Start with Schedule Winter Practices", and the conversation said nothing.

**The cause was in the build, not in the once-a-day rule.** The line ended an open "when he sends", and it told a send by the thread
holding more messages than before. A saved thread arriving from the server goes from none to all of them, so on any account that has
ever used the chat the open was over before Needs You's list had answered. It had only been walked on an empty thread: the test, the
journey and the stand-in walk all started with no saved messages. Where the list answered first, the line was drawn for an instant,
taken away, and marked as said for the day.

**The mend.** The line is told when his newest own line was said (`deliver/handover.ts` `lastSaid`), and only one said after the
line's own open is a send. A thread that loads, an answer that lands, an agent's reply and a line from his other phone end nothing.
The marks the first build left are not read (`had`, not `said`): a thing he was never shown is still owed.

**How it is held now.** `chat/ChatFlow.handover.test.tsx` is the real conversation over a saved thread; it fails three of four on the
build that shipped. `tools/speech/handover.mjs` seeds forty saved lines and exits non-zero when the line is not found; run against
the shipped build it times out waiting for the line, light and dark, and against the mend it finds it, newest in the thread and in view.

**To see it on his account:** open the app on the conversation BEFORE opening Needs You that day, on that phone or browser. Opening
Needs You first is the handover (he has seen the list), and the conversation then says nothing more that day unless a different thing
leads. That part is as designed.

**Suggestions You Dismissed** is drawn on What It Remembers only after a Dismiss, and a Dismiss needs a suggestion on the screen (the
foot of Needs You: three or more changes of ten minutes or more to one area's times in Plan My Day, or a weekday that was heavy at
every evening check-in). The memory is per account and per phone. With nothing dismissed on that phone, nothing is drawn: an empty
section is not drawn. **The build's id** is on About HAiGEN ("Build 0045ce7 2026-12-27"): the menu's search, "About".
