// PUBLISHED RANGES, D13-C (Training Catalog V2, approved 2026-08-31).
// "What the science does give: a meta-analytic dose range (~10-20 hard sets
// per muscle per week, diminishing returns above ~20), progressive overload,
// and deloads as standard practice -- restated with the source named on the
// row, never authored by us."
//
// The row needs a lift -> muscle map to sum sets, and the map is the one
// thing the app must never guess (the gameCategoryId / Training Door
// doctrine, both explicit in this same catalog: the athlete says which
// category means a thing, never the app). So MuscleGroup lives on the
// exercise itself, set by hand in the editor, absent by default -- a row
// with no tags renders nothing rather than a wrong one.

// FOREARMS (Dave 2026-09-16, on the muscle picker: "needs forearms").
//
// It is a real group a real program trains on purpose -- every grip, carry
// and hold, and the reason a row deadlift stops before the back does -- and
// leaving it out meant those lifts either went untagged or got filed under
// Biceps, which is wrong in the one place the app's own counting has to be
// right. Added at the end of the arm run, where a reader looking for it will
// look. Additive: nothing already assigned changes, and a store written
// before today reads exactly as it did.
// TRAPS (Dave 2026-09-27: "We also need traps added to the muscle list").
// Shrugs, carries and upright rows train them on purpose, and without a
// group of their own they were filed under Back or Shoulders. Next to Back,
// where a reader looks for them. Additive, same as Forearms: nothing already
// assigned changes.
export const MUSCLE_GROUPS = [
  "chest", "back", "traps", "shoulders", "biceps", "triceps", "forearms",
  "quads", "hamstrings", "glutes", "calves", "core",
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: "Chest", back: "Back", traps: "Traps", shoulders: "Shoulders", biceps: "Biceps", triceps: "Triceps",
  forearms: "Forearms",
  quads: "Quads", hamstrings: "Hamstrings", glutes: "Glutes", calves: "Calves", core: "Core",
};

export interface PublishedRange {
  low: number;
  high: number;
  note: string;
  source: string;
}

/**
 * The one range this build restates, for every muscle: ~10-20 hard sets a
 * week, diminishing returns above ~20 -- a single meta-analytic finding
 * cited once, not ten invented per-muscle numbers dressed up as ten
 * findings. The row always names this source; nothing here is authored by
 * the app.
 */
export const HARD_SET_RANGE: PublishedRange = {
  low: 10,
  high: 20,
  note: "Studied Growth Range 10–20, Diminishing Above 20",
  source: "Schoenfeld dose-response meta-analysis, 2025 Sports Medicine meta-regression",
};

/** WHERE THE BAND STARTS (Dave, System Pick "band" A, 18 December 2026: "Show
 *  the coach a 10-14 working-set band per muscle and week. No automatic
 *  changes."). A target, not a finding: the studied range above stays what
 *  the science says, and this row says so. His own band still replaces it. */
export const WEEKLY_TARGET: PublishedRange = {
  low: 10,
  high: 14,
  note: "Weekly Target 10 to 14, Inside the Studied 10 to 20",
  source: `The starting target, inside the studied range of ${HARD_SET_RANGE.low} to ${HARD_SET_RANGE.high}, ${HARD_SET_RANGE.source}`,
};
