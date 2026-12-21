import { expect, it } from "vitest";
import { flagOn } from "../substrate/flags";
import { understand, exactTask } from "./understand";

it("enables conversation routing without other flags", () => {
  expect(flagOn("chat_tools_v1")).toBe(true);
  expect(flagOn("chat_tools_v1", new Set())).toBe(false);
});

it("requires the whole task name", () => {
  expect(exactTask("the report", "File the report")).toBe(false);
  expect(exactTask("File the Report", "file  the report")).toBe(true);
});

// Eight kinds of work, twelve ways a shortcut can lose context. A handoff
// tests routing only. It never grants a new tool the right to execute.
const endings = [
  "complete the report", "remind me in an hour", "note the new address",
  "log the $42 expense", "mark rent paid", "track the reply from Alex",
  "book a session at four", "log my workout",
];
for (const effect of endings) {
  it("preserves context for " + effect, () => {
    for (const lead of [
      "OK, ", "Actually, ", "Maybe ", "Do not ", "If Friday is open, ",
      "Show my receipts and ", "Move laundry to tomorrow then ",
      "Record this decision: keep Friday open. Also ", "Finish my draft; ",
      "Add a task to my inbox: buy milk, followed by ", "Check my mail plus ",
      "Complete my report\n",
    ]) expect(understand(lead + effect).handoff, lead + effect).toBe(true);
  });
}
