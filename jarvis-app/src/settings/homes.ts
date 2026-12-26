import type { MoreRoute } from "../more/routes";
import type { LineIcon } from "../shared/lineIcons";

// WHERE EACH PAGE THAT LEFT SETTINGS LIVES (Dave's W18 ruling, adopted 26 December 2026). Settings is a closed list of five; "A control enters
// Settings only if it is about the user or their account and changes rarely. Never in Settings: per-AI freedom rows, notification or check-in
// rhythm controls, appearance or theme pickers, any 'advanced' section." Nothing was deleted. Each page went to the page of its own subject, and
// every one is still found by its name, and its old names, in the sidebar's search.
//
// The written ruling names what leaves, not where each lands. These homes are the plainest reading of his standing rule that a thing lives with
// its subject (remodel stage 7: "What survives moves to its real home"); docs/catalog/VISUAL-UPGRADE-2026-12-26.md records them as such.

/** The AI's own rules: they close the AI Hub's Assistants tab. */
export const AI_RULES = [
  { route: "aicontrol", label: "AI Control", icon: "ai", says: "How Much It Does on Its Own" },
  { route: "maydo", label: "What HAiGEN May Do", icon: "hand", says: "Never, Ask Me or You're Free" },
  { route: "sees", label: "What It Sees", icon: "eye", says: "What the AI and Your Assistants May Read" },
  { route: "feedbackstyle", label: "Feedback Style", icon: "words", says: "How HAiGEN Talks to You" },
] as const satisfies readonly { route: MoreRoute; label: string; icon: LineIcon; says: string }[];

/** Every page that left, and the page it opens from now. `search`: found by name in the sidebar's search and from nowhere else. */
export const MOVED: { label: string; route: MoreRoute | "arrange" | "sidebar"; home: "AI Hub" | "Needs You" | "Schedule" | "Training" | "Email" | "System" | "search" }[] = [
  ...AI_RULES.map((r) => ({ label: r.label as string, route: r.route as MoreRoute, home: "AI Hub" as const })),
  { label: "When It Interrupts You", route: "notifsettings", home: "Needs You" },
  { label: "Arrange Needs You", route: "arrange", home: "Needs You" },
  { label: "Booking", route: "booking", home: "Schedule" },
  { label: "Training Settings", route: "training", home: "Training" },
  { label: "Email Signatures", route: "emailsignatures", home: "Email" },
  { label: "Appearance", route: "appearance", home: "System" },
  { label: "Arrange the Sidebar", route: "sidebar", home: "System" },
  { label: "System", route: "system", home: "search" },
];
