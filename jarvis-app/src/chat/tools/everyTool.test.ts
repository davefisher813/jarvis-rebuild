import { describe, expect, it } from "vitest";
import { todayISO } from "../../schedule/calendar";
import { madeBy } from "../../shared/provenance";
import { ToolFailure } from "./dispatcher";
import { cardLines, type ProposalContent } from "./proposals";
import { makeProposers } from "./propose";
import { TOOL_REGISTRY, WRITE_TOOL_NAMES, type WriteToolName } from "./registry";
import { validateInput } from "./validate";
import { day, event, settled, task, THIS_MONTH, today, world, type World } from "./world.test.kit";

// EVERYTHING THE MODEL CAN ASK FOR, ON THE REAL SERVICES (Dave, 26 December 2026: "Think about it all now give it all the ability to do everything
// now."). The live chat told him "I don't have a way to add events directly, only tasks". So each call here is one the model can make: it is checked
// against the menu it was given, turned into the exact change, made over a store in memory, looked for in his records, and undone, after which the
// store is what it was. What must not go through is below that, with what the model is told.

type Row = { ask: string; tool: WriteToolName; input: (w: World) => Promise<Record<string, unknown>>; /** Several changes come of one call. */ parts?: number; is: (w: World) => Promise<unknown>; shows: unknown };
const at = <T extends { data: unknown }>(rows: T[], i = 0) => rows[i]?.data;
const bill = (w: World) => w.ledger.addBill({ vendor: "Electric Company", amount: 95, currency: "USD", dueDate: day(2) }, "manual", madeBy("chat") as never, "b1");
const gas = (w: World) => w.tracker.saveTx(null, { date: today, month: THIS_MONTH, merchant: "Gas", name: "Gas", amountCents: 4200, category: "Transportation", account: "" } as never);

