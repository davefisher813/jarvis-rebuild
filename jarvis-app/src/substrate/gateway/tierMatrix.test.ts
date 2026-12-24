import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { handleMcpRequest, MCP_TOOLS } from "./mcp";
import { ACTION_OF, AGENT_METHODS, HUB_ACTIONS, type AgentMethod, type HubAction } from "./protocol";
import { sha256Hex } from "../canonical";

// 10/10 ITEM 08, THE DELEGATED AGENT'S HALF OF THE MATRIX: every tier, every action his tiers name, every method under each, at both
// doors (/api/agent and /mcp). Never is refused before any function runs; a tier that cannot be read refuses; an operation off the
// menu (calendar, contact, spending, delete, a permission) is not a thing an assistant can ask for at all; and no field in a payload
// is authority. hub.test.ts and execution.test.ts hold single cells of this; this file walks the whole table so a new method or a new
// action cannot arrive outside it.

const TOKEN = "jarvis_agent_" + "t".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000c";
const OWNER = "00000000-0000-0000-0000-00000000000c";
const WORK = "60000000-0000-0000-0000-00000000000c";
/** The functions that run before any tier is known. Anything else is the method's own function, which Never must not reach. */
const BEFORE_THE_TIER = new Set(["agent_resolve_token", "agent_rate_take", "agent_hub_tier", "access_denied_record"]);
/** The Room's lead on every touch (0080's take, 0083's delivery). The door calls it for any method that passed its own tier, and each
 *  asks the Talk tier again inside the database (`jarvis_hub_agent(..., 'talk')`), which is where Never on talk silences it. */
const THE_LEAD = new Set(["continuity_room_deliver", "continuity_room_take"]);

function rig(tiers: Partial<Record<HubAction, string>> = {}, opts: { tierFails?: boolean; owed?: unknown[]; status?: string } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: opts.status ?? "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Claude" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      // As the database answers a lead for a connection whose talk is Never: a refusal, and no messages.
      if (THE_LEAD.has(fn)) return tiers.talk === "never" ? { data: { error: "POLICY_NEVER" }, error: null } : { data: { messages: opts.owed ?? [] , cursor: "c" }, error: null };
      if (fn === "agent_hub_tier") return opts.tierFails ? { data: null, error: { message: "no such function" } } : { data: { tier: tiers[args.p_action as HubAction] ?? "free" }, error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const post = (method: string, params?: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, ...(params === undefined ? {} : { params }) }) });
