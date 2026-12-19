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
  tabLabel?: string;
  /** A page that lives inside another now (the remodel's folds): still a route, never a tab, a More row or a menu door of its own. */
  under?: string;
  Icon: LucideIcon;
}

// What the bar shows: the short word when there is one, else the real name.
export const tabLabelOf = (d: Destination): string => d.tabLabel ?? d.label;

export const DESTINATIONS: Destination[] = [
  { key: "today", label: "Today", Icon: Home },
  // LIFE (ruled 2026-09-01, "Tasks becomes Focus": "The Lens plus Lineage
  // rows", tab called Life, segments Tasks / Projects / Goals). Tasks and
  // Your Life were two tabs for one tree; they are one tab with three zoom
  // levels now, and the daily path still lands on tasks. The icon is the
  // list because that is what opens. Saved bars holding "tasks" or "bigger"
  // migrate below.
  { key: "life", label: "Life", Icon: ListChecks },
  { key: "schedule", label: "Schedule", Icon: Calendar },
  { key: "brain", label: "Brain", Icon: Brain },
  // NOTES MOVES INTO THE BRAIN (remodel stage 4, Alfred's audit 2026-12-19, item 18: "Notes are memory. HAiGEN keeps them in the
  // Brain and Dave asks the talk bar. Nothing is deleted; it moves."). Still the route a note opens on; its door is the Brain's Notes row.
  { key: "notes", label: "Notes", Icon: FileText, under: "brain" },
  // Email is the envelope it wears on every other screen, and Chat is a speech bubble, so the dock's own four-point sparkle (Add
  // Anything) means one thing (2026-10-05, the round 2 review: Email drew a chat bubble and Chat drew the sparkle).
  { key: "messages", label: "Email", Icon: Mail },
  { key: "money", label: "Money", Icon: Wallet },
  { key: "chat", label: "Chat", Icon: MessageSquare },
];

export const DEFAULT_TABS = ["today", "life", "schedule", "brain"];
// New users start with three tabs: fewer choices on day one, and Brain is one
// tap away in More. Persisted at onboarding completion so existing users (who
// fall back to DEFAULT_TABS above) keep their current layout untouched.
export const NEW_USER_TABS = ["today", "life", "schedule"];
export const MAX_TABS = 5;

export const destOf = (key: string): Destination | undefined =>
  DESTINATIONS.find((d) => d.key === key);

// Given the chosen tab keys, return the destinations that fall into More.
export function extrasFor(tabKeys: string[]): Destination[] {
  return DESTINATIONS.filter((d) => !d.under && !tabKeys.includes(d.key));
}


// Session 6 consolidation. Life Map and Projects merged into Bigger Picture and
// the Insights page was removed (the Sunday close-out card replaces it). Saved
// tab bars still hold the retired keys, so every load repairs them: retired
// keys map forward or drop, order and de-dupe are preserved, and the result is
// capped. A saved bar must never render a tab that resolves to nothing.
// 2026-09-01: Tasks and Your Life ("bigger") became Life. A saved bar that
// held both collapses to one Life tab in the earlier one's slot.
const RETIRED: Record<string, string | null> = {
  goals: "life",
  projects: "life",
  tasks: "life",
  bigger: "life",
  insights: null,
  // NOTIFICATIONS FOLDS IN (remodel stage 3, Alfred's audit 2026-12-19, item 20). Its rows (late and due tasks, today's events, a goal
  // at risk, the task that keeps sliding) are the stack's Needs You and The Briefing; a saved bar holding it drops it.
  notifications: null,
  // Notes moved into the Brain (stage 4, audit item 18); a saved bar holding Notes holds the Brain in its place.
  notes: "brain",
};

export function migrateTabs(saved: string[]): string[] {
  const out: string[] = [];
  for (const key of saved) {
    const mapped = key in RETIRED ? RETIRED[key] : key;
    if (!mapped) continue;
    if (!destOf(mapped)) continue; // unknown key from a newer or older build
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out.slice(0, MAX_TABS);
}
