import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { ACTION_OF, AGENT_METHODS, LIMITS, PARAM_SCHEMAS } from "./protocol";
import { validate } from "../schema";
import { sha256Hex } from "../canonical";

// THE DOORBELL (Dave's order of 20 December, with his addition the same day): room.wait is held open and answers the moment a Room
// message for this connection lands, from Dave or from another agent, never the agent's own; otherwise it answers rang:false when
// the wait runs out and the agent reopens it with the cursor. A fake room stands in for agent_room_message and applies
// jarvis_room_visible (0078) exactly: to everyone, to this connection, or its own. The fake clock moves only when the handler sleeps.

const OWNER = "00000000-0000-0000-0000-00000000000a";
const A = { token: "jarvis_agent_" + "a".repeat(43), conn: "50000000-0000-0000-0000-00000000000a", name: "Alfred" };
// Concurrent holds name their line (the cursor an earlier call handed back); two calls started together without one would each
// draw "now" at their own first look.
const T0 = "2026-12-20T08:59:59Z";
const B = { token: "jarvis_agent_" + "b".repeat(43), conn: "50000000-0000-0000-0000-00000000000b", name: "Astra" };

interface Msg { id: string; from_kind: "user" | "agent"; from_connection: string | null; to: "everyone" | "agent" | "dave"; to_connection: string | null; body: string; at: string }

