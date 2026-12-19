import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { AGENT_METHODS, PARAM_SCHEMAS } from "./protocol";
import { sha256Hex } from "../canonical";
import { validate } from "../schema";

// THE AGENT LAYER, PHASE 1 (migration 0074, Alfred's order 2026-12-19): read-only continuity. The SQL proof is
// jarvis-core/supabase/tests/continuity.sh (Astra's handoff test among it); this pins the door: the method names, the params
// each takes and nothing else, the owner and connection taken from the token and never the request, and the refusals.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000a";
const OWNER = "00000000-0000-0000-0000-00000000000a";
const WORK = "e0000000-0000-0000-0000-00000000000a";

function rig(answers: Record<string, unknown> = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "read_only", verified_capabilities: ["read_context"], auth_epoch: 1, display_name: "Astra" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      return { data: fn in answers ? answers[fn] : { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const last = (calls: { fn: string; args: Record<string, unknown> }[]) => calls[calls.length - 1]!;

describe("the continuity methods", () => {
  it("are on the roster, and there is still no execute and no approve", () => {
    for (const m of ["inbox", "resume", "rules.resolve", "board", "checkpoint", "ruling.record", "hold.record"]) expect(AGENT_METHODS).toContain(m);
    expect(AGENT_METHODS.some((m) => /execute|approve|send|delete/.test(m))).toBe(false);
  });

  it("inbox and resume read by cursor, with the owner and connection from the token", async () => {
    const { deps, calls } = rig({ continuity_inbox: { cursor: 7, mine: [] } });
    const res = await handleAgentRequest(post("inbox", { since: 3 }), deps);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ protocol_version: 1, cursor: 7 });
    expect(last(calls)).toEqual({ fn: "continuity_inbox", args: { p_owner: OWNER, p_connection: CONN, p_since: 3 } });
    await handleAgentRequest(post("resume", { work_id: WORK }), deps);
    expect(last(calls)).toEqual({ fn: "continuity_resume", args: { p_owner: OWNER, p_connection: CONN, p_work: WORK, p_since: 0 } });
  });

  it("a read-only agent may read and keep its own notes: nothing here touches an item", async () => {
    const { deps, calls } = rig({ continuity_checkpoint: { work_id: WORK, revision: 2 } });
    const res = await handleAgentRequest(post("checkpoint", { work_id: WORK, expected_revision: 1, update: { next_step: "Enumerate test coverage" } }), deps);
    expect(res.status).toBe(201);
    expect(last(calls).fn).toBe("continuity_checkpoint");
    expect(calls.some((c) => c.fn === "access_denied_record")).toBe(false);
  });

  it("an owner in the request is refused whole, never passed on", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("inbox", { since: 0, owner_id: "x" }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("board", { connection_id: CONN }), deps)).status).toBe(422);
    expect(calls.some((c) => c.fn.startsWith("continuity_"))).toBe(false);
  });

  it("new work names its title and goal; existing work names the revision it read", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("checkpoint", { update: { next_step: "x" } }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("checkpoint", { work_id: WORK, update: { next_step: "x" } }), deps)).status).toBe(422);
    expect(calls.some((c) => c.fn === "continuity_checkpoint")).toBe(false);
    expect((await handleAgentRequest(post("checkpoint", { update: { title: "Apply the look", goal: "Apply the approved look" } }), deps)).status).toBe(201);
    expect(last(calls).args).toMatchObject({ p_work: null, p_expected_revision: null });
  });

  it("the database's refusals come back as the protocol's: a moved revision, held work, AI off", async () => {
    expect((await handleAgentRequest(post("checkpoint", { work_id: WORK, expected_revision: 1, update: { status: "done" } }), rig({ continuity_checkpoint: { error: "VERSION_CONFLICT", revision: 4 } }).deps)).status).toBe(409);
    expect((await handleAgentRequest(post("checkpoint", { work_id: WORK, expected_revision: 1, update: { status: "done" } }), rig({ continuity_checkpoint: { error: "HELD" } }).deps)).body).toMatchObject({ code: "HELD", safe_message: "This work is on hold." });
    expect((await handleAgentRequest(post("inbox"), rig({ continuity_inbox: { error: "AI_DISABLED" } }).deps)).status).toBe(403);
  });

  it("an agent records a ruling as relayed, a recommendation or an inference, never as direct", () => {
    const S = PARAM_SCHEMAS["ruling.record"];
    const base = { scope: "remodel.stage5", title: "Schedule hand edits", words: "Edits Dave makes himself save right away, no card." };
    expect(validate({ ruling: { ...base, source_kind: "relayed", relayed_by: "Alfred" } }, S)).toEqual({ ok: true });
    expect(validate({ ruling: { ...base, source_kind: "direct" } }, S)).toMatchObject({ ok: false, path: "$.ruling.source_kind" });
    expect(validate({ ruling: { ...base, source_kind: "relayed", scope: "Remodel Stage" } }, S)).toMatchObject({ ok: false, path: "$.ruling.scope" });
  });

  it("a hold is placed with words or lifted with words, and nothing in between", () => {
    const S = PARAM_SCHEMAS["hold.record"];
    expect(validate({ hold: { scope: "email", words: "No sends this week.", relayed_by: "Alfred" } }, S)).toEqual({ ok: true });
    expect(validate({ hold: { lift_id: WORK, lift_words: "Go ahead." } }, S)).toEqual({ ok: true });
    expect(validate({ hold: { lift_id: WORK } }, S).ok).toBe(false);
    expect(validate({ hold: { words: "x", source_kind: "direct" } }, S).ok).toBe(false);
  });
});
