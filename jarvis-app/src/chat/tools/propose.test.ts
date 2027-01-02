import { describe, it, expect, vi } from "vitest";
import type { TaskData } from "../../notes/types";
import { nextOccurrence } from "../../tasks/reminders";
import { ToolFailure } from "./dispatcher";
import { makeProposers, type ProposeDeps } from "./propose";
import type { ProposalContent } from "./proposals";
import { day, today as realToday, world } from "./world.test.kit";

// THE TIER 1 TOOLS AS PROPOSALS (chat box order, 2026-10-24): a request for a write is judged against the record as it is NOW and becomes
// the content of a card. It changes nothing; it is handed two reads.

// The day the cards are drawn on: the dates below are all inside the window a sensible date lives in.
const TODAY = "2026-10-26";
const task = (over: Partial<TaskData> = {}): TaskData => ({ text: "Call the plumber", category: "", done: false, due: "2026-10-29", ...over });

function setup(tasks: Record<string, TaskData> = { t1: task() }, people: Record<string, { name: string }> = { m1: { name: "Marco" } }) {
  const deps = {
    task: vi.fn(async (id: string) => tasks[id] ?? null),
    person: vi.fn(async (id: string) => people[id] ?? null),
    today: vi.fn(() => TODAY),
  } satisfies ProposeDeps;
  return { deps, p: makeProposers(deps) };
}

async function failure(run: Promise<unknown>): Promise<ToolFailure> {
  try { await run; } catch (e) { if (e instanceof ToolFailure) return e; throw e; }
  throw new Error("expected a ToolFailure");
}

describe("create_task", () => {
  it("is the exact words, tidied, with only what was asked for", async () => {
    const { p } = setup();
    expect(await p.create_task({ text: "  Call   the plumber \n" })).toEqual({ kind: "create_task", text: "Call the plumber" });
    expect(await p.create_task({ text: "Pay rent", due: "2026-11-01", priority: "high" })).toEqual({ kind: "create_task", text: "Pay rent", due: "2026-11-01", priority: "high" });
  });

  it("what is saved is what is shown: invisible and reordering characters are gone before the card is hashed", async () => {
    const { p } = setup();
    expect(await p.create_task({ text: "Call\u200B the\u202E plumber\uFEFF" })).toEqual({ kind: "create_task", text: "Call the plumber" });
    expect(await p.capture_decision({ decision: "Use\u200B Ridgeline", why: "Best\u00AD warranty" })).toEqual({ kind: "capture_decision", decision: "Use Ridgeline", why: "Best warranty" });
    expect((await failure(p.create_task({ text: "\u200B\u200B" }))).code).toBe("bad_input");
  });

  it("only high and low are priorities; anything else is left off, not guessed", async () => {
    const { p } = setup();
    expect(await p.create_task({ text: "Pay rent", priority: "urgent" })).toEqual({ kind: "create_task", text: "Pay rent" });
  });

  it("refuses words that are not there and dates that are not days", async () => {
    const { p } = setup();
    expect((await failure(p.create_task({ text: "   " }))).code).toBe("bad_input");
    expect((await failure(p.create_task({}))).code).toBe("bad_input");
    for (const due of ["2026-02-31", "2026-13-01", "tomorrow", "10/30/2026", "2026-10-3"]) {
      expect((await failure(p.create_task({ text: "Pay rent", due }))).code, due).toBe("bad_input");
    }
  });

  it("names the person from the record, not from the model", async () => {
    const { p, deps } = setup();
    expect(await p.create_task({ text: "Call about the quote", person_ref: "person:m1" })).toEqual({
      kind: "create_task", text: "Call about the quote", personId: "m1", personName: "Marco",
    });
    expect(deps.person).toHaveBeenCalledWith("m1");
  });

  it("a person who is gone, or a ref that is not a person, is a plain failure", async () => {
    const { p } = setup();
    expect((await failure(p.create_task({ text: "x", person_ref: "person:ghost" }))).code).toBe("not_found");
    expect((await failure(p.create_task({ text: "x", person_ref: "task:t1" }))).code).toBe("bad_ref");
  });
});

