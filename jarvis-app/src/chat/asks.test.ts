// THE ASK, WITHOUT A SCREEN (Dave's order, 26 December 2026; the team's agreement of 22 December). Every rule the card system has to keep,
// against a conversation held in memory and an executor that says what it was asked to do.
import { describe, it, expect, beforeEach } from "vitest";
import { Asks, THUMB_MS, type AskDeps, type PlanJob } from "./asks";
import { askOf, actOf, saidBy, whichOpen, jobsOf, CARD_MS, CUT_OFF_MS, type Ask } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { ChatProvenance } from "./types";
import type { ProposalContent } from "./tools/proposals";
import type { Executed } from "./tools/execute";
import type { EventItem } from "../schedule/types";
import type { Power } from "./power";

const task = (title: string): ProposalContent => ({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title } }] });
const event = (title: string): ProposalContent => ({ kind: "save", plan: [{ kind: "event", title, result: { kind: "event", title, date: "2099-01-02", start: "19:00" } }] });
const bill = (title: string): ProposalContent => ({ kind: "save", plan: [{ kind: "bill", title }] });
const day = "2030-05-10";
const dinner: EventItem = { id: "ev1", data: { title: "Dinner with Marco", date: day, start: "18:00", end: "19:00", category: "" } } as EventItem;
const gym: EventItem = { id: "ev2", data: { title: "Gym", date: day, start: "10:00", end: "11:00", category: "" } } as EventItem;
const move = (start: string): ProposalContent => ({ kind: "move_event", id: "ev2", was: { title: "Gym", date: day, start: "10:00", end: "11:00" }, to: { date: day, start, end: `${String(Number(start.slice(0, 2)) + 1).padStart(2, "0")}:00` } });
const drop = (text: string): ProposalContent => ({ kind: "delete_tasks", tasks: [{ id: text, was: { text, due: null, done: false } }] });

let now: number, power: Power, msgs: ChatMessage[], ran: { how: "tap" | "own"; c: ProposalContent }[], undone: string[], fail: Set<string>, server: Map<string, ChatMessage | null>, done: { id: string; byTap: boolean }[];
const label = (c: ProposalContent) => (c.kind === "save" ? c.plan[0]!.title : c.kind === "move_event" ? c.to.start : c.kind === "delete_tasks" ? c.tasks[0]!.id : c.kind);
const exec = (how: "tap" | "own", c: ProposalContent): Executed => {
  if (fail.has(label(c))) return { ok: false, message: "Couldn't Save · Check Your Connection" };
  ran.push({ how, c });
  return { ok: true, receipt: `Did ${label(c)}`, toast: "", refs: [{ kind: "task", id: "r-" + label(c), label: label(c) }], undo: async () => {}, kept: { kind: "steps", steps: [{ act: "drop", of: "task", id: "r-" + label(c), name: label(c) }] }, back: `Undone ${label(c)}` };
};
let asks: Asks;
const say = (text: string) => { asks.said(); now += 10; msgs = [...msgs, { id: "u" + msgs.length, data: { role: "user", text, ts: new Date(now).toISOString() } }]; };
const ask = (id: string): Ask => askOf(msgs.find((m) => m.id === id))!;
const textOf = (id: string) => msgs.find((m) => m.id === id)!.data.text;

