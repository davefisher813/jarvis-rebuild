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
import { Barbell, Bell, CalendarBlank, ListChecks, EnvelopeSimple, Folder, GitFork, Heart, Note, Paperclip, Robot, Sparkle, Target, UsersThree, Wallet } from "./filledIcons";

export type RowKind = "task" | "reminder" | "event" | "note" | "money" | "person" | "project" | "goal" | "gym" | "insight" | "mail" | "decision" | "assistant" | "health" | "file";

const TILE: Record<RowKind, string> = {
  // TASK IS RED everywhere a type mark is drawn (2026-10-05, D5: the sheets' own Tile for a task is red, and the Still Open rows on a
  // person's page drew it blue beside them).
  task: "nav-tile-red",
  reminder: "nav-tile-red",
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

// ONE SET, ONE WEIGHT (Dave, 23 December 2026, 12:41 AM: "boxes and mixed icons still on pages"). These were hand-drawn strokes beside the menu's
// solid glyphs. Every kind is drawn from the same set, in the same line weight, as the sidebar and the settings (shared/lineIcons.tsx).
const P = { weight: "regular" as const, className: "ic" };
const ICON: Record<RowKind, ReactNode> = {
  task: <ListChecks {...P} />, reminder: <Bell {...P} />, event: <CalendarBlank {...P} />, note: <Note {...P} />, money: <Wallet {...P} />, person: <UsersThree {...P} />,
  project: <Folder {...P} />, goal: <Target {...P} />, gym: <Barbell {...P} />, insight: <Sparkle {...P} />, mail: <EnvelopeSimple {...P} />,
  decision: <GitFork {...P} />, assistant: <Robot {...P} />, file: <Paperclip {...P} />, health: <Heart {...P} />,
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
  reminder: "cat-fg-fam-time",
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
  task: "task", reminder: "reminder", waiting: "mail", email: "mail", event: "event", schedule: "event", calendar: "event", note: "note", import: "note",
  bill: "money", expense: "money", account: "money", person: "person", project: "project", goal: "goal", decision: "decision", manual: "decision",
  chat: "assistant", room: "assistant", door: "assistant", workout: "gym", fact: "insight", category: "project", file: "file", thread: "mail", receipt: "money", said: "assistant",
};
export function kindOf(stored: string): RowKind { return STORED[stored.toLowerCase()] ?? "note"; }

export function DayDivide({ label }: { label: string }) {
  return <div className="day-divide">{label}</div>;
}
