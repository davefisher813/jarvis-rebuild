// THE BOOK'S SOURCE (Dave's order, relayed by Alfred, 2026-12-14: "let's start with building a full out visual catalog ... set this
// foundation properly"). One entry per surface of the workout module and per shared piece. What a person writes here is only what a machine
// cannot know: the surface's name, its door, the states it may be drawn in, and the SOURCE of what it looks like (Dave's ruling with its
// date, or "as it stands today"). Everything a machine can check (the kit names a render actually uses, the faces it wears, whether the
// component exists, whether the render is current) is measured by tools/catalog and written into docs/catalog by the generator, never here.
//
// This file imports nothing, so node reads it directly (type stripping), the same way tools/build-legal.mjs reads src/legal/content.ts.
//
// THE THIRD GATE lives on these lists: a surface may only be drawn in a state named below. The catalog bench refuses any other state on the
// page, tools/catalog/render.mjs refuses to render one, and `CatalogState<S>` makes the compiler refuse one in code.

export type Door = "coach" | "client" | "dave";

/** Where the look comes from. A ruling carries his words and its date; "as-is" means it stands as the app draws it today, not yet picked. */
export type Source =
  | { kind: "ruling"; date: string; words: string; ref: string }
  | { kind: "order"; date: string; words: string }
  | { kind: "as-is" };

export interface StateDef { id: string; name: string; what: string }

export interface SurfaceDef {
  id: string;
  door: Door;
  /** The surface's number in the 2026-12-14 order (1 to 11); Dave's door has none. */
  num?: number;
  name: string;
  /** live: the app draws this today, and the catalog renders the real thing. preview: new, built as a real component in src/doors and rendered
   *  from there; the app does not open it yet. */
  kind: "live" | "preview";
  /** The component that draws it, from jarvis-app/. */
  component: string;
  what: string;
  states: readonly StateDef[];
  sources: readonly Source[];
  /** Dave's door: the client door's surfaces that are the same component for him, said instead of rendered twice. */
  sameAs?: readonly string[];
}

const ORDER = "2026-12-14";
const order = (words: string): Source => ({ kind: "order", date: ORDER, words });

// Rulings already on the record, cited where they govern a surface. Each names where it is written down.
const R = {
  colourCode: { kind: "ruling", date: "2026-10-16", words: "Every colour has one fixed meaning on every workout screen: red now, green done, amber warm-up, blue cool-down, purple a standing best, gold a PR and nothing else, teal last time.", ref: "jarvis-app/src/laws/workoutColourCode.test.ts" },
  board: { kind: "ruling", date: "2026-10-17", words: "The spacing and format is all messed up. It's not scaled accordingly and doesn't look like the preview.", ref: "jarvis-app/src/laws/workoutBoard.test.ts (the approved board, 2026-10-16)" },
  prefill: { kind: "ruling", date: "2026-10-17", words: "Fill it in for me, the next weight and reps are already there, I just log it.", ref: "CLAUDE.md, Gym and logging" },
  cleanRows: { kind: "ruling", date: "2026-10-05", words: "Clean rows. No pills anywhere inside a card or a row.", ref: "CLAUDE.md, Row actions (LOCKED)" },
  oneGrey: { kind: "ruling", date: "2026-10-05", words: "Visual catalog compliance is now a HARD GATE, not a guideline.", ref: "docs/jarvis-unified/VISUAL-CATALOG-GATE.md" },
  speechBox: { kind: "ruling", date: "2026-10-31", words: "What a line is FOR comes before filing: a workout set goes to the live session's lift or to today's Quick Log workout, with Undo.", ref: "CLAUDE.md, The speech box" },
  voiceLog: { kind: "ruling", date: "2026-10-17", words: "Voice logging is the adopted standard: a Log phrase starts it, the set is read back, he confirms, Undo after.", ref: "CLAUDE.md, Gym and logging" },
  workoutFirst: { kind: "ruling", date: "2026-10-09", words: "Connect the workout to a program OR save it as a new program. The program emerges from behavior.", ref: "jarvis-app/src/gym/GymFlow.workoutFirst.test.tsx" },
  tvGuide: { kind: "ruling", date: "2026-09-27", words: "For no reason are we ever getting rid of that. It should never be edited.", ref: "CLAUDE.md, The Today TV guide is frozen" },
  healthLanding: { kind: "ruling", date: "2026-09-14", words: "Your week, in view.", ref: "jarvis-app/src/brain/HealthBody.tsx (the approved Health design)" },
} as const satisfies Record<string, Source>;

