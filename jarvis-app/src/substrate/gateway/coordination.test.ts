import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { AGENT_METHODS, PARAM_SCHEMAS } from "./protocol";
import { sha256Hex } from "../canonical";
import { validate } from "../schema";

// THE AGENT LAYER, PHASE 2 (migration 0075, Astra's build order step 2): coordination. The SQL proof is
// jarvis-core/supabase/tests/coordination.sh (an offline receiver, two simultaneous claims, an answer delivered twice); this
// pins the door: the eight methods, their params and nothing else, the owner from the token, and the refusals.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000a";
const OTHER = "50000000-0000-0000-0000-0000000000a3";
const OWNER = "00000000-0000-0000-0000-00000000000a";
const WORK = "e0000000-0000-0000-0000-00000000000a";
const ID = "f0000000-0000-0000-0000-00000000000a";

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
const ALTS = [{ key: "rec", label: "Recommendation first", unblocks: "The sheet" }, { key: "order", label: "As asked" }];

describe("the coordination methods", () => {
  it("are on the roster, and there is still no execute and no approve", () => {
    for (const m of ["claim", "release", "handoff.offer", "handoff.accept", "handoff.decline", "ask", "answer", "question.applied"]) expect(AGENT_METHODS).toContain(m);
    expect(AGENT_METHODS.some((m) => /execute|approve|send|delete/.test(m))).toBe(false);
  });

  it("a claim names the lease version it read; the owner and connection come from the token", async () => {
    const { deps, calls } = rig({ continuity_claim: { work_id: WORK, lease_version: 1, renewed: false } });
    const res = await handleAgentRequest(post("claim", { work_id: WORK, expected_version: 0 }), deps);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ lease_version: 1 });
    expect(last(calls)).toEqual({ fn: "continuity_claim", args: { p_owner: OWNER, p_connection: CONN, p_work: WORK, p_expected_version: 0 } });
    expect((await handleAgentRequest(post("claim", { work_id: WORK }), deps)).status).toBe(422);
  });

  it("a live lease, a lapsed one and an expired offer come back as the protocol's codes", async () => {
    const claimed = await handleAgentRequest(post("claim", { work_id: WORK, expected_version: 1 }), rig({ continuity_claim: { error: "CLAIMED" } }).deps);
    expect(claimed.status).toBe(409);
    expect(claimed.body).toMatchObject({ code: "CLAIMED", retryable: true });
    const lapsed = await handleAgentRequest(post("checkpoint", { work_id: WORK, expected_revision: 2, update: { next_step: "x" } }), rig({ continuity_checkpoint: { error: "LEASE_EXPIRED" } }).deps);
    expect(lapsed.body).toMatchObject({ code: "LEASE_EXPIRED" });
    const expired = await handleAgentRequest(post("handoff.accept", { handoff_id: ID, expected_revision: 2, sources_confirmed: true, next_step: "x" }), rig({ continuity_handoff_accept: { error: "OFFER_EXPIRED" } }).deps);
    expect(expired.status).toBe(410);
  });

  it("an offer carries the objective; an accept confirms the sources and says the next step", async () => {
    const { deps, calls } = rig({ continuity_handoff_offer: { handoff_id: ID, status: "offered" } });
    const res = await handleAgentRequest(post("handoff.offer", { work_id: WORK, to_connection: OTHER, offer: { objective: "Land the sheet", remaining_steps: ["draw", "land"] } }), deps);
    expect(res.status).toBe(201);
    expect(last(calls).args).toMatchObject({ p_to: OTHER, p_offer: { objective: "Land the sheet" } });
    expect((await handleAgentRequest(post("handoff.offer", { work_id: WORK, to_connection: OTHER, offer: {} }), deps)).status).toBe(422);
    const before = calls.length;
    expect((await handleAgentRequest(post("handoff.accept", { handoff_id: ID, expected_revision: 2, sources_confirmed: false, next_step: "draw" }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("handoff.accept", { handoff_id: ID, expected_revision: 2, sources_confirmed: true }), deps)).status).toBe(422);
    expect(calls.slice(before).some((c) => c.fn === "continuity_handoff_accept")).toBe(false);
    await handleAgentRequest(post("handoff.accept", { handoff_id: ID, expected_revision: 2, sources_confirmed: true, next_step: "Draw the sheet" }), deps);
    expect(last(calls)).toEqual({ fn: "continuity_handoff_accept", args: { p_owner: OWNER, p_connection: CONN, p_handoff: ID, p_expected_revision: 2, p_sources_confirmed: true, p_next_step: "Draw the sheet" } });
  });

  it("a decline says why", async () => {
    const { deps } = rig();
    expect((await handleAgentRequest(post("handoff.decline", { handoff_id: ID }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("handoff.decline", { handoff_id: ID, reason: "" }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("handoff.decline", { handoff_id: ID, reason: "I cannot open the folder" }), deps)).status).toBe(200);
  });

  it("a question carries its alternatives; an answer is one of their keys; a replay answers 200", async () => {
    const S = PARAM_SCHEMAS.ask;
    expect(validate({ question: { question: "Which first?", alternatives: ALTS, recommendation: "rec", deadline: "2027-01-01T00:00:00Z", blocked_work: [WORK] } }, S).ok).toBe(true);
    expect(validate({ question: { question: "Which first?", alternatives: [{ key: "a" }] } }, S).ok).toBe(false);
    expect(validate({ question: { question: "Which first?", alternatives: ALTS, approved: true } }, S).ok).toBe(false);
    const { deps, calls } = rig({ continuity_ask: { question_id: ID, status: "queued", existing: false }, continuity_answer: { question_id: ID, status: "answered", replay: true } });
    expect((await handleAgentRequest(post("ask", { question: { question: "Which first?", alternatives: ALTS } }), deps)).status).toBe(201);
    expect(last(calls).args).toMatchObject({ p_owner: OWNER, p_connection: CONN });
    const again = await handleAgentRequest(post("answer", { question_id: ID, answer_key: "rec" }), deps);
    expect(again.status).toBe(200);
    expect(last(calls).args).toEqual({ p_owner: OWNER, p_connection: CONN, p_question: ID, p_key: "rec", p_words: null });
    expect((await handleAgentRequest(post("answer", { question_id: ID, answer_key: "Rec First!" }), deps)).status).toBe(422);
  });

  it("an owner or a connection in the request is refused whole", async () => {
    const { deps, calls } = rig();
    expect((await handleAgentRequest(post("claim", { work_id: WORK, expected_version: 0, owner_id: OWNER }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("question.applied", { question_id: ID, connection_id: CONN }), deps)).status).toBe(422);
    expect(calls.some((c) => c.fn.startsWith("continuity_"))).toBe(false);
  });
});
