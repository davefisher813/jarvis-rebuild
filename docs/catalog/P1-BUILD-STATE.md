# HAiGEN P1 build state

Branch: `claude/wonderful-mendel-kvxp7e`. Spec: `docs/catalog/HAiGEN-build-ready-catalog.md` (Revision 2, ee7aac1).
This file is the resume point. Update it in the same commit as every step.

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

- Dave's picks govern. Holds H1, H2, H3 are NOT built and NOT resolved here (spec 1.5).
  - H1: `--f`, `--f-display` untouched. No Poppins. M012's wordmark in Poppins waits with it.
  - H2: `--bg`, `--surface-1/2/3`, `--card-fill`, `--card-bd` untouched.
  - H3: `--accent*`, `--tint*`, `--capsule-fill`, `--on-light-red` untouched. `capsuleLaw` and `colourKey` are not edited.
- A law is a law. No law test is edited. Where a pick would fail a law, the pick is NOT applied on this branch; it goes in
  the collision register below with both sides, for Dave's verdict. The branch stays green so it can merge the day he rules.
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
| 3 | Additive colour roles, 6 families, 3 status washes; `scroll-padding` so a scrolled-to control keeps its focus ring; ChatFlow cause; visual-audit runs; P1 ledger. (`--t-caption` 12 tried and backed out: it fails a law in combination with lh 1.5.) | done | this commit |

## Step 1 notes (G1 focus ring)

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

## Contrast review of what P1 built (WCAG 2.1, measured on this app's live grounds)

- Focus ring: dark 9.30 on the page, 9.00 on a card, 7.86 on a sheet, 6.84 on a raised surface; light 4.17 on white, 3.87 on the cream page,
  3.61 on a well, 3.33 on a raised surface (all above the 3:1 WCAG 1.4.11 needs; the dark ring on white would be 1.88).
- New text colours, on page, card and raised ground: light 5.7:1 to 19.0:1 (lowest: Training family on a well 5.69), dark 7.0:1 to 17.5:1.
- Status inks on their own wash (catalog build inks): light 6.15 to 6.84, dark 7.37 to 10.66. Family hues on their own wash: light 5.80 to 16.46, dark 7.09 to 16.29.
- Not reviewed: the held neutrals and status inks (not built).

## Visual audit (`tools/visual-audit.mjs`, demo build, 390x844, seeded, sheets on), run 2026-12-17

Run on the branch and on the original commit ee7aac1 (a worktree, same tool, same machine), dark and light. The branch numbers below are from the FINAL
state of the working tree (`--t-caption` back at 13, additive colour roles, `scroll-padding`); an earlier run with `--t-caption` 12 gave the same result and is
superseded.

| Build | Theme | Screens | Findings |
|---|---|---|---|
| ee7aac1 (before P1) | dark | 107 | 4 |
| this branch, final state | dark | 105 | 3 |
| this branch, final state | light | 105 | 3 |

The 3 findings on the branch are the SAME 3 that ee7aac1 shows, so none is caused by P1:
- Schedule: "Ridgeline Fields" loses 100% (truncated).
- Live: Health: "Log a New Workout" and "Change Workout" are 160x29 where the capsule rung is 34.
The 4th finding at ee7aac1, Settings > Training "Every Set at the Top" loses 25%, does not show on the branch at 844 high, but it is NOT fixed:
it shows on both builds at 940 high (below). At 844 the branch run simply did not reach it (see the fold note).
CLAUDE.md's Oct 30 close said nothing was left outside the ruled exemptions but two dark reds that Dave then settled, so these have appeared since.
Not investigated.

Two sheets the baseline reached at 844 are not reached on the branch: Settings > Booking "Add a Day Off" and Settings > Notifications "8:00 AM".
Cause measured, not a defect: `--lh-default` 1.5 makes the Booking page 41 px taller ("Add a Day Off" ends at y 856 on the branch, y 815 at
ee7aac1, in an 844 px window), and the audit only taps doors fully in view. It is also the one measured consequence of fine:13 for Dave:
**body line height 1.5 lengthens screens**.

