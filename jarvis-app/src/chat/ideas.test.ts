// @vitest-environment jsdom
// WHAT IS WORTH PUTTING TO HIM, AND WHEN (ideas.ts; item 11 of Dave's order, 26 December 2026). Every one rests on a record in these tests' real services, says
// why now, and is quiet once he has waved it off, for as long as the thing itself allows.
import { beforeEach, describe, expect, it } from "vitest";
import { day, event, task, today, world } from "./tools/world.test.kit";
import { findIdeas, ideaDue, IDEAS_A_DAY, mayOffer, over, quietUntil, type Idea, type IdeaKind } from "./ideas";
import { actOf, askWords, type Ask } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { Prompt } from "../email/followUp";
import { ownCard } from "./ownRule";
import { todayISO } from "../schedule/calendar";
import { weekdayShortDate } from "../shared/dateFormat";
import { DISMISS_DAYS } from "../suggest/behaviour";
import { rememberPrivateAreas } from "../categories/privateAreas";

const noon = new Date(`${today}T12:00:00`), night = new Date(`${today}T20:30:00`);
const HOUR = 3_600_000, dayOf = (ms: number) => todayISO(new Date(ms));
const from = (w: ReturnType<typeof world>, at = noon, watch?: Parameters<typeof findIdeas>[1]) => findIdeas(w.desk(at), watch);
const content = (i: Idea, key: string) => actOf(i.options.find((o) => o.key === key)?.act);
beforeEach(() => { localStorage.clear(); rememberPrivateAreas([]); });

