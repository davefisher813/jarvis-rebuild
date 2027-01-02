import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { handleMcpRequest, roomLead } from "./mcp";
import { LIMITS } from "./protocol";
import { sha256Hex } from "../canonical";

// 0090: A ROOM MESSAGE GOES WHOLE. The database's half (the checks and the key) is proven in tests/longroom.sh. Delivery is not 0090's:
// what a read, a check-in, a wait and the lead hand over is what the database answered, as before it.
//
// 30 December 2026, the one change to that: a hand-over is paged in BYTES as well as in count (handler.ts, roomBytePage). A message
// still goes whole, never cut, and a lone message goes whole at any size; but a batch whose whole weight passes ROOM_PAGE_BYTES
// is handed over newest-first within the budget and the rest is COUNTED (more, room_more), never silently dropped. The reason is
// tonight's record: reads died mid-transfer at 32,768 bytes again and again while posts and small answers arrived whole, and a
// count alone bounded nothing (200 messages at 50,000 characters is megabytes in one answer). The four tests below that asserted
// a 90,000-byte batch arrives in one answer now assert the page and the count instead; where a batch fits the budget, the old
// assertions stand exactly as written.

const TOKEN = "jarvis_agent_" + "e".repeat(43);
const at = (n: number) => new Date(Date.now() + n * 1000).toISOString();
const msg = (id: string, body: string, n = 0) => ({ id, from: "Dave", from_kind: "user", from_connection: null, to: "everyone", to_name: null, body, at: at(n) });

function rig(answers: Record<string, unknown> = {}, down: string[] = []) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (down.includes(fn)) return { data: null, error: { message: "no such function" } };
      if (fn in answers) return { data: answers[fn], error: null };
      if (fn === "agent_resolve_token") return { data: { connection_id: "c1", owner_id: "o1", status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Duet" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      if (fn === "continuity_room_deliver") return { data: { messages: [] }, error: null };
      return { data: { id: "m1" }, error: null };
    },
    sha256: sha256Hex, correlationId: () => "corr", sleep: async () => {},
  };
  return { deps, calls };
}
const call = (method: string, params: unknown = {}) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, params }) });
const tool = (name: string, args: unknown) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, origin: "https://h.test", bodyText: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });

describe("a Room message goes whole (0090)", () => {
  it("50000 characters reach the database untouched, four bytes each or not, by either door", async () => {
    for (const body of ["x".repeat(LIMITS.roomBody), "語".repeat(LIMITS.roomBody), "\u{1F3C0}".repeat(LIMITS.roomBody / 2)]) {
      const r = rig();
      expect((await handleAgentRequest(call("room.post", { body }), r.deps)).status).toBe(201);
      expect(r.calls.at(-1)!.args.p_body).toBe(body);
      const m = rig();
      expect((await handleMcpRequest(tool("room_post", { body }), m.deps)).body).toMatchObject({ result: { isError: false } });
      expect(m.calls.at(-1)!.args.p_body).toBe(body);
    }
  });

  it("one more is refused before the post, and the refusal names the limit", async () => {
    const r = rig();
    const out = await handleAgentRequest(call("room.post", { body: "x".repeat(50001) }), r.deps);
    expect(out.status).toBe(422);
    expect(out.body).toMatchObject({ code: "INVALID_PAYLOAD", safe_message: "A Room message holds up to 50000 characters; this one has 50001." });
    expect(r.calls.map((c) => c.fn)).not.toContain("continuity_room_post_seat");
    expect((await handleAgentRequest(call("room.post", { body: "x".repeat(300000) }), rig().deps)).body).toMatchObject({ safe_message: "The request is over its limit of 262144 bytes." });
    expect((await handleAgentRequest(call("room.post", { body: "x", purpose: "gossip" }), rig().deps)).body).toMatchObject({ safe_message: "The request didn't match the protocol." });
  });

  it("no other method takes a larger request or a longer text than it did", async () => {
    const out = await handleAgentRequest(call("proposal.submit", { payload: "x".repeat(70000) }), rig().deps);
    expect(out.body).toMatchObject({ code: "INVALID_PAYLOAD", safe_message: "The request is over its limit of 65536 bytes." });
    expect((await handleAgentRequest(call("ruling.record", { ruling: { source_kind: "relayed", scope: "a", title: "t", words: "x".repeat(4001) } }), rig().deps)).status).toBe(422);
  });
});

