// HIS LINE, PUT INTO PLAIN WORDS (plainWords.ts and the steps it runs). Each table is one step: the line as he says it or types it, and what the readers are
// given. Under each is a list of lines with the same words in them that mean something else, and those have to come through as they were.
import { describe, expect, it } from "vitest";
import { marked, whose } from "./apostrophes";
import { otherWay } from "./otherWay";
import { paused } from "./pauses";
import { hisOwnWords, unmarked } from "./phoneMarks";
import { asTyped, bareWords, plainWords, spokenWords } from "./plainWords";
import { roughHours, shortDays } from "./roughTime";
import { spelled } from "./spelled";
import { tailOff, toThePoint } from "./toThePoint";

const TODAY = "2026-12-26", PEOPLE = ["Marco Diaz", "Kim Lee", "Josh Rudd"];
type Rows = readonly (readonly [string, string])[];

describe("the marks the phone put in and he never said", () => {
  const OFF: Rows = [
    ["The plumber wants $200.", "the plumber wants $200"], ["Practice canceled tomorrow.", "practice canceled tomorrow"], ["Can you add milk to my list?", "can you add milk to my list"], ["Do laundry?", "do laundry"],
    ["Do the dishes tonight?", "do the dishes tonight"], ["Do that Friday?", "do that Friday"], ["Do yoga every morning at 6?", "do yoga every morning at 6"], ["Gas was $54. Log it.", "gas was $54. log it"],
    ["call Kim at 5 p.m.", "call Kim at 5 pm"], ["Set an alarm. 6 a.m.", "set an alarm, 6 am"], ["Dinner at 7 p.m. Buy milk.", "dinner at 7 pm. buy milk"], ["Buy milk. Eggs. And bread.", "buy milk, eggs, and bread"], ["add 2 lbs. of chicken", "add 2 lbs of chicken"],
  ];
  it.each(OFF)("%s", (said, is) => { expect(unmarked(said)).toBe(is); });
  // A name keeps its capital and a question that is one keeps its mark.
  it.each(["Marco is coming Friday", "Best Buy 129", "Elite Squad at 5", "do the kids have practice Friday?", "do the dishes need rinsing?", "what time is it?", "call Kim at 5 pm"])("leaves alone: %s", (l) => { expect(unmarked(l)).toBe(l); });
  it("keeps a mark that may be part of a password", () => {
    expect(unmarked("the wifi password is Rockets2026!")).toBe("the wifi password is Rockets2026!");
    expect(unmarked("Practice is moved!")).toBe("practice is moved");
  });
  it("keeps what is his to say to somebody as he said it", () => {
    expect(unmarked("Text Marco I'm late. See you there.")).toContain("late. See you there");
    expect(hisOwnWords("note to self the gate sticks")).toBe(true);
    expect(hisOwnWords("move practice to 5")).toBe(false);
  });
});

describe("a day in three letters, and an hour that is only rough", () => {
  const DAYS: Rows = [["practice mon through fri 3 to 6", "practice Monday through Friday 3 to 6"], ["is mon a holiday", "is Monday a holiday"], ["dentist wed at 9", "dentist Wednesday at 9"], ["dinner sat at 7", "dinner Saturday at 7"], ["mon. at 5", "Monday at 5"]];
  it.each(DAYS)("%s", (said, is) => { expect(shortDays(said)).toBe(is); });
  it.each(["we sat with Marco", "wed the couple in June", "wed like to come", "too much sun", "Sat, Dec 26 at 5", "the kids sat"])("is not a day: %s", (l) => { expect(shortDays(l)).toBe(l); });
  const HOURS: Rows = [["tomorrow around 7 pm", "tomorrow at 7 pm"], ["at like 8:30", "at 8:30"], ["friday at 7ish", "friday at 7"], ["remind me around 9 to call Kim", "remind me at 9 to call Kim"]];
  it.each(HOURS)("%s", (said, is) => { expect(roughHours(said)).toBe(is); });
  it.each(["around 7 people came", "about 20 bucks", "it's about 5 miles", "it was around 9 pounds"])("is not an hour: %s", (l) => { expect(roughHours(l)).toBe(l); });
  it("says a day of the month, however it is written", () => {
    expect(spelled("move the parent meeting to the fourteenth")).toBe("move the parent meeting to the 14th");
    expect(spelled("came in fourth")).toBe("came in fourth");
  });
});

