# Strong heads, the Full Day fold and the Briefing, 26 December 2026

## The order

Dave, to this seat: "How can we do a better job with subheaders, sectioning off, heirachy, constrasting, color coding ect?"
Then: "There was a bunch that all the agents came up with inside of the Haigen chat room. Go in there and finish brainstorming then apply all of them".
In the Room the same evening: "What happened to the visual suggestions you all came up with for Haigen?" and "Once you have all finalized claude can
handle the build and push it all to the app".
At 5:41 PM: "Build fucking everything. I told you guys if anything I'll tell you later if I want something changed or removed or whatever. Build
all of it and put it all on the app in one shot because I don't want to keep doing update after update after update because it costs money."

## What the Room held

Three sets of drawings by P1, none of them built, each held for a pick that never reached him:

| Set | Folder | The team's pick |
| --- | --- | --- |
| Three directions for a page | `hierarchy-sweep-2026-12-26/` | 1, Strong Heads, for the app. 3, Open One at a Time, for Full Day alone (P1) |
| Four directions for The Briefing | `briefing-2026-12-26/` | C, Stuck or Moving, with A's opening sentences (P1; Dot agreed, with two rules) |
| Events, A or B | `events-a-b-2026-12-26/` | B, which was already live |

Dot's two rules for the Briefing: keep exact record links, and Needs You stays the one action queue with no second approval state.
The brainstorm was closed in the Room at 22:28Z (message `3de5f1ed`). Nobody objected.

Duet's nineteen findings of 24 December were built by Duet on 25 December, by Duet's own report in the Room. They were not each checked again
here. Seen fixed in this build's pictures: the goal lines on Needs You, the green check on finished work, Needs You named once, Health's week.

## What was built

Pictures are the demo build at 430 in Chromium: `strong-heads-2026-12-26/`.

