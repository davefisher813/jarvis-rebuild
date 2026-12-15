// THE KIT'S FACES (Dave's order, 2026-12-14: "a control whose face is not a registered kit face" is refused by the build). A control's face is
// the first class it wears (a button, a field, anything with role="button"); a face without one is "(bare <tag>)". tools/kit-gate.mjs reads
// every control in the source, tools/catalog/render.mjs reads every control on every render, and both refuse a face not named here.
//
// FACES are the kit's own: every face the workout module's surfaces wear, live and preview, each with what it is for and where its look
// comes from. STANDING are the faces the rest of the app wore on the day the kit was founded (2026-12-15), registered as they stand, not
// yet catalogued. STANDING may only shrink (src/laws/kitGate.test.ts holds its ceiling): a new face is a decision made here, in FACES, with
// its source, never a class invented in a screen.
//
// This file imports nothing, so node reads it directly (type stripping), as tools/kit-gate.mjs does.

export type FaceKind = "button" | "capsule" | "text-action" | "row" | "chart" | "nav" | "segment" | "chip" | "field" | "capture" | "toast";

export interface FaceDef {
  /** The first class the control wears. */
  id: string;
  kind: FaceKind;
  what: string;
  /** The book's source key: a ruling in src/catalog/catalogSpec.ts, or "asis" (as it stands today, not yet picked). */
  source: string;
  /** The shared piece in the book this face is shown as, where it is one. */
  piece?: string;
}

export const FACES: readonly FaceDef[] = [
  { id: "btn", kind: "button", what: "The house button, a pill, full width on a page: Primary filled red (an action), Secondary the quiet fill.", source: "cleanRows", piece: "button.primary" },
  { id: "see-all", kind: "text-action", what: "The section head's action (Add Client, See All), worn as a capsule with pill-action.", source: "cleanRows", piece: "button.capsule" },
  { id: "quiet-action", kind: "text-action", what: "A quiet text action in the key colour, under a card or a field.", source: "cleanRows", piece: "button.quiet" },
  { id: "pill-act", kind: "capsule", what: "A capsule beside a value: Use on a declined prefill, Swap on a lift.", source: "prefill" },
  { id: "row", kind: "row", what: "The house row: title, one grey line, one door (its sheet or page).", source: "cleanRows", piece: "row" },
  { id: "row-grow", kind: "row", what: "A row's tappable body inside a row that also carries a menu.", source: "cleanRows" },
  { id: "row-menu-btn", kind: "button", what: "The row's more menu (three dots), the long-press menu's twin.", source: "cleanRows" },
  { id: "sched-row", kind: "row", what: "A Whole Day row on Today (the TV guide's row, frozen).", source: "tvGuide" },
  { id: "h-hero", kind: "row", what: "The Health hero: the workout waiting, opened whole by a tap.", source: "healthLanding" },
  { id: "h-door", kind: "row", what: "A Health door row (Workouts, Body, Sleep).", source: "healthLanding" },
  { id: "h-stat", kind: "row", what: "A Health week stat, opened by a tap.", source: "healthLanding" },
  { id: "h-bar", kind: "chart", what: "A day's bar on the Health week chart.", source: "healthLanding" },
  { id: "(bare circle)", kind: "chart", what: "A point on the lift's history chart.", source: "asis" },
  { id: "back-pill", kind: "nav", what: "The back capsule at the top left of a pushed page.", source: "asis" },
  { id: "nav-action-text", kind: "nav", what: "The words at the top right of a page bar (Done, Edit).", source: "asis" },
  { id: "sheet-bar-cancel", kind: "nav", what: "A sheet's Cancel, top left.", source: "asis" },
  { id: "sheet-bar-save", kind: "nav", what: "A sheet's save, top right, the sheet's one red.", source: "asis" },
  { id: "seg", kind: "segment", what: "One segment of a segmented control (Sessions, Lifts).", source: "asis" },
  { id: "chip", kind: "chip", what: "A chip: a pick among a few (the session's Music pill, a filter).", source: "asis" },
  { id: "se-chip", kind: "chip", what: "The state chip on a lift: PR gold, best purple, done green, each a word.", source: "colourCode", piece: "chip.state" },
  { id: "set-chip", kind: "chip", what: "A set's number chip on the Now card.", source: "board" },
  { id: "set-last-act", kind: "text-action", what: "Last time, put back into the fields (teal).", source: "colourCode" },
  { id: "set-field", kind: "field", what: "A set's weight or reps field on the Now card; the prefill arrives selected.", source: "prefill", piece: "row.set" },
  { id: "xs-input", kind: "field", what: "A field that is the row (Name, a value in a form row); no box inside a box.", source: "asis", piece: "input.field" },
  { id: "input", kind: "field", what: "A typed field on its own well (the capture box, the paste box).", source: "asis" },
  { id: "voice-field", kind: "capture", what: "The capture bar's words: a tap opens typing.", source: "speechBox", piece: "capture.bar" },
  { id: "voice-mic", kind: "capture", what: "The capture bar's red mic: a tap opens recording.", source: "speechBox" },
  { id: "voice-search", kind: "capture", what: "The capture bar's search.", source: "speechBox" },
  { id: "say-try-row", kind: "capture", what: "A worked example in What Can I Say?, tapped to try it.", source: "speechBox" },
  { id: "toast-action", kind: "toast", what: "A toast's one action (Undo).", source: "asis" },
  { id: "ticker-toggle", kind: "nav", what: "The TV guide's Pause (frozen).", source: "tvGuide" },
];

/** As they stood on 2026-12-15, outside the module. May only shrink. */
export const STANDING: readonly string[] = [
  "row-act", "block-menu-item", "btn-sm", "nav-action", "task-del", "task-verb", "sched-act", "receipt-line", "(bare button)", "msg-input",
  "cancel", "doc-kbtn", "note-fix", "(bare input)", "convo-send", "promo-pill", "task-row", "opt-done", "plan-drop", "task-snooze",
  "stat-tile", "conn-remove", "swatch", "conn-banner-act", "msg-textarea", "lib-row", "sel-box", "ob-skip", "block-add", "cb",
  "notice-alt", "bp-shelf-arrow", "switch", "email-card-x", "conn-strip-act", "ex-more", "row-create", "copy-fallback", "mail-arch",
  "mt-step", "exp-format", "p3-row", "sched-time", "sched-until", "sc-step", "legal-link", "hdr-scope-all", "val", "rem-row", "bp-viewtog",
  "suggestion-row", "bp-card", "bp-card-more", "bp-shelf-head", "vol-row", "icpick", "email-acct", "email-fresh", "email-search",
  "btn-primary", "email-sec-why", "email-sec-pick", "mav", "email-avatar", "cr-del", "cr-extra", "cf-cancel", "cf-roundbtn", "cf-knob",
  "rpe-block", "body-map", "mail-letgo", "mail-later", "visually-hidden-input", "note-conn-x", "note-conn-add", "card", "ob-x",
  "sched-badge", "sched-notes", "xs-pick-in", "held-toggle", "p3-time", "sched-open", "sched-earlier", "search-cancel", "search-chip",
  "account-av", "account-set-name", "row-star", "dd", "hmenu-item", "hdr-opts", "hdr-add", "hdr-search-in", "hdr-search-x", "barbtn",
  "bar-text", "pick-native", "prov-line", "drag-handle", "row-ctx", "select-all", "swipe-tip-x", "r-goal", "tasks-focus", "bench-act",
  "mail-draft-text", "notice-x", "notice-dismiss", "notice-delete", "plan-cta", "today-av", "today-search", "blend-tuck", "focus-skip",
];
