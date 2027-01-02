// WHAT HE SAYS ABOUT MONEY HE JUST WROTE DOWN (spendFix.ts, 2 January 2027). "That was for the team", under a purchase, was answered "Got it" and kept nowhere. Only the words are
// read here; which purchase it is belongs to the caller, and the whole of it is in chat/stress/follows.test.kit.ts. The day is handed in, so no line here depends on the clock.
import { describe, expect, it } from "vitest";
import { readSpendFix } from "./spendFix";

/** A Saturday. */
const SAT = "2027-01-02";
const read = (line: string) => readSpendFix(line, SAT);

describe("a line under a purchase", () => {
  it("says what it was for", () => {
    expect(read("that was for the team")).toEqual({ for: "the team" });
    expect(read("for the 12U jerseys")).toEqual({ for: "the 12U jerseys" });
    expect(read("oh and it was for some tape")).toEqual({ for: "tape" });
  });
  it("says where it was, and where it was not", () => {
    expect(read("that was at Home Depot")).toEqual({ at: "Home Depot" });
    expect(read("it was at Home Depot, not Lowes")).toEqual({ at: "Home Depot", not: "Lowes" });
    expect(read("no, Home Depot not Lowes")).toEqual({ at: "Home Depot", not: "Lowes" });
  });
  it("says the day it was, and a day is always one gone by", () => {
    expect(read("that was yesterday")).toEqual({ on: "2027-01-01" });
    expect(read("that was on Thursday")).toEqual({ on: "2026-12-31" });
  });
  it("says what it came to", () => {
    expect(read("45, not 40")).toEqual({ cents: 4500 });
    expect(read("it was $12.50 not $12")).toEqual({ cents: 1250 });
  });
  it("and is left alone when it is about something else", () => {
    for (const line of ["what was that for?", "for real", "for now", "for free", "call Kim at 5", "thanks", "buy milk", "practice is at 5 not 6 on field 2 and field 3", "", "for 40"])
      expect(read(line), line).toBeNull();
  });
});
