// @vitest-environment jsdom
// ASTRA'S ITEM 05 ("See failures before Dave does"): every send leaves a trail of times and codes under its own id, a trail cannot carry a
// word of his, a hung send names the step that never happened, and the report to the server is small, quiet and never said twice in a row.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RpcClient } from "../hub/hubClient";
import { TRY_MS, GIVE_UP_MS, forgetOutbox, openOutbox, outbox, post, take } from "./outbox";
import { forgetSaying, saidIt, savedIt, sayNext, setSaying } from "./saying";
import { FLUSH_MS, KEEP, SETTLE_MS, STUCK_MS, code, forgetTrace, liveClosed, liveDown, liveUp, mark, missingStep, modelTook, openTrace, serverId, stuckNow,
  summary, traces, wire, type Trace } from "./trace";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const of = (id: string) => traces().find((t) => t.id === id)!;
/** A server that takes the report, and says what it was sent. */
function server(answer: () => { data: unknown; error: unknown } | "hang" = () => ({ data: { taken: 1, refused: [] }, error: null })) {
  const puts: Record<string, unknown>[][] = [];
  const client: RpcClient = { rpc: (fn, args) => {
    if (fn !== "send_trace_put") return Promise.resolve({ data: null, error: null });
    puts.push((args as { p_rows: Record<string, unknown>[] }).p_rows);
    const a = answer();
    return a === "hang" ? new Promise(() => {}) : Promise.resolve(a);
  } };
  return { client, puts };
}

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); forgetTrace(); forgetOutbox(); forgetSaying(); });
afterEach(() => { forgetTrace(); forgetOutbox(); forgetSaying(); vi.useRealTimers(); });

describe("a trail", () => {
  it("is the steps of one send, as milliseconds from the tap", async () => {
    mark(ID(1), "tap", { kind: "room" });
    await run(4); mark(ID(1), "local");
    await run(6); mark(ID(1), "shown");
    await run(10); mark(ID(1), "try");
    await run(180); mark(ID(1), "server", { msg: serverId(ID(99))! });
    await run(300); mark(ID(1), "drawn");
    expect(of(ID(1))).toMatchObject({ kind: "room", steps: { tap: 0, local: 4, shown: 10, try: 20, server: 200, drawn: 500 }, tries: 1, msg: ID(99), local: 4, network: 180 });
  });

  it("keeps local, network and model time apart", async () => {
    mark(ID(2), "tap", { kind: "chat" });
    await run(3); mark(ID(2), "local");
    await run(7); mark(ID(2), "try");
    await run(90); mark(ID(2), "server");
    modelTook(ID(2), 2400);
    expect(of(ID(2))).toMatchObject({ local: 3, network: 90, model: 2400 });
  });

  it("counts every try, keeps the last failure's code, and a later save does not erase that it failed", async () => {
    mark(ID(3), "tap", { kind: "room" }); mark(ID(3), "local");
    mark(ID(3), "try"); await run(TRY_MS); mark(ID(3), "try"); await run(TRY_MS);
    mark(ID(3), "failed", { reason: code("UNAVAILABLE") });
    expect(of(ID(3))).toMatchObject({ tries: 2, reason: "UNAVAILABLE", steps: { failed: 2 * TRY_MS } });
    expect(missingStep(of(ID(3)))).toBe("server");
    mark(ID(3), "try"); await run(50); mark(ID(3), "server");
    expect(of(ID(3))).toMatchObject({ tries: 3, reason: "UNAVAILABLE", network: 50 });
    expect(missingStep(of(ID(3)))).toBeNull();
  });

  it("names the step that never happened", () => {
    const t = (steps: Trace["steps"], kind: Trace["kind"] = "room"): Trace => ({ id: ID(4), kind, at: 0, steps, tries: 0, rev: 1, sent: 0 });
    expect([missingStep(t({ tap: 0 })), missingStep(t({ tap: 0, local: 2 })), missingStep(t({ tap: 0, local: 2, try: 3 })), missingStep(t({ tap: 0, failed: 0 }, "live"))])
      .toEqual(["local", "try", "server", "subscribe"]);
  });

  it("a step for a send that was never tapped is dropped, and a second tap changes nothing", async () => {
    mark(ID(5), "server");
    expect(traces()).toHaveLength(0);
    mark(ID(5), "tap", { kind: "chat" }); await run(40); mark(ID(5), "tap", { kind: "room" });
    expect(of(ID(5))).toMatchObject({ kind: "chat", steps: { tap: 0 } });
  });
});

