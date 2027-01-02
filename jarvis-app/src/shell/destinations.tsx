import { Home, ListChecks, Calendar, Brain, FileText, Mail, MessageSquare, Wallet, type LucideIcon } from "../shared/icons";

// Every page that can live in the bottom tab bar. Whatever the user does not put
// in the bar falls into More. "More" itself is always the fixed last tab and is
// not in this list. Order here is the canonical tab order.
export interface Destination {
  key: string;
  label: string;
  // THE BAR GETS ITS OWN WORD (Dave 2026-08-25: "when I do big picture wraps.
  // Need a work around or to change the name of bigger picture").
  //
  // The tab and the page were the same string, so a page called Bigger Picture
  // forced a tab called Bigger Picture, and at six tabs each one has about
  // 65px: four to seven characters at the tab type size. Fourteen wrapped.
  //
  // Splitting them is the fix rather than a rename. The feature keeps the
  // name it earned everywhere it has room; only the bar, which has none,
  // wears the short one. Optional, because every other destination already
  // fits and giving them all a second label would be ceremony.
  /** A page that lives inside another now (the remodel's folds): still a route, never a tab, a More row or a menu door of its own. */
  under?: string;
  Icon: LucideIcon;
}

// What the bar shows: the short word when there is one, else the real name.

export const DESTINATIONS: Destination[] = [
  // Dave, 23 December 2026: the opening screen is the chat alone, so what needs him is a place of its own in the sidebar.
  { key: "needs", label: "Needs You", Icon: ListChecks },
  { key: "today", label: "Full Day", Icon: Home },
  // LIFE (ruled 2026-09-01, "Tasks becomes Focus": "The Lens plus Lineage
  // rows", tab called Life, segments Tasks / Projects / Goals). Tasks and
  // Your Life were two tabs for one tree; they are one tab with three zoom
  // levels now, and the daily path still lands on tasks. The icon is the
  // list because that is what opens. Saved bars holding "tasks" or "bigger"
  // migrate below.
  // THE WORD IS THE MENU'S (E12, the easy-for-users list of 28 December 2026: "A back button names a place the menu also names"). The
  // tab was called Life while there was a tab bar; the page and its menu line are All Areas now, and a back that said "Life" named a
  // place no line of the menu has.
  { key: "life", label: "All Areas", Icon: ListChecks },
  { key: "schedule", label: "Schedule", Icon: Calendar },
  { key: "brain", label: "Brain", Icon: Brain },
  // NOTES MOVES INTO THE BRAIN (remodel stage 4, Alfred's audit 2026-12-19, item 18: "Notes are memory. HAiGEN keeps them in the
  // Brain and Dave asks the talk bar. Nothing is deleted; it moves."). Still the route a note opens on; its door is the Brain's Notes row.
  { key: "notes", label: "Notes", Icon: FileText, under: "brain" },
  // Email is the envelope it wears on every other screen, and Chat is a speech bubble, so the dock's own four-point sparkle (Add
  // Anything) means one thing (2026-10-05, the round 2 review: Email drew a chat bubble and Chat drew the sparkle).
  { key: "messages", label: "Email", Icon: Mail },
  { key: "money", label: "Finances", Icon: Wallet },
  { key: "chat", label: "Conversation", Icon: MessageSquare },
];

export const destOf = (key: string): Destination | undefined =>
  DESTINATIONS.find((d) => d.key === key);

// THE MAP (Dave, 2026-12-22: "Everything else, every page and list and setting, lives in the pop-out sidebar and opens from there. No
// digging."). shell/Sidebar.tsx draws it; these are the places it opens by their own key. A page with `under` lives inside another and is
// listed there under that one's head. The conversation is the app, so it is the sidebar's first line, never one of its places.
export const MENU_KEYS = ["needs", "today", "schedule", "messages", "money", "life", "brain"];
export function menuDestinations(): Destination[] {
  return MENU_KEYS.map((k) => destOf(k)).filter((d): d is Destination => !!d && !d.under);
}
