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
  // 28 December 2026: each of these came back to him on a card for what he had just said. Beside each is what has the same words in it and is not his.
  it("his too: how often, how much it matters, that it is on, and what he wants no more of, in the words people use for them", () => {
    const edit = (of: string, title: string, set: object, more: object = {}) => ({ kind: "edit", of, items: [{ id: "e", title }], set, ...more }) as unknown as ProposalContent;
    const weekly = edit("event", "Turf Practice", { act: "repeat", again: { recurrence: "weekly", days: [1] }, day: tomorrow });
    expect(ownWords(weekly, said("we got the turf it's Monday nights seven to eight thirty for the turf practice"))).toBe(true);
    expect(ownWords(weekly, said("turf practice Monday night at 7"))).toBe(false);
    const high = { kind: "update_task", taskId: "t", title: "Call the Tent People", basis: { text: "Call the Tent People", done: false, priority: null }, change: { priority: "high" } } as unknown as ProposalContent;
    expect(ownWords(high, said("I gotta call the tent people like that is the number one thing"))).toBe(true);
    expect(ownWords(high, said("I gotta call the tent people"))).toBe(false);
    const done = edit("task", "Replace Van Wipers", { act: "done" });
    expect(ownWords(done, said("new wipers are on"))).toBe(true);
    expect(ownWords(done, said("still need new wipers on the van"))).toBe(false);
    expect(ownWords({ kind: "remember", text: "Don't ask me things I already told you" }, said("stop asking me stuff i already told u"))).toBe(true);
    expect(ownWords({ kind: "remember", text: "Never text Kim before 9" }, said("text Kim before 9"))).toBe(false);
  });
  it("an event he points at by its day and its hour is that one, and another that day is not", () => {
    const thursday = addDays(today, ((4 - new Date(`${today}T12:00:00`).getDay() + 7) % 7) || 7), line = "we're only going an hour this Thursday cause of the snow so 6:30 to 7:30 but just that one";
    const shorter = (on: string) => ({ kind: "edit", of: "event", items: [{ id: "e", title: "14U Practice" }], set: { act: "length", end: "19:30" }, on }) as unknown as ProposalContent;
    expect(ownWords(shorter(thursday), { ...said(line), starts: new Map([["e", "18:30"]]) })).toBe(true);
    expect(ownWords(shorter(thursday), { ...said(line), starts: new Map([["e", "12:30"]]) })).toBe(false);
    expect(ownWords(shorter(addDays(thursday, 7)), { ...said(line), starts: new Map([["e", "18:30"]]) })).toBe(false);
    expect(ownWords(shorter(thursday), said(line))).toBe(false);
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
  it("his shorthand, and a number the phone wrote as a word, are the words he said", () => {
    expect(ownWords(event("Eye Doctor", tomorrow, "14:45"), said("eye dr tomorrow 2:45"))).toBe(true);
    expect(ownWords(task("Get somebody to cover station 2"), said("I gotta get somebody to cover station to"))).toBe(true);
    expect(ownWords(task("Get somebody to cover station 5"), said("I gotta get somebody to cover station to"))).toBe(false);
    expect(ownWords(task("Bring the L-screen to practice"), said("I need to bring the el screen to practice"))).toBe(true);
    expect(ownWords(event("Eye Surgeon", tomorrow, "14:45"), said("eye dr tomorrow 2:45"))).toBe(false);
  });
  it("a line that goes on from the one before it is on the same day, and only that is borrowed", () => {
    expect(asHis(event("Lesson with Caleb", tomorrow, "17:00"), said("n caleb at 5", ["lesson w wyatt tomorrow at 4"], ["Lesson with Wyatt"]))).toMatchObject({ plan: [{ result: { date: tomorrow } }] });
    expect(ownWords(event("Lesson with Caleb", tomorrow, "17:00"), said("caleb at 5", ["lesson w wyatt tomorrow at 4"]))).toBe(false);
    expect(ownWords(event("Lesson with Wyatt", tomorrow, "17:00"), said("n caleb at 5", ["lesson w wyatt tomorrow at 4"]))).toBe(false);
  });
  it("what is in front of him is known by its id, whatever it was called there", () => {
    const c = { kind: "edit", of: "waiting", items: [{ id: "w1", title: "January lesson money, $340" }], set: { act: "done" } } as ProposalContent, line = "he dropped it off this morning", there = ["the January lesson money"];
    expect(ownWords(c, { ...said(line, ["does anybody still owe me?"], there), shown: new Set(["w1"]) })).toBe(true);
    expect(ownWords(c, said(line, ["does anybody still owe me?"], there))).toBe(false);
    expect(ownWords(c, { ...said(line, ["does anybody still owe me?"], there), shown: new Set(["w2"]) })).toBe(false);
  });
  it("a thing of his named whole inside it is his, when the rest is what he said", () => {
    const known = ["$150 for December lessons", "Lesson with Tyler"];
    expect(ownWords(task("Ask Tyler's dad about the $150 for December lessons"), { ...said("I need to ask Tyler's dad about the money"), known })).toBe(true);
    expect(ownWords(task("Wire the landlord the $150 for December lessons"), { ...said("I need to ask Tyler's dad about the money"), known })).toBe(false);
  });
  it("\"the day before\" says how far ahead it rings", () => {
    const c = (mins: number) => ({ kind: "edit", of: "event", items: [{ id: "e", title: "Junie's Recital" }], set: { act: "alert", mins } } as ProposalContent);
    expect(ownWords(c(1440), said("Junie's recital is at 6, remind me the day before"))).toBe(true);
    expect(ownWords(c(1440), said("Junie's recital is at 6"))).toBe(false);
  });
  it("his words put on the end of a line in a note need no name for the note", () => {
    const c = (to: string) => ({ kind: "edit", of: "note", items: [{ id: "n", title: "Lesson Kids" }], set: { act: "reword", line: "Owen, 12, lefty.", to } } as ProposalContent), line = "he can't throw curveballs till March, put that somewhere I'll see it";
    expect(ownWords(c("Owen, 12, lefty. No curveballs till March."), said(line))).toBe(true);
    expect(ownWords(c("Owen, 12, lefty. Out for the season."), said(line))).toBe(false);
    expect(ownWords(c("Owen, 13. No curveballs till March."), said(line))).toBe(false);
  });
  // 28 December 2026: of a hundred lines nobody here had seen, these are the shapes that came back to him on a card for what he had just said. Beside each is what
  // has the same shape and is not his.
  it("a name with nothing in it but small words is his when he said those words", () => {
    const up: ProposalContent = { kind: "save", plan: [{ kind: "task", title: "Get Up", result: { kind: "task", title: "Get Up", reminder: { time: "05:30", repeat: { kind: "once" }, startDate: tomorrow } } }] };
    expect(ownWords(up, said("he wants half up front so write that down and get me up at 5:30 tomorrow"))).toBe(true);
    expect(ownWords(up, said("write that down, and 5:30 tomorrow is fine"))).toBe(false);
    expect(ownWords(task("Do It"), said("do it"))).toBe(false);
  });
  it("\"second one's done\" is the second of what the two of them just did", () => {
    const c: ProposalContent = { kind: "edit", of: "task", items: [{ id: "t2", title: "Get a New Ladder" }], set: { act: "done" } }, before = ["add a tarp and a new ladder to my list"], shown = new Set(["t1", "t2"]);
    expect(ownWords(c, { ...said("second ones done, my neighbor gave me his", before, ["Get a Tarp", "Get a New Ladder"]), shown })).toBe(true);
    expect(ownWords(c, { ...said("my neighbor gave me his", before, ["Get a Tarp", "Get a New Ladder"]), shown })).toBe(false);
  });
  it("a place of his that the phone wrote down by ear is that place, and one he does not have is not", () => {
    const at = (to: string): ProposalContent => ({ kind: "edit", of: "event", items: [{ id: "e", title: "Practice" }], set: { act: "place", to } }), line = "put a practice in there at Carrigan Saturday";
    expect(ownWords(at("Kerrigan Park"), { ...said(line), known: ["Practice", "Kerrigan Park"] })).toBe(true);
    expect(ownWords(at("Kerrigan Park"), { ...said(line), known: ["Practice"] })).toBe(false);
    expect(ownWords(at("Veterans Field"), { ...said(line), known: ["Practice", "Kerrigan Park", "Veterans Field"] })).toBe(false);
  });
  it("which one it is about may be said in a sentence that only wonders, and what is done to it may not", () => {
    const note = (title: string, add: string): ProposalContent => ({ kind: "edit", of: "event", items: [{ id: "e", title }], set: { act: "note", add } }), line = "I'm thinking about the Harvest thing. And Pat's driving up separate with the kids.";
    expect(ownWords(note("Harvest Tournament", "Pat's driving up separate with the kids."), said(line))).toBe(true);
    expect(ownWords(note("Parent Meeting", "Pat's driving up separate with the kids."), said(line))).toBe(false);
    expect(ownWords({ kind: "edit", of: "event", items: [{ id: "e", title: "Harvest Tournament" }], set: { act: "place", to: "Mill Pond" } }, said("I'm thinking about moving the Harvest thing to Mill Pond."))).toBe(false);
  });
  it("what kind of spending it was is filing, for one he is putting right", () => {
    const c = (title: string): ProposalContent => ({ kind: "edit", of: "expense", items: [{ id: "x", title }], set: { act: "category", to: "Equipment" } });
    expect(ownWords(c("Grand Slam"), said("no that was yesterday and it was for scorebooks", ["62.50 at Grand Slam today"], ["Grand Slam"]))).toBe(true);
    expect(ownWords(c("Slice House"), said("the scorebooks are in", ["62.50 at Grand Slam today"]))).toBe(false);
  });
  it("a delete is never called his own: it asks whatever he typed", () => {
    expect(ownWords({ kind: "delete_tasks", tasks: [{ id: "t1", was: { text: "Call the plumber", due: null, done: false } }] }, said("delete call the plumber"))).toBe(false);
  });
});
