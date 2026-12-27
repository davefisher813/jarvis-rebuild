// "For me to just tell it to look back a few minutes and it can't" (Dave, 26 December 2026). What counts as telling it to, and as asking whether it did,
// whichever way he puts it; and what must never be taken for either.
import { describe, expect, it } from "vitest";
import { backOver, besides, readAgain, readLookBack, tallyLines, type Again, type Back, type LookBack } from "./lookBack";
import { keepAct } from "./ask";
import { day, today, world } from "./tools/world.test.kit";
import type { Part } from "./wholeLine";
import type { ChatMessage } from "./ChatService";
import type { ChatProvenance } from "./types";

const TODAY = "2026-12-26", NOW = new Date("2026-12-26T17:45:00");
const read = (line: string) => readLookBack(line, TODAY, NOW);
const minsBack = (l: LookBack | null) => (l?.since ? Math.round((NOW.getTime() - l.since) / 60_000) : null);

const ADD = `look back a few minutes and add the tasks I asked for
Look back a few minutes and add the tasks I asked you to add.
look back and add the tasks I asked for
go back and add the tasks I told you about
go back a few minutes and add everything I said
scroll up and add the tasks I gave you
look back at this chat and add the tasks I asked for
look back in our conversation and save everything I asked you to save
look back and save what I said
look back over the last 10 minutes and add all the tasks I mentioned
can you look back and add those
could you please go back and add the ones you missed
go back and get the ones you missed
check back a few minutes and put in the things I asked for
look back and do what I asked
just go back and do it
look back and add them
add the tasks I asked for
add the tasks I asked you to add
add all the tasks I told you
add all of the things I asked for earlier
add those tasks I told you about earlier
add the three tasks I gave you
add everything I just said
save everything I said
save what I just said
add what I asked for
add what I told you to add
put in the reminders I gave you
put the things I asked for on my list
add the stuff I mentioned a few minutes ago
now add the tasks I asked for
ok add the tasks I asked for please
add whatever you missed
add the ones you missed
add everything you missed
add the ones that didn't save
add the tasks that didn't go through
add the missing tasks
save the ones that got lost
you missed some of the tasks I told you
you missed one
you missed a few
you didn't add my tasks
you didn't add the tasks I asked for
you never added the tasks I gave you
you forgot the tasks I told you about
you didn't save what I said
you didn't save any of that
you never saved them
but you didn't add them
it didn't save my tasks
the app didn't save the tasks I told it
my tasks didn't save
those didn't save
the tasks I asked for didn't get added
some of those didn't save
try adding them again
try saving that again
redo the tasks I asked for
add the tasks I asked for this morning
add the tasks I asked for yesterday
add the tasks and reminders I asked for
write down what I said`.split("\n");

const CHECK = `did you add the tasks I asked for?
did you get all that
did you get all of that?
did you get that
did you save everything I said
did you save that
did you add them
did you add all of them
did you get everything
did you catch all that
have you added the tasks I asked for
did those save
did that save
did my tasks save?
did everything save
did it save
did all of that get saved
are those saved
what did you miss
what didn't save
which ones didn't save
did anything not save
what did I ask you to add
what tasks did I ask you to add
what have I asked for today
what did I ask you to do
did you miss anything
did you miss any of the tasks I told you
is anything missing
is anything missing from what I told you
look back a few minutes
look back at what I said
look back at everything I asked for`.split("\n");

