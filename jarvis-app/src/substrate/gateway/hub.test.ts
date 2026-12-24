import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { ACTION_OF, AGENT_METHODS, ERROR_CODES, HUB_ACTIONS } from "./protocol";
import { COMMAND_LINES } from "../commands/errors";
import { sha256Hex } from "../canonical";

// THE HUB (migration 0078, Dave's order of 18 December): one room, a check-in that hands an agent everything waiting, and his three
// tiers per agent and per action. The SQL proof is jarvis-core/supabase/tests/hub.sh; this pins the door: Never is refused before
// any function runs, a database that cannot say the tier refuses, and the owner and connection come from the token.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000a";
const OWNER = "00000000-0000-0000-0000-00000000000a";

function rig(tiers: Record<string, string> = {}, opts: { tierFails?: boolean } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Claude" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return opts.tierFails ? { data: null, error: { message: "no such function" } } : { data: { tier: tiers[args.p_action as string] ?? "free" }, error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const fns = (calls: { fn: string }[]) => calls.map((c) => c.fn);

describe("the hub's methods", () => {
  it("are on the roster, and there is still no execute and no approve", () => {
    for (const m of ["checkin", "room.post", "room.read"]) expect(AGENT_METHODS).toContain(m);
    expect(AGENT_METHODS.some((m) => /execute|approve|send|delete/.test(m))).toBe(false);
    expect(ERROR_CODES).toContain("POLICY_NEVER");
    expect(COMMAND_LINES.POLICY_NEVER).toBe("Set to Never for This Assistant");
  });

  it("every action the tiers name governs at least one method, and only known actions are used", () => {
    for (const a of HUB_ACTIONS) expect(Object.values(ACTION_OF)).toContain(a);
    for (const a of Object.values(ACTION_OF)) expect(HUB_ACTIONS).toContain(a);
  });

  it("checkin takes nothing and passes the owner and connection from the token", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("checkin", {}), deps)).status).toBe(200);
    expect(calls.at(-1)).toEqual({ fn: "continuity_checkin", args: { p_owner: OWNER, p_connection: CONN } });
    expect((await handleAgentRequest(post("checkin", { owner_id: OWNER }), deps)).status).toBe(422);
  });

  it("room.post carries the words, who it is to and the work; room.read a time and a limit", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("room.post", { body: "On it.", to: "Astra" }), deps)).status).toBe(201);
    expect(calls.at(-1)).toEqual({ fn: "continuity_room_post_seat", args: { p_owner: OWNER, p_connection: CONN, p_seat: "", p_body: "On it.", p_to: "Astra", p_work: null, p_purpose: "information", p_as_of: null, p_reply_to: null } });
    await handleAgentRequest(post("room.read", { since: "2026-12-19T12:00:00Z" }), deps);
    expect(calls.at(-1)).toEqual({ fn: "continuity_room_read", args: { p_owner: OWNER, p_connection: CONN, p_since: "2026-12-19T12:00:00Z", p_limit: 50 } });
    expect((await handleAgentRequest(post("room.post", { body: "" }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("room.post", { body: "x".repeat(50001) }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("room.read", { since: "yesterday" }), deps)).status).toBe(422);
  });

  it("Never is refused before the function runs, with a receipt that names the code", async () => {
    const { deps, calls } = rig({ talk: "never" });
    const res = await handleAgentRequest(post("room.post", { body: "hello" }), deps);
    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe("POLICY_NEVER");
    expect(fns(calls)).not.toContain("continuity_room_post");
    expect(calls.find((c) => c.fn === "access_denied_record")?.args).toMatchObject({ p_method: "room.post", p_code: "POLICY_NEVER" });
  });

  it("Never on reading closes the old read methods too, and a request set to Never is refused", async () => {
    const { deps, calls } = rig({ read: "never", request: "never" });
    expect(((await handleAgentRequest(post("inbox", {}), deps)).body as { code: string }).code).toBe("POLICY_NEVER");
    expect(((await handleAgentRequest(post("board", {}), deps)).body as { code: string }).code).toBe("POLICY_NEVER");
    expect(fns(calls)).not.toContain("continuity_inbox");
    // The request half of this test's name (it was named and never asked until 24 December 2026; the whole table is tierMatrix.test.ts).
    expect(((await handleAgentRequest(post("request", { request_id: "c-1", operation: "decision.capture", payload: { decision: "Room first" } }), deps)).body as { code: string }).code).toBe("POLICY_NEVER");
    expect(fns(calls)).not.toContain("continuity_request");
  });

  it("Ask me lets a request through to become his card; the tier is asked per action", async () => {
    const { deps, calls } = rig({ request: "ask" });
    await handleAgentRequest(post("request", { request_id: "c-1", operation: "decision.capture", payload: { decision: "Room first" } }), deps);
    expect(calls.find((c) => c.fn === "agent_hub_tier")?.args).toEqual({ p_owner: OWNER, p_connection: CONN, p_action: "request" });
    expect(fns(calls)).toContain("continuity_request");
  });

  it("a database that cannot say the tier refuses: a tier is never assumed", async () => {
    const { deps, calls } = rig({}, { tierFails: true });
    const res = await handleAgentRequest(post("room.read", {}), deps);
    expect(res.status).toBe(503);
    expect(fns(calls)).not.toContain("continuity_room_read");
  });

  it("checkin is never blocked by a tier: it is how an agent learns them, and carries only what they allow", async () => {
    const { deps, calls } = rig({ read: "never", talk: "never", ask: "never", coordinate: "never", request: "never" });
    expect((await handleAgentRequest(post("checkin", {}), deps)).status).toBe(200);
    expect(fns(calls)).not.toContain("agent_hub_tier");
  });
});