describe("a trail cannot carry a word of his", () => {
  const SECRET = "Call the bank about the Foundation loan";
  it("a reason is a code or it is OTHER", () => {
    expect([code("UNAVAILABLE"), code("PGRST202"), code(SECRET), code("The file Budget.pdf is too large"), code(""), code(undefined), code({ text: SECRET }), code("X".repeat(41))])
      .toEqual(["UNAVAILABLE", "PGRST202", "OTHER", "OTHER", "OTHER", "OTHER", "OTHER", "OTHER"]);
  });

  it("the types refuse a sentence where a reason or an id goes", () => {
    mark(ID(6), "tap", { kind: "room" });
    // @ts-expect-error a plain string is not a Code
    mark(ID(6), "failed", { reason: "he said no" });
    // @ts-expect-error a plain string is not a ServerId
    mark(ID(6), "server", { msg: "hello" });
    // @ts-expect-error there is no field for words
    mark(ID(6), "drawn", { text: SECRET });
    // @ts-expect-error a step is one of the nine
    mark(ID(6), SECRET);
    expect(serverId(SECRET)).toBeUndefined();
  });

  it("and what gets past the types is not kept: no body, no name, no free text, on the phone or on the wire", async () => {
    const s = server();
    openTrace("dave", s.client);
    mark(SECRET, "tap", { kind: "room" });
    mark("Dot", "tap", { kind: "room" });
    mark(ID(7), "tap", { kind: "room", text: SECRET, to: "Dot", body: SECRET } as never);
    mark(ID(7), "failed", { reason: SECRET as never, why: SECRET } as never);
    mark(ID(7), "server", { msg: SECRET as never });
    mark(ID(7), SECRET as never);
    expect(traces().map((t) => t.id)).toEqual([ID(7)]);
    expect(of(ID(7)).reason).toBe("OTHER");
    await run(SETTLE_MS + 10);
    const all = JSON.stringify([traces(), s.puts, { ...localStorage }]);
    expect(all).not.toMatch(/bank|Foundation|Dot|loan/i);
    expect(Object.keys(s.puts[0]![0]!).sort()).toEqual(["age", "id", "kind", "reason", "steps", "tries"]);
    for (const v of Object.values(s.puts[0]![0]!.steps as object)) expect(typeof v).toBe("number");
  });

  it("a trail tampered with on the phone is rebuilt from numbers and codes before it is used", () => {
    localStorage.setItem("haigen.trace.v1:dave", JSON.stringify([
      { id: ID(8), kind: "room", at: Date.now(), steps: { tap: 0, server: SECRET, note: 4 }, tries: 1, reason: SECRET, msg: SECRET, body: SECRET, rev: 2, sent: 0 },
      { id: SECRET, kind: "room", at: Date.now(), steps: { tap: 0 }, tries: 0, rev: 1, sent: 0 }, { id: ID(9), kind: SECRET, at: 1, steps: {} }, null, SECRET,
    ]));
    openTrace("dave", null);
    expect(traces()).toHaveLength(1);
    expect(JSON.stringify([traces(), wire(traces()[0]!, Date.now())])).not.toMatch(/bank/i);
    expect(traces()[0]).toMatchObject({ id: ID(8), steps: { tap: 0 }, reason: "OTHER" });
  });

  it("the real lists mark their sends without a word of them", async () => {
    const s = server();
    const room: RpcClient = { rpc: (fn, a) => fn === "room_post_once" ? Promise.resolve({ data: { id: ID(50), body: a!.p_body, to_connection: null, from_kind: "user", at: new Date().toISOString() }, error: null }) : s.client.rpc(fn, a) };
    openTrace("dave", room); openOutbox("dave", room, null);
    const a = post({ text: SECRET, files: [], to: null, toName: "Dot" });
    const b = sayNext("chat:dave:main", { text: SECRET });
    await run(200);
    expect(of(a)).toMatchObject({ kind: "room", tries: 1, msg: ID(50) });
    expect(Object.keys(of(a).steps)).toEqual(["tap", "local", "try", "server"]);
    take(a);
    expect(of(a).steps.drawn).toBeDefined();
    setSaying("chat:dave:main", b.id, "saving"); savedIt("chat:dave:main", b.id);
    expect(Object.keys(of(b.id).steps)).toEqual(["tap", "local", "try", "server"]);
    await run(SETTLE_MS + FLUSH_MS);
    expect(s.puts.flat().map((r) => r.id).sort()).toEqual(expect.arrayContaining([a, b.id]));
    expect(JSON.stringify([s.puts, localStorage.getItem("haigen.trace.v1:dave")])).not.toMatch(/bank|Foundation|Dot/i);
  });
});

