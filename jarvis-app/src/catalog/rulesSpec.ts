// THE RULE REGISTRY (Dave's order, relayed by Alfred, 2026-12-14, guarantee 1: "every rule in the book carries its kind ... the check that
// enforces it, and the planted fault that proves the check bites, plus the clean case it must pass. A rule with no working check is marked
// UNENFORCED in the book, in plain sight. The build fails if a rule is unenforced and unmarked; no silent fourth state.")
//
// Each rule names its kind and its check. The check itself (in jarvis-app/tools/checks/) carries the planted fault and the clean case, and
// tools/kit-gate.mjs proves both on every build before it believes the check. A rule with no working check says so in `unenforced`, in
// words, and the book prints it. The gate refuses:
//   - a rule with no check and no `unenforced` mark;
//   - a rule whose check is missing, throws, runs past its time, refuses its own clean case, or refuses every real surface (a sick checker);
//   - a rule whose check is alive but marked `unenforced` while it passes (take the mark off: a mark is never kept true by hand);
//   - a rule whose alive check finds a fault on the real book, unless Dave's own override covers it (src/catalog/dave-ledger.jsonl).
// A mark cannot excuse a fault an alive check finds; only Dave can, on the record. An eye rule (one only Dave's eye can judge) is enforced
// by his signed look at the exact render; until he has signed, it is marked unenforced and says so.
//
// This file imports nothing, so node reads it directly (type stripping), as tools/kit-gate.mjs does.

/** number: a count, a value or a hash a machine can measure. shape: the structure, words or look of the finished surface, measured.
 *  eye: only Dave's eye can judge it; the machine can only hold him to the exact render he looked at. */
export type RuleKind = "number" | "shape" | "eye";

export type RuleSource =
  | { kind: "ruling"; date: string; words: string; ref: string }
  | { kind: "order"; date: string; words: string }
  | { kind: "record"; date: string; ref: string };

export interface Rule {
  id: string;
  kind: RuleKind;
  name: string;
  /** The rule, plainly. */
  says: string;
  source: RuleSource;
  /** The check in tools/checks/ that enforces it, by id; null when there is none. */
  check: string | null;
  /** In plain words: why no working check enforces it. Present means the book and every release manifest print it as UNENFORCED. */
  unenforced?: string;
  /** For an eye rule: the surfaces whose renders Dave signs. */
  surfaces?: readonly string[];
}

const ORDER = "2026-12-14";
const order = (words: string): RuleSource => ({ kind: "order", date: ORDER, words });
const COLOUR_CODE: RuleSource = { kind: "ruling", date: "2026-10-16", words: "Every colour has one fixed meaning on every workout screen: red now, green done, amber warm-up, blue cool-down, purple a standing best, gold a PR and nothing else, teal last time.", ref: "jarvis-app/src/laws/workoutColourCode.test.ts" };

const ALL_SURFACES = [
  "coach.clients", "coach.client", "coach.builder", "coach.assign", "coach.from-doc", "client.signup", "client.today", "client.session",
  "client.exercise", "client.finish", "client.finish-asked", "client.history", "dave.home", "dave.calendar", "dave.capture",
] as const;

