# P1 report: the hierarchy sweep, the five audit items, Events A or B (26 December 2026)

Live build: `109490f`, on main, checked on the live site at 430 wide (opens, no error, no sideways scroll). The full suite passed on that exact
commit before it went out: 15,807 passed, 5 skipped, none failed, and the build passed.

PRODUCT.md, DESIGN.md and SECURITY.md are named in the orders. **They do not exist** in this repo, its history, or the Drive folders. The
self-review was against `CLAUDE.md`, the visual catalog gate and Dave's signed rulings.

## 1. The sweep

Filed: `docs/catalog/hierarchy-sweep-2026-12-26/README.md`, page by page, with 34 pictures of the problem pages and 80 direction renders.
Side-by-side sheets are in Drive, HAiGEN Designs, "Page Directions, 26 December 2026 (sectioning and hierarchy)".

- **Covered:** 51 pages (every line in the menu), light and dark, each read to its end. 156 screens counting what opens one tap in; 36 of the
  deeper ones read by eye, the rest captured and measured.
- **Worst offenders:** Full Day, Needs You and The Briefing, Health, All Areas, every area page (Work, Family), Finances. Next tier: System and
  Backup, Schedule, Brain, Learning Lab, Tour, Setup Questions, Notes.
- **Why it reads as one list:** section heads are large but thin, one row shape serves everything, the icon repeats inside a section, nothing
  leads, and doors are dressed as records.
- **Directions:** three ways, each drawn on the same five pages with the app's own records: 1 Strong Heads, 2 The Head Says It, 3 Open One at a
  Time. P1's pick is 1 for the app, 3 for Full Day. Nothing changes live until Dave picks.
- **Fixed now, live:** the last boxes and coloured tiles on the goal, project and Areas pages. They broke a rule he had already made, so they
  needed no pick.
- **Not covered:** The Room and Assistants (empty without an account), a live workout (Duet's), large text, his real records, his iPhone.

## 2. The five audit items

| | Item | State |
| --- | --- | --- |
| 1 | The brain denying the team | **Live.** It knows the team since `a5e5389` (24 December). Since `109490f` it also answers to Jarvis, and "a team meeting" is no longer read as his agents |
| 2 | The ping, agents woken | **Proven live for Claude's door. Tyrion's is blocked. Alfred has no door** |
| 3 | Automatic intake | **Live and proven** |
| 4 | Chat box leftovers | **One closed as far as it can be, one needs his phone** |
| 5 | Click timings | **Done on the live build's code, not on the live site** |

**1. The brain.** `chat/team.ts` reads who his agents are from the server before anything else reads the line, and Tyrion is known as Dot's
name. The app is still called HAiGEN, by his own word; Jarvis is the name it answers to. 85 tests.

**2. The wake.** Dave's own Room message, 26 December 02:02:38 UTC, with nobody holding the Room open, on build `a5e5389`: the knock went out
28 s later and was accepted, the on-call session started in the same second, and its answer was in the Room 49.6 s after his message. The
first 20 s are the wait on purpose. Record: `PING-STATE.md`, "The wake, proven and where it can still fail".

- It failed once, 25 December 22:41 UTC: the session it started died because Dave's Claude plan was out of usage. The knock still said accepted.
- **Tyrion cannot be woken.** No mail sender is set (`JARVIS_WAKE_EMAIL_KEY`, `_FROM`, `_TO`), and Dot's side needs Dave's own yes; the request
  card is on his phone. PRs 220 and 221 are Tyrion's and unreviewed.
- **Alfred has no wake door at all.**

**3. The intake.** P1's check-in at 02:01 UTC led with it: four blocks read (1 now, 11 late or due, 12 idle, 1 waiting on him), raised to Dave
as one Room message. At 02:42 it read again: everything settled but eight undated tasks untouched for 73 to 113 days.

**4. The chat box.**

- *The exit to the Home Screen.* **The cause of that night's exit is still not known.** Seven days of server errors hold no crash that fits. The
  one real way the app threw him out mid-sentence (an update reloading the page) is fixed and live. And the next exit will explain itself: the
  phone now keeps one line per start, why it started and how the one before ended. Settings, System, Advanced, This Device, "Last Start".
- *The keyboard and ghosting.* **Not confirmed on his iPhone.** No seat can do that; every run here is Chromium, where typing moves nothing. It
  needs two minutes of him typing in the app.

**5. Click timings.** `CLICK-TIMINGS-2026-12-26.md`: all 51 pages. At full speed the middle page shows in 7 ms and the slowest in 45. Held to a
quarter of the speed, the middle page shows in 37 ms and the slowest, Full Day, in 193. **Not the live site:** it is behind sign-in and there is
no test account. Same build, demo records, Chromium.

## 3. Events A or B

Filed: `docs/catalog/events-a-b-2026-12-26/` (16 renders and a README), and in Drive, HAiGEN Designs, "Events A or B, 26 December 2026".

- **A:** the area as a small dot and name under the title. **B:** a coloured bar and the area's name above the title.
- **B is what is live now** (Duet built it on 24 December).
- The record says Dave was shown both and said "You decide". The order says the pictures never reached him. This seat cannot tell which is right.
- P1's pick is B. Going back to A is one small change.

## Still open

- **The main lock is not on.** GitHub refuses it from this seat. Alfred has the command.
- A test account, for anything measured behind sign-in.
- The name mismatches between the menu and five pages: the menu is Duet's.
- The speech order (25 December, 9:50 PM) is being built now and is not part of this report.

Catalog: checked. The three fixed pages were looked at in light and dark at 430 after the change; no drift found.