describe("a database 0090 has not reached still holds 4000, and the refusal says so", () => {
  const REFUSED = { error: "INVALID_PAYLOAD" };
  const said = async (params: unknown, r = rig({ continuity_room_post_seat: REFUSED })) => ((await handleAgentRequest(call("room.post", params), r.deps)).body as { code: string; safe_message: string });

  it("names the old limit and this message's length, counted as the database counts", async () => {
    expect(await said({ body: "x".repeat(4001) })).toEqual({ code: "INVALID_PAYLOAD", safe_message: "This Room still holds 4000 characters a message; this one has 4001.", retryable: false, correlation_id: "corr" });
    expect((await handleAgentRequest(call("room.post", { body: "x".repeat(4001) }), rig({ continuity_room_post_seat: REFUSED }).deps)).status).toBe(422);
    // characters, not UTF-16 units, and without the spaces the database trims
    expect((await said({ body: "\u{1F3C0}".repeat(4500) })).safe_message).toBe("This Room still holds 4000 characters a message; this one has 4500.");
    expect((await said({ body: `  ${"x".repeat(4100)}   ` })).safe_message).toBe("This Room still holds 4000 characters a message; this one has 4100.");
    const tool4000 = await handleMcpRequest(tool("room_post", { body: "x".repeat(9000) }), rig({ continuity_room_post_seat: REFUSED }).deps);
    expect(JSON.stringify(tool4000.body)).toContain("This Room still holds 4000 characters a message; this one has 9000.");
  });

  it("says nothing of the limit when length cannot be the reason", async () => {
    const plain = "The request didn't match the protocol.";
    expect((await said({ body: "x".repeat(4000) })).safe_message).toBe(plain);
    expect((await said({ body: "\u{1F3C0}".repeat(2500) })).safe_message).toBe(plain);
    expect((await said({ body: `${"x".repeat(3990)}${" ".repeat(20)}` })).safe_message).toBe(plain);
    // a time outside the database's window is refused the same way, so a long body with one keeps the plain line
    expect((await said({ body: "x".repeat(4001), as_of: at(-8 * 86400) })).safe_message).toBe(plain);
    expect((await said({ body: "x".repeat(4001), as_of: at(300) })).safe_message).toBe(plain);
    expect((await said({ body: "x".repeat(4001), as_of: at(-60) })).safe_message).toBe("This Room still holds 4000 characters a message; this one has 4001.");
    expect((await said({ body: "x".repeat(4001) }, rig({ continuity_room_post_seat: { error: "NOT_FOUND" } }))).code).toBe("NOT_FOUND");
  });

  it("the older post, on a database without 0083, is named the same", async () => {
    const r = rig({ continuity_room_post: REFUSED }, ["continuity_room_post_seat"]);
    expect((await said({ body: "x".repeat(5000) }, r)).safe_message).toBe("This Room still holds 4000 characters a message; this one has 5000.");
    expect(r.calls.at(-1)!.fn).toBe("continuity_room_post");
  });
});

