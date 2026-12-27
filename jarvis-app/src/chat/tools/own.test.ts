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
  it("a delete is never called his own: it asks whatever he typed", () => {
    expect(ownWords({ kind: "delete_tasks", tasks: [{ id: "t1", was: { text: "Call the plumber", due: null, done: false } }] }, said("delete call the plumber"))).toBe(false);
  });
});
