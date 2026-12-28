// WHAT STANDS BETWEEN A READING AND BEING SURE OF IT (accounted.ts). The names are ones the app really gave to things, taken from 136 lines written by somebody
// who had never seen it: each one was saved as if it were the name of something. Beside them are names of the same shape that are names, and stay.
import { describe, expect, it } from "vitest";
import { leftOver, loaded, odd, short } from "./accounted";
import type { Read } from "./oneThing";
import type { Part } from "./wholeLine";

const task = (title: string): Read => ({ kind: "do", jobs: [{ content: { kind: "create_task", text: title } as never, own: true }] });
const note = (title: string): Read => ({ kind: "do", jobs: [{ content: { kind: "save", names: [], plan: [{ kind: "note", title, result: { kind: "note" } }] } as never, own: true }] });
const part = (text: string, read: Read): Part => ({ text, read });

describe("is it the name of anything", () => {
  it.each([
    ["Quick Ones Gas Was Fifty One Caleb", "event"], ["Thx That's Perfect", "task"], ["Get a Haircut's Gotta Be", "task"], ["The Insurance One's Gotta Be Top Priority", "task"], ["Eli Bday Party, , Jump City", "event"], ["And Order the Trophies", "task"],
    ["Slide the Lesson and Move It to Same Time", "event"], ["Practice So", "event"],
  ] as const)("no: %s", (name, kind) => { expect(odd(name, kind)).not.toBeNull(); });
  it.each([
    ["Call Kim About the Trip", "task"], ["Dinner with Marco and Kim", "event"], ["Ask Marco if He's Coming", "task"], ["The Rent Is Due", "ring"], ["Get New Batteries for the Radar Gun", "task"], ["Winter Classic Tournament", "event"], ["Check In", "task"],
  ] as const)("yes: %s", (name, kind) => { expect(odd(name, kind)).toBeNull(); });
});

describe("what he said that nothing holds", () => {
  it("counts only what carries something", () => {
    expect(loaded("so I gotta get the trophies by Friday")).toEqual(["trophies"]);
    expect(loaded("ok thanks, move that to Tuesday at 5")).toEqual([]);
  });
  it("says what is left over, and lets go of who told him", () => {
    expect(leftOver(part("order the trophies engraved", task("Order the Trophies")))).toEqual(["engraved"]);
    expect(leftOver(part("order the trophies", task("Order the Trophies")))).toEqual([]);
    expect(leftOver(part("I bought the milk", task("Buy Milk")))).toEqual([]);
  });
});

describe("a line, and what came of it", () => {
  it("does none of it when one name in it is no name", () => {
    expect(short("quick ones gas was fifty one Caleb starts Monday", [part("quick ones gas was fifty one Caleb starts Monday", task("Quick Ones Gas Was Fifty One Caleb"))]).half).toBe(true);
  });
  it("marks the one part that leaves something out, and no other", () => {
    const s = short("order the trophies engraved and buy milk", [part("order the trophies engraved", task("Order the Trophies")), part("buy milk", task("Buy Milk"))]);
    expect(s.half).toBe(false);
    expect([...s.some]).toEqual([0]);
  });
  it("finds the order that was taken for talk", () => {
    expect(short("practice went great, buy stamps", [part("practice went great", task("Practice Went Great"))]).lost.length + short("so tired today, buy stamps. when do I talk to Tess", [part("when do I talk to Tess", { kind: "answer", text: "Wednesday" })]).lost.length).toBeGreaterThan(0);
  });
  // A reader that takes a line only when all of it is in the shape it knows says so, and nothing of it is left to ask about.
  it("takes the word of a reader that read all of it", () => {
    const all = { ...task("The Pile"), whole: true } as Read;
    expect([...short("mark my old reminders done", [part("mark my old reminders done", task("The Pile"))]).some]).toEqual([0]);
    expect([...short("mark my old reminders done", [part("mark my old reminders done", all)]).some]).toEqual([]);
  });
  it("knows how he wants it told, and that he wants nothing rung, for what they are", () => {
    for (const [line, name] of [["add the dentist, no reminder", "Dentist"], ["buy stamps, don't remind me about it", "Buy Stamps"], ["call the bank, keep it short", "Call the Bank"]] as const) expect([line, [...short(line, [part(line, task(name))]).some]]).toEqual([line, []]);
  });
  it("keeps news as a note, and asks only where there is a day, a change or something owed in it", () => {
    const news = "Hector told me the new turf is slippery";
    expect([...short(news, [part(news, note("The New Turf Is Slippery"))]).some]).toEqual([]);
    const owed = "Hector told me he'd have the counts to me by Saturday";
    expect([...short(owed, [part(owed, note("Hector Has the Counts"))]).some]).toEqual([0]);
  });
  // "Scratch that" let go of the milk, not the app.
  it("does not bring back what he took back", () => {
    const line = "add milk to my list, scratch that, add eggs to my list", eggs = [part("add eggs to my list", task("Eggs"))];
    expect(short(line, eggs).lost).toEqual(["add milk to my list"]);
    expect(short(line, eggs, [], "add eggs to my list").lost).toEqual([]);
  });
  it("puts nothing away as one note with an order or a question inside it", () => {
    const line = "We're quitting the league. Also buy stamps. When do I talk to Tess?";
    expect(short(line, [part(line, note("We're Quitting the League"))]).half).toBe(true);
    const told = "We talked about the lineup today. Owen looked good. Tyler is dropping his elbow.";
    expect(short(told, [part(told, note("We Talked About the Lineup"))]).half).toBe(false);
    // What he says to write down is his, orders and all.
    const his = "note: we're quitting the league. Buy stamps.";
    expect(short(his, [part(his, note("We're Quitting the League"))]).half).toBe(false);
  });
});