describe("what it is, why now, and what would settle it", () => {
  it("nothing to settle is nothing said", async () => {
    const w = world();
    await task(w, "Buy milk", { due: day(3) });
    await event(w, "Practice");
    expect(await from(w)).toEqual([]);
  });

  it("a late task: how late, since when, and moved or done with one tap", async () => {
    const w = world(), { id } = await task(w, "buy eggs", { due: day(-3) });
    const [i, ...rest] = await from(w);
    expect(rest).toEqual([]);
    expect(i).toMatchObject({ kind: "late", title: "Buy Eggs Is 3 Days Late", why: `It Was Due ${weekdayShortDate(day(-3))}`, about: { kind: "task", id } });
    expect(i!.options.map((o) => o.label)).toEqual(["Move It to Today", "It’s Done"]);
    expect(content(i!, "day")).toMatchObject({ kind: "update_task", taskId: id, change: { due: today } });
    // In the evening today is no help.
    expect((await from(w, night))[0]!.options[0]!.label).toBe("Move It to Tomorrow");
  });

  it("the one marked high comes before one that is only later", async () => {
    const w = world();
    await task(w, "Old thing", { due: day(-9) });
    await task(w, "Sign the lease", { due: day(-1), priority: "high" });
    expect((await from(w)).map((i) => i.title)).toEqual(["Sign the Lease Is 1 Day Late", "Old Thing Is 9 Days Late"]);
  });

  it("one put off three times is stuck, not late: a set time, or let it go", async () => {
    const w = world(), { id } = await task(w, "call the plumber", { due: day(2) });
    for (let n = 0; n < 4; n++) await w.tasks.setDue(id, day(3 + n));
    const [i] = await from(w);
    expect(i).toMatchObject({ kind: "moved", title: "Call the Plumber Keeps Moving", why: "Moved 4 Times" });
    expect(content(i!, "set")).toMatchObject({ kind: "edit", of: "task", set: { act: "remind", date: day(1) } });
    expect(content(i!, "drop")).toMatchObject({ kind: "delete_tasks" });
  });

  it("a bill coming up, with what it comes to; one that pays itself, one he paid and one already on his list are left alone", async () => {
    const w = world(), bill = (vendor: string, on: string) => w.ledger.addBill({ vendor, amount: 1200, currency: "USD", dueDate: on }, "manual");
    await bill("Rent", day(1));
    await bill("Field Permit", day(20));
    await bill("Water", day(1));
    await task(w, "Pay the water bill");
    const all = await from(w);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ kind: "bill", title: "Rent Is Due Tomorrow", lines: ["$1,200"], why: "It Is Not Marked Paid", day: day(1) });
    expect(all[0]!.options.map((o) => o.key)).toEqual(["remind", "paid"]);
    const r = content(all[0]!, "remind");
    expect(r?.kind === "save" && r.plan[0]!.result?.reminder).toMatchObject({ repeat: { kind: "once" }, startDate: day(1) });
    expect(content(all[0]!, "paid")).toMatchObject({ kind: "pay_bill", vendor: "Rent", amountCents: 120000, on: today });
  });

  it("two things at once tomorrow: which, by how much, and the hour that would clear it", async () => {
    const w = world();
    await event(w, "Team Practice", { date: day(1), start: "17:00", end: "19:00" });
    await event(w, "Dinner with Marco", { date: day(1), start: "18:30", end: "20:00" });
    const [i, ...rest] = await from(w);
    expect(rest).toEqual([]);
    expect(i).toMatchObject({ kind: "clash", why: "They Overlap by 30 Min", day: day(1) });
    expect(i!.lines![0]).toMatch(/^Tomorrow · /);
    expect(i!.options.map((o) => o.label)[1]).toBe("They’re Both Fine");
    const c = content(i!, "move");
    expect(c?.kind).toBe("move_event");
    // Moved there, nothing is left to say.
    if (c?.kind === "move_event") { await w.schedule.editTime(c.id, c.to.start); if (c.to.end) await w.schedule.editEnd(c.id, c.to.end); }
    expect(await from(w)).toEqual([]);
  });

  it("moving events is set to Never: the day is shown, and no move is offered", async () => {
    const w = world();
    await event(w, "Team Practice", { date: day(1), start: "17:00", end: "19:00" });
    await event(w, "Dinner with Marco", { date: day(1), start: "18:30", end: "20:00" });
    const d = w.desk(noon); d.power = { eventAdd: "free", eventMove: "never" };
    const [i] = await findIdeas(d);
    expect(i!.options[0]).toMatchObject({ key: "day", say: "what's on tomorrow" });
    expect(i!.options.some((o) => o.act)).toBe(false);
  });

  it("somebody he set a day to chase: words ready for them, or it came in", async () => {
    const w = world(), kim = await w.people.create({ name: "Kim Lee", group: "contacts", email: "kim@example.com" });
    await w.waiting.create({ title: "Roster", waitingFor: "the roster", counterpartyDisplay: "Kim Lee", contactId: kim!, status: "open", startedAt: `${day(-6)}T15:00:00Z`, followUpOn: day(-1) });
    const [i] = await from(w);
    expect(i).toMatchObject({ kind: "follow", title: "Still Waiting on Kim Lee for the Roster", why: `Follow Up Was Due ${weekdayShortDate(day(-1))}` });
    expect(content(i!, "ask")).toMatchObject({ kind: "draft_message", medium: "email", email: "kim@example.com", body: "Hi Kim,\n\nChecking in on the roster. Is there any update?" });
    expect(content(i!, "came")).toMatchObject({ kind: "edit", of: "waiting", set: { act: "done" } });
  });

  it("where the answer would come by mail it is only said over mail that was checked, and a reply changes what is said", async () => {
    const w = world(), id = await w.waiting.create({ title: "Transcript", waitingFor: "the transcript", counterpartyDisplay: "Kim Lee", status: "open", startedAt: `${day(-6)}T15:00:00Z`, followUpOn: today, threadId: "t1", account: "me@example.com" });
    const says = (p: Prompt) => from(w, noon, async () => ({ [id!]: p }));
    expect(await from(w)).toEqual([]);
    expect(await says({ kind: "cannot_verify", overdue: false, why: "stale", since: null })).toEqual([]);
    expect((await says({ kind: "follow_up", overdue: false }))[0]!.why).toBe("You Set Today to Follow Up");
    const [r] = await says({ kind: "review", from: "Kim Lee", at: `${today}T12:00:00Z` });
    expect(r!.title).toBe("Kim Lee Replied About the Transcript");
    expect(r!.options.map((o) => o.label)).toEqual(["Take It Off My List"]);
  });

  it("a birthday tomorrow, off their card", async () => {
    const w = world();
    await w.people.create({ name: "Kim Lee", group: "contacts", phone: "5550100", birthday: `1990-${day(1).slice(5)}` });
    const [i] = await from(w);
    expect(i).toMatchObject({ kind: "birthday", title: "Kim Lee’s Birthday Is Tomorrow" });
    expect(content(i!, "text")).toMatchObject({ kind: "draft_message", medium: "text", phone: "5550100", body: "Happy birthday, Kim!" });
  });

  it("a private area is never spoken of", async () => {
    const w = world(), area = await w.areas.create("Quiet", "blue");
    await task(w, "Something private", { due: day(-2), category: area! });
    expect(await from(w)).toHaveLength(1);
    await w.areas.update(area!, { private: true });
    expect(await from(w)).toEqual([]);
  });

  it("a list that could not be read offers nothing, and closes nothing", async () => {
    const w = world();
    await task(w, "Buy eggs", { due: day(-3) });
    const d = w.desk(noon), broken = { ...d, tasks: async () => { d.missed.add("tasks"); return []; } } as typeof d;
    expect(await findIdeas(broken)).toEqual([]);
    expect(await over(broken, { kind: "late", key: "x" }, { kind: "task", id: "t" })).toBe(false);
  });

  it("a tap that would reach his calendar, somebody else, or take something away is never the whole of a yes", async () => {
    const w = world();
    await event(w, "Team Practice", { date: day(1), start: "17:00", end: "19:00" });
    await event(w, "Dinner with Marco", { date: day(1), start: "18:30", end: "20:00" });
    const kim = await w.people.create({ name: "Kim Lee", group: "contacts", phone: "5550100", birthday: `1990-${day(1).slice(5)}` });
    await w.waiting.create({ title: "Roster", waitingFor: "the roster", counterpartyDisplay: "Kim Lee", contactId: kim!, status: "open", startedAt: `${day(-6)}T15:00:00Z`, followUpOn: day(-1) });
    const { id: stuck } = await task(w, "Call the plumber", { due: day(2) });
    for (let n = 0; n < 3; n++) await w.tasks.setDue(stuck, day(3 + n));
    await task(w, "Buy eggs", { due: day(-3) });
    const card: Record<string, string[]> = {}, free: Record<string, string[]> = {};
    for (const i of await from(w)) for (const o of i.options) { const c = actOf(o.act); if (c) (ownCard(c) ? card : free)[i.kind] = [...((ownCard(c) ? card : free)[i.kind] ?? []), o.key]; }
    expect(card).toEqual({ clash: ["move"], birthday: ["text"], follow: ["ask"], moved: ["drop"] });
    expect(free).toEqual({ birthday: ["remind"], follow: ["came"], late: ["day", "done"], moved: ["set"] });
  });
});