const NEITHER = `add milk to my list
add the uniforms to my list
add the task call the plumber
add the notes from Kim to the camp folder
save the camp note
put the groceries away
get the car washed
get everything ready for Saturday
do the dishes
finish the report I promised Kim
make the list for camp
look back at the camp note and add archery
look into flights to Denver
go over the budget with Kim
go through the closet tomorrow
check back with Marco on Friday
check back in a few minutes
call back the plumber
get back to Kim about the trip
write the parents about Saturday
did you get the email from Kim
did Kim get the contract
did I pay the electric bill
did I call the plumber
did you call the plumber
what did I say about camp
what did Kim say about the trip
what did you do today
what did I spend today
what do I need to do today
what do I have tomorrow
do I have anything tomorrow
is anything due today
are the parents coming
I missed the call from Marco
you missed practice
she missed the bus
Kim missed one
I didn't save the receipt
I never told Kim
the game got cut off
it was missing a button
tell Kim what I said about the trip
remind me what I said to Kim
send the list I gave you to Marco
I need the notes I took at camp
the tasks are killing me
add the kids to the list for camp
everything is fine
add it to the camp list
put it on my calendar for Friday
save it for later
do it Friday
buy the things Kim asked for
get the things I asked Kim for
I told you this already
make a list of what I need for camp
log what I ate
record the game tonight`.split("\n");

describe("told to look back and do it", () => {
  for (const line of ADD) it(line, () => { expect(read(line)?.want, JSON.stringify(read(line))).toBe("add"); });
});
describe("asked whether it did", () => {
  for (const line of CHECK) it(line, () => { expect(read(line)?.want, JSON.stringify(read(line))).toBe("check"); });
});
describe("something else altogether", () => {
  for (const line of NEITHER) it(line, () => { expect(read(line)).toBeNull(); });
});
describe("how far back", () => {
  it("a few minutes is given room, a number is what he said and a little over, and no stretch is the last day", () => {
    expect(minsBack(read("look back a few minutes and add the tasks I asked for"))).toBe(30);
    expect(minsBack(read("look back over the last 10 minutes and add all the tasks I mentioned"))).toBe(15);
    expect(minsBack(read("go back an hour and add the tasks I asked for"))).toBe(75);
    expect(minsBack(read("add the tasks I asked for"))).toBe(24 * 60);
    expect(read("add the tasks I asked for yesterday")).toMatchObject({ from: "2026-12-25", to: TODAY, label: expect.stringMatching(/Yesterday/) });
    expect(read("add the tasks I asked for this morning")).toMatchObject({ from: TODAY, to: TODAY });
  });
  it("what it was about narrows it, and \"did you get that\" is the last thing he said", () => {
    expect(read("add the task I told you about the van")?.about).toBe("van");
    expect(read("go back and add what I said about camp")?.about).toBe("camp");
    expect(read("did you get that")?.last).toBe(true);
    expect(read("did you get all that")?.last).toBeUndefined();
  });
});

const at = (mins: number) => new Date(NOW.getTime() - mins * 60_000).toISOString();
let n = 0;
const his = (text: string, mins: number, more: Partial<ChatMessage["data"]> = {}): ChatMessage => ({ id: `h${++n}`, data: { role: "user", text, ts: at(mins), ...more } } as ChatMessage);
const its = (text: string, mins: number, provenance: ChatProvenance, more: Partial<ChatMessage["data"]> = {}): ChatMessage => ({ id: `j${++n}`, data: { role: "jarvis", text, ts: at(mins), provenance, ...more } } as ChatMessage);
const ask = (state: string, more: object = {}) => ({ kind: "action", ask: { kind: "approval", state, at: 0, title: "Add Task?", lines: ["Buy Eggs"], act: "{\"kind\":\"create_task\",\"text\":\"Buy Eggs\",\"due\":null}", own: true, ...more } }) as unknown as ChatProvenance;

