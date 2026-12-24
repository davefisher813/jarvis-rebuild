# Every route, in every state: what is rendered and what is not

10/10 item 22 (Astra): "Inventory loading, empty, error, offline, long-text and permission-denied variants for every route ... Compare
route inventory to rendered coverage on real phones at 390 x 844 and smaller, large text, VoiceOver and keyboard. No clipped action,
hidden last row, focus trap or color-only state. Common destinations reachable within two taps from their parent."

Written 24 December 2026. Rewrite it when the walk or its results change.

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

Run it against a local server of the current tree:

```bash
BASE=http://localhost:4190 node tools/route-states.mjs
```

```bash
BASE=http://localhost:4183 SEEDED=1 node tools/route-states.mjs
```

The first is a fresh account (every empty state). The second is a server started with `DEMO=1` (full pages, long names).

## The inventory: 54 routes

Main Conversation, New Chat, Needs You, Full Day and Tasks, Schedule, Email, Money, Reminders, Training, Brain, Assistants, The Room,
Quick Capture, the five areas, All Areas, Goals, Projects, Waiting On, Notes, Contacts, Decisions, What HAiGEN Knows, Your Routine,
Your Month, Philosophy, Your Writing, Values, Arrange Needs You, AI Permissions, the nineteen Settings lines (Account to About),
Arrange the Sidebar, You.

## The passes, and the result on 24 December 2026

| Pass | What it stands for | Seeded account | Fresh account |
|---|---|---|---|
| 390 x 844 | his phone's width | 54 renders, no findings | 54 renders, no findings |
| 375 x 667 | "and smaller" | 54 renders, no findings | 54 renders, no findings |
| 390 x 844, text at 1.4 | large text (the app's top step) | 54 renders, no findings | 54 renders, no findings |
| 390 x 844, offline | every route opened once, then the network taken away | 54 renders, no findings | 54 renders, no findings |

Seeded: 216 renders. Fresh: 216 renders. Ellipsis on purpose (a long title trimmed in a row) is counted apart and is not a finding.

## What the first run found, and what was done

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

- **Pages and sheets inside a place.** It measures the 54 places the map names. A task's sheet, a contact's page, the workout session,
  Compose, each Edit sheet: not walked. The older `tools/visual-audit.mjs` did walk them (106 screens, 42 sheets on 30 October), but it
  finds its way by the tab bar, which is gone, so it can no longer run. Owed: its measurements moved onto this walk, one level deeper.
- **Loading, a server error, a denied permission.** They cannot be produced from outside a local build with no server. They are held
  by tests that render them in jsdom, which has no layout: that proves the words and the state, not the geometry.
- **Dark.** The walk runs the default look. Light and dark differ in colour only by law; contrast is held by `laws/warmPalette` and
  `tools/verify-contrast-mode.mjs`, not by this walk.
- **Real phones, VoiceOver, a hardware keyboard.** Not done and cannot be from here. Chromium on Linux draws a wider fallback font than
  his iPhone, so a label that fits here fits there; the reverse is not promised. Tab order here is Chromium's.
- **320 wide.** Not a supported width (Dave, 20 September 2026).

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
