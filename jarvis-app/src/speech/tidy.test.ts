// What is tidied, and above all what is left alone: a rule that changes what he meant is worse than no rule.
import { describe, it, expect } from "vitest";
import { tidySpoken } from "./tidy";

describe("what was said, tidied by rule", () => {
  it("leaves out a filler that is only a noise, and keeps the sentence's capital", () => {
    expect(tidySpoken("Um, call Marco about Thursday.")).toBe("Call Marco about Thursday.");
    expect(tidySpoken("Call Marco, uh, about Thursday.")).toBe("Call Marco, about Thursday.");
    expect(tidySpoken("Okay. Umm, let's go at five.")).toBe("Okay. Let's go at five.");
    expect(tidySpoken("I think, er, Friday works.")).toBe("I think, Friday works.");
  });

  it("does not take a word for a filler", () => {
    expect(tidySpoken("Take him to the ER now.")).toBe("Take him to the ER now.");
    expect(tidySpoken("Umbrella, hummus and an Uber.")).toBe("Umbrella, hummus and an Uber.");
    expect(tidySpoken("Uh-huh, that works.")).toBe("Uh-huh, that works.");
    expect(tidySpoken("Meet at 5 p.m. sharp at the gym.")).toBe("Meet at 5 p.m. sharp at the gym.");
    expect(tidySpoken("iPhone charger for Dana.")).toBe("iPhone charger for Dana.");
  });

  it("makes the break he names, only when the words stand alone", () => {
    expect(tidySpoken("Buy milk. New line. Call Marco.")).toBe("Buy milk.\nCall Marco.");
    expect(tidySpoken("Buy milk, new line, call Marco.")).toBe("Buy milk\nCall Marco.");
    expect(tidySpoken("First thought. New paragraph. Second thought.")).toBe("First thought.\n\nSecond thought.");
    expect(tidySpoken("They launched a new line of shoes.")).toBe("They launched a new line of shoes.");
    expect(tidySpoken("Start a new paragraph of the essay tonight.")).toBe("Start a new paragraph of the essay tonight.");
  });

  it("takes back the sentence before Scratch That, and nothing else", () => {
    expect(tidySpoken("Dinner at five. Scratch that. Dinner at six.")).toBe("Dinner at six.");
    expect(tidySpoken("Call Marco. Dinner at five. Scratch that. Dinner at six.")).toBe("Call Marco. Dinner at six.");
    expect(tidySpoken("I need to scratch that itch.")).toBe("I need to scratch that itch.");
    expect(tidySpoken("Scratch that.")).toBe("");
  });

  it("never guesses a correction he did not name", () => {
    expect(tidySpoken("Meet at five, no, six.")).toBe("Meet at five, no, six.");
    expect(tidySpoken("No meeting Friday.")).toBe("No meeting Friday.");
  });

  it("leaves plain words exactly as they were", () => {
    for (const s of ["Dinner with Marco Thursday at 7 p.m.", "225 for 5", "Remind me to call the dentist tomorrow morning.", "What's due Friday?"]) expect(tidySpoken(s)).toBe(s);
  });
});