export const SURFACES = [
  // ---------------------------------------------------------------- the coach's door
  {
    id: "coach.clients", door: "coach", num: 1, name: "Client List", kind: "preview", component: "src/doors/coach/ClientList.tsx",
    what: "The roster. Each client with this week's one-line picture.",
    states: [
      { id: "first-run", name: "First Run", what: "No clients yet: the list is its head and the one way to add a client." },
      { id: "normal", name: "This Week", what: "Four clients, each with the week's line: done of planned, and the one change worth saying." },
      { id: "missed", name: "A Missed Workout", what: "One client missed a planned day this week; it is said once, plainly, on that client's line." },
    ],
    sources: [order("Client list: roster, each client with this week's one-line picture."), R.cleanRows],
  },
  {
    id: "coach.client", door: "coach", num: 2, name: "Client Page", kind: "preview", component: "src/doors/coach/ClientPage.tsx",
    what: "One client: the current plan, the log, and progress read back from the log; plan and log side by side.",
    states: [
      { id: "first-run", name: "Plan Sent, Nothing Logged", what: "A plan is assigned and the client has logged nothing yet." },
      { id: "normal", name: "Plan Against Log", what: "This week's days with what was asked beside what was done, and progress from the log." },
      { id: "missed", name: "A Missed Day", what: "A planned day passed with nothing logged: the day says Missed once, plainly, and nothing is counted against them." },
    ],
    sources: [order("Client page: current plan, log, progress; plan vs log side by side."), R.colourCode],
  },
  {
    id: "coach.builder", door: "coach", num: 3, name: "Program Builder", kind: "live", component: "src/gym/GymFlow.tsx",
    what: "Build a plan from the library: days, exercises, sets and reps, notes. The live program editor; the coach's door opens the same one.",
    states: [
      { id: "program", name: "The Program", what: "The program page: its days, each with its exercises counted." },
      { id: "day", name: "A Day", what: "One day's exercises with their sets and reps, ready to edit." },
      { id: "library-pick", name: "Pick from the Library", what: "Adding an exercise: the library, searched as you type." },
    ],
    sources: [order("Program builder: build a plan from the library: days, exercises, sets/reps, notes."), R.board, R.cleanRows],
  },
  {
    id: "coach.assign", door: "coach", num: 4, name: "Assign", kind: "preview", component: "src/doors/coach/AssignSheet.tsx",
    what: "Send a plan to a client, and what lands on the client's side.",
    states: [
      { id: "choose", name: "Send a Plan", what: "Which plan, to whom, from which day; nothing is sent until Send." },
      { id: "sent", name: "Sent", what: "The receipt on the coach's side, with Undo while it has not been opened." },
      { id: "landed", name: "What the Client Sees", what: "The plan as it arrives on the client's Today, from the coach, named." },
    ],
    sources: [order("Assign: send a plan to a client; what lands on the client's side.")],
  },
  {
    id: "coach.from-doc", door: "coach", num: 5, name: "Plan from a Document", kind: "live", component: "src/gym/UploadFlow.tsx",
    what: "A program sheet dropped in becomes a candidate plan, reviewed line by line before it prescribes anything.",
    states: [
      { id: "drop", name: "Drop a Sheet", what: "A photo, a screenshot or pasted text." },
      { id: "review", name: "Review Before Saving", what: "What was read, every line open to fix; nothing is saved until Looks Right." },
    ],
    sources: [order("Plan from a document: a program sheet dropped in becomes a candidate plan, reviewed before it prescribes anything.")],
  },
  // ---------------------------------------------------------------- the client's door
  {
    id: "client.signup", door: "client", num: 6, name: "Signup", kind: "preview", component: "src/doors/client/SignupShare.tsx",
    what: "What is shared with the coach, in plain words, before anything is shared.",
    states: [
      { id: "before", name: "Before Anything Is Shared", what: "What the coach sees and what the coach never sees, then Share or Not Now." },
      { id: "shared", name: "Shared", what: "The same words, now true, and where to stop sharing." },
    ],
    sources: [order("Signup: what is shared with the coach, in plain words, before anything is shared.")],
  },
  {
    id: "client.today", door: "client", num: 7, name: "Today", kind: "preview", component: "src/doors/client/ClientToday.tsx",
    what: "Today's workout waiting; a rest day shown as a rest day.",
    states: [
      { id: "first-run", name: "No Plan Yet", what: "Signed up, no plan assigned yet." },
      { id: "workout", name: "Workout Waiting", what: "Today's workout from the coach, with Start." },
      { id: "rest", name: "Rest Day", what: "A rest day, said as one." },
      { id: "done", name: "Done", what: "Today's workout logged." },
      { id: "missed", name: "Missed Yesterday", what: "Yesterday's planned workout was not logged: said once, plainly, with today's workout under it." },
    ],
    sources: [order("Today: today's workout waiting; a rest day shown as a rest day.")],
  },
  {
    id: "client.session", door: "client", num: 8, name: "The Workout", kind: "live", component: "src/gym/SessionScreen.tsx",
    what: "Exercise by exercise, the set in front of them, logged in as few taps as possible; swap or skip stated plainly.",
    states: [
      { id: "first-set", name: "The First Set", what: "The first set of the first exercise, prefilled, the cursor in the first field." },
      { id: "mid", name: "Mid-Workout", what: "Two sets logged, the third in front of them." },
      { id: "swap-skip", name: "Swap or Skip", what: "The exercise's own menu: Swap Exercise and Skip This Exercise, said plainly." },
    ],
    sources: [order("The workout itself: exercise by exercise, the set in front of them, logging a set in as few taps as possible; swap or skip stated plainly."), R.prefill, R.colourCode, R.board],
  },
  {
    id: "client.exercise", door: "client", num: 9, name: "Exercise Page", kind: "live", component: "src/gym/LiftDetailScreen.tsx",
    what: "How it is done, their history, their best (gold, PR only).",
    states: [
      { id: "history", name: "With History", what: "Six weeks of the lift, the best in gold." },
      { id: "first-time", name: "First Time", what: "A lift never logged: nothing invented." },
    ],
    sources: [order("Exercise page: how it's done, their history, their best (gold, PR only)."), R.colourCode],
  },
  {
    id: "client.finish", door: "client", num: 10, name: "Finish", kind: "live", component: "src/gym/ReceiptSheet.tsx",
    what: "The receipt: what was asked against what was done.",
    states: [
      { id: "done", name: "All Done, a PR", what: "Every exercise done, one PR in gold." },
      { id: "partial", name: "Part Done", what: "One exercise skipped: asked and done differ, and the receipt says so without a judgment." },
    ],
    sources: [order("Finish: the receipt: what was asked vs what was done."), R.colourCode],
  },
  {
    id: "client.finish-asked", door: "client", num: 10, name: "Finish, Asked Against Done", kind: "preview", component: "src/doors/client/FinishAsked.tsx",
    what: "The receipt's head with the plan's sets beside the log's, exercise by exercise: what the live receipt does not yet show.",
    states: [
      { id: "all", name: "As Asked", what: "Every exercise done as the plan asked." },
      { id: "part", name: "One Skipped", what: "One exercise skipped: it says Skipped, and nothing else." },
    ],
    sources: [order("Finish: the receipt: what was asked vs what was done."), R.colourCode],
  },
  {
    id: "client.history", door: "client", num: 11, name: "History", kind: "live", component: "src/gym/HistoryScreen.tsx",
    what: "Past workouts, the honest record.",
    states: [
      { id: "empty", name: "Nothing Logged Yet", what: "The first visit." },
      { id: "normal", name: "The Record", what: "Six weeks of workouts, newest first." },
      { id: "lifts", name: "By Lift", what: "The same record read by lift." },
    ],
    sources: [order("History: past workouts, the honest record.")],
  },
  // ---------------------------------------------------------------- Dave's own door
  {
    id: "dave.home", door: "dave", name: "Health, Workout First", kind: "live", component: "src/brain/HealthBody.tsx",
    what: "Dave's own Today for training: the Health page with Start Workout first. It differs from the client's Today, so it is rendered.",
    states: [
      { id: "workout", name: "Next Workout", what: "The program's next day under Start Workout, the week beneath." },
      { id: "resume", name: "A Workout Open", what: "A workout in progress: Resume, and no Start." },
    ],
    sources: [R.healthLanding, R.workoutFirst],
    sameAs: ["client.session", "client.exercise", "client.finish", "client.history", "coach.builder"],
  },
  {
    id: "dave.calendar", door: "dave", name: "Workout on the Calendar", kind: "live", component: "src/today/YourDay.tsx",
    what: "A scheduled workout as a calendar event, on the day card.",
    states: [
      { id: "upcoming", name: "Scheduled", what: "The gym block on today's card, ahead." },
    ],
    sources: [R.tvGuide],
  },
  {
    id: "dave.capture", door: "dave", name: "Log by Voice", kind: "live", component: "src/capture/QuickCapture.tsx, src/gym/VoiceSetSheet.tsx",
    what: "Logging a set in his own words from the capture bar, and the explain-it-back beat: the set said back before it is saved, and what was filed said back after.",
    states: [
      { id: "box", name: "His Words", what: "The capture box opened from the bar, holding his words." },
      { id: "logged", name: "Said Back, With Undo", what: "Filed to today's Quick Log workout, the set said back in words, with Undo." },
      { id: "read-back", name: "Read Back Before Saving", what: "Log by Voice inside a workout: the set as it will be written, before Log Set." },
    ],
    sources: [R.voiceLog, R.speechBox],
  },
] as const satisfies readonly SurfaceDef[];

