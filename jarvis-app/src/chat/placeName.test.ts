// A place, and how long it is the place (changeWords.ts, 2 January 2027): "practice is at the field house this week" kept the place as Field House This Week.
import { describe, expect, it } from "vitest";
import { placeName } from "./changeWords";

describe("a place as his calendar keeps it", () => {
  it.each([["the field house this week", "field house"], ["Gino's now", "Gino's"], ["the other gym just this once", "other gym"], ["the church from now on", "church"], ["the big gym for now", "big gym"], ["Field 3 tonight", "Field 3"], ["Main Street office", "Main Street office"], ["This Week Cafe", "This Week Cafe"]])("%s", (said, want) => { expect(placeName(said)).toBe(want); });
});
