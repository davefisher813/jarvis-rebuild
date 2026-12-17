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
| 0 | Baseline and this file | in progress | |

## Collision register (pick vs law; both sides kept, nothing changed)

Filled in as steps run.

## Not built, and why

Filled in as steps run.
