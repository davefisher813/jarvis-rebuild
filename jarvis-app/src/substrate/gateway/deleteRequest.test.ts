import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { ACTION_OF, AGENT_METHODS, DELETE_KINDS, DELETE_LIMITS, DELETE_OPERATION, PARAM_SCHEMAS, requestPairs } from "./protocol";
import { MCP_TOOLS } from "./mcp";
import { validate } from "../schema";
import { sha256Hex } from "../canonical";

// THE DELETE REQUEST AT THE DOOR (migration 0121, 2 January 2027). The order: "build the agent delete path so the 4 approved HAiGEN junk
// items can be cleaned out". His law stands: delete is never a free power and always a card. So there is still no delete METHOD: an
// assistant asks with `request`, operation record.delete, naming 1 to 20 tasks, reminders or notes by id, kind and the name it saw, and
// the ask goes to its own two database functions (0076's are not touched). The SQL proof is jarvis-core/supabase/tests/agentdelete.sh.

const TOKEN = "jarvis_agent_" + "a".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000a";
const OWNER = "00000000-0000-0000-0000-00000000000a";
const id = (n: number) => `21000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const FOUR = [
  { id: id(1), kind: "task", title: "Test task one" }, { id: id(2), kind: "task", title: "Test task two" },
  { id: id(3), kind: "reminder", title: "Test reminder" }, { id: id(4), kind: "note", title: "Test note" },
];
const PAYLOAD = { items: FOUR, reason: "Left over from testing" };

function rig(who: { mode: string; caps: string[] }, answers: Record<string, unknown> = {}, errors: Record<string, string> = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: who.mode, verified_capabilities: who.caps, auth_epoch: 1, display_name: "Claude" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn in errors) return { data: null, error: { code: errors[fn]! } };
      return { data: fn in answers ? answers[fn] : { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const HELPER = { mode: "help_me", caps: ["read_context", "propose"] };
const ask = (payload: unknown, operation: string = DELETE_OPERATION, more: Record<string, unknown> = {}) => post("request", { request_id: "del-1", operation, payload, ...more });
const asked = (calls: { fn: string }[]) => calls.filter((c) => c.fn === "continuity_request" || c.fn === "continuity_request_delete").map((c) => c.fn);

describe("a delete is asked for, never done", () => {
  it("there is still no method that deletes, and the ask is the `request` he set a tier for", () => {
    expect(AGENT_METHODS.some((m) => /delete|destroy|remove|trash/.test(m))).toBe(false);
    expect(MCP_TOOLS.some((t) => /delete|destroy|remove|trash/.test(t.name))).toBe(false);
    expect(MCP_TOOLS.every((t) => t.annotations.destructiveHint === false)).toBe(true);
    expect(ACTION_OF.request).toBe("request");
    expect(MCP_TOOLS.find((t) => t.name === "request")!.description).toMatch(/record\.delete/);
  });

  it("the ask waits as a card (202) at its own door, with the owner and connection from the token", async () => {
    const { deps, calls } = rig(HELPER, { continuity_request_delete: { id: "r1", status: "pending", approval: "card" } });
    const res = await handleAgentRequest(ask(PAYLOAD), deps);
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ status: "pending", approval: "card" });
    expect(calls[calls.length - 1]).toEqual({ fn: "continuity_request_delete", args: { p_owner: OWNER, p_connection: CONN, p_request: { request_id: "del-1", operation: "record.delete", payload: PAYLOAD } } });
    expect(asked(calls)).toEqual(["continuity_request_delete"]);
  });

  it("the three older operations still go to 0076's own function", async () => {
    const { deps, calls } = rig(HELPER);
    expect((await handleAgentRequest(ask({ text: "Draft the plan" }, "task.create"), deps)).status).toBe(202);
    expect(asked(calls)).toEqual(["continuity_request"]);
  });

  it("his tier is asked first: Never refuses before either function runs", async () => {
    const { deps, calls } = rig(HELPER, { agent_hub_tier: { tier: "never" } });
    const res = await handleAgentRequest(ask(PAYLOAD), deps);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: "POLICY_NEVER" });
    expect(asked(calls)).toEqual([]);
    expect(calls.find((c) => c.fn === "agent_hub_tier")!.args).toMatchObject({ p_action: "request" });
  });

  it("a read-only assistant, or one not verified to propose, is refused before the database", async () => {
    for (const who of [{ mode: "read_only", caps: ["read_context", "propose"] }, { mode: "help_me", caps: ["read_context"] }]) {
      const { deps, calls } = rig(who);
      expect((await handleAgentRequest(ask(PAYLOAD), deps)).status).toBe(403);
      expect(asked(calls)).toEqual([]);
    }
  });

  it("only a task, a reminder or a note can be named", async () => {
    expect([...DELETE_KINDS]).toEqual(["task", "reminder", "note"]);
    const { deps, calls } = rig(HELPER);
    for (const kind of ["event", "person", "contact", "bill", "money", "decision", "chat_message", "project", "goal", ""]) {
      expect((await handleAgentRequest(ask({ items: [{ id: id(1), kind, title: "x" }], reason: "x" }), deps)).status, kind).toBe(422);
    }
    expect(asked(calls)).toEqual([]);
  });

  it("refuses a payload that is not exactly named records and a reason", async () => {
    const { deps, calls } = rig(HELPER);
    const one = { id: id(1), kind: "task", title: "Test task one" };
    const bad: [string, unknown][] = [
      ["no records", { items: [], reason: "x" }],
      ["21 records", { items: Array.from({ length: DELETE_LIMITS.items + 1 }, (_, i) => ({ ...one, id: id(100 + i) })), reason: "x" }],
      ["the same record twice", { items: [one, one], reason: "x" }],
      ["the same record twice, in another case", { items: [{ ...one, id: "ABCDEF00-0000-0000-0000-000000000001" }, { ...one, id: "abcdef00-0000-0000-0000-000000000001" }], reason: "x" }],
      ["no reason", { items: [one] }],
      ["a blank reason", { items: [one], reason: "   " }],
      ["a blank name", { items: [{ ...one, title: "  " }], reason: "x" }],
      ["no name", { items: [{ id: one.id, kind: "task" }], reason: "x" }],
      ["a name past 200", { items: [{ ...one, title: "x".repeat(DELETE_LIMITS.title + 1) }], reason: "x" }],
      ["an id that is not an id", { items: [{ ...one, id: "task-1" }], reason: "x" }],
      ["an extra key on a record", { items: [{ ...one, forever: true }], reason: "x" }],
      ["an extra key on the payload", { items: [one], reason: "x", all: true }],
      ["authority inside the payload", { items: [one], reason: "x", approved: true }],
      ["records that are not a list", { items: one, reason: "x" }],
    ];
    for (const [name, payload] of bad) expect((await handleAgentRequest(ask(payload), deps)).status, name).toBe(422);
    expect(asked(calls)).toEqual([]);
  });

  it("a delete payload under another operation is refused, and so is another payload under this one", async () => {
    const { deps, calls } = rig(HELPER);
    expect((await handleAgentRequest(ask(PAYLOAD, "task.create"), deps)).status).toBe(422);
    expect((await handleAgentRequest(ask(PAYLOAD, "task.update"), deps)).status).toBe(422);
    expect((await handleAgentRequest(ask({ text: "Delete everything" }), deps)).status).toBe(422);
    expect((await handleAgentRequest(ask({ task_id: id(1), basis: { text: "x" }, change: { done: true } }), deps)).status).toBe(422);
    for (const operation of ["task.delete", "event.delete", "record.purge", "record.delete.all"]) expect((await handleAgentRequest(ask(PAYLOAD, operation), deps)).status, operation).toBe(422);
    expect(asked(calls)).toEqual([]);
  });

  it("twenty records, its work and the call's own reason ride through untouched", async () => {
    const { deps, calls } = rig(HELPER);
    const many = { items: Array.from({ length: 20 }, (_, i) => ({ id: id(i + 1), kind: DELETE_KINDS[i % 3], title: `Thing ${i + 1}` })), reason: "Left over from testing" };
    const work = "10000000-0000-0000-0000-00000000000a";
    expect((await handleAgentRequest(ask(many, DELETE_OPERATION, { work_item_id: work, reason: "Said on the call" }), deps)).status).toBe(202);
    expect(calls[calls.length - 1]!.args.p_request).toEqual({ request_id: "del-1", operation: "record.delete", payload: many, work_item_id: work, reason: "Said on the call" });
  });

  it("the database's refusals come back by name: a record that is not his, a replay under other content, his Never", async () => {
    for (const [error, status] of [["NOT_FOUND", 404], ["IDEMPOTENCY_CONFLICT", 409], ["POLICY_NEVER", 403], ["HELD", 423], ["INVALID_PAYLOAD", 422]] as const) {
      const { deps } = rig(HELPER, { continuity_request_delete: { error } });
      const res = await handleAgentRequest(ask(PAYLOAD), deps);
      expect(res.status, error).toBe(status);
      expect(res.body).toMatchObject({ code: error });
    }
    const replay = rig(HELPER, { continuity_request_delete: { id: "r1", status: "pending", replay: true } });
    expect((await handleAgentRequest(ask(PAYLOAD), replay.deps)).status).toBe(200);
  });

  it("preflight for a delete goes to its own function and is never free", async () => {
    const { deps, calls } = rig(HELPER, { continuity_preflight_delete: { operation: "record.delete", allowed: true, approval: "card", refused: null, card_lasts_days: 7 } });
    const res = await handleAgentRequest(post("preflight", { operation: "record.delete" }), deps);
    expect(res.body).toMatchObject({ allowed: true, approval: "card" });
    expect(calls[calls.length - 1]).toEqual({ fn: "continuity_preflight_delete", args: { p_owner: OWNER, p_connection: CONN, p_work: null } });
    await handleAgentRequest(post("preflight", { operation: "task.create" }), deps);
    expect(calls[calls.length - 1]!.fn).toBe("continuity_preflight");
  });

  it("a database without 0121 answers as 0076 always has: not offered, and the ask refused, never a try-again", async () => {
    for (const code of ["404", "PGRST202", "42883"]) {
      const { deps } = rig(HELPER, {}, { continuity_preflight_delete: code, continuity_request_delete: code });
      const pf = await handleAgentRequest(post("preflight", { operation: "record.delete" }), deps);
      expect(pf.status).toBe(200);
      expect(pf.body).toMatchObject({ operation: "record.delete", allowed: false, approval: "none", refused: "NOT_OFFERED" });
      const res = await handleAgentRequest(ask(PAYLOAD), deps);
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ code: "SCOPE_DENIED", retryable: false });
    }
    // A database that did not answer is a different thing, and says so.
    const down = rig(HELPER, {}, { continuity_request_delete: "503" });
    expect((await handleAgentRequest(ask(PAYLOAD), down.deps)).status).toBe(503);
  });

  it("the pairing rule by itself", () => {
    expect(validate({ request_id: "a", operation: DELETE_OPERATION, payload: PAYLOAD }, PARAM_SCHEMAS.request).ok).toBe(true);
    expect(requestPairs(DELETE_OPERATION, PAYLOAD)).toBe(true);
    expect(requestPairs("task.create", { text: "x" })).toBe(true);
    expect(requestPairs("task.create", PAYLOAD)).toBe(false);
    expect(requestPairs(DELETE_OPERATION, { text: "x" })).toBe(false);
    expect(requestPairs(DELETE_OPERATION, { items: [], reason: "x" })).toBe(false);
  });
});
