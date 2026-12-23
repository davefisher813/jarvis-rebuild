// The V2 information anatomy (approved 2026-08-15), built ONCE like the
// editing primitives. Three pieces every list surface composes:
//
//   RowIcon    - the leading TYPE tile: what a row IS before you read it.
//                App-colored (nav-tile palette); the user's category dot
//                keeps its own meaning and its own spot.
//   DayDivide  - one day label above a group instead of the same word
//                repeated on every row.
//
// A surface that hand-rolls any of these is drifting; use these.
//
// SHARED-F-19 (2026-09-05): StatTiles was the third piece and it is gone,
// along with its Stat type. Nothing ever rendered it: TodayFlow.tsx:104
// imported it and never wrote <StatTiles, and Today's own stat row is
// hand-built. NOTED, because it is the drift this header warns about and
// deleting the primitive does not undo it: three surfaces hand-roll the
// .stat-row / .stat-tile markup today (review/ReportPage.tsx:121,
// gym/ReceiptSheet.tsx:38-46, and today/TodayPage.tsx:368 on its own
// st-n/st-w variant). Rebuilding the primitive is worth doing from whichever
// of those is the real shape, rather than keeping a fourth version nobody
// reached for.

import { CoreGlyph } from "../core/CorePage";
import type { ReactNode } from "react";
import { filledIcon, filledSettingsIcon } from "./filledIcons";

export type RowKind = "task" | "event" | "note" | "money" | "person" | "project" | "goal" | "gym" | "insight" | "mail" | "decision" | "assistant" | "health" | "file";

const TILE: Record<RowKind, string> = {
  // TASK IS RED everywhere a type mark is drawn (2026-10-05, D5: the sheets' own Tile for a task is red, and the Still Open rows on a
  // person's page drew it blue beside them).
  task: "nav-tile-red",
  event: "nav-tile-sky",
  note: "nav-tile-yellow",
  money: "nav-tile-green",
  person: "nav-tile-teal",
  project: "nav-tile-indigo",
  goal: "nav-tile-purple",
  gym: "nav-tile-orange",
  insight: "nav-tile-purple",
  mail: "nav-tile-teal",
  decision: "nav-tile-purple",
  assistant: "nav-tile-indigo",
  health: "nav-tile-orange",
  file: "nav-tile-graphite",
};

const svg = (children: ReactNode) => (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

const ICON: Record<RowKind, ReactNode> = {
  task: svg(<><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>),
  event: svg(<><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></>),
  note: svg(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></>),
  money: svg(<><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>),
  person: svg(<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>),
  project: svg(<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />),
  goal: svg(<><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></>),
  // THE BARBELL SETTINGS WEARS (22 December 2026): with the small icon on every line, the old drawn box read as a target, not training.
  gym: filledSettingsIcon("training"),
  insight: svg(<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />),
  mail: svg(<><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></>),
  // A fork with one path taken: the Decision Record type mark.
  decision: svg(<><line x1="6" y1="3" x2="6" y2="15" /><circle cx="18" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M18 9a9 9 0 0 1-9 9" /></>),
  // The Brain's own AI Hub mark, so an assistant wears one mark in every list.
  assistant: filledIcon("aihub"),
  file: svg(<path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />),
  health: svg(<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z" />),
};

export function RowIcon({ kind }: { kind: RowKind }) {
  return <div className={"row-ico " + TILE[kind]}>{ICON[kind]}</div>;
}

// Library form (Design 2, approved 2026-08-18): the same type icon as a BARE
// colored glyph, no tile behind it. Same color system, more air. List
// surfaces use this; the tile survives on stat-adjacent and banner surfaces.
// THE FAMILIES (palette:hierarchy, "Balanced", catalog 3.10; Dave, 2026-12-22: "Where a pick and the current app disagree, the pick wins."). A
// kind wears the colour of the family it belongs to, so the six colours mean six things. It wore one hue per kind (the Colour Key, 5 October).
const FG: Record<RowKind, string> = {
  task: "cat-fg-fam-work",
  event: "cat-fg-fam-time",
  note: "cat-fg-fam-work",
  money: "cat-fg-fam-money",
  person: "cat-fg-fam-people",
  project: "cat-fg-fam-work",
  goal: "cat-fg-fam-work",
  gym: "cat-fg-fam-training",
  insight: "cat-fg-fam-shared",
  mail: "cat-fg-fam-people",
  decision: "cat-fg-fam-work",
  assistant: "cat-fg-fam-people",
  // A health log (sleep, a meal, a dose) wears training's own orange: one colour for the body.
  health: "cat-fg-fam-training",
  // A file's kind is no meaning the Colour Key has (§AM): the neutral ink.
  file: "cat-fg-fam-shared",
};

export function RowGlyph({ kind }: { kind: RowKind }) {
  return <div className={"row-glyph " + FG[kind]}>{ICON[kind]}</div>;
}

/** The same type mark, handed to a part that draws it its own way (core/CorePage.tsx, the line's options): the hue and the glyph. */
export function kindMark(kind: RowKind): { hue: string; glyph: ReactNode } {
  return { hue: FG[kind].slice("cat-fg-".length), glyph: ICON[kind] };
}

/** The small kind icon that leads a hand-drawn row (D5 B, signed 22 December 2026): the same mark CoreLine draws. */
export function KindGlyph({ kind }: { kind: RowKind }) { return <CoreGlyph mark={kindMark(kind)} />; }

/** The same icon in the column a ruled row keeps for its check, so a list of both lines up. */
export function RowMark({ kind }: { kind: RowKind }) { return <div className="task-check-tap"><KindGlyph kind={kind} /></div>; }

/** A record's stored kind (a capture, a search answer, a decision's source, an evidence excerpt) as the kind its icon draws. */
const STORED: Record<string, RowKind> = {
  task: "task", reminder: "task", waiting: "mail", email: "mail", event: "event", schedule: "event", calendar: "event", note: "note", import: "note",
  bill: "money", expense: "money", account: "money", person: "person", project: "project", goal: "goal", decision: "decision", manual: "decision",
  chat: "assistant", fact: "insight", category: "project", file: "file",
};
export function kindOf(stored: string): RowKind { return STORED[stored.toLowerCase()] ?? "note"; }

export function DayDivide({ label }: { label: string }) {
  return <div className="day-divide">{label}</div>;
}