export type SurfaceId = (typeof SURFACES)[number]["id"];
type SurfaceOf<S extends SurfaceId> = Extract<(typeof SURFACES)[number], { id: S }>;
/** The states the book names for one surface. A component that takes a `CatalogState<"client.today">` cannot be handed any other. */
export type CatalogState<S extends SurfaceId> = SurfaceOf<S>["states"][number]["id"];

export function isNamedState(surface: string, state: string): boolean {
  const s = (SURFACES as readonly SurfaceDef[]).find((x) => x.id === surface);
  return !!s && s.states.some((x) => x.id === state);
}

// ---------------------------------------------------------------- the shared pieces
// Each piece is a registered face (src/kit/faces.ts), cropped from a real render: `foundIn` names the surface and state it is cut from.
/** A shared piece, cut from a real surface it appears on. `face` is the kit face it is (src/kit/faces.ts) where it is a control; `select` is
 *  what the camera cuts out of the render. */
export interface PieceDef { id: string; name: string; face?: string; select: string; foundIn: { surface: SurfaceId; state: string }; what: string; sources: readonly Source[] }

export const PIECES = [
  { id: "button.primary", name: "Primary Button", face: "btn", select: ".btn.btn-primary", foundIn: { surface: "client.today", state: "workout" }, what: "The screen's one filled action, in the brand red.", sources: [R.cleanRows] },
  { id: "button.secondary", name: "Secondary Button", face: "btn", select: ".btn.btn-secondary", foundIn: { surface: "client.signup", state: "before" }, what: "The quieter action under the primary (Not Now).", sources: [{ kind: "as-is" }] },
  { id: "button.capsule", name: "Section Capsule", face: "see-all", select: ".see-all.pill-action", foundIn: { surface: "coach.clients", state: "normal" }, what: "A section-level action in a head (Add Client); never inside a row.", sources: [R.cleanRows] },
  { id: "button.quiet", name: "Quiet Text Action", face: "quiet-action", select: ".quiet-action", foundIn: { surface: "dave.capture", state: "box" }, what: "A text action in the key colour, under a field.", sources: [R.cleanRows] },
  { id: "card", name: "Card", select: ".list-card .card", foundIn: { surface: "coach.clients", state: "normal" }, what: "The house card: the sacred card colour, one radius, rows ruled inside.", sources: [{ kind: "as-is" }] },
  { id: "row", name: "Row", face: "row", select: ".list-card .row", foundIn: { surface: "coach.clients", state: "normal" }, what: "Title, one grey line of facts, one door.", sources: [R.cleanRows, R.oneGrey] },
  { id: "row.set", name: "The Now Card", face: "set-field", select: ".se-now", foundIn: { surface: "client.session", state: "mid" }, what: "The set in front: weight and reps prefilled, Log under them.", sources: [R.colourCode, R.board, R.prefill] },
  { id: "input.field", name: "Field Row", face: "xs-input", select: ".xs-group", foundIn: { surface: "client.signup", state: "before" }, what: "A field that is the row: the label, the words, no box inside a box.", sources: [{ kind: "as-is" }] },
  { id: "chip.state", name: "PR Chip", select: ".se-chip-pr", foundIn: { surface: "client.exercise", state: "history" }, what: "A PR, in gold, the one place gold is used.", sources: [R.colourCode] },
  { id: "capture.bar", name: "Capture Bar", face: "voice-field", select: ".voice-bar", foundIn: { surface: "dave.home", state: "workout" }, what: "The bar that takes his words: the words open typing, the red mic opens recording.", sources: [R.speechBox] },
] as const satisfies readonly PieceDef[];

