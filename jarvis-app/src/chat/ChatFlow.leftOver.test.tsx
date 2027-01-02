// @vitest-environment jsdom
// WHAT THE APP DID NOT DO BY ITSELF, AND WHAT THE MODEL HAS TO SAY ABOUT IT (28 December 2026). A line goes to the model when code could not be sure of it, or
// did a part of it. Three things went wrong there with a real model behind it: "No Decision Saved About Myrtle Beach" stood as the answer when the decision
// was in his notes under another word; "Nothing else needed from me" was written under a receipt; and an answer that was a card alone was asked for again.
import { answers, asked, calls, open, say, script, sent, thread, writes, drawn, words } from "./battery.test.kit";
import { describe, expect, it } from "vitest";

const shown = () => drawn().map(words);
describe("what the app looked for and did not find", () => {
  it("is asked of the model once, and what it answers is what he reads", async () => {
    await open("on");
    script(answers("Your camp note has it: Myrtle Beach is off for this year."));
    await say("what did we decide about Myrtle Beach");
    expect(sent()).toHaveLength(1);
    expect(shown().at(-1)).toContain("Myrtle Beach is off for this year");
    expect(thread()).not.toContain("No Decision Saved");
  });
  it.each(["off", "unreachable"] as const)("is said by the app itself, with the AI %s", async (way) => {
    await open(way);
    await say("what did we decide about Myrtle Beach");
    expect(shown().at(-1)).toContain("No Decision Saved About Myrtle Beach");
  });
});

describe("a line of which the app did all there was to do", () => {
  const LINE = "buy paper towels, and what's the deal with all this rain";
  it("ends there when the model has nothing left to say, and its word for that is never read", async () => {
    await open("on");
    script(answers("NOTHING LEFT"));
    await say(LINE);
    expect(writes()).toEqual(["+ task Buy Paper Towels"]);
    expect(sent()).toHaveLength(1);
    expect(thread()).not.toMatch(/nothing left/i);
    expect(shown().at(-1)).toContain("Buy Paper Towels");
  });
  it("and what it does say is still read", async () => {
    await open("on");
    script(answers("A front is parked over the coast. It should clear by Tuesday."));
    await say(LINE);
    expect(shown().at(-1)).toContain("clear by Tuesday");
  });
});

describe("an answer that is a card and no words", () => {
  it("is not asked for a second time", async () => {
    await open("on");
    // A task he never named, on a day he never said: it is put to him.
    script(calls(["create_task", { text: "Wire the deposit to the hotel", due: "2027-01-04" }]), answers(""));
    await say("what else should I be thinking about for the Myrtle Beach trip");
    expect(sent()).toHaveLength(2);
    expect(thread()).toContain("Add this task? Wire the deposit to the hotel");
    expect(writes()).toEqual([]);
    expect(asked()).toBe(2);
  });
});
