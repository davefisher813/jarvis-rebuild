// WHAT HE HAS, IN FRONT OF HIS LINE (atHand.ts, brief.ts, 28 December 2026). The AI could act on nothing it had not looked up first, so a plain change cost it a
// search, and an hour it could have read was asked about. Each thing stands there with its ref and what the app knows of it, and what he closed to it does not.
import { describe, expect, it } from "vitest";
import { atHand, nearest } from "./atHand";
import { dayIs, nextDay } from "./brief";
import { day, event, task, today, world } from "./world.test.kit";

const hand = (w: ReturnType<typeof world>, said = "hi") => atHand(w.desk(), said, { mail: false, morning: "08:00" });
describe("each thing with its ref, its day and its hour", () => {
  it("a lesson carries its day, its hours and its place; a task its day; a reminder when it goes off", async () => {
    const w = world(), e = await event(w, "Lesson with Eli", { date: day(2), start: "15:00", end: "16:00", location: "The Barn" }), t = await task(w, "Order cones", { due: day(3) });
    const h = await hand(w), row = (id: string) => h.text.split("\n").find((l) => l.includes(id))!;
    expect(row(e.id)).toBe(`event:${e.id} "Lesson with Eli" ${dayIs(day(2))}, 3:00 PM to 4:00 PM, at The Barn`);
    expect(row(t.id)).toBe(`task:${t.id} "Order cones" due ${dayIs(day(3))}`);
    expect(h.refs).toEqual(expect.arrayContaining([`event:${e.id}`, `task:${t.id}`]));
  });
  it("one that is late says so, and a bill says what it comes to", async () => {
    const w = world(), t = await task(w, "Order cones", { due: day(-3) }), b = await w.ledger.addBill({ vendor: "Field Rental", amount: 125, dueDate: day(4) }), h = await hand(w);
    expect(h.text).toContain(`task:${t.id} "Order cones" due ${dayIs(day(-3))} (late)`); expect(h.text).toMatch(new RegExp(`bill:${b.ok ? b.id : "none"} "Field Rental" \\$125`));
  });
  it("what is done is not among what is open, and what does not fit is counted", async () => {
    const w = world(), done = await task(w, "Old thing"); await w.tasks.completeTask(done.id); for (let i = 0; i < 34; i++) await task(w, `Chore ${i}`);
    const h = await hand(w);
    expect(h.refs).not.toContain(`task:${done.id}`); expect(h.refs.filter((r) => r.startsWith("task:"))).toHaveLength(30); expect(h.text).toMatch(/\b4 more\b/i);
  });
  it("what the line is about stays in where a list is cut", async () => {
    const w = world(); for (let i = 0; i < 40; i++) await task(w, `Chore ${i}`, { due: day(1) }); const far = await task(w, "Repaint the pitching mound");
    expect((await hand(w, "how do I repaint the mound")).refs).toContain(`task:${far.id}`);
  });
  // "What exactly did Andre say" is asked of the record he answered on, and the AI had only the name of it.
  it("what somebody answered him is there in their own words, as a quote", async () => {
    const w = world(), id = (await w.waiting.create({ title: "May tournament deposit", waitingFor: "the deposit", counterpartyDisplay: "Andre Boyle", status: "resolved", resolvedAt: new Date().toISOString(), resolutionNote: "Sent it this morning, sorry for the wait", startedAt: new Date().toISOString() } as never))!;
    const line = (await hand(w, "what did Andre say about the deposit")).text.split("\n").find((l) => l.includes(`waiting:${id}`));
    expect(line).toContain('their words: "Sent it this morning, sorry for the wait"');
  });
  it("a record of any other kind is there when it is near to what he said", async () => {
    const w = world(), n = await w.notes.createNote("Camp ideas", "c1"); await task(w, "Buy milk");
    expect((await hand(w, "what were my camp ideas")).refs.some((r) => r === `note:${n}` || r.startsWith("note:"))).toBe(true);
  });
});

describe("the parts of it", () => {
  it("the day it says is the next one a repeat falls on", () => {
    const weekly = { title: "Practice", date: day(-14), start: "17:00", recurrence: "weekly" } as never;
    expect(nextDay(weekly, today)).toBe(today); expect(nextDay({ title: "Once", date: day(-14), start: "17:00" } as never, today)).toBe(day(-14));
  });
  it("nearest leaves out a word half of what he has is made of", () => {
    const docs = Array.from({ length: 20 }, (_x, i) => ({ kind: "event", id: `e${i}`, label: `Lesson with Kid ${i}`, fields: [] })) as never;
    expect(nearest("the lesson", docs, 5)).toEqual([]);
  });
});
