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

- **Pages and sheets inside a place.** It measures the 53 places the map names. A task's sheet, a contact's page, the workout session,
  Compose, each Edit sheet: not walked. The older `tools/visual-audit.mjs` did walk them (106 screens, 42 sheets on 30 October), but it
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