describe("the apostrophe a thumb leaves out", () => {
  const PUT: Rows = [
    ["ill be at the gym", "i'll be at the gym"], ["were meeting Marco at 7", "we're meeting Marco at 7"], ["milks done", "milk's done"], ["the oil changes done", "the oil change's done"], ["milks done and I need to call the vet", "milk's done and I need to call the vet"], ["milks done plumbers done", "milk's done plumber's done"],
  ];
  it.each(PUT)("%s", (said, is) => { expect(marked(said).toLowerCase()).toBe(is.toLowerCase()); });
  it.each(["were you there", "he is ill", "the dog and its bowl", "get the dishes done", "is the milk done", "bring my id", "mark my old reminders done", "mark all my reminders done", "check these tasks done", "the kid's Friday lesson", "Kim's Friday lesson is at 6", "it's on Friday"])("leaves alone: %s", (l) => { expect(marked(l)).toBe(l); });
  it("knows whose it is, and who is owed, when the name is typed small", () => {
    expect(whose("I owe steve jones 25 for lunch")).toBe("I owe Steve Jones 25 for lunch");
    expect(whose("steve jones owes me 40")).toBe("Steve Jones owes me 40");
    expect(whose("I owe about 40")).toBe("I owe about 40");
    expect(whose("I owe Steve jones around 25")).toBe("I owe Steve Jones around 25");
    expect(whose("I owe Kim around 25")).toBe("I owe Kim around 25");
  });
});

describe("the talk around a thing", () => {
  const POINT: Rows = [
    ["who am I waiting on, I've lost track", "who am I waiting on"], ["did I have Owen last weekend or was that the one before I can't remember", "did I have Owen last weekend"], ["what's my bank balance just curious", "what's my bank balance"],
    ["does anybody still owe me money cause I feel like somebody does", "does anybody still owe me money"], ["fix the wheel should say buy new wheel, its toast", "fix the wheel should say buy new wheel"], ["cancel the haircut, the guy's place is dead", "cancel the haircut, the guy's place is dead"],
  ];
  it.each(POINT)("%s", (said, is) => { expect(toThePoint(said, TODAY)).toBe(is); });
  // Each of these says more than how he is, and a front that asks for something stays with what it is in front of.
  it.each(["gas was $54. when's the phone bill due", "we're dropping the 9U team for good. also buy stamps. when do I talk to Tess", "tell Kim it's broken", "text Marco the mower is no good, it's dead"])("keeps all of: %s", (l) => { expect(toThePoint(l, TODAY)).toBe(l); });
});

describe("what he says to it on the end", () => {
  const OFF: Rows = [
    ["add milk thanks ok", "add milk"], ["dentist Friday at 9 pls", "dentist Friday at 9"], ["tell the team practice is at 5 thanks", "tell the team practice is at 5"], ["oh also let Kim know when practice is thank you", "oh also let Kim know when practice is"],
    ["that's not right thanks", "that's not right"], ["ask Kim to send me her schedule thank you", "ask Kim to send me her schedule"], ["I can't make it ok", "I can't make it"], ["the app is broken man", "the app is broken"],
  ];
  it.each(OFF)("%s", (said, is) => { expect(tailOff(said)).toBe(is); });
  // Each of these ends on what it is about, or on the words he gave for somebody.
  it.each(["text Marco thanks", "oh also text Marco thanks", "tell my mom thank you", "reply to Kim and say yes thanks", "text Marco: running late thanks", "is Friday ok", "send Kim a thank you", "wait for Alfred", "perfect thanks", "text Kim to call me when you can"])("keeps all of: %s", (l) => { expect(tailOff(l)).toBe(l); });
});

