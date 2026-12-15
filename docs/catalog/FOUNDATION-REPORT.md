# Foundation Report: The Visual Catalog and Its System

Order: Alfred, Dec 14, 2026, relaying Dave ("let's start with building a full out visual catalog ... set this foundation properly").
Filed: Dec 15, 2026. Branch: `claude/funny-johnson-9tmt8k`. Not merged; Alfred lands it after checking.

Nothing in the live app's behaviour changed. One thing in its pipeline did: `npm run build` now runs the kit gate before `vite build` (the order asked for the gate to be wired into the build). The gate takes about 15 seconds and passes on this branch.

## 1. The Kit

- **Tokens.** The kit is the token blocks of `jarvis-app/src/styles/jarvis-design-system.css`: `:root` and the two theme blocks. 200 named values (type faces, sizes, weights, tracking, line heights, spacing, radii, text colours, grounds, meaning colours, health and workout hues, shadows, motion). No new token was added and no value was changed. Printed in full, both themes, in [KIT.md](KIT.md).
- **Faces.** `jarvis-app/src/kit/faces.ts`. A control's face is the first class it wears. 31 kit faces, each with its kind, what it is for and its source: every face the workout module's surfaces wear, live and preview. 116 standing faces: the rest of the app's, registered as they stood on Dec 15, may only shrink.
- **The module's own styles.** `jarvis-app/src/kit/kit.css`: the Asked Against Done grid (`.k-vs`) and the signup's share lines (`.k-share-line`). Kit names only; the gate allows this file no hand-typed value. Loaded by the catalog bench only; the app does not import it yet.
- **Shared pieces.** Primary button, secondary button, section capsule, quiet text action, card, row, the Now card (set row), field row, PR chip, capture bar. Each is cut from a real render of the surface it names: [PIECES.md](PIECES.md).

## 2. The Book

