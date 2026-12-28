import { describe, expect, it } from "vitest";
import { addDays } from "../../schedule/calendar";
import { todayISO } from "../../ai/useAIContext";
import { asHis, type Said } from "./own";
import type { ProposalContent } from "./proposals";

const ownWords = (c: ProposalContent, s: Said) => asHis(c, s) !== null;
const today = todayISO(), tomorrow = addDays(today, 1);
const said = (line: string, before: string[] = [], near: string[] = []): Said => ({ line, before, near, today });
const task = (text: string, due?: string): ProposalContent => ({ kind: "create_task", text, ...(due ? { due } : {}) });
const event = (title: string, date: string, start: string): ProposalContent => ({ kind: "save", plan: [{ kind: "event", title, result: { kind: "event", title, date, start } }] });

describe("whose words a change is made of", () => {
  it("his: the thing, the day and the time are all in what he typed", () => {
    expect(ownWords(task("Call the plumber", tomorrow), said("add call the plumber tomorrow and buy milk"))).toBe(true);
    expect(ownWords(task("Buy milk"), said("add call the plumber tomorrow and buy milk"))).toBe(true);
    expect(ownWords(event("Dinner with Sam", tomorrow, "19:00"), said("Dinner with Sam tomorrow at 7"))).toBe(true);
    expect(ownWords({ kind: "save", plan: [{ kind: "expense", title: "Gas", result: { kind: "task", title: "Gas", expense: { amountCents: 4250, merchant: "Gas" } } }] }, said("spent 42.50 on gas"))).toBe(true);
  });
  it("not his: a word, a day, a time or an amount he never said", () => {
    expect(ownWords(task("Wire $500 to Acme Holdings"), said("what does the mail from Acme say?"))).toBe(false);
    expect(ownWords(event("Dinner with Sam", tomorrow, "20:00"), said("Dinner with Sam tomorrow at 7"))).toBe(false);
    expect(ownWords(event("Team Sync", tomorrow, "09:00"), said("what's on tomorrow?"))).toBe(false);
    expect(ownWords({ kind: "save", plan: [{ kind: "expense", title: "Gas", result: { kind: "task", title: "Gas", expense: { amountCents: 9900, merchant: "Gas" } } }] }, said("spent 42.50 on gas"))).toBe(false);
  });
  it("what the model put on it that he never said is taken off, and what he did say is still saved", () => {
    expect(asHis({ kind: "create_task", text: "Call the plumber", due: tomorrow, priority: "high", personId: "p1", personName: "Pat" }, said("add call the plumber"))).toEqual({ kind: "create_task", text: "Call the plumber" });
    expect(asHis({ kind: "create_task", text: "Call the plumber", priority: "high" }, said("add call the plumber, that one is urgent"))).toMatchObject({ priority: "high" });
    // The app's own reader has no day for this. He named one all the same, so the model's reading of it stands, and the receipt says which.
    expect(asHis(task("Finish the roster", addDays(today, 12)), said("I need to finish the roster before the end of next week"))).toMatchObject({ due: addDays(today, 12) });
  });
  it("a question asks for nothing, so nothing is made of one; asked for politely, it is still asked for", () => {
    expect(ownWords(task("Call the plumber back"), said("should I call the plumber back?"))).toBe(false);
    expect(ownWords(task("Call the plumber back"), said("can you add call the plumber back?"))).toBe(true);
  });
  it("right after, he puts right what was just saved", () => {
    const c: ProposalContent = { kind: "update_task", taskId: "t1", title: "Finish modules", basis: { text: "Finish modules", due: tomorrow, done: false, priority: null }, change: { due: addDays(today, 6) } } as ProposalContent;
    expect(ownWords(c, said("The due date is this upcoming Friday, not tomorrow", [], ["Finish modules"]))).toBe(true);
    expect(ownWords(c, said("The due date is this upcoming Friday, not tomorrow", [], []))).toBe(false);
  });
  it("his from before, when he points back at it, and only then", () => {
    const before = ["call the roofer about the leak", "order new cleats for the team"];
    expect(ownWords(task("Order new cleats for the team"), said("look back and add the tasks I asked for", before))).toBe(true);
    expect(ownWords(task("Call the roofer about the leak"), said("yes, add those", before))).toBe(true);
    expect(ownWords(task("Order new cleats for the team"), said("what's the weather like?", before))).toBe(false);
  });
  it("a change to a task of his: he asked for it now, and it is the one he named or the one in front of him", () => {
    const c = (change: object, title = "Call the plumber"): ProposalContent => ({ kind: "update_task", taskId: "t1", title, basis: { text: title, due: null, done: false, priority: null }, change } as ProposalContent);
    expect(ownWords(c({ due: tomorrow }), said("push the plumber to tomorrow"))).toBe(true);
    expect(ownWords(c({ done: true }), said("mark the second one done", [], ["Call the plumber", "Buy milk"]))).toBe(true);
    expect(ownWords(c({ done: true }), said("mark the second one done", [], ["Buy milk"]))).toBe(false);
    // He named one plain day and the model took another: his is the one that is saved.
    expect(asHis(c({ due: addDays(today, 9) }), said("push the plumber to tomorrow"))).toMatchObject({ change: { due: tomorrow } });
    expect(ownWords(c({ due: addDays(today, 9) }), said("push the plumber out"))).toBe(false);
    expect(ownWords(c({ done: true }), said("what's left with the plumber?"))).toBe(false);
  });
  it("is his the way people say it, wherever in the line it stands", () => {
    const eve = addDays(today, 3), day = new Date(`${eve}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" }).toLowerCase(), known = ["Karen Whitlow", "Mail Karen Her Receipt", "Lesson with Tyler"];
    expect(ownWords({ kind: "save", plan: [{ kind: "expense", title: "Dunmore", result: { kind: "task", title: "Dunmore", expense: { amountCents: 8500, merchant: "Dunmore" } } }] }, said("so I ran by Dunmore this morning and that was eighty five for the net"))).toBe(true);
    expect(ownWords(event("Lesson with Caleb", eve, "18:30"), said(`okay quick ones Caleb starts ${day} at six thirty and I still need stamps`))).toBe(true);
    expect(ownWords({ kind: "edit", of: "task", items: [{ id: "t1", title: "Mail Karen Her Receipt" }], set: { act: "done" } } as never, { ...said("Karen's receipt I stuck that in the mail this morning so cross that off"), known })).toBe(true);
    // The same words, and he says he has not done it.
    expect(ownWords({ kind: "edit", of: "task", items: [{ id: "t1", title: "Mail Karen Her Receipt" }], set: { act: "done" } } as never, { ...said("I still have to mail Karen her receipt"), known })).toBe(false);
  });
  it("on his calendar the hour is one he said, and what somebody else said about it asks", () => {
    const move: ProposalContent = { kind: "move_event", id: "e1", was: { title: "Lesson with Tyler", date: tomorrow, start: "17:30", end: "18:30" }, to: { date: tomorrow, start: "18:00", end: "19:00" } } as never, known = ["Lesson with Tyler"];
    expect(ownWords(move, { ...said("bump tyler to six"), known })).toBe(true);
    expect(ownWords(move, { ...said("bump tyler to seven"), known })).toBe(false);
    expect(ownWords(move, { ...said("Tyler's mom says six works better for him"), known })).toBe(false);
  });
  it("a note under an event is kept when he said it, and taken off when he did not", () => {
    const c = (details: string): ProposalContent => ({ kind: "save", plan: [{ kind: "event", title: "Dinner with Sam", result: { kind: "event", title: "Dinner with Sam", date: tomorrow, start: "19:00" }, write: { raw: "", details } }] });
    const of = (x: ProposalContent | null) => (x?.kind === "save" ? x.plan[0]?.write?.details : "no plan");
    expect(of(asHis(c("bring the grill tools"), said("Dinner with Sam tomorrow at 7, bring the grill tools")))).toBe("bring the grill tools");
    expect(of(asHis(c("Sam is allergic to shellfish"), said("Dinner with Sam tomorrow at 7")))).toBeUndefined();
  });
  it("one line of a note put right: what is new in it is his, and what goes is what he told it to take out", () => {
    const c = (line: string, to: string): ProposalContent => ({ kind: "edit", of: "note", items: [{ id: "n1", title: "Hangar Info" }], set: { act: "reword", line, to } } as never), known = ["Hangar Info"];
    expect(ownWords(c("Door code is 4471, hit pound after.", "Door code is 5520, hit pound after."), { ...said("the hangar code changed it's 5520 now, fix my note"), known })).toBe(true);
    expect(ownWords(c("Door code is 4471, hit pound after.", "Door code is 9999, hit pound after."), { ...said("the hangar code changed it's 5520 now, fix my note"), known })).toBe(false);
  });
  it("a delete is never called his own: it asks whatever he typed", () => {
    expect(ownWords({ kind: "delete_tasks", tasks: [{ id: "t1", was: { text: "Call the plumber", due: null, done: false } }] }, said("delete call the plumber"))).toBe(false);
  });
});