beforeEach(() => {
  now = Date.parse("2030-05-01T12:00:00Z");
  power = { eventAdd: "free", eventMove: "free" };
  msgs = []; ran = []; undone = []; fail = new Set(); server = new Map(); done = [];
  const deps: AskDeps = {
    now: () => now, power: () => power, list: async () => msgs,
    append: async (text, provenance: ChatProvenance, id) => { now += 1; if (!msgs.some((m) => m.id === id)) msgs = [...msgs, { id: id!, data: { role: "jarvis", text, ts: new Date(now).toISOString(), provenance } }]; },
    revise: async (id, text, provenance) => { msgs = msgs.map((m) => (m.id === id ? { ...m, data: { ...m.data, text, provenance } } : m)); },
    fresh: async (id) => (server.has(id) ? server.get(id)! : undefined),
    approve: async (_id, _tool, c) => exec("tap", c),
    own: async (c, allowed) => (allowed() ? exec("own", c) : { ok: false, message: "no" }),
    undo: async (kept) => { undone.push(kept); return { left: [] }; },
    again: async (c) => c,
    events: async () => [dinner, gym], home: () => "America/New_York",
    proof: async () => ({ state: "confirmed" }),
    done: (_c, _r, id, byTap) => { done.push({ id, byTap }); },
  };
  asks = new Asks(() => deps);
});

describe("free things never ask, and what always asks always does", () => {
  it("his own words save at once, as one finished line with its Undo", async () => {
    const r = await asks.place(task("Milk"), { own: true, seed: "l1" });
    expect(r.state).toBe("done");
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.data.provenance).toMatchObject({ kind: "action", free: true, proof: { state: "confirmed" } });
    expect(ask(msgs[0]!.id)).toMatchObject({ state: "done", own: true });
    await asks.undo(msgs[0]!.id);
    expect(undone).toHaveLength(1);
    expect(textOf(msgs[0]!.id)).toBe("Undone Milk");
    expect(ask(msgs[0]!.id).state).toBe("undone");
  });
  it("the same line done twice is one thing: the ids come from the line", async () => {
    await asks.place(task("Milk"), { own: true, seed: "l1" });
    expect((await asks.place(task("Milk"), { own: true, seed: "l1" })).state).toBe("done");
    expect([msgs.length, ran.length]).toEqual([1, 1]);
    // Even with its line lost, what it makes has the same id, so the record itself cannot be made twice.
    msgs = [];
    await asks.place(task("Milk"), { own: true, seed: "l1" });
    const ids = ran.map((x) => (x.c.kind === "save" ? x.c.plan[0]!.write!.id : ""));
    expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(ids[0]).toBe(ids[1]);
  });
  it("a named option is its own yes, except for what always takes a card of its own", async () => {
    const id = await asks.choose("Which One?", [{ key: "a", label: "Milk", act: JSON.stringify(task("Milk")) }, { key: "b", label: "Roof", act: JSON.stringify(drop("Roof")) }], { seed: "c1" });
    await asks.pick(id, ask(id), "b");
    expect(ran).toEqual([]);
    expect(ask(id).state).toBe("done");
    const card = msgs.at(-1)!;
    expect(ask(card.id)).toMatchObject({ kind: "approval", state: "open", danger: true });
    const two = await asks.choose("Which One?", [{ key: "a", label: "Milk", act: JSON.stringify(task("Milk")) }], { seed: "c2" });
    await asks.pick(two, ask(two), "a");
    expect(ran.map((r) => r.how)).toEqual(["tap"]);
  });
  it("two changes from one ask become one plan, and a third joins it", async () => {
    const one = await asks.place(task("Milk"), { own: true, seed: "l1:0" });
    const plan = await asks.together("Milk, eggs and the roofer", one.state === "never" ? "" : one.id, "l1");
    const two = await asks.add(plan, { content: task("Eggs"), own: true }, "l1:1");
    const three = await asks.add(plan, { content: task("Roofer"), own: false }, "l1:2");
    expect([two.state, three.state]).toEqual(["done", "open"]);
    expect(jobsOf(msgs, plan).map((j) => j.ask.state)).toEqual(["done", "done", "open"]);
    expect(msgs.find((m) => m.id === plan)!.data.provenance!.plan).toEqual({ title: "Milk, eggs and the roofer", n: 3 });
    // One that waits on the card is held, and goes by itself when he says yes.
    const four = await asks.add(plan, { content: task("Pay"), own: true, after: 2 }, "l1:3");
    expect(four).toMatchObject({ state: "open", lines: ["Waits for Step 3", "Add Task?"] });
    const card = jobsOf(msgs, plan)[2]!;
    await asks.yes(card.id, card.ask);
    expect(jobsOf(msgs, plan).map((j) => j.ask.state)).toEqual(["done", "done", "done", "done"]);
  });
  it("a paste, a guess or somebody else's idea is a card at every setting", async () => {
    const r = await asks.place(task("Milk"), { own: false, seed: "l1" });
    expect(r.state).toBe("open");
    expect(ran).toHaveLength(0);
  });
  it.each([["a delete", drop("a")], ["a bill", bill("Rent")]])("%s is a card with every setting at free", async (_n, c) => {
    expect((await asks.place(c, { own: true, seed: "l1" })).state).toBe("open");
    expect(ran).toHaveLength(0);
  });
  it("an event he typed follows his setting: Ask Me is a card, and Never is not done and says where to change it", async () => {
    power.eventAdd = "ask";
    expect((await asks.place(event("Dinner"), { own: true, seed: "l1" })).state).toBe("open");
    power.eventAdd = "never";
    expect(await asks.place(event("Lunch"), { own: true, seed: "l2" })).toMatchObject({ state: "never", text: expect.stringContaining("Change It in AI Permissions") });
    expect(ran).toHaveLength(0);
    // What he tells it to keep is kept, whatever those two say, and for every account.
    expect((await asks.place(task("Milk"), { own: true, seed: "l3" })).state).toBe("done");
  });
});

