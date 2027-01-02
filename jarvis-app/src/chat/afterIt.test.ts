import { describe, expect, it } from "vitest";
import { readComesBack } from "./changeWords";
import { pointsBack } from "./itThat";
import { otherWay } from "./otherWay";
import { readAway, readNeverMind, readTakeBack } from "./readLine";
import { readSpendFix } from "./spendFix";
import { spelled } from "./spelled";

// WHAT HE SAYS RIGHT AFTER (2 January 2027). "Except next Tuesday" was a task called Except, "no Wednesdays" made it Wednesdays, "that was for the team" was "Got it", and
// "stop that" asked what to stop.
describe("a day left out of what comes back", () => {
  const LEFT: [string, string][] = [["not next tuesday though", "next tuesday"], ["except next tuesday", "next tuesday"], ["but not on january 5", "january 5"], ["not this week", "this week"], ["except for the 12th", "the 12th"], ["just not tomorrow", "tomorrow"]];
  it.each(LEFT)("%s", (line, when) => expect(readComesBack(line)).toMatchObject({ act: "skip", when, query: "it" }));
  it("every one of a day", () => {
    expect(readComesBack("not on weekends")).toMatchObject({ act: "repeat", days: "less", how: "on saturdays and sundays" });
    expect(readComesBack("no weekends")).toMatchObject({ act: "repeat", days: "less", how: "on saturdays and sundays" });
    expect(readComesBack("except sundays")).toMatchObject({ act: "repeat", days: "less", how: "on sundays" });
    expect(readComesBack("no wednesdays")).toMatchObject({ act: "repeat", days: "less", how: "on wednesdays" });
  });
  it("is not the wrong day beside the right one", () => { for (const t of ["not tomorrow. Friday", "not Sunday, Friday", "not tomorrow, friday", "not tuesday but thursday"]) expect(readComesBack(t), t).toBeNull(); });
  it("is not a way of talking", () => { for (const t of ["not now", "not really", "not bad", "not sure", "not yet", "except for the cones"]) expect(readComesBack(t), t).toBeNull(); });
  it("\"no Wednesdays\" takes them off and \"no, Wednesdays\" puts it on them", () => {
    expect(otherWay("no wednesdays")).toBe("no wednesdays");
    expect(otherWay("no, wednesdays")).toBe("make it wednesdays");
  });
});

describe("about the money he just wrote down", () => {
  const today = "2026-12-26";
  it("what it was for, where, when and how much", () => {
    expect(readSpendFix("that was for the team", today)).toEqual({ for: "the team" });
    expect(readSpendFix("for the net", today)).toEqual({ for: "the net" });
    expect(readSpendFix("it was at home depot not lowes", today)).toEqual({ at: "home depot", not: "lowes" });
    expect(readSpendFix("that was yesterday", today)).toEqual({ on: "2026-12-25" });
    expect(readSpendFix("that was on thursday", today)).toEqual({ on: "2026-12-24" });
    expect(readSpendFix("45 not 40", today)).toEqual({ cents: 4500 });
    expect(readSpendFix("it was $45.50, not 40", today)).toEqual({ cents: 4550 });
  });
  it("and nothing else", () => { for (const t of ["that was fun", "it was a lot", "for real", "for now", "that was at 6", "it was for tomorrow", "thanks", "was that for the team?", "that's good"]) expect(readSpendFix(t, today), t).toBeNull(); });
});

describe("taking it back", () => {
  it("in any words", () => {
    for (const t of ["stop that", "stop it", "cancel that", "don't do that", "i don't want that", "i didn't ask for that", "please stop that", "never mind all that", "nah just forget it", "forget i said anything"]) expect(readTakeBack(t) || readNeverMind(t), t).toBe(true);
  });
  it("is not about something by name", () => { for (const t of ["stop the meds reminder", "don't forget the cones", "i don't want practice on friday", "forget the milk", "stop at the store"]) expect(readTakeBack(t) || readNeverMind(t), t).toBe(false); });
  it("one of several, by its place", () => {
    expect(readAway("take the second one off")).toBe("the second one");
    expect(readAway("remove the last two")).toBe("the last two");
    expect(readAway("never mind, the second one")).toBe("the second one");
    expect(readAway("take the kids off the list")).toBeNull();
  });
});

describe("what only points back", () => {
  it("is never the name of a thing", () => { for (const t of ["What You Just Said", "What We Talked About", "The Stuff You Listed"]) expect(pointsBack(t), t).toBe(true); });
  it("and a thing is", () => { for (const t of ["Call the Printer", "What to Wear", "The List for Marco", "Steps for the Banquet"]) expect(pointsBack(t), t).toBe(false); });
  it("\"em\" is them, and the em dash is the em dash", () => {
    expect(spelled("put em on my list")).toBe("put them on my list");
    expect(spelled("the em dash")).toBe("the em dash");
  });
});
