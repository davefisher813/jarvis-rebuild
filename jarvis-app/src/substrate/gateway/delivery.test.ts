import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { sha256Hex } from "../canonical";

// 0083, THE GROUP CHAT'S DELIVERY (Alfred's settled design and Astra's review, 21 December): every message is saved with one delivery
// record per seat before it rings; a wait hands the seat what it is owed and the runtime acknowledges by id, or it is handed again.
// The fake below stands in for continuity_room_deliver / _ack / _post_seat; their SQL is proven in tests/roomdelivery.sh.

const OWNER = "00000000-0000-0000-0000-00000000000a";
const CONN = "60000000-0000-0000-0000-00000000000a";
const TOKEN = "jarvis_agent_" + "d".repeat(43);
const M1 = "70000000-0000-0000-0000-000000000001";
const M2 = "70000000-0000-0000-0000-000000000002";

function rig(opts: { no0083?: boolean; owed?: { id: string; at: string }[][] } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  let clock = Date.parse("2026-12-21T15:00:00Z");
  const owed = [...(opts.owed ?? [])];
  const missing = { data: null, error: { message: "function does not exist" } };
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Duet" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      if (fn.startsWith("continuity_room_") && opts.no0083 && ["continuity_room_deliver", "continuity_room_ack", "continuity_room_post_seat"].includes(fn)) return missing;
      if (fn === "continuity_room_deliver") {
        const ms = args.p_wait_ms as number;
        const batch = owed.shift() ?? [];
        if (!batch.length) clock += ms;
        return { data: { messages: batch, seat: args.p_seat, acked: Array.isArray(args.p_ack) ? (args.p_ack as unknown[]).length : 0, answered_at: new Date(clock).toISOString() }, error: null };
      }
      if (fn === "continuity_room_ack") return { data: { acked: (args.p_ids as unknown[]).length }, error: null };
      if (fn === "continuity_room_post_seat") return { data: { id: M1, purpose: args.p_purpose }, error: null };
      if (fn === "continuity_room_post") return { data: { id: M1 }, error: null };
      if (fn === "continuity_room_take") return { data: { messages: [] }, error: null };
      if (fn === "continuity_room_read") return { data: { messages: [] }, error: null };
      if (fn === "continuity_room_await") { clock += args.p_wait_ms as number; return { data: { messages: [] }, error: null }; }
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
    now: () => new Date(clock),
    sleep: async (ms) => { clock += ms; },
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const fns = (calls: { fn: string }[]) => calls.map((c) => c.fn);

describe("the group chat's delivery (0083)", () => {
  it("a wait hands the seat what it is owed, asks for the ack, and passes back the ids the runtime acknowledged", async () => {
    const { deps, calls } = rig({ owed: [[], [{ id: M2, at: "2026-12-21T15:00:01Z" }]] });
    const res = await handleAgentRequest(post("room.wait", { seat: "cli", ack: [M1], wait_seconds: 10 }), deps);
    expect(res.status).toBe(200);
    const body = res.body as { rang: boolean; messages: { id: string }[]; seat: string; needs_ack: boolean; answered_at: string };
    expect(body).toMatchObject({ rang: true, seat: "cli", needs_ack: true });
    expect(body.messages.map((m) => m.id)).toEqual([M2]);
    expect(typeof body.answered_at).toBe("string");
    const waits = calls.filter((c) => c.fn === "continuity_room_deliver" && c.args.p_hold === true);
    expect(waits[0]!.args).toMatchObject({ p_seat: "cli", p_ack: [M1], p_wait_ms: 0 });
    expect(waits[1]!.args).toMatchObject({ p_ack: null });
    expect(fns(calls)).not.toContain("continuity_room_await");
  });

  it("a quiet wait answers rang:false inside its time, in slices the database holds", async () => {
    const { deps, calls } = rig();
    const res = await handleAgentRequest(post("room.wait", { wait_seconds: 20 }), deps);
    expect(res.body).toMatchObject({ rang: false, messages: [], seat: "" });
    const slices = calls.filter((c) => c.fn === "continuity_room_deliver" && c.args.p_hold === true).map((c) => c.args.p_wait_ms);
    expect(slices).toEqual([0, 3000, 3000, 3000, 3000, 3000, 3000, 2000]);
  });

  it("one slice the database cuts off is looked at again; two in a row is UNAVAILABLE", async () => {
    let n = 0;
    const flaky = rig();
    const inner = flaky.deps.rpc;
    flaky.deps.rpc = async (fn, args) => (fn === "continuity_room_deliver" && (args.p_wait_ms as number) > 0 && n++ === 0)
      ? { data: null, error: { message: "canceling statement due to statement timeout" } } : inner(fn, args);
    expect((await handleAgentRequest(post("room.wait", { wait_seconds: 5 }), flaky.deps)).body).toMatchObject({ rang: false });
    const dead = rig();
    const inner2 = dead.deps.rpc;
    dead.deps.rpc = async (fn, args) => (fn === "continuity_room_deliver" && (args.p_wait_ms as number) > 0)
      ? { data: null, error: { message: "canceling statement due to statement timeout" } } : inner2(fn, args);
    expect((await handleAgentRequest(post("room.wait", { wait_seconds: 5 }), dead.deps)).status).toBe(503);
  });

  it("room.ack acknowledges by id, and anything that is not an id is refused before the database", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("room.ack", { ids: [M1, M2], seat: "cli" }), deps)).status).toBe(200);
    expect(calls.at(-1)).toEqual({ fn: "continuity_room_ack", args: { p_owner: OWNER, p_connection: CONN, p_seat: "cli", p_ids: [M1, M2] } });
    expect((await handleAgentRequest(post("room.ack", { ids: ["m1"] }), deps)).status).toBe(422);
  });

  it("a post carries its seat, purpose, as_of and reply; a purpose outside the six is refused", async () => {
    const { deps, calls } = rig();
    const r = await handleAgentRequest(post("room.post", { body: "Done.", seat: "cli", purpose: "decision", as_of: "2026-12-21T14:59:00Z", reply_to: M2 }), deps);
    expect(r.status).toBe(201);
    expect(calls.at(-1)!.args).toMatchObject({ p_seat: "cli", p_purpose: "decision", p_as_of: "2026-12-21T14:59:00Z", p_reply_to: M2 });
    expect((await handleAgentRequest(post("room.post", { body: "x", purpose: "gossip" }), deps)).status).toBe(422);
  });

  it("every other touch leads with what the seat is owed", async () => {
    const { deps, calls } = rig({ owed: [[{ id: M2, at: "2026-12-21T15:00:01Z" }]] });
    await handleAgentRequest(post("board", {}), deps);
    expect(fns(calls)).toContain("continuity_room_deliver");
    expect(fns(calls)).not.toContain("continuity_room_take");
  });

  it("with 0083 and nothing owed, a touch leads with nothing: it never falls back to 0080's take and hands a message over twice", async () => {
    const { deps, calls } = rig();
    const res = await handleAgentRequest(post("board", {}), deps);
    expect(fns(calls)).toContain("continuity_room_deliver");
    expect(fns(calls)).not.toContain("continuity_room_take");
    expect("room" in (res.body as object)).toBe(false);
  });

  it("without 0083 a plain post and a wait fall back exactly to 0080; a post that needs 0083 says so instead of dropping its fields", async () => {
    const { deps, calls } = rig({ no0083: true });
    expect((await handleAgentRequest(post("room.post", { body: "On it." }), deps)).status).toBe(201);
    expect(calls.at(-1)!.fn).toBe("continuity_room_post");
    expect((await handleAgentRequest(post("room.post", { body: "On it.", purpose: "question" }), deps)).status).toBe(503);
    const before = calls.length;
    await handleAgentRequest(post("room.wait", { wait_seconds: 1 }), deps);
    expect(fns(calls.slice(before))).toContain("continuity_room_await");
  });
});
