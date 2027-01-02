import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { AGENT_METHODS } from "./protocol";
import { sha256Hex } from "../canonical";

// THE AGENT LAYER, PHASE 3 (migration 0076): execution, never unattended (Dave, 18 Dec: "Keep unattended remote execution off").
// The SQL proof is jarvis-core/supabase/tests/execution.sh (stale approvals, mid-job revocation, a crash after the tap); this pins the
// door: an agent asks, under its own operation id, from a closed menu, and needs the propose capability and a mode above read only.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000a";
const OWNER = "00000000-0000-0000-0000-00000000000a";
const TASK = "20000000-0000-0000-0000-00000000000a";

function rig(who: { mode: string; caps: string[] }, answers: Record<string, unknown> = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: who.mode, verified_capabilities: who.caps, auth_epoch: 1, display_name: "Claude" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      return { data: fn in answers ? answers[fn] : { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const HELPER = { mode: "help_me", caps: ["read_context", "propose"] };

describe("the execution methods", () => {
  it("are on the roster, and there is still no execute, approve, send or delete", () => {
    for (const m of ["preflight", "request", "request.status", "request.withdraw"]) expect(AGENT_METHODS).toContain(m);
    expect(AGENT_METHODS.some((m) => /execute|approve|send|delete/.test(m))).toBe(false);
  });

  it("a request waits as a card (202), with the owner and connection from the token", async () => {
    const { deps, calls } = rig(HELPER, { continuity_request: { id: "r1", status: "pending", approval: "card" } });
    const res = await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.create", payload: { text: "Draft the plan", due: "2026-12-22" }, reason: "Due Monday" }), deps);
    expect(res.status).toBe(202);
    expect(calls[calls.length - 1]).toEqual({ fn: "continuity_request", args: { p_owner: OWNER, p_connection: CONN, p_request: { request_id: "op-1", operation: "task.create", payload: { text: "Draft the plan", due: "2026-12-22" }, reason: "Due Monday" } } });
  });

  it("M076: a request may carry its alternative, as words beside the payload and never inside it", async () => {
    const { deps, calls } = rig(HELPER, { continuity_request: { id: "r1", status: "pending", approval: "card" } });
    const ask = (more: Record<string, unknown>) => handleAgentRequest(post("request", { request_id: "op-1", operation: "task.create", payload: { text: "Draft the plan" }, ...more }), deps);
    expect((await ask({ reason: "Due Monday", alternative: "  I will remind you Friday instead  " })).status).toBe(202);
    expect(calls[calls.length - 1]!.args.p_request).toEqual({ request_id: "op-1", operation: "task.create", payload: { text: "Draft the plan" }, reason: "Due Monday", alternative: "I will remind you Friday instead" });
    // Without one the call is exactly what it was before: a server that has no 0108 sees nothing new.
    expect((await ask({})).status).toBe(202);
    expect(calls[calls.length - 1]!.args.p_request).toEqual({ request_id: "op-1", operation: "task.create", payload: { text: "Draft the plan" } });
    // Bounded, words only, and never a key of the payload (that would make it part of what he approves).
    const before = calls.filter((c) => c.fn === "continuity_request").length;
    expect((await ask({ alternative: "a".repeat(501) })).status).toBe(422);
    expect((await ask({ alternative: { operation: "task.create" } })).status).toBe(422);
    expect((await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.create", payload: { text: "x", alternative: "y" } }), deps)).status).toBe(422);
    expect(calls.filter((c) => c.fn === "continuity_request")).toHaveLength(before);
    expect((await ask({ alternative: "a".repeat(500) })).status).toBe(202);
  });

  it("a read-only agent, or one not verified to propose, is refused before the database", async () => {
    const ro = rig({ mode: "read_only", caps: ["read_context", "propose"] });
    expect((await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.create", payload: { text: "x" } }), ro.deps)).status).toBe(403);
    expect(ro.calls.some((c) => c.fn === "continuity_request")).toBe(false);
    const unv = rig({ mode: "help_me", caps: ["read_context"] });
    expect((await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.create", payload: { text: "x" } }), unv.deps)).status).toBe(403);
  });

  it("only the menu: no delete, no send, and no authority inside a payload", async () => {
    const { deps, calls } = rig(HELPER);
    expect((await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.delete", payload: { task_id: TASK } }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.create", payload: { text: "x", approved: true } }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.update", payload: { task_id: TASK, basis: { text: "Review" }, change: { done: true } } }), deps)).status).toBe(202);
    expect(calls.filter((c) => c.fn === "continuity_request")).toHaveLength(1);
  });

  it("after a timeout the agent reads its request by operation id; preflight says what an operation needs", async () => {
    const { deps, calls } = rig(HELPER, { continuity_request_status: { request_id: "op-1", status: "approved" }, continuity_preflight: { allowed: true, approval: "card" } });
    expect((await handleAgentRequest(post("request.status", { request_id: "op-1" }), deps)).body).toMatchObject({ status: "approved" });
    expect(calls[calls.length - 1]!.args).toEqual({ p_owner: OWNER, p_connection: CONN, p_request_id: "op-1" });
    expect((await handleAgentRequest(post("preflight", { operation: "task.delete" }), deps)).body).toMatchObject({ approval: "card" });
  });
});