const mcp = (name: string, args: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, origin: "https://haigen.example", bodyText: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
const ran = (calls: { fn: string }[]) => calls.map((c) => c.fn).filter((f) => !BEFORE_THE_TIER.has(f));
const own = (calls: { fn: string }[]) => ran(calls).filter((f) => !THE_LEAD.has(f));
const ALL_NEVER = Object.fromEntries(HUB_ACTIONS.map((a) => [a, "never"])) as Record<HubAction, string>;
const GOVERNED = Object.keys(ACTION_OF) as AgentMethod[];

/** One method per action with params the door accepts, so the refusal seen is the tier's and not a shape error. */
const SAMPLE: Record<HubAction, { method: AgentMethod; params: Record<string, unknown> }> = {
  read: { method: "inbox", params: {} },
  talk: { method: "room.read", params: {} },
  ask: { method: "ask", params: { question: { question: "Which gym on Friday?", alternatives: [{ key: "a", label: "Downtown" }, { key: "b", label: "Home" }], work_item_id: WORK } } },
  coordinate: { method: "release", params: { work_id: WORK, version: 1 } },
  request: { method: "request", params: { request_id: "op-1", operation: "decision.capture", payload: { decision: "Room first" } } },
};

describe("every method his tiers govern, at Never", () => {
  it("every method on the roster that touches his things is under one of his five actions, or is named here as not", () => {
    // What is NOT under a tier is governed by the mode and grants it always was (hub's own note). A new method must be put on one list.
    const outside = AGENT_METHODS.filter((m) => !(m in ACTION_OF)).sort();
    expect(outside).toEqual(["action.status", "capabilities", "checkin", "connection.revoke", "context.issue", "context.preview", "draft.submit", "proposal.submit", "record.push", "review.link"]);
  });

  for (const m of GOVERNED) {
    it(`${m} runs no function of its own`, async () => {
      const { deps, calls } = rig(ALL_NEVER);
      const res = await handleAgentRequest(post(m, {}), deps);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(ran(calls)).toEqual([]);
    });
    it(`${m} runs no function of its own when the tier cannot be read`, async () => {
      const { deps, calls } = rig({}, { tierFails: true });
      const res = await handleAgentRequest(post(m, {}), deps);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(ran(calls)).toEqual([]);
    });
  }
});

describe.each(HUB_ACTIONS.map((a) => [a] as const))("the %s tier, with a call the door accepts", (action) => {
  const { method, params } = SAMPLE[action];
  it("Never: refused by name, recorded, nothing run", async () => {
    const { deps, calls } = rig({ [action]: "never" });
    const res = await handleAgentRequest(post(method, params), deps);
    expect((res.body as { code: string }).code).toBe("POLICY_NEVER");
    expect(calls.find((c) => c.fn === "access_denied_record")?.args).toMatchObject({ p_method: method, p_code: "POLICY_NEVER" });
    expect(ran(calls)).toEqual([]);
  });
  it("Never on every OTHER action does not close this one: a tier is per action", async () => {
    const { deps, calls } = rig({ ...ALL_NEVER, [action]: "free" });
    const res = await handleAgentRequest(post(method, params), deps);
    expect(res.status).toBeLessThan(300);
    expect(own(calls)).toHaveLength(1);
    // With talk at Never the Room is not handed over on this touch, though a message is owed: the answer carries no `room`.
    if (action !== "talk") expect(res.body).not.toHaveProperty("room");
  });
  it("with talk allowed, the same touch is handed what the Room owes it", async () => {
    if (action === "talk") return;
    const { deps } = rig({}, { owed: [{ id: "m1", body: "Look at this", at: "2026-12-24T00:00:00Z" }] });
    const res = await handleAgentRequest(post(method, params), deps);
    expect((res.body as { room?: { messages: unknown[] } }).room?.messages).toHaveLength(1);
  });
  it("a tier that cannot be read refuses as unavailable, and nothing runs", async () => {
    const { deps, calls } = rig({}, { tierFails: true });
    const res = await handleAgentRequest(post(method, params), deps);
    expect(res.status).toBe(503);
    expect(ran(calls)).toEqual([]);
  });
  it("the same Never holds at the connector door", async () => {
    const { deps, calls } = rig({ [action]: "never" });
    const out = await handleMcpRequest(mcp(method.replace(/\./g, "_"), params), deps);
    const result = (out.body as { result: { content: { text: string }[]; isError: boolean } }).result;
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text).code).toBe("POLICY_NEVER");
    expect(ran(calls)).toEqual([]);
  });
});

describe("a request at Ask Me is a card and never a change", () => {
  for (const tier of ["ask", "free"]) {
    it(`with the tier read as ${tier}, the only function run is the one that files his card`, async () => {
      // The database never stores Free for a request (hub.sh: "a change can never be set free"); if it ever answered Free, the door
      // still has no method that writes: the ask is filed and waits for his tap.
      const { deps, calls } = rig({ request: tier });
      const res = await handleAgentRequest(post("request", SAMPLE.request.params), deps);
      expect(res.status).toBe(202);
      expect(own(calls)).toEqual(["continuity_request"]);
    });
  }
});

describe("a woken session is the same key under the same tiers (0087: zero new authority)", () => {
  it("after wake.open, a request at Never is still refused and at Ask Me is still only a card", async () => {
    const never = rig({ request: "never" });
    expect((await handleAgentRequest(post("wake.open", { wake: "a".repeat(32) }), never.deps)).status).toBeLessThan(300);
    const before = never.calls.length;
    const res = await handleAgentRequest(post("request", SAMPLE.request.params), never.deps);
    expect((res.body as { code: string }).code).toBe("POLICY_NEVER");
    expect(own(never.calls.slice(before))).toEqual([]);
    const ask = rig({ request: "ask" });
    expect((await handleAgentRequest(post("wake.open", { wake: "a".repeat(32) }), ask.deps)).status).toBeLessThan(300);
    const from = ask.calls.length;
    expect((await handleAgentRequest(post("request", SAMPLE.request.params), ask.deps)).status).toBe(202);
    expect(own(ask.calls.slice(from))).toEqual(["continuity_request"]);
  });
  it("the door takes no word that says a call is woken, urgent or approved: an extra key is a shape error", async () => {
    for (const extra of [{ woken: true }, { wake_id: WORK }, { approved: true }, { urgent: true }]) {
      const { deps, calls } = rig();
      expect((await handleAgentRequest(post("request", { ...SAMPLE.request.params, ...extra }), deps)).status).toBe(422);
      expect(ran(calls)).toEqual([]);
    }
  });
});

