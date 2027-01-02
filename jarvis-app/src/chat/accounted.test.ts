// WHAT STANDS BETWEEN A READING AND BEING SURE OF IT (accounted.ts). The names are ones the app really gave to things, taken from 136 lines written by somebody
// who had never seen it: each one was saved as if it were the name of something. Beside them are names of the same shape that are names, and stay.
import { describe, expect, it } from "vitest";
import { leftOver, loaded, odd, short, stands } from "./accounted";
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
  it("a number off the list he was shown is there when as many things are changed (2 January 2027)", () => {
    const ticks = (...names: string[]): Read => ({ kind: "do", jobs: [{ content: { kind: "edit", of: "task", items: names.map((title, i) => ({ id: `t${i}`, title })), set: { act: "done" } } as never, own: true }] });
    expect(leftOver(part("numbers 1 and 3 are done", ticks("Buy milk", "Call the plumber")))).toEqual([]);
    expect(leftOver(part("cross off number 2", ticks("Buy milk")))).toEqual([]);
    expect(leftOver(part("numbers 1 and 3 are done", ticks("Buy milk")))).toEqual(["numbers"]);
  });
  it("what is open again is exactly what was not done", () => {
    const open: Read = { kind: "do", jobs: [{ content: { kind: "edit", of: "task", items: [{ id: "t", title: "Buy milk" }], set: { act: "reopen" } } as never, own: true }] };
    expect(leftOver(part("I never bought the milk", open))).toEqual([]);
    expect(leftOver(part("I haven't bought the milk for the parents", open))).toEqual(["parents"]);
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

// WITH NOBODY TO ASK (28 December 2026). The app's own reading is what he gets, so it is looked at the same way.
describe("what stands when there is no AI to ask", () => {
  const own = { all: ["New Ice Packs", "Send Valerie the Invoice", "$300 spring deposit", "Groceries", "Team Practice", "Practice Call"], things: ["New Ice Packs", "Send Valerie the Invoice", "$300 spring deposit", "Groceries"], dated: ["Team Practice", "Board Meeting"], people: ["Owen Hart"] };
  const or = (text: string, otherwise: Read): Part => part(text, { kind: "unsure", otherwise }), talk: Read = { kind: "answer", text: "Got it \u00b7 Nothing was saved", talk: true };
  const ok = (text: string, otherwise: Read, line = text, alone = true): boolean => stands(or(text, otherwise), line, own, alone);
  it.each(["the ice packs are in", "I did the ice packs last night", "Boyle paid the spring deposit", "the groceries were yesterday not today", "practice got moved", "I told the parents practice is cancelled", "the board meeting got bumped a week"])("news that settles or changes a thing of his is not waved off: %s", (t) => { expect(ok(t, talk)).toBe(false); });
  it.each(["just dropped a hundred and twelve at batters box on a couple of tees", "camp went up, its 235 a kid now", "theo is a size 7 shoe now", "I was at the depot and that was what a hundred and eighty five bucks for baseballs", "we're going with the blue helmets they had enough in stock",
    "the cleats thing he's growing into them just get rid of that one", "no wait, I'm looking at the receipt, it was fifty four", "you know what would help is if something went off every Sunday night like around 8", "the ice packs went back this morning"])("something in it to save is not waved off: %s", (t) => { expect(ok(t, talk)).toBe(false); });
  // One of his is finished in it and another is not; that is settled; that puts right what was just kept; and he has given somebody a day.
  it.each(["the ice packs are dropped off and I did the invoice too but the van I haven't even touched", "we're going navy on the hats, final answer", "no that was yesterday and it was for scorebooks", "uh no it was Tuesday", "I told Owen's dad we'd do another one Monday"])("nor is this: %s", (t) => { expect(ok(t, talk)).toBe(false); });
  it.each(["the contractor sent the quote", "I called the bank and they said Friday", "I'm done with the roster", "I paid Marco back", "actually that was 54", "we're going home on the early bus", "I'd love a day off Monday", "that was fun yesterday", "the van I haven't even touched", "I called about the invoice but they didn't pick up"])("and this is only talk: %s", (t) => { expect(ok(t, talk)).toBe(true); });
  it("nobody is called \"everybody\", and no payment for them is nowhere", () => {
    const no = (who: string): Read => ({ kind: "answer", text: `I Can\u2019t Find a Payment for ${who}\nFrom Your Bills and Your Finances` });
    expect(ok("is everybody paid up with me", no("Everybody"))).toBe(false); expect(ok("did the plumber get paid", no("the Plumber"))).toBe(true);
  });
  it.each(["we won 6 to 2", "I lost 5 pounds", "we had 12 kids today", "read chapter 4 last night", "spent 30 minutes on the report", "I won't be home until 8", "camp sold out"])("a number in it is still only talk: %s", (t) => { expect(ok(t, talk)).toBe(true); });
  it("it is nowhere in his records only when it could have been found", () => {
    const none: Read = { kind: "answer", text: "I Can\u2019t Find That in Your Records\nLooked in Your Notes, Tasks and Calendar" };
    for (const t of ["who runs the camp", "what did we settle on for snacks"]) expect(ok(t, none), t).toBe(true);
    for (const t of ["whos my next kid and what time", "what did groceries run me in March", "what'd I write down about Owen's swing"]) expect(ok(t, none), t).toBe(false);
  });
  it.each(["practice was great", "I'm excited for practice", "I'm working on the invoice", "I can't stop thinking about the ice packs", "the groceries were insane this week", "I just got off the phone with the board", "I talked to Josh and he can't make it", "so tired today"])("talk about it is only talk: %s", (t) => { expect(ok(t, talk)).toBe(true); });
  it("an answer never says two words of his that never stood together are nowhere in his records", () => {
    const no = (text: string): Read => ({ kind: "answer", text });
    expect(ok("is practice still on or did I already call that off", no("Nothing Called Practice Call Is on Your Calendar Thursday"))).toBe(false);
    expect(ok("what is the most I ever spent", no("I Can\u2019t Find Most in Your Records"))).toBe(false);
    // Which one it was is his word for it, his whole name for a first one, or a word he pointed with: each is fair to say.
    expect(ok("what's Kim's email about", no("No Email From Kim Lee"))).toBe(true);
    expect(ok("who coaches the u12s", no("I Can\u2019t Find That in Your Records"))).toBe(true);
    expect(ok("do the kids have practice Tuesday", no("No \u00b7 Nothing Called Kids Practice Is on Your Calendar Tuesday, Dec 29"))).toBe(true);
    expect(ok("what did I pay the plumber", no("Nothing Recorded for the Plumber"))).toBe(true);
  });
  it("a question about \"it\", cut from a longer line, is not answered by itself", () => {
    const a: Read = { kind: "answer", text: "Lunch with Kim \u00b7 Tomorrow, 12:00 PM" };
    expect(ok("when is it", a, "I put the camp flyer up at the Y, when is it", false)).toBe(false);
    expect(ok("when is it", a)).toBe(true);
    expect(ok("when is lunch", a, "I put the camp flyer up at the Y, when is lunch", false)).toBe(true);
  });
  it("a day, an hour or a \"not\" that is not in it makes a different thing of it", () => {
    const event = (title: string, date: string, start: string): Read => ({ kind: "do", jobs: [{ content: { kind: "save", names: [], plan: [{ kind: "event", title, result: { kind: "event", title, date, start } }] } as never, own: true }] });
    // Monday 4 January 2027.
    expect(ok("camp Monday, Tuesday at 9", event("Camp", "2027-01-04", "09:00"))).toBe(false);
    expect(ok("camp Monday at 9", event("Camp", "2027-01-04", "09:00"))).toBe(true);
    expect(ok("camp Monday at 9 and at 11", event("Camp", "2027-01-04", "11:00"))).toBe(false);
    expect(ok("camp is at the barn, not the gym", task("Camp at the Barn Gym"))).toBe(false);
  });
  it("asked what his own words were for, he is asked; told that something nobody called that is nowhere, he is not", () => {
    const keep = (line: string, says: string): Read => ({ kind: "choose", title: "What Did You Mean?", quiet: true, lines: [says, "Nothing was saved"], options: ["task", "note"].map((k) => ({ key: k, label: `Save as ${k}`, act: JSON.stringify({ kind: "create_task", text: line }) })) });
    expect(ok("no, Josh Rudd", keep("no, Josh Rudd", "I couldn't tell what to fix"))).toBe(true);
    expect(ok("asdf qwer zxcv", keep("asdf qwer zxcv", "That doesn't look like a task or a note"))).toBe(true);
  });
  it("one he has is never made again, and somebody's mom is not his", () => {
    expect(ok("the 4pm reminder needs to be 5pm", task("4pm Reminder"))).toBe(false);
    expect(ok("the task force flyers", task("Task Force Flyers"))).toBe(true);
    const fact = (text: string): Read => ({ kind: "do", jobs: [{ content: { kind: "remember", text }, own: true }] }) as unknown as Read;
    expect(ok("mom's name is Gloria", fact("Mom's name is Gloria"), "new kid Mateo Saturday 9 to 10, mom's name is Gloria", false)).toBe(false);
    expect(ok("mom's name is Gloria", fact("Mom's name is Gloria"))).toBe(true);
  });
  it("a thing to know with an order inside it is not only a thing to know", () => {
    const fact = (text: string): Read => ({ kind: "do", jobs: [{ content: { kind: "remember", text }, own: true }] }) as unknown as Read;
    expect(short("Theo is out this week, I gotta call his dad", [part("Theo is out this week, I gotta call his dad", fact("Theo is out this week, I gotta call his dad"))]).half).toBe(true);
    expect(short("Theo is out this week, his dad told me", [part("Theo is out this week, his dad told me", fact("Theo is out this week, his dad told me"))]).half).toBe(false);
    expect(short("remember, I need to call before I go to the bank", [part("remember, I need to call before I go to the bank", fact("I need to call before I go to the bank"))]).half).toBe(false);
  });
});
