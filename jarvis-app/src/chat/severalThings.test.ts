import { describe, expect, it } from "vitest";
import { classifyLine } from "../paste/deterministic";
import { HE_DID, readParts, THEIR_NEWS } from "../paste/parts";
import type { Person } from "../people/types";
import { ringTask } from "./build";
import { manyNamed } from "./manyNamed";
import { toEach } from "./messageWords";
import { bringAlong, doBefore } from "./remindBefore";
import { oneOf, secondHalf, withIt } from "./sameThing";
import { day, task, today, world } from "./tools/world.test.kit";
import { wholeLine } from "./wholeLine";

// SEVERAL THINGS IN ONE BREATH (Dave, 26 December 2026: "it's like if I asked you to do it"). Several of his own things named and one word for
// all of them, one thing said in two halves, what he did beside what he has to do, and what somebody else said. The everyday transcript holds
// how each reads in the conversation; this holds the readers by themselves.

const c = { history: [], prior: null, last: { saved: null, made: [], lately: [], moved: null } as never, from: "x", ctx: {} as never, planned: async () => null as never, answer: async () => null } as never;
const his = async (...names: string[]) => { const w = world(); for (const n of names) await task(w, n); return w; };
const people = [["Josh", "Rudd"], ["Marco", "Diaz"], ["Kim", "Lee"]].map(([a, b], i) => ({ id: "p" + i, data: { name: `${a} ${b}`, aliases: [] } })) as unknown as Person[];

describe("several of his things, one word for all of them", () => {
  it("each is found, and each gets it", async () => {
    const w = await his("Buy milk", "Call the plumber", "Email Josh about Friday");
    const r = await manyNamed("move buy milk and call the plumber to Friday", w.desk(), c);
    const all = JSON.stringify(r?.parts);
    expect(all).toMatch(/Buy milk/i); expect(all).toMatch(/Call the plumber/i); expect(all).not.toMatch(/Email Josh/i); expect(r?.rest).toBe("");
  });
  it("a day inside the last one's own name is its name, never the day for all of them", async () => {
    const w = await his("Buy milk", "Call the plumber", "Email Josh about Friday");
    const r = await manyNamed("delete buy milk, call the plumber and email Josh about Friday", w.desk(), c);
    // One card names all three.
    expect(r?.parts).toHaveLength(1); expect(JSON.stringify(r?.parts)).toMatch(/Buy milk.*Call the plumber.*Email Josh about Friday/i);
  });
  it("one that is nothing of his is asked about, and does not sink the rest", async () => {
    const w = await his("Buy milk");
    const r = await manyNamed("delete buy milk and the spaceship", w.desk(), c);
    expect(r?.parts.map((p) => p.read.kind)).toEqual(["do", "choose"]);
    expect(JSON.stringify(r?.parts[1])).toContain("Nothing was deleted");
  });
});

describe("one thing said in two halves", () => {
  const save = { kind: "save", plan: [{ kind: "task", title: "Call the Dentist", result: { kind: "task", title: "Call the Dentist" } }] } as never;
  it("the second half goes on the first", () => {
    const h = secondHalf("add call the dentist and make it high priority", []);
    expect(h).toMatchObject({ head: "add call the dentist", edit: { act: "priority", to: "high" }, rest: "" });
    expect(JSON.stringify(withIt(save, h!.edit, null, null))).toContain('"priority":"high"');
    // On something that is there already it is a second change to that one, found by its id.
    expect(oneOf(save)).toBeNull(); expect(oneOf({ kind: "edit", of: "task", items: [{ id: "t1", title: "Call the Dentist" }], set: { act: "done" } } as never)).toBe("t1");
  });
  it("what it is called now is about the first, and calling it a day is not", () => {
    expect(secondHalf("make the practice plan due the 29th and rename it to drill list", [])).toMatchObject({ head: "make the practice plan due the 29th", edit: { act: "rename", to: "drill list" } });
    expect(secondHalf("move practice to 6 and call it speed day", [])).toMatchObject({ head: "move practice to 6", edit: { act: "rename", to: "speed day" } });
    for (const t of ["finish the lineup and call it a day", "call Kim and call it off"]) expect(secondHalf(t, []), t).toBeNull();
  });
  it("a line of its own is not a half of anything", () => {
    for (const t of ["call the dentist", "dinner with Marco at 7", "call Kim and email Marco", "what's due today?"]) expect(secondHalf(t, []), t).toBeNull();
  });
});

