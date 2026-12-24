# 10/10, Group 06 Report: onboarding, recovery and daily usefulness

24 December 2026. Astra's items 28 to 31, the last group. Owner: P1. Environment: the real app built from this tree, Chromium at 390
wide, a fresh account with no AI key; plus the unit and law suites. Not his iPhone, not the live server.

## What was built

**28, first win.** A new account opens on one line: "Tell me one thing you don't want to forget." He types it, approves once, and
the next line says where it went, how to fix it and how to find it again. That line is said once, ever. Run by hand: "Call the dentist
Friday", Approve, "Saved: Call the Dentist", then "What's due Friday?" answered "Friday, Dec 25 · 1 Task Due", then "change it to
Call the orthodontist" answered "Fixed". Four taps from sign-in to the first save. Before this, "What's due Friday?" with the AI off
answered that it needed the AI.

**29, two accounts.** An audit of every key the app keeps on the phone found real leaks. The worst: mail held in the outbox would
have been sent from the next account's own mailbox, and queued workouts and health logs saved into its history. Twenty-one form
drafts showed the last person's unsaved words. All fixed, nothing deleted: the last account's things are set aside under its name
and come back when it does. A signed-out phone gets no pings. A restore no longer brings back what he deleted.

**30, a release that proves itself.** Eight recorded journeys walk the real app on every change. Their first run found a real
duplicate: a double tap on Send sent the message and then tapped the microphone that takes the arrow's place. Fixed. A planted
regression failed four of eight journeys and stopped the run. A stop switch on the deploy now refuses every assistant method that
starts a change, with reading, the Room and questions left on.

**31, the 14-day test.** Not started. It is his real days on the live app. The protocol is written, with raw counts only.

## Evidence

| Check | Result |
| --- | --- |
| Recorded journeys, real app at 390 | 8 of 8 pass |
| Planted regression (mic beat set to zero) | 4 of 8 fail, exit 1; restored |
| Gateway and API suites with the stop switch | 60 files, 863 tests pass |
| Stop switch law | every one of the gateway's methods classified, none on both sides |
| Two accounts on one phone | 4 tests; the roster of 28 keys and families, planted for A, none readable by B, all back for A |
| Restore | 3 new tests; 34 pass in backup |
| Full suite and build on the shipping commit | see the Room post for the counts |

## Where his record won

- Nothing is stacked on the conversation, so her offer is the conversation's own first line, for a new account only.
- One place for sources, scope and retention is the settings shape that waits on his sign-off. No live settings page was replaced.
- The scorecard is internal and on no screen. No score was invented.

## Not done

- Ten real new people, a real phone declining the microphone, and "return tomorrow" on a real account were not run.
- Two real accounts on two real phones against the live server were not run. Needs two controlled test accounts.
- A note or health log deleted after a backup still comes back on a restore.
- The journeys run without a model. Production journeys need test accounts.
- Nothing mechanical blocks a push to main on a red run. A required check on main would.
- The stop switch needs a redeploy to take effect.
- The 14-day test waits on 0091, 0092 and 0093 live, then his word.

## Waiting on Alfred

Two controlled test accounts. A required status check on main, if he wants the lock. `HAIGEN_WRITES_STOPPED` is his to set when a
release needs stopping. The migrations already listed (0089 to 0096).

## The one call that is Dave's

When the 14-day test starts. It cannot start before the pings and the intake are live.

Catalog: checked. One new line in the thread (the first ask) and one new status phrase on Backup; no drift found.
