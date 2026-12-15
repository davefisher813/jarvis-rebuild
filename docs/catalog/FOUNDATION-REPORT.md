# Foundation Report: The Visual Catalog and Its System

Order: Alfred, Dec 14, 2026, relaying Dave ("let's start with building a full out visual catalog ... set this foundation properly").
Filed: Dec 15, 2026, with the law-enforcement system Dave ordered the same night (section 4). Branch: `claude/funny-johnson-9tmt8k`. Not merged; Alfred lands it after checking.

Nothing in the live app's behaviour changed. Its build pipeline did: `npm run build` now runs the gate before `vite build` and stamps a release manifest after it, as the orders asked. The gate takes about 16 seconds and passes on this branch.

## 1. The Kit

- **Tokens.** The kit is the token blocks of `jarvis-app/src/styles/jarvis-design-system.css`: `:root` and the two theme blocks. 200 named values (type faces, sizes, weights, tracking, line heights, spacing, radii, text colours, grounds, meaning colours, health and workout hues, shadows, motion). No new token was added and no value was changed. Printed in full, both themes, in [KIT.md](KIT.md).
- **Faces.** `jarvis-app/src/kit/faces.ts`. A control's face is the first class it wears. 31 kit faces, each with its kind, what it is for and its source: every face the workout module's surfaces wear, live and preview. 116 standing faces: the rest of the app's, registered as they stood on Dec 15, may only shrink.
- **The module's own styles.** `jarvis-app/src/kit/kit.css`: the Asked Against Done grid (`.k-vs`) and the signup's share lines (`.k-share-line`). Kit names only; the gate allows this file no hand-typed value. Loaded by the catalog bench only; the app does not import it yet.
- **Shared pieces.** Primary button, secondary button, section capsule, quiet text action, card, row, the Now card (set row), field row, PR chip, capture bar. Each is cut from a real render of the surface it names: [PIECES.md](PIECES.md).

## 2. The Book

