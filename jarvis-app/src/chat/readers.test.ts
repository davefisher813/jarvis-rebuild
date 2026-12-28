// THE SMALL READERS, EACH BY ITSELF (28 December 2026). The everyday transcript holds what a whole line comes to in the conversation; this holds the pieces it
// is put together from, each with the lines it must leave alone. The day is handed to every one of them, so nothing here reads a clock.
import { describe, expect, it } from "vitest";
import { readSpan } from "./askSpan";
import { readChatter } from "./chatter";
import { wantsDone } from "./alsoHeard";
import { whichNamed } from "./matching";
import { numberPutRight, readFact } from "./memory";
import { readRevoke, readRule } from "./rules";
import { answerAndMore, saidToCard } from "./saidToCard";
import { keepAct, type Ask } from "./ask";
import type { ProposalContent } from "./tools/proposals";
import { readPlan } from "./plan";

const TODAY = "2026-12-26"; // a Saturday

describe("everything up to a day, and that day alone", () => {
  it.each([
    ["what is due by wednesday", "2026-12-26", "2026-12-30", "By Wednesday, Dec 30"], ["what is due before wednesday", "2026-12-26", "2026-12-29", "Before Wednesday, Dec 30"], ["what do i have through tuesday", "2026-12-26", "2026-12-29", "Through Tuesday, Dec 29"],
    ["what is due on wednesday", "2026-12-30", "2026-12-30", "Wednesday, Dec 30"], ["how long until friday", "2027-01-01", "2027-01-01", "Friday, Jan 1"],
    // "Through" is up to a day, and "run me through" is that day.
    ["run me through tomorrow", "2026-12-27", "2026-12-27", "Tomorrow"], ["walk me through friday", "2027-01-01", "2027-01-01", "Friday, Jan 1"],
    // A weekend or a week named by a day in it, and the one past the next one.
    ["do i have anything the weekend of the 23rd", "2027-01-23", "2027-01-24", "The Weekend of Jan 23"], ["what is on the week of january 11th", "2027-01-11", "2027-01-17", "The Week of Jan 11"],
    ["who do i have the weekend after next", "2027-01-09", "2027-01-10", "The Weekend of Jan 9"], ["what is on the week after next", "2027-01-04", "2027-01-10", "The Week of Jan 4"], ["what is on next weekend", "2027-01-02", "2027-01-03", "Next Weekend"], ["what is on this weekend", "2026-12-26", "2026-12-27", "This Weekend"],
  ])("%s", (q, from, to, label) => { expect(readSpan(q, TODAY)).toMatchObject({ from, to, label }); });
  it.each([
    ["how much on gas since new year's", "2026-01-01", "Since Jan 1"], ["what did i spend since christmas", "2026-12-25", "Since Dec 25"], ["how much since thanksgiving", "2026-11-26", "Since Nov 26"], ["what have i done since labor day", "2026-09-07", "Since Sep 7"],
    ["how much since the 4th of july", "2026-07-04", "Since Jul 4"], ["since new year's eve", "2025-12-31", "Since Dec 31"],
  ])("%s is from the last one there was, to today", (q, from, label) => { expect(readSpan(q, TODAY, { past: true })).toMatchObject({ from, to: TODAY, label }); });
});

describe("a decision he takes back, and one he asks about", () => {
  it.each([
    ["revoke my rule on receipts for Kim Lee", "receipts for Kim Lee", true], ["take back the no Sunday practice rule", "no Sunday practice", false], ["scrap what I decided about uniforms", "uniforms", true], ["the dress code rule is off", "dress code", false], ["drop that rule", null, true],
  ])("%s", (l, topic, sure) => { expect(readRevoke(l)).toEqual({ topic, sure }); });
  it.each(["delete the milk task", "take back the trophies", "drop Theo at practice", "forget about the movie"])("is not one: %s", (l) => { expect(readRevoke(l)).toBeNull(); });
  it("the words after it, whole", () => { expect(readRule("what did we decide on receipts for Kim Lee?")).toBe("receipts for Kim Lee"); expect(readRule("what are my plans on Friday")).toBeNull(); });
});

describe("a number put right in what he has just been read", () => {
  it.each([
    ["bump it to 13", "We cap the roster at 12", "We cap the roster at 13"], ["no, 14", "We cap the roster at 12", "We cap the roster at 14"], ["make it $50", "Lessons are $45 an hour", "Lessons are $50 an hour"], ["make it 50", "Lessons are $45 an hour", "Lessons are $50 an hour"],
  ])("%s, about %s", (said, held, now) => { expect(numberPutRight(said, held)).toBe(now); });
  it.each([["bump it to 13", "No practices on Sundays"], ["bump it to 13", "12 kids and 2 coaches"], ["no, I said Friday", "We cap the roster at 12"], ["13 people came", "We cap the roster at 12"]])("nothing to put right: %s, about %s", (said, held) => { expect(numberPutRight(said, held)).toBeNull(); });
});

