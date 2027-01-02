# Every route, in every state: what is rendered and what is not

10/10 item 22 (Astra): "Inventory loading, empty, error, offline, long-text and permission-denied variants for every route ... Compare
route inventory to rendered coverage on real phones at 390 x 844 and smaller, large text, VoiceOver and keyboard. No clipped action,
hidden last row, focus trap or color-only state. Common destinations reachable within two taps from their parent."

Written 24 December 2026. Rewritten 27 December 2026 for the standard audit sweep (Alfred's order of 26 December: Duet's 50, Dot's
state matrix). Rewrite it when the walk or its results change.

## The walk

`jarvis-app/tools/route-states.mjs`. It reads the route list from the running app's own sidebar (the one map: a page with no line there
cannot be reached), opens each one the way a thumb does (Menu, then the line: two taps, every route), and measures the page that opens.

| It looks for | Meaning |
|---|---|
| off-screen | a control painted past the side of the screen |
| cut-label | a button whose own words are cut, with no ellipsis rule |
| wide | the page scrolls sideways |
| last-row | the last thing on the page, brought into view, is still under something |
| focus-stuck | Tab stops moving |
| no-way-out | from a page, 80 Tabs never reach the bar's Menu or back |
| colour-only | one of a row of buttons looks different and tells a screen reader nothing |
| unnamed (27 Dec) | a control a screen reader cannot name: no words, no label, nothing it is labelled by |
| moves (27 Dec) | with Reduce Motion asked for, something on the page is still animating without end |
| light-in-dark (27 Dec) | in dark, a card or sheet is still painted a light colour |
| small-tap (27 Dec) | a control whose hit is under its rung on his ladder (Dave, 20 September 2026: chips 28, capsules 34, the rest 44), measured as the HIT, not the drawn box; a row that forwards its tap says so with `data-forwards` |
| dead-tap (27 Dec, later) | on the two 430 passes, a button, link or named control that draws nothing while it is pressed (`haigen-kit.css` rule 21). It is put in its pressed state and what is drawn is compared with before. Not asked: a control that is off, the frozen day card, a line being swiped |

Run it against a local server of the current tree:

```bash
BASE=http://localhost:4190 node tools/route-states.mjs
```

```bash
BASE=http://localhost:4183 SEEDED=1 node tools/route-states.mjs
```

```bash
PLANT=1 ONLY="^(Needs You|Schedule|Email)$" BASE=http://localhost:4183 SEEDED=1 node tools/route-states.mjs
```

The first is a fresh account (every empty state). The second is a server started with `DEMO=1` (full pages, long names). The third is
the planted case: four faults are put on each page (a nameless button, an endless animation, a white card, a 24 point button) and the
run fails unless each check catches its own. A walk that finds nothing proves nothing until it is shown to find something.

## The inventory: 53 routes

The sidebar's own lines with every fold open, plus the settings lines its search finds. The count moved from 54 with the seven-door
menu and the closed list of five (26 December 2026).

## The passes, and the result on 27 December 2026