describe("update_task", () => {
  it("reads the task as it is now and keeps that as the basis the change is judged against", async () => {
    const { p, deps } = setup();
    expect(await p.update_task({ ref: "task:t1", due: "2026-10-30" })).toEqual({
      kind: "update_task", taskId: "t1", title: "Call the plumber",
      basis: { text: "Call the plumber", due: "2026-10-29", done: false, priority: null },
      change: { due: "2026-10-30" },
    });
    expect(deps.task).toHaveBeenCalledWith("t1");
  });

  it("carries every change asked for, and nothing else", async () => {
    const { p } = setup({ t1: task({ priority: "low" }) });
    const c = await p.update_task({ ref: "task:t1", mark_done: true, text: "Call the plumber today", priority: "high", due: "2026-11-02" });
    expect(c).toMatchObject({ change: { done: true, text: "Call the plumber today", priority: "high", due: "2026-11-02" } });
  });

  it("none for a priority clears it, and clearing a date that exists is a change", async () => {
    const { p } = setup({ t1: task({ priority: "high" }) });
    expect(await p.update_task({ ref: "task:t1", priority: "none", clear_due: true })).toMatchObject({ change: { priority: null, due: null } });
  });

  it("drops a change that is already true, and refuses a request that would change nothing", async () => {
    const { p } = setup({ t1: task({ priority: "high" }) });
    expect(await p.update_task({ ref: "task:t1", due: "2026-10-29", priority: "high", text: "Call the plumber", mark_done: true })).toMatchObject({ change: { done: true } });
    for (const same of [{ due: "2026-10-29" }, { priority: "high" }, { text: " Call the  plumber " }]) {
      expect((await failure(p.update_task({ ref: "task:t1", ...same }))).code, JSON.stringify(same)).toBe("nothing_to_change");
    }
    const { p: p2 } = setup({ t1: task({ due: null }) });
    expect((await failure(p2.update_task({ ref: "task:t1", clear_due: true }))).code).toBe("nothing_to_change");
    expect((await failure(p2.update_task({ ref: "task:t1", priority: "none" }))).code).toBe("nothing_to_change");
  });

  it("a task that is gone or already done gets no card", async () => {
    const { p } = setup({ t1: task({ done: true }) });
    expect((await failure(p.update_task({ ref: "task:t1", due: "2026-11-02" }))).code).toBe("already_done");
    expect((await failure(p.update_task({ ref: "task:ghost", due: "2026-11-02" }))).code).toBe("not_found");
  });

  // Both were refused until 26 December 2026 ("give it all the ability to do everything now"). Each still goes through writes of its own, as an edit
  // that is made by the service that keeps it, and never as a plain task's change.
  it("a bill and a reminder are changed the way each is kept, never as a plain task is", async () => {
    // A bill that is still a task is one from before Money kept them; no door makes a new one.
    const w = world(), old = { ...task({ text: "Pay the water bill" }), bill: { amount: 120, autopay: false } } as TaskData, vitamins = { id: (await w.tasks.createReminder("Take vitamins", { time: "09:00" } as never))! };
    const p = makeProposers({ task: async (id) => (id === "b1" ? old : (await w.tasks.task(id)) ?? null), person: async () => null, today: () => realToday, desk: () => w.desk() });
    expect(await p.update_task({ ref: "task:b1", mark_done: true })).toMatchObject({ kind: "edit", of: "task", items: [{ id: "b1" }], set: { act: "done" } });
    expect(await p.update_task({ ref: `task:${vitamins.id}`, due: day(3) })).toMatchObject({ kind: "edit", of: "task", items: [{ id: vitamins.id }], set: { act: "remind", date: day(3), time: "09:00" } });
    expect(await p.update_task({ ref: `task:${vitamins.id}`, time: "10:00" })).toMatchObject({ kind: "edit", of: "task", set: { act: "remind", time: "10:00" } });
  });

  // An hour with no day, for one that has none to keep: saved as it stood, it was called done and never went off.
  it.each([["one with no time set", { time: "", scheduleKind: "unscheduled", repeat: { kind: "once" } }], ["one whose day has gone", { time: "08:00", repeat: { kind: "once" }, startDate: day(-9) }]])("%s goes off the next time that hour comes", async (_, reminder) => {
    for (const [hour, on] of [["09:00", day(1)], ["15:00", realToday]] as const) {
      const w = world(), id = (await w.tasks.createReminder("Book the bus", reminder as never))!;
      const p = makeProposers({ task: async (x) => (await w.tasks.task(x)) ?? null, person: async () => null, today: () => realToday, desk: () => w.desk(new Date(`${realToday}T10:00:00`)) }), c = await p.update_task({ ref: `task:${id}`, time: hour });
      expect(c).toMatchObject({ kind: "edit", of: "task", set: { act: "remind", time: hour, date: on } });
      expect((await w.run(c as ProposalContent)).ok).toBe(true);
      expect(nextOccurrence((await w.tasks.task(id))!.reminder!, realToday, "10:00")).toEqual({ date: on, time: hour });
    }
  });

  it("refuses requests that contradict themselves or are not real", async () => {
    const { p } = setup();
    expect((await failure(p.update_task({ ref: "task:t1", due: "2026-11-02", clear_due: true }))).code).toBe("bad_input");
    expect((await failure(p.update_task({ ref: "task:t1", mark_done: false }))).code).toBe("bad_input");
    expect((await failure(p.update_task({ ref: "task:t1", due: "2026-02-30" }))).code).toBe("bad_input");
    expect((await failure(p.update_task({ ref: "task:t1", text: "   " }))).code).toBe("bad_input");
    expect((await failure(p.update_task({ ref: "note:n1", due: "2026-11-02" }))).code).toBe("bad_ref");
    expect((await failure(p.update_task({ ref: 7 }))).code).toBe("bad_ref");
  });
});

