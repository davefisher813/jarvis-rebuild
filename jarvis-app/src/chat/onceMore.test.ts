// What is one more of something he has, and what is not (onceMore.ts).
import { describe, it, expect } from "vitest";
import { readOnceMore } from "./onceMore";

describe("one more of something he has", () => {
  it.each([
    ["do team practice again on thursday", "team practice", "thursday"], ["Dinner with Marco again next Sunday at 7", "Dinner with Marco", "next Sunday at 7"], ["let's do the dinner with Marco again next sunday", "dinner with Marco", "next sunday"],
    ["session with Kim same time next week", "session with Kim", "next week"], ["session with Kim, same time same place, next wednesday", "session with Kim", "next wednesday"], ["session with Kim next wednesday same time", "session with Kim", "next wednesday"],
    ["same time next week for the session with Kim", "session with Kim", "next week"], ["same time next week with Kim", "Kim", "next week"], ["same session with Kim on wednesday", "session with Kim", "on wednesday"],
    ["copy team practice to wednesday", "team practice", "wednesday"], ["duplicate the dentist for January 8", "dentist", "January 8"], ["repeat team practice next monday too", "team practice", "next monday"],
  ])("%s", (line, name, when) => { expect(readOnceMore(line)).toEqual({ name, when }); });
  it.each([["same thing next friday", "next friday"], ["do the same thing on thursday at 5", "thursday at 5"], ["book the same thing next week", "next week"], ["do it again saturday", "saturday"], ["repeat that on January 9", "January 9"], ["same time the week after", "the week after"]])("the one before it: %s", (line, when) => {
    expect(readOnceMore(line)).toEqual({ name: null, when });
  });
  it.each(["another session with Kim on wednesday", "add another session with Kim on wednesday", "one more session with Kim on wednesday"])("its hour is his to say: %s", (line) => { expect(readOnceMore(line)).toEqual({ name: "session with Kim", when: "on wednesday", another: true }); });
  it.each([
    "same", "same here", "do it again", "practice again", "call Marco again", "remind me again on friday", "tell Kim again tomorrow", "the same thing happened on friday?", "same as last week", "practice every other tuesday", "repeat team practice every monday",
    "buy the same cones", "another day", "another time", "one more thing", "the kids were fighting again", "not again", "same old same old", "I need another one", "move practice to the same time as friday", "make it the same time every week",
  ])("is not one more of anything: %s", (line) => { expect(readOnceMore(line)).toBeNull(); });
});
