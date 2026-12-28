// What his thumb meant (typos.ts). The first list is slips he makes and the word each one is. The second is words and names one letter from one of those:
// read as a slip, each would have changed what he said.
import { describe, expect, it } from "vitest";
import { spelled } from "./spelled";
import { meantWord } from "./typos";

describe("one letter out of place", () => {
  it.each([["calender", "calendar"], ["cancle", "cancel"], ["practicr", "practice"], ["anythign", "anything"], ["somethng", "something"], ["repsonse", "response"], ["emial", "email"], ["flihgt", "flight"], ["basballs", "baseballs"], ["dentidt", "dentist"], ["thme", "them"], ["electrc", "electric"], ["dolars", "dollars"], ["rmind", "remind"], ["upcomng", "upcoming"]])("%s", (typed, word) => { expect(meantWord(typed)).toBe(word); });
  it.each(["calendar", "form", "three", "taking", "waiting", "wanting", "writing", "player", "parent", "minuets", "importance", "remains", "diner", "marco", "ryan", "lem", "pan", "ax", "chang"])("is a word already: %s", (typed) => { expect(meantWord(typed)).toBeNull(); });
  it("leaves a name, a capital and a code as he wrote them", () => { for (const l of ["Lunch with Cancle Smith", "the code is emial22", "see Thme Park"]) expect(spelled(l), l).toBe(l); });
});
