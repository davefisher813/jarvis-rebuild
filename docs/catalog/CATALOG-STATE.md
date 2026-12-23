# The catalog system, as built (22 December 2026)

**23 December 2026:** his picks are in the build, except the parts `PICK-LEDGER.md` names. Goals and Projects are plain lists, their coloured cards gone (D5 B). A line of his things is drawn on about 68 files.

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
| Lines in the app | 948 |
| Lead with an icon or a portrait (a check has its icon beside it) | 673 |
| Form fields | 72 |
| Buttons and choices | 76 |
| Labels with a value | 58 |
| Empty, loading and error lines | 50 |
| Shared shapes the others are drawn with | 16 |
| Dave's own earlier word (the day card, the Tracker's dot) | 3 |

Four kinds of screen keep their own head: writing screens, screens in use, pages other people see, error and admin screens.

## 5. What he sees

Design Picks (Schedule, or Settings, System) says In the App beside each choice he signed, or Signed, Not Built Yet when he signs a new one.

## Corrected here

- The count of 135 lines without an icon, reported 22 December, was too low: that check read one way of drawing a line. Read as code there were 246, then 32 more in other shapes. Most turned out to be buttons, labels and messages; the rest were his things, and the home day, Money accounts and Notes were among the ones it missed.
- A note row carries the note icon now. His ruling of 31 October (no mark on a note row) was about the area's capsule and is older than D5 B; the capsule is still on the section head only.

- The gate's first version waved through a line whose first part it did not recognise. A page planted before landing showed it. Turned round, it found 23 lines: Waiting mail and the Missed Reminders row had no icon and got one, the rest were buttons, messages and wrapped parts, now named.

## Alfred's live check, 22 December 2026 (build e745907)

Six misses the last report had called done. What was wrong, and why the gate passed it:

| Found live | Why it passed | Now |
| --- | --- | --- |
| System and other settings lines, no icon | The gate only read a settings line when it came from a list | Every kit line (`Row`, `Switch`, `Menu`, `DangerRow`) needs an icon |
| Design Picks' exceptions, no icon | They were named in the registry as facts | Each has its own icon; the names are gone |
| Email's sync warnings and review line, no icon | A note banner was not on the gate's list; the demo mail never draws one | On the list, with the connection banner and the problem row |
| Money's tagged tasks, a check and nothing else | A check counted as an icon | A check needs the thing's icon beside it, everywhere |
| The menu and every options sheet, no icon | Option rows were named as a shared shape | The option row's type requires an icon |
| Full Day on the old design | Named as not moved | The signed head and sentence, plain lines, small icons. The TV guide and its card are untouched and its hash did not change |

The named icons for lines about the app itself are `shared/lineIcons.tsx`. A notice's 30px colour tile is the 20px icon now. A long value beside an icon had squeezed System's Height Units to one letter a line; the label keeps its words now and the value wraps.

## What the gate cannot see

It reads code, not pixels. A line inside a frame it does not know (`ROW`, `ROW_TAG` in the tool) is still for the eye: a new shape goes on that list. On this date 32 pages were also opened in a browser and every drawn line measured for an icon at its left.

## Alfred's evening check, 22 December 2026 (build 118f1be)

| What was seen | Why the gate passed it | Now |
|---|---|---|
| Full Day listed as moved | It wears the signed head, so its exception was retired | Back in `NOT_MOVED` by name, first of five, with its icon. The page itself and the TV guide did not change |
| The Briefing in a grey box | The box was in `selection.css`; the gate reads code | No fill, no padding. Coming Up is a line with the event icon |
| Email's review line and "Didn't Refresh" in boxes | Same: the quiet note took the card's fill | A quiet note that leads with an icon is a line on the page. The amber connection rows are alarms and keep theirs |
| "All Tasks" and Schedule's links with no icon | A bare text button was not a line | Home's loose links are `HomeDoor` lines; Schedule's four `CoreDoor`s take a `mark` |

These are held in `laws/signedLook.test.ts`. That file's first law also has a minute on CI, where it ran out of the default five seconds.

Chat's box, the same evening ("Make it the same box as the talk bar, pinned at the bottom of the Chat screen"): ChatFlow draws it through a
portal into `#chat-dock-host`, a row of the shell's footer under the way home, so it cannot scroll away. It wears `.quietHome .compose`. Return
is a new line on a phone and the arrow sends; on a computer Enter sends. A paste turns every line-break mark (U+2028 and the rest) into a real
new line. A message's menu button has its own 44px beside the bubble. The talk bar itself did not change.
