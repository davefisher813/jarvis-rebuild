> **18 December 2026 · Current authority** [Dave’s ruling](HAiGEN-Approval-Ruling.md) supersedes the earlier G3 hold, private note permission and direct shortcut guidance below. Use [the revised selections](HAiGEN-Dave-Selections.md). The earlier report follows for traceability.

# HAiGEN P1 build state

Branch: `claude/wonderful-mendel-kvxp7e`. Spec: `docs/catalog/HAiGEN-build-ready-catalog.md` (Revision 3 over the preserved Revision 2).
This file is the resume point. Update it in the same commit as every step.

## 2026-12-18 • Current resume point

Dave picked B in all eight AI groups. HAiGEN-AI-picks.json resolves all 35 product settings. Read HAiGEN-Execution-Report.md for implemented behavior and the remaining build. The earlier AI plan is historical wherever a selection now settles a question. The approval amendment is still held in HAiGEN-Approval-Ruling.md. Private writes still require taps. Do not enable provider autonomy.

## 2026-12-18 • AI core handoff from 9418be9

Work branch `astra/haigen-core-9418be9`. Read Revision 3 and AI-CORE-PLAN.md first. The Stack in today/TodayPage.tsx and all twelve rulings stand. Earlier screen sequencing below is historical.

Step 1 runs in ChatFlow with the existing chat_tools_v1 flag enabled. Speak or type “Add a task to my inbox to call Henry”, send, review and approve. “What did you handle today?” reads recent structured tool card outcomes from this user’s retained chat. The toast can reverse the action. Tests use simulated recording and transcription. A complete phone check and full branch CI remain with Alfred.

Next build common authority and durable operation records before delegating writes. Preserve the required approval tap pending Dave’s ruling on eligible actions. The current receipt and change are separate writes. Clear Chat deletes receipts. See the plan for permission cadence, retention questions and pending P1 reviews.

## How to resume

```bash
cd jarvis-app && npm ci && (cd ../jarvis-core && npm ci)
export CHROMIUM_PATH=/opt/pw-browsers/chromium   # any Chromium; the render laws need one
npx vitest run src/laws                           # CI runs this first
npx vitest run                                    # then the whole suite
```

The engine needs its own `npm ci` in `jarvis-core` (CI does the same). Without it every `.tsx` test fails to load with
"Failed to resolve import @supabase/supabase-js". That is a setup gap, not a code fault.

## Visual source (Alfred's corrections, 2026-12-17; read this before any screen work)

The old app on main is the OLD JARVIS look and is never a visual source. The decisions and values come from
`docs/catalog/HAiGEN-build-ready-catalog.md`; what a screen looks like comes from Dave's drawn designs; where the two disagree
the picture wins (`docs/designs/INDEX.md`). Merged main (7dcb9a1) into this branch at 68e4951 to get them.

**Seen by this seat, opened and looked at:**
- All 9 workout renders in `docs/designs/workout/` (780x1688, light mode only): 01-client-today, 01-coach-today, 01-your-plan-and-log,
  02-assign-a-plan, 02-log-by-talking, 02-workout-on-your-day, 03-log-by-talking, 03-plan-vs-log, 03-what-dave-can-see.
- Foundation report PDF, pages 1 to 6 of 11 (kit, book, board, gates). Pages 7 to 11 not read.
- Wordmark files: `haigen-poppins.png` and `haigen-lockup-horizontal.png` only. The other 25 wordmark files not opened.
- `HAiGEN-Mobile-selections.xlsx`: structure only. It is the BLANK selection form (the "Pick here" sheet reads 0/112), not Dave's filled export.

**Not in the repo, so not seen:** Dave's photo of the teal-outlined text field (the G1 focus ring). The ring was built from the catalog's
measured values in H.1, not from the picture. Alfred: file the photo in `docs/designs/` so the ring can be checked against it.

**Screens built from picks alone (no drawn design exists, per the index):** every screen outside the workout module. That is all of
Appendix A except the nine renders above: Today, Schedule, Tasks, Notes, Email, People, Money, AI team, Memory, Goals, Health,
Settings, Search, Capture, Account, Access, Reliability and the rest. P1 builds NO screens (tokens only). When P3 onward builds
them, each is built from the catalog picks and the kit, then shown to Dave as a render; none is copied from the old app.

### What the workout renders say about the catalog's values (measured by pixel scan on 01-client-today, 2x, so pt = px / 2)

These are the ONLY pictures there are. They disagree with several catalog BUILD values. Not resolved here: it is Dave's call whether
a module render sets the global token. Tokens marked HELD below were NOT applied for that reason.