describe("what is true tomorrow as well", () => {
  it.each([["Hector's allergic to shellfish"], ["The gate code is 5520"], ["Maddie went to Penn State"], ["lessons are $80 an hour"]])("is kept: %s", (l) => { expect(readFact(l, TODAY)).not.toBeNull(); });
  it.each([["Maddie went to school"], ["make sure the gate is locked"], ["practice is Friday at 5"], ["is Hector allergic to shellfish?"], ["my back is sore"]])("is not: %s", (l) => { expect(readFact(l, TODAY)).toBeNull(); });
});

describe("talk, said in one breath", () => {
  it.each([["thanks that's perfect", "thanks"], ["thx man", "thanks"], ["good morning", "greeting"]])("%s", (l, kind) => { expect(readChatter(l)?.kind).toBe(kind); });
  it.each(["thanks, now add milk", "good morning, what's today look like", "perfect game Friday at 5"])("has something in it: %s", (l) => { expect(readChatter(l)).toBeNull(); });
});

describe("a line that asks for something is never told that nothing was saved", () => {
  it.each(["clear my afternoon", "I feel like shit clear my afternoon", "I forgot the tip on that diner charge so it's really forty eight sixty", "so it's really 48.60", "you've got Theo as a four on that uniform list", "you have me down for Friday", "Marco's paid", "Marco paid me", "ran 3.25 this morning", "so that's handled", "we need to figure out the vans", "add it to the list"])("asks: %s", (l) => { expect(wantsDone(l)).toBe(true); });
  it.each(["it's really cold out", "you've got this", "my head is clear", "I got nothing done today", "I need a break", "what a day", "Karen called, she can't make it", "I ran into Marco today", "we lost"])("asks for nothing: %s", (l) => { expect(wantsDone(l)).toBe(false); });
});

describe("two of his things in one of his names", () => {
  const rows = ["Email Josh about Friday", "Buy milk", "Call the plumber", "Do Shoulder Exercises"], of = (q: string) => whichNamed(q, rows, (r) => r).map((x) => x.row);
  it("one word of it is enough where it is the only one", () => { expect(of("the plumber")).toEqual(["Call the plumber"]); expect(of("milk")).toEqual(["Buy milk"]); });
  it("the one every word of his fits comes before the one that is a word short", () => {
    const two = ["Write Spring Practice Plan", "Send Practice Plan to Chris"], name = (q: string) => whichNamed(q, two, (r) => r).map((x) => x.row);
    expect(name("the spring practice plan")).toEqual(["Write Spring Practice Plan"]);
    expect(name("the practice plan")).toEqual(two);
  });
  it("a letter out of place is looked at only when nothing fits as he wrote it", () => { expect(of("shoulder excercises")).toEqual(["Do Shoulder Exercises"]); expect(of("the dentist")).toEqual([]); });
});

const del: Ask = { state: "open", at: 0, lines: [], kind: "approval", title: "Delete This Task?", yes: "Delete Task", danger: true, act: keepAct({ kind: "delete_tasks", tasks: [{ id: "t1", was: { title: "Buy milk" } }] } as unknown as ProposalContent) };
describe("an answer with something more behind it", () => {
  it("\"no, it's done already\" turns the delete down and ticks it off", () => { expect(answerAndMore(del, "no, I already did it")).toEqual({ how: { no: true }, rest: "it's already done" }); });
  it("what he does not want done is never cut down to what he does", () => { for (const l of ["no don't, move it to Friday", "no, do not delete it, move it to Friday", "no don't delete it, move it to Friday"]) expect(answerAndMore(del, l)?.rest ?? l).not.toMatch(/^delete\b/i); });
  it("a plain no is only that", () => { expect(saidToCard(del, "no")).toEqual({ no: true }); expect(saidToCard(del, "no, leave it")).toEqual({ no: true }); });
});

describe("one order with its steps, and an order beside another", () => {
  it("tells who about the change", () => {
    expect(readPlan("move dinner to 7:30 and text Kim the new time", TODAY)?.map((x) => x.kind)).toEqual(["change", "tell"]);
    expect(readPlan("move dinner to 7:30, tell Marco, and watch for a reply", TODAY)?.map((x) => x.kind)).toEqual(["change", "tell", "watch"]);
  });
  it("leaves what he wants said to be said in his words", () => {
    for (const l of ["move dinner to 7:30 and text Kim I'm running late", "move dinner to 7:30 and tell Marco I'm bringing dessert", "move dinner to 7:30 and text Kim we can't stay long", "move practice to 6 and tell Kim thanks"]) expect(readPlan(l, TODAY)).toBeNull();
  });
});
