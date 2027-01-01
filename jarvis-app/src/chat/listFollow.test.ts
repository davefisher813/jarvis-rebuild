import { describe, expect, it } from "vitest";
import { onlyPoints } from "./itThat";
import { listRequest } from "./listFollow";

const read = (line: string) => listRequest(line, "2026-12-26", 4);
describe("a reply to a displayed list", () => {
  it.each(["Saved them all?", "Added those?", "Have you saved these items yet?", "Were they all added?", "Did you put all of them on my task list?"])("%s checks only", (s) => {
    expect(read(s)).toMatchObject({ check: true, indices: [0, 1, 2, 3] });
  });
  it.each(["add the first two bills", "save both reminders", "add them to my calendar", "schedule those", "add all the spices", "add the first two if you can find them"])("%s does not authorize task writes", (s) => {
    expect(read(s)).toBeNull();
  });
  it("keeps the day separate from the exact selection and rejects a count mismatch", () => {
    expect(read("Please put the second and fourth on tomorrow’s task list")).toMatchObject({ check: false, day: "2026-12-27", indices: [1, 3] });
    expect(read("Add both")).toMatchObject({ indices: [] });
    expect(read("Add numbers 2 and 8")).toMatchObject({ indices: [] });
  });
  it.each(["them all", "those both", "all of these", "add both of those"])("%s cannot be a title", (s) => expect(onlyPoints(s)).toBe(true));
});
