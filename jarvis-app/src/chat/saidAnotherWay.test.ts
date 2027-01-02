// THE SAME THINGS, SAID ANOTHER WAY (2 January 2027). A hundred and twenty new lines turned these up: each rule is held here to the lines it is for and to the ones beside them
// that it must leave alone. What is saved for each of them is held in stress/fresh.test.kit.ts.
import { describe, expect, it } from "vitest";
import { wantsDone } from "./alsoHeard";
import { finalMeaning } from "./finalMeaning";
import { otherWay } from "./otherWay";
import { bareWords } from "./plainWords";
import { namesHisOwn } from "./records/question";
import { classifyLine } from "../paste/deterministic";
import { readParts, splitParts } from "../paste/parts";
import { readWhen } from "../paste/when";

// A Saturday. Every reader here is handed its own today.
const SAT = "2026-12-26";

describe("turned into the order the readers know", () => {
  it.each([["trash goes out every sunday night can you remind me", "trash goes out every sunday night remind me"],
    ["scratch practice monday, do it tuesday same time", "move practice monday to tuesday"], ["cancel practice monday, do it tuesday at 6", "move practice monday to tuesday at 6"],
    ["ping me monday before practice to grab the first aid kit", "remind me before practice monday to grab the first aid kit"],
    ["send the team a message that practice is canceled monday", "tell the team practice is canceled monday"], ["send the parents a text that we're running late", "tell the parents we're running late"],
    ["practice is tuesdays and thursdays 5:30 to 7", "practice tuesdays and thursdays 5:30 to 7"], ["starting January 5th practice is Tuesdays and Thursdays 5:30 to 7", "practice Tuesdays and Thursdays 5:30 to 7 starting January 5th"],
    ["games friday at 6 and sunday at 2 both at eastside", "games friday at 6 at eastside and sunday at 2 at eastside"],
    ["the Riverside check came in, 1500", "got $1500 from Riverside"], ["kim's payment came in yesterday, 200", "got $200 from kim yesterday"], ["kim's payment came in, 200 yesterday", "got $200 from kim yesterday"], ["the check from Kim came in, 200", "got $200 from Kim"],
    ["i never got back to the insurance lady about the van", "i need to get back to the insurance lady about the van"],
    ["remind me when I leave tonight about the gym bag", "remind me tonight about the gym bag"], ["remind me at 5 when I leave work to get gas", "remind me at 5 to get gas"]])("%s", (l, to) => { expect(otherWay(l)).toBe(to); });
  it.each(["cancel practice monday and call kim", "remind me monday to grab the cones before practice", "send the team roster to kim", "send kim a message", "text marco see you tomorrow", "call marco and see if he's in",
    "practice is tuesday at 5", "marco and kim are both at eastside", "lunch friday at 12 and both kids are at home", "the last check came in, 1500", "the check came in the mail", "i never got back to sleep", "I never got back to it",
    // A day is no hour: when he leaves is still asked for.
    "remind me tomorrow when I leave work to get gas", "remind me friday when I get home to call the bank"])("leaves alone: %s", (l) => { expect(otherWay(l)).toBe(l); });
});

describe("a change of mind in the same breath", () => {
  const meant = (l: string) => finalMeaning(l, SAT, ["Call the plumber", "Team Practice"]);
  it.each([["call the plumber, I mean the electrician tuesday", "call the electrician tuesday"], ["remind me to call the plumber. I mean the electrician tuesday", "remind me to call the electrician tuesday"],
    ["buy two no three cases of water", "buy three cases of water"], ["move practice to 7 no 6", "move practice to 6"]])("%s", (l, to) => { expect(meant(l)).toBe(to); });
  it.each(["I mean it, call the plumber", "buy two or three cases of water", "no three point line on that court", "my anniversary is june 12 and I better not forget it this year", "don't forget it's friday"])("leaves alone: %s", (l) => { expect(meant(l)).toBe(l); });
});