describe("one card, answered in place", () => {
  it("yes: the card becomes its receipt, the same line, and it is done once", async () => {
    const r = await asks.place(drop("Old"), { own: true, seed: "l1" });
    const id = (r as { id: string }).id, shown = ask(id);
    await Promise.all([asks.yes(id, shown), asks.yes(id, shown)]);
    expect(msgs).toHaveLength(1);
    expect(textOf(id)).toBe("Did Old");
    expect(ran.map((x) => x.how)).toEqual(["tap"]);
    await asks.yes(id, shown);
    expect(ran).toHaveLength(1);
    expect(done).toEqual([{ id, byTap: true }]);
  });
  it("a tap that lands on the card that took the last one's place is the end of the last tap, and does nothing", () => {
    expect(asks.tap()).toBe(true);
    now += THUMB_MS - 1;
    expect(asks.tap()).toBe(false);
    now += 1;
    expect(asks.tap()).toBe(true);
    // He has said something since: what he taps now is what he sees now.
    asks.said();
    expect(asks.tap()).toBe(true);
    asks.opened();
    expect(asks.tap()).toBe(false);
  });
  it("no: nothing is done and the line says so", async () => {
    const id = (await asks.place(drop("Old"), { own: true, seed: "l1" }) as { id: string }).id;
    await asks.no(id, ask(id));
    expect(textOf(id)).toBe("Left it alone · Nothing was deleted");
    expect(ran).toHaveLength(0);
  });
  // "Cancel dinner and put the dog at the vet then instead": the one he told it to take off, in the same breath, was called a clash with what takes its place.
  it("what he is taking off in the same breath is not in the way, and anything else still is", async () => {
    const off = (id: string, title: string): ProposalContent => ({ kind: "cancel_events", verb: "cancel", events: [{ id, was: { title, date: day, start: "18:00", end: "19:00" } }] });
    const vet: ProposalContent = { kind: "save", plan: [{ kind: "event", title: "Vet", result: { kind: "event", title: "Vet", date: day, start: "18:00", end: "19:00" } }] };
    const jobs = (c: ProposalContent): PlanJob[] => [{ content: c, own: true }, { content: vet, own: true }], vetSaid = () => msgs.find((m) => { const a = askOf(m); return !!a?.act && actOf(a.act)?.kind === "save"; })!.data.text;
    await asks.plan({ title: "Two things", n: 2 }, "2 Steps", jobs(off("ev1", "Dinner with Marco")), "l1");
    expect(vetSaid()).toBe("Did Vet");
    msgs = [];
    await asks.plan({ title: "Two things", n: 2 }, "2 Steps", jobs(off("ev2", "Gym")), "l2");
    expect(vetSaid()).toBe("Did Vet\nOverlaps Dinner with Marco at 6:00 PM");
  });
  it("it says what it runs into before the tap, and works it out again when the time is changed on the card", async () => {
    power.eventMove = "ask";
    const id = (await asks.place(move("18:00"), { own: true, seed: "l1" }) as { id: string }).id;
    expect(ask(id).clash?.[0]).toContain("Dinner with Marco");
    await asks.edit(id, ask(id), "start", "14:00");
    expect(ask(id).clash).toBeUndefined();
    expect(ask(id).lines?.join(" ")).toContain("2:00 PM");
    const c = actOf(ask(id).act);
    await asks.yes(id, ask(id));
    // The version he changed is the one that runs.
    expect(ran[0]!.c).toEqual(c);
    expect((ran[0]!.c as { to: { start: string } }).to.start).toBe("14:00");
  });
  it("a tap on the card as it was before he changed it does nothing", async () => {
    power.eventMove = "ask";
    const id = (await asks.place(move("18:00"), { own: true, seed: "l1" }) as { id: string }).id, before = ask(id);
    now += 1000;
    await asks.edit(id, before, "start", "14:00");
    await asks.yes(id, before);
    expect(ran).toHaveLength(0);
  });
  it("a card past its five minutes is drawn again and not acted on", async () => {
    const id = (await asks.place(drop("Old"), { own: true, seed: "l1" }) as { id: string }).id, shown = ask(id);
    now += CARD_MS + 1;
    await asks.yes(id, shown);
    expect(ran).toHaveLength(0);
    expect(ask(id)).toMatchObject({ state: "open", at: now });
    await asks.yes(id, ask(id));
    expect(ran).toHaveLength(1);
  });
  it("one answered on his other device is not answered again here", async () => {
    const id = (await asks.place(drop("Old"), { own: true, seed: "l1" }) as { id: string }).id, shown = ask(id), m = msgs[0]!;
    server.set(id, { ...m, data: { ...m.data, text: "Did Old", provenance: { kind: "action", ask: { ...shown, state: "done", at: now + 5 } } } });
    await asks.yes(id, shown);
    expect(ran).toHaveLength(0);
  });
  it("one that failed keeps its words, and trying again does only that", async () => {
    fail.add("Milk");
    const id = (await asks.place(task("Milk"), { own: true, seed: "l1" }) as { id: string }).id;
    expect(textOf(id)).toBe("Milk\nCouldn't Save · Check Your Connection");
    expect(ask(id).state).toBe("failed");
    fail.clear();
    await asks.retry(id, ask(id));
    expect(textOf(id)).toBe("Did Milk");
    expect(msgs).toHaveLength(1);
  });
});

