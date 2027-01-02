import { describe, expect, it } from "vitest";
import { todayISO } from "../tasks/grouping";
import { classifyLine } from "./deterministic";

// "Too", "as well" and "also" on the end of a line join it on to the last thing, and are no part of its name (2 January 2027: "buy cones too" was kept as Buy Cones Too, and
// "spent 20 on gas too" as a shop called Gas Too).
describe("a word that joins a thing on to the last one", () => {
  const read = (line: string) => classifyLine(line, todayISO(), {});
  it.each([
    ["buy cones too", "Buy Cones"],
    ["buy cones as well", "Buy Cones"],
    ["buy cones also", "Buy Cones"],
    ["call the plumber too.", "Call the Plumber"],
    ["buy milk, eggs and bread too", "Buy Milk, Eggs and Bread"],
    ["buy cones for Saturday too", "Buy Cones"],
    ["remind me to call mom tomorrow at 9 too", "Call Mom"],
    ["practice tuesday at 6 too", "Practice"],
    ["dentist friday at 3pm as well", "Dentist"],
  ])("%s", (line, title) => { expect(read(line).title).toBe(title); });
  it("is no part of where the money went, or of what it was for", () => {
    expect(read("spent 20 on gas too").expense).toEqual({ amountCents: 2000, merchant: "Gas" });
    expect(read("spent 20 at shell on gas as well").expense).toEqual({ amountCents: 2000, merchant: "Shell", what: "Gas" });
  });
  // What somebody else does as well, a name that ends on it, and "too hot" are all of them what he said.
  it.each([
    ["find out if Marco is coming too", "Find Out If Marco Is Coming Too"],
    ["buy the ball that Kim wanted too", "Buy the Ball That Kim Wanted Too"],
    ["watch Me Too", "Watch Me Too"],
    ["fix the oven, it runs too hot", "Fix the Oven, It Runs Too Hot"],
  ])("stays in: %s", (line, title) => { expect(read(line).title).toBe(title); });
});