1. **Strong Heads, every page.** One rule at the foot of the kit (`styles/haigen-kit.css`, rule 15). A section head is a 2px line in ink with
   the name at 24 bold under it, and its count small at the right. It covers the three ways a page draws a head (`.sh2`, `CoreSection`,
   the Needs You page's own). Sheets, cards and the workout pages keep their heads. The gap between sections is still his 20.
2. **Full Day opens one section at a time** (`today/oneOpen.ts`, `today/daySays.ts`, rule 16). The first section stands open. Every other
   head is one line: its name, its number at the right (red when late, amber when due, green when done), and one sentence read from what
   the page already holds ("Two were missed.", "Tomorrow starts with Morning Standup, at 8:30 AM."). A tap opens it and shuts the one that
   was open. It is done on the page's own lines, so every row keeps its check and its swipe and nothing is taken off the page.
   `full-day-light.png`, `full-day-dark.png`, `full-day-still-open-light.png`.
3. **The Briefing, Stuck or Moving** (`today/briefing/push.ts`, `StuckOrMoving.tsx`, rule 17). Two sentences open it ("One thing needs a
   push. Three are moving."). Needs a Push says why. Moving names the next step and shows n of m over a short green meter (the
   full-width bar under the row went the same evening, see "His three findings on his phone"). Holding Steady is one or two names said in a
   sentence, or one line with a count that opens when he taps it. It stays a section of Needs You, it holds no task, and it asks for
   nothing. Health and Money lines stand as they were. `needs-you-light.png`, `needs-you-dark.png`.
4. **Area pages: what is due leads, what is done goes last** (`brain/CategoryDetail.tsx`). Coming Up, Up Next, Projects, Goals, then This
   Week. "Add to ..." is the page's last line. `area-work-light.png`.
5. **Finances** (`money/MoneyFlow.tsx`). Bills, then the tasks tagged Money (late first), then Accounts, Saving Toward and Paid This Month.
   The Tracker is a door at the foot with Add a Receipt; its head, "Where It Went", stood over one line and is gone. `finances-light.png`.
6. **All Areas** (`life/tabs/AreasTab.tsx`, rule 18). While any area holds open work, the areas with none are one sentence at the foot
   ("Personal has nothing open."), each name still its door. With nothing open anywhere, every area is a section, as before.
   `all-areas-light.png`.
7. **Health** (`brain/HealthBody.tsx`). Coming Up, Up Next and the goals now stand above Recent Workouts and Your Progress. In Up Next a
   reminder already taken goes under what is still to do. `health-light.png`.

## Where a ruling of his shaped the build

- **D4 A, signed 22 December: "A section is named in large plain words."** Its head measured 25 regular. Strong Heads makes it 24 bold
  under a line. It is still large plain words and never caps, but the measured weight changed, by his order of today. `laws/paletteRender.test.ts`
  was amended with his words. Taking rule 15 out of the kit puts 25 regular back on every page.
- **The frozen guide.** Not edited: `laws/tvGuide.test.ts` passes with its hash unchanged. On Full Day the day card now sits under its
  own shut head and opens with one tap. That is the team's pick for the page, and it is one line to change if he wants the day standing open.
- **"Do not bury it"** (14 September, Health's doors). The team's notes wanted Health's door list at the foot. His word keeps it
  immediately under the week, so it was not moved.
- **Health leads All Areas** (the approved visual). The team's notes wanted areas ordered by need. The order was not changed.
- **"Should be at the very very bottom"** (13 September, the adds on Health). The add line is the last line of Health and of every area page.
- **Section gap 20** (his pick M016). P1's drawing put 40 above a head. Not taken.
- **Clean rows** (5 October). P1's drawings used a stand-in for a row's check. Every row here is the app's own row.

## His three findings on his phone (26 December 2026, evening, three screenshots of the live Needs You page)

"That little divider line, the thin one, that's right next to the main one, we don't need that. So whatever list is above a divider, that
last item doesn't need another divider line. It's too many lines." "On the progress bars, those actually look like divider lines. They
don't look like progress bars ... I had to do like a double take." "That big list of like whatever that is ... That's a huge eyesore. We
can't render something like that on a page."

1. **One line between two sections** (kit rule 20). The last line of a section on Needs You draws no hairline of its own: the next
   section's 2px line is the only line between them. All 36 menu pages were walked with a script that looks for a thin line within 44
   points above a strong head; Needs You was the only page that had one.
2. **How far along is a meter, never a bar the width of a row** (`.hg-meter`, rule 17). 64 points wide, 6 high, round ends, green fill,
   under the count at the right of the row. The full-width ink bar (`.hg-bar`) is gone from the code. The project page's and the
   goal page's own bars took the same height and round ends so they read as bars too.
3. **Holding Steady is one line** (`today/briefing/StuckOrMoving.tsx`, `steadySays`). With one or two it names them in a sentence. With
   three or more it is one line: the label, one sentence about them ("None of them has a task yet.", "They are where you left them."),
   the count, and a chevron. A tap opens the list as plain rows; a second tap shuts it. It is shut every time the page opens. His phone
   showed about twenty-five names in one paragraph; that cannot be drawn again.

Pictures, in `strong-heads-2026-12-26/`: `needs-you-light.png` and `needs-you-dark.png` (retaken after these three), `holding-steady-open-light.png`.

## The second tier, built the same evening

The team's sweep wrote these down and drew nothing (`hierarchy-sweep-2026-12-26/README.md`). His order of 5:41 PM, "Build fucking
everything", removed the waiting, so each finding was answered in its own words. `laws/secondTier.test.ts` holds one test per finding.

| Page | The finding | What was done |
|---|---|---|
| Project | "Details stand above Tasks. Active is said twice." | Details went under Tasks, Linked Notes and Linked Conversations. The second Status line is gone. |
| Goal | "Mark Achieved and Drop This Goal weigh the same." | Drop This Goal is words only. |
| Event | "The date and time, what he came for, are the size of everything else." | The sheet leads with the day and the time, large (`RecordView.lead`), and they are not said again among its lines. |
| Decision | "Seven heads, each over one line. What was ruled out is as bold as what was chosen." | The field heads are small labels. Ruled Out is in the quieter ink (the type law: state belongs in the ink, not the weight). |
| Schedule | "Today and This Week are the same row; the week's days do not read as days." | A day of the week is named for the day ("Tomorrow", "Monday, Dec 28") with how full it is under it. |
| Notes | "'Start Something' is larger than the areas' own heads." | Start Something is a small label at the foot. |
| Communications | "Tools and settings weigh the same as mail." | Tools is a small label under the mail. |
| Health Insights | "A second page title under the first." | See What Is Changing is a section head, not a second title. |
| Start | "The section heads are larger than the task's own name. Three buttons are cut at the edges." | The task's name is 30, the heads are labels, the chips wrap. |
| New Note | (the templates page wore the old boxed look) | Rows in the page's own type on the page's ground. |
| Monthly review | "Good order. Coloured, shadowed tiles are the old look." | Flat tiles on the page's quiet ground: the green wash and the sheen are gone, and the value keeps its green. See "Two misses" below for where the page lives. |
| Contact, Tracker | "A large gap in the middle of the page." | An empty section under its own head starts under the head. It was stretched to fill the screen and centred. |
| System and Backup | (already regrouped by an earlier pass) | Nothing needed. |

**Names.** The All Areas page says "All Areas" under "Your Life" (it said "Life"). The menu's search line for System says "System", the
page's own name. Training Settings and You already matched. Communications opens Email on purpose: the door's name is his word of
25 December and Email is its one page.

## The progress tracker (Dave, in the Room, 26 December 2026)

"We should make it so users automatically get progress trackers for builds." "Design the visuals and functions/features."

Built from Dot's and Duet's design in the Room, as far as it goes with no database change (`hub/stages.ts` `trackProgress`,
`hub/WorkSection.tsx`, `hub/stages.test.tsx`):
- Every job that has a track gets one, with nothing for anyone to set up. It is read from the job's own stage records and nothing else.
- Steps done of steps in all ("2 of 6") over the same short meter the Briefing draws. Never a percent.
- The step in hand by name on the job's line: Building, Testing, Merging, Going Live, Live, Not Checked Yet.
- Only what waits on him is loud: "Waiting on Your Approval" wears the warn colour. A failed step keeps its own line and names no step in hand.
- It is on the AI Hub, one of the four places work may show (his balance rule). It ends on a check by someone other than the builder, as 0077 already requires.

Picture: `strong-heads-2026-12-26/tracker-light-dark.png`, a bench of the real Hub section with made-up jobs. The second tier:
`schedule-event-notes-light.png`.

**Where and when it draws, exactly.** One place: AI Hub, Assistants, the Agents tab, on a job's own line under Waiting on You or In Hand
(`hub/AgentsTab.tsx` draws `WorkSection` twice). Not on an assistant's line, not on its page, not in the Room, not on Activity. It needs
two records: a job on the board (an assistant's `checkpoint` with no `work_id` makes one) and at least one stage record on that job (an
assistant's `stage`, or his own tap on the job's stage sheet). The overview sends a track only for a job that has a stage row (0077,
`jarvis_overview`), so a job with no stage is a plain line.

**The first stage is his approval** (corrected 27 December 2026, later the same night). 0088 is applied live. Its rule: an assistant
records Approved only by citing one of his direct rulings by id. Three exist, the D3, D4 and D5 design picks. The app gave him no
Approve on a job with no step yet, so on any other build nobody could start a track, 0088 or not. Fixed: the sheet of a job with no
step yet gives him Approve (`hub/StageSheet.tsx`, `hub/stages.test.tsx`), which the database already allowed his hand. His words are
required, as on every stage he gives. A standing approval that needs no tap would be one direct ruling of his that every build cites;
only he can record one, and no screen but Design Picks records a ruling today. That is NOT built, and it is a power-level choice for
the team to settle inside his settings frame, never a default.

**Amended 27 December 2026, on his "I approve"** (0102, written and proved, NOT applied live). The Approve above stood on every
open job with no step, which Dot's review found could hang a build's tracker on work that was no build. Now a job says it is a build
when it opens, the line wears its tracker at 0 of 6 from that moment, and whose the first step is, is his switch per assistant ("Start
a Build": Ask Me for everyone, You're Free, Never). Under Ask Me his Approve is one tap and his words are optional; a blank records
"Your tap on this job". The whole of it, with the three database holes it closes: `AGENT-LAYER-PHASE4.md`, "A build says it is a
build". Picture: `strong-heads-2026-12-26/build-tracker-at-open.png`, a bench of the real Hub with a stand-in database.

Not built, because each needs a server record or a ruling: a tracker made by itself the moment a build is asked for in chat (a job
record has to exist first, and only an assistant or the Hub makes one today), a copy of the tracker inside the chat thread or on
Projects (his balance rule names four places), who is on it by name, and the age of the last real update on the line.

## Two misses, found by Alfred's live check of ced6043 (27 December 2026)

Alfred, signed in as Dave at desktop width: the three Needs You fixes, Project, Goal, the event sheet, Schedule, New Note and Start passed.
Two did not.

1. **The tracker is nowhere on the live app.** It is not a drawing fault. The live board, read through the assistant door the same hour,
   holds no job at all, so there is no line for a tracker to stand on. "Alfred CLI, Working" is who is here, not a job. And by this
   repo's own record a stage cannot be recorded on a live job until 0088 is applied; nothing here says it has been. So the tracker is
   in the live code and cannot appear until an assistant records a build as a job with its stages. The first report
   said "every job with a track wears one" and did not say that live has no such job. That was the miss.
   Corrected the same night: 0088 IS applied (Alfred's answer). The first job was opened on the live board and its first stage was
   refused, `APPROVAL_REQUIRED`: no direct ruling of his covers it, and none was cited falsely. See "The first stage is his approval"
   above for the gate and the fix. To catch one live: he opens AI Hub, Assistants, the Agents tab, the job under Waiting on You,
   types what he is approving and taps Approve. The line then reads "1 of 6" over the meter with "Building".
2. **The monthly review could not be found.** No screen calls it that. It is the month's report: menu, What HAiGEN Knows, Insights, then
   This Month ("December, So Far") or a closed month under Your Months ("November 2026"). The page's title is the month's name. A new
   closed month is also offered once on Full Day. Its tiles were restyled in ced6043 without being looked at; they were looked at on
   27 December at 430, light and dark, before and after, on a closed month in the demo. They are as the sweep asked, and the tiles were left alone.
   What changed: the menu's search now finds Insights by "monthly", "monthly review", "review" and "report" (`shell/Sidebar.tsx` `also`,
   `shell/form.test.tsx`). His searches found nothing because no line carried those words.

## Not built, and why

1. **Brain.** Its nine doors stand under an older rule in the code (one flat list) and tests pin "Explore". Left as it is.
2. **The flat lists** (Insights, What HAiGEN Knows, Decisions, Contacts, Appearance: "Readable, but nothing leads"), and **Learning Lab
   and the Tour** (identical rows). The finding names no lead to give them, and making one up would be a guess about his records.
3. **Setup Questions, which are answered.** Nine answers live in nine different stores. An "Answered" mark that is wrong is a false line
   on his screen, so it was not drawn from a guess.
4. **Health Insights' repeated "Correlation, Not Cause".** A law requires it on every insight card (`laws/laws.test.ts`), and the
   training pages are Duet's.
5. **Email's Waiting On rows** (titles that say an action, a red mark with no word). The action as the title is his own design of
   21 August ("reading four buttons replaces reading four emails"), and mail is Duet's.
6. **Duet's pages** (Coach and Client, workout history, a day's program).
7. **The empty New Chat page** needed nothing: it was built on 24 December (three whole questions just above the box).
8. From the earlier record (`VISUAL-UPGRADE-2026-12-26.md`), still true: no price or reset date is drawn because the app has no payment
   provider; no drop surface for any file; and the journal's section 48 could not be read from a code seat.
9. Noticed, not changed: What HAiGEN Knows says its numbers "Live in Settings Under Learning Lab". Settings became five pages the same
   day, so that sentence may be stale. It is another seat's page.

## Proof

- Tests: `today/oneOpen.test.ts`, `today/daySays.test.ts`, `today/briefing/push.test.tsx`, `life/tabs/AreasTab.test.tsx` (two added),
  `laws/strongHeads.test.ts`. Amended with his words: `laws/paletteRender.test.ts`.
- The evening's push: `laws/secondTier.test.ts`, `hub/stages.test.tsx` (four added), `core/recordSheet.test.tsx` (one added),
  `schedule/ScheduleCore.swipe.test.tsx` (one added), `laws/strongHeads.test.ts` (his three findings). Every changed page was looked at
  in Chromium at 430. The tracker was looked at in a bench of the real Hub section, because the demo build cannot reach the Hub's records.
- Walked in Chromium at 430 light and dark, at 320 dark, and at large text (type scale 1.3): Full Day, Needs You and Finances, nothing
  runs past the edge. Eighteen more pages looked at for the head alone.
- PRODUCT.md, DESIGN.md and SECURITY.md are not in the repo, so the diff was read against CLAUDE.md and his rulings in the code.
- Chromium is not his iPhone. Signed-in pages cannot be walked on live from a code seat.