describe("a question in the middle of it", () => {
  // "Remind me to send coach a text, also what do I have Thursday": the reminder was saved for Thursday.
  it.each(["remind me to text coach, and what do I have Thursday", "remind me to text coach, also what's on Thursday", "practice went late, remind me to text coach, and what's on Thursday"])("its day is its own: %s", (line) => {
    const r = readParts(line, "2026-12-26", { now: "17:45" } as never, classifyLine)!, e = r.find((x) => /text coach/i.test(x.title))!;
    expect(e.date ?? null).toBeNull(); expect(e.reminder?.startDate ?? "2026-12-26").toBe("2026-12-26");
  });
  it("and a day said for all of it still is", () => {
    const r = readParts("Friday call Kim and email Marco", "2026-12-26", {} as never, classifyLine)!;
    expect(r.map((x) => x.date)).toEqual(["2027-01-01", "2027-01-01"]);
  });
});

describe("what he did, and what others did", () => {
  it.each(["I called the plumber", "I already paid the electric bill", "just finished the report", "we met with the coaches"])("he did it: %s", (t) => expect(HE_DID.test(t)).toBe(true));
  it.each(["I need milk", "feed the dog", "call the plumber", "I have a meeting at 3"])("still to do: %s", (t) => expect(HE_DID.test(t)).toBe(false));
  it("what they did asks nothing of him, and what they want does", () => {
    expect(THEIR_NEWS("Kim called back")).toBe(true); expect(THEIR_NEWS("Kim called and wants the roster")).toBe(false);
    const read = readParts("Kim called and wants the roster", today, {} as never, classifyLine);
    expect(read?.map((e) => (e as { title?: string }).title ?? "").join()).toMatch(/Roster/);
  });
});

describe("the same words to more than one of them", () => {
  it("each has a message of his own to look at before it goes", () => {
    expect(toEach("text Josh and Marco practice is at 5", people)).toEqual(["text Josh practice is at 5", "text Marco practice is at 5"]);
    expect(toEach("text Josh, Marco and Kim that I'm running late", people)).toHaveLength(3);
  });
  it("one name, or no words to send, is not this", () => {
    for (const t of ["text Josh practice is at 5", "email Marco and Kim about Friday", "text Marco's mom practice is at 5"]) expect(toEach(t, people), t).toBeNull();
  });
});

describe("before something of his", () => {
  it("a job and how far ahead, told apart", () => {
    expect(doBefore("remind me to pack the bag an hour before")).toMatchObject({ job: expect.stringMatching(/pack the bag/i), ahead: expect.stringMatching(/hour before/i) });
    expect(doBefore("remind me to pack the bag at 5")).toBeNull();
  });
  it("what to bring rings ahead of it", () => {
    const of = { title: "Team Practice", date: day(1), start: "17:00" };
    expect(bringAlong("and remind me to bring the cones", of, "08:00", false, today)).toMatch(/bring the cones .*4/i);
    // With no hour of its own, that morning; with nothing to go to, it is an ordinary reminder.
    expect(bringAlong("remind me to bring the cones", { ...of, start: null }, "08:00", false, today)).toMatch(/8/);
    expect(bringAlong("remind me to bring the cones", null, "08:00", false, today)).toBeNull();
  });
});

describe("a reminder about a task of his", () => {
  it("goes on the task when nothing of its is due later", () => {
    expect(ringTask({ id: "t1", text: "Call the plumber", due: null }, { time: "17:00", date: today }, "x")).toMatchObject({ kind: "edit", of: "task", items: [{ id: "t1" }], set: { act: "remind", time: "17:00", date: today } });
  });
  it("and stands by itself when the task is due later: the deadline is his", () => {
    const made = ringTask({ id: "t1", text: "Finish the report", due: day(5) }, { time: "17:00", date: today }, "x");
    expect(made.kind).toBe("save"); expect(JSON.stringify(made)).toContain("Finish the Report");
  });
});

describe("what somebody else said about his calendar is put to him", () => {
  it("an ask of theirs is a card and never his own word", async () => {
    const w = world();
    const id = await w.schedule.createEvent("Session with Kim", { date: day(1), start: "10:00", end: "11:00" });
    expect(id).toBeTruthy();
    const read = await wholeLine("Kim wants to move to 11", w.desk(), c);
    expect(JSON.stringify(read)).toContain("move_event"); expect(JSON.stringify(read)).toContain('"own":false');
  });
  it("news that nothing is asked of him for is not a task", async () => {
    const w = world();
    for (const t of ["the permit was approved", "flight delayed"]) expect(JSON.stringify(await wholeLine(t, w.desk(), c)) ?? "", t).not.toContain('"kind":"task"');
  });
});
