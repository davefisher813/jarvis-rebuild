import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { ACTION_OF, AGENT_METHODS, GOES_ON_WHEN_STOPPED } from "./protocol";
import { sha256Hex } from "../canonical";

// THE POLL DOOR'S PICKUP AT THE GATEWAY (0110, 29 December 2026). The SQL is proven on real Postgres in tests/knockforall.sh; here, that
// knock.wait reaches its function with the owner and connection from the key, holds open on the clock it is handed, and grants nothing.

const OWNER = "00000000-0000-0000-0000-00000000000a";
const CONN = "60000000-0000-0000-0000-00000000000b";
const MSG = "80000000-0000-0000-0000-000000000001";
const TOKEN = "jarvis_agent_" + "e".repeat(43);

function rig(looks: unknown[], over: Partial<GatewayDeps> = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  let t = 1_000_000, slept = 0, i = 0;
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Alfred" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      if (fn === "continuity_knock_wait") { const a = looks[Math.min(i++, looks.length - 1)]; return a === "down" ? { data: null, error: { code: "PGRST202" } } : { data: a, error: null }; }
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
    now: () => new Date(t),
    sleep: async (ms) => { t += ms; slept += ms; },
    ...over,
  };
  return { deps, calls, slept: () => slept, looks: () => calls.filter((c) => c.fn === "continuity_knock_wait") };
}
const post = (params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method: "knock.wait", ...(params === undefined ? {} : { params }) }) });

describe("knock.wait, the poll door's pickup", () => {
  it("is on the roster under Talk, goes on when writes are stopped, and is nobody's approval", () => {
    expect(AGENT_METHODS).toContain("knock.wait");
    expect(ACTION_OF["knock.wait"]).toBe("talk");
    expect(GOES_ON_WHEN_STOPPED).toContain("knock.wait");
  });
  it("a knock that is waiting is answered at once, for the key's own connection and the seat it named", async () => {
    const r = rig([{ door: true, waiting: true, message_id: MSG, for: "Alfred", as: "Alfred on look", ask: true }]);
    const out = await handleAgentRequest(post({ wait_seconds: 20, seat: "Alfred" }), r.deps);
    expect(out.status).toBe(200);
    expect(out.body).toMatchObject({ waiting: true, message_id: MSG, ask: true });
    expect(r.looks()).toHaveLength(1);
    expect(r.looks()[0]!.args).toEqual({ p_owner: OWNER, p_connection: CONN, p_seat: "Alfred" });
    expect(r.slept()).toBe(0);
    // nothing was confirmed for the seat and no message was handed over by the pickup
    expect(r.calls.some((c) => /ack|deliver|room_read/.test(c.fn))).toBe(false);
  });
  it("with nothing waiting it holds the call open, looking once a second, and answers the moment one lands", async () => {
    const r = rig([{ door: true, waiting: false }, { door: true, waiting: false }, { door: true, waiting: false }, { door: true, waiting: true, message_id: MSG }]);
    const out = await handleAgentRequest(post({ wait_seconds: 20 }), r.deps);
    expect(out.body).toMatchObject({ waiting: true, message_id: MSG });
    expect(r.looks()).toHaveLength(4);
    expect(r.slept()).toBe(3000);
  });
  it("a quiet wait ends at its own time and says nothing waits", async () => {
    const r = rig([{ door: true, waiting: false }]);
    const out = await handleAgentRequest(post({ wait_seconds: 5 }), r.deps);
    expect(out.body).toMatchObject({ door: true, waiting: false });
    expect(r.slept()).toBeLessThanOrEqual(5000);
    expect(r.looks().length).toBeGreaterThanOrEqual(4);
  });
  it("asked with no wait, or on a server with no timer, it looks once", async () => {
    const a = rig([{ door: true, waiting: false }]);
    await handleAgentRequest(post({}), a.deps);
    expect(a.looks()).toHaveLength(1);
    const { sleep: _none, ...noTimer } = rig([{ door: true, waiting: false }]).deps;
    const b = rig([{ door: true, waiting: false }]);
    const out = await handleAgentRequest(post({ wait_seconds: 20 }), { ...noTimer, rpc: b.deps.rpc });
    expect(out.status).toBe(200);
    expect(b.looks()).toHaveLength(1);
  });
  it("an assistant with no poll door is told so at once, and is never held", async () => {
    const r = rig([{ door: false, waiting: false }]);
    const out = await handleAgentRequest(post({ wait_seconds: 20 }), r.deps);
    expect(out.body).toMatchObject({ door: false, waiting: false });
    expect(r.slept()).toBe(0);
  });
  it("a refusal from the database is the refusal, and a database without 0110 is unavailable", async () => {
    const never = await handleAgentRequest(post({ wait_seconds: 20 }), rig([{ error: "POLICY_NEVER" }]).deps);
    expect(never.status).toBeGreaterThanOrEqual(400);
    const old = await handleAgentRequest(post({}), rig(["down"]).deps);
    expect(old.status).toBe(503);
  });
  it("takes a wait of 0 to 20 seconds and a plain seat, and nothing else", async () => {
    const r = rig([{ door: true, waiting: false }]);
    expect((await handleAgentRequest(post({ wait_seconds: 21 }), r.deps)).status).toBe(422);
    expect((await handleAgentRequest(post({ wake: "a".repeat(32) }), r.deps)).status).toBe(422);
    expect((await handleAgentRequest(post({ approved: true }), r.deps)).status).toBe(422);
    expect(r.looks()).toHaveLength(0);
  });
});
