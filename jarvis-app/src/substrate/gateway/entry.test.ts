import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type GatewayRequest, type RpcResult } from "./handler";
import type { VisitRow, Visits } from "./entry";
import { ACTION_OF, AGENT_METHODS, LIMITS, type AgentMethod } from "./protocol";
import { handleMcpRequest, intakeLead } from "./mcp";
import { sha256Hex } from "../canonical";

// COMING IN (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and idle or due
// items, and surfaces what matters"). Whatever an assistant calls first, the answer leads with it: once a visit, never doubled, never in the way.

const OWNER = "00000000-0000-0000-0000-00000000000a";
const CONN = "60000000-0000-0000-0000-00000000000b";
const TOKEN = "jarvis_agent_" + "e".repeat(43);
const WORK = "10000000-0000-4000-8000-000000000001";
const MIN = 60_000;

/** The one row a connection has, as the database keeps it: written only over what was read. */
function row() {
  const kept = new Map<string, VisitRow>();
  let tick = 0;
  const did: string[] = [];
  const visits = (here = new Map<string, number>()): Visits => ({
    here,
    read: async (_o, c) => { did.push("read"); const r = kept.get(c); return r ? { seats: { ...r.seats }, updated_at: r.updated_at } : null; },
    write: async (_o, c, seats, was) => {
      did.push("write");
      if ((kept.get(c)?.updated_at ?? null) !== (was?.updated_at ?? null)) return "beaten";
      kept.set(c, { seats: { ...seats }, updated_at: `t${++tick}` });
      return "written";
    },
  });
  return { kept, did, visits };
}
const SHORT = { short: true, first: [{ key: "task:1", rev: "r1", title: "Renew Passport", why: "Late 9 Days", when: "Due 2029-12-24" }], piles: [], counts: { now: 0, late_and_due: 1, idle: 0, waiting_on_him: 0 }, raised: [], yours: [], how: [] };

function rig(over: Partial<GatewayDeps> = {}, answers: Record<string, unknown> = {}, fail: string[] = []) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const clock = { ms: Date.parse("2030-01-02T15:00:00Z") };
  const store = row();
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Dot" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      if (fail.includes(fn)) return { data: null, error: { code: "57014" } };
      if (fn in answers) return { data: answers[fn], error: null };
      if (fn === "continuity_room_deliver") return { data: { messages: [] }, error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex, correlationId: () => "corr-1", now: () => new Date(clock.ms),
    // A wait looks once a second on this clock; the intake's own limit never runs out unless a test says so.
    sleep: (ms) => (ms === LIMITS.entryMs ? new Promise(() => undefined) : ((clock.ms += ms), Promise.resolve())),
    intake: (rows) => ({ whole: true, rows }), intakeEntry: () => SHORT, visits: store.visits(), ...over,
  };
  return { deps, calls, clock, store };
}
const post = (method: string, params?: unknown, over: Partial<GatewayRequest> = {}): GatewayRequest => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }), ...over });
const body = (o: { body: unknown }) => o.body as Record<string, unknown>;
const led = async (deps: GatewayDeps, method: string, params?: unknown, over?: Partial<GatewayRequest>) => "intake" in body(await handleAgentRequest(post(method, params, over), deps));

/** One good call of each method that an assistant could come in with. */
const FIRST_CALL: Partial<Record<AgentMethod, unknown>> = {
  capabilities: {}, inbox: {}, resume: { work_id: WORK }, "rules.resolve": {}, board: {}, "room.post": { body: "On it." }, "room.read": {}, "room.wait": {}, "request.status": { request_id: WORK },
  ask: { question: { work_item_id: WORK, question: "Which one?", decision_maker: "dave", alternatives: [{ key: "a", label: "A" }], recommendation: "A", delay_cost: "A day" } }, answer: { question_id: WORK, answer_key: "a" },
  claim: { work_id: WORK, expected_version: 1 }, release: { work_id: WORK, version: 1 }, "request.withdraw": { request_id: WORK }, preflight: { operation: "task.create" },
};