describe("a hung send, a refused one, and one taken back", () => {
  it("a Room send that hangs: every try is marked, and only when the ten minutes are up is it failed, with the code, at the save", async () => {
    const hang: RpcClient = { rpc: (fn) => (fn === "agent_hub_overview" ? Promise.resolve({ data: { agents: [], room: [] }, error: null }) : new Promise(() => {})) };
    openOutbox("dave", hang, null);
    const id = post({ text: "A", files: [], to: null, toName: null });
    await run(TRY_MS * 3);
    expect(outbox().find((o) => o.id === id)?.state).not.toBe("failed");
    expect(of(id).tries).toBeGreaterThan(1);
    expect(of(id).reason).toBeUndefined();
    await run(GIVE_UP_MS + TRY_MS);
    expect(outbox().find((o) => o.id === id)?.state).toBe("failed");
    expect(of(id)).toMatchObject({ reason: "UNAVAILABLE" });
    expect(missingStep(of(id))).toBe("server");
    expect(summary(traces()).lastFailure).toEqual({ code: "UNAVAILABLE", step: "server" });
  });

  it("given back to him after it failed is still a failure; taken back before anything failed is not", () => {
    const a = sayNext("chat:dave:main", { text: "A" }), b = sayNext("chat:dave:main", { text: "B" });
    setSaying("chat:dave:main", a.id, "saving"); setSaying("chat:dave:main", a.id, "failed"); saidIt("chat:dave:main", a.id);
    saidIt("chat:dave:main", b.id);
    expect(of(a.id)).toMatchObject({ reason: "SAVE_REFUSED", steps: { failed: 0, gone: 0 } });
    expect(of(b.id).steps).toEqual({ tap: 0, local: 0, gone: 0 });
    expect(summary(traces())).toMatchObject({ total: 2, failed: 1, saved: 0 });
  });

  it("stuck is a minute with no save and no failure, and the trail says so itself", async () => {
    mark(ID(10), "tap", { kind: "room" }); mark(ID(10), "local");
    mark(ID(11), "tap", { kind: "room" }); mark(ID(11), "failed", { reason: code("NOT_FOUND") });
    mark(ID(12), "tap", { kind: "chat" }); mark(ID(12), "try"); mark(ID(12), "server");
    const t0 = Date.now();
    expect(stuckNow(traces(), t0 + STUCK_MS)).toEqual([]);
    expect(stuckNow(traces(), t0 + STUCK_MS + 1).map((t) => t.id)).toEqual([ID(10)]);
    await run(STUCK_MS + 100);
    expect(of(ID(10)).steps.stuck).toBeGreaterThan(STUCK_MS);
    expect([of(ID(11)).steps.stuck, of(ID(12)).steps.stuck]).toEqual([undefined, undefined]);
    expect(summary(traces())).toMatchObject({ total: 3, saved: 1, failed: 1, stuck: 1, open: 0 });
  });

  it("the summary gives the 95th percentile of the tap to the phone's write and to the save", async () => {
    for (let i = 1; i <= 20; i++) {
      mark(ID(100 + i), "tap", { kind: "chat" });
      await run(i); mark(ID(100 + i), "local"); mark(ID(100 + i), "shown"); mark(ID(100 + i), "try");
      await run(i * 10); mark(ID(100 + i), "server");
    }
    expect(summary(traces())).toMatchObject({ total: 20, saved: 20, localP95: 19, shownP95: 19, serverP95: 19 + 190, lastFailure: null });
    expect(summary([])).toMatchObject({ total: 0, localP95: null, serverP95: null });
  });
});

describe("the Room's live channel", () => {
  it("a drop is one trail until it is up again", async () => {
    liveDown("CHANNEL_ERROR"); liveDown("TIMED_OUT");
    expect(traces()).toHaveLength(1);
    expect(traces()[0]).toMatchObject({ kind: "live", reason: "CHANNEL_ERROR", steps: { tap: 0, failed: 0 } });
    await run(5_000); liveUp(); liveUp();
    expect(traces()[0]!.steps.server).toBe(5_000);
    liveDown("CLOSED"); liveClosed();
    expect(traces()[1]).toMatchObject({ kind: "live", reason: "CLOSED", steps: { gone: 0 } });
    expect(summary(traces()).total, "a drop is not a send").toBe(0);
  });

  it("a status that is not a code is OTHER, and a drop still down is said again with each report", async () => {
    const s = server();
    openTrace("dave", s.client);
    liveDown("the socket closed because of something he typed");
    expect(traces()[0]!.reason).toBe("OTHER");
    await run(SETTLE_MS + 10);
    expect(s.puts.length).toBe(1);
    await run(FLUSH_MS);
    expect(s.puts.length).toBe(2);
    expect(s.puts[1]![0]).toMatchObject({ kind: "live", steps: { tap: 0, failed: 0 } });
    liveUp();
    await run(FLUSH_MS);
    expect(s.puts[2]![0]).toMatchObject({ kind: "live", steps: { server: expect.any(Number) } });
    await run(FLUSH_MS * 4);
    expect(s.puts, "up again: nothing more to say").toHaveLength(3);
  });
});

