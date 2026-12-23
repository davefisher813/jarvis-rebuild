// COMPOUND, SUGGESTED FROM THE LIBRARY (Dave, System Pick "compound" B, 18
// December 2026, in the build by his ruling of 22 December: "Suggest Compound
// for multi-joint library lifts. Coach overrides win. Unknown movements stay
// unclassified. Log the definition version.").
//
// Pure. The list is library names (gym/starterLibrary.ts), so a name of his
// own is never guessed at, and a library lift that moves one joint is left
// unclassified rather than labelled for him.

/** Which list the suggestion came from, stored beside every answer. */
export const COMPOUND_VERSION = "2026-12-22.1";

export const JOINTS = ["compound", "single"] as const;
export type Joint = (typeof JOINTS)[number];
export const JOINT_LABEL: Record<Joint, string> = { compound: "Compound", single: "Single Joint" };

const MULTI_JOINT = new Set([
  "Bench Press", "Incline Bench Press", "Decline Bench Press", "Floor Press", "Chest Press", "Push-Up", "Weighted Push-Up", "Dip",
  "Deadlift", "Bent Over Row", "Pendlay Row", "One Arm Row", "Chest Supported Row", "T-Bar Row", "Seated Row", "Pull-Up", "Chin-Up",
  "Weighted Pull-Up", "Lat Pulldown", "Overhead Press", "Seated Shoulder Press", "Standing Shoulder Press", "Arnold Press",
  "Landmine Press", "Upright Row", "Close Grip Bench Press", "Diamond Push-Up", "Bench Dip", "Back Squat", "Front Squat",
  "Goblet Squat", "Box Squat", "Leg Press", "Hack Squat", "Split Squat", "Bulgarian Split Squat", "Walking Lunge", "Reverse Lunge",
  "Stationary Lunge", "Step-Up", "Sumo Squat", "Romanian Deadlift", "Stiff Leg Deadlift", "Single Leg Deadlift", "Hip Thrust",
  "Curtsy Lunge", "Swing", "Turkish Get-Up",
].map((n) => n.toLowerCase()));

/** "compound" for a multi-joint library lift, else null: nothing is claimed. */
export function suggestJoint(name: string): "compound" | null {
  return MULTI_JOINT.has(name.trim().toLowerCase()) ? "compound" : null;
}
/** The answer that counts: his, then the suggestion, then nothing. */
export function jointOf(name: string, own?: Joint): Joint | null {
  return own ?? suggestJoint(name);
}
