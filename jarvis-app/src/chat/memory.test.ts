import { describe, it, expect } from "vitest";
import { factsNamed, meets, newWords, putRight, readFact, readForget, standing, type Kept } from "./memory";

// WHAT HE TELLS IT IS KEPT, ONCE, AND THE NEWEST WORD WINS (Dave, 26 December 2026: "It saves what matters on its own ... without being told to",
// "A correction sticks the first time, everywhere; he never repeats himself"). Pure readers on a fixed day.
const T = "2026-12-27";
const kept = (...texts: string[]): Kept[] => texts.map((text, i) => ({ id: `k${i}`, of: "memory", text, at: `2026-12-${String(10 + i)}` }));

describe("what is kept", () => {
  it.each([
    ["the gate code is 4471", "gate code", "4471"], ["gate code 4471", "gate code", "4471"], ["my locker combo is 12-34-56", "locker combo", "12-34-56"],
    ["the wifi password is Rockets2026!", "wifi password", "Rockets2026!"], ["our wifi is Haigen-5G", "wifi", "Haigen-5G"], ["our anniversary is June 12", "anniversary", "June 12"],
    ["my shoe size is 11", "shoe size", "11"], ["my favorite restaurant is Lupa", "favorite restaurant", "Lupa"], ["my dentist is Dr. Patel", "dentist", "Dr. Patel"],
    ["the plumber's number is 555 0199", "plumber's number", "555 0199"], ["I weigh 190", "weight", "190"], ["gym hours are 6am to 10pm", "gym hours", "6am to 10pm"],
    ["The office door code changed to 9921", "office door code", "9921"], ["I put my passport in the top drawer", "passport", "in the top drawer"],
    ["the spare key is under the mat", "spare key", "under the mat"], ["I left the keys with Kim", "keys", "with Kim"], ["parked on level 3", "car", "on level 3"], ["I’m parked in C4", "car", "in C4"],
    ["I moved my passport to the safe", "passport", "in the safe"], ["Kim lives in Denver", "Kim", "lives in Denver"], ["kim lives in Denver", "Kim", "lives in Denver"],
  ])("%s", (said, about, value) => expect(readFact(said, T)).toMatchObject({ about, value, one: true }));

  it.each(["Kim is allergic to peanuts", "Marco can’t eat gluten", "my wife is allergic to shellfish", "Kim prefers mornings", "Ryan plays shortstop", "Josh throws 88"])("%s, and there can be more than one", (said) =>
    expect(readFact(said, T)).toMatchObject({ one: false }));

  it("about him goes with what it knows of him", () => {
    for (const said of ["I never work out on Sundays", "I'm allergic to penicillin", "I live at 12 Oak Street"]) expect(readFact(said, T)?.self, said).toBeTruthy();
  });
  it("what he says to remember is kept whatever its shape", () => {
    expect(readFact("Remember that the bus leaves from the north lot", T)?.text).toBe("The bus leaves from the north lot");
    expect(readFact("fyi the bus leaves from the north lot", T)?.text).toBe("The bus leaves from the north lot");
  });

  // How things are today, what is on when, what is broken, what to do, and anything he is not sure of.
  it.each(["my back is sore", "my phone is dead", "the app is broken", "the dog is sick", "my wife is mad at me", "my day is full", "my car is making a noise", "the lights are on", "the code is wrong", "Josh is late",
    "Ryan plays Friday", "the game is at Veterans Park", "practice is at the Y", "I left work at 5", "I moved my dentist appointment to Friday", "the tournament is January 17", "my meeting is at 3",
    "remember to water the plants", "don't forget the milk", "Buy milk", "milk", "maybe the code is 4471", "I think the gate code is 4471", "if the code is 4471 it works", "what's the gate code", "is the gate code 4471?", "Kim said she'd call"])("%s is not one", (said) =>
    expect(readFact(said, T)).toBeNull());
});

describe("one fact, one answer", () => {
  const held = kept("The gate code is 4471", "I put my passport in the top drawer", "Kim lives in Boston", "Kim prefers mornings");
  const at = (said: string) => meets(readFact(said, T)!, held, T);

  it("said again, it is there already", () => {
    expect(at("the gate code is 4471").same?.id).toBe("k0");
    expect(at("gate code 4471").same?.id).toBe("k0");
  });
  it("a new word takes the old one's place", () => {
    expect(at("new gate code is 5512").was?.id).toBe("k0");
    expect(at("I moved my passport to the safe").was?.id).toBe("k1");
    expect(at("my passport is in the safe").was?.id).toBe("k1");
    expect(at("Kim lives in Denver").was?.id).toBe("k2");
    expect(at("Kim moved to Denver").was?.id).toBe("k2");
  });
  it("and never one about something else", () => {
    for (const said of ["the front gate code is 88", "the garage code is 4471", "Marco lives in Denver", "Kim works at Acme", "my weight is 190", "Kim likes tea"]) expect(at(said), said).toEqual({});
  });
  it("what is kept says how it is, not that it changed", () => {
    expect(newWords(readFact("new gate code is 5512", T)!, "The gate code is 4471", T)).toBe("The gate code is 5512");
    expect(newWords(readFact("the gate code changed to 88", T)!, "The gate code is 4471", T)).toBe("The gate code is 88");
    expect(newWords(readFact("the gate code is 5512", T)!, "The gate code is 4471", T)).toBe("The gate code is 5512");
  });
  it("two phones that could not see each other: the newest stands", () => {
    expect(standing(kept("The gate code is 4471", "The gate code is 5512", "Kim likes tea", "Kim likes coffee"), T).map((k) => k.text)).toEqual(["Kim likes coffee", "Kim likes tea", "The gate code is 5512"]);
  });
});

describe("putting one right", () => {
  it.each([
    ["no it's 5512", "The gate code is 4471", "The gate code is 5512"], ["actually 5512", "The gate code is 4471", "The gate code is 5512"], ["no, it’s 5512 now", "The gate code is 4471", "The gate code is 5512"],
    ["it's in the safe now", "I put my passport in the top drawer", "I put my passport in the safe"], ["actually June 14", "Our anniversary is June 12", "Our anniversary is June 14"],
  ])("%s", (said, held, now) => expect(putRight(said, held, T)).toBe(now));
  it.each([["actually 5:30", "I put my passport in the top drawer"], ["no, Josh Rudd", "The gate code is 4471"], ["no it isn't", "The gate code is 4471"], ["5512", "The gate code is 4471"], ["no it's 4471", "The gate code is 4471"], ["actually never mind", "The gate code is 4471"]])("%s says nothing about it", (said, held) =>
    expect(putRight(said, held, T)).toBeNull());
});

describe("forgetting", () => {
  it("what he wants gone", () => {
    expect(readForget("forget the gate code")).toBe("gate code");
    expect(readForget("forget what I said about Kim")).toBe("Kim");
    for (const said of ["forget that", "forget it", "that's not true anymore"]) expect(readForget(said), said).toBe("");
    for (const said of ["forget to call", "never mind", "don't forget the milk", "I forget the code", "that's right"]) expect(readForget(said), said).toBeNull();
  });
  it("by its words", () => {
    const held = kept("The gate code is 4471", "The wifi password is Rockets2026!", "Kim is allergic to peanuts");
    expect(factsNamed("gate code", held).map((k) => k.id)).toEqual(["k0"]);
    expect(factsNamed("Kim", held).map((k) => k.id)).toEqual(["k2"]);
    expect(factsNamed("locker", held)).toEqual([]);
  });
});