describe("the report to the server", () => {
  it("goes a beat after the tap, with an age and never the phone's clock, and is not sent again unchanged", async () => {
    const s = server();
    openTrace("dave", s.client);
    mark(ID(20), "tap", { kind: "room" }); mark(ID(20), "local"); mark(ID(20), "try"); mark(ID(20), "server");
    await run(SETTLE_MS - 10);
    expect(s.puts).toHaveLength(0);
    await run(20);
    expect(s.puts).toEqual([[{ id: ID(20), kind: "room", age: expect.any(Number), steps: { tap: 0, local: 0, try: 0, server: 0 }, tries: 1, local: 0, network: 0 }]]);
    expect(s.puts[0]![0]!.age as number).toBeLessThan(SETTLE_MS + 100);
    await run(FLUSH_MS * 3);
    expect(s.puts).toHaveLength(1);
  });

  it("is at most one in 30 seconds, and carries what changed since", async () => {
    const s = server();
    openTrace("dave", s.client);
    mark(ID(21), "tap", { kind: "room" });
    await run(SETTLE_MS + 10);
    mark(ID(21), "try"); await run(100); mark(ID(21), "server"); mark(ID(22), "tap", { kind: "chat" });
    await run(FLUSH_MS - 5_000);
    expect(s.puts).toHaveLength(1);
    await run(5_000);
    expect(s.puts).toHaveLength(2);
    expect(s.puts[1]!.map((r) => r.id)).toEqual([ID(21), ID(22)]);
    expect(s.puts[1]![0]).toMatchObject({ steps: { tap: 0, try: SETTLE_MS + 10, server: SETTLE_MS + 110 }, network: 100 });
  });

  it("a database without it is asked once and never again", async () => {
    const s = server(() => ({ data: null, error: { code: "PGRST202", message: "Could not find the function" } }));
    openTrace("dave", s.client);
    mark(ID(23), "tap", { kind: "room" });
    await run(SETTLE_MS + 10);
    mark(ID(24), "tap", { kind: "room" });
    await run(FLUSH_MS * 4);
    expect(s.puts).toHaveLength(1);
    expect(traces()).toHaveLength(2);
  });

  it("a report that hangs or fails is tried again later, and costs the send nothing", async () => {
    let n = 0;
    const s = server(() => (++n === 1 ? "hang" : n === 2 ? { data: null, error: { code: "500" } } : { data: { taken: 1, refused: [] }, error: null }));
    openTrace("dave", s.client);
    mark(ID(25), "tap", { kind: "room" });
    await run(SETTLE_MS + 10);
    expect(s.puts).toHaveLength(1);
    await run(FLUSH_MS + 10);
    expect(s.puts).toHaveLength(2);
    await run(FLUSH_MS + 10);
    expect(s.puts).toHaveLength(3);
    await run(FLUSH_MS * 3);
    expect(s.puts, "taken at last, and not said again").toHaveLength(3);
  });

  it("nothing is sent offline or while the app is hidden, and it goes when he is back", async () => {
    const s = server();
    openTrace("dave", s.client);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    mark(ID(26), "tap", { kind: "room" });
    await run(STUCK_MS + FLUSH_MS);
    expect(s.puts).toHaveLength(0);
    expect(of(ID(26)).reason, "the one cause the phone knows").toBe("OFFLINE");
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await run(SETTLE_MS + 10);
    expect(s.puts).toHaveLength(1);
    expect(s.puts[0]![0]).toMatchObject({ reason: "OFFLINE", steps: { tap: 0, stuck: expect.any(Number) } });
    online.mockRestore();
  });

  it("is per account, keeps the last 200, and is still there when the app is opened again", () => {
    openTrace("dave", null);
    for (let i = 0; i < KEEP + 5; i++) mark(ID(1000 + i), "tap", { kind: "chat" });
    expect(traces()).toHaveLength(KEEP);
    expect(traces()[0]!.id).toBe(ID(1005));
    openTrace("someone-else", null);
    expect(traces()).toHaveLength(0);
    mark(ID(1), "tap", { kind: "room" });
    forgetTrace(); openTrace("dave", null);
    expect(traces()).toHaveLength(KEEP);
    forgetTrace(); openTrace("someone-else", null);
    expect(traces().map((t) => t.id)).toEqual([ID(1)]);
  });
});
