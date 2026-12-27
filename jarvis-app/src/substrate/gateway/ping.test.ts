import { describe, it, expect } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { handleMcpRequest, ROOM_EVENT, roomLead } from "./mcp";
import { sha256Hex } from "../canonical";

// THE PING (Dave, 20 December 2026: "Can you make it so agents receive messages immediately. Like it pings them. So they look.").
// The real timing is measured against Postgres in jarvis-core/supabase/tests/roomping.sh; this holds the shape in the gateway.

const OWNER = "00000000-0000-0000-0000-00000000000a";
const CONN = "50000000-0000-0000-0000-00000000000a";
const TOKEN = "jarvis_agent_" + "a".repeat(43);
const MSG = { id: "m1", from: "Dave", from_kind: "user", from_connection: null, to: "everyone", to_connection: null, to_name: null, body: "Look at this.", at: "2026-12-20T09:00:01.000001+00:00" };

function rig(answers: Record<string, (args: Record<string, unknown>) => RpcResult> = {}) {
  const calls: string[] = [];
  let slept = 0;
  const deps: GatewayDeps = {
    rpc: async (fn, args) => {
      calls.push(fn);
      if (answers[fn]) return answers[fn](args);
      if (fn === "agent_resolve_token") return { data: { connection_id: CONN, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context"], auth_epoch: 1, display_name: "Duet" }, error: null };
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: "free" }, error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr",
    sleep: async () => { slept++; },
  };
  return { deps, calls, slept: () => slept };
}
const call = (method: string, params: unknown = {}) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method, params }) });

describe("the ping", () => {
  it("a held wait is held by the database (0080), answers the moment it returns, never sleeps, and marks the Room seen", async () => {
    const r = rig({ continuity_room_await: () => ({ data: { messages: [MSG] }, error: null }) });
    const out = await handleAgentRequest(call("room.wait", { since: "2026-12-20T09:00:00Z" }), r.deps);
    expect((out.body as { rang: boolean; messages: unknown[]; cursor: string })).toMatchObject({ rang: true, messages: [MSG], cursor: MSG.at });
    expect(r.slept()).toBe(0);
    expect(r.calls).toContain("continuity_room_seen");
    expect(r.calls).not.toContain("continuity_room_read");
  });

  it("a database without 0080 falls back to looking once a second, as the doorbell always did", async () => {
    const r = rig({ continuity_room_await: () => ({ data: null, error: { code: "404" } }), continuity_room_read: () => ({ data: { messages: [] }, error: null }) });
    const out = await handleAgentRequest(call("room.wait", { since: "2026-12-20T09:00:00Z", wait_seconds: 2 }), r.deps);
    expect((out.body as { rang: boolean }).rang).toBe(false);
    expect(r.calls).toContain("continuity_room_read");
  });

  it("a tier turned to Never while the database holds the wait ends it", async () => {
    const r = rig({ continuity_room_await: () => ({ data: { error: "POLICY_NEVER" }, error: null }) });
    const out = await handleAgentRequest(call("room.wait", { since: "2026-12-20T09:00:00Z" }), r.deps);
    expect((out.body as { code: string }).code).toBe("POLICY_NEVER");
  });

  it("any other touch leads with what reached the Room since the assistant last heard, before the call's own answer", async () => {
    const r = rig({ continuity_room_take: () => ({ data: { messages: [MSG], cursor: MSG.at }, error: null }), continuity_board: () => ({ data: { board: [] }, error: null }) });
    const out = await handleAgentRequest(call("board"), r.deps);
    expect(Object.keys(out.body as object)[0]).toBe("room");
    expect(out.body).toMatchObject({ room: { rang: true, messages: [MSG], cursor: MSG.at }, board: [] });
    expect(r.calls.indexOf("continuity_room_take")).toBeLessThan(r.calls.indexOf("continuity_board"));
  });

  it("nothing waiting, or a database without 0080, leaves every answer exactly as it was", async () => {
    const quiet = rig({ continuity_room_take: () => ({ data: { messages: [] }, error: null }), continuity_board: () => ({ data: { board: [] }, error: null }) });
    expect(Object.keys((await handleAgentRequest(call("board"), quiet.deps)).body as object)).not.toContain("room");
    const old = rig({ continuity_room_take: () => ({ data: null, error: { code: "404" } }), continuity_board: () => ({ data: { board: [] }, error: null }) });
    const out = await handleAgentRequest(call("board"), old.deps);
    expect(out.status).toBe(200);
    expect(Object.keys(out.body as object)).not.toContain("room");
  });

  it("the read, the held wait and the check-in hand the Room over themselves, so the wake never doubles them", async () => {
    for (const m of ["room.read", "room.wait", "checkin"]) {
      const r = rig({ continuity_room_await: () => ({ data: { messages: [] }, error: null }) });
      await handleAgentRequest(call(m, m === "room.wait" ? { since: "2026-12-20T09:00:00Z", wait_seconds: 0 } : {}), r.deps);
      expect(r.calls).not.toContain("continuity_room_take");
    }
  });

  it("the MCP door's key probe never takes the Room's messages, and a tool's answer opens with them in words", async () => {
    const r = rig({ continuity_room_take: () => ({ data: { messages: [MSG], cursor: MSG.at }, error: null }) });
    await handleMcpRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, origin: "https://h.test", bodyText: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) }, r.deps);
    expect(r.calls).not.toContain("continuity_room_take");
    const out = await handleMcpRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, origin: "https://h.test", bodyText: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "board", arguments: {} } }) }, r.deps);
    const content = (out.body as { result: { content: { text: string }[] } }).result.content;
    expect(content[0]!.text).toBe("New in the Room before anything else (1):\nDave: Look at this.");
    expect(roomLead({ board: [] })).toBeNull();
    // A page, newest first (27 December 2026): what is not in it is said in the first thing an assistant reads.
    expect(roomLead({ room: { messages: [{ from: "Dave", to: "everyone", body: "Now" }], more: 180 } }))
      .toBe("New in the Room before anything else (1):\nDave: Now\n180 older not confirmed: room_read reads them, room_ack confirms them.");
  });

  it("offers the events extension: room.message by poll and push, and no webhook", async () => {
    const r = rig();
    const list = await handleMcpRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, origin: "https://h.test", bodyText: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "events/list" }) }, r.deps);
    expect((list.body as { result: { events: unknown[] } }).result.events).toEqual([ROOM_EVENT]);
    expect(ROOM_EVENT.delivery).toEqual(["poll", "push"]);
    const hook = await handleMcpRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, origin: "https://h.test", bodyText: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "events/subscribe", params: { name: "room.message" } }) }, r.deps);
    expect((hook.body as { error: { code: number } }).error.code).toBe(-32601);
  });
});
