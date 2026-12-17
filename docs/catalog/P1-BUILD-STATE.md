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
| 2 | Token values with no law collision and no render that contradicts them: `--w-bold` 700, `--track-h1` -0.02em, `--lh-default` 1.5, `--dur-normal` 160ms | done | this commit |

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

## Collision register (pick vs law; both sides kept, nothing changed)

Found by applying each pick alone and running `vitest run src/laws`, then the full suite on what was kept. None applied. Each needs Dave's verdict (change the law, or keep the old value).

| Token | Pick (catalog) | Current value, held by the law | Law |
|---|---|---|---|
| `--r-card` | 16px (M008, M105 preset). The render shows about 12 to 16. | 24px | `warmPalette.test.ts:211` "cards 24" |
| `--screen-x` | 22px (M006, M112 preset). The render shows 24. | `var(--s-4)` (20) | `warmPalette.test.ts:227` |
| `--section-gap` | 20px (M016, M112 preset) | `var(--s-8)` (32) | `warmPalette.test.ts:229`; also `laws.test.ts:765` (a raw px in a spacing token; `var(--s-4)` would pass that one) |
| `--dur-enter` | 160ms (M111 preset) | 260ms | `warmPalette.test.ts:283` "entries 200 to 300 ms" |
| `--tap-min` | 48px (fine:18; R2 says keep the drawn size and enlarge the tappable area to 48) | 44px | `today/headlineScale.test.tsx:101` `--tap-min: 44px`, and `:98` (a chip's `min-width` is `var(--tap-min)`). Found by the full suite, not by `src/laws`: it passed all 65 law files at 48. |

Page entrance (fine:39, R4): 180 ms ease-out as its own value. Not built: the app's page entrance is `.screen-push` on `--dur-nav`
(340ms spring), and `--dur-enter` serves the sheet entrance, whose rule `warmPalette.test.ts:284` pins by exact text. Giving page entrance its
own token means changing the drill-in animation, a visible change to every navigation. Held for Dave's word with the rest of motion.

Also not applied, because the pick is held by a picture disagreement, not a law: `--t-h1` 30, `--t-title` 30, `--t-caption` 12, `--screen-x`,
`--r-card` (see the table above). Run alone against `src/laws`, `--t-h1` 30, `--t-title` 30 and `--t-caption` 12 all PASS the laws, so
they can be applied the moment the render question is settled (laws only; the full suite has not been run on them).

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
- `ChatFlow.tools.test.tsx`: 19 of 40 tests fail, alone and in the full suite. They fail the same with the original ee7aac1 stylesheets, so they are
  not caused by P1 (this branch changes only CSS and docs). Cause not investigated. Everything else in the full suite passed at baseline:
  1107 of 1108 files, 13967 tests passed.
- The TV guide (frozen) reads none of the changed tokens inside its own region, but rows inside it draw through shared rules. N3 wants a look at it
  before P1 merges; that look is Dave's, with this branch rendered, and has not been done.
