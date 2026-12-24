import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { ACTION_OF, AGENT_METHODS } from "./protocol";
import { handleMcpRequest } from "./mcp";
import { sha256Hex } from "../canonical";

// The automatic intake at the gateway (0093; Dave, 24 December 2026: "when an agent goes into HAiGEN there's a handful of things it
// automatically does initially, right away"). The SQL is proven on real Postgres in tests/intake.sh and the reading in src/intake; here,
// that check-in LEADS with it, that it can never fail a check-in, and that what cannot be read is said so and never shown as empty.

const OWNER = "00000000-0000-0000-0000-00000000000a";
const CONN = "60000000-0000-0000-0000-00000000000b";
const TOKEN = "jarvis_agent_" + "e".repeat(43);
const KEY = "task:10000000-0000-4000-8000-000000000001";

function rig(answers: Record<string, unknown> = {}, over: Partial<GatewayDeps> = {}, fail: string[] = []) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, agent_display: "Dot" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      if (fail.includes(fn)) return { data: null, error: { code: "42883" } };
      if (fn in answers) return { data: answers[fn], error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
    now: () => new Date("2030-01-02T03:04:05Z"),
    intake: (rows, nowMs) => ({ built_from: rows, at: nowMs }),
    ...over,
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const last = (calls: { fn: string; args: Record<string, unknown> }[], fn: string) => calls.filter((c) => c.fn === fn).at(-1)?.args;

describe("the intake at check-in", () => {
  it("leads what an assistant is handed: the first key of the body, built from his rows at this moment", async () => {
    const { deps, calls } = rig({ continuity_checkin: { agent: "Dot", room: [], inbox: {} }, intake_rows: { version: 1, items: [] } });
    const out = await handleAgentRequest(post("checkin"), deps);
    expect(out.status).toBe(200);
    expect(Object.keys(out.body as object)[0]).toBe("intake");
    expect((out.body as { intake: unknown }).intake).toEqual({ built_from: { version: 1, items: [] }, at: Date.parse("2030-01-02T03:04:05Z") });
    expect(last(calls, "intake_rows")).toEqual({ p_owner: OWNER, p_connection: CONN });
    expect((out.body as { agent: string; receipt: unknown }).agent).toBe("Dot");
    expect((out.body as { receipt: unknown }).receipt).toBeTruthy();
  });
  it("a database without 0093 never fails the check-in: the intake says it could not be read, in words that are not 'empty'", async () => {
    const { deps } = rig({ continuity_checkin: { agent: "Dot", room: [] } }, {}, ["intake_rows"]);
    const out = await handleAgentRequest(post("checkin"), deps);
    expect(out.status).toBe(200);
    expect((out.body as { intake: { state: string; reason: string } }).intake).toEqual({ state: "unavailable", reason: "His day could not be read just now; this is not the same as nothing being there" });
  });
  it("a reading that throws is the same: unavailable, and the check-in stands", async () => {
    const { deps } = rig({ continuity_checkin: { agent: "Dot", room: [] } }, { intake: () => { throw new Error("boom"); } });
    const out = await handleAgentRequest(post("checkin"), deps);
    expect(out.status).toBe(200);
    expect((out.body as { intake: { state: string } }).intake.state).toBe("unavailable");
  });
  it("a deploy that hands in no reader says so", async () => {
    const { deps, calls } = rig({ continuity_checkin: { agent: "Dot", room: [] } }, { intake: undefined });
    const out = await handleAgentRequest(post("checkin"), deps);
    expect((out.body as { intake: { state: string } }).intake.state).toBe("unavailable");
    expect(calls.some((c) => c.fn === "intake_rows")).toBe(false);
  });
  it("a refused check-in learns nothing of his day", async () => {
    const { deps, calls } = rig({ continuity_checkin: { error: "CONNECTION_REVOKED" } });
    const out = await handleAgentRequest(post("checkin"), deps);
    expect(out.status).not.toBe(200);
    expect(calls.some((c) => c.fn === "intake_rows")).toBe(false);
    expect(JSON.stringify(out.body)).not.toContain("intake");
  });
});

describe("the intake's three methods", () => {
  it("are on the roster under Read, so Never for reading closes all three", () => {
    for (const m of ["intake", "intake.answer", "intake.section"] as const) {
      expect(AGENT_METHODS).toContain(m);
      expect(ACTION_OF[m]).toBe("read");
    }
  });
  it("intake reads it again without a check-in", async () => {
    const { deps, calls } = rig({ intake_rows: { version: 1 } });
    const out = await handleAgentRequest(post("intake", {}), deps);
    expect(out.status).toBe(200);
    expect((out.body as { intake: { built_from: unknown } }).intake.built_from).toEqual({ version: 1 });
    expect(calls.some((c) => c.fn === "continuity_checkin")).toBe(false);
  });
  it("intake.answer reaches its function with the owner and connection from the key, never from the body", async () => {
    const { deps, calls } = rig({ intake_answer: { ok: true, key: KEY, disposition: "raised" } });
    const out = await handleAgentRequest(post("intake.answer", { key: KEY, rev: "r1", disposition: "raised" }), deps);
    expect(out.status).toBe(200);
    expect(last(calls, "intake_answer")).toEqual({ p_owner: OWNER, p_connection: CONN, p_key: KEY, p_rev: "r1", p_disposition: "raised", p_reason: null, p_until: null });
    await handleAgentRequest(post("intake.answer", { key: KEY, rev: "r1", disposition: "later", until: "2030-01-03T09:00:00Z", reason: "After his trip" }), deps);
    expect(last(calls, "intake_answer")).toMatchObject({ p_disposition: "later", p_until: "2030-01-03T09:00:00Z", p_reason: "After his trip" });
  });
  it("refuses a key that is not a finding's, a disposition nobody defined and an owner slipped into the body, before the database", async () => {
    const { deps, calls } = rig();
    for (const params of [
      { key: "note:10000000-0000-4000-8000-000000000001", rev: "r", disposition: "raised" },
      { key: KEY, rev: "r", disposition: "done" },
      { key: KEY, rev: "r", disposition: "raised", owner_id: "someone" },
      { key: "task:1; drop table item", rev: "r", disposition: "raised" },
    ]) expect((await handleAgentRequest(post("intake.answer", params), deps)).status).toBe(422);
    expect(calls.some((c) => c.fn === "intake_answer")).toBe(false);
  });
  it("a clash is answered by its two events", async () => {
    const { deps, calls } = rig();
    const clash = "clash:10000000-0000-4000-8000-000000000001+10000000-0000-4000-8000-000000000002";
    expect((await handleAgentRequest(post("intake.answer", { key: clash, rev: "a+b", disposition: "raised" }), deps)).status).toBe(200);
    expect(last(calls, "intake_answer")!.p_key).toBe(clash);
  });
  it("intake.section sets the assistant's own lines: six at most, each short", async () => {
    const { deps, calls } = rig({ intake_section_set: { ok: true, lines: 2 } });
    expect((await handleAgentRequest(post("intake.section", { lines: ["Recruiting and work email", "Calendar and commute"] }), deps)).status).toBe(200);
    expect(last(calls, "intake_section_set")).toEqual({ p_owner: OWNER, p_connection: CONN, p_lines: ["Recruiting and work email", "Calendar and commute"] });
    expect((await handleAgentRequest(post("intake.section", { lines: Array(7).fill("x") }), deps)).status).toBe(422);
    expect((await handleAgentRequest(post("intake.section", { lines: ["x".repeat(161)] }), deps)).status).toBe(422);
  });
});

describe("the MCP door says the routine out loud", () => {
  it("check-in's own description tells an assistant to go through the intake first, and the three tools are offered", async () => {
    const { deps } = rig();
    const res = await handleMcpRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }), origin: "https://app.example" }, deps);
    const tools = ((res.body as { result: { tools: { name: string; description: string }[] } }).result.tools);
    const by = new Map(tools.map((t) => [t.name, t.description]));
    expect(by.get("checkin")).toMatch(/leads with `intake`/);
    expect(by.get("checkin")).toMatch(/go through the intake first/);
    for (const n of ["intake", "intake_answer", "intake_section"]) expect(by.has(n)).toBe(true);
    expect(by.get("intake")).toMatch(/never the same as empty/);
  });
});