describe("what he waved off, and why", () => {
  const said = (kind: IdeaKind, key: string, state: Ask["state"], at: number, o: Partial<NonNullable<Ask["idea"]>> = {}): ChatMessage => {
    const ask: Ask = { kind: "suggestion", state, at, title: "X", idea: { kind, key, ...o } };
    return { id: `${key}:${at}`, data: { role: "jarvis", text: askWords(ask), ts: new Date(at).toISOString(), provenance: { kind: "records", ask } } };
  };
  const NOW = noon.getTime(), idea = (kind: IdeaKind, key: string, on?: string): Idea => ({ kind, key, title: "X", why: "Y", options: [], about: { kind: "task", id: "t" }, refs: [], rank: 1, ...(on ? { day: on } : {}) });
  const may = (i: Idea, all: ChatMessage[], on = today) => mayOffer(i, all, [], on, dayOf);

  it("not now is not now: each kind is quiet for its own while, and then may be said again", () => {
    const off = said("late", "late:t:a", "declined", NOW, { why: "later", until: quietUntil("late", "later", today) });
    expect(may(idea("late", "late:t:a"), [off])).toBe(false);
    expect(may(idea("late", "late:t:a"), [off], day(2))).toBe(false);
    expect(may(idea("late", "late:t:a"), [off], day(3))).toBe(true);
    // Moved to another day and late again, it is a new thing to say.
    expect(may(idea("late", "late:t:b"), [off])).toBe(true);
  });

  it("a dated one is quieted, never past its day", () => {
    expect(quietUntil("bill", "later", today, day(1))).toBe(day(1));
    expect(quietUntil("bill", "later", today, today)).toBe(day(2));
    expect(quietUntil("bill", "fine", today, day(3))).toBe(day(3));
    expect(quietUntil("late", "fine", today)).toBe(day(DISMISS_DAYS));
    // Two things at once that he said are fine stay fine.
    expect(quietUntil("clash", "fine", today, day(1))).toBe(day(2));
  });

  it("a kind he stopped is never said, and the others are", () => {
    expect(mayOffer(idea("late", "a"), [], ["late"], today, dayOf)).toBe(false);
    expect(mayOffer(idea("bill", "a"), [], ["late"], today, dayOf)).toBe(true);
  });

  it("three of one kind waved off in a row, and that kind goes quiet by itself for two weeks", () => {
    const off = [1, 2, 3].map((n) => said("moved", `moved:${n}`, "declined", NOW - n * 24 * HOUR, { why: n === 2 ? "ignored" : "later", until: today }));
    expect(may(idea("moved", "moved:9"), off)).toBe(false);
    expect(may(idea("late", "late:9"), off)).toBe(true);
    expect(may(idea("moved", "moved:9"), off, day(13))).toBe(true);
    expect(may(idea("moved", "moved:9"), [...off.slice(0, 2), said("moved", "moved:4", "done", NOW)])).toBe(true);
  });

  it("one at a time, a while apart, and three in a day at most", () => {
    expect(ideaDue([], NOW, dayOf)).toBe(true);
    expect(ideaDue([said("late", "a", "open", NOW - 9 * HOUR)], NOW, dayOf)).toBe(false);
    expect(ideaDue([said("late", "a", "done", NOW - HOUR / 2)], NOW, dayOf)).toBe(false);
    expect(ideaDue([said("late", "a", "done", NOW - HOUR)], NOW, dayOf)).toBe(true);
    expect(ideaDue([said("late", "a", "declined", NOW - 3 * HOUR, { why: "later" })], NOW, dayOf)).toBe(false);
    expect(ideaDue([said("late", "a", "declined", NOW - 4 * HOUR, { why: "later" })], NOW, dayOf)).toBe(true);
    expect(ideaDue(Array.from({ length: IDEAS_A_DAY }, (_, n) => said("late", `k${n}`, "done", NOW - (n + 2) * HOUR)), NOW, dayOf)).toBe(false);
  });
});
