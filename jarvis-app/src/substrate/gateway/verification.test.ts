import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { AGENT_METHODS } from "./protocol";
import { sha256Hex } from "../canonical";

// THE AGENT LAYER, PHASE 4 (migration 0077): verification. Astra: "approved, implemented, tested, merged, deployed, verified tracked separately; scheduling proposed, approved, written, read back."
// The SQL proof is jarvis-core/supabase/tests/verification.sh (order, approval, who may verify, done waits); this pins the door.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000a";
const OWNER = "00000000-0000-0000-0000-00000000000a";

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

const W = "30000000-0000-0000-0000-00000000000a";

describe("the stage method", () => {
  it("is on the roster, and there is no done, approve or verify of its own", () => {
    expect(AGENT_METHODS).toContain("stage");
    expect(AGENT_METHODS.some((m) => /^(done|approve|verify)$/.test(m))).toBe(false);
  });

  it("records a stage with its evidence (201), the owner and connection from the token, reached unless it says failed", async () => {
    const { deps, calls } = rig(HELPER, { continuity_stage: { id: "s1", work_item_id: W, stages: [] } });
    const res = await handleAgentRequest(post("stage", { work_id: W, track: "software", stage: "tested", evidence: "14202 tests pass", evidence_ref: "8def165" }), deps);
    expect(res.status).toBe(201);
    expect(calls.find((c) => c.fn === "continuity_stage")?.args).toEqual({
      p_owner: OWNER, p_connection: CONN, p_work: W,
      p_stage: { track: "software", stage: "tested", outcome: "reached", evidence: "14202 tests pass", evidence_ref: "8def165" },
    });
    await handleAgentRequest(post("stage", { work_id: W, track: "software", stage: "verified", outcome: "failed", evidence: "The card did not open" }), deps);
    expect((calls.filter((c) => c.fn === "continuity_stage")[1]!.args.p_stage as { outcome: string }).outcome).toBe("failed");
  });

  it("refuses a stage with no evidence, off the menu, or an outcome it does not know, before the database", async () => {
    for (const bad of [
      { work_id: W, track: "software", stage: "tested" },
      { work_id: W, track: "software", stage: "tested", evidence: "" },
      { work_id: W, track: "software", stage: "shipped", evidence: "x" },
      { work_id: W, track: "money", stage: "tested", evidence: "x" },
      { work_id: W, track: "software", stage: "tested", outcome: "done", evidence: "x" },
      { work_id: W, track: "software", stage: "tested", evidence: "x", status: "done" },
    ]) {
      const { deps, calls } = rig(HELPER);
      const res = await handleAgentRequest(post("stage", bad), deps);
      expect(res.status, JSON.stringify(bad)).toBe(422);
      expect(calls.some((c) => c.fn === "continuity_stage")).toBe(false);
    }
  });

  it("says the database's no in the protocol's words", async () => {
    for (const [code, status] of [["STAGE_SKIPPED", 409], ["APPROVAL_REQUIRED", 403], ["SELF_VERIFY", 403], ["NOT_VERIFIED", 409]] as const) {
      const { deps } = rig(HELPER, { continuity_stage: { error: code } });
      const res = await handleAgentRequest(post("stage", { work_id: W, track: "software", stage: "verified", evidence: "x" }), deps);
      expect(res.status).toBe(status);
      expect((res.body as { code: string }).code).toBe(code);
    }
  });

  // 0102: a build says it is a build when it is opened, once, and its tracker starts then. Proof: jarvis-core/supabase/tests/buildtrack.sh.
  it("a new job may say what it is, and the word goes to the database as it was said", async () => {
    const { deps, calls } = rig(HELPER, { continuity_checkpoint: { work_id: W, revision: 1, build: "ask" } });
    const res = await handleAgentRequest(post("checkpoint", { update: { title: "The tracker", goal: "Draw it", track: "software", scope: "design.d3" } }), deps);
    expect(res.status).toBe(201);
    const sent = calls.find((c) => c.fn === "continuity_checkpoint")!.args.p_update as { track: string; scope: string };
    expect([sent.track, sent.scope]).toEqual(["software", "design.d3"]);
    expect((res.body as { build: string }).build, "and it is told whose the first step is").toBe("ask");
  });

  it("refuses a track off the menu or a scope that is no scope, before the database", async () => {
    for (const bad of [{ track: "research" }, { track: "" }, { scope: "Not A Scope" }, { scope: "" }, { track: ["software"] }]) {
      const { deps, calls } = rig(HELPER);
      const res = await handleAgentRequest(post("checkpoint", { update: { title: "x", goal: "y", ...bad } }), deps);
      expect(res.status, JSON.stringify(bad)).toBe(422);
      expect(calls.some((c) => c.fn === "continuity_checkpoint")).toBe(false);
    }
  });

  it("says 0102's refusals in the protocol's words, and none of them invites a retry", async () => {
    for (const [code, status] of [["TRACK_SET", 409], ["POLICY_NEVER", 403]] as const) {
      const { deps } = rig(HELPER, { continuity_checkpoint: { error: code } });
      const res = await handleAgentRequest(post("checkpoint", { work_id: W, expected_revision: 1, update: { track: "software" } }), deps);
      expect(res.status, code).toBe(status);
      expect(res.body as { code: string; retryable: boolean }).toMatchObject({ code, retryable: false });
    }
    const { deps } = rig(HELPER, { continuity_stage: { error: "TRACK_MISMATCH", track: "software" } });
    const res = await handleAgentRequest(post("stage", { work_id: W, track: "schedule", stage: "proposed", evidence: "x" }), deps);
    expect(res.status).toBe(409);
    expect((res.body as { code: string }).code).toBe("TRACK_MISMATCH");
  });
});
