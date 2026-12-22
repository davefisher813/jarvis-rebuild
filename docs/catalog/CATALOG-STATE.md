# The catalog system, as built (22 December 2026)

Dave signed three design picks in the app. This is how the app is held to them. Numbers come from `node tools/catalog-gate.mjs --report` (in `jarvis-app`), counted from the code on this date.

## 1. The orders

`jarvis-app/src/core/orders.ts`: his three direct rulings, copied from the live record exactly (id, words, time, what he was looking at).

| Pick | He signed | Ruling |
| --- | --- | --- |
| The Page Head | A, Large Name and a Sentence | `37053aa7` |
| The Section Head | A, Large Words | `99761d55` |
| The Line | B, Line With a Small Icon | `f8801e5b` |

## 2. The kit

`core/CorePage.tsx` reads its look from the orders (`LOOK_NOW`). It has no setting of its own. `shared/anatomy.tsx` holds the one set of small icons (`KindGlyph`, `RowMark`, `kindOf`).

## 3. The gate

`jarvis-app/tools/catalog-gate.mjs` reads every component as code and refuses:

- a screen that opens without its name large and one sentence, screen by screen, not file by file
- a section in small capitals, with its own look, or drawn outside the kit
- a line with no icon for its kind, and only a known icon, check or portrait counts: a shape it has never seen is refused
- a kit that does not match the orders, an order with no whole ruling, and a reason in the registry whose line is gone

It runs first in `npm run build`, so a page off the picks cannot deploy, and in `laws/signedLook.test.ts` with pages planted against each pick.

## 4. The reasons

`core/exceptions.ts` names every line and label that does not wear a pick, one by one, with why.

| | Count |
| --- | --- |
| Lines in the app | 804 |
| Lead with an icon, a check or a portrait | 502 |
| Settings and form fields | 83 |
| Buttons and choices | 78 |
| Labels with a value | 67 |
| Empty, loading and error lines | 50 |
| Shared shapes the others are drawn with | 19 |
| Dave's own earlier word (Full Day, the day card, the Tracker's dot) | 5 |

Five kinds of screen keep their own head: Full Day, writing screens, screens in use, pages other people see, error and admin screens.

## 5. What he sees

Design Picks (Schedule, or Settings, System) says In the App beside each choice he signed, or Signed, Not Built Yet when he signs a new one.

## Corrected here

- The count of 135 lines without an icon, reported 22 December, was too low: that check read one way of drawing a line. Read as code there were 246, then 32 more in other shapes. Most turned out to be buttons, labels and messages; the rest were his things, and the home day, Money accounts and Notes were among the ones it missed.
- A note row carries the note icon now. His ruling of 31 October (no mark on a note row) was about the area's capsule and is older than D5 B; the capsule is still on the section head only.

- The gate's first version waved through a line whose first part it did not recognise. A page planted before landing showed it. Turned round, it found 23 lines: Waiting mail and the Missed Reminders row had no icon and got one, the rest were buttons, messages and wrapped parts, now named.

## What the gate cannot see

It reads code, not pixels. A line inside a frame it does not know (`ROW`, `ROW_TAG` in the tool) is still for the eye: a new shape goes on that list. On this date 32 pages were also opened in a browser and every drawn line measured for an icon at its left.