function world(opts: { talk?: Record<string, string> } = {}) {
  let clock = Date.parse("2026-12-20T09:00:00Z");
  let seq = 0;
  const room: Msg[] = [];
  const hooks: { atMs: number; run: () => void }[] = [];
  const reads: Record<string, number> = {};
  const stamp = () => new Date(clock).toISOString().replace("Z", `${String(++seq).padStart(3, "0")}+00:00`);
  const post = (m: Omit<Msg, "id" | "at">) => room.push({ ...m, id: `m${room.length + 1}`, at: stamp() });
  const dave = (body: string, to?: typeof A) => post({ from_kind: "user", from_connection: null, to: to ? "agent" : "everyone", to_connection: to?.conn ?? null, body });
  const agent = (from: typeof A, body: string, to?: typeof A | "dave") =>
    post({ from_kind: "agent", from_connection: from.conn, to: to === "dave" ? "dave" : to ? "agent" : "everyone", to_connection: to && to !== "dave" ? to.conn : null, body });
  const visible = (m: Msg, conn: string) => m.to === "everyone" || m.to_connection === conn || m.from_connection === conn;
  const at = (ms: number, run: () => void) => hooks.push({ atMs: clock + ms, run });

  const deps = (who: typeof A): GatewayDeps => ({
    rpc: async (fn, args): Promise<RpcResult> => {
      if (fn === "agent_resolve_token") return { data: { connection_id: who.conn, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context"], auth_epoch: 1, display_name: who.name }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: opts.talk?.[who.conn] ?? "free" }, error: null };
      if (fn === "continuity_room_read") {
        if (opts.talk?.[who.conn] === "never") return { data: { error: "POLICY_NEVER" }, error: null };
        reads[who.conn] = (reads[who.conn] ?? 0) + 1;
        const since = args.p_since as string | null;
        const mine = room.filter((m) => args.p_connection === who.conn && visible(m, who.conn) && (since === null || m.at > since));
        return { data: { messages: mine.slice(-(args.p_limit as number)) }, error: null };
      }
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
    now: () => new Date(clock),
    sleep: async (ms) => {
      clock += ms;
      for (const h of hooks.splice(0).filter((x) => { if (x.atMs <= clock) return true; hooks.push(x); return false; })) h.run();
      await Promise.resolve();
    },
  });
  const wait = (who: typeof A, params: Record<string, unknown> = {}) =>
    handleAgentRequest({ method: "POST", authorization: `Bearer ${who.token}`, bodyText: JSON.stringify({ protocol_version: 1, method: "room.wait", params }) }, deps(who))
      .then((r) => ({ ...r, b: r.body as { rang?: boolean; messages?: Msg[]; cursor?: string | null; code?: string } }));
  return { dave, agent, wait, at, reads, now: () => clock };
}

describe("the doorbell, room.wait", () => {
  it("is on the roster under the Room's talk tier, holds at most 20 seconds, and takes only a cursor and a wait", () => {
    expect(AGENT_METHODS).toContain("room.wait");
    expect(ACTION_OF["room.wait"]).toBe("talk");
    expect(LIMITS.waitSeconds).toBeLessThan(25);
    const S = PARAM_SCHEMAS["room.wait"];
    expect(validate({}, S).ok).toBe(true);
    expect(validate({ since: "2026-12-20T09:00:00.123456+00:00", wait_seconds: 20 }, S).ok).toBe(true);
    expect(validate({ wait_seconds: 21 }, S).ok).toBe(false);
    expect(validate({ since: "now" }, S).ok).toBe(false);
    expect(validate({ connection: A.conn }, S).ok).toBe(false);
  });

  it("held open, it returns the moment Dave posts, with his message and a cursor", async () => {
    const w = world();
    w.dave("Earlier, already read");
    const start = w.now();
    w.at(3000, () => w.dave("Alfred, look at the catalog"));
    const r = await w.wait(A);
    expect(r.status).toBe(200);
    expect(r.b.rang).toBe(true);
    expect(r.b.messages!.map((m) => m.body)).toEqual(["Alfred, look at the catalog"]);
    expect(w.now() - start).toBe(3000);
    expect(r.b.cursor).toBe(r.b.messages?.[0]?.at);
  });

  it("stays quiet when nobody posts: rang false after the wait, and the cursor carries over to the reopened call", async () => {
    const w = world();
    w.dave("Before");
    const start = w.now();
    const r = await w.wait(A, { wait_seconds: 5 });
    expect(r.b).toMatchObject({ rang: false, messages: [] });
    expect(w.now() - start).toBeLessThanOrEqual(5000);
    // Posted between two calls: the reopened call with the cursor still rings for it.
    w.dave("Between calls");
    const again = await w.wait(A, { since: r.b.cursor, wait_seconds: 5 });
    expect(again.b.rang).toBe(true);
    expect(again.b.messages!.map((m) => m.body)).toEqual(["Between calls"]);
  });

  it("a second connection gets its own ping: everyone rings both, a message to one rings only that one", async () => {
    const w = world();
    w.at(2000, () => w.dave("Everyone: standup"));
    const [a, b] = await Promise.all([w.wait(A, { since: T0 }), w.wait(B, { since: T0 })]);
    expect(a.b.rang && b.b.rang).toBe(true);
    expect(a.b.messages?.[0]?.body).toBe("Everyone: standup");
    expect(b.b.messages?.[0]?.body).toBe("Everyone: standup");

    w.at(2000, () => w.dave("Astra only", B));
    const [a2, b2] = await Promise.all([w.wait(A, { since: a.b.cursor, wait_seconds: 6 }), w.wait(B, { since: b.b.cursor, wait_seconds: 6 })]);
    expect(b2.b.rang).toBe(true);
    expect(b2.b.messages!.map((m) => m.body)).toEqual(["Astra only"]);
    expect(a2.b.rang).toBe(false);
  });

  it("rings between agents too, and never for the agent's own message", async () => {
    const w = world();
    w.at(1000, () => w.agent(A, "Astra, take the review", B));
    const [a, b] = await Promise.all([w.wait(A, { since: T0, wait_seconds: 4 }), w.wait(B, { since: T0, wait_seconds: 4 })]);
    expect(b.b.rang).toBe(true);
    expect(b.b.messages?.[0]).toMatchObject({ body: "Astra, take the review", from_connection: A.conn });
    expect(a.b.rang).toBe(false);

    // An agent's post to everyone rings every other agent, not its author; a post to Dave only rings no agent.
    w.at(1000, () => w.agent(B, "Review started"));
    const [a3, b3] = await Promise.all([w.wait(A, { since: a.b.cursor, wait_seconds: 4 }), w.wait(B, { since: b.b.cursor, wait_seconds: 4 })]);
    expect(a3.b.rang).toBe(true);
    expect(b3.b.rang).toBe(false);
    w.at(1000, () => w.agent(A, "Dave, a private note", "dave"));
    const b4 = await w.wait(B, { since: b3.b.cursor, wait_seconds: 3 });
    expect(b4.b.rang).toBe(false);
  });

  it("the Room closed by policy gets no ping: Never is refused before the call is held", async () => {
    const w = world({ talk: { [B.conn]: "never" } });
    w.at(1000, () => w.dave("Everyone"));
    const [a, b] = await Promise.all([w.wait(A, { since: T0, wait_seconds: 3 }), w.wait(B, { since: T0, wait_seconds: 3 })]);
    expect(a.b.rang).toBe(true);
    expect(b.status).toBe(403);
    expect(b.b.code).toBe("POLICY_NEVER");
    expect(w.reads[B.conn] ?? 0).toBe(0);
  });

  it("a tier turned to Never while the call is held ends it with POLICY_NEVER, not a ring", async () => {
    const talk: Record<string, string> = {};
    const w = world({ talk });
    w.at(1000, () => { talk[A.conn] = "never"; });
    w.at(2000, () => w.dave("After the switch"));
    const r = await w.wait(A, { wait_seconds: 5 });
    expect(r.status).toBe(403);
    expect(r.b.code).toBe("POLICY_NEVER");
  });

  it("a deploy that hands in no timer answers UNAVAILABLE rather than spin: the timer lives at the edge, never in the substrate", async () => {
    const deps: GatewayDeps = {
      rpc: async (fn): Promise<RpcResult> => fn === "agent_resolve_token"
        ? { data: { connection_id: A.conn, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: [], auth_epoch: 1, display_name: "Alfred" }, error: null }
        : fn === "agent_rate_take" ? { data: true, error: null } : fn === "agent_hub_tier" ? { data: { tier: "free" }, error: null } : { data: { messages: [] }, error: null },
      sha256: sha256Hex,
      correlationId: () => "corr-1",
    };
    const r = await handleAgentRequest({ method: "POST", authorization: `Bearer ${A.token}`, bodyText: JSON.stringify({ protocol_version: 1, method: "room.wait", params: {} }) }, deps);
    expect(r.status).toBe(503);
  });
});