describe("a choice and a question", () => {
  it("an option that is a change is made as its label says; one that is words is handed back to be answered", async () => {
    const id = await asks.choose("Which One?", [{ key: "a", label: "Just This One", act: JSON.stringify(move("14:00")) }, { key: "b", label: "Say More", say: "the gym one" }], { seed: "l1" });
    expect(await asks.pick(id, ask(id), "a")).toBeNull();
    expect(textOf(id)).toBe("Did 14:00");
    const two = await asks.choose("Which One?", [{ key: "b", label: "Say More", say: "the gym one" }], { seed: "l2" });
    expect(await asks.pick(two, ask(two), "b")).toEqual({ say: "the gym one" });
    expect(textOf(two)).toBe("Which One?\nSay More");
  });
});

describe("which card is open", () => {
  const open = (tapped: string | null = null, last: { at: number; kind: "approval" | "question" } | null = null) => whichOpen(msgs, tapped, last, now);
  it("one at a time: the newest since he last spoke; the older ones fold and stay his to open", async () => {
    say("delete old");
    const a = (await asks.place(drop("Old"), { own: true, seed: "l1" }) as { id: string }).id;
    expect(open()).toBe(a);
    const b = (await asks.place(drop("Other"), { own: true, seed: "l2" }) as { id: string }).id;
    expect(open()).toBe(b);
    expect(open(a)).toBe(a);
    say("what time is it");
    expect(open()).toBeNull();
    expect(open(b)).toBe(b);
    expect(ask(a).state).toBe("open");
  });
  it("after he answers an approval the next approval waits for his tap; a question may follow", async () => {
    say("two things");
    const a = (await asks.place(drop("Old"), { own: true, seed: "l1" }) as { id: string }).id;
    await asks.place(drop("Other"), { own: true, seed: "l2" });
    now += 5;
    expect(open(null, { at: now, kind: "approval" })).toBeNull();
    const q = await asks.question("What Time?", "Coffee with Sam Friday", { seed: "l3" });
    expect(open(null, { at: now - 1, kind: "approval" })).toBe(q);
    expect(a).not.toBe(q);
  });
  it("a card that has run past its time is a row until he taps it", async () => {
    say("delete old");
    await asks.place(drop("Old"), { own: true, seed: "l1" });
    now += CARD_MS + 1;
    expect(open()).toBeNull();
  });
});

