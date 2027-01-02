# The automatic intake: what every assistant is handed the moment it comes in

Dave, 24 December 2026, through Alfred: "I don't see anybody going and looking at the schedule and then bringing it to my attention, ever.
Stuff that's sitting idle, like I realized today I have a bunch of reminders I need to clear out, shit like that. It's right in the app."
And: "when you tell an agent to just do something on its own when it seems fit it's not really efficient. But if it's set up in a way where
when an agent goes into HAiGEN there's a handful of things it automatically does initially, right away ... designed to make you see things
immediately, that could be very useful."

Brainstormed in the Room first, by his rule (Dot and P1, 24 December). What the team settled is what is built.

## Coming in, by any door (27 December 2026)

Dave through Alfred, 26 December: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and idle or due items, and surfaces
what matters", built "for the agents themselves, in the same conversation, under the same rules as the rest of your build (receipts, Undo, no dead ends)".

Check-in had led with the intake since 24 December, and only an assistant that called check-in ever saw it. One that came in by reading the Room, holding a
wait or asking for the board was handed nothing. So it is the coming in that brings it, not the call.

- **Whatever a seat calls first leads with it**: `intake`, short, ahead of the call's own answer, on `/api/agent` and through the connector (there it is the first
  text). A seat is coming in when it has not been handed the intake for an hour, or when it has just connected again or been woken. Two calls at once are one
  coming in. `checkin` and `intake` still hand over the whole of it.
- **The short one is what matters, in order** (`first`), what only sits in **piles** ("4 Old Reminders, Their Day Gone, Never Done", one key for all of them),
  `counts` for everything that is open, `raised` (where each thing it raised before stands now), and how to answer. It is read beside the call, with a limit of
  two and a half seconds, and can never fail or slow the call it rides on. Not read is said in words, never as nothing there.
- **When each seat was last handed it is kept in one small row per connection**, `scalar_setting`, `agent.entry.v1:<connection>` (`api/_visits.ts`): times and
  seats, never a word of his. No migration. If that row cannot be read or written, the server's own memory stands in for it, so the worst case is hearing it twice.
- **Answers come back as receipts.** `intake.answer` takes up to 40 at once, a pile as one thing. Each says what became of it, by the thing's name; one that
  cannot be done says why and what to do instead, and never takes the others with it. `intake.undo` takes an answer of the assistant's own back.
- **What is raised is one card in his conversation** (`chat/raised.ts`, `chat/ideas.ts`): from whom, what, why it is still in front of him, the assistant's own words in
  quotes, and a tap for each way to settle it, with a receipt and Undo. A pile is one card. It waits its turn like every other thing put to him: one at a time, never
  while he talks or types. It is the same one line in Needs You, and settling it in either place settles it in both (`intake/standing.ts`, one rule).
- **He can ask about all of it in his own words**, AI on, off or out of reach, and the model is not what answers (`chat/records/flagged.ts`): "what did my agents flag",
  "why did Dot flag the van", "clear them", "mark them done", "did anybody look at my schedule today", "what do my agents need from me", "don't let Dot see my
  schedule", "undo". What is said is read from the server's record. A record that did not answer is said to be unread.
- **Clearing is told to the server when its Undo is over** (two minutes, or when he leaves the app), because nothing on the server brings one back. That is so for
  the card's own buttons, for "clear them" typed or spoken, and for Clear These in Needs You: Undo in any of the three brings the flags back.
- **One thing of the app's own at a time.** While the opening line about what needs him stands in the conversation, the card waits. It comes after that line has gone:
  swiped, tapped, or spoken past.
- **An assistant's words are shown whole** on the sheet in Needs You, under the thing they are about and in quotes, never cut at one line. A flag is called by who raised it
  and what it is ("What Dot Flagged"), and an assistant that flagged something is said to have been in, whether or not it called check-in.
- **Things that belong to a day carry it.** An answer about today's practice or this morning's reminder used to hold for good, so a weekly event answered once
  never came up again. The revision now names the day (`<rev>@2026-12-27`), and next week's is a new finding.
- **A one-time reminder whose day was yesterday is old today.** It used to take two days, so for one day nobody was told of it.

The walk: `tools/speech/agentIntake.mjs` (26 checks in the real app at 430, light and dark, with a stand-in account): the card, its receipt and Undo, a pile as one card, the line in
Needs You, the sheet, what he asks about it, and that none of it is drawn while he types or under the opening line.

Proof: `src/substrate/gateway/entry.test.ts`, `src/intake/entry.test.ts`, `api/_agentIntake.test.ts` (the deployed edge function, end to end against a stand-in
database), `src/chat/ChatFlow.raised.test.tsx` (both sides against one another), and the battery (below).

## The battery for it

`src/chat/battery.agents.test.tsx` and `src/chat/battery.reminders.test.tsx`: two assistants come in by the real edge function and raise a late task, a pile of three
old reminders and an event with no place. Then every line is typed into the real conversation three times: AI on, AI off, AI out of reach. All three have to give the
same answer, and the model is never asked. Results are in `REPORT-2026-12-27-AGENT-INTAKE.md`.

## What happens, every time it checks in

`checkin` LEADS with `intake`: the first key of what an assistant is handed, before its own work. It is not a suggestion to go look.
It is the reading, already done.