describe("a date has to be one the model can have meant", () => {
  it("a year it got wrong is refused, with today's date so it can try again, not turned into a card", async () => {
    const { p } = setup();
    for (const due of ["2025-10-31", "2026-10-11", "2031-12-31", "2040-01-01"]) {
      const e = await failure(p.create_task({ text: "Call", due }));
      expect(e.code, due).toBe("bad_input");
      expect(e.message, due).toContain(TODAY);
    }
    expect((await failure(p.update_task({ ref: "task:t1", due: "2025-10-31" }))).code).toBe("bad_input");
  });

  it("two weeks back and five years on are the edges: inside is fine, a day outside is not", async () => {
    const { p } = setup();
    expect(await p.create_task({ text: "Call", due: "2026-10-12" })).toMatchObject({ due: "2026-10-12" });
    expect((await failure(p.create_task({ text: "Call", due: "2026-10-11" }))).code).toBe("bad_input");
    expect(await p.create_task({ text: "Call", due: "2031-10-24" })).toMatchObject({ due: "2031-10-24" });
    expect((await failure(p.create_task({ text: "Call", due: "2031-11-30" }))).code).toBe("bad_input");
  });
});

describe("ticking off a task that repeats", () => {
  const daily = (over: Partial<TaskData> = {}) => task({ text: "Water the plants", recurrence: "daily", due: TODAY, ...over });

  it("is not finishing it: the card says it is done for today and gives the date it moves to", async () => {
    const { p } = setup({ t1: daily() });
    expect(await p.update_task({ ref: "task:t1", mark_done: true })).toEqual({
      kind: "update_task", taskId: "t1", title: "Water the plants",
      basis: { text: "Water the plants", due: TODAY, done: false, priority: null },
      change: { done: true }, rollsTo: "2026-10-27",
    });
  });

  it("moves to the next date the way the service does it, for each way of repeating", async () => {
    const weekly = await makeProposers(setup({ t1: daily({ recurrence: "weekly" }) }).deps).update_task({ ref: "task:t1", mark_done: true });
    expect(weekly).toMatchObject({ rollsTo: "2026-11-02" });
    // A weekly task last due three weeks ago comes back past today in one tick, on its own weekday.
    const late = await makeProposers(setup({ t1: daily({ recurrence: "weekly", due: "2026-10-05" }) }).deps).update_task({ ref: "task:t1", mark_done: true });
    expect(late).toMatchObject({ rollsTo: "2026-11-02" });
    const monthly = await makeProposers(setup({ t1: daily({ recurrence: "monthly", due: "2026-10-26" }) }).deps).update_task({ ref: "task:t1", mark_done: true });
    expect(monthly).toMatchObject({ rollsTo: "2026-11-26" });
  });

  it("a task that does not repeat has no next date on its card", async () => {
    const { p } = setup();
    expect(await p.update_task({ ref: "task:t1", mark_done: true })).not.toHaveProperty("rollsTo");
  });

  it("asked together with another change is refused: the tick moves the date by itself", async () => {
    const { p } = setup({ t1: daily() });
    expect((await failure(p.update_task({ ref: "task:t1", mark_done: true, due: "2026-10-30" }))).code).toBe("bad_input");
    expect((await failure(p.update_task({ ref: "task:t1", mark_done: true, priority: "high" }))).code).toBe("bad_input");
  });

  it("already ticked off today is no card at all, as the service would write nothing", async () => {
    const { p } = setup({ t1: daily({ lastDone: TODAY, due: "2026-10-27" }) });
    expect((await failure(p.update_task({ ref: "task:t1", mark_done: true }))).code).toBe("already_done");
  });
});