`docs/catalog/` is the book. What a person decides lives in one file, `jarvis-app/src/catalog/catalogSpec.ts`: the surfaces, their doors, the states each may be drawn in, the source of each look (Dave's ruling with its date and words, his Dec 14 order, or "as it stands today"), the pieces and the picks. Everything a machine can check is measured and printed by `jarvis-app/tools/catalog/build-book.mjs`:

- [LEDGER.md](LEDGER.md): one line per surface. Renders on file, whether each is current against its component's last change in git, the faces worn (and whether all are kit faces), the kit names used and the hand-typed values in the rules that draw it. All of it measured off the real DOM and the real stylesheets in the browser.
- `surfaces/`: one entry per surface: what it is, its sources, every state with its dark and light render, what it measured.
- [NEEDS-DAVE.md](NEEDS-DAVE.md), [KIT.md](KIT.md), [PIECES.md](PIECES.md), [README.md](README.md).

15 surfaces, 39 states, 78 renders (every state in both themes) and 20 piece cuts, all on file.

| Door | Surfaces |
|---|---|
| Coach | 1 Client List (preview), 2 Client Page (preview), 3 Program Builder (live), 4 Assign (preview), 5 Plan from a Document (live) |
| Client | 6 Signup (preview), 7 Today (preview), 8 The Workout (live), 9 Exercise Page (live), 10 Finish (live) and Finish, Asked Against Done (preview), 11 History (live) |
| Dave | Health, Workout First (live); Workout on the Calendar (live, the frozen TV guide); Log by Voice (live). Where his door is the same component as the client's (the workout, the exercise page, the receipt, history, the builder), the entry says so instead of rendering it twice. |

**Live** means the render is the real screen, opened through its real flow with seeded data. **Preview** means a new surface built as a real component in `jarvis-app/src/doors/` (kit names only) and rendered from there; the app does not open it yet. Every render is taken in Chromium at 390 wide, device scale 2, through the app's real stylesheets, on one fixed clock (Friday, Dec 18, 2026, 10:30 AM), so a render is the same picture every time.

The preview data is four sample clients (Maya Chen, Jordan Reyes, Sam Okafor, Priya Nair) in `jarvis-app/src/bench/catalogPeople.ts`. They are made-up people for the pictures, not records.

The walls hold in the previews: plan and log are separate objects (Asked Against Done reads one against the other, never merges them); a missed day says Missed once, plainly; the signup says what the coach sees and never sees before Share; gold appears only on a PR.

## 3. The Board

`docs/catalog/board.html`: one page, every render, by door (Coach, Client, Dave), each labelled surface and state, a Dark and Light switch, Needs Dave at the top, the pieces at the foot. Text size is pinned for iPhone. The board's own style uses kit names only; the printer runs the gate's check on it and refuses it otherwise.

Also published as a private page for the phone: https://claude.ai/artifact/DQYbo9VCCHNiswG4muZsHk (owner-only until shared from claude.ai; this server cannot share it).

## 4. The Gates

`jarvis-app/tools/kit-gate.mjs` runs before every build (`npm run build`) and as the law `jarvis-app/src/laws/kitGate.test.ts`. A second law, `catalogBook.test.ts`, fails if any surface, state or theme in the book has no render on file, or the ledger and board were not re-printed.

1. **Hand-typed design values.** Any colour, size, weight, space or radius typed by hand outside the kit, in CSS, or as a colour or pixel string in TypeScript. The app's debt from before the kit (709 values in 18 files) is recorded value by value in `jarvis-app/src/kit/gate-baseline.json`; it may only shrink, and the law holds the ceiling. The module's own files (kit, doors, book, catalog bench) may carry none.
2. **Control faces.** Every control in the source (button, input, textarea, select, role="button") must wear a registered face. The renderer checks the real DOM too: every control on every render must wear a kit face.
3. **Named states.** The catalog's renderers are typed by the book, so a renderer that draws a state the book does not name is a compile error, and the gate type-checks the catalog program on every build. The catalog bench and the renderer also refuse an unnamed state at run time.

### Gate proof

Planted, run, refused, reverted. Output verbatim.

**A hand-typed colour and size in the kit, a hand-typed space in an app stylesheet, and a button with an invented face, through `npm run build`:**

```
> build
> node tools/kit-gate.mjs && vite build

KIT GATE: REFUSED (3)

HAND-TYPED VALUE: src/kit/planted.css types 2 design value(s) by hand that the kit does not allow (this file may carry none). Use a kit name.
    src/kit/planted.css:1  colour  .k-planted { color: #3A7BFF }
    src/kit/planted.css:1  length  .k-planted { padding: 13px }

HAND-TYPED VALUE: src/styles/components.css types 1 design value(s) by hand that the kit does not allow (over its baseline). Use a kit name.
    src/styles/components.css:8043  length  .k-planted-app { margin-top: 13px }

UNREGISTERED FACE: <button className="glow-btn ..."> at src/doors/Planted.tsx:2. Register it in src/kit/faces.ts, or wear a kit face.

exit 1
```

**A renderer drawing a state the book does not name ("celebrating" on Signup), through `npm run build`:**

```
> build
> node tools/kit-gate.mjs && vite build

KIT GATE: REFUSED (1)

UNNAMED STATE OR TYPE ERROR IN THE CATALOG: src/bench/catalogPreviews.tsx:56  This comparison appears to be unintentional because the types '"before"' and '"celebrating"' have no overlap.

exit 1
```

**A button with an invented face planted on the real Signup screen, refused on the rendered DOM:**

```
REFUSED:
client.signup--before--dark: control face not in the kit: glow-btn (Maybe Later)
client.signup--shared--dark: control face not in the kit: glow-btn (Maybe Later)
exit 1
```

**Reverted, the same build passes:**

```
kit gate: passed in 14.3s. 1409 controls, all on 147 registered faces; 709 hand-typed values, none over the baseline; catalog states all named.
✓ built in 1.38s
exit 0
```

## 5. Needs Dave

Plain choices, each tied to its real renders, the first always as it is today. None is picked. On the board and in [NEEDS-DAVE.md](NEEDS-DAVE.md).

1. **Asked numbers' colour** in Asked Against Done: A. white, as built; B. teal (teal already means Last Time).
2. **How a missed workout reads:** A. the word Missed in plain grey, as built; B. in amber (amber already means warm-up and due now).
3. **The live receipt shows a new PR in green.** The colour code says gold is a PR and nothing else: A. leave it green; B. gold.
4. **Where a coached client sees Asked Against Done when they finish:** A. not at all (the live receipt as it is); B. a section in the live receipt for a workout from a coach's plan; C. its own sheet after the receipt, as previewed.
5. **Does the builder keep the training buttons for a coach?** (Start, Same as Last Time, Log a Past Workout, the coach's own Last numbers): A. the same editor as it is; B. hidden on the coach's door.
6. **After a set is logged from the capture bar, where is it said back?** The toast with Undo is painted under the still-open capture box today: A. as it is; B. the box closes first, then the toast; C. said back inside the box, with Undo, before it closes.

The picture page shows each pick with the current render. Renders of the other choices were not made: that is the next step once the list is agreed.

### Needs Alfred (not Dave's homework)

- **The H tile mark and Poppins.** Neither is in the repo, and the Drive folder "HAiGEN — Designs" holds wordmark explorations, not the locked H tile. Nothing was invented. Where the mark appears on these surfaces, and how "Poppins" (brand) sits with ALFRED-ORDERS rule 9 (the app's font is sacred, system SF), is a call for Alfred to route.

## 6. Found on the Live App, Not Changed

The order keeps the live app as it is, so these are reported, not fixed:

- **The receipt's PR chip is green** (pick 3).
- **The set logged from the capture bar is said back under the open box** (pick 6; the known toast-under-sheet issue, CLAUDE.md 2026-10-13).
- **A section head capsule hides the first hairline of the card below it.** On Client List, the divider between the first two rows is not painted. Measured in Chromium: remove the head's capsule (`see-all pill-action`) and the hairline returns. The Client List uses the same markup as the app's Areas, Assistants and Your Areas heads; I did not check those screens, and it is not checked on the phone.
- **A row truncates on the live builder:** Bulgarian Split Squat reads "1:30 Re..." and "Last 4..." at 390 (Linux Chromium has no SF font and runs wider, so the phone may differ).

## 7. What Is Not Covered

Said plainly, so nothing here is mistaken for done:

- **Not seen on Dave's phone.** Every render is Linux Chromium. No SF font there, so text may run wider than on his phone.
- **The doors are not wired.** The coach and client doors are real components rendered in the catalog with sample data. There is no route to them, no accounts for clients, no sharing, no stored assignment, no database table. Signup's Share does nothing outside the picture. Wiring is after Dave picks from the board.
- **The debt is not paid.** 709 hand-typed values in 18 app files remain, held at the baseline. The kit gate stops them growing; it does not remove them.
- **What the gate does not check:** layout geometry (width, height, position, flex basis), border widths, unitless line heights, opacity, z-index, durations, and numbers in JSX attributes (icon sizes). Faces are read from JSX controls; 2 controls whose face is computed at run time are held at the baseline. A control drawn by a third-party component is seen only on the rendered DOM.
- **Only the workout module is catalogued.** The other 116 standing faces and every other screen of the app are registered as they stand, not catalogued.
- **Picks show the current render only** (above).
- **The live screens are rendered with seeded data on the catalog bench,** not inside the full app shell (no tab bar, no top-level page frame). The surface itself is the real component through its real flow.

## 8. Files

- `jarvis-app/src/kit/`: `faces.ts`, `kit.css`, `gate-baseline.json`
- `jarvis-app/src/catalog/catalogSpec.ts`: the book's source
- `jarvis-app/src/doors/`: the new surfaces (`doorsModel.ts`, `AskedVsDone.tsx`, `coach/ClientList.tsx`, `coach/ClientPage.tsx`, `coach/AssignSheet.tsx`, `client/ClientToday.tsx`, `client/SignupShare.tsx`, `client/FinishAsked.tsx`)
- `jarvis-app/src/bench/catalog*.ts(x)`, `jarvis-app/catalog.html`: the catalog bench (dev only, not in the production build)
- `jarvis-app/tools/kit-gate.mjs`, `jarvis-app/tools/catalog/render.mjs`, `measure.mjs`, `build-book.mjs`
- `jarvis-app/src/laws/kitGate.test.ts`, `catalogBook.test.ts`; `laws.test.ts` lists the catalog bench as not app code and the doors as built but not yet opened, each with its reason
- `jarvis-app/package.json`: `build` runs the gate; `kit-gate` and `catalog` scripts added
- `docs/catalog/`: the book, the renders, the board, this report

To refresh everything: `cd jarvis-app && CHROMIUM_PATH=/opt/pw-browsers/chromium npm run catalog`.