Supplemental run, 390x940 dark, both builds, so every door is in view (109 screens each): ee7aac1 and the branch show the SAME 6 findings, nothing
added and nothing removed. Beyond the 3 above: "Every Set at the Top" loses 25% (Settings > Training); "Build a Six-Month Runway" 3.75:1 needs 4.5,
white on `rgb(148, 132, 46)` (Life tab and Goals). Both are pre-existing. Result: **P1 adds no audit finding at 390 in either theme.**
Not run: 430 and 834 wide, type scale 1.4 (the tool's other passes).

Keyboard-focus sweep (`FOCUS=1`, 390x844 dark, final state, 40 Tab stops a screen, 92 screens): 274 findings on 68 screens (272 "still Npx outside its scroller
after focus", 2 "loses 70 / 128px to an overflow:hidden ancestor"); run twice, the same 274 both times (the second run's copy of the tool also names each element and
what clips it; the log prints 167 of the 274 by name, and the causes below are tallied from those 167). `no-ring` 0, `focus-offscreen` 0, `focus-backwards` 0.
Every finding is the ring, which the catalog's recipe draws OUTSIDE the box (2px, offset 0), cut at a clip edge the control touches.
The tool's pad is outline width + 1, so by its own arithmetic a 1px ring (pad 2) sits under its "lost > 2" tolerance and a 2px ring (pad 3) crosses it. The
baseline was NOT swept in this mode (inferred from the tool's code, not measured), so "the old ring reported nothing" is a reading of the arithmetic.
The label "still Npx outside its scroller" is the tool's wording for any clip on a page that also has a scroller. Measured causes, from the second run:
- A horizontal strip with `overflow: auto` clips the ring top and bottom (76 of the 167 named): `.msg-chips` 36, `.hdr-controls` 17, `.hmenu` 14, `.chip-row.strand-filters` 9. Controls: `button.chip` 44, `.dd`, `.hmenu-item`.
- A swipe or card shell with `overflow: hidden` holds the row flush (about 47 of the 167): `.task-swipe` 11, `.xs-group` 15, `.notice-swipe` 8, `.gap-offer` 4, `.sched-strip` 4, `.swipe-row` 3, `.notice-card` 4. Controls: `.row.xs-row`, `.task-row`, `.sched-row`, `.gap-offer-row`.
- The page scroller itself (about 40 of the 167): `button.back-pill.nav-back` 32 (flush at the scroller's left edge), `div.lib-row` 4 (Notes > Use a Template), `bp-shelf-head`, and two full-width buttons (`Save`, `Cancel`, 70 and 128px, a sheet footer under `overflow: hidden`).
What the browser shows on such a control: the ring on the sides the clip does not touch, and the inner glow all round. `scroll-padding` (step 3) works (a row
scrolled to the foot of `.app-scroll` leaves 6px, measured), but cannot help a control flush inside a clipping card or strip.
NOT FIXED, and a design call: the fix is an inset ring (negative `outline-offset`) for controls inside those containers, about a dozen selectors, which
departs from the recipe's "offset 0" and moves the ring 2px inward on those controls; the sweep reaches only 40 stops a screen, so a list written from it would
miss containers it did not reach. Dave's call whether the ring may sit inside the control there. The diagnostic copy of the tool (names the element and the
clipping ancestor) is scratch, not in the repo: it is `tools/visual-audit.mjs` with the worst clipper recorded per stop.

## Collision register (pick vs law; both sides kept, nothing changed)

Found by applying each pick alone and running `vitest run src/laws`, then the full suite on what was kept. LESSON: picks that pass alone can fail together (`--t-caption` 12 with `--lh-default` 1.5), so the kept set is re-run as a set. None applied. Each needs Dave's verdict (change the law, or keep the old value).

| Token | Pick (catalog) | Current value, held by the law | Law |
|---|---|---|---|
| `--r-card` | 16px (M008, M105 preset). The render shows about 12 to 16. | 24px | `warmPalette.test.ts:211` "cards 24" |
| `--screen-x` | 22px (M006, M112 preset). The render shows 24. | `var(--s-4)` (20) | `warmPalette.test.ts:227` |
| `--section-gap` | 20px (M016, M112 preset) | `var(--s-8)` (32) | `warmPalette.test.ts:229`; also `laws.test.ts:765` (a raw px in a spacing token; `var(--s-4)` would pass that one) |
| `--dur-enter` | 160ms (M111 preset) | 260ms | `warmPalette.test.ts:283` "entries 200 to 300 ms" |
| `--t-caption` | 12px (M005 as C1 builds it; the render agrees) | 13px (Dave's own M005 pick) | `laws.test.ts` DEFECT 1 "the chip fits at 1x", but ONLY together with `--lh-default` 1.5: 12 alone passes, 1.5 alone passes, both fail (22.4 vs 22.499) |
| `--tap-min` | 48px (fine:18; R2 says keep the drawn size and enlarge the tappable area to 48) | 44px | `today/headlineScale.test.tsx:101` `--tap-min: 44px`, and `:98` (a chip's `min-width` is `var(--tap-min)`). Found by the full suite, not by `src/laws`: it passed all 65 law files at 48. |

Page entrance (fine:39, R4): 180 ms ease-out as its own value. Not built: the app's page entrance is `.screen-push` on `--dur-nav`
(340ms spring), and `--dur-enter` serves the sheet entrance, whose rule `warmPalette.test.ts:284` pins by exact text. Giving page entrance its
own token means changing the drill-in animation, a visible change to every navigation. Held for Dave's word with the rest of motion.

Also not applied, because the pick is held by a picture disagreement, not a law: `--t-h1` 30 and `--t-title` 30 (title size, one of Dave's five),
`--screen-x` and `--r-card` (see the table above). RE-TESTED 2026-12-18 against the kept set as built: `--t-h1` 30 and `--t-title` 30 TOGETHER pass
`src/laws` (65 files, 1042 tests) but FAIL 2 tests in `src/today/headlineScale.test.tsx` (the "chip numbers go up one ramp step, 20 to --t-title (26)" test and
the "step fades out as Larger Text rises ... exactly the old 34 x scale at 1.4" test), because that file pins the Today header's step to `--t-title` 26 and
`--t-h1` 34. The other nine test files that mention the title tokens pass. So a title size of 30 needs that file changed with it: Dave's verdict, then
Alfred's, never edited around. Ruling on the five arrives first.

## Not built, and why

- H1, H2, H3: held by the spec. Pictures for all three are now in `docs/designs/workout/` (see above); Alfred takes them to Dave.
- M012 header (tile and wordmark in Poppins): waits with H1.
- `--shadow-card` fine:26 ("0 4 16 at 8%"): pinned `none` by `warmPalette.test.ts` ("one shadow") and the render shows hairline cards with no shadow. Not applied.
- Tone pairs (ink, mute, line, warn, good, bad): `warmPalette.test.ts` pins the warm hexes and `colourKey` the semantic colours (the H3 area). Not applied.
- fine:17 icon family: collides with the filled-icon rules (L5, section AZ). Not applied.
- M007 row height 62 against CLAUDE.md's 64px Notes row: HELD above (render says 56.5).
- G4 Compact density: tokens not yet defined; waiting on the margin, row-height and action-height question, since two of the five Compact values derive from them.
- Density setting screen is P8.
- Light and dark must differ in colour only: size, motion and density tokens live in `:root`.

## Open facts a future seat needs

- Step 2 full suite (this branch): 1106 of 1108 files, 13966 tests passed, 20 failed: the 19 below plus `headlineScale.test.tsx` (the `--tap-min` collision above, reverted; it passes again).
- `ChatFlow.tools.test.tsx` (19 of 40 fail): CAUSE FOUND, not P1, not a product bug. The file hard-codes dates in October 2026 (a task due
  `2026-10-29`, moved to `2026-10-30`, one due `2026-10-31`), and the product rejects any date more than 14 days in the past
  (`src/chat/tools/propose.ts:37-40`, `checkDay`: "That date is more than two weeks ago or five years ahead, so the year is probably wrong").
  Every write the test scripts is refused once the real date passes the latest hard-coded date plus 14 days. Proof: the same file, copied and
  run under a pinned clock, passes 40 of 40 at 2026-10-26 and at 2026-11-13, and fails 18 of 40 at 2026-11-14 and 19 of 40 at 2026-12-17. It has
  been failing on every branch since 2026-11-14. CLAUDE.md already names this class ("A test must not hard-code a date. Read the clock.").
  Fix, not made here (it is another seat's test and Dave said report): derive the dates from `todayISO()` plus 3 or 4 days and build the
  expected card text from the same dates. 29 ISO dates and 11 "Oct NN" labels in `ChatFlow.tools.test.tsx`.
- The TV guide (frozen) reads none of the changed tokens inside its own region, but rows inside it draw through shared rules. N3 wants a look at it
  before P1 merges; that look is Dave's, with this branch rendered, and has not been done.
