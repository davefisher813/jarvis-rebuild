import { describe, expect, it } from "vitest";
import { doesToWhat, gapped, onlyPoints, putWho, restored, thatDay, thingIn, thisThen, vague, whoWas } from "./itThat";
import type { ChatMessage } from "./ChatService";
import type { Person } from "../people/types";

const NOW = Date.parse("2026-12-26T17:45:00Z"), TODAY = "2026-12-26";
const people = [["p1", "Marco Diaz"], ["p2", "Kim Lee"], ["p3", "Josh Rudd"], ["p4", "Josh Miller"]].map(([id, name]) => ({ id, data: { name } })) as unknown as Person[];
const his = (text: string, ago = 1) => ({ id: "u" + text + ago, data: { role: "user", text, ts: new Date(NOW - ago * 60_000).toISOString() } }) as unknown as ChatMessage;
const app = (text: string, refs: [string, string, string][] = [], ago = 1) => ({ id: "j" + text, data: { role: "jarvis", text, ts: new Date(NOW - ago * 60_000).toISOString(), provenance: { kind: "records", refs: refs.map(([kind, id, label]) => ({ kind, id, label })) } } }) as unknown as ChatMessage;
/** What the line says once what it stands for is put back. The title is what would have been saved. */
const back = (text: string, title: string, before: ChatMessage[]) => restored(text, title, [...before, his(text, 0)], people, NOW);

describe("does what would be saved stand for something it does not say", () => {
  it.each([["Call Her", "who"], ["Pick It Up", "it"], ["Send It to Kim", "it"], ["Do the First One", "which"], ["Call the Electric One", "which"]])("%s", (t, want) => { expect(vague(t, people)).toBe(want); });
  it.each(["Call Kim", "Buy the Cake and Bring It", "Call Kim and Tell Her", "Take It Easy", "Make It to Practice", "The One Thing", "Fix the Gate"])("says it itself: %s", (t) => { expect(vague(t, people)).toBeNull(); });
  it.each(["It", "That", "The First One", "Do It", "Every One", "Just This One"])("nothing in it but the word that points: %s", (t) => { expect(onlyPoints(t)).toBe(true); });
  it("a name is not a pointing word", () => { expect(onlyPoints("Milk")).toBe(false); expect(onlyPoints("The One with the Dog")).toBe(false); });
});

describe("somebody", () => {
  it("is the one person the talk was last about", () => {
    expect(back("call her tomorrow", "Call Her", [his("who is Kim"), app("Kim Lee", [["person", "p2", "Kim Lee"]])])).toBe("call Kim tomorrow");
    expect(back("text him I'm late", "Text Him I'm Late", [his("lunch with Marco was great")])).toBe("text Marco I'm late");
  });
  it("two it could be, or half an hour ago, is nobody", () => {
    expect(back("call him", "Call Him", [his("Marco and Kim are coming")])).toBeNull();
    expect(back("call him", "Call Him", [his("Marco has the balls", 45)])).toBeNull();
  });
  it("he or she comes only from a word that says so, never from a name", () => {
    expect(whoWas([his("my mom's birthday is March 3")], people, NOW, "her")?.short).toBe("my mom");
    expect(whoWas([his("my mom's birthday is March 3")], people, NOW, "him")).toBeNull();
    // Kim could be either, and is taken for the one he means both ways.
    expect(whoWas([his("Kim called")], people, NOW, "him")?.short).toBe("Kim");
  });
  it("two contacts of one name keep the name he said", () => { expect(back("call him back", "Call Him Back", [his("Josh called")])).toBe("call Josh back"); });
  it.each([["call her", "call Kim"], ["get her number", "get Kim's number"], ["tell her the plan", "tell Kim the plan"], ["he's late", "Kim is late"], ["bring his bag", "bring Kim's bag"]])("%s", (t, want) => { expect(putWho(t, "Kim")).toBe(want); });
});

