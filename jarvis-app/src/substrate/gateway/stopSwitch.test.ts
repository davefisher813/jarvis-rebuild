import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { AGENT_METHODS, GOES_ON_WHEN_STOPPED, STARTS_A_CHANGE } from "./protocol";
import { sha256Hex } from "../canonical";

// THE STOP SWITCH FOR WRITES (10/10 item 30, Astra: "Roll out gradually with a stop switch for writes. Preserve reading and capture
// during rollback."). On: nothing an assistant sends can start a change, and no function is run for it. Reading, the Room, questions
// and settling what was already begun go on.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
function rig(writesStopped: boolean) {
  const calls: string[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn): Promise<RpcResult> => {
      calls.push(fn);
      if (fn === "agent_resolve_token") return { data: { connection_id: "50000000-0000-0000-0000-00000000000a", owner_id: "00000000-0000-0000-0000-00000000000a", status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Claude" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
    writesStopped,
  };
  return { deps, calls };
}
const post = (method: string, params: unknown = {}) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, params }) });
const code = (r: { body: unknown }) => (r.body as { code?: string } | null)?.code;

describe("the stop switch for writes", () => {
  it("every method is on exactly one side of it, so a new one cannot slip past unclassified", () => {
    const both = [...STARTS_A_CHANGE, ...GOES_ON_WHEN_STOPPED];
    expect([...both].sort()).toEqual([...AGENT_METHODS].sort());
    expect(new Set(both).size).toBe(both.length);
  });

  it("on: every method that starts a change is refused before any function runs for it", async () => {
    for (const method of STARTS_A_CHANGE) {
      const { deps, calls } = rig(true);
      const r = await handleAgentRequest(post(method), deps);
      expect(code(r), method).toBe("WRITES_STOPPED");
      expect(r.status).toBe(503);
      // The token is read, the limit is counted, the refusal is recorded. Nothing else: no tier asked, no work done.
      expect(calls.filter((c) => !["agent_resolve_token", "agent_rate_take", "access_denied_record"].includes(c)), method).toEqual([]);
    }
  });

  it("on: reading, the Room and questions are never answered with the stop", async () => {
    for (const method of GOES_ON_WHEN_STOPPED) {
      const { deps } = rig(true);
      expect(code(await handleAgentRequest(post(method), deps)), method).not.toBe("WRITES_STOPPED");
    }
  });

  it("off: nothing is answered with the stop", async () => {
    for (const method of AGENT_METHODS) {
      const { deps } = rig(false);
      expect(code(await handleAgentRequest(post(method), deps)), method).not.toBe("WRITES_STOPPED");
    }
  });
});
