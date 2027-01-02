import { describe, expect, it } from "vitest";
import { respelled, spellingFix } from "./spelling";

// A NAME SPELLED THE WAY HE PUT IT RIGHT (W8, 1 January 2027): one name for one name, and nothing else of what he says.
const K = [{ from: "Carrigan", to: "Kerrigan" }];

describe("what is worth keeping of a name he put right", () => {
  it("the same name, said outright or the same to the ear", () => {
    expect(spellingFix("Carrigan", "kerrigan", { said: true })).toEqual({ from: "Carrigan", to: "Kerrigan" });
    expect(spellingFix("Carrigan", "Kerrigan")).toEqual({ from: "Carrigan", to: "Kerrigan" });
    expect(spellingFix("Carrigan's", "Kerrigan's")).toEqual({ from: "Carrigan", to: "Kerrigan" });
  });
  it("a short one is the same when every sound of it is", () => {
    for (const [a, b] of [["Jon", "John"], ["Kym", "Kim"], ["Sara", "Sarah"], ["Eric", "Erik"], ["Ana", "Anna"], ["Cate", "Kate"], ["Teri", "Terry"], ["Kris", "Chris"]] as const) expect(spellingFix(a, b), a).toEqual({ from: a, to: b });
    for (const [a, b] of [["Tim", "Tom"], ["Dan", "Don"], ["Jan", "Jane"], ["Ben", "Bob"], ["Kim", "Kip"], ["Ron", "Rob"]] as const) expect(spellingFix(a, b), a).toBeNull();
  });
  it("somebody else's name is no spelling", () => {
    expect(spellingFix("Mario", "Marco")).toBeNull();
    expect(spellingFix("Kim", "Jesse")).toBeNull();
  });
  it("nor is a word he uses every day, a different number of words, or the same name again", () => {
    expect(spellingFix("Practice", "Practise", { said: true })).toBeNull();
    expect(spellingFix("Ryan Lem", "Lem", { said: true })).toBeNull();
    expect(spellingFix("Kerrigan", "kerrigan", { said: true })).toBeNull();
    expect(spellingFix("the", "Thea", { said: true })).toBeNull();
  });
  it("and a spelling that is right for one of his people cannot be wrong everywhere", () => {
    expect(spellingFix("Brian", "Bryan", { said: true, people: ["Brian Cole"] })).toBeNull();
    expect(spellingFix("Brian", "Bryan", { said: true, people: ["Kim Lee"] })).toEqual({ from: "Brian", to: "Bryan" });
  });
});

describe("how his words are read", () => {
  it("whole names only, whatever their capitals, and whose it is stays", () => {
    expect(respelled("call carrigan about Carrigan's cleats", K)).toBe("call Kerrigan about Kerrigan's cleats");
    expect(respelled("Carriganville is a town", K)).toBe("Carriganville is a town");
    expect(respelled("email carrigan@example.com", K)).toBe("email carrigan@example.com");
  });
  it("not where he is talking about the letters, nor for somebody with a name of their own", () => {
    expect(respelled("it's spelled Carrigan", K)).toBe("it's spelled Carrigan");
    expect(respelled("call Brian Cole", [{ from: "Brian", to: "Bryan" }])).toBe("call Brian Cole");
    expect(respelled("call Brian Monday", [{ from: "Brian", to: "Bryan" }])).toBe("call Bryan Monday");
    expect(respelled("call Brian", [{ from: "Brian", to: "Bryan" }], ["Brian Cole"])).toBe("call Brian");
  });
  it("a name that is also a word is only ever the name where it is written as one", () => {
    const m = [{ from: "Mark", to: "Marc" }];
    expect(respelled("mark it done", m)).toBe("mark it done");
    expect(respelled("Mark it done", m)).toBe("Mark it done");
    expect(respelled("call Mark at noon", m)).toBe("call Marc at noon");
  });
  it("put right twice, the last one is how it is spelled, and two that answer each other change nothing", () => {
    expect(respelled("call Carrigan", [...K, { from: "Kerrigan", to: "Kerigan" }])).toBe("call Kerigan");
    expect(respelled("call Carrigan", [...K, { from: "Kerrigan", to: "Carrigan" }])).toBe("call Carrigan");
  });
  it("with nothing put right, his words are his words", () => expect(respelled("call Carrigan", [])).toBe("call Carrigan"));
});