export const RULES = [
  // ---------------------------------------------------------------- the kit and the book (the 2026-12-14 order's system)
  { id: "kit.no-hand-typed", kind: "number", name: "No Hand-Typed Design Value",
    says: "Every colour, size, weight, space and radius is a kit name. The app's older debt is listed value by value and may only shrink; the module's own files carry none.",
    source: order("ONE KIT: every colour, type size, weight, spacing, radius, card form is a named value in one kit. No hand-typed design value anywhere."), check: "kit.hand-typed" },
  { id: "kit.faces-registered", kind: "shape", name: "Every Control Wears a Registered Face",
    says: "Every control in the source wears a face registered in src/kit/faces.ts.",
    source: order("The build refuses a control whose face is not a registered kit face."), check: "kit.faces" },
  { id: "kit.faces-on-screen", kind: "shape", name: "Every Control on a Catalogued Surface Wears a Kit Face",
    says: "Measured on the finished page: every control on every render of the book wears one of the kit's own faces.",
    source: order("The build refuses a control whose face is not a registered kit face."), check: "dom.kit-faces" },
  { id: "catalog.named-states", kind: "shape", name: "A Surface Renders Only in a Named State",
    says: "The catalog draws a surface only in a state the book names; any other state does not compile.",
    source: order("The build refuses a surface rendering in a state the catalog does not name."), check: "catalog.states" },
  { id: "book.real-renders", kind: "number", name: "Every Entry Carries Its Real Renders",
    says: "Every surface, in every state the book names, in both themes, has its picture and its finished-page record on file.",
    source: order("REAL RENDERS ONLY: every catalog entry carries a real, full-fidelity render of the actual component."), check: "book.whole" },
  { id: "book.renders-current", kind: "number", name: "Every Render Shows the Component as It Is",
    says: "Each render was taken of the component file as it is now (by hash); a component changed since its render needs a new one.",
    source: order("Statuses generated from code wherever a machine can check, never kept true by hand."), check: "book.current" },
  { id: "board.kit-only", kind: "number", name: "The Board Uses the Kit Only",
    says: "The visual board's own style names kit values only.",
    source: order("No hand-typed design value anywhere, not in the app, not in the catalog, not in a preview."), check: "board.kit-only" },
  { id: "preview.text-size-pinned", kind: "shape", name: "A Preview Pins Its Text Size",
    says: "Every page sent to Dave pins its text size, so his phone shows it at the size the app draws.",
    source: { kind: "record", date: "2026-10-05", ref: "CLAUDE.md, Previews sent to Dave must pin their text size" }, check: "board.pinned" },

  // ---------------------------------------------------------------- the law-enforcement system itself (the second 2026-12-14 order)
  { id: "gate.checker-separate", kind: "shape", name: "A Check Never Grades Its Own Work",
    says: "A check reads only the finished surface (the page record, the picture, the shipped files) and the registries. It never imports the app's code, the camera, the printer, or the camera's own measurements.",
    source: order("THE CHECKER IS SEPARATE: a check re-measures from the finished surface itself and never reuses the builder's own numbers or code path."), check: "gate.separation" },
  { id: "gate.ledger-append-only", kind: "number", name: "Dave's Ledger Is Append-Only",
    says: "Every entry in Dave's ledger is chained to the one before it by hash, numbered in order, dated, scoped and in his words; no entry is edited or removed after it is written.",
    source: order("Dave is the only authority above a rule; his overrides go in an append-only ledger in the book, scoped and dated."), check: "ledger.chain" },

  // ---------------------------------------------------------------- the module's walls (settled law in the 2026-12-14 order)
  { id: "colour.gold-pr-only", kind: "shape", name: "Gold Is a PR and Nothing Else",
    says: "Measured on the finished page: anything drawn in the kit's gold says PR.",
    source: COLOUR_CODE, check: "dom.gold-pr" },
  { id: "walls.missed-once", kind: "shape", name: "A Missed Workout Is Said Once, Plainly",
    says: "A missed workout is said once on its row, in plain words: no shaming, no punishment row.",
    source: order("A missed workout is stated once, plainly; ... no punishment rows."), check: "dom.missed-once" },
  { id: "walls.no-verdict", kind: "shape", name: "No Readiness Score or AI Verdict as Fact",
    says: "No surface shows a readiness or recovery score, or tells the person what their body is ready for.",
    source: order("No readiness score or AI verdict presented as fact."), check: "dom.no-verdict" },
  { id: "walls.share-stated", kind: "shape", name: "What the Coach Sees Is Said Before Sharing",
    says: "Before anything is shared, the signup says, above the Share button, what the coach sees and what the coach never sees.",
    source: order("What the coach sees is stated in plain words at signup."), check: "dom.share-before" },
  { id: "walls.plan-log-separate", kind: "shape", name: "Plan and Log Are Never the Same Object",
    says: "What was prescribed and what happened are separate records; one is read against the other, never merged.",
    source: order("Plan and log are never the same object."), check: null,
    unenforced: "No machine check yet. It holds by construction in the previews (src/doors/doorsModel.ts reads a PlannedDay against a logged Workout), but nothing refuses a change that merges them." },
  { id: "walls.client-data-private", kind: "shape", name: "Client Data Never Reaches Dave's Own Record",
    says: "A client's log is the client's record; it never flows into Dave's personal record.",
    source: order("Client data never flows into Dave's personal record; a client's log is the client's record."), check: null,
    unenforced: "Nothing is wired yet: the doors have no accounts, storage or sharing, so there is no data path to check. The check belongs with the wiring." },

  // ---------------------------------------------------------------- house rules the module's surfaces stand on
  { id: "tv.frozen", kind: "number", name: "The Today TV Guide Is Frozen",
    says: "The TV guide's code and style regions are byte-identical to what Dave approved.",
    source: { kind: "ruling", date: "2026-09-27", words: "For no reason are we ever getting rid of that. It should never be edited. It should never be touched.", ref: "CLAUDE.md, The Today TV guide is frozen" }, check: "tv.frozen" },
  { id: "type.number-word", kind: "shape", name: "The Word After a Leading Number Is Capitalized",
    says: "Measured on the finished page: a line that leads with a number capitalizes the word behind it (2 Blocks, never 2 blocks).",
    source: { kind: "ruling", date: "2026-10-05", words: "2 Blocks, never 2 blocks.", ref: "CLAUDE.md, The visual catalog is a hard gate" }, check: "dom.number-word" },
  { id: "colour.code", kind: "shape", name: "Every Workout Colour Has One Meaning",
    says: "Red now, green done, amber warm-up, blue cool-down, purple a standing best, gold a PR, teal last time.",
    source: COLOUR_CODE, check: null,
    unenforced: "Enforced in CI by jarvis-app/src/laws/workoutColourCode.test.ts, but that law has no planted fault the gate proves on every build, so under guarantee 3 it counts as unenforced here. Gold alone is enforced (colour.gold-pr-only)." },
  { id: "type.one-grey", kind: "shape", name: "One Grey per Row",
    says: "A row carries one grey; a row with nothing to say shows nothing; facts are spans with the dot drawn by the stylesheet.",
    source: { kind: "ruling", date: "2026-10-05", words: "Visual catalog compliance is now a HARD GATE, not a guideline.", ref: "docs/jarvis-unified/VISUAL-CATALOG-GATE.md" }, check: null,
    unenforced: "Enforced in CI by the jsdom checks in jarvis-app/src/laws/catalogSetup.ts after every component test, not proven alive by the gate." },
  { id: "rows.clean", kind: "shape", name: "Clean Rows",
    says: "No pills inside a card or a row; a row's actions live on its sheet, its swipe and its long press.",
    source: { kind: "ruling", date: "2026-10-05", words: "Clean rows. No pills anywhere inside a card or a row.", ref: "CLAUDE.md, Row actions (LOCKED)" }, check: null,
    unenforced: "No gate check yet. Parts are held by laws in CI; none is proven alive by the gate." },
  { id: "logging.prefill", kind: "number", name: "The Next Set Is Prefilled",
    says: "The next weight and reps are already in the fields; an untouched prefill logged counts as accepting it.",
    source: { kind: "ruling", date: "2026-10-17", words: "Fill it in for me, the next weight and reps are already there, I just log it.", ref: "CLAUDE.md, Gym and logging" }, check: null,
    unenforced: "Held by the gym's component tests in CI; no check on the finished surface is proven alive by the gate." },
  { id: "brand.mark", kind: "eye", name: "The HAiGEN Mark",
    says: "HAiGEN's locked H tile mark, black and white, Poppins, where the brand appears.",
    source: order("Brand: HAiGEN, the locked H tile mark (Oct 17, 2026), black and white, Poppins."), check: null,
    unenforced: "The locked H tile and Poppins are not in the repo, and no catalogued surface shows the mark yet. Needs the asset (routed through Alfred)." },

  // ---------------------------------------------------------------- Dave's eye
  { id: "look.high-end", kind: "eye", name: "Extremely High End, Professional, Super Clean",
    says: "Every render in the book is at the bar Dave set; only his eye judges it, and his signature holds for the exact render he signed.",
    source: order("The bar: extremely high end, professional, super clean. No exceptions."), check: "eye.signed", surfaces: ALL_SURFACES,
    unenforced: "Awaiting Dave's eye: no render in the book carries his signature yet." },
] as const satisfies readonly Rule[];

export type RuleId = (typeof RULES)[number]["id"];
