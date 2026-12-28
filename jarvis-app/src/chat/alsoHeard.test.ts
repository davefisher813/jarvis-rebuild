// A piece of a sentence is no name for anything, and no topic to say back to him (alsoHeard.ts `aScrap`, records/question.ts `aTopic`).
import { describe, expect, it } from "vitest";
import { aScrap, justTold } from "./alsoHeard";
import { aTopic } from "./records/question";

describe("what a thing may be called", () => {
  it.each([
    ["That's Going", "event"], ["One's", "event"], ["Get That Booked for Me", "task"], ["Yeah So Out So Go Ahead", "money"], ["Marco Needs a Text That Says", "money"], ["Top Priority Right Now", "task"], ["My Sleep Lately", "task"], ["Practice Instead", "event"],
    ["Yeah So I'm Gonna Be Meeting up with Marco and That's", "event"], ["Bank and I Know I'm Gonna Forget", "task"], ["Out of Everything I Have Going on What's the One Thing I Need to Be On", "task"], ["Wait No You Know What's Gonna Work Better", "event"], ["Text Coach That", "task"],
  ] as const)("a scrap: %s", (name, kind) => { expect(aScrap(name, kind)).toBe(true); });
  it.each([
    ["Tell Kim That I'm Running Late", "task"], ["Ask Marco If He's Coming", "task"], ["Find Out What Time Practice Is", "task"], ["Figure Out What to Do", "task"], ["Text Coach When I Get There", "task"], ["Make Sure the Van Is Clean Before We Leave", "task"], ["Put the Bag in the Car", "task"],
    ["Going Away Party", "event"], ["So You Think You Can Dance Tickets", "event"], ["There's No School", "event"], ["Dinner with Mike and I", "event"], ["Lesson with Ryan Lem", "event"], ["Parent Meeting About Uniforms and Fees", "event"], ["Get It Together Seminar", "event"],
    ["Buy Oat Milk Instead", "task"], ["Plan B", "task"], ["Vitamin A", "task"], ["Check In", "task"], ["Things to Do", "task"], ["My Gym Bag Has Gotta Go in the Car", "task"], ["Chipotle", "money"], ["Oil Change for the Truck", "money"],
  ] as const)("a name: %s", (name, kind) => { expect(aScrap(name, kind)).toBe(false); });
});

describe("what an answer may say back to him", () => {
  it.each(["end", "asking", "put food together", "right very first thought", "trying figure money"])("no topic: %s", (t) => { expect(aTopic(t)).toBe(false); });
  it.each(["gas", "whole foods", "january", "field time", "print shop", "uniform order", "elite squad camp"])("a topic: %s", (t) => { expect(aTopic(t)).toBe(true); });
});

describe("only telling", () => {
  it.each(["I'm at the gym", "Kim said yes", "the van broke down", "I know what I did"])("told: %s", (l) => { expect(justTold(l, "2026-12-26")).toBe(true); });
  it.each(["I lost track can you tell me what day it is", "I had an idea write that down", "we went to the shop what do I have left"])("wants something: %s", (l) => { expect(justTold(l, "2026-12-26")).toBe(false); });
});