describe("whatever an assistant calls first, the answer leads with what matters", () => {
  for (const [method, params] of Object.entries(FIRST_CALL)) {
    it(`${method}: once, ahead of what it asked for, and not again on the next call`, async () => {
      const { deps } = rig();
      const first = await handleAgentRequest(post(method, params), deps);
      expect(first.status, JSON.stringify(first.body)).toBeLessThan(300);
      expect(Object.keys(body(first))[0]).toBe("intake");
      expect(body(first).intake).toEqual(SHORT);
      expect(Object.keys(body(first)).length).toBeGreaterThan(1);
      expect(await led(deps, method, params)).toBe(false);
      expect(await led(deps, "board")).toBe(false);
    });
  }
  it("the Room's own message still comes first: somebody spoke", async () => {
    const { deps } = rig({}, { continuity_room_deliver: { messages: [{ id: "m1", from: "Dave", body: "Hi", at: "2030-01-02T14:59:00Z" }] } });
    expect(Object.keys(body(await handleAgentRequest(post("board"), deps))).slice(0, 2)).toEqual(["room", "intake"]);
  });
  it("an hour on it is a new visit; at fifty nine minutes it is not", async () => {
    const { deps, clock } = rig();
    expect(await led(deps, "board")).toBe(true);
    clock.ms += 59 * MIN;
    expect(await led(deps, "board")).toBe(false);
    clock.ms += 2 * MIN;
    expect(await led(deps, "board")).toBe(true);
  });
  it("another server that never saw this assistant asks the row, and does not say it again", async () => {
    const { deps, store } = rig();
    expect(await led(deps, "board")).toBe(true);
    expect(await led({ ...deps, visits: store.visits(new Map()) }, "board")).toBe(false);
  });
  it("two runtimes on one connection each come in; one that checks in without its seat is not handed it twice", async () => {
    const { deps } = rig();
    expect(await led(deps, "room.read", { seat: "P1" })).toBe(true);
    expect(await led(deps, "room.read", { seat: "Duet" })).toBe(true);
    expect(await led(deps, "room.read", { seat: "P1" })).toBe(false);
    const one = rig();
    await handleAgentRequest(post("checkin", {}), one.deps);
    expect(await led(one.deps, "room.wait", { seat: "main" })).toBe(false);
  });
  it("two calls side by side are one coming in, on one server and on two", async () => {
    const same = rig();
    expect((await Promise.all([led(same.deps, "board"), led(same.deps, "inbox")])).filter(Boolean)).toHaveLength(1);
    const { deps, store } = rig();
    const two = await Promise.all([led(deps, "board"), led({ ...deps, visits: store.visits(new Map()) }, "inbox")]);
    expect(two.filter(Boolean)).toHaveLength(1);
  });
  it("in the middle of a visit it asks the database nothing more", async () => {
    const { deps, calls, store } = rig();
    await handleAgentRequest(post("board"), deps);
    calls.length = 0; store.did.length = 0;
    await handleAgentRequest(post("board"), deps);
    expect(store.did).toEqual([]);
    expect(calls.map((c) => c.fn)).not.toContain("intake_rows");
  });
});

describe("a held wait", () => {
  it("answers at once with it, with the cursor and any message it is owed, and the next one holds", async () => {
    const { deps, clock, calls } = rig();
    const since = new Date(clock.ms).toISOString(), began = clock.ms, out = await handleAgentRequest(post("room.wait", { wait_seconds: 20, since }), deps);
    expect(clock.ms - began).toBeLessThan(1500);
    expect(body(out)).toMatchObject({ intake: SHORT, rang: false, cursor: since });
    calls.length = 0;
    const held = clock.ms;
    expect(body(await handleAgentRequest(post("room.wait", { wait_seconds: 20 }), deps))).not.toHaveProperty("intake");
    expect(clock.ms - held).toBeGreaterThan(15_000);
    expect(calls.map((c) => c.fn)).not.toContain("intake_rows");
  });
});

describe("what never leads with it", () => {
  it("an acknowledgement, a wake, a revoke, an app's feed, and what hands it over or answers it itself", async () => {
    const quiet: [string, unknown][] = [["room.ack", { ids: [WORK] }], ["wake.open", { wake: "a".repeat(32) }], ["connection.revoke", {}], ["intake.section", { lines: ["x"] }], ["intake.answer", { key: `task:${WORK}`, rev: "r", disposition: "raised" }]];
    for (const [m, params] of quiet) { const { deps, store } = rig(); expect(await led(deps, m, params), m).toBe(false); expect(store.kept.size, m).toBe(0); }
    // Every method is either led or named above it, and the ones that hand it over do it whole.
    expect(ACTION_OF["intake.undo"]).toBe("read");
    for (const m of ["checkin", "intake"]) { const { deps } = rig(); expect(body(await handleAgentRequest(post(m, {}), deps)).intake).toMatchObject({ whole: true }); expect(await led(deps, "board")).toBe(false); }
  });
  it("a refusal is not a visit: the call after it leads", async () => {
    const { deps } = rig({}, { work_board: { error: "NOT_FOUND" }, continuity_board: { error: "NOT_FOUND" } });
    const no = await handleAgentRequest(post("board"), deps);
    expect(no.status).toBeGreaterThanOrEqual(400);
    expect(body(no)).not.toHaveProperty("intake");
    expect(await led(deps, "inbox")).toBe(true);
  });
  it("the door's own looks carry none of it, and do not use it up", async () => {
    const { deps, store } = rig();
    expect(await led(deps, "room.wait", { wait_seconds: 0 }, { quietEntry: true })).toBe(false);
    expect(await led(deps, "capabilities", {}, { quietRoom: true })).toBe(false);
    expect(store.kept.size).toBe(0);
    expect(await led(deps, "board")).toBe(true);
  });
  it("a deploy with nowhere to keep a visit answers exactly as it did", async () => {
    const { deps, calls } = rig({ visits: undefined });
    expect(await led(deps, "board")).toBe(false);
    expect(calls.map((c) => c.fn)).not.toContain("intake_rows");
  });
});

