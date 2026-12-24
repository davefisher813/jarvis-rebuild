import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// TALK IS ON THE SCREEN AT EVERY MOMENT OF A LIVE WORKOUT (Dave's recording of 23 December 2026, 8:30 PM). Speak Set was pinned to the page's top, so a
// scroll slid it under the clock and the keyboard pushed it out of sight.
const css = ("\n" + readFileSync("src/styles/components.css", "utf8") + "\n" + readFileSync("src/styles/selection.css", "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (sel: string) => {
  const at = css.lastIndexOf("\n" + sel + " {");
  return at < 0 ? "" : css.slice(at, css.indexOf("}", at));
};

describe("Speak Set is always in reach", () => {
  it("stands on the Log bar, which rides the keyboard, and never hangs from the top", () => {
    const dock = rule(".workout-mic-dock");
    expect(dock).toMatch(/position:\s*fixed/);
    expect(dock).toMatch(/bottom:\s*var\(--logbar-clear,[^;]*--vv-bot/);
    expect(dock + rule(".workout-mic")).not.toMatch(/(^|[\s;{])top:|sticky/);
  });
  it("the receipt and the page's foot both make room for it", () => {
    expect(rule(".toast-dock")).toContain("--mic-h");
    expect(rule(".ruled.health-ruled .se-foot")).toContain("--mic-h");
  });
  it("only the clock face, which carries its own, opts out", () => {
    const uses = ["SessionScreen", "EmptyWorkoutScreen", "TrainingDesk", "ConditioningFace"].map((f) => readFileSync(`src/gym/${f}.tsx`, "utf8").includes("docked={false}"));
    expect(uses).toEqual([false, false, false, true]);
  });
});