describe("the talk around it, and the name in it", () => {
  const bare = (l: string) => bareWords(l, SAT, ["Marco Diaz", "Jesse Reed"]);
  it.each([["Three things for Monday. Pay the ref, print the roster, wash the jerseys.", "Monday: pay the ref, print the roster, wash the jerseys"], ["three things for tomorrow: call the bank, buy tape", "tomorrow: call the bank, buy tape"],
    ["two things: call the bank, buy tape", "call the bank, buy tape"], ["were almost out of cones", "we're almost out of cones"],
    // "See" is nobody's surname, and a surname is still one.
    ["text marco see if hes good for tomorrow", "text Marco see if he's good for tomorrow"], ["tell steve wilson I'm late", "tell Steve Wilson I'm late"]])("%s", (l, to) => { expect(bare(l)).toBe(to); });
  it.each(["three things went wrong today", "were you there", "we were almost there"])("leaves alone: %s", (l) => { expect(bare(l)).toBe(l); });
});

describe("something to do or to keep, and never only heard", () => {
  it.each(["we're skipping it", "gotta order more", "cones and pinnies gotta order more", "the check came in, 1500", "tony's paying me back half", "I never got back to her", "when it rains cancel practice", "bought cones. when it rains cancel practice", "if he calls text me"])("%s", (l) => { expect(wantsDone(l)).toBe(true); });
  // "I gotta call them" has a reader of its own, and the rest ask for nothing.
  it.each(["I gotta call the tent people first", "gotta say that was great", "the check came in the mail", "I never got back to sleep", "when I got home I called Kim", "if you get it you get it", "when we move we'll need a truck"])("asks for nothing: %s", (l) => { expect(wantsDone(l)).toBe(false); });
});

describe("told, or asked to see", () => {
  it.each(["games friday at 6", "two games saturday at 9 and 11", "lessons tomorrow at 3 and 4"])("told: %s", (l) => { expect(namesHisOwn(l)).toBe(false); });
  it.each(["games friday at 6?", "games about eastside", "practices this week", "practices friday", "meetings with Kim", "emails from Kim", "events friday at 6"])("asked to see: %s", (l) => { expect(namesHisOwn(l)).toBe(true); });
});

describe("the same thing again is after the one before it", () => {
  const days = (l: string) => (splitParts(l, SAT) ? readParts(l, SAT, {}, classifyLine) ?? [] : []).map((p) => [p.title, p.date ?? null, p.start ?? null]);
  it.each<[string, (string | null)[][]]>([
    ["practice friday at 6 and sunday at 2", [["Practice", "2027-01-01", "18:00"], ["Practice", "2027-01-03", "14:00"]]], ["practice saturday at 11 and sunday at 2", [["Practice", "2027-01-02", "11:00"], ["Practice", "2027-01-03", "14:00"]]],
    ["game friday at 6 and sunday at 2 at eastside", [["Game", "2027-01-01", "18:00"], ["Game at Eastside", "2027-01-03", "14:00"]]],
    // "Tomorrow" and "this Sunday" say which, and two different things are each on the nearest day.
    ["practice friday at 6 and tomorrow at 2", [["Practice", "2027-01-01", "18:00"], ["Practice", "2026-12-27", "14:00"]]], ["practice friday at 6 and this sunday at 2", [["Practice", "2027-01-01", "18:00"], ["Practice", "2026-12-27", "14:00"]]],
    ["call the bank friday and call kim sunday", [["Call the Bank", "2027-01-01", null], ["Call Kim", "2026-12-27", null]]],
    // What money went on is no place, and what a reminder is to find out is no condition.
    ["I spent 30 on lunch, 45 on gas and 12 on parking", [["Lunch", SAT, null], ["Gas", SAT, null], ["Parking", SAT, null]]],
    ["email kim the invoice and remind me friday to see if she paid", [["Email Kim the Invoice", null, null], ["See If She Paid", "2027-01-01", null]]]])("%s", (l, want) => { expect(days(l)).toEqual(want); });
});

describe("a recital at seven is in the evening", () => {
  it.each([["recital the 22nd at 7", "19:00"], ["school play friday at 7", "19:00"], ["rehearsal friday at 8", "20:00"], ["recital the 23rd at 10", "10:00"], ["recital friday at 7am", "07:00"], ["breakfast friday at 7", "07:00"]])("%s", (l, at) => { expect(readWhen(l, SAT).time?.hhmm).toBe(at); });
});