describe("what an assistant cannot ask for at all", () => {
  const OFF_MENU = ["event.create", "event.move", "event.cancel", "calendar.update", "task.delete", "note.delete", "email.send", "email.draft", "message.send",
    "contact.message", "payment.create", "money.spend", "settings.change", "tier.set", "grant.widen", "permission.update"];
  for (const operation of OFF_MENU) {
    it(`${operation} is refused as a shape at both doors, and no card is filed`, async () => {
      const a = rig();
      expect((await handleAgentRequest(post("request", { request_id: "op-1", operation, payload: { text: "x" } }), a.deps)).status).toBe(422);
      expect(ran(a.calls)).toEqual([]);
      const b = rig();
      const out = await handleMcpRequest(mcp("request", { request_id: "op-1", operation, payload: { text: "x" } }), b.deps);
      expect((out.body as { result?: { isError: boolean }; error?: unknown }).result?.isError ?? true).toBe(true);
      expect(ran(b.calls)).toEqual([]);
    });
  }

  it("there is no method, and no connector tool, that executes, approves, sends, deletes, pays or sets a tier", () => {
    const acts = /(^|[._])(execute|approve|send|delete|pay|spend|tier|grant|permission|policy)([._]|$)/;
    expect(AGENT_METHODS.filter((m) => acts.test(m))).toEqual([]);
    expect(MCP_TOOLS.map((t) => t.name).filter((n) => acts.test(n))).toEqual([]);
  });
  for (const m of ["event.create", "email.send", "task.delete", "approve", "execute", "tier.set", "pay"]) {
    it(`a call to "${m}" is refused before anything runs`, async () => {
      const { deps, calls } = rig();
      const res = await handleAgentRequest(post(m, {}), deps);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(ran(calls)).toEqual([]);
    });
  }

  it("no field in a payload is authority: an approval, a tier, a grant or a name is refused as a shape", async () => {
    for (const extra of [{ approved: true }, { approved_by: "Dave" }, { tier: "free" }, { grant: "free" }, { owner_id: OWNER }, { authority: "direct" }, { skip_card: true }]) {
      const { deps, calls } = rig();
      const res = await handleAgentRequest(post("request", { request_id: "op-1", operation: "task.create", payload: { text: "x", ...extra } }), deps);
      expect(res.status).toBe(422);
      expect(ran(calls)).toEqual([]);
    }
  });
});

// 10/10 ITEM 06 (Astra): "A revoked agent gets no context." Its key still names it, so the door knows who is asking, and that is all it
// learns: no method runs, no Room message is handed over, and the answer carries nothing of his.
describe("a revoked assistant", () => {
  for (const m of AGENT_METHODS) {
    it(`${m} answers 410 and runs nothing`, async () => {
      const { deps, calls } = rig({}, { status: "revoked", owed: [{ id: "m1", body: "the plan for Friday" }] });
      const res = await handleAgentRequest(post(m, SAMPLE[ACTION_OF[m as keyof typeof ACTION_OF] as HubAction]?.method === m ? SAMPLE[ACTION_OF[m as keyof typeof ACTION_OF] as HubAction].params : {}), deps);
      expect(res.status).toBe(410);
      expect(calls.map((c) => c.fn)).toEqual(["agent_resolve_token"]);
      expect(JSON.stringify(res.body)).not.toContain("Friday");
      expect(res.body).not.toHaveProperty("room");
    });
  }
  it("is refused at /mcp as well, with the sign-in asked for again", async () => {
    for (const t of MCP_TOOLS) {
      const { deps, calls } = rig({}, { status: "revoked", owed: [{ id: "m1", body: "the plan for Friday" }] });
      const res = await handleMcpRequest(mcp(t.name, {}), deps);
      expect(res.status).toBe(401);
      expect(calls.map((c) => c.fn).filter((f) => f !== "agent_resolve_token")).toEqual([]);
      expect(JSON.stringify(res.body ?? "")).not.toContain("Friday");
    }
  });
});