describe("coming in again", () => {
  it("a new connection, or a session just woken, is a coming in; within ten minutes of the last it is not", async () => {
    const { deps, clock, store } = rig();
    expect(await led(deps, "board")).toBe(true);
    clock.ms += 5 * MIN;
    await handleAgentRequest(post("capabilities", {}, { quietRoom: true, connecting: true }), deps);
    expect(await led(deps, "board")).toBe(false);
    clock.ms += 10 * MIN;
    expect(await led(deps, "board")).toBe(false);
    await handleAgentRequest(post("capabilities", {}, { quietRoom: true, connecting: true }), { ...deps, visits: store.visits(new Map()) });
    expect(await led(deps, "board")).toBe(true);
    clock.ms += 20 * MIN;
    await handleAgentRequest(post("wake.open", { wake: "b".repeat(32) }), deps);
    expect(await led(deps, "board")).toBe(true);
  });
  it("the row keeps the seats of a day, twenty at most, and nothing else", async () => {
    const { deps, clock, store } = rig();
    await handleAgentRequest(post("room.read", { seat: "yesterday" }), deps);
    clock.ms += 25 * 60 * MIN;
    for (let i = 0; i < 23; i++) { await handleAgentRequest(post("room.read", { seat: `s${i}` }), deps); clock.ms += 1000; }
    const kept = store.kept.get(CONN)!.seats;
    expect(Object.keys(kept)).toHaveLength(LIMITS.entrySeats);
    expect(kept).not.toHaveProperty("yesterday");
    expect(Object.values(kept).every((v) => !Number.isNaN(Date.parse(v)))).toBe(true);
  });
});

describe("what goes wrong is said, and never in the way", () => {
  it("his day could not be read: said once, the call stands, no visit is kept, and it is not tried again for a minute", async () => {
    const { deps, clock, store, calls } = rig({}, {}, ["intake_rows"]);
    const out = await handleAgentRequest(post("board"), deps);
    expect(out.status).toBe(200);
    expect(body(out).intake).toMatchObject({ state: "unavailable", reason: expect.stringMatching(/not the same as nothing/) });
    expect(store.kept.size).toBe(0);
    calls.length = 0;
    expect(await led(deps, "board")).toBe(false);
    expect(calls.map((c) => c.fn)).not.toContain("intake_rows");
    clock.ms += LIMITS.entryRetryMs;
    expect(await led(deps, "board")).toBe(true);
  });
  it("a reading that takes too long is left behind at its limit", async () => {
    const never: GatewayDeps["rpc"] = async (fn, args) => (fn === "intake_rows" ? new Promise(() => undefined) : rig().deps.rpc(fn, args));
    const waited: number[] = [], { deps } = rig({ rpc: never, sleep: (ms) => { waited.push(ms); return Promise.resolve(); } });
    expect(body(await handleAgentRequest(post("board"), deps)).intake).toMatchObject({ state: "unavailable", reason: expect.stringMatching(/took too long/) });
    expect(waited).toEqual([LIMITS.entryMs]);
  });
  it("his switch is off: said once a visit, with where he turns it on", async () => {
    const { deps } = rig({ intakeEntry: () => ({ state: "off", reason: "Dave has not let this assistant see his day." }) });
    expect(body(await handleAgentRequest(post("board"), deps)).intake).toMatchObject({ state: "off" });
    expect(await led(deps, "board")).toBe(false);
  });
  it("with no row to be had, this server remembers; with one that cannot be written, too; and a store that throws stops nothing", async () => {
    for (const bad of [{ read: async () => undefined }, { write: async () => "failed" as const }, { read: async () => { throw new Error("down"); } }, { write: async () => { throw new Error("down"); } }]) {
      const { deps, store } = rig();
      const d = { ...deps, visits: { ...store.visits(), ...bad } };
      expect(await led(d, "board")).toBe(true);
      expect(await led(d, "board")).toBe(false);
      expect((await handleAgentRequest(post("checkin", {}), d)).status).toBe(200);
    }
  });
  it("beaten to the row by another seat it still leads; beaten by itself on another server it does not", async () => {
    const { deps, store, clock } = rig(), stamp = new Date(clock.ms).toISOString();
    for (const [seat, leads] of [["other", true], ["mine", false]] as const) {
      let first = true;
      const v = store.visits(new Map());
      const racing: Visits = { ...v, write: async (o, c, s, was) => { if (first) { first = false; store.kept.set(c, { seats: { [seat]: stamp }, updated_at: "raced" }); return "beaten"; } return v.write(o, c, s, was); } };
      store.kept.clear();
      expect(await led({ ...deps, visits: racing }, "room.read", { seat: "mine" }), seat).toBe(leads);
      expect(Object.keys(store.kept.get(CONN)!.seats).sort()).toEqual(leads ? ["mine", "other"] : ["mine"]);
    }
  });
  it("Never for reading is said as his switch being off, and what the assistant asked for still comes", async () => {
    const { deps } = rig({ intakeEntry: () => ({ state: "off", reason: "Reading is set to Never for this assistant." }) });
    expect(body(await handleAgentRequest(post("room.post", { body: "Hi" }), deps))).toMatchObject({ intake: { state: "off" }, ok: true });
  });
});

