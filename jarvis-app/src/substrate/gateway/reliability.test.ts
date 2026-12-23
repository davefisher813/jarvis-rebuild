import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { ACTION_OF, AGENT_METHODS, PROTOCOL_ERRORS } from "./protocol";
import { sha256Hex } from "../canonical";

// 0084 at the gateway: claims under Astra's table, actions under a permanent key, and her refusals in plain words. The SQL is proven
// on real Postgres in tests/workreliability.sh; here, that each method reaches its function with the owner and connection from the key.

const OWNER = "00000000-0000-0000-0000-00000000000a";
const CONN = "60000000-0000-0000-0000-00000000000b";
const WORK = "80000000-0000-0000-0000-000000000001";
const TOKEN = "jarvis_agent_" + "e".repeat(43);

function rig(answers: Record<string, unknown> = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Duet" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      if (fn in answers) return { data: answers[fn], error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const last = (calls: { fn: string; args: Record<string, unknown> }[], fn: string) => calls.filter((c) => c.fn === fn).at(-1)?.args;

describe("0084 at the gateway", () => {
  it("the three new methods are on the roster under Coordinate, and none of them acts on Dave's things", () => {
    for (const m of ["claim.start", "effect.begin", "effect.settle"] as const) {
      expect(AGENT_METHODS).toContain(m);
      expect(ACTION_OF[m]).toBe("coordinate");
    }
  });

  it("a plain claim stays 0075's call; a seat or urgency goes to the claim that knows them", async () => {
    const { deps, calls } = rig();
    await handleAgentRequest(post("claim", { work_id: WORK, expected_version: 0 }), deps);
    expect(last(calls, "continuity_claim")).toEqual({ p_owner: OWNER, p_connection: CONN, p_work: WORK, p_expected_version: 0 });
    await handleAgentRequest(post("claim", { work_id: WORK, expected_version: 2, seat: "cli", urgent: true }), deps);
    expect(last(calls, "continuity_claim_v2")).toEqual({ p_owner: OWNER, p_connection: CONN, p_work: WORK, p_expected_version: 2, p_seat: "cli", p_urgent: true });
  });

  it("claim.start names the generation it holds", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("claim.start", { work_id: WORK, generation: 3 }), deps)).status).toBe(200);
    expect(last(calls, "continuity_claim_start")).toEqual({ p_owner: OWNER, p_connection: CONN, p_work: WORK, p_generation: 3 });
    expect((await handleAgentRequest(post("claim.start", { work_id: WORK, generation: 0 }), deps)).status).toBe(422);
  });

  it("an action is written first under its key, checkable unless it says otherwise, then settled", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("effect.begin", { work_id: WORK, generation: 1, key: "w1:merge:abc", kind: "git.merge" }), deps)).status).toBe(201);
    expect(last(calls, "continuity_effect_begin")).toEqual({
      p_owner: OWNER, p_connection: CONN, p_work: WORK, p_generation: 1, p_key: "w1:merge:abc", p_kind: "git.merge", p_target: null, p_verifiable: true,
    });
    await handleAgentRequest(post("effect.settle", { key: "w1:merge:abc", outcome: "done", evidence: "merged as 245edad" }), deps);
    expect(last(calls, "continuity_effect_settle")).toEqual({ p_owner: OWNER, p_connection: CONN, p_key: "w1:merge:abc", p_outcome: "done", p_evidence: "merged as 245edad" });
    expect((await handleAgentRequest(post("effect.begin", { work_id: WORK, generation: 1, key: "has space", kind: "x" }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("effect.settle", { key: "k", outcome: "maybe" }), deps)).status).toBe(422);
  });

  it("0085: urgent work is offered once under Coordinate, and its refusals are plain", async () => {
    const { deps, calls } = rig();
    expect(ACTION_OF["offer.urgent"]).toBe("coordinate");
    expect((await handleAgentRequest(post("offer.urgent", { work_id: WORK, reason: "Dave is waiting" }), deps)).status).toBe(201);
    expect(last(calls, "continuity_offer_urgent")).toEqual({ p_owner: OWNER, p_connection: CONN, p_work: WORK, p_reason: "Dave is waiting" });
    expect((await handleAgentRequest(post("offer.urgent", { work_id: WORK }), deps)).status).toBe(422);
    for (const code of ["WORK_CANCELLED", "TURN_BUDGET"] as const) {
      const r = rig({ continuity_offer_urgent: { error: code } });
      expect((await handleAgentRequest(post("offer.urgent", { work_id: WORK, reason: "x" }), r.deps)).body).toMatchObject({ code });
    }
  });

  it("a check-in says how to acknowledge what it hands over; a refused one says nothing more", async () => {
    const ok = await handleAgentRequest(post("checkin"), rig({ continuity_checkin: { room: [] } }).deps);
    expect(ok.body).toMatchObject({ receipt: { method: "room.ack", replay_seconds: 30 } });
    const no = await handleAgentRequest(post("checkin"), rig({ continuity_checkin: { error: "AI_DISABLED" } }).deps);
    expect(no.body).not.toHaveProperty("receipt");
  });

  it("her refusals come back as 409s in plain words", async () => {
    for (const code of ["CLAIM_SUPERSEDED", "STALLED", "UNCERTAIN", "NOT_HOLDING", "BUSY"] as const) {
      const { deps } = rig({ continuity_claim_v2: { error: code } });
      const res = await handleAgentRequest(post("claim", { work_id: WORK, expected_version: 1, urgent: true }), deps);
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code, safe_message: PROTOCOL_ERRORS[code].safe_message });
      expect(PROTOCOL_ERRORS[code].safe_message.length).toBeGreaterThan(20);
    }
  });
  it("wake.open spends the ID for the key's own connection, takes only a real one, and grants nothing", async () => {
    const wake = "0123456789abcdef0123456789abcdef";
    const { deps, calls } = rig({ continuity_wake_open: { opened: true, message_id: WORK } });
    const out = await handleAgentRequest(post("wake.open", { wake }), deps);
    expect(out.body).toMatchObject({ opened: true, message_id: WORK });
    expect(last(calls, "continuity_wake_open")).toEqual({ p_owner: OWNER, p_connection: CONN, p_wake: wake });
    expect((await handleAgentRequest(post("wake.open", { wake: "not-one" }), deps)).status).toBe(422);
    expect(ACTION_OF["wake.open"]).toBe("talk");
  });
});
