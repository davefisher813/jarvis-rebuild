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
   push. Three are moving."). Needs a Push says why. Moving names the next step, shows n of m, and the line under it is how far along it
   is. Holding Steady is one sentence whose names open their records. It stays a section of Needs You, it holds no task, and it asks for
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

## Not built, and why

1. **The team's next tier of findings** (System and Backup, Schedule, Brain, Learning Lab, Communications, Notes, the flat lists, New Note,
   Health Insights, Start, Monthly review, Decision, Event, Project, Goal, Contact, Tracker). P1 wrote down what is wrong on each and drew
   nothing for them, so there is no pick to build. Each got the strong heads; none was rebuilt.
2. **Page names that do not match the menu** (All Areas opens Life, Communications opens Email, System and Backup opens System, Training
   Settings opens Training, You opens Account). P1 left it to be settled with the seat that owns the menu. Not changed.
3. **The build progress tracker** he asked for in the Room on 26 December ("We should make it so users automatically get progress trackers
   for builds"). It is a feature with a server record, not a look. Not started.
4. **The empty New Chat page** (Duet's item 10), left with Alfred by Duet.
5. From the earlier record (`VISUAL-UPGRADE-2026-12-26.md`), still true: no price or reset date is drawn because the app has no payment
   provider; no drop surface for any file; and the journal's section 48 could not be read from a code seat.

## Proof

- Tests: `today/oneOpen.test.ts`, `today/daySays.test.ts`, `today/briefing/push.test.tsx`, `life/tabs/AreasTab.test.tsx` (two added),
  `laws/strongHeads.test.ts`. Amended with his words: `laws/paletteRender.test.ts`.
- Walked in Chromium at 430 light and dark, at 320 dark, and at large text (type scale 1.3): Full Day, Needs You and Finances, nothing
  runs past the edge. Eighteen more pages looked at for the head alone.
- PRODUCT.md, DESIGN.md and SECURITY.md are not in the repo, so the diff was read against CLAUDE.md and his rulings in the code.
- Chromium is not his iPhone. Signed-in pages cannot be walked on live from a code seat.
