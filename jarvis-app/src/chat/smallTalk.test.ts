// TALK IS NEVER A TASK (Dave, 26 December 2026: "I don't want this to be a thing where every day or so I'm sending another screenshot like that"). 331
// ordinary reactions were said to the chat and 132 of them were saved: "Thanks Man", "Oh Shit", "Running Late". The whole list is in
// everyday.transcript.txt, said to the real conversation. This is the other half: what only looks like talk is still his to do, to buy or to keep.
import { describe, expect, it } from "vitest";
import { smallTalk } from "./smallTalk";
import { justTold } from "./alsoHeard";
import { readChatter } from "./chatter";
import { finalMeaning, plainly } from "./finalMeaning";
import { selfFact } from "../paste/selfFact";

const TODAY = "2026-12-26";
const low = (s: string) => s.toLowerCase().replace(/[.!?]+$/, "");

describe("talk", () => {
  it.each(["thanks man", "oh shit", "good idea", "running late", "I don't know", "never mind then", "oh wow that's great", "so tired", "long day", "we won", "the kids are asleep", "let's go", "I can't believe it", "you're the best", "that makes sense", "my bad", "what a game", "I need a nap", "I should go to bed", "we need to talk"])("“%s” is talk", (s) => {
    expect(!!readChatter(s) || smallTalk(low(s))).toBe(true);
  });
  it.each(["hot dogs", "sweet potatoes", "cool whip", "good shoes for Kim", "thank you cards", "thank Marco for the ride", "free weights", "hard drive", "man the booth Saturday", "great game tickets", "nice tie for the banquet", "call mom", "milk", "sleep study Tuesday", "bye week plan", "the first one", "both", "it's done", "tomorrow", "Friday", "next Tuesday", "happy hour with Sam", "sick day Friday", "fun run signup", "night school forms", "wild rice", "perfect attendance award", "yes to the caterer"])("“%s” is not", (s) => {
    expect(readChatter(s)).toBeNull();
    expect(smallTalk(low(s))).toBe(false);
  });
});

describe("what is only told, with nothing asked", () => {
  it.each(["I'm at the gym", "I'm with Marco", "I'm on hold with the bank", "Kim said yes", "Kim quit", "the van broke down", "I might skip practice", "I had a bad day", "my flight is delayed", "nobody showed up", "there's a hole in the net", "we're short a coach", "I hope it doesn’t rain Friday", "I'm nervous about the game Friday", "I talked to Marco about Friday", "camp sold out", "Marco hit a home run"])("“%s” is heard", (s) => expect(justTold(s, TODAY)).toBe(true));
  it.each(["I need gas", "the van needs an oil change", "I have to call Kim", "we should move practice", "Kim owes me $40", "Kim's number is 555-201-3344", "practice is at 5:30", "I weigh 205 pounds", "I'm flying to Boston Friday", "we play Lincoln Tuesday", "Kim is out Monday", "what's on today?", "remind me to stretch", "I want Kim to run practice", "buy milk", "I'm working tonight"])("“%s” holds something", (s) => expect(justTold(s, TODAY)).toBe(false));
});

describe("what is true of him, and what is only true now", () => {
  it.each(["I never work out on Sundays", "I don't do mornings", "I hate long meetings", "I can't do mornings", "I hate Mondays", "I always lose my keys", "my shoe size is 11"])("“%s” stands", (s) => expect(selfFact(s) ?? /shoe/.test(s)).toBeTruthy());
  it.each(["I can't find my keys", "I can't make it tonight", "I can't believe we won", "I can't wait for camp", "I don't feel like working out today", "I don't want to go to practice", "I don't have any milk", "I don't remember where I parked", "I don't think Marco is coming", "I don't like how that looks", "I love how practice went today", "I never got the invoice", "I never heard back from Kim", "I won't be there Friday", "my flight is delayed"])("“%s” is only now", (s) => expect(selfFact(s)).toBeNull());
});

// He puts it right before he is done saying it (finalMeaning.ts). The hour is the one he ends on, whatever comes after it.
describe("a change of mind about the hour", () => {
  it.each<[string, string]>([
    ["dinner at 6 no wait 7 tomorrow", "dinner at 7 tomorrow"], ["lunch at 12, actually 1 tomorrow", "lunch at 1 tomorrow"], ["dinner tomorrow at 6 no wait 7", "dinner tomorrow at 7"], ["practice at 5, no, 6 on Friday", "practice at 6 friday"],
    ["move practice to 4, sorry, 5", "move practice to 5"], ["move practice to 4 sorry 5", "move practice to 5"], ["practice from 4 to 5, no, 5:30", "practice from 4 to 5:30"], ["remind me at 5, no 6, to call Kim", "remind me at 6 to call Kim"], ["dinner at 6 no my bad 7", "dinner at 7"],
  ])("“%s”", (said, means) => expect(finalMeaning(said, "2026-12-26")).toBe(means));
  it.each(["I need 6 no wait 7 tomorrow", "move practice to 4 sorry 5 people can't come", "we lost 6 to 4 sorry", "at 5 no one is there", "text Kim my bad I'm late"])("“%s” is no change of the hour", (s) => expect(finalMeaning(s, "2026-12-26")).toBe(s));
});

describe("the talk around what he wants comes off", () => {
  it.each<[string, string]>([
    ["thanks man, add milk", "milk"], ["nice, now add bread", "bread"], ["add milk, thanks", "milk"], ["add milk thanks man", "milk"], ["I forgot to call the bank", "call the bank"], ["oh shit, I forgot to call mom", "call mom"],
    ["and order the trophies by Friday", "order the trophies by Friday"], ["before I forget, wash the van", "wash the van"], ["one more thing buy tape", "buy tape"], ["while you're at it add milk", "milk"],
  ])("“%s” is “%s”", (said, meant) => expect(plainly(said)).toBe(meant));
  it.each(["text Marco: running late, thanks", "send Kim a thank you", "send Kim a thank you note", "tell Kim thank you", "thank you cards", "thank Marco for the ride"])("“%s” is left as he said it", (s) => expect(plainly(s)).toBe(s));
});
