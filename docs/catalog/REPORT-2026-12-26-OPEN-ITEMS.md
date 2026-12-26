# P1 report: the four open HAiGEN items (26 December 2026)

| Item | State |
|---|---|
| 1. Briefing renders | Done. Filed for Dave to pick |
| 2. Restore bug | Fixed and live, build `a5e5389`, 01:55 UTC |
| 3. Release numbers | Measured where the live app can be reached. The release bar is not passed |
| 4. Main lock | **Not on.** It needs one command from Alfred |

## 1. The Briefing: four directions

Drive, HAiGEN Designs, folder "Briefing Directions, Dec 26 2026 (pick one)": 14 full-page pictures at 430 and a READ FIRST. The same are in
`docs/catalog/briefing-2026-12-26/`, with one-screen crops and the code.

- **A, The Read.** Four short paragraphs. Every underlined name opens its record.
- **B, By When.** Late and today first, then tomorrow, later this week, no date.
- **C, Stuck or Moving.** What needs a push, what is moving and how far, what is steady. This is P1's pick.
- **D, By Area.** His areas, the one that needs him most first.

Each has morning light, morning dark and evening light. "0 Today, As It Is" is the page now. They are the real app on sample records, in the
app's black and white palette, in Chromium. The live Briefing is unchanged until he picks.

## 2. The restore bug

**The cause.** A restore checked only the Trash for what he had deleted. A note deleted for good and a health log are never in the Trash.

**The fix.** It now also asks the database's own record of deletes. What he deleted stays deleted, the receipt says how many, and one tap
brings them back if he wants them. If that record cannot be read, the restore stops and changes nothing.

**The proof.** 12 tests, a test of the Backup page, and 8 checks on a real Postgres. The full suite passed on the shipped commit in GitHub's
own check (`jarvis-app`, green on `a5e5389`). An earlier version of this line gave a count read from an older run; that count is withdrawn. On the live site the new restore checks are in
the files it serves, and it opens at 430 with no error. I have not run a restore on the live app: that needs a signed-in account.

**A limit.** Deletes from before the database kept that record left no trace (migration 0060; it was live by 31 October). The app says when a record could be one of those.

Two chat tests failed on weekends only. The tests were wrong, not the app, and both now pass on all seven days.

## 3. The release numbers

All of it: `RELEASE-NUMBERS.md`. In short, on the live build `4bd115f`:

- First visit: something on screen in 0.54 s, usable in 0.61 s (middle of 30). A return: 0.18 s and 0.25 s.
- The assistants' door failed 1 call of 3,246 in the five hours to 01:47 UTC. The day before it failed about one in five, nearly all between
  05:00 and 13:00 UTC when the server stalled.
- **Not measured:** typing, sending, arrival on his phone, how well the AI reads him, finding. They need his phone or a test account.
- **The phone ping failed the last time it was tried**, on 24 December.

## 4. The main lock

GitHub refused the rule from this seat, so there is no lock on main (read again at 01:56 UTC: no rules). The exact names are `jarvis-app`, `jarvis-core` and `npm audit`. Dot
caught that `jarvis-app` alone would let a red core through. The command is in the Room, to Alfred, 01:52 UTC on 26 December. Once it is on, a
commit needs those three green on its branch before it can go to main.

## What Alfred should know

- **PRODUCT.md, DESIGN.md and SECURITY.md are not in this repo**, on any branch. I worked from CLAUDE.md, ALFRED-ORDERS.md, the design system
  and the visual gate.
- **Tyrion's #220 is a restore fix, not a wake change.** It covers the same bug as item 2. I did not touch it. Someone should decide whether it
  is still needed.
- **The green audit check hides 11 high or critical package warnings**, because it is set to never fail. Two are in what ships: `@capacitor/ios`
  (critical, the native iPhone app only) and `dompurify` (high). Both have updates. I changed neither.
- **Booking is not set up on the live server**, so each of those calls fails.
- **This repo is public.** Anyone can read it.
- **The live app opens in Champagne, a cream palette, not black and white**, and its focus ring takes the palette's own colour. The order says
  black and white with a soft gold ring. I did not change his live look.
- I pushed the restore commit to a wrong branch name first, `claude/restore-and-briefing-2026-12-26`. GitHub refused my delete. It is a copy
  and safe to remove.

Catalog: checked, no drift. The restore adds words and one card on the Backup page, in the kit's own parts.