describe("several jobs in one ask", () => {
  const jobs: PlanJob[] = [{ content: move("14:00"), own: true }, { content: task("Tell Kim"), own: true, after: 0 }, { content: task("Milk"), own: true }];
  const states = (plan: string) => jobsOf(msgs, plan).map((j) => j.ask.state);
  it("they are done in order, each with its own receipt", async () => {
    const id = await asks.plan({ title: "Three things", n: 3 }, "3 Steps", jobs, "l1");
    expect(ran.map((x) => label(x.c))).toEqual(["14:00", "Tell Kim", "Milk"]);
    expect(states(id)).toEqual(["done", "done", "done"]);
    expect(jobsOf(msgs, id).map((j) => textOf(j.id))).toEqual(["Did 14:00", "Did Tell Kim", "Did Milk"]);
  });
  it("one that waits for his yes holds only what depends on it", async () => {
    power.eventMove = "ask";
    const id = await asks.plan({ title: "Three things", n: 3 }, "3 Steps", jobs, "l1");
    expect(states(id)).toEqual(["open", "queued", "done"]);
    const first = jobsOf(msgs, id)[0]!;
    await asks.yes(first.id, first.ask);
    expect(states(id)).toEqual(["done", "done", "done"]);
    expect(ran.map((x) => label(x.c))).toEqual(["Milk", "14:00", "Tell Kim"]);
  });
  it("one that fails does not sink the rest; what depends on it is blocked, says so, and is never done anyway", async () => {
    fail.add("14:00");
    const id = await asks.plan({ title: "Three things", n: 3 }, "3 Steps", jobs, "l1");
    expect(states(id)).toEqual(["failed", "blocked", "done"]);
    expect(textOf(jobsOf(msgs, id)[1]!.id)).toBe("Tell Kim · Not Done\nWaits on Step 1 · Gym");
    expect(ran.map((x) => label(x.c))).toEqual(["Milk"]);
    // Trying again does the one that failed, and then what was waiting on it. The finished one is not touched.
    fail.clear();
    const first = jobsOf(msgs, id)[0]!;
    await asks.retry(first.id, first.ask);
    expect(states(id)).toEqual(["done", "done", "done"]);
    expect(ran.map((x) => label(x.c))).toEqual(["Milk", "14:00", "Tell Kim"]);
  });
  it("one he says no to blocks what depends on it", async () => {
    power.eventMove = "ask";
    const id = await asks.plan({ title: "Three things", n: 3 }, "3 Steps", jobs, "l1");
    const first = jobsOf(msgs, id)[0]!;
    await asks.no(first.id, first.ask);
    expect(states(id)).toEqual(["declined", "blocked", "done"]);
    expect(ran.map((x) => label(x.c))).toEqual(["Milk"]);
  });
  it("the app closing in the middle loses nothing: it goes on from where each job stands, and makes nothing twice", async () => {
    const id = await asks.plan({ title: "Three things", n: 3 }, "3 Steps", jobs, "l1");
    const second = jobsOf(msgs, id)[1]!, ids = ran.map((x) => (x.c.kind === "save" ? x.c.plan[0]!.write!.id : ""));
    msgs = msgs.map((m) => (m.id === second.id ? { ...m, data: { ...m.data, provenance: { kind: "records", ask: { ...second.ask, state: "running" as const } } } } : m));
    ran = [];
    now += CUT_OFF_MS + 1;
    await asks.resume(msgs);
    expect(states(id)).toEqual(["done", "done", "done"]);
    expect(ran.map((x) => (x.c.kind === "save" ? x.c.plan[0]!.write!.id : ""))).toEqual([ids[1]]);
  });
  it("a card he had said yes to is put back up, never done by itself", async () => {
    const id = (await asks.place(drop("Old"), { own: true, seed: "l1" }) as { id: string }).id;
    msgs = msgs.map((m) => ({ ...m, data: { ...m.data, provenance: { kind: "records", ask: { ...ask(id), state: "running" as const } } } }));
    now += CUT_OFF_MS + 1;
    await asks.resume(msgs);
    expect(ran).toHaveLength(0);
    expect(ask(id).state).toBe("open");
  });
});