describe("capture_decision", () => {
  it("is the decision in the person's words, with the reason and the road not taken only when given", async () => {
    const { p } = setup();
    expect(await p.capture_decision({ decision: "  Use Ridgeline  " })).toEqual({ kind: "capture_decision", decision: "Use Ridgeline" });
    expect(await p.capture_decision({ decision: "Use Ridgeline", why: "Best warranty", ruled_out: "Summit" })).toEqual({
      kind: "capture_decision", decision: "Use Ridgeline", why: "Best warranty", ruledOut: "Summit",
    });
  });

  it("a decision with no words is no decision", async () => {
    const { p } = setup();
    expect((await failure(p.capture_decision({ decision: " " }))).code).toBe("bad_input");
  });
});

describe("all of them only read", () => {
  it("touch nothing but the reads they were handed: the task, the person, and what day it is", async () => {
    const { p, deps } = setup();
    await p.create_task({ text: "x", person_ref: "person:m1" });
    await p.update_task({ ref: "task:t1", due: "2026-11-02" });
    await p.capture_decision({ decision: "y" });
    expect(Object.keys(deps).sort()).toEqual(["person", "task", "today"]);
    expect(deps.task.mock.calls.length + deps.person.mock.calls.length).toBe(2);
  });
});

// WHERE HE PUT THE LAST ONE (W8, 1 January 2027). The rule is read for a task, an event, a reminder and a note the model named no area for, and is named on it.
describe("an area he put right before, on what the model makes", () => {
  const filedBy = async (words: string) => (/elite squad/i.test(words) ? { id: "a-work", name: "Work", by: "Elite Squad" } : null);
  const ruled = { task: async () => null, person: async () => null, today: () => TODAY, filedBy } satisfies ProposeDeps;
  it("a task", async () => {
    expect(await makeProposers(ruled).create_task({ text: "Order tape for Elite Squad" })).toMatchObject({ kind: "save", names: { "a-work": "Work" }, plan: [{ kind: "task", title: "Order tape for Elite Squad", by: "Elite Squad", result: { category: "a-work" } }] });
    expect(await makeProposers(ruled).create_task({ text: "Order tape" })).toEqual({ kind: "create_task", text: "Order tape" });
  });
  it("a reminder", async () => {
    expect(await makeProposers(ruled).create_reminder({ text: "Text the Elite Squad parents", date: "2026-10-28", time: "09:00" })).toMatchObject({ plan: [{ by: "Elite Squad", result: { category: "a-work" } }] });
  });
});