describe("what became of each thing he said", () => {
  const over = (msgs: ChatMessage[], l: Partial<LookBack> = {}) => backOver(msgs, { want: "add", since: NOW.getTime() - 86_400_000, label: "The Last Day", ...l }, "now", TODAY, NOW);
  it("the way it went on his phone that day: cards cut off, two lines never answered, and the line that asked it to look back", () => {
    const b = over([
      his("call the accountant and pick up the uniforms", 20), its("Left It Alone · Nothing Was Saved", 20, { kind: "action" }),
      his("email the parents about Saturday", 18), its("I didn't get an answer back · Try again", 18, { kind: "error" }),
      his("order trophies", 17), its("I didn't get an answer back · Try again", 17, { kind: "error" }),
      his("look back a few minutes and add the tasks I asked for", 15), its("I don't see any tasks you've asked me to add in our conversation.", 15, { kind: "ai" }),
    ]);
    expect(b.owed.map((o) => [o.his.data.text, o.unanswered])).toEqual([["call the accountant and pick up the uniforms", true], ["email the parents about Saturday", true], ["order trophies", true]]);
    expect(b.made).toEqual([]);
  });
  it("a sentence the AI answered and did nothing about is still owed, and one answered from his records is not", () => {
    const b = over([
      his("Tomorrow I have an elite squad workout from 10:30 to 12:30", 9), its("I don't have a way to add events directly, only tasks.", 9, { kind: "ai" }),
      his("what's due Friday", 8), its("Friday, Jan 1 · No Tasks Due", 8, { kind: "records" }),
    ]);
    expect(b.owed.map((o) => [o.his.data.text, o.unanswered])).toEqual([["Tomorrow I have an elite squad workout from 10:30 to 12:30", false]]);
  });
  it("done stands, a no stays a no, a failure is tried again, and what waits is said", () => {
    const b = over([
      his("buy eggs", 9), its("Saved: Buy Eggs", 9, { ...ask("done"), refs: [{ kind: "task", id: "t1", label: "Buy Eggs" }] }),
      his("buy bread", 8), its("Left it alone · Nothing was saved", 8, ask("declined", { lines: ["Buy Bread"], act: undefined })),
      his("buy jam", 7), its("Undone · Nothing Is Saved", 7, ask("undone", { lines: ["Buy Jam"], act: undefined })),
      his("buy tea", 6), its("Add Task?", 6, ask("failed", { lines: ["Buy Tea"] })),
      his("dinner friday at 7", 5), its("Add to Your Calendar?", 5, ask("open", { title: "Add to Your Calendar?", lines: ["Dinner"] })),
      his("find a cheaper phone plan", 4), its("Going to your team", 4, { kind: "records", hand: { job: "find a cheaper phone plan", why: "past", key: "k", state: "sent", at: 0 } } as unknown as ChatProvenance),
    ]);
    expect(b.made.map((m) => m.text)).toEqual(["Saved: Buy Eggs"]);
    expect(b.no).toEqual(["Buy Bread", "Buy Jam"]);
    expect(b.failed).toHaveLength(1);
    expect(b.waiting.map((w) => w.how)).toEqual(["you", "team"]);
    expect(b.owed).toEqual([]);
  });
  it("only what was said in the stretch he named, only what it was about, and never the line that asks", () => {
    const msgs = [his("buy eggs", 90), his("wash the van", 12), his("buy milk", 5), { ...his("add the tasks I asked for", 0), id: "now" }];
    expect(over(msgs, { since: NOW.getTime() - 30 * 60_000 }).owed.map((o) => o.his.data.text)).toEqual(["wash the van", "buy milk"]);
    expect(over(msgs, { about: "van" }).owed.map((o) => o.his.data.text)).toEqual(["wash the van"]);
    expect(over(msgs, { last: true }).owed.map((o) => o.his.data.text)).toEqual(["buy milk"]);
  });
  it("a side chat keeps its own answers: another chat's line in between is not one of them", () => {
    const b = over([his("buy eggs", 9), his("hello", 8, { chat: "c2" }), its("Hi", 8, { kind: "records" }, { chat: "c2" }), its("Saved: Buy Eggs", 9, ask("done"))]);
    expect(b.owed).toEqual([]);
    expect(b.made).toHaveLength(1);
  });
});
describe("the ones nothing was made of, read again as he meant them when he said them", () => {
  const job = (content: object, text = "x"): Part => ({ text, read: { kind: "do", jobs: [{ content, own: true }] } } as Part);
  const make = (text: string, due: string | null = null) => ({ kind: "create_task", text, due });
  const owe = (text: string, mins = 5, more: Partial<ChatMessage["data"]> = {}, unanswered = true) => ({ his: his(text, mins, more), unanswered });
  const reads = (by: Record<string, Part[]>) => async (m: ChatMessage) => by[m.data.text] ?? [];
  const names = (a: Again) => a.parts.map((p) => (p.read.kind === "do" ? p.read.jobs.map((j) => (j.content as { text: string }).text).join(" + ") : p.text));

  it("each is done, in the order he said it", async () => {
    const w = world(), a = await readAgain([owe("one", 9), owe("two", 8)], w.desk(), reads({ one: [job(make("Buy Eggs")), job(make("Wash the Van"))], two: [job(make("Call the Vet"))] }));
    expect(names(a)).toEqual(["Buy Eggs", "Wash the Van", "Call the Vet"]);
  });
  it("what he has already is said and not added twice, whoever put it there", async () => {
    const w = world();
    await w.tasks.createTask("Buy eggs");
    const a = await readAgain([owe("one")], w.desk(), reads({ one: [job(make("Buy Eggs")), job(make("Buy Bread"))] }));
    expect(names(a)).toEqual(["Buy Bread"]);
    expect(a.there).toEqual(["Buy Eggs"]);
  });
  it("said three times because nobody answered is one thing, and the fullest way he put it is the one", async () => {
    const w = world(), a = await readAgain([owe("one", 9), owe("two", 8), owe("three", 7)], w.desk(), reads({ one: [job(make("Buy Eggs"))], two: [job(make("Buy Eggs", day(3)))], three: [job(make("Buy Eggs"))] }));
    expect(a.parts).toHaveLength(1);
    expect((a.parts[0]!.read as { jobs: { content: { due: string } }[] }).jobs[0]!.content.due).toBe(day(3));
  });
  it("a reminder whose hour has gone is said, never set for a time behind him", async () => {
    const w = world(), noon = new Date(); noon.setHours(12, 0, 0, 0);
    const ring = (time: string) => job({ kind: "save", plan: [{ kind: "task", title: `Call Mom at ${time}`, result: { kind: "task", title: "Call Mom", raw: "", confident: true, reminder: { time, repeat: { kind: "once" }, startDate: today } } }] });
    const a = await readAgain([owe("one")], w.desk(noon), reads({ one: [ring("09:00"), ring("15:00")] }));
    expect(a.passed).toEqual(["Call Mom at 09:00"]);
    expect(a.parts).toHaveLength(1);
  });
  it("a move or a cancel that never happened is his to say again: he may have done it by hand since", async () => {
    const w = world(), a = await readAgain([owe("move dinner to 8")], w.desk(), reads({ "move dinner to 8": [job({ kind: "move_event", id: "e", was: {}, to: {} }, "move dinner to 8")] }));
    expect(a.parts).toEqual([]);
    expect(a.changes).toEqual(["move dinner to 8"]);
  });
  it("words he pasted are never his own, whatever he says about them after", async () => {
    const w = world(), a = await readAgain([owe("one", 5, { pasted: true })], w.desk(), reads({ one: [job(make("Wire the Money"))] }));
    expect((a.parts[0]!.read as { jobs: { own: boolean }[] }).jobs[0]!.own).toBe(false);
  });
  it("one nobody could read goes on with the hour he said it and his exact words, and with no AI it is one tap under them", async () => {
    const w = world(), a = await readAgain([owe("put a pin in the uniform thing", 6)], w.desk(), reads({ "put a pin in the uniform thing": [{ text: "put a pin in the uniform thing", read: { kind: "unsure" } } as Part] }));
    expect(a.parts[0]!.text).toMatch(/^At \d{1,2}:\d{2} [AP]M he said: put a pin in the uniform thing$/);
    expect(a.parts[0]!.read).toMatchObject({ kind: "unsure", otherwise: { kind: "choose", title: "“put a pin in the uniform thing”", lines: ["Not Saved Yet"] } });
  });
  it("one the AI had answered in its own words is not put to him a second time", async () => {
    const w = world(), a = await readAgain([owe("that was a long day", 6, {}, false)], w.desk(), reads({ "that was a long day": [{ text: "that was a long day", read: { kind: "unsure" } } as Part] }));
    expect(a.parts).toEqual([]);
  });
  it("a thing that could be his to do or somebody's to do for him is his: he has just said so", async () => {
    const w = world(), act = keepAct(make("Order Trophies") as never);
    const a = await readAgain([owe("order trophies")], w.desk(), reads({ "order trophies": [{ text: "order trophies", read: { kind: "choose", title: "Order Trophies", options: [{ key: "team", label: "Hand It to the Team" }, { key: "task", label: "Put It on My List", act }] } } as Part] }));
    expect(names(a)).toEqual(["Order Trophies"]);
  });

  describe("said back", () => {
    const L: LookBack = { want: "check", since: 0, label: "The Last Day" }, back = (more: Partial<Back> = {}): Back => ({ made: [], waiting: [], no: [], failed: [], owed: [], ...more }), again = (more: Partial<Again> = {}): Again => ({ parts: [], there: [], passed: [], changes: [], ...more });
    const made = (text: string) => ({ text, at: at(5), refs: [{ kind: "task" as const, id: text, label: text }] });
    const title = (b: Partial<Back>, a: Partial<Again> = {}) => tallyLines(back(b), again(a), L, TODAY).title;
    it("the head is only as good as the truth under it", () => {
      expect(title({})).toBe("Nothing You Asked For in the Last Day");
      expect(title({ made: [made("Saved: Buy Eggs")] })).toBe("That Is Saved");
      expect(title({ made: [made("Saved: A"), made("Saved: B")] })).toBe("All 2 Are Saved");
      expect(title({ made: [made("Saved: A")], waiting: [{ id: "x", text: "Add Bill?", how: "you" }] })).toBe("1 of 2 Saved");
      expect(title({ waiting: [{ id: "x", text: "Add Bill?", how: "you" }] })).toBe("1 Thing Waiting for You");
      expect(title({ made: [made("Saved: A")] }, { parts: [job(make("Buy Bread"))] })).toBe("1 Thing Not Saved");
      expect(title({}, { there: ["Buy Milk"] })).toBe("Everything You Asked For Is There");
      expect(title({ no: ["Buy Milk"] })).toBe("Nothing Left to Add");
    });
    it("every one of them is a line, with what became of it", () => {
      const t = tallyLines(back({ made: [made("Saved: Buy Eggs\nDue Fri, Jan 1".split("\n")[0]!)], no: ["Buy Jam"], waiting: [{ id: "x", text: "find a cheaper phone plan", how: "team" }] }), again({ parts: [job(make("Buy Bread"))], there: ["Buy Milk"], passed: ["Call Mom"] }), L, TODAY);
      expect(t.lines.map((x) => x.replace(/^\d{1,2}:\d{2} [AP]M/, "T"))).toEqual(["T · Saved: Buy Eggs", "Not Saved · Buy Bread", "Already There · Buy Milk", "Its Time Has Passed · Call Mom", "Left Out, You Said No · Buy Jam", "With Your Team · Find a Cheaper Phone Plan"]);
      expect(t.missed).toBe(1);
      expect(t.refs.map((r) => r.label)).toEqual(["Saved: Buy Eggs"]);
    });
    it("a long list says how many more there are", () => {
      expect(besides(back(), again({ there: ["A", "B", "C", "D", "E", "F", "G", "H"] }))).toEqual(["Already There · A, B, C, D, E, F, and 2 More"]);
    });
  });
});