const ROWS: Row[] = [
  // ---- 1. Schedule ----
  { ask: "Tomorrow I have an elite squad workout from 10:30 to 12:30", tool: "create_event", input: async () => ({ title: "Elite Squad Workout", date: day(1), start: "10:30", end: "12:30" }), is: async (w) => at(await w.schedule.listEvents()), shows: { title: "Elite Squad Workout", date: day(1), start: "10:30", end: "12:30" } },
  { ask: "practice every Tuesday and Thursday at 5 until spring", tool: "create_event", input: async () => ({ title: "Practice", date: day(0), start: "17:00", end: "18:30", repeat: "weekly", days: [2, 4], until: day(90) }), is: async (w) => at(await w.schedule.listEvents()), shows: { title: "Practice", recurrence: "weekly", days: [2, 4], until: day(90) } },
  { ask: "piano the first Monday of the month", tool: "create_event", input: async () => ({ title: "Piano", date: day(0), start: "16:00", days: [1], which_week: ["first"] }), is: async (w) => at(await w.schedule.listEvents()), shows: { recurrence: "monthly", nth: [1] } },
  { ask: "I'm off the 4th through the 8th", tool: "create_event", input: async () => ({ title: "Off", date: day(4), until: day(8), all_day: true }), is: async (w) => at(await w.schedule.listEvents()), shows: { date: day(4), start: "00:00", recurrence: "daily", until: day(8) } },
  { ask: "dinner with Marco Friday at 7 at Rosa's, and tell me an hour before", tool: "create_event", input: async (w) => ({ title: "Dinner with Marco", date: day(5), start: "19:00", location: "Rosa's", alert_minutes: 60, person_ref: `person:${await w.people.create({ name: "Marco Diaz" } as never)}` }), is: async (w) => at(await w.schedule.listEvents()), shows: { location: "Rosa's", remindMin: 60 } },
  { ask: "the banquet is on the 20th at 6, remind me a week before", tool: "create_event", input: async () => ({ title: "Banquet", date: day(20), start: "18:00", alert_minutes: 10080 }), parts: 2, is: async (w) => at(await w.tasks.listTasks()), shows: { reminder: { startDate: day(13) } } },
  { ask: "move dinner to 8", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Dinner with Marco")).id}`, start: "20:00" }), is: async (w) => at(await w.schedule.listEvents()), shows: { start: "20:00", end: "21:00" } },
  { ask: "just this piano, at 6", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Piano", { recurrence: "weekly" })).id}`, on: day(9), start: "18:00", scope: "this_one" }), is: async (w) => (await w.schedule.listEvents()).map((e) => e.data.start).sort(), shows: ["17:00", "18:00"] },
  { ask: "every piano at 6", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Piano", { recurrence: "weekly" })).id}`, start: "18:00", scope: "every_one" }), is: async (w) => at(await w.schedule.listEvents()), shows: { start: "18:00", recurrence: "weekly" } },
  { ask: "every piano a day later from now on", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Piano", { recurrence: "weekly" })).id}`, date: day(3), scope: "every_one" }), is: async (w) => at(await w.schedule.listEvents()), shows: { date: day(3), recurrence: "weekly", start: "17:00" } },
  { ask: "make practice weekly", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Team Practice")).id}`, repeat: "weekly" }), is: async (w) => at(await w.schedule.listEvents()), shows: { recurrence: "weekly" } },
  { ask: "make piano every other week", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Piano", { date: day(-14), recurrence: "weekly" })).id}`, repeat: "weekly", every: 2 }), is: async (w) => (await w.schedule.listEvents()).map((e) => e.data.interval ?? 1).sort(), shows: [1, 2] },
  { ask: "piano ends in the spring", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Piano", { recurrence: "weekly" })).id}`, until: day(80) }), is: async (w) => at(await w.schedule.listEvents()), shows: { until: day(80) } },
  { ask: "stop repeating piano", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Piano", { recurrence: "weekly" })).id}`, stop_repeating: true }), is: async (w) => at(await w.schedule.listEvents()), shows: { until: day(2) } },
  { ask: "camp goes through the 8th", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Camp", { start: "00:00", end: undefined })).id}`, until: day(8) }), is: async (w) => at(await w.schedule.listEvents()), shows: { recurrence: "daily", until: day(8), date: day(2) } },
  { ask: "practice is at the church, and bring the cones", tool: "update_event", input: async (w) => ({ ref: `event:${(await event(w, "Team Practice")).id}`, location: "the church", add_note: "Bring the cones" }), parts: 2, is: async (w) => at(await w.schedule.listEvents()), shows: { location: "The Church", notes: "Bring the cones" } },
  { ask: "cancel dinner", tool: "delete_items", input: async (w) => ({ refs: [`event:${(await event(w, "Dinner with Marco")).id}`], word: "cancel" }), is: async (w) => (await w.schedule.listEvents()).length, shows: 0 },
  { ask: "cancel piano on the 9th", tool: "delete_items", input: async (w) => ({ refs: [`event:${(await event(w, "Piano", { recurrence: "weekly" })).id}`], word: "cancel", on: day(9) }), is: async (w) => at(await w.schedule.listEvents()), shows: { exdates: [day(9)] } },
  { ask: "no more piano at all", tool: "delete_items", input: async (w) => ({ refs: [`event:${(await event(w, "Piano", { recurrence: "weekly" })).id}`], word: "cancel", every_one: true }), is: async (w) => (await w.schedule.listEvents()).length, shows: 0 },
  { ask: "keep 6 to 8 free for the kids on weekdays", tool: "keep_free", input: async () => ({ label: "Kids", start: "18:00", end: "20:00", days: [1, 2, 3, 4, 5] }), is: async (w) => (await w.routine.get()).protectedBlocks?.at(-1), shows: { label: "Kids", startMin: 1080, endMin: 1200, days: [1, 2, 3, 4, 5] } },

  // ---- 2. Tasks and reminders ----
  { ask: "I need milk", tool: "create_task", input: async () => ({ text: "Milk" }), is: async (w) => at(await w.tasks.listTasks()), shows: { text: "Milk", done: false } },
  { ask: "trash every Tuesday, high priority", tool: "create_task", input: async () => ({ text: "Take Out the Trash", due: day(1), repeat: "weekly", priority: "high" }), is: async (w) => at(await w.tasks.listTasks()), shows: { recurrence: "weekly", due: day(1), priority: "high" } },
  { ask: "remind me tomorrow at 3 to call Kim", tool: "create_reminder", input: async () => ({ text: "Call Kim", date: day(1), time: "15:00" }), is: async (w) => at(await w.tasks.listTasks()), shows: { text: "Call Kim", reminder: { time: "15:00", startDate: day(1), repeat: { kind: "once" } } } },
  { ask: "remind me every other Friday to run payroll", tool: "create_reminder", input: async () => ({ text: "Run Payroll", repeat: "weekly", every: 2, days: [5] }), is: async (w) => at(await w.tasks.listTasks()), shows: { reminder: { repeat: { kind: "everyNDays", n: 14 } } } },
  { ask: "remind me every day at 8 until the 20th to take the antibiotic", tool: "create_reminder", input: async () => ({ text: "Antibiotic", repeat: "daily", time: "08:00", until: day(20) }), is: async (w) => at(await w.tasks.listTasks()), shows: { reminder: { time: "08:00", until: day(20) } } },
  { ask: "the plumber thing is done", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Call the plumber")).id}`, mark_done: true }), is: async (w) => at(await w.tasks.listTasks()), shows: { done: true } },
  { ask: "push the plumber to the 5th and make it important", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Call the plumber")).id}`, due: day(5), priority: "high" }), is: async (w) => at(await w.tasks.listTasks()), shows: { due: day(5), priority: "high" } },
  { ask: "remind me about the plumber tomorrow at 9", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Call the plumber")).id}`, time: "09:00", due: day(1) }), is: async (w) => at(await w.tasks.listTasks()), shows: { reminder: { time: "09:00", startDate: day(1) } } },
  { ask: "add steps to the banquet", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Plan the banquet")).id}`, add_steps: ["Book the hall", "Order food"] }), is: async (w) => ((at(await w.tasks.listTasks()) as { steps?: { text: string }[] }).steps ?? []).map((x) => x.text), shows: ["Book the hall", "Order food"] },
  { ask: "make the plumber task every month", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Call the plumber")).id}`, repeat: "monthly" }), is: async (w) => at(await w.tasks.listTasks()), shows: { recurrence: "monthly" } },
  { ask: "vitamins only on weekdays", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Take vitamins", { reminder: { time: "08:00" } })).id}`, repeat: "weekdays" }), is: async (w) => at(await w.tasks.listTasks()), shows: { reminder: { days: [1, 2, 3, 4, 5], time: "08:00" } } },
  { ask: "skip vitamins tomorrow", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Take vitamins", { reminder: { time: "08:00" } })).id}`, skip_day: day(1) }), is: async (w) => at(await w.tasks.listTasks()), shows: { reminder: { skippedDates: [day(1)] } } },
  { ask: "stop repeating the trash", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Take out the trash", { due: day(1), recurrence: "weekly" })).id}`, stop_repeating: true }), is: async (w) => (at(await w.tasks.listTasks()) as { recurrence?: string }).recurrence ?? "none", shows: "none" },
  { ask: "turn off the vitamins reminder", tool: "update_task", input: async (w) => ({ ref: `task:${(await task(w, "Take vitamins", { reminder: { time: "08:00" } })).id}`, reminder_on: false }), is: async (w) => at(await w.tasks.listTasks()), shows: { reminder: { paused: true } } },
  { ask: "delete milk and eggs", tool: "delete_items", input: async (w) => ({ refs: [`task:${(await task(w, "Milk")).id}`, `task:${(await task(w, "Eggs")).id}`] }), is: async (w) => (await w.tasks.listTasks()).length, shows: 0 },

  // ---- 3. Notes, facts, decisions ----
  { ask: "jot down the drill list", tool: "create_note", input: async () => ({ title: "Drill List", text: "Cone weave first" }), is: async (w) => at(await w.notes.listNotes()), shows: { title: "Drill List" } },
  { ask: "start a packing list: tent, rope", tool: "create_note", input: async () => ({ title: "Packing List", items: ["Tent", "Rope"] }), is: async (w) => at(await w.notes.listNotes()), shows: { title: "Packing List" } },
  { ask: "add archery to camp ideas", tool: "add_to_note", input: async (w) => { const id = (await w.notes.createNote("Camp Ideas", ""))!; await w.notes.addLines(id, ["Canoes"]); return { ref: `note:${id}`, lines: ["Archery"] }; }, is: async (w) => JSON.stringify(at(await w.notes.listNotes())).includes("Archery"), shows: true },
  { ask: "the gate code is 4417", tool: "remember", input: async () => ({ text: "The gate code is 4417" }), is: async (w) => (await w.desk().facts()).map((f) => f.text), shows: ["The gate code is 4417"] },
  { ask: "the gate code is 9920 now", tool: "remember", input: async (w) => { await w.memory.file({ category: "fact", state: "LEARNED", text: "The gate code is 4417", source: "manual-chat", date: today }, "f1"); return { text: "The gate code is 9920", replaces_ref: "fact:f1" }; }, is: async (w) => (await w.desk().facts()).map((f) => f.text), shows: ["The gate code is 9920"] },
  { ask: "we're going with Ridgeline", tool: "capture_decision", input: async () => ({ decision: "Go with Ridgeline for the roof", why: "Best warranty" }), is: async (w) => at(await w.decisions.list()), shows: { decision: "Go with Ridgeline for the roof", why: "Best warranty" } },
  { ask: "forget the gate code", tool: "delete_items", input: async (w) => { await w.memory.file({ category: "fact", state: "LEARNED", text: "The gate code is 4417", source: "manual-chat", date: today }, "f1"); return { refs: ["fact:f1"] }; }, is: async (w) => (await w.desk().facts()).length, shows: 0 },

  // ---- 4. Money ----
  { ask: "42 on gas", tool: "log_expense", input: async () => ({ merchant: "gas", amount: 42 }), is: async (w) => at((await w.tracker.load()).txs), shows: { merchant: "Gas", amountCents: 4200, date: today } },
  { ask: "51.20 for gas at Hilltop", tool: "log_expense", input: async () => ({ merchant: "Hilltop", amount: 51.2, what_for: "gas" }), is: async (w) => at((await w.tracker.load()).txs), shows: { merchant: "Hilltop", name: "Gas", amountCents: 5120 } },
  { ask: "that was for scorebooks", tool: "update_record", input: async (w) => ({ ref: `expense:${await gas(w)}`, what_for: "scorebooks" }), is: async (w) => at((await w.tracker.load()).txs), shows: { merchant: "Gas", name: "Scorebooks", amountCents: 4200 } },
  { ask: "got paid 2000", tool: "log_expense", input: async () => ({ merchant: "Paycheck", amount: 2000, came_in: true }), is: async (w) => at((await w.tracker.load()).txs), shows: { amountCents: -200000 } },
  { ask: "the electric bill is 95, due the 5th, every month", tool: "add_bill", input: async () => ({ vendor: "Electric Bill", amount: 95, due: day(5), repeat: "monthly" }), is: async (w) => at(await w.ledger.listBills()), shows: { vendor: "Electric", amountCents: 9500, dueDate: day(5), recurrence: "monthly" } },
  { ask: "I paid the electric bill", tool: "update_record", input: async (w) => { await bill(w); return { ref: "bill:b1", done: true }; }, is: async (w) => !!(await w.ledger.getBill("b1"))?.data.paidAt, shows: true },
  { ask: "it was 110, not 95", tool: "update_record", input: async (w) => { await bill(w); return { ref: "bill:b1", amount: 110 }; }, is: async (w) => (await w.ledger.getBill("b1"))?.data.amountCents, shows: 11000 },
  { ask: "gas was 54", tool: "update_record", input: async (w) => ({ ref: `expense:${await gas(w)}`, amount: 54 }), is: async (w) => at((await w.tracker.load()).txs), shows: { amountCents: 5400 } },
  { ask: "food budget 500", tool: "set_money", input: async () => ({ what: "budget", name: "food", amount: 500 }), is: async (w) => Object.values((at((await w.tracker.load()).budgets) as { allocations: object }).allocations), shows: [50000] },
  { ask: "checking has 3200", tool: "set_money", input: async (w) => { await w.accounts.create({ name: "Checking", balance: 1000, kind: "cash", order: 1 } as never, "ac1"); return { what: "balance", name: "checking", amount: 3200 }; }, is: async (w) => at(await w.accounts.list()), shows: { balance: 3200 } },
  { ask: "Netflix is 15.99 a month", tool: "set_money", input: async () => ({ what: "subscription", name: "Netflix", amount: 15.99, every: "monthly" }), is: async (w) => at((await w.tracker.load()).subs), shows: { merchantName: "Netflix", amountCents: 1599 } },

  // ---- 5. Waiting, people, projects, goals, his body ----
  { ask: "Kim owes me the roster by the 3rd", tool: "track_waiting", input: async () => ({ side: "they_owe", who: "Kim", what: "the roster", due: day(3) }), is: async (w) => at(await w.waiting.list()), shows: { counterpartyDisplay: "Kim", waitingFor: "the roster", status: "open" } },
  { ask: "Kim sent the roster", tool: "update_record", input: async (w) => ({ ref: `waiting:${await w.waiting.create({ title: "The Roster", waitingFor: "the roster", counterpartyDisplay: "Kim", status: "open", startedAt: new Date().toISOString() } as never)}`, done: true }), is: async (w) => at(await w.waiting.list()), shows: { status: "resolved" } },
  { ask: "Ryan Lem's number is 555-201-3344, birthday March 15", tool: "save_contact", input: async () => ({ name: "Ryan Lem", phone: "555-201-3344", birthday: "03-15" }), is: async (w) => at(await w.people.list()), shows: { name: "Ryan Lem", phone: "555-201-3344", birthday: "March 15" } },
  { ask: "start a project for spring camp with two tasks", tool: "start_project", input: async () => ({ kind: "project", title: "Spring Camp", tasks: ["book the field", "order shirts"] }), is: async (w) => [(await w.projects.list()).length, (await w.tasks.listTasks()).length], shows: [1, 2] },
  { ask: "I want to save 3000 for a laptop by summer", tool: "start_project", input: async () => ({ kind: "goal", title: "New Laptop", target_amount: 3000, due: day(150) }), is: async (w) => at(await w.goals.list()), shows: { moneyTarget: 3000, by: day(150) } },
  { ask: "put 200 toward the laptop", tool: "update_record", input: async (w) => ({ ref: `goal:${await w.goals.create({ title: "New Laptop", state: "on_track", moneyTarget: 3000, order: 1 } as never)}`, saved: 200 }), is: async (w) => at(await w.goals.list()), shows: { saved: [{ d: today, amount: 200 }] } },
  { ask: "put spring camp on hold", tool: "update_record", input: async (w) => ({ ref: `project:${await w.projects.create({ title: "Spring Camp", status: "active", order: 1 })}`, on_hold: true }), is: async (w) => at(await w.projects.list()), shows: { status: "on_hold" } },
  { ask: "pin camp ideas", tool: "update_record", input: async (w) => ({ ref: `note:${await w.notes.createNote("Camp Ideas", "")}`, pinned: true }), is: async (w) => at(await w.notes.listNotes()), shows: { pinned: true } },
  { ask: "I weigh 205", tool: "log_health", input: async () => ({ metric: "bodyweight", value: 205 }), is: async (w) => at(await w.metrics.listLogs()), shows: { value: 205, date: today } },
  { ask: "I ran 3 miles", tool: "log_health", input: async () => ({ metric: "custom", name: "running", value: 3, unit: "mi" }), is: async (w) => at(await w.metrics.listLogs()), shows: { value: 3 } },
];

const proposersOf = (w: World) => makeProposers({ task: (id) => w.tasks.task(id), person: async (id) => { const p = await w.people.get(id); return p ? { name: p.data.name } : null; }, today: todayISO, desk: () => w.desk(), morning: () => "08:00" });
const ask = async (w: World, tool: WriteToolName, input: Record<string, unknown>) => {
  // What the model may send is what its menu says, so a call here that the menu would refuse is a test of nothing.
  expect(validateInput(TOOL_REGISTRY[tool].input_schema, input)).toBeNull();
  return proposersOf(w)[tool](input);
};

describe("every tool of the model's, made and undone on the real services", () => {
  it.each(ROWS.map((r) => [r.ask, r] as const))("%s", async (_, r) => {
    const w = world(), input = await r.input(w), before = settled(await w.all()), got = await ask(w, r.tool, input);
    if ("choose" in got) throw new Error(`asked: ${got.choose.title}`);
    const all: ProposalContent[] = Array.isArray(got) ? got : [got];
    expect(all).toHaveLength(r.parts ?? 1);
    const undos: unknown[] = [];
    for (const c of all) {
      // Each is a card he could be shown, with words on it.
      expect(cardLines(c).join("").length).toBeGreaterThan(0);
      const did = await w.run(c);
      if (!did.ok) throw new Error(did.message);
      expect(did.receipt.length).toBeGreaterThan(0);
      undos.unshift(did.kept);
    }
    const now = await r.is(w);
    if (r.shows !== null && typeof r.shows === "object") expect(now).toMatchObject(r.shows as object); else expect(now).toBe(r.shows);
    for (const u of undos) expect(await w.undo(u)).toEqual([]);
    expect(settled(await w.all())).toEqual(before);
  });

  it("leaves no tool that changes something out of the table, but the one whose change is a message in his own hands", () => {
    expect(WRITE_TOOL_NAMES.filter((n) => !ROWS.some((r) => r.tool === n))).toEqual(["draft_message"]);
  });
});

describe("a message is put in front of him and never sent", () => {
  it("is a card with who it goes to and every word of it", async () => {
    const w = world(), id = await w.people.create({ name: "Kim Lee", email: "kim@x.example", phone: "555-201-3344" } as never);
    const text = await ask(w, "draft_message", { medium: "text", to: "Kim", person_ref: `person:${id}`, body: "Practice is at 6 tonight." }) as ProposalContent;
    expect(text).toMatchObject({ kind: "draft_message", medium: "text", name: "Kim Lee", phone: "555-201-3344", body: "Practice is at 6 tonight." });
    expect(cardLines(text).join("\n")).toContain("Practice is at 6 tonight.");
    // Asked for by the model or by his own words, it is his tap that opens it.
    expect((await w.run(text, "words")).ok).toBe(false);
  });
});

describe("what a call is told when it cannot be made", () => {
  const code = async (w: World, tool: WriteToolName, input: Record<string, unknown>) => { try { const r = await ask(w, tool, input); return "choose" in r ? `asks: ${r.choose.title}` : "made"; } catch (e) { if (e instanceof ToolFailure) return e.code; throw e; } };

  it("never makes up an hour, and never makes a task of an event: the app asks for the hour, and the rest of it waits with the question", async () => {
    const w = world(); await event(w, "Lunch with Kim");
    const r = await ask(w, "create_event", { title: "Lunch with Kim", date: day(1), location: "Sal's", note: "Bring the roster" });
    if (!("choose" in r)) throw new Error("it should ask");
    expect(r.choose.title).toBe("What Time?");
    expect(r.choose.options.map((o) => o.label)).toEqual([expect.stringMatching(/^\d{1,2}:\d{2} [AP]M$/), "All Day"]);
    expect(r.choose.options[0]!.sub).toBe("When It Usually Is");
    for (const o of r.choose.options) expect(JSON.parse(o.act!)).toMatchObject({ kind: "save", plan: [{ kind: "event", title: "Lunch with Kim", result: { date: day(1), place: "Sal's" }, write: { details: "Bring the roster" } }] });
    // A plain one can be typed as well: his words are there up to the gap.
    const plain = await ask(world(), "create_event", { title: "Lunch with Marco", date: day(1) });
    expect("choose" in plain && plain.choose.fill).toMatch(/^Lunch with Marco on \w+ \w+ \d+ at $/);
  });
  it("does not add what is there already", async () => {
    const w = world(); await event(w, "Team Practice");
    expect(await code(w, "create_event", { title: "team practice", date: day(2), start: "17:00" })).toBe("already_there");
    await w.memory.file({ category: "fact", state: "LEARNED", text: "The gate code is 4417", source: "manual-chat", date: today }, "f1");
    expect(await code(w, "remember", { text: "the gate code is 4417" })).toBe("already_there");
    await w.projects.create({ title: "Spring Camp", status: "active", order: 1 });
    expect(await code(w, "start_project", { kind: "project", title: "spring camp" })).toBe("already_there");
  });
  it("asks which one of a repeat when nobody said", async () => {
    const w = world(), e = await event(w, "Piano", { recurrence: "weekly" });
    expect(await code(w, "update_event", { ref: `event:${e.id}`, start: "18:00" })).toMatch(/^asks: /);
    expect(await code(w, "delete_items", { refs: [`event:${e.id}`], word: "cancel" })).toBe("which_ones");
    expect(await code(w, "update_event", { ref: `event:${e.id}`, location: "Church" })).toBe("which_ones");
    expect(await code(w, "delete_items", { refs: [`event:${e.id}`], word: "cancel", on: day(3) })).toBe("not_that_day");
  });
  it("asks which person, and never picks one", async () => {
    const w = world(); await w.people.create({ name: "Josh Rudd" } as never); await w.people.create({ name: "Josh Miller" } as never);
    expect(await code(w, "draft_message", { medium: "text", to: "Josh", body: "Running late" })).toBe("which_one");
    expect(await code(w, "save_contact", { name: "Josh", phone: "555-000-1111" })).toBe("which_one");
  });
  it("takes no amount nobody gave, no day that is not one, and nothing that has gone", async () => {
    const w = world();
    expect(await code(w, "log_expense", { merchant: "Gas", amount: 0 })).toBe("bad_input");
    expect(await code(w, "create_task", { text: "Pay rent", due: `${Number(today.slice(0, 4)) - 1}${today.slice(4, 8)}01` })).toBe("bad_input");
    expect(await code(w, "log_expense", { merchant: "Gas", amount: 42, date: day(1) })).toBe("bad_input");
    expect(await code(w, "update_task", { ref: "task:gone", mark_done: true })).toBe("not_found");
    expect(await code(w, "update_event", { ref: "event:gone", start: "18:00" })).toBe("not_found");
  });
  it("says when a change would change nothing, and when a repeat is not one", async () => {
    const w = world(), e = await event(w, "Dinner with Marco"), t = await task(w, "Call the plumber", { due: day(1) }), p = await event(w, "Piano", { recurrence: "weekly" });
    expect(await code(w, "update_event", { ref: `event:${e.id}`, start: "17:00" })).toBe("nothing_to_change");
    expect(await code(w, "update_task", { ref: `task:${t.id}`, due: day(1) })).toBe("nothing_to_change");
    expect(await code(w, "update_event", { ref: `event:${e.id}`, stop_repeating: true })).toBe("nothing_to_change");
    expect(await code(w, "update_event", { ref: `event:${p.id}`, repeat: "weekly" })).toBe("nothing_to_change");
    expect(await code(w, "update_task", { ref: `task:${t.id}`, skip_day: day(1) })).toBe("nothing_to_change");
    expect(await code(w, "update_event", { ref: `event:${p.id}`, repeat: "weekly", every: 2, title: "Organ" })).toBe("one_at_a_time");
    expect(await code(w, "update_task", { ref: `task:${t.id}`, repeat: "weekly", stop_repeating: true })).toBe("bad_input");
  });
  it("keeps one kind of record's fields off another", async () => {
    const w = world(); await bill(w);
    expect(await code(w, "update_record", { ref: "bill:b1", pinned: true })).toBe("bad_input");
    expect(await code(w, "update_record", { ref: "task:t1", done: true })).toBe("bad_ref");
  });
});