| Pass | What it stands for | Seeded account | Fresh account |
|---|---|---|---|
| 430 x 932 | his phone | 53 renders, no findings | 53 renders, no findings |
| 430 x 932, dark | dark, and the light-in-dark check | 53, no findings | 53, no findings |
| 430 x 932, Reduce Motion | the phone asked to keep still | 53, no findings | 53, no findings |
| 932 x 430 | the phone turned on its side | 53, no findings | 53, no findings |
| 390 x 844 | a narrower phone | 53, no findings | 53, no findings |
| 375 x 667 | the smallest supported | 53, no findings | 53, no findings |
| 390 x 844, text at 1.4 | large text (the app's top step) | 53, no findings | 53, no findings |
| 390 x 844, offline | every route opened once, then the network taken away | 53, no findings | 53, no findings |

Seeded: 424 renders. Fresh: 424 renders. Ellipsis on purpose (a long title trimmed in a row) is counted apart and is not a finding:
26 seeded, 14 fresh. The planted case was caught on all 16 of its renders. The whole walk was run twice: once to find the faults, and
again on the tree that shipped, after the handover line was redrawn.

## What the 27 December run found, and what was done

1. **The reminder's tick took a 40 point tap, not 44** (Reminders, every row). Its bleed was measured from inside the box's border.
   Fixed in the stylesheet (`.cb::after`), which fixes every `.cb` in the app.
2. **Try Again under a failed read on Assistants was 40 tall.** A capsule that stands by itself takes the full tap now (`hub.css`).
3. **A folded section head on Full Day measured 29**, because the head's whole line takes the tap for its name and did not say so.
   It says so now (`today/oneOpen.ts`, `data-forwards`), which is the 30 October rule, not a new one.
4. One finding was the tool's own mistake and was fixed in the tool with its reason beside it: on the rotated pass a tick at the foot
   of a 430 point screen was called small because the point under it was off the glass.
5. A flat 44 for every control gave 103 findings and contradicted his ladder. The check was rewritten to his ladder before anything
   was called a fault. No control was resized to satisfy the first cut.

## What the first run found (24 December 2026), and what was done

1. **A sheet did not say it was a dialog.** 67 of 86 places that open a sheet gave it no role, so a screen reader read the sheet as more
   of the page and went on into the page under it. Fixed in one place for every sheet, the ones not written yet included
   (`src/shared/sheetDialog.ts`, started by the shell): role, modal, and the sheet's own title as its name.
2. **A picked chip only looked picked.** 39 chips showed a choice by fill alone. Each now carries `aria-pressed`.
3. **Today's bar on Health** was told apart only by its ink. It carries `aria-current="date"`.
4. Four findings were the tool's own mistakes and were fixed in the tool, each with its reason beside it: a time field takes several
   Tabs to cross, a control kept for screen readers and clipped to a point is not painted, text inside a collapsed section is not on the
   screen, and the talk bar's mic is filled because that is what it is.

## What the walk does not reach

Said plainly, because a walk that looks complete is worse than an obvious gap.

- **Pages and sheets inside a place: one step in since 2 January 2027** (`INSIDE=1`, below). Before that, and still for anything
  two steps in: it measures the places the map names. A task's sheet, a contact's page, the workout session,
  Compose, each Edit sheet: not walked by the plain run. The older `tools/visual-audit.mjs` did walk them (106 screens, 42 sheets on 30 October), but it
  finds its way by the tab bar, which is gone, so it can no longer run. Still owed: its measurements moved onto this walk, one level
  deeper. Sheets and flows that have their own browser walk: the conversation (`laws/journeys.test.ts`, eleven journeys), speech and
  problems (`tools/speech/*.mjs`), the day card (`laws/wholeDayRender.test.ts`), the top bar (`laws/topBarSharp.test.ts`).
- **Loading, a server error, a denied permission, signed out.** They cannot be produced from outside a local build with no server. They
  are held by tests that render them in jsdom, which has no layout: that proves the words and the state, not the geometry. Signed out
  (Welcome, Sign In, Terms, Privacy) was measured by hand at 430 and 1280 on 27 December; it is not in the walk.
- **The keyboard up.** Chromium has no iOS keyboard. `html.kb-up` is held by `laws/topBarSharp.test.ts` and `ChatFlow.typing.test.tsx`.
- **Cross-device edits, rapid taps.** Not a walk's job. A double tap is one message (`journeys`, NO DUPLICATE); two devices are not
  proven anywhere from here.
- **Contrast.** The dark pass checks that nothing light is left behind, not that every pair reads. Contrast is held by
  `laws/warmPalette` and `tools/verify-contrast-mode.mjs`.
- **Real phones, VoiceOver, a hardware keyboard.** Not done and cannot be from here. `unnamed` proves a control HAS a name, not that
  VoiceOver reads the page in a sane order. Chromium on Linux draws a wider fallback font than his iPhone, so a label that fits here
  fits there; the reverse is not promised. Tab order here is Chromium's.
- **320 wide.** Not a supported width (Dave, 20 September 2026).

## One step in (`INSIDE=1`, 2 January 2027)

With `INSIDE=1` the walk, on every place, presses up to `INSIDE_MAX` (10) of the things on it that open something, one at a time, and
runs the same twelve checks on what opened: a sheet, or the page behind a line. It picks one of each kind of control (by its tag and
first two classes), so a list of forty tasks is one press, not forty.

- **It never presses what leaves the app or starts something outside it:** the microphone, an upload, share, export, download, copy,
  print, install, connect, import, sign in or out, a passkey. Nothing in the top bar, the menu, the chat box or a toast is pressed.
- **A check on a sheet measures the sheet.** `small-tap` looks only inside the layer that is open; a control inside a fold that is shut
  (`<details>`) is not on the screen. A removal in the key's red (Delete, Remove) is a kind of action, not a state shown by colour.
- **After a place's presses the account is put back** (the phone's stores cleared, the app opened again). A press can start something
  that stays: a workout begun left a page with no menu, and the first full run lost every place after Training to it.
- **Its planted case goes inside the open layer** (`PLANT=1 INSIDE=1`): a 24 point button, and every sheet and inner page must report
  it. The first planted run caught 9 of 12 because the plant was put on the page under the sheet, where the check rightly does not
  look. 12 of 12 since.
- **What it reached on 2 January 2027, 430 wide:** a full account, light and dark, 61 sheets and 34 pages each; an empty account, light,
  34 sheets and 25 pages. No findings on the tree that shipped.
- **What it still does not reach:** the second page in, the eleventh kind of control on a page, a sheet three steps in, and the
  conversation's own cards. A sheet opened from a sheet and three more passes were reached the night after: see "Two steps in" below.

What the first inside run found in the app, and what was done:

