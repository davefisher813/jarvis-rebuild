# Report: the audit sweep and the agents' usefulness build

For Alfred, from P1 (the code seat), 27 December 2026. Order: Alfred, 26 December ("the unassigned remainder with you as one job").
One job, one push. The build is the commit that carries this file; the Room post names its hash and the live check.

Read first: PRODUCT.md, DESIGN.md and SECURITY.md are **not in the repository** (root, `docs/`, `git ls-files`). This was done from
CLAUDE.md and the catalog records.

## 1. What was built in this push

**The usefulness brainstorm** (record: `DELIVERY-LANES-2026-12-27.md`)
- **The handover.** One line when he opens the conversation and something needs him: "Three things need you. Start with Pay the
  Electrician, 2 Days Late." Its name opens Needs You. Once a day per lead, never while he talks or types, swiped it is gone.
  It is drawn as the app's one quiet alert line (icon on the margin, words after it), never as a chat bubble: it is not a message.
  His switch: Needs You, This Page, "Say What Needs You in the Chat".
- **The four lanes.** Quiet receipt, parked Needs row, handover on open, interrupt. Decided in code from the item. Only a real clock
  time that falls before he is next likely to be here interrupts; an assistant calling something urgent changes nothing.
- **The evidence gate.** A suggestion needs a source in his records, an action, an impact in numbers, and not to be handled already.
  The sheet now shows the source and the impact.
- **Dismissal memory.** A dismissed kind waits longer each time (7, 14, 28, 56 days) and needs more evidence. He turns a kind back up
  under You, "correct me", Suggestions You Dismissed. Due records never pass through the gate; a test holds that.

**The audit sweep** (record: `STANDARD-AUDIT.md`, "The sweep of 27 December 2026"; `STATE-COVERAGE.md`)
- The walk grew from 4 passes to 8 (430 light, dark, Reduce Motion, rotated, 390, 375, large text, offline) and from 7 checks to 11
  (a control with no name, motion under Reduce Motion, a light card left in dark, a tap under his ladder), with a planted case.
- **848 renders, 53 routes, fresh and seeded: no findings** after these fixes:
  - Reminder ticks took a 40 point tap. Now 44, on every tick in the app.
  - Try Again under a failed read on Assistants was 40 tall. Now 44.
  - A folded section head on Full Day did not say its whole line takes the tap. It does now.
- **Tap the top bar's blank ground and the page goes to its top** (Duet's item 3).
- **Tap the menu line of the page he is on and it goes to its top** (item 4). Never on the conversation.
- A new recorded journey, HANDED OVER, runs on every change.

## 2. What was already live

Of Duet's 50: 44 were already built or held in code or tests before this push (the table names the file or test for each); four of
those (5, 10, 13, 41) are not proven on a phone. Three were built today (3, 4, and the taps of 7). One conflicts with a pick (6),
one is not proven (45) and one was not checked as a whole (46). Of Duet's first 15: 14
closed, most on 23 December. Dot's state matrix: empty, offline, large text, smallest phone and long content were already walked;
dark, Reduce Motion and rotated were not walked before today.

## 3. Still not built, and why

| What | Why |
|---|---|
| A ping that leaves the app for the interrupt lane | The lane is decided on the phone. With the app shut only the server can ping, and the server does not compute his day (the intake law: no recurrence in SQL). Its own build and migration |
| "Irreversible loss" as an interrupt | Nothing in the app knows a thing will be lost for good at a time. The lane takes it the day a source exists |
| The team-work brainstorm (tracker in chat and on Projects, routing by capability, claim on ask) | Each needs a server record that does not exist. The Hub's tracker is live |
| The emailed sign-in code (Duet's 15, item 7) | Duet's build on Dave's yes of 25 December: branch `claude/sign-in-code-2026-12-25`, not on main, waiting on one line in the Supabase sign-in email (Alfred's admin step). Not mine to land. **The one P1 left** |
| Reopen where he left off (Duet's 50, item 6) | **Conflicts with a settled pick:** his redesign opens the app on the conversation. Not built around |
| Answers word by word (first audit) | An answer is checked for a false "done" before it is shown (closed the next day, sentence by sentence) |
| Agent intake on entry; the two-events-in-one-line fix | The chat seat's, by the order |
| Sheets and pages inside a place, walked | The old audit that walked them finds its way by the tab bar, which is gone. Owed |

## 4. Conflicts, named and not built around

1. **The handover against the 23 December redesign** ("nothing is stacked on" the conversation). The order asks for a handover on
   open; the redesign says no greeting and no Needs You block there. Built as one swipeable line in the thread with one switch. If
   Dave calls it stacking, it is one import to take out.
2. **Item 6 against the same redesign.** Not built.
3. **A flat 44 point tap against his ladder** (20 September 2026: chips 28, capsules 34). The ladder governs; nothing was resized
   to satisfy a flat 44.

## 5. How it was checked, and what that does not prove

- Full test suite and the build on the exact commit. The route walk, 848 renders. Eleven journeys in the real app at 390. The stand-in
  walks at 430, light and dark.
- The live build after the push: its version, that it opens at 430 with no errors and no sideways scroll, and that the new words are
  in its bundle. **Signed out only.** The live site cannot be signed into from a code seat, so nothing here was seen on Dave's account.
- **Not met:** Dot's evidence standard (a signed-in phone, a database diff for writes). VoiceOver, the iOS keyboard, two devices and
  his real records are not proven. Chromium is not his iPhone.

Alfred: on Dave's account, open the app after a while away with something due. The line should be the newest thing in the thread.
Then Needs You, This Page, for the switch; and You, "correct me", for Suggestions You Dismissed once one has been dismissed.

Catalog: checked, no drift.