describe("at the connector door", () => {
  const rpc = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, origin: "https://app.example", bodyText: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params === undefined ? {} : { params }) }) });
  const said = async (deps: GatewayDeps, name: string, args: unknown = {}) => (body(await handleMcpRequest(rpc("tools/call", { name, arguments: args }), deps)).result as { content: { text: string }[] }).content.map((c) => c.text);
  it("connecting makes the next tool call the coming in, and it is read before what was asked for", async () => {
    const { deps, clock } = rig();
    expect(await said(deps, "board")).toHaveLength(2);
    clock.ms += 15 * MIN;
    expect(await said(deps, "board")).toHaveLength(1);
    await handleMcpRequest(rpc("initialize", {}), deps);
    const [lead, json] = await said(deps, "board");
    expect(lead).toBe("What matters to Dave right now, read for you:\n1) Late 9 Days: Renew Passport (Due 2029-12-24)");
    expect(JSON.parse(json!).intake.first[0]).toMatchObject({ key: "task:1", rev: "r1" });
  });
  it("the platform's own polls carry none of it", async () => {
    const { deps, store } = rig();
    await handleMcpRequest(rpc("events/poll", { subscriptions: [{ name: "room.message" }] }), deps);
    expect(store.kept.size).toBe(0);
    expect((await said(deps, "board")).length).toBe(2);
  });
  it("says each thing as it is: piles, what could not be read, what became of what was raised, a clear day, a closed one", () => {
    const say = (i: unknown) => intakeLead({ intake: i });
    expect(say({ first: [], piles: [{ say: "9 Old Reminders", names: ["A", "B"], count: 9 }], counts: { now: "His time zone is not known yet.", idle: 9 }, raised: [{ said: "Taxes", now: "With him." }, { said: "7 reminders you raised", now: "With him.", count: 7 }] }))
      .toBe("What matters to Dave right now, read for you:\n9 Old Reminders: A, B and 7 more\nNot read: His time zone is not known yet.\nYou raised Taxes: With him.\n7 reminders you raised: With him.");
    expect(say({ first: [], piles: [], blocks: { now: { state: "ok" }, idle: { state: "ok" } } })).toBe("Nothing of Dave's is open right now that you have not answered.");
    expect(say({ first: [], piles: [], blocks: { now: { state: "unavailable", reason: "No zone." } } })).toBe("What matters to Dave right now could not all be read:\nNot read: No zone.");
    expect(say({ state: "off", reason: "He turns it on." })).toBe("What matters to Dave right now is not open to you: He turns it on.");
    expect(say({ state: "unavailable", reason: "Slow." })).toBe("What matters to Dave right now is not known: Slow.");
    expect(intakeLead({ ok: true })).toBeNull();
    expect(intakeLead(null)).toBeNull();
  });
});

it("every method is one an assistant can come in with, or is named as one that never leads", () => {
  // A new method is decided here: it leads unless it is on the handler's list.
  const never = ["checkin", "intake", "intake.answer", "intake.undo", "intake.section", "room.ack", "wake.open", "connection.revoke", "record.push"];
  expect(AGENT_METHODS.filter((m) => never.includes(m)).sort()).toEqual([...never].sort());
});