describe("the words he answered a card with, changed", () => {
  const up = async (): Promise<string> => { const r = await asks.place(drop("Call the plumber"), { own: true, seed: "d1" }); return (r as { id: string }).id; };
  it("a yes is taken back, and the card asks again as it did", async () => {
    const id = await up(), was = ask(id);
    now += THUMB_MS + 1;
    await asks.yes(id, saidBy(was, "u9"));
    expect(ask(id)).toMatchObject({ state: "done", said: { line: "u9" } });
    expect(await asks.reopen(id)).toBe(true);
    expect(undone).toHaveLength(1);
    expect(ask(id)).toEqual({ ...was, at: now });
  });
  it("a no has nothing to take back, and asks again", async () => {
    const id = await up(), was = ask(id);
    now += THUMB_MS + 1;
    await asks.no(id, saidBy(was, "u9"));
    expect(await asks.reopen(id)).toBe(true);
    expect(undone).toEqual([]);
    expect(ask(id)).toMatchObject({ state: "open", title: was.title, act: was.act });
  });
  it("one of two answers, and it asks with both again", async () => {
    const id = await asks.choose("Which Jesse?", [{ key: "a", label: "Jesse Reed", say: "reed" }, { key: "b", label: "Jesse Miller", say: "miller" }], { seed: "c1" }), was = ask(id);
    expect(await asks.pick(id, saidBy(was, "u9"), "a")).toEqual({ say: "reed" });
    expect(await asks.reopen(id)).toBe(true);
    expect(ask(id)).toMatchObject({ state: "open", options: was.options });
  });
  it("a tap is no line of his, and an answer one of his agents has is theirs", async () => {
    const id = await up();
    now += THUMB_MS + 1;
    await asks.yes(id, ask(id));
    expect(await asks.reopen(id)).toBe(false);
    const q = await asks.choose("Which Field?", [{ key: "a", label: "Main" }], { seed: "q1" });
    msgs = msgs.map((m) => (m.id === q ? { ...m, data: { ...m.data, provenance: { kind: "records", ask: { ...askOf(m)!, by: "Alfred" } } } } : m));
    await asks.pick(q, saidBy(ask(q), "u9"), "a");
    expect(await asks.reopen(q)).toBe(false);
  });
});