describe("a pause he left out", () => {
  it("puts one in where the next thing starts", () => {
    expect(paused("add milk to my list scratch that add eggs to my list")).toBe("add milk to my list, scratch that add eggs to my list");
    expect(paused("milk's done plumber's done")).toBe("milk's done, plumber's done");
    expect(paused("call the vet tomorrow at 9 pick up milk")).toBe("call the vet tomorrow at 9, pick up milk");
  });
  it.each(["something came up so I'm gonna need you to cancel whatever I have going on Friday", "Coach is gonna need to know the new time, can you email it"])("puts none in: %s", (l) => { expect(paused(l)).toBe(l); });
  it.each(["do laundry call mom", "who should I call to fix the sink", "Wait for Alfred", "remind me friday 7:30am bring extra tees", "remind me at 7:30 pick up the tees"])("leaves alone, or cuts it in no wrong place: %s", (l) => { expect(paused(l).replace(/,/g, "")).toBe(l); });
});

describe("the same thing, said another way round", () => {
  const TURNED: Rows = [
    ["don't cancel it just move it to the 14th", "move it to the 14th"], ["nudge the parent meeting to the 14th", "move the parent meeting to the 14th"], ["kick the lesson back an hour", "push the lesson back an hour"], ["scoot that to Tuesday same time", "move that to Tuesday"],
    ["the haircut's due Monday", "the haircut is due Monday"], ["the evaluation is on the 5th at 4:30, and that'll run me about 90 minutes", "the evaluation is on the 5th at 4:30 for 90 minutes"],
    ["coach called, game moved to Saturday at 10", "game moved to Saturday at 10"], ["Nora's birthday is February 9, so I need you to know that", "remember Nora's birthday is February 9"], ["Tyler throws left just so you know", "remember Tyler throws left"],
    ["birthday party, January 10, 1-4, jump city", "birthday party January 10 from 1-4 at jump city"], ["dinner with Nora, Saturday 7, giannis", "dinner with Nora Saturday at 7 at giannis"],
  ];
  it.each(TURNED)("%s", (said, is) => { expect(otherWay(said)).toBe(is); });
  it.each([
    "milk, eggs, bread", "call Kim, Friday, bring the bats", "coach called, he can't make it", "Kim's moved to Denver", "text Kim practice is at 5 so she knows", "don't forget to call Kim", "bring the bats to practice Friday", "Kim's due date is March 3",
  ])("leaves alone: %s", (l) => { expect(otherWay(l)).toBe(l); });
});

describe("all of it, in order", () => {
  const ALL: Rows = [
    ["Add milk to my list, scratch that, add eggs to my list.", "add eggs to my list"], ["remind me tomorrow around seven in the evening to text Mike the lineup", "remind me tomorrow at 7 in the evening to text Mike the lineup"], ["move marcos lesson to wed", "move Marco's lesson to Wednesday"],
  ];
  it.each(ALL)("%s", (said, is) => { expect(plainWords(said, TODAY, PEOPLE).replace(/[.]$/, "")).toBe(is); });
  it("reads talk as it stands", () => {
    expect(bareWords("same old same old thank you", TODAY)).toBe("same old same old");
    expect(bareWords("oh also are you there", TODAY)).toBe("are you there");
    expect(bareWords("good morning ok", TODAY)).toBe("good morning");
    expect(bareWords("ok so thats wrong", TODAY)).toBe("that's wrong");
  });
  it("puts his own words in front of somebody in the letters he typed", () => {
    expect(asTyped("Ok so the App is broken", "the app is broken")).toBe("the App is broken");
    expect(asTyped("bk me a flight", "book me a flight")).toBe("book me a flight");
  });
  it("spells his people's names, and leaves nothing out of the line until the talk comes off", () => {
    expect(spokenWords("text marco im late", PEOPLE)).toBe("text Marco I'm late");
    expect(bareWords("hey uh text marco im late", TODAY, PEOPLE)).toBe("text Marco I'm late");
  });
});
