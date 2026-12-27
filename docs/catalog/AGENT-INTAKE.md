# The automatic intake: what every assistant is handed the moment it checks in

Dave, 24 December 2026, through Alfred: "I don't see anybody going and looking at the schedule and then bringing it to my attention, ever.
Stuff that's sitting idle, like I realized today I have a bunch of reminders I need to clear out, shit like that. It's right in the app."
And: "when you tell an agent to just do something on its own when it seems fit it's not really efficient. But if it's set up in a way where
when an agent goes into HAiGEN there's a handful of things it automatically does initially, right away ... designed to make you see things
immediately, that could be very useful."

Brainstormed in the Room first, by his rule (Dot and P1, 24 December). What the team settled is what is built.

## What happens, every time

`checkin` now LEADS with `intake`: the first key of what an assistant is handed, before its own work. It is not a suggestion to go look.
It is the reading, already done.

| Block | What is in it | Needs his clock |
|---|---|---|
| `now` | The next 24 hours: events still ahead today and tomorrow morning, with "Leave by" where travel is set, clashes first, reminders still to come | yes |
| `late_and_due` | Tasks late (most late first), reminders missed today, tasks due today. A slipped daily is today's, never late | yes |
| `idle` | A dateless task untouched 14 days, a one-time reminder whose day passed and was never ticked, a reminder paused 14 days, a waiting-on open 14 days with no follow-up ahead | no |
| `waiting_on_him` | His open questions, requests waiting on his OK, trouble that needs his eye | no |
| `yours` | The assistant's own section lines: what it said it checks for him | |
| `how` | The fixed routine, in six lines, said every time | |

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
  are not in it. **0105 adds two field names to that list** (27 December 2026, NOT applied live by the session that wrote it): which weekday
  of the month an event falls on (`nth`, "the first Monday") and the day a reminder ends (`until`). Until it is applied an assistant can be
  told such an event falls on the wrong day and that an ended reminder still runs. The app itself is right either way. Steps:
  `AGENT-INTAKE-SQL.md`, "0105".
- **Seeing his day is his switch, per assistant** (his ruling the same day: power is the user's setting). The migration gives it to
  nobody, in any account: his level is never another person's default. `ops/intake_day_on.sql`, run once by Alfred for Dave's account,
  turns it on for the assistants he has now, by his order. An assistant connected later starts at Never until he turns it on: the assistant's page,
  What It May Do, "See Your Day at Check-In". Never for reading closes it too.
- **He hears it once.** Everything raised is ONE line in Needs You, "Your Assistants Flagged 3 Things", naming who. A tap lists them; a row
  opens the record; Clear These takes them out of view and completes nothing. Urgent and his to act on is a Room post addressed to him,
  which pings his phone (0092).

## Where it lives

- SQL: `jarvis-core/supabase/migrations/0093_intake.sql` (`intake_rows`, `intake_answer`, `intake_section_set`, `owner_clock_set`,
  `intake_digest`, `intake_digest_dismiss`, `intake_grant_set`). Proof: `tests/intake.sh`. Alfred's steps: `AGENT-INTAKE-SQL.md`.
- The reading: `jarvis-app/src/intake/build.ts`; the words an assistant reads, `intake/words.ts` (never drawn on a screen).
- The gateway: `checkin` leads with it; `intake`, `intake.answer`, `intake.section` (all under the Read tier). MCP tools of the same names.
  A database without 0093 never fails a check-in: the intake says it could not be read.
- His side: `jarvis-app/src/intake/ownerSide.ts`, the line in `today/Remodel.tsx`, the switch in `hub/AgentDetail.tsx`.

## Not built, said plainly

- A recurring daily digest pushed to him on a schedule. Today he sees the line when he opens the app, and urgent things ping.
- The intake does not read email, money, health or goals. Dot's section (recruiting and work email) is its own lines for now; the mail
  itself is not in the snapshot.
- An event row opens nothing from the sheet yet (a task or reminder opens its record).
- "Untouched" is counted from the record's last change of any kind, so a background write can make a stale thing look fresh.
- Live since 24 December 2026: Alfred applied 0093 and turned his day on for his five assistants. This seat's own check-in then read the real intake. A check-in that cannot read it says so, in those words.
