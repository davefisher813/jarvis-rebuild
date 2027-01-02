// THE KINDS THE MENU'S SEARCH CAN BE NARROWED TO (Dave, 28 December 2026: "Everything should be EASY for users."; E4, "kind chips under the
// box"). Each is a kind the one finder reads (search/find.ts `docsOf`); a reminder is a task that carries a reminder, and is its own kind
// here because it is its own page to him. What the finder also reads and no chip names (a decision, a file) stays under All. Pure.
export const KIND_CHIPS = [["all", "All"], ["task", "Tasks"], ["reminder", "Reminders"], ["event", "Events"], ["note", "Notes"], ["person", "People"], ["goal", "Goals"], ["project", "Projects"], ["thread", "Email"], ["bill", "Bills"]] as const;
export type KindChip = (typeof KIND_CHIPS)[number][0];

/** Is this hit of the kind picked? */
export function ofKind(h: { kind: string; reminder?: true }, chip: KindChip): boolean {
  if (chip === "all") return true;
  if (chip === "reminder") return h.kind === "task" && !!h.reminder;
  if (chip === "task") return h.kind === "task" && !h.reminder;
  return h.kind === chip;
}

/** The kind whose icon leads the hit's line. */
export const markKind = (h: { kind: string; reminder?: true }): string => (h.kind === "task" && h.reminder ? "reminder" : h.kind);

/** How many hits are listed before the rest wait behind See All, which opens them in the menu itself. */
export const FIRST_SHOWN = 40;