| Where | What | Done |
| --- | --- | --- |
| The Planner, a line that overlaps another | The "Overlaps" capsule took a tap 29 tall | 33, the most a control inside a line that is itself a button may reach (`laws.test.ts`, "a row that is a button keeps its area"); it is measured on that rung now, with the two beside it |
| The Planner | Day, Week, Month: the picked one was said by its fill alone | `aria-pressed` on the picked one |
| A goal's sheet, Areas; a project's page, Area and Goal | Only the word at the right (11 by 7 when it says None) took the tap | The whole line takes it (`forwardTo`, `fieldDoor`) |
| Reminders, with a filter on | "All Reminders" stood on the screen's edge, not the margin | On the margin (22), as the line under the list is |

## Where each state is held when the walk cannot reach it

A count of tests whose own names say the state, by part of the app. It is an index to go and read, not a proof of coverage: a name
match is not a check of every route, and loading is close to unnamed everywhere because pages draw from the phone's own copy first.

| Part | Loading | Empty | Error or refused | Offline | Long text |
|---|---|---|---|---|---|
| Needs You and the day (`today`) | 0 | 104 | 38 | 3 | 21 |
| Conversation (`chat`) | 0 | 107 | 93 | 5 | 21 |
| Assistants and the Room (`hub`) | 0 | 32 | 13 | 5 | 1 |
| Schedule | 0 | 89 | 30 | 3 | 30 |
| Email (`messages`, `email`) | 1 | 345 | 196 | 31 | 54 |
| Money | 0 | 64 | 31 | 1 | 6 |
| Notes | 0 | 38 | 21 | 4 | 14 |
| Contacts (`people`) | 0 | 42 | 13 | 0 | 4 |
| Training (`gym`, `health`) | 5 | 230 | 57 | 5 | 18 |
| Settings | 0 | 42 | 33 | 2 | 9 |
| Brain | 0 | 58 | 18 | 0 | 15 |

The thin cells are the honest ones: offline for Contacts and Brain, and loading nearly everywhere, have no test that says so by name.


## Two steps in, and three more sizes (`INSIDE=2`, 2 January 2027, Round 6)

- **Three more passes, one step in, on the tree that held the chat seat's round as well:** the smallest phone (375 by 667), large text
  (390, type at 1.4) and the phone on its side (932 by 430). 63 sheets and 36 pages each. Two findings, below.
- **`INSIDE=2` goes one step more.** Where a press opened a sheet, up to `DEEP_MAX` (4) controls IN that sheet are pressed, one of each
  kind, and a sheet that opens over it is measured by the same checks: Edit on a task, an event and a bill, Mark Paid, a delete's
  question, Snooze, a tool's switch, Add Task from an area's "Add to". A press that shuts the sheet, ticks or picks opens nothing and
  is not counted; Cancel, Done, Close, Save and Back are never pressed, and neither is anything that leaves the app.
- **What it reached at 430, a full account, light:** 61 sheets and 32 pages one step in, 33 sheets two steps in. No findings.
  Planted (`PLANT=1 INSIDE=2`, three places): caught on 21 of 21 renders, the ones two steps in among them.
- **A notice from the press before is let go first.** A toast that leaves by itself is waited out (7 s at most) before the next press;
  one that stays, a failure, is still there and is measured. The rotated pass had read "HAiGEN Will Remember That", raised by one
  press, as standing on the next press's sheet.
- **Still not reached:** two steps in at any size but 430 light, a page opened from a sheet, a third step, the conversation's cards.

| Where | What | Done |
| --- | --- | --- |
| The Planner's day, large text (and 390, 375 at ordinary text) | An event beside both "Booked" and the "Overlaps" capsule lost its name: at large text it was 0 points wide and the words were gone; at 390 and 375 it was squeezed to 66 and 51 points and cut at two lines | The line wraps: the name keeps at least five letters' width, or the marks go under it (`styles/ruled.css`). At 430 and on its side nothing moved, measured row by row. The frozen guide's rows are left out of the rule |
| What HAiGEN Knows, on its side | A row read as under a toast | The walk's own fault (above); nothing in the app changed |

## Two steps in at every size but offline (2 January 2027, Round 7)

`INSIDE=2`, full account, 180 renders a pass (61 sheets and 32 pages one step in, 33 sheets two steps in):

| Pass | Result |
|---|---|
| 430 light | no findings (Round 6) |
| 390 large text | no findings |
| 430 dark | no findings |
| 375 by 667 | one: the Planner's Earlier line, `colour-only` |
| 932 by 430 rotated | the same one |

The one finding was half the walk's and half the app's. The line folds the blocks behind him and carries `aria-expanded`; shut, that reads "collapsed", so it says what it is and the check was wrong to want more. `colour-only` now takes any line that carries `aria-expanded` as said: it is for the picked one of a row, not for a line that folds. The app's half: the line's name was "Earlier3 Blocks", one word to a screen reader. It is "Earlier, 3 Blocks" now, by a label on the line: the words on the screen are untouched, so nothing moved, and LAW 17, which holds those words to the letter, stands as it was. It only shows once part of the day is behind him, which is why walks run in the small hours never met it. After both: the Planner walked again at 375 and rotated, no findings; planted fault caught on 5 of 5.

Still not walked: two steps in offline and with Reduce Motion, a page opened from a sheet, a third step, the conversation's cards.

