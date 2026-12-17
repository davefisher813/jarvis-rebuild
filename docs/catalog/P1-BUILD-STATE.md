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
| 1 | G1 focus ring (Appendix H.1): tokens, one global rule, Hub's own ring removed, red focus borders removed | done, see notes | this commit |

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

Filled in as steps run.

## Not built, and why

Filled in as steps run.
