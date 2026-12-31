// THE LISTS OF 29 DECEMBER 2026, in the shape they came in, with every name in them made up: two pasted lists, each under a heading of its own, one of them with a day
// and one with the area it is for, then a question about them, then "Add them all". The answer was saved as a task called Them All, and the lists as a note.
import type { Exp, Scn } from "./run.test.kit";
const HARBOR = ["Text Dana", "Respond to accountant", "Update financials"];
const REC = ["Do more modals", "Study for test", "learn in body screen", "speak to Lou", "Look at employee schedule", "Learn booking system", "Get myself set up to train people"];
const TODAY = "2026-12-26", CHECK = "Did you add that all to today's tasks?";
const each = (rows: readonly string[], due: string | null): Exp[] => rows.map((r) => ["task", new RegExp(r.replace(/[^\w ]/g, "."), "i"), { done: false, due }]);
const first = { paste: ["Harbor items for today", ...HARBOR].join("\n") }, second = { paste: ["Rec center items (work)", ...REC].join("\n") };
export const PASTED: Scn[] = [
  { id: "W01", g: "The lists of December 29", t: "both lists, the question, and add them all", seed: "none", turns: [first, second, CHECK, "Add them all"], add: [...each(HARBOR, TODAY), ...each(REC, TODAY)] },
  { id: "W02", g: "The lists of December 29", t: "the question alone saves nothing", seed: "none", turns: [first, second, CHECK], never: /^Saved/ },
  { id: "W03", g: "The lists of December 29", t: "one list, and add them all", seed: "none", turns: [first, "Add them all"], add: each(HARBOR, TODAY) },
  { id: "W04", g: "The lists of December 29", t: "one list, approved", seed: "none", turns: [first, { tap: /^Approve/ }], add: each(HARBOR, TODAY) },
  { id: "W05", g: "The lists of December 29", t: "add them all with nothing to point at", seed: "none", turns: ["Add them all"] },
];
