import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { AGENT_METHODS, STARTS_A_RUN, startsARun } from "./protocol";
import { sha256Hex } from "../canonical";

// THE DIGEST'S PAUSE (migration 0114; Dave's picks K4 and K5). While his daily report stands paused, a call that STARTS work is refused
// before any function runs for it. Reading, the Room, questions, requests and finishing what is in hand go on. A database with no 0114
// pauses nothing; one that cannot answer refuses.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
const WORK = "60000000-0000-0000-0000-00000000000a";
type Paused = boolean | { code: string };
function rig(paused: Paused) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: "50000000-0000-0000-0000-00000000000a", owner_id: "00000000-0000-0000-0000-00000000000a", status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Claude" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      if (fn === "digest_runs_paused") return typeof paused === "boolean" ? { data: paused, error: null } : { data: null, error: { code: paused.code } };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const post = (method: string, params: unknown = {}) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, params }) });
const code = (r: { body: unknown }) => (r.body as { code?: string } | null)?.code;
// The smallest params each starting call is taken with, so the refusal is the pause's and not the payload's.
const STARTING: Record<string, unknown> = {
  claim: { work_id: WORK, expected_version: 0 },
  "claim.start": { work_id: WORK, generation: 1 },
  "handoff.accept": { handoff_id: WORK, expected_revision: 1, sources_confirmed: true, next_step: "Carry on" },
  "offer.urgent": { work_id: WORK, reason: "It is due today" },
  "effect.begin": { work_id: WORK, generation: 1, key: "send:one", kind: "send" },
};
const newJob = { update: { title: "A new job", goal: "Do the thing" } };
const oldJob = { work_id: WORK, expected_revision: 1, update: { next_step: "Carry on" } };

describe("the digest's pause on new autonomous runs", () => {
  it("what starts a run is a short, closed list, and a checkpoint only when it opens a new job", () => {
    expect([...STARTS_A_RUN].sort()).toEqual(["claim", "claim.start", "effect.begin", "handoff.accept", "offer.urgent"]);
    expect(startsARun("checkpoint", newJob)).toBe(true);
    expect(startsARun("checkpoint", oldJob)).toBe(false);
    for (const m of ["checkin", "room.post", "room.read", "ask", "request", "stage", "release", "effect.settle", "intake"] as const) expect(startsARun(m, {}), m).toBe(false);
  });

  it("paused: every call that starts work is refused, recorded, and nothing is run for it", async () => {
    for (const [method, params] of [...Object.entries(STARTING), ["checkpoint", newJob] as const]) {
      const { deps, calls } = rig(true);
      const r = await handleAgentRequest(post(method, params), deps);
      expect(code(r), method).toBe("RUNS_PAUSED");
      expect(r.status).toBe(409);
      expect(calls.find((c) => c.fn === "access_denied_record")?.args, method).toMatchObject({ p_method: method, p_code: "RUNS_PAUSED" });
      expect(calls.map((c) => c.fn).filter((f) => !["agent_resolve_token", "agent_rate_take", "agent_hub_tier", "digest_runs_paused", "access_denied_record"].includes(f)), method).toEqual([]);
    }
  });

  it("paused: everything else goes on, and the pause is not even asked about", async () => {
    for (const method of AGENT_METHODS) {
      if ((STARTS_A_RUN as readonly string[]).includes(method)) continue;
      const { deps, calls } = rig(true);
      const r = await handleAgentRequest(post(method, method === "checkpoint" ? oldJob : {}), deps);
      expect(code(r), method).not.toBe("RUNS_PAUSED");
      expect(calls.some((c) => c.fn === "digest_runs_paused"), method).toBe(false);
    }
  });

  it("not paused: a starting call is run as before", async () => {
    const { deps, calls } = rig(false);
    const r = await handleAgentRequest(post("claim", STARTING.claim), deps);
    expect(code(r)).toBeUndefined();
    expect(calls.some((c) => c.fn === "continuity_claim")).toBe(true);
  });

  it("a database with no 0114 pauses nothing: the function is not there, and the call is run", async () => {
    for (const missing of ["404", "PGRST202", "42883"]) {
      const { deps, calls } = rig({ code: missing });
      const r = await handleAgentRequest(post("claim", STARTING.claim), deps);
      expect(code(r), missing).toBeUndefined();
      expect(calls.some((c) => c.fn === "continuity_claim"), missing).toBe(true);
    }
  });

  it("a database that cannot answer refuses: a pause is never assumed lifted", async () => {
    for (const broken of ["network", "500", "503", "401"]) {
      const { deps, calls } = rig({ code: broken });
      const r = await handleAgentRequest(post("claim", STARTING.claim), deps);
      expect(code(r), broken).toBe("UNAVAILABLE");
      expect(calls.some((c) => c.fn === "continuity_claim"), broken).toBe(false);
    }
  });
});