describe("some thing", () => {
  it.each([
    ["pick it up Friday", "Pick It Up", "buy a cake for Kim", "pick up the cake for Kim Friday"], ["send it to her", "Send It to Her", "Kim needs the roster by Friday", "send the roster to Kim"], ["print them", "Print Them", "I finished the waivers", "print the waivers"],
  ])("%s, after \"%s\"", (t, title, before, want) => { expect(back(t, title, [his(before)])).toBe(want); });
  it("\"it\" is the one of them there is one of", () => { expect(back("pick it up", "Pick It Up", [his("I need the cake and the balloons")])).toBe("pick up the cake"); });
  it("one of two things, or nothing said, is not guessed", () => { expect(back("pick it up", "Pick It Up", [his("I need the cake and the trophy")])).toBeNull(); expect(back("pick it up", "Pick It Up", [])).toBeNull(); });
  it("one of a list, by its place or a word of its name", () => {
    const list = app("3 Open", [["task", "a", "Finish the monthly report"], ["task", "b", "Call the plumber"], ["task", "c", "Buy milk"]]);
    expect(back("move the second one to Friday", "Move the Second One", [his("what's on my list"), list])).toBe("move Call the plumber to Friday");
    expect(back("move the plumber one to Friday", "Move the Plumber One", [his("what's on my list"), list])).toBe("move Call the plumber to Friday");
    expect(back("move the electric one to Friday", "Move the Electric One", [his("what's on my list"), list])).toBeNull();
  });
  it("names it the way he would", () => { expect(thingIn("buy my mom's cake", null, people)).toBe("my mom's cake"); expect(thingIn("Order Jerseys", true, people, true)).toBe("the jerseys"); expect(thingIn("call Kim", null, people)).toBeNull(); });
});

describe("that day, and a gap for the one he means", () => {
  it("\"that morning\" is the day just talked about", () => { expect(thatDay("remind me to call her that morning", [his("my mom's birthday is March 3"), his("remind me to call her that morning", 0)], TODAY)).toBe("remind me to call her on 3/3/2027 in the morning"); });
  it("with no day before it the words stay his", () => { expect(thatDay("call her that morning", [his("Kim called"), his("call her that morning", 0)], TODAY)).toBe("call her that morning"); });
  it("leaves the gap where the words were", () => { expect(gapped("call the electric one tomorrow")).toBe("call … tomorrow"); expect(gapped("do the first one")).toBe("do …"); expect(gapped("call Kim")).toBeNull(); });
});

// "THIS FRIDAY" IS A DAY. "Email Kim about this Friday", said right after "print the roster Friday", was saved as Email Kim About the Roster.
describe("a day that has \"this\" or \"that\" in front of it", () => {
  const last = [his("print the Elite Squad roster friday")];
  it.each(["Email Kim About This Friday", "Email Kim About That Friday", "Call Kim About This Monday's Practice", "Plan for That Saturday"])("stands for nothing: %s", (t) => { expect(vague(t, people)).toBeNull(); expect(back(t.toLowerCase(), t, last)).toBeNull(); });
  it.each([["send that friday", "Send That Friday", "send the Elite Squad roster friday"], ["print that monday", "Print That Monday", "print the Elite Squad roster monday"]])("and is when, after a thing: %s", (t, title, want) => { expect(vague(title, people)).toBe("it"); expect(back(t, title, last)).toBe(want); });
  it("with nothing between it and what he does, \"this\" is the thing", () => { expect(thisThen("send this friday")).toBe("send this, friday"); expect(thisThen("please sign this Monday")).toBe("please sign this, Monday"); });
  it.each(["email Kim this friday", "send the roster this friday", "call this friday", "send this to Kim friday", "practice this friday"])("and here it is the day: %s", (t) => { expect(thisThen(t)).toBe(t); });
});

// A POINTING WORD WITH MORE AFTER IT (2 January 2027). "Put that under Work" with the AI off was a task by that name: only a line that ENDED in the word was looked at.
describe("what is asked when nothing was said that the word could mean", () => {
  it.each([["Give It to Kim", "Give What to Kim?"], ["Text Him the Address", "Text Who the Address?"], ["Put That Under Work", "Put What Under Work?"], ["Take That Back to the Store", "Take What Back to the Store?"],
    ["Drop Them Off at the Gym", "Drop What Off at the Gym?"], ["Call Him Back", "Call Who Back?"], ["Hang This on the Wall", "Hang What on the Wall?"], ["Print It", "Print What?"], ["Call Her", "Call Who?"]])("%s", (t, want) => { expect(doesToWhat(t)?.ask).toBe(want); });
  it.each(["Email Her Mom", "Print That Report", "Call Kim", "Take It Easy", "Buy the Cake", "Fix This Gate", "Give Kim the Key", "Email Josh About This Friday", "Email Josh About That Friday", "Text Kim About This Monday's Practice", "I Hope It Doesn't Rain", "Maybe That Was Kim"])("names it itself, or is no order: %s", (t) => { expect(doesToWhat(t)).toBeNull(); });
});