| Block | What is in it | Needs his clock |
|---|---|---|
| `now` | The next 24 hours: events still ahead today and tomorrow morning, with "Leave by" where travel is set, clashes first, reminders still to come | yes |
| `late_and_due` | Tasks late (most late first), reminders missed today, tasks due today. A slipped daily is today's, never late | yes |
| `idle` | A dateless task untouched 14 days, a one-time reminder whose day went by and was never ticked (from the next day on), a reminder with no time or paused, untouched 14 days, a waiting-on open 14 days with no follow-up ahead | no |
| `waiting_on_him` | His open questions, requests waiting on his OK, trouble that needs his eye | no |
| `first` | What matters right now out of all of those, in order | |
| `piles` | What only sits, put together by why it sits, each answered as one thing | |
| `raised` | Where each thing this assistant raised before stands now: with him, done, changed, taken off his list | |
| `yours` | The assistant's own section lines: what it said it checks for him | |
| `how` | The fixed routine, said every time | |

Each finding: `key` (record kind and id), `rev` (the record's revision), `title`, `when`, `why`. Twelve to a block; the rest are counted in
`more`, never dropped unsaid.

## The rules it is held to

- **One truth, two readers.** The blocks are computed by the app's own modules (`occursOn`, `overlapsOn`, `viewOf`, `urgencyFor`), in
  `jarvis-app/src/intake/build.ts`. An assistant sees his day by the same rules his screens draw it. No recurrence is re-invented in SQL.
- **A cap never hides an urgent thing** (Dot's note, 24 December). A block carries twelve at a time, but every urgent finding (happening
  now, a clash, late, missed today, a flag) is in the first read whatever the count. What did not fit is counted in `more` and read with
  `intake` and `after` set to the block's `next`, twelve at a time, until `more` is 0. A full block never reads as clear.
- **Unavailable is never empty.** With no time zone, `now` and `late_and_due` say `unavailable` and why; a database that cannot be read
  says so; a cut read says it may be short. His phone saves his time zone on open (`owner_clock_set`).
- **One assistant raises a thing, once.** `intake.answer` with a finding's key and rev: `raised`, `handled`, `not_mine`, `later` (with a
  time), `no_action` (with a reason), `looking` (held 30 minutes), `unavailable`. The first answer holds it; a second assistant is told who
  has it. An answered finding is not handed out again until the record changes (a new rev is a new finding).
- **It changes nothing of his.** No answer completes, deletes, moves or sends anything. `tests/intake.sh` hashes his records before and
  after every answer. A change is still a request he approves.
- **Private areas are out**, in SQL, before a row leaves the database. The rows are a whitelist of fields; notes, goals, money and health
  are not in it. **0105 adds two field names to that list** (27 December 2026; run live by Alfred on 28 December, by his report): which weekday
  of the month an event falls on (`nth`, "the first Monday") and the day a reminder ends (`until`). Until it is applied an assistant can be
  told such an event falls on the wrong day and that an ended reminder still runs. The app itself is right either way. Steps:
  `AGENT-INTAKE-SQL.md`, "0105".
- **Seeing his day is his switch, per assistant** (his ruling the same day: power is the user's setting). The migration gives it to
  nobody, in any account: his level is never another person's default. `ops/intake_day_on.sql`, run once by Alfred for Dave's account,
  turns it on for the assistants he has now, by his order. An assistant connected later starts at Never until he turns it on: the assistant's page,
  What It May Do, "See Your Day", or his own words in the chat ("don't let Dot see my schedule"). Never for reading closes it too.
- **He hears it once.** Everything raised is ONE line in Needs You, "Your Assistants Flagged 3 Things", naming who, and one card at a time in his conversation.
  A tap lists them; a row opens the record; Clear These takes them out of view and completes nothing. Urgent and his to act on is a Room post
  addressed to him, which pings his phone (0092).

## Where it lives

- SQL: `jarvis-core/supabase/migrations/0093_intake.sql` (`intake_rows`, `intake_answer`, `intake_section_set`, `owner_clock_set`,
  `intake_digest`, `intake_digest_dismiss`, `intake_grant_set`). Proof: `tests/intake.sh`. Alfred's steps: `AGENT-INTAKE-SQL.md`.
- The reading: `jarvis-app/src/intake/build.ts`; the words an assistant reads, `intake/words.ts` (never drawn on a screen).
- The gateway: every way in leads with it (`substrate/gateway/entry.ts`); `intake`, `intake.answer`, `intake.undo`, `intake.section` (all under the Read tier,
  `intakeDesk.ts`). MCP tools of the same names. A database without 0093 never fails a call: the intake says it could not be read.
- His side: `jarvis-app/src/intake/ownerSide.ts`, the card in `chat/raised.ts`, his questions and commands in `chat/records/flagged.ts` and `chat/reminderPile.ts`, the
  line in `today/Remodel.tsx`, the switch in `hub/AgentDetail.tsx`.

## Not built, said plainly

- A recurring daily digest pushed to him on a schedule. Today he sees the line when he opens the app, and urgent things ping.
- The intake does not read email, money, health or goals. Dot's section (recruiting and work email) is its own lines for now; the mail
  itself is not in the snapshot.
- "Untouched" is counted from the record's last change of any kind, so a background write can make a stale thing look fresh.
- Live since 24 December 2026: Alfred applied 0093 and turned his day on for his five assistants. This seat's own check-in then read the real intake. A check-in that cannot read it says so, in those words.