// ---------------------------------------------------------------- NEEDS DAVE
// What needs his eye. Each is plain choices, each tied to the real render it is about; none is picked here, and the first choice is
// always the one as it is built or drawn today, so leaving it alone is a choice he can see. Nothing below is decided until he says so;
// his pick is filed here, with its date and his words, the same turn (Dave's order, 2026-12-14: "a Dave pick filed the same turn").

export interface Pick {
  id: string;
  question: string;
  /** Where to look: the real renders this choice is about. */
  see: readonly { surface: SurfaceId; state: string }[];
  why: string;
  choices: readonly string[];
  /** Filled when he picks: the date, his words, the choice. */
  picked?: { date: string; words: string; choice: number };
}

export const NEEDS_DAVE = [
  {
    id: "asked-colour", question: "In Asked Against Done, what colour are the Asked numbers?",
    see: [{ surface: "client.finish-asked", state: "part" }, { surface: "coach.client", state: "normal" }],
    why: "Done wears green, as the colour code says. Asked has no colour of its own in the code; teal is taken by Last Time.",
    choices: ["White, as built: the plan reads as plain words and only Done is coloured", "Teal, like Last Time: teal would then mean two things"],
  },
  {
    id: "missed-word", question: "How does a missed workout read?",
    see: [{ surface: "client.today", state: "missed" }, { surface: "coach.client", state: "missed" }, { surface: "coach.clients", state: "missed" }],
    why: "The law is: said once, plainly, with nothing counted against anyone. Amber already means warm-up and due now; red means now or late.",
    choices: ["The word Missed in plain grey, as built", "The word Missed in amber"],
  },
  {
    id: "receipt-pr", question: "The live workout receipt shows a new PR in green. Should it be gold?",
    see: [{ surface: "client.finish", state: "done" }],
    why: "The colour code (2026-10-16) says gold is a PR and nothing else, and green is done. The live receipt's New Best chip is green today. Nothing was changed: the order keeps the live app as it is.",
    choices: ["Leave it green, as the app draws it today", "Gold, as the colour code says"],
  },
  {
    id: "receipt-asked", question: "Where does a coached client see Asked Against Done when they finish?",
    see: [{ surface: "client.finish", state: "partial" }, { surface: "client.finish-asked", state: "part" }],
    why: "The live receipt lists what was done, not what the plan asked. The preview shows the plan beside the log.",
    choices: ["Not at all: the live receipt as it is", "A section in the live receipt, for a workout from a coach's plan", "Its own sheet after the receipt, as previewed"],
  },
  {
    id: "builder-for-coach", question: "When a coach builds a plan, does the builder keep the training buttons?",
    see: [{ surface: "coach.builder", state: "day" }],
    why: "The builder is the live program editor. On a day it also offers Start Lower A, Same as Last Time and Log a Past Workout, and shows the coach's own Last numbers in teal: those are for the person training, not for a coach writing a client's plan.",
    choices: ["The same editor as it is", "The same editor, with the training buttons and Last numbers hidden on the coach's door"],
  },
  {
    id: "said-back-under-sheet", question: "After a set is logged from the capture bar, where is it said back?",
    see: [{ surface: "dave.capture", state: "logged" }],
    why: "The set is filed and said back on a toast with Undo, but the capture box stays open on top of it, so the words and the Undo are hidden (the known toast-under-sheet issue, CLAUDE.md 2026-10-13; the app-wide fix is his call).",
    choices: ["As it is: the toast under the open box", "The box closes first, then the toast with Undo, as Archive does", "Said back inside the box, with Undo, before it closes"],
  },
] as const satisfies readonly Pick[];
