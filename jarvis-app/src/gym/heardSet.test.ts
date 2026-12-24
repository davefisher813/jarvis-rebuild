import { describe, expect, it } from "vitest";
import { heardWords, oddSet, readHeard, sayDigits, twinReps, type HeardAt } from "./heardSet";

const hack: HeardAt = { exercise: { kind: "weight_reps", unit: "lb" }, planned: { w: 540, r: 5 }, last: null };
const after: HeardAt = { ...hack, last: { w: 540, r: 5 } };

describe("a weight said in words", () => {
  it.each([
    ["five forty for five", "540 for 5"], ["one thirty five for ten", "135 for 10"], ["two twenty five for eight", "225 for 8"],
    ["five hundred forty by five", "540 by 5"], ["five hundred and five for three", "505 for 3"], ["one oh five for twelve", "105 for 12"],
    ["three fifteen for eight", "315 for 8"], ["twenty two point five for ten", "22.5 for 10"], ["forty five for ten", "45 for 10"],
    ["twenty seven and a half for ten", "27.5 for 10"],
  ])("%s", (said, digits) => { expect(sayDigits(said)).toBe(digits); });
  it("puts right the ways a transcriber mangles it", () => {
    expect(heardWords("5:40 for 5.", "weight_reps")).toBe("540 for 5");
    expect(heardWords("540 4 5", "weight_reps")).toBe("540 for 5");
    expect(heardWords("5 40 for 5", "weight_reps")).toBe("540 for 5");
    expect(heardWords("Okay, I just did 540 for 5", "weight_reps")).toBe("540 for 5");
    expect(heardWords("540 times 5", "weight_reps")).toBe("540 x 5");
  });
});

describe("what a line at the rack means", () => {
  it("a whole set", () => {
    for (const said of ["540 for 5", "Five forty for five.", "Log 540 for 5", "540 pounds for 5 reps", "5 at 540", "540x5", "I did 540 for 5"])
      expect(readHeard(said, hack), said).toEqual({ kind: "sets", sets: [{ w: 540, r: 5 }] });
  });
  it("a warm-up says so", () => {
    expect(readHeard("warm-up 270 for 5", hack)).toEqual({ kind: "sets", sets: [{ w: 270, r: 5 }], warm: true });
  });
  it("a bare number is the reps when it is plainly the reps, and a weight alone asks for them", () => {
    expect(readHeard("six", hack)).toEqual({ kind: "sets", sets: [{ w: 540, r: 6 }] });
    expect(readHeard("545", hack)).toEqual({ kind: "weight", w: 545 });
    expect(readHeard("540 pounds", hack)).toEqual({ kind: "weight", w: 540 });
  });
  it("a lift with no weight", () => {
    const raise: HeardAt = { exercise: { kind: "weight_reps", unit: "lb" }, planned: { r: 12 } };
    expect(readHeard("12", raise)).toEqual({ kind: "sets", sets: [{ r: 12 }] });
    expect(readHeard("twelve reps", raise)).toEqual({ kind: "sets", sets: [{ r: 12 }] });
    expect(readHeard("12 plus 25", raise)).toEqual({ kind: "sets", sets: [{ w: 25, r: 12 }] });
    expect(readHeard("plus 25", raise)).toEqual({ kind: "sets", sets: [{ w: 25, r: 12 }] });
  });
  it("a timed lift takes its time", () => {
    expect(readHeard("45 seconds", { exercise: { kind: "time_longer", unit: "sec" } })).toEqual({ kind: "sets", sets: [{ v: 45 }] });
  });
  it("the words of the page", () => {
    expect(readHeard("Did it.", hack)).toEqual({ kind: "planned" });
    expect(readHeard("same again", after)).toEqual({ kind: "same" });
    // Only "save it" saves (Dot in the Room, 24 December 2026): "yes" and "okay" are what people say to each other.
    for (const said of ["save it", "Save it.", "save that", "save the set"]) expect(readHeard(said, hack), said).toEqual({ kind: "save" });
    for (const said of ["yes", "yeah", "okay"]) expect(readHeard(said, hack).kind, said).not.toBe("save");
    for (const said of ["cancel", "never mind"]) expect(readHeard(said, hack), said).toEqual({ kind: "no" });
    expect(readHeard("skip rest", hack)).toEqual({ kind: "go", to: "rest" });
    expect(readHeard("next lift", hack)).toEqual({ kind: "go", to: "next" });
  });
  it("actually six fixes the set before and never logs another", () => {
    expect(readHeard("actually 6", after)).toEqual({ kind: "fix", r: 6 });
    expect(readHeard("Actually, six.", after)).toEqual({ kind: "fix", r: 6 });
    expect(readHeard("no, five forty five", after)).toEqual({ kind: "fix", w: 545 });
    expect(readHeard("scratch that", after)).toEqual({ kind: "undo" });
    expect(readHeard("actually 6", hack), "nothing logged yet, so nothing to fix").toEqual({ kind: "none" });
  });
  it("two lifts in one breath, in the order they take their turns", () => {
    expect(readHeard("130 for 12, then 180 for 12", { ...hack, planned: { w: 130, r: 12 }, turns: 2 }))
      .toEqual({ kind: "sets", sets: [{ w: 130, r: 12 }, { w: 180, r: 12 }] });
  });
  it("another lift by its name", () => {
    const lifts = [{ name: "Front Hack Squat", unit: "lb", kind: "weight_reps" }, { name: "Romanian Deadlift", unit: "lb", kind: "weight_reps" }];
    const h = readHeard("romanian deadlift 315 for 8", { ...hack, lifts, index: 0 });
    expect(h).toMatchObject({ kind: "lifts", rows: [{ index: 1, load: 315, reps: 8 }] });
    expect(readHeard("front hack squat 540 for 5", { ...hack, lifts, index: 0 })).toEqual({ kind: "sets", sets: [{ w: 540, r: 5 }] });
  });
  it("talk is not a set", () => {
    for (const said of ["", "thank you", "that felt good", "can you spot me", "Thanks for watching!"]) expect(readHeard(said, after), said).toEqual({ kind: "none" });
  });
});

describe("a set that is asked about first", () => {
  const at = { kind: "weight_reps" as const, unit: "lb", best: 630, planned: { w: 540, r: 5 }, spoken: true };
  it("his own recording: 1618 lb for 55 is never saved in silence", () => {
    expect(oddSet({ w: 1618, r: 55 }, at)).toBe("never");
  });
  it("past twice his best, or far from the plan", () => {
    expect(oddSet({ w: 1300, r: 5 }, at)).toBe("best");
    expect(oddSet({ w: 270, r: 5 }, at)).toBe("far");
    expect(oddSet({ w: 270, r: 5 }, { ...at, warm: true })).toBeNull();
    expect(oddSet({ w: 540, r: 25 }, at)).toBe("far");
  });
  it("an ordinary set passes, and a typed one is only held to what a person can lift", () => {
    expect(oddSet({ w: 545, r: 6 }, at)).toBeNull();
    expect(oddSet({ w: 270, r: 5 }, { ...at, spoken: false })).toBeNull();
    expect(oddSet({ w: 1618, r: 55 }, { ...at, spoken: false })).toBe("never");
  });
  it("fifteen and fifty", () => {
    expect(twinReps(50, 12)).toEqual([15, 50]);
    expect(twinReps(15, 12)).toBeNull();
    expect(twinReps(5, 5)).toBeNull();
  });
});
