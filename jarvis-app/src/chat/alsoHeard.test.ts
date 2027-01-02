// A piece of a sentence is no name for anything, and no topic to say back to him (alsoHeard.ts `aScrap`, records/question.ts `aTopic`).
import { describe, expect, it } from "vitest";
import { aScrap, justTold, noteNamed, wantsDone } from "./alsoHeard";
import { aTopic } from "./records/question";

describe("what a thing may be called", () => {
  it.each([
    ["That's Going", "event"], ["One's", "event"], ["Get That Booked for Me", "task"], ["Yeah So Out So Go Ahead", "money"], ["Marco Needs a Text That Says", "money"], ["Top Priority Right Now", "task"], ["My Sleep Lately", "task"], ["Practice Instead", "event"],
    ["Yeah So I'm Gonna Be Meeting up with Marco and That's", "event"], ["Bank and I Know I'm Gonna Forget", "task"], ["Out of Everything I Have Going on What's the One Thing I Need to Be On", "task"], ["Wait No You Know What's Gonna Work Better", "event"], ["Text Coach That", "task"],
    ["Bank Needs a Call So Give Me a Nudge", "event"], ["The Electric Bill It's Gotta Be Paid", "event"], ["Get Rid of That Last Task I Put In", "task"], ["Don't Erase Them", "task"], ["Milk Put It on the List", "task"], ["Dinner with Marco, Put It on My Calendar", "event"], ["Feels Like All Do Is Hand People Money", "money"], ["Every Last Thing on It Call It Off", "event"], ["Keep My Tasks", "task"],
    ["Is the Same", "task"], ["Was Late Again", "event"], ["Has Been Crazy", "task"], ["Same as Last Week", "task"], ["Same Thing", "task"], ["The Same Thing Again", "event"], ["Same Time with Kim", "task"], ["Same Place", "event"],
  ] as const)("a scrap: %s", (name, kind) => { expect(aScrap(name, kind)).toBe(true); });
  it.each([
    ["Tell Kim That I'm Running Late", "task"], ["Ask Marco If He's Coming", "task"], ["Find Out What Time Practice Is", "task"], ["Figure Out What to Do", "task"], ["Text Coach When I Get There", "task"], ["Make Sure the Van Is Clean Before We Leave", "task"], ["Put the Bag in the Car", "task"],
    ["Going Away Party", "event"], ["So You Think You Can Dance Tickets", "event"], ["There's No School", "event"], ["Dinner with Mike and I", "event"], ["Lesson with Ryan Lem", "event"], ["Parent Meeting About Uniforms and Fees", "event"], ["Get It Together Seminar", "event"],
    ["Same Day Delivery", "task"], ["Same Sex Wedding Tasting", "event"], ["Buy the Same Cones", "task"],
    ["Buy Milk and Put It in the Fridge", "task"], ["Buy Oat Milk Instead", "task"], ["Plan B", "task"], ["Vitamin A", "task"], ["Check In", "task"], ["Things to Do", "task"], ["My Gym Bag Has Gotta Go in the Car", "task"], ["Chipotle", "money"], ["Oil Change for the Truck", "money"],
    ["Clear the Snow off the Steps", "task"], ["Cancel the Gym Membership", "task"], ["Keep the Receipts from Boston", "task"], ["Delete Old Photos", "task"], ["Look at the Roster", "task"], ["Leave the Key with Kim", "task"], ["Undo the Bolts on the Gate", "task"],
  ] as const)("a name: %s", (name, kind) => { expect(aScrap(name, kind)).toBe(false); });
});

describe("what an answer may say back to him", () => {
  it.each(["end", "asking", "put food together", "right very first thought", "trying figure money", "open parent asking lesson", "moved there", "making"])("no topic: %s", (t) => { expect(aTopic(t)).toBe(false); });
  it.each(["gas", "whole foods", "january", "field time", "print shop", "uniform order", "elite squad camp"])("a topic: %s", (t) => { expect(aTopic(t)).toBe(true); });
});

describe("only telling", () => {
  it.each(["I'm at the gym", "Kim said yes", "the van broke down", "I know what I did"])("told: %s", (l) => { expect(justTold(l, "2026-12-26")).toBe(true); });
  it.each(["I lost track can you tell me what day it is", "I had an idea write that down", "we went to the shop what do I have left"])("wants something: %s", (l) => { expect(justTold(l, "2026-12-26")).toBe(false); });
});

// He asked for something, so he is never told "Got it · Nothing was saved" (27 December 2026: 32 of 164 new lines were, with the AI off).
describe("something in it is asked for", () => {
  it.each(["I just dropped 42 bucks on gas", "filled up the truck and that was $42", "We're out of milk so throw milk on the list there was something else too", "it's happening again shoot Marco a message that I'm late", "January practice is gonna be inside Coach told me so write that down", "that list is stressing me out I can't even look at it clear every task off of there", "the logo we were going back and forth on where did I land", "there's a few people like who have I not heard from yet", "I'm already stressed about next week how bad is it", "I hand people money all day I just forked over $42", "practice went over and Coach needs a text so don't let me forget", "paid Marco 40 friday and the field guy 60 and then the other guy", "venmoed Kim 25"])("yes: %s", (l) => { expect(wantsDone(l)).toBe(true); });
  it.each(["Kim wants to reschedule", "I dropped my phone", "every single day is the same", "practice went late and everybody was tired", "we won", "I'm about to take a nap", "how crazy is that", "Coach might send us an email", "the van broke down", "I know what I did", "give me a break", "oh well what can you do", "I sent Marco a message", "he's the one who is the best at it", "I spent 2 hours on the roster", "paid 3 bills today", "spent 45 minutes on the phone", "I paid for 2 of them", "spent 2 and a half hours on it"])("no: %s", (l) => { expect(wantsDone(l)).toBe(false); });
});

describe("what a note is called", () => {
  it.each([["I had this thought what if we did a pitching camp you know in August right before everybody goes back to school", "pitching camp in August"], ["Coach said starting in January we're gonna be inside", "Coach said starting in January we're gonna be inside"], ["I've been thinking about new uniforms for the spring", "new uniforms for the spring"], ["Coach said starting in January we're gonna be inside like practice is gonna be indoors", "Coach said starting in January we're gonna be inside"]])("%s", (said, name) => { expect(noteNamed(said)).toBe(name); });
  it.each(["the gate code is 4471", "Coach said practice is indoors", "idea: pitching camp in August", "thinking cap"])("its own first words: %s", (said) => { expect(noteNamed(said)).toBeNull(); });
});