`docs/catalog/` is the book. What a person decides lives in one file, `jarvis-app/src/catalog/catalogSpec.ts`: the surfaces, their doors, the states each may be drawn in, the source of each look (Dave's ruling with its date and words, his Dec 14 order, or "as it stands today"), the pieces and the picks. Everything a machine can check is measured and printed by `jarvis-app/tools/catalog/build-book.mjs`:

- [LEDGER.md](LEDGER.md): one line per surface. Renders on file, whether each is current (its component files hash as they did when it was taken), the faces worn (and whether all are kit faces), the kit names used and the hand-typed values in the rules that draw it. All of it measured off the real DOM and the real stylesheets in the browser.
- [RULES.md](RULES.md): every rule, its kind, its check and this run's proof, UNENFORCED at the top. [OVERRIDES.md](OVERRIDES.md): Dave's ledger.
- `surfaces/`: one entry per surface: what it is, its sources, every state with its dark and light render, what it measured.
- [NEEDS-DAVE.md](NEEDS-DAVE.md), [KIT.md](KIT.md), [PIECES.md](PIECES.md), [README.md](README.md).

15 surfaces, 39 states, 78 renders (every state in both themes) with a page record each, and 20 piece cuts, all on file.

| Door | Surfaces |
|---|---|
| Coach | 1 Client List (preview), 2 Client Page (preview), 3 Program Builder (live), 4 Assign (preview), 5 Plan from a Document (live) |
| Client | 6 Signup (preview), 7 Today (preview), 8 The Workout (live), 9 Exercise Page (live), 10 Finish (live) and Finish, Asked Against Done (preview), 11 History (live) |
| Dave | Health, Workout First (live); Workout on the Calendar (live, the frozen TV guide); Log by Voice (live). Where his door is the same component as the client's (the workout, the exercise page, the receipt, history, the builder), the entry says so instead of rendering it twice. |

**Live** means the render is the real screen, opened through its real flow with seeded data. **Preview** means a new surface built as a real component in `jarvis-app/src/doors/` (kit names only) and rendered from there; the app does not open it yet. Every render is taken in Chromium at 390 wide, device scale 2, through the app's real stylesheets, on one fixed clock (Friday, Dec 18, 2026, 10:30 AM), so a render is the same picture every time.

The preview data is four sample clients (Maya Chen, Jordan Reyes, Sam Okafor, Priya Nair) in `jarvis-app/src/bench/catalogPeople.ts`. They are made-up people for the pictures, not records.

The walls hold in the previews: plan and log are separate objects (Asked Against Done reads one against the other, never merges them); a missed day says Missed once, plainly; the signup says what the coach sees and never sees before Share; gold appears only on a PR.

## 3. The Board

`docs/catalog/board.html`: one page, every render, by door (Coach, Client, Dave), each labelled surface and state, a Dark and Light switch, Needs Dave at the top, the pieces at the foot. Text size is pinned for iPhone. The board's own style uses kit names only, and the gate checks it on every build (`board.kit-only`, `preview.text-size-pinned`).

Also published as a private page for the phone: https://claude.ai/artifact/DQYbo9VCCHNiswG4muZsHk (owner-only until shared from claude.ai; this server cannot share it).

## 4. The Gates and the Law-Enforcement System

Dave's second order of Dec 14 (via Alfred) put law enforcement into the foundation. It is built into the gate and the book's structure. The gate is `jarvis-app/tools/kit-gate.mjs`. It runs:

- before every build: `npm run build` is now `node tools/kit-gate.mjs && vite build && node tools/kit-gate.mjs --stamp`
- as the law `jarvis-app/src/laws/kitGate.test.ts`

The full run takes about 16 seconds here.

### Guarantee 1: one registry, every rule accounted for

`jarvis-app/src/catalog/rulesSpec.ts` holds 24 rules. Each carries:

- its kind: Number, Shape and Look, or Dave's Eye
- what it says
- its source: Dave's ruling or order with its date and words, or the record it stands on
- its check, or the reason in words why it has none

Each check carries its own planted faults and clean cases. The book prints all of it in [RULES.md](RULES.md), with an UNENFORCED section at the top, in plain sight. The gate refuses a rule with no check and no mark: there is no fourth state.

**Enforced and proved alive on this run (16):**

- **The kit:**
  - no hand-typed value
  - every source control on a registered face
  - every control on a captured page on a kit face
  - catalog states named
- **The book:**
  - every render on file
  - every render current with its component
  - the board kit-only
  - previews pin their text size
- **The system itself:**
  - checks are separate
  - Dave's ledger is append-only
- **The module's walls:**
  - gold is a PR only
  - a missed workout said once, no shaming words
  - no readiness score or verdict
  - what the coach sees is stated before Share
- **House rules:**
  - the TV guide frozen
  - the word after a leading number capitalized

**UNENFORCED (8), each with its reason in RULES.md:**

- Plan and log never the same object: no machine check yet; holds by construction in the previews.
- Client data never reaches Dave's record: nothing is wired, so there is no data path to check.
- The full colour code: held by a CI law, not proven alive by the gate. Gold alone is enforced.
- One grey per row: held by CI jsdom checks, not proven alive by the gate.
- Clean rows: held in parts by CI laws, not proven alive by the gate.
- Prefill: held by component tests, not proven alive by the gate.
- The HAiGEN mark: the asset is not in the repo.
- "Extremely high end": Dave's eye; no render is signed yet.

### Guarantee 2: the checker is separate

The checks live in `jarvis-app/tools/checks/`, one file per check (17).

- **What a check reads:**
  - the finished surface
  - the shipped source and stylesheets as written
  - the registries (`faces.ts`, `catalogSpec.ts`, `rulesSpec.ts`)
- **The finished surface:** the camera now takes two exposures of every page at the same moment.
  - the picture
  - a page record (`docs/catalog/snapshots/*.json`): every word and control the browser drew, with its classes, resolved colours, type and box, the page's resolved kit values, and the hash of the component files the render was taken of
- **The camera grades nothing.** It used to refuse a wrong face itself. That check is now `dom.kit-faces`, reading the page record.
- **What a check may not touch:**
  - the app's code
  - the camera
  - the printer
  - the gate
  - the camera's own measurements (`renders.json`)
- **Enforcement:** `gate.checker-separate` parses every check file and refuses any import or file read outside that list. It is a rule like any other, with its own planted faults.
- **One shared reader:** `kit.hand-typed` and `board.kit-only` share a source reader inside `tools/checks`. The book's printer now imports that reader from the checks, not the other way round.

### Guarantee 3: every check proves it is alive

Each check runs alone in its own thread, in three steps on every run:

1. It measures each of its planted faults. Each one must be refused.
2. It measures each of its clean cases. Each one must pass.
3. Only then does it measure the real book.

The outcomes:

- **A planted fault let through:** the check is dead and its rule counts as unenforced. Unmarked, that fails the build.
- **A clean case refused:** the check is sick, and the build is blocked.
- **Every real target refused (3 or more of them):** the check is sick, and the build is blocked.
  - One exemption: the eye check. An unsigned book is the honest state before Dave looks, and that rule is marked UNENFORCED.

This run: every check refused every planted fault (37 in all, across 17 checks) and passed every clean case (18 in all). RULES.md prints the counts per rule.

### Guarantee 4: the gate fails shut, and overrides are on the record

- **Fails shut:**
  - A missing check, a check that throws or a check that runs past its time is a refusal. The limit is 120 seconds, or 300 for the type-check.
  - There is no flag that skips a check. The law pins the build script and the gate's four flags, and allows no environment switch.
  - A mark cannot excuse what an alive check finds.
  - A mark kept on a rule whose check now passes is refused as stale.
- **Manifest:**
  - Each run deletes the last manifest first and writes a new one only when it passes.
  - `--stamp` writes `dist/release-manifest.json` and prints it: the commit, the enforced rules, the UNENFORCED rules by name, and Dave's overrides in force.
  - With no manifest from a passing run, the stamp refuses and the build fails.
  - It carries rule names and ids only, no reasons or quotes, because `dist` is served publicly.
- **Dave's ledger:** `jarvis-app/src/catalog/dave-ledger.jsonl`, printed as [OVERRIDES.md](OVERRIDES.md).
  - Append-only. Each entry is numbered, dated, chained to the one before it by hash and sealed by its own.
  - On every build, `ledger.chain` checks the chain, and checks that every earlier version git holds is the start of the file now.
  - An override names a rule, a scope (a render or a pattern), a date, Dave's words, who relayed them, and an optional expiry. It waives only the findings in its scope, until it expires, and only while the chain holds.
  - An eye entry signs one render by its picture's hash, so a changed render is unsigned again.
  - The only writer is `node tools/dave-ledger.mjs`. Today the ledger holds its genesis entry and nothing else.
  - What the chain cannot prove: that Dave said it. It proves nothing was changed after it was written. Each entry names who relayed it, and the commit names who added it.

### Planted-fault proof for the gates themselves

Each fault below was planted in the real tree, then the real gate was run, then the fault was reverted. The output is verbatim, trimmed to its refusal lines. The full outputs are kept with this session's proof files.

| # | Planted | The gate said | Exit |
|---|---|---|---|
| 1 | A rule's `unenforced` mark removed | `walls.plan-log-separate: UNENFORCED AND UNMARKED: no check enforces it.` | 1 |
| 2 | A dead check: `dom.gold-pr` measures nothing | `colour.gold-pr-only: UNENFORCED AND UNMARKED: DEAD CHECK: dom.gold-pr let planted fault 1, 2 through.` | 1 |
| 3 | A sick check: `dom.no-verdict` also flags "Upper" | `walls.no-verdict: SICK CHECK: dom.no-verdict refuses its own clean case (clean case 1: planted: "Upper A" says "Upper").` | 1 |
| 4 | A sick check: `dom.gold-pr` refuses every real page | `colour.gold-pr-only: SICK CHECK: dom.gold-pr refuses every one of the 78 things it measured` | 1 |
| 5 | A check that never answers (an endless loop in `tv.frozen`) | `tv.frozen: TIMED OUT: tv.frozen ran past its 120s. The gate fails shut.` | 1 |
| 6 | A check file deleted (`board.pinned`) | `preview.text-size-pinned: MISSING CHECK: tools/checks/board.pinned.mjs is not there. The gate fails shut.` | 1 |
| 7 | A check that throws | `walls.no-verdict: BROKEN CHECK: dom.no-verdict threw: Error: planted: the check is broken` | 1 |
| 8 | A passing rule marked unenforced by hand | `tv.frozen: STALE MARK: the check is alive and passes on all 2 targets, yet the rule is marked unenforced.` | 1 |
| 9 | A check importing the camera's code | `tools/checks/dom.gold-pr.mjs imports tools/catalog/measure.mjs, which is not a registry` | 1 |
| 10 | A hand-typed colour in `kit.css`, a `glow-btn` face, a "celebrating" state | `src/kit/kit.css:38 colour .k-planted { color: #123456 } (this file may carry none)`; `<button className="glow-btn ..."> wears a face src/kit/faces.ts does not register`; `... types '"done" \| "rest" \| "missed" \| "workout" \| "first-run"' and '"celebrating"' have no overlap.` | 1 |
| 11 | A component edited after its render | `client.today--done--dark: src/doors/client/ClientToday.tsx changed since this render; re-render (npm run catalog)` (10 findings) | 1 |
| 12 | One word of the ledger's genesis entry edited | `entry 1: its content does not match its seal (edited after it was written)` | 1 |
| 13 | `--stamp` after a failed gate run | `STAMP REFUSED: no manifest from a passing gate run.` | 1 |
| 14 | "Don't Break Your Streak" put on the real Client Today, re-rendered | `client.today--missed--dark: "Don't Break Your Streak" says "Don't Break"` (4 findings) | 1 |
| 15 | The same, with `walls.missed-once` marked unenforced to dodge it | `4 finding(s) on the real book (an unenforced mark cannot excuse what an alive check finds; only Dave can, in his ledger)` | 1 |
| 16 | The same, with a ledger override written for the test (words: "PLANTED TEST, not Dave's words"), scope `client.today--missed--*` | `gate: passed ... 1 waived by Dave`; the manifest printed `DAVE'S OVERRIDES IN FORCE (2): walls.missed-once on client.today--missed--dark (ledger entry 2, 2026-12-15, scope client.today--missed--*, until 2026-12-16)` | 0 |
| 17 | The same, with the override already expired | `walls.missed-once: 4 finding(s) on the real book` | 1 |
| 18 | The ledger rewritten with a fresh genesis, re-sealed so its own chain is valid (run after the commit) | `the ledger as committed at 9fd9fe7b18 is not the start of the ledger now: an entry was edited or taken out` | 1 |

Every plant was reverted. The test override was removed with the restored file before anything was committed. Each check's own planted faults run inside every gate run.

**Reverted, the full build passes and stamps the release:**

```
gate: passed in 16.1s. 24 rules: 16 enforced, 0 waived by Dave, 8 unenforced (marked), 0 refused. Every check proved alive (faults refused, clean cases passed).
✓ built in 1.54s
RELEASE MANIFEST  4c4017faec  gated 2026-12-15T03:53:12.973Z
  16 of 24 rules enforced and alive
  UNENFORCED (8):
    - walls.plan-log-separate  Plan and Log Are Never the Same Object
    - walls.client-data-private  Client Data Never Reaches Dave's Own Record
    - colour.code  Every Workout Colour Has One Meaning
    - type.one-grey  One Grey per Row
    - rows.clean  Clean Rows
    - logging.prefill  The Next Set Is Prefilled
    - brand.mark  The HAiGEN Mark
    - look.high-end  Extremely High End, Professional, Super Clean
  DAVE'S OVERRIDES IN FORCE: none
EXIT 0
```

### What changes for whoever works on the app

- **Editing a catalogued component blocks the build until the book is re-rendered.** Run `CHROMIUM_PATH=/opt/pw-browsers/chromium npm run catalog`. The catalogued components are the 15 surfaces' files, including the live `GymFlow.tsx`, `SessionScreen.tsx`, `HealthBody.tsx`, `YourDay.tsx` and `QuickCapture.tsx`. This is the "renders current" rule doing its job, but it is a new cost on every edit to those files.
- **Not seen by that rule:** a change in a shared stylesheet or a shared child component. The book names only each surface's own files.
- **"Ready to Train" on Dave's Health page is worded close to a verdict.** It is the eyebrow over the Start card (`HealthBody.tsx:175`). The first version of the no-verdict check flagged it. I read it as naming the next workout, not judging the body, so I narrowed the check to sentences about the person, and the live copy is unchanged. Whether that wording stays is Dave's call.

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
- **What the page checks read:** words and colours as the browser drew them on the 78 catalogued renders. A surface outside the book is not measured. The shame and verdict checks are word lists: a new phrasing they do not list passes.
- **The ledger is tamper-evident, not signed.** It cannot prove Dave wrote an entry (section 4).
- **Vercel:** the gate imports `.ts` files directly, which needs Node 22.18 or later (type stripping on by default). CI runs Node 22. I could not see which Node Vercel builds with; if it is older, the build fails at the gate, shut, not open.
- **Only the workout module is catalogued.** The other 116 standing faces and every other screen of the app are registered as they stand, not catalogued.
- **Picks show the current render only** (above).
- **The live screens are rendered with seeded data on the catalog bench,** not inside the full app shell (no tab bar, no top-level page frame). The surface itself is the real component through its real flow.

## 8. Files

- `jarvis-app/src/kit/`: `faces.ts`, `kit.css`, `gate-baseline.json`
- `jarvis-app/src/catalog/catalogSpec.ts`: the book's source
- `jarvis-app/src/doors/`: the new surfaces (`doorsModel.ts`, `AskedVsDone.tsx`, `coach/ClientList.tsx`, `coach/ClientPage.tsx`, `coach/AssignSheet.tsx`, `client/ClientToday.tsx`, `client/SignupShare.tsx`, `client/FinishAsked.tsx`)
- `jarvis-app/src/bench/catalog*.ts(x)`, `jarvis-app/catalog.html`: the catalog bench (dev only, not in the production build)
- `jarvis-app/src/catalog/rulesSpec.ts` (the rule registry), `dave-ledger.jsonl` (Dave's ledger)
- `jarvis-app/tools/kit-gate.mjs` (the gate), `jarvis-app/tools/checks/` (17 checks, the worker, two readers), `jarvis-app/tools/dave-ledger.mjs` (the ledger's only writer)
- `jarvis-app/tools/catalog/render.mjs`, `snapshot.mjs`, `measure.mjs`, `build-book.mjs`
- `jarvis-app/src/laws/kitGate.test.ts` (runs the gate, pins the build script and the gate's flags, accounts for every rule), `catalogBook.test.ts` (also: RULES.md prints every rule and every UNENFORCED one); `laws.test.ts` lists the catalog bench as not app code and the doors as built but not yet opened, each with its reason
- `jarvis-app/package.json`: `build` runs the gate and stamps the release; `kit-gate` and `catalog` scripts added
- `docs/catalog/`: the book, the renders and page records, the board, this report

To refresh everything: `cd jarvis-app && CHROMIUM_PATH=/opt/pw-browsers/chromium npm run catalog`.
