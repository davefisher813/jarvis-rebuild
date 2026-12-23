import { describe, expect, it } from "vitest";
import { jointOf, suggestJoint, COMPOUND_VERSION } from "./compound";
import { STARTER_EXERCISES } from "./starterLibrary";
import { readClass, isBlank, mergeClass, EMPTY_CLASS } from "./classify";

// System Pick "compound" B (Dave, 18 December 2026).
describe("compound", () => {
  it("suggests it for a multi-joint library lift, claims nothing for the rest, and his answer wins", () => {
    expect(suggestJoint("bench press")).toBe("compound");
    expect(suggestJoint("Curl")).toBeNull();
    expect(suggestJoint("Dave's Own Press")).toBeNull();
    expect(jointOf("Bench Press", "single")).toBe("single");
    expect(jointOf("Dave's Own Press", "compound")).toBe("compound");
    // Every suggested name is a real library lift: 48 of them.
    expect(STARTER_EXERCISES.filter((s) => suggestJoint(s.name))).toHaveLength(48);
  });
  it("keeps his answer with the version of the list it was given against", () => {
    const c = readClass({ joint: "single", jointVersion: COMPOUND_VERSION });
    expect(c).toMatchObject({ joint: "single", jointVersion: COMPOUND_VERSION });
    expect(isBlank(c)).toBe(false);
    expect(readClass({ joint: "nonsense" }).joint).toBeUndefined();
    expect(mergeClass(EMPTY_CLASS, c)).toMatchObject({ joint: "single", jointVersion: COMPOUND_VERSION });
  });
});