describe("delivery is not 0090's: what the database hands over is what is answered", () => {
  const three = [msg("a", "a".repeat(30000), 1), msg("b", "b".repeat(30000), 2), msg("c", "c".repeat(30000), 3)];
  const small = [msg("a", "a".repeat(300), 1), msg("b", "b".repeat(300), 2), msg("c", "c".repeat(300), 3)];

  it("a read answers every message it was given, with a cursor or without, and the mark moves to the newest", async () => {
    const r = rig({ continuity_room_read: { messages: small } });
    expect((await handleAgentRequest(call("room.read", { since: at(0) }), r.deps)).body).toEqual({ protocol_version: 1, messages: small });
    expect(r.calls.find((c) => c.fn === "continuity_room_seen")!.args.p_at).toBe(small[2]!.at);
    expect((await handleAgentRequest(call("room.read"), r.deps)).body).toEqual({ protocol_version: 1, messages: small });
  });

  it("a read of a batch too heavy for one answer hands over the newest whole and counts the rest; the mark still moves to the newest", async () => {
    const r = rig({ continuity_room_read: { messages: three } });
    expect((await handleAgentRequest(call("room.read", { since: at(0) }), r.deps)).body).toEqual({ protocol_version: 1, messages: [three[2]], more: 2 });
    expect(r.calls.find((c) => c.fn === "continuity_room_seen")!.args.p_at).toBe(three[2]!.at);
    expect((await handleAgentRequest(call("room.read"), r.deps)).body).toEqual({ protocol_version: 1, messages: [three[2]], more: 2 });
  });

  it("a check-in's room is the database's, whole when it fits; too heavy, the newest page and the count in room_more", async () => {
    const r = rig({ continuity_checkin: { room: small } });
    const body = (await handleAgentRequest(call("checkin"), r.deps)).body as Record<string, unknown>;
    expect(body.room).toEqual(small);
    expect(body).not.toHaveProperty("room_more");
    expect(r.calls.find((c) => c.fn === "continuity_room_seen")!.args.p_at).toBe(small[2]!.at);
    const fat = rig({ continuity_checkin: { room: three } });
    const fatBody = (await handleAgentRequest(call("checkin"), fat.deps)).body as Record<string, unknown>;
    expect(fatBody.room).toEqual([three[2]]);
    expect(fatBody.room_more).toBe(2);
  });

  it("a wait and a lead hand over the whole batch and count nothing, when the batch fits", async () => {
    const waited = (await handleAgentRequest(call("room.wait", { wait_seconds: 0 }), rig({ continuity_room_deliver: { messages: small } }).deps)).body as Record<string, unknown>;
    expect(waited).toMatchObject({ rang: true, messages: small, cursor: small[2]!.at, needs_ack: true });
    expect(waited).not.toHaveProperty("more");
    const led = (await handleAgentRequest(call("board"), rig({ continuity_room_deliver: { messages: small } }).deps)).body as { room: Record<string, unknown> };
    expect(led.room).toEqual({ rang: true, messages: small, cursor: small[2]!.at, needs_ack: true });
  });

  it("a wait and a lead over a batch too heavy for one answer hand over the newest whole and count the rest", async () => {
    const waited = (await handleAgentRequest(call("room.wait", { wait_seconds: 0 }), rig({ continuity_room_deliver: { messages: three } }).deps)).body as Record<string, unknown>;
    expect(waited).toMatchObject({ rang: true, messages: [three[2]], cursor: three[2]!.at, needs_ack: true, more: 2 });
    const led = (await handleAgentRequest(call("board"), rig({ continuity_room_deliver: { messages: three } }).deps)).body as { room: Record<string, unknown> };
    expect(led.room).toEqual({ rang: true, messages: [three[2]], cursor: three[2]!.at, needs_ack: true, more: 2 });
  });

  it("through the connector a long message is told whole once: its opening first, all of it in the JSON", async () => {
    const long = msg("long", "Start here. " + "x".repeat(20000));
    const out = await handleMcpRequest(tool("board", {}), rig({ continuity_room_deliver: { messages: [msg("s", "Short."), long] } }).deps);
    const [lead, json] = (out.body as { result: { content: { text: string }[] } }).result.content.map((c) => c.text);
    expect(lead).toContain("Dave: Short.\nDave: Start here.");
    expect(lead!.endsWith(`all ${long.body.length} characters are in room.messages below, id long]`)).toBe(true);
    expect(lead!.length).toBeLessThan(1000);
    expect((JSON.parse(json!) as { room: { messages: { body: string }[] } }).room.messages[1]!.body).toBe(long.body);
    const old = "y".repeat(4000);
    expect(roomLead({ room: { messages: [msg("o", old)] } })).toBe(`New in the Room before anything else (1):\nDave: ${old}`);
  });

  it("through the connector a lone message over the byte budget still goes whole: the budget pages batches, never cuts a message", async () => {
    const long = msg("long", "Start here. " + "x".repeat(40000));
    const out = await handleMcpRequest(tool("board", {}), rig({ continuity_room_deliver: { messages: [long] } }).deps);
    const [, json] = (out.body as { result: { content: { text: string }[] } }).result.content.map((c) => c.text);
    expect((JSON.parse(json!) as { room: { messages: { body: string }[] } }).room.messages[0]!.body).toBe(long.body);
  });
});
