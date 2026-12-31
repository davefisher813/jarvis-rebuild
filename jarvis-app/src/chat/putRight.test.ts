import { describe, expect, it } from "vitest";
import { readPutRight } from "./putRight";

// Saturday. The words only: what they come to against his list is held in stress/dates.test.tsx, on the records.
const read = (s: string, after = true) => { const p = readPutRight(s, "2026-12-26", after); return p && [p.right, p.wrong, p.of, ...(p.name ? [p.name] : [])]; };

describe("a date put right", () => {
  it.each([
    ["the due date is Friday, not tomorrow", ["Friday", "tomorrow", "due"]],
    ["it's not due tomorrow, it's due Friday", ["Friday", "tomorrow", "due"]],
    ["not tomorrow, Friday", ["Friday", "tomorrow", "any"]],
    ["change the due date from tomorrow to Friday", ["Friday", "tomorrow", "due"]],
    ["wrong day, it's Friday", ["Friday", null, "any"]],
    ["the time is 4, not 3", ["4", "3", "time"]],
    ["the due date is 1/1 not 12/27", ["1/1", "12/27", "due"]],
    ["the monthly report's due date is Friday, not tomorrow", ["Friday", "tomorrow", "due", "the monthly report"]],
    ["they pushed the deadline to Friday", ["Friday", null, "due"]],
    ["I meant for it to be due Friday", ["Friday", null, "due"]],
    ["it says tomorrow but it's due Friday", ["Friday", "tomorrow", "due"]],
    ["it's not due tomorrow", [null, "tomorrow", "due"]],
    ["wrong day", [null, null, "any"]],
  ])("%s", (line, want) => expect(read(line)).toEqual(want));

  it.each(["is the due date Friday or tomorrow?", "why isn't it due Friday", "I have a date Friday", "I'm due for a checkup Friday", "what a wrong day to be sick", "order jerseys Friday, not tomorrow", "I meant to go Friday", "save the date, Friday", "I need to call mom tomorrow"])("is not one: %s", (line) => expect(read(line)).toBeNull());

  it("a bare day after a no is one only right after something was put there", () => { expect(read("no, Thursday")).toEqual(["Thursday", null, "any"]); expect(read("no, Thursday", false)).toBeNull(); });
});