| Value | Catalog build | In the render | State |
|---|---|---|---|
| Side margin | 22 (pick 16) | 24 | HELD |
| Row height | 62 (pick 54) | 56.5 (two-line row card) | HELD |
| Action height | 56 | 59.5 (Start workout) | HELD |
| Card corner radius | 16 | about 12 on bordered rows, about 16 on the dark hero card | HELD |
| Title size | 30 | about 26 (Poppins Bold cap height 18.5 pt incl. overshoot; estimate, plus or minus 1) | HELD |
| Label size | 12 (pick 13) | kicker about 17, row sub about 15 (estimates) | HELD |
| Card border | `--card-bd` transparent | 1 pt hairline `#E3DDD5` | H2, not built |
| Page ground | H2 hold | `#FFFFFF`, cards `#FFFFFF` | H2, not built |
| Primary action | H3 hold | near-black `#17120E`, with red `#E23A2E` as kicker and nav dot | H3, not built |
| Typeface | H1 hold | Poppins | H1, not built |
| Gap between rows | Open space | 8 pt between bordered cards | note |
| Label size (eyebrow caps) | 12 (Dave's own pick is 13; C1 builds 12) | about 12 (cap height 8.5 pt) | render agrees with 12, but a law blocks it: COLLISION below |
| Ink (tone:ink) | `#101010` light | `#17120E` (warm) | neutral pair, HELD |
| Secondary grey (tone:mute) | `#555555` light | `#7A726A` (warm) | neutral pair, HELD |
| Line (tone:line) | `#DEDEDE` light | `#E3DDD5` (warm hairline, 1 pt) | neutral pair, HELD |
| Good (tone:good) | `#006046` light | `#2E7D4F` | HELD (also `colourKey`) |
| Bad (tone:bad) | `#AC172B` light | `#D83435` (red "Needs a look", "Changed") | HELD (also `colourKey`) |

The Poppins, white-ground, hairline-card, black-action look in all nine renders is the picture for the three holds. It is filed here for
Alfred's pictures to Dave; nothing in it is built.

## Rules this build follows

- Dave's picks govern. Holds H1, H2 and H3 were held by the spec (1.5) until 2026-12-17, when Dave ruled all twelve cards of the P1 wrap-up page
  (see "Dave's twelve rulings" below). They are built now, and each law that pinned the old value was updated WITH HIS WORDS beside the new pin.
- A law is a law. No law test was edited to dodge a failure. Where Dave ruled, the pin that held the old value now holds the ruled one, with the quote
  and the date in a comment beside it (the CLAUDE.md convention, the same one `tvGuide.test.ts` uses). Where a ruling made a NEIGHBOURING number fail
  (the dark red washes on the new card grey), the number was moved, the law's bar was not, and it is listed under "Consequences nobody ruled".
- Light and dark differ in colour only (CLAUDE.md, Dave 2026-10-05). Density, motion and size tokens live in `:root`.

## Baseline (before any change, this branch at ee7aac1)

- `vitest run src/laws`: 65 files, 1042 tests, all pass.
- The five named laws (`capsuleLaw`, `colourKey`, `subtextLaw`, `typeLaw`, `tvGuide`): 5 files, 37 tests, all pass.

## Steps

| # | Step | Status | Commit |
|---|---|---|---|
| 0 | Baseline and this file | done | c2d6f5d |
| 1 | G1 focus ring (Appendix H.1): tokens, one global rule, Hub's own ring removed, red focus borders removed | done, see notes | b8adee7 |
| 2 | Token values with no law collision and no render that contradicts them: `--w-bold` 700, `--track-h1` -0.02em, `--lh-default` 1.5, `--dur-normal` 160ms | done | cab072f |
| 3 | Additive colour roles, 6 families, 3 status washes; `scroll-padding` so a scrolled-to control keeps its focus ring; ChatFlow cause; visual-audit runs; P1 ledger. (`--t-caption` 12 tried and backed out: it fails a law in combination with lh 1.5.) | done | 552916b |
| 4 | Dave's twelve rulings (2026-12-17), rulings 12: ChatFlow.tools test reads its dates off the clock | done | 574f9462 |
| 5 | Rulings 1 to 8 at token and stylesheet level (margin 22, row 56.5, action 56, radius 16, title 30, Poppins, catalog surfaces, Mono action) | done | d07994c6 |
| 6 | Every law pin that held an old value now holds the ruled one, with his quote beside it; dark red washes lowered for the flat card | done | 75e95382 |
| 7 | Ruling 10 (inset focus ring where a clipper would cut it), ruling 11 (TV Guide Scroll option), neutral capsule washes, ink on the action fill, remaining pins, audits, this file, CLAUDE.md | done | this push |

## Quiet-5: the whole app on Dave's final picks (2026-12-19)

Dave's question (to Astra, 2026-12-18, unanswered there): "do we need to modify the other selections ... I want to make sure ... all the
pages in the app align styling-wise ... what I'm seeing right now in the app is just the old Jarvis styling still."

**Answer: no earlier pick needs revisiting.** Carbon is the Dec 17 Mono system; the four palettes add surface and text tones on the same
roles. The reason the app still looked old: Home (Quiet Conversation) drew its own flat look, but every other page wore the old Jarvis
glass SKIN, which sat on top of the tokens and never read them, so recolouring the tokens could not reach it.

What landed (branch, then main):
- **Palette layer** (`styles/palettes.css`, generated from `src/appearance/palettes.ts`, from Dave's export `HAiGEN-Final-Picks.json`):
  Champagne default, Sage, Carbon, Glacier, light and dark. Settings > Appearance picker, synced with the account, first-paint script.
- **Kit layer** (`styles/haigen-kit.css`, imported LAST, scoped `html[data-theme][data-palette]`): retires the glass skin everywhere:
  no sheen gradients, inset rims or drop-shadow filters on the tab bar, talk bar, capsules, buttons or icon tiles; the tab bar is a
  card with one hairline; the talk bar on every page is Home's composer (card, hairline, action mic); sheets get the ink scrim, a flat
  card and a hairline handle; the header search well is the quiet fill. Tokens the palette did not reach (`--on-light-red`,
  `--role-done`, `--fam-shared*`, the rims, `--card-lift`, `--scrim`) are pointed at the roles.
- **Pick a, Client pages B, Tinted header** ("Use each theme's quiet button color on the title block. Use 16px corners and 16px
  padding"): drawn once on the kit's page header (`.pagehead`, shared/PageHeader.tsx), so every page using the kit header has it.
  The old red signature stroke under the large title retires with it.
- **Measured**: a crawl of Home, the menu and all twelve menu destinations at 390 in Champagne light and dark lists every painted
  colour that is not a palette role. Before: 81 (light) / 83 (dark). After: only meaning colours remain: area/category hues on icon
  tiles, dots and schedule bars ("Existing module colors stay available inside each module", pick b's context), status late/due/estimate
  words, the done ring, and the scrim. Renders of Home, Life and Email in all four palettes x both modes read as one system.
- Tests: law suite 67 files / 1200 tests pass (palette contrast included); full suite and typecheck: see the merge commit.

Not done yet, and named so nobody thinks otherwise:
- Inner pages keep the four-tab bar while Home uses the menu. Settled 2026-12-19 (Dave: "Whatever is best you two can discuss"; Alfred: it stays).
- Category hues are the old system colours (blue, pink, green, teal, purple...), not the palette's Training/Foundation/Personal/Signal.
  Kept per pick b's context. Settled 2026-12-19 with the tab bar: area colours stay as they are.
- The earlier Mono retone on this branch (stash "mono retone") is superseded by the palette layer and was not applied.

### The eight AI-core picks, built (2026-12-19)

Order from Alfred on Dave's "Whatever is best you two can discuss": the AI pick screens first, then the workout pair. One shared kit,
`src/core/picks.tsx` (styles in the "AI-CORE PICKS" block of `styles/haigen-kit.css`), pinned by `src/core/picks.test.tsx`.

- **b Edge marks** (`EdgeMark`, `EdgeLabel`): Home's agenda rows carry the area's 3px edge and its 10px uppercase label. Area hues are the
  existing ones (settled above).
- **c Active workspace at the composer** (`TargetLine`): "To HAiGEN · Your Space" above Chat's input; a tap floats what is sent where
  (Your Words, Lookups, Changes) over the thread without moving the input.
- **d Labeled rows** (`ChooseRows`): the chooser for two matches lists at most three rows, name plus the person's area or email, then
  Show N More, and Never Mind.
- **e Next action** (`NextAction`): several proposal cards show the first one, "Step 1 of N", and See All Steps.
- **f Draft preview** (`DraftPreview`, `chat/parkedDraft.ts`): an unsent draft left in Chat is kept per user for 24 hours and shown in
  the thread on return with Resume and Discard.
- **g Quoted evidence** (`QuotedEvidence`): an answer built from records quotes the first one with one Open button; the rest sit under
  a disclosure.
- **h By freedom** (`ByFreedom`): the Chat Tools sheet lists You're Free, Ask Me, Never, with the four always-card rows from the
  approval ruling (delete, contacting a person, spending, calendar).
- **i Hold card** (`HoldCard`): a change the service saved in part or could not confirm is held on screen, checked again at 30 seconds
  and 5 minutes against the record, and never sent again.
- **j Decision first** (`DecisionFirst`): Home's proof line opens Your Briefing: Needs You first, then up to three of What Changed.

Limits, said plainly: the hold checks run while the thread is open (no background job). d, e, g and i need a model or duplicate names,
so the demo build cannot reach them; they were rendered from the real components on a scratch bench. The old Lookups / Changes group
views in `ToolPanel.tsx` are no longer reachable from the sheet.

### The workout pair, built (2026-12-19)

- **k Set by Set** (`gym/SetBySet.tsx`, pinned by `SetBySet.test.tsx`): on a past workout's page and on the Workout Complete sheet. Each
  exercise shows its original prescription ("Plan · 3 Sets · 90 Lb × 8", read from `WorkoutExercise.plan`, the plan copied in when the
  session started), then one cell per logged set in order. A working set that differs from the planned set at its position, or runs past
  the plan, is a filled cell. Warm-ups and drops are dashed and never marked. A skipped exercise is one line. An older record with no saved
  plan shows no plan line and marks nothing. The editable strips on the past workout page are unchanged, under Exercises.
- **l Progress strip** (`gym/RestTimer.tsx`): one line, "Resting · 0:39" with Skip Rest, then a 7px strip that empties as the rest runs,
  measured from `LiveSession.restStartedAt` so +30 Sec grows it back. +30 Sec and the filler sit under the strip (the line has room for one
  capsule at 390). The strip stays under the Now card (defect J, his 2026-10-17 ruling), so the editable next set above never moves. The
  56px clock is retired by this pick.

## Dave's twelve rulings, 2026-12-17 (the P1 wrap-up page): what landed

Relayed by Alfred. Each row says what was built and which law pin moved with it. His words are in the comment beside each pin.

| # | Ruling (his words) | What landed |
|---|---|---|
| 1 | Side margin: "Catalog 22" | `--screen-x: 22px`. It was declared and read by NOTHING; the page's 20px was hard-coded in many rules. Now read by `.pad-x`, `.sh2`, `.today-hero`, `.stream-grouped > .stream-card`, `.plan-cta-row`, `.sched-seg`, `.day-foot`, `.ruled .sc-head`, `.one-ask-row .card.stream-card`, `.grp`, `.sub-bar`, `.detail-head`, `.search-chips`, `.receipt-line`. An edge scan of the four tabs finds no other element sitting at x=20 on a 20px owner. Pins moved: `warmPalette` (grid), `emailCss`, `reviewFixes`, `round3Fixes`. |
| 2 | Row height: "Render 56.5" (his render over the catalog's 62) | `--row-h: 56.5px`, the floor of `.ruled .task-row`, `.ruled .stream-grouped .notice-card-uniform`, `.ruled .list-card-ruled .notice-card`, `.ruled .nav-card > .lib-row`. NOT touched: the workout row (58) and the Notes row (64, Dave 2026-10-31 and CLAUDE.md), which are their own rulings. |
| 3 | Action height: "Catalog 56" | `--action-h: 56px`; `.btn` and `.btn-lg` read it. `--tap-min` stays 44 (the catalog's 48 still collides with `headlineScale`, unruled). |
| 4 | Card radius: "Catalog 16" | `--r-card`, `--r-lg`, `--r-xl` are 16px. `--r-inner` was 16 and stays 16 (it is no longer concentric inside a card; not part of the ruling). Pin moved: `warmPalette`. |
| 5 | Title size: "Catalog 30", pinned tests updated | `--t-h1` and `--t-title` are 30px x scale. `headlineScale.test.tsx` updated in both places. The Today greeting keeps its own 38 / 34 (Dave's Oct 13 order, written in the rule, not the token); the Today chip numbers (`--t-title`) go from 26 to 30. |
| 6 | H1 typeface: "Poppins, his catalog pick (M002)" | `@fontsource/poppins@5` (latin 400/500/600/700 and italics, latin-ext) imported in `main.tsx`; `--f` and `--f-display` lead with "Poppins". Pin moved: `warmPalette` (the display face and the body face). Poppins is wider than SF: expect earlier truncation (audit below). |
| 7 | H2 surfaces: "Catalog tones" | `--bg` #FFFFFF / #070707, `--surface-1` and `--surface-2` #F3F3F3 / #202020, `--card-fill` flat `var(--surface-2)`, `--card-bd` transparent. The page ground (`--ground`) follows `--bg`. The card is flat in both themes: no gradient, no blur, no rim (`glass-dark.css`, `glass-light.css`, `.ruled .card`, `.card`). A non-card hairline (fields, dividers' neighbours, promo, sheet) is the new `--field-bd` (the old warm hairline). Pins moved: `warmPalette`, `glass`, `laws.test` (create-row strip order). |
| 8 | H3 action colour: "Mono, his catalog pick (tone:action, #101010 / #FFFFFF)" | Dark `--accent`, `--accent-fill`, `--accent-tx`, `--accent-glyph`, `--tint`, `--accent-chrome`, `--accent-chip-*` are #FFFFFF; light the same set is #101010. New `--on-accent-fill` (#101010 dark, #FFFFFF light) is the ink on an action fill; every label that was `color: #fff` on `var(--accent-fill)` reads it (buttons, chips, the Save pill, chat bubbles, the mic, avatars, check marks, the photo check). Token NAMES are unchanged, so `capsuleLaw` and `colourKey` (which read names) pass as written; both now carry a comment and a pin recording his ruling (`--tint` white / #101010, capsule inks, the card capsule `#DEDEDE`). Pins moved: `warmPalette`, `browserWalk` (3), `laws.test` (glyph, energy line, create row), `settingsSweep`, `chromeParity`. The catalog's own line for "Tap this" in `STYLING_CATALOG_V3.md` says Mono now. The red that is left is the system red (late, destructive, an error), the red category, and the Start Workout launch button (below). |
| 9 | Light focus ring: "deep teal #1D8B7C" | Confirmed, already built in step 1 (`--focus-ring: #1D8B7C` in light, #2FD3BD in dark). |
| 10 | Focus ring at clipping edges: "inset ring only where the ring would be cut, outside everywhere else" | `jarvis-design-system.css`, "INSET WHERE THE RING WOULD BE CUT": `outline-offset: -2px` and an inset-only glow in three kinds of place (a control in a clipping strip or shell; a full-bleed row in a card; a control flush against the page scroller). Everything else keeps the ring outside. `tools/visual-audit.mjs` now reads an inset ring as reaching 0 outside (it charged every ring its full width, so it could never see this fix). Sweep results below. |
| 11 | TV guide, his write-in: "I want the option to have a tv guide scroll" | Settings, Appearance, Today, **TV Guide Scroll** (per device, default ON; `today/tvGuideOption.ts`). On is the guide exactly as frozen. Off starts the same card in its paused view and the play button on its head starts it for the visit. Read above the frozen region, so `tvGuide.test.ts`'s two hashes did not change; the law gained a pin in words recording his quote. Tests: `today/tvGuideOption.test.tsx`. **Read this reading, it is mine:** "option" built as a switch whose default keeps today's behaviour. If he meant a different look or a different default, that is a word from him. |
| 12 | ChatFlow test: "build the test's dates from today's date" | `ChatFlow.tools.test.tsx` builds every date from the clock, the labels with the app's own formatter. 40 of 40 today and under pinned clocks 2026-12-17, 2026-12-29 (year boundary), 2027-03-01, 2028-02-26. |

### Consequences nobody ruled (each one is a choice made here, named so it can be reversed)

- Dark late red: the flat #202020 card is a little lighter than the old #201C19, so the system red on its own wash fell under 4.5:1 (4.41 and 4.41). `--red-tint` 10% to 7% and `--late-wash` 8% to 6% in dark. The law's bar did not move; `warmPalette` holds the numbers.
- The light capsule's pink wash, red ring and red shadow (`glass-light.css`) are neutral ink now, and the washes behind Mono lettering on `.why`, `.launch-ic` and the dark sheet's mid-tier button are the capsule fill instead of the red wash (`browserWalk` pin updated with the reason: the button is still not `.btn-secondary`).
- `--surface-3`, `--well`, `--divider`, `--press-*`, `--chrome-bg` and the sheet greys were NOT in the ruling and stay warm. In light the page is white and the card is #F3F3F3, but a raised step (#ECE5DA) and the sheet's page capsule (#F2EDE4) are still cream.
- Not built: Mono tone pairs for ink, mute, line, track and nav, and good/warn/bad (colourKey's semantic colours); G4 Compact density (waits on the three sizes, now ruled, but Compact is still undefined at a 56.5 row); `--section-gap`, `--dur-enter`, `--tap-min`, `--t-caption`, `--shadow-card` remain unruled (collision register below).
- **`.btn-launch` (Start Workout, a hard-coded red gradient #E32438 to #BE0C25) was left red.** The workout screens are "approved as built" (CLAUDE.md, Dave 2026-10-17) and he ruled the action colour, not that button. It is the one action that is still red. His call.
- M012 (the wordmark in Poppins) is unblocked by ruling 6 and was not built: it is a header task, not P1.
- Line height 1.5 (step 2) lengthens screens; Poppins and the 56 action height lengthen them more.

## Step 1 notes (G1 focus ring)

**SUPERSEDED 2026-12-20 (Dave): "No teal glow anywhere that's not a brand color." "ITS NOT TEAL. USE AN APP COLOR. And I don't want a strong glow at all." The ring is the palette's own Action colour, 2px, a faint wash inside, no outer glow, still tracing the field's whole shape.** Tokens now: `--focus-ring: var(--hg-action, var(--accent))`, `--focus-glow-in` 12% of it, `--focus-glow-out` removed. The notes below are the history.

- Tokens: dark `#2FD3BD`, light `#1D8B7C`, plus `--focus-glow-in` (35%) and `--focus-glow-out` (18%), in both theme blocks of
  `jarvis-design-system.css`. The light ring is DERIVED (Dave showed dark only); Alfred shows Dave the light picture.
- Rule: one block at the foot of `jarvis-design-system.css` (THE FOCUS RING).
  - The ring is an `outline: 2px solid`, not a box-shadow, so no control's own shadow can hide it (glass buttons, capsules and
    cards all draw one at a higher specificity).
  - The glows are a zero-specificity `:where()` box-shadow in the first stylesheet loaded. They fill in where nothing else
    paints a shadow and never replace one ("add the focus shadows to it, do not replace it").
  - DEVIATION from the recipe text: the outer glow is `0 0 0 3px` at 18% (a 1px band outside the 2px ring), not the blurred
    `0 0 2px 1px`. `warmPalette.test.ts` ("no second shadow") admits rings and inset only. Same band, same look.
  - DEVIATION: `[tabindex="-1"]` is excluded. It is focused by code (a sheet taking focus on open), not a control.
  - Forced colours: ring takes `Highlight`, glows off (DERIVED, per the recipe).
- Removed so the ring is the only indicator ("Not that other shit"): the red 2px `.input:focus` border, the red
  `.search-bar:focus-within` border, and Hub's own `--hub-focus` 3px outline (catalog N4).
- Search bars: the ring is drawn on the bar (`.search-bar:has(input:focus)`), not on the bare input inside it.
- Proof: `vitest run src/laws` 65 files, 1042 tests, all pass. Tab sweep on the demo build at 390x844, five screens: dark 136 of
  136 stops ringed, light 136 of 136; the 5 light stops without a glow are the active tab, which keeps its own shadow (ring present).
  Screenshots of the Smart Paste field, the search bar and the Area Name row, dark and light, were looked at.
- OPEN, for the picture review: a bare frameless row field (`.xs-input` in a sheet row, e.g. New Area > Area Name) has radius 0, so
  "follows the control's own radius" gives a square ring tight against the text. Built literally. If Dave wants it softer, the
  candidates are a radius and 2px offset on frameless row fields, or the ring on the whole row as done for the search bar.

## P1 ledger: every item, and where it stands (catalog Part 2, P1)

| Item | State |
|---|---|
| M001 Theme (Paper) | HELD with H2 (bg, surface). The renders draw white ground and warm ink. |
| M002 Typeface, M012 Header (Poppins wordmark) | HELD, H1. |
| M003 Title size 30 | HELD, one of Dave's five. Passes the laws alone (`--t-h1`, `--t-title`). |
| M004 Body 15 | Already 15 (`--t-body`). Nothing to do. |
| M005 Label 12 | COLLISION, not applied: `--t-caption` stays 13 (which is Dave's own M005 pick). With 12 and `--lh-default` 1.5 together, `laws.test.ts` DEFECT 1 fails ("the chip fits at 1x: expected 22.4 to be greater than or equal to 22.499": the `.ruled .r-k-one` height clamp is 1.2 x caption + 8 and the category chip needs a hair more). Each alone passes the laws; the pair does not. The render's eyebrow measures about 12, so the picture and C1 want 12. Fix would be a change to that clamp's multiplier in `ruled.css`, a row-height change, Dave's call. |
| M006 Margin 22, M007 Row 62, M009 Action 56, M008 Radius 16 | HELD, Dave's five. Radius and margin also collide with `warmPalette.test.ts`. |
| M010 Action shape Soft 16, M013 Primary action Solid | HELD with H3 and the action height (the action is the red pill today). |
| M011 Row separation Open space | Not a token: a list-row component rule. Held for P2, and the renders draw bordered cards 8 pt apart. |
| M014 Title weight 700 | BUILT (`--w-bold` 700; `--w-semi` was already 700). |
| M015 Icon size 22 | No icon-size token exists; icon sizes are set per component. Held for P2 (R2: keep the drawn size, enlarge the hit area). |
| M016 Section gap 20 | COLLISION, `warmPalette.test.ts:229`, `laws.test.ts:765`. |
| M017 Motion 160 | BUILT for `--dur-normal`. `--dur-enter` COLLISION (`warmPalette.test.ts:283`). |
| M018 Secondary copy Regular | Already 400 (`--w-sub`). |
| M019 Text alignment Left | Already the default. |
| M020 Footer inset 28 | Layout of the tab bar and bottom action; Dave accepted the tab bar on his phone (CLAUDE.md, #110). Not touched. |
| 16 colour pairs | NEUTRALS and STATUS INKS HELD (bg, surface: H2; action, active: H3; ink, mute, line, track, nav, good, warn, bad: `warmPalette` + `colourKey` pin the warm and semantic values, and the renders draw them warm). BUILT, additive: link, best, asked, done (`--role-*`). |
| Balanced hierarchy: 6 families, 3 status washes | BUILT, additive (`--fam-*`, `--fam-*-wash`, `--status-*-wash`), both themes. Nothing reads them yet. Status inks are the held tone picks. |
| M099 to M112 kit token policies | Applied only where a preset value exists and nothing blocks it: see the lines above. The "Review values individually" groups (M108, M109, M112) were reviewed for the pairs above; no token in them was changed otherwise. |
| fine:0 Theme follows device | NOT BUILT. It changes the stored shape of the account's `appearance` setting, the Settings > Appearance picker and first paint (`index.html` hard-codes `data-theme="dark"`). That is a Settings feature (P8 owns fine:9 and fine:10 on the same code) and the picker has no design. Needs Alfred's scope call. |
| fine:1 Accent access, approved palette only | Already so for the colour pickers I found (fixed swatches). Not audited app-wide. |
| fine:4 Text scaling follows device | Built before P1 (`appearance/textZoom.ts`, `--type-scale`); the native read is still null until the plugin lands. |
| fine:11 Tabular figures in rows | Already on the counters and times (84 uses). Poppins tabular figures (R6) wait with H1. |
| fine:12 Long headings wrap two lines then expand | A component behaviour; P2. |
| fine:13 lh 1.5, fine:14 track -0.02em | BUILT. |
| fine:15 Title Case, fine:16 4 pt grid | Standing rule, enforced by tests already. The grid has no new token: exact values govern (R3). |
| fine:17 Icon family | COLLISION with the filled-icon rules (L5, section AZ). Not applied. |
| fine:18 48 pt targets | COLLISION, `today/headlineScale.test.tsx:101` pins `--tap-min` 44px. R2 wants the drawn size kept and the hit area enlarged, which is a per-control change (P2), not this token. |
| fine:23 Safe areas plus 12 pt | Moves the header and the tab bar on every screen; the tab bar is accepted on Dave's phone. Not touched. |
| fine:38 Reduced motion instant, M098 follows device | Already built: `@media (prefers-reduced-motion: reduce)` and the app's own Motion setting both set transitions to 0.001 ms. |
| fine:39 Page entrance 180 ms | HELD, see Step 2 notes. |
| fine:43 Focus ring | BUILT (step 1). |
| G4 density, Comfortable and Compact | HELD: 3 of its 5 values (row 62/52, action 56/48, margin 22) are Dave's five. |
| Contrast review | Done for what was built: see the next section. |

## Contrast review of what P1 built (WCAG 2.1, measured on this app's live grounds; recomputed 2026-12-18 after the twelve rulings)

- Focus ring (ruling 9): dark #2FD3BD is 10.72 on the page (#070707) and 8.67 on a card (#202020); light #1D8B7C is 4.17 on the page (#FFFFFF) and 3.76 on a card
  (#F3F3F3). All above the 3:1 WCAG 1.4.11 needs. (The old cream-page figures, 3.87 and 3.61, are superseded with the cream.)
- Mono action (ruling 8): a dark-mode white fill is 20.14 on the page and 16.29 on a card; a light-mode #101010 fill is 19.03 on the page and 17.15 on a card. The label on
  the fill (`--on-accent-fill`, the opposite ink) is 19.03 in both themes.
- The suite holds the text bars: the laws check 4.5:1 for text on its own ground (warmPalette, colourKey, the browserWalk pins). Two grounds moved because of the flat
  #202020 card and were brought back over the bar, not the bar down: dark `--red-tint` 10% to 7% and `--late-wash` 8% to 6% (the late red on its wash fell to 4.41).
- Found by the visual audit, fixed in CSS: light Insights "45m" (sky #036F96 on press-3 over the new #F3F3F3 card) read 4.45:1; the two Insights tiles now sit on the
  page ground, about 5.6:1.
- Not reviewed: the held neutrals and status inks (not built; see "Not built").

## Visual audit (`tools/visual-audit.mjs`, demo build, 390x844, seeded, sheets on), re-run 2026-12-18 after the twelve rulings

Same tool, same machine, demo build of the final state of this branch (`DEMO=1 vite build`, `vite preview`), 105 screens, 41 sheet screens, both themes.
Baseline for comparison: ee7aac1 (before P1), dark, 107 screens, 4 findings, run 2026-12-17 from a worktree.

| Build | Theme | Screens | Findings |
|---|---|---|---|
| ee7aac1 (before P1) | dark | 107 | 4 |
| this branch, after the twelve rulings | dark | 105 | 5 |
| this branch, after the twelve rulings | light | 105 | 5 |

The same 5 in both themes:
- Schedule: "Ridgeline Fields" loses 100% (truncated). Pre-existing: it is in the ee7aac1 run too.
- Live: Health: "Log a New Workout" and "Change Workout" are 160x32 where the capsule rung is 34. Pre-existing: 160x29 at ee7aac1. The 44px action height
  and Poppins moved them 3px closer; neither rung is met. The workout screens are "approved as built", so not touched.
- Life and Life > Goals: "Money" (`button.bp-shelf-head`) hit 390x30, needs 44. NEW against the baseline. Read as a position artefact of the audit, NOT a small target,
  and NOT fixed: the shelf head's own `::after` hit area works (hit-tested at 6 and 9px beyond the 30px box, clear when scrolled), but at scrollTop 0 the head sits
  directly above the floating capture bar, whose `button.voice-mic` covers the head's last 6px, which is what the audit's overlap check reports. It appears now
  because Poppins and the 1.5 line height lengthen Life so the head lands behind the bar at 844 high. Not proven on a phone.

Fixed during this run: light Insights "45m" 4.45:1 (see the contrast review). It is gone from the final light run.

Fold note: Settings > Booking "Add a Day Off" and Settings > Notifications "8:00 AM" were reached at ee7aac1 and are not at 844 high on the branch. Cause measured, not a
defect: `--lh-default` 1.5 makes the Booking page 41px taller, and the audit only taps doors fully in view. Body line height 1.5 lengthens screens.
Earlier 390x940 dark run (2026-12-17, every door in view, 109 screens, both builds): the same 6 findings at ee7aac1 and on the branch, which then included
"Every Set at the Top" loses 25% (Settings > Training) and "Build a Six-Month Runway" 3.75:1 (white on `rgb(148, 132, 46)`, Life and Goals). Both pre-existing and not
re-run after the twelve rulings. Not run: 430 and 834 wide, type scale 1.4 (the tool's other passes).

Keyboard-focus sweep (`FOCUS=1`, 390x844 dark, 40 Tab stops a screen, 92 screens), the ring, before and after ruling 10:
- Before (the catalog's outside ring, 2026-12-17): 274 findings on 68 screens (272 "still Npx outside its scroller after focus", 2 "loses 70 / 128px").
  `no-ring` 0, `focus-offscreen` 0, `focus-backwards` 0. The baseline at ee7aac1 was not swept (inferred, not measured).
- Ruling 10 (inset only where the ring would be cut): `jarvis-design-system.css`, "INSET WHERE THE RING WOULD BE CUT". Zero-specificity inset glow plus
  `outline-offset: -2px` for controls inside `.msg-chips, .hdr-controls, .hmenu, .chip-row, .segmented, .sched-strip, .task-swipe, .notice-swipe, .swipe-row, .bp-grid`,
  `.card.xs-group`, `.card.gap-offer`, `.card.notice-card`, for rows inside a card (`.row, .task-row, .lib-row, .sched-row, .rem-card, .blend-tuck`), and for
  `button.back-pill.nav-back`, `.lib-row`, `.bp-shelf-head`, `.receipt-line`, `.sheet-actions > .btn-block`. Everywhere else the ring is outside. A new clipping strip
  belongs on that list; the `FOCUS=1` audit names it.
- The audit tool's own maths had to change: it ignored a negative `outline-offset`, so an inset ring still read as reaching outside. It now reads
  `reach = max(0, offset + width)`, so an inset ring reaches 0.
- After (final state, 2026-12-18, 92 screens, run twice across the work with the same result): **6 findings, down from 274.** `no-ring` 0, `focus-offscreen` 0,
  `focus-backwards` 0. The 6 that remain, none of them the ring being cut by a strip or a card:
  - Today, the frozen TV guide: "8:30 AM Morning Standup" is 161px and "10:00 AM Call with Nadia" is 93px outside the scroller after focus. These are the guide's moving
    rows; where the row is when it is focused depends on the loop's phase. The region is frozen, so it was not touched. Not a ring clip.
  - Contacts and Backup: a hidden file input (`input.visually-hidden-input`), 4px outside its scroller after focus. Not a visible control.
  - More > Brain > When Tasks Get Done > "Add One Thing" form: "Save" loses 61px and "Cancel" 125px "of the focus ring to an overflow:hidden ancestor". They are
    `.sheet-actions > .btn-block`, which IS on the inset list, so the loss is not the ring's 2px. The first sweep of this branch showed 70px and 128px; the sweep was
    never run at ee7aac1, so whether it predates P1 is NOT known. Cause not found. Open.

## Collision register (pick vs law)

RESOLVED 2026-12-17 by Dave's rulings: `--r-card` 16, `--screen-x` 22, title size 30 (`--t-h1`, `--t-title`), and the three holds H1, H2, H3. The laws that held the old values
were updated with his words (see "Dave's twelve rulings"). Nothing in this register was changed around a law; the pins moved because he ruled.

STILL OPEN, each needs Dave's verdict (change the law, or keep the old value). Found by applying each pick alone and running `vitest run src/laws`, then the full suite on what
was kept. LESSON: picks that pass alone can fail together (`--t-caption` 12 with `--lh-default` 1.5), so the kept set is re-run as a set.

| Token | Pick (catalog) | Current value, held by the law | Law |
|---|---|---|---|
| `--section-gap` | 20px (M016, M112 preset) | `var(--s-8)` (32) | `warmPalette.test.ts` ("the grid", `--section-gap`); also `laws.test.ts` (a raw px in a spacing token; `var(--s-4)` would pass that one) |
| `--dur-enter` | 160ms (M111 preset) | 260ms | `warmPalette.test.ts` "entries 200 to 300 ms" |
| `--t-caption` | 12px (M005 as C1 builds it; the render agrees) | 13px (Dave's own M005 pick) | `laws.test.ts` DEFECT 1 "the chip fits at 1x", but ONLY together with `--lh-default` 1.5: 12 alone passes, 1.5 alone passes, both fail (22.4 vs 22.499) |
| `--tap-min` | 48px (fine:18; R2 says keep the drawn size and enlarge the tappable area to 48) | 44px | `today/headlineScale.test.tsx` `--tap-min: 44px` and a chip's `min-width` is `var(--tap-min)`. Found by the full suite, not by `src/laws`. |

Page entrance (fine:39, R4): 180 ms ease-out as its own value. Not built: the app's page entrance is `.screen-push` on `--dur-nav`
(340ms spring), and `--dur-enter` serves the sheet entrance, whose rule `warmPalette.test.ts` pins by exact text. Giving page entrance its
own token means changing the drill-in animation, a visible change to every navigation. Held for Dave's word with the rest of motion.

## Not built, and why

- H1, H2, H3: RULED by Dave 2026-12-17 and built (see "Dave's twelve rulings").
- M012 header (tile and wordmark in Poppins): H1 is ruled, so it is unblocked; it is a header task, not P1, and was not built.
- `--shadow-card` fine:26 ("0 4 16 at 8%"): pinned `none` by `warmPalette.test.ts` ("one shadow") and the render shows hairline cards with no shadow. Not applied.
- Tone pairs (ink, mute, line, warn, good, bad): only tone:bg, tone:surface and tone:action were ruled. `warmPalette.test.ts` still pins the warm ink and `colourKey` the semantic colours. Not applied.
- fine:17 icon family: collides with the filled-icon rules (L5, section AZ). Not applied.
- M007 row height 62: Dave ruled 56.5 (his render). CLAUDE.md's 64px Notes row and the 58px workout row are their own rulings and were not touched.
- G4 Compact density: the margin (22), row height (56.5) and action height (56) are ruled now, but Compact's own values were not, so the tokens are still not defined.
- Density setting screen is P8.
- Light and dark must differ in colour only: size, motion and density tokens live in `:root`.

## Open facts a future seat needs

- Full suite, final state of this branch (2026-12-18): 1109 of 1109 files, 13994 tests passed, 5 skipped. Baseline before the twelve rulings: 1107 of 1108 files,
  only `ChatFlow.tools.test.tsx` failing. `vitest run src/laws`: 65 files, 1045 tests pass.
- `ChatFlow.tools.test.tsx` (was 19 of 40 failing): FIXED by Dave's ruling 12 (commit 574f9462). Cause was not P1 and not a product bug: the file hard-coded dates in
  October 2026, and the product rejects any date more than 14 days in the past (`src/chat/tools/propose.ts`, `checkDay`). Every date and card label in the file is now
  built from the clock. Proof it stays fixed: 40 of 40 under pinned clocks 2026-12-17, 2026-12-29, 2027-03-01 and 2028-02-26.
- The TV guide's LOOK is still Dave's. Ruling 11 gave the option to scroll (built, per device, default ON, Settings > Appearance > Today > TV Guide Scroll); it did not
  rule on the guide's look. The region and both hashes are untouched. N3 wants a look at the guide, rendered on this branch, before P1 merges. Rows inside it draw through
  shared rules (card fill, ink, Poppins), so the guide's rows do look different from before P1 even though the region is frozen.
- My reading of ruling 11, so it can be corrected: "option" = a per-device switch, default ON (the guide as frozen, moving at all times); OFF starts the same card in
  its paused view, and the play button on its head starts it for the visit. If Dave meant something else (a different look, a different default), that is his word to give.
- Start Workout (`.btn-launch`) keeps its hard-coded red gradient (#E32438 to #BE0C25). The workout screens are "approved as built" (CLAUDE.md, 2026-10-17), so the
  Mono ruling was not carried into them. Dave's call whether the button goes Mono.
- Not ruled, so still warm: `--surface-3`, `--well`, `--divider`, `--press`, `--chrome-bg` and the sheet greys. They sit next to the new neutral grounds.
- Settings > Advanced > This Device is how Dave's phone reports itself. Nothing in P1 was checked on his phone; the audits are Chromium at 390 wide, on Linux, with
  Poppins from the bundle. Poppins is wider than SF, so expect earlier truncation than the render shows.
