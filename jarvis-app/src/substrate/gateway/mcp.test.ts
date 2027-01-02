import { describe, it, expect, vi } from "vitest";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "./handler";
import { handleMcpRequest, jsonSchemaOf, MCP_TOOLS } from "./mcp";
import { AGENT_METHODS, PARAM_SCHEMAS } from "./protocol";
import {
  ACCESS_SECONDS, authorizationServerMetadata, clientIdFor, describeRequest, exchange, issueCode, protectedResourceMetadata, readClientId, redirectAllowed, register,
} from "./oauth";
import { validate } from "../schema";
import { sha256Hex } from "../canonical";

// THE CONNECTOR DOOR (Dave's order through Alfred, 21 December 2026). MCP adds no authority: every tool is one gateway method
// called with the same bearer, so the same lookup, bucket, params, ceiling and tiers. Its sign-in is OAuth with PKCE, stateless,
// and the access token is the assistant's own key. The real-database proof is jarvis-core/supabase/tests/mcpdoor.sh.

const TOKEN = "jarvis_agent_" + "m".repeat(43);
const CONN = "50000000-0000-0000-0000-00000000000b";
const OWNER = "00000000-0000-0000-0000-00000000000b";
const ORIGIN = "https://haigen.example";
const SECRET = "service-role-secret-for-tests";
const now = () => new Date("2026-12-21T12:00:00Z");

function rig(opts: { tiers?: Record<string, string>; status?: string; unknownKey?: boolean } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: GatewayDeps = {
    rpc: async (fn, args): Promise<RpcResult> => {
      calls.push({ fn, args });
      if (fn === "agent_resolve_token") {
        if (opts.unknownKey) return { data: null, error: null };
        return { data: { connection_id: CONN, owner_id: OWNER, status: opts.status ?? "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: "Duet" }, error: null };
      }
      if (fn === "agent_rate_take") return { data: true, error: null };
      if (fn === "agent_hub_tier") return { data: { tier: opts.tiers?.[args.p_action as string] ?? "free" }, error: null };
      if (fn === "continuity_room_post" || fn === "continuity_room_post_seat") return { data: { id: "m1", body: args.p_body }, error: null };
      return { data: { ok: true }, error: null };
    },
    sha256: sha256Hex,
    correlationId: () => "corr-1",
  };
  return { deps, calls };
}
const rpc = (method: string, params?: unknown, id: number | null = 1) => JSON.stringify({ jsonrpc: "2.0", ...(id === null ? {} : { id }), method, ...(params === undefined ? {} : { params }) });
const mcp = (bodyText: string, authorization: string | null = `Bearer ${TOKEN}`, method = "POST") => ({ method, authorization, bodyText, origin: ORIGIN });

describe("the MCP door's tools", () => {
  it("are the gateway's methods, less revoke and the app feed, with names a platform accepts", () => {
    const methods = MCP_TOOLS.map((t) => t.method);
    expect(methods).toEqual(AGENT_METHODS.filter((m) => m !== "connection.revoke" && m !== "record.push"));
    for (const t of MCP_TOOLS) {
      expect(t.name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
      expect(t.description.length).toBeGreaterThan(20);
      expect(t.inputSchema.type).toBe("object");
      expect(t.inputSchema.additionalProperties).toBe(false);
    }
    expect(MCP_TOOLS.map((t) => t.name)).toEqual(expect.arrayContaining(["checkin", "room_post", "room_read", "room_wait", "request"]));
    expect(MCP_TOOLS.some((t) => /execute|approve|send|delete|revoke/.test(t.name))).toBe(false);
  });

  it("describe exactly what the gateway accepts: required, optional, limits, patterns, unions", () => {
    const post = jsonSchemaOf(PARAM_SCHEMAS["room.post"]) as { properties: Record<string, Record<string, unknown>>; required: string[] };
    expect(post.required).toEqual(["body"]);
    expect(post.properties.body).toMatchObject({ type: "string", maxLength: 50000 });
    const wait = jsonSchemaOf(PARAM_SCHEMAS["room.wait"]) as { properties: Record<string, Record<string, unknown>> };
    expect(wait.properties.wait_seconds).toEqual({ type: "integer", minimum: 0, maximum: 20 });
    expect(new RegExp(String(wait.properties.since!.pattern)).test("2026-12-21T12:00:00Z")).toBe(true);
    // Four since 0121 (2 January 2027): the three changes, and a delete request's named records.
    const asks = (jsonSchemaOf(PARAM_SCHEMAS.request) as { properties: { payload: { anyOf: { properties: Record<string, Record<string, unknown>>; required: string[] }[] } } }).properties.payload.anyOf;
    expect(asks).toHaveLength(4);
    expect(asks[3]!.required).toEqual(["items", "reason"]);
    expect(asks[3]!.properties.items).toMatchObject({ type: "array", maxItems: 20, items: { required: ["id", "kind", "title"], additionalProperties: false, properties: { kind: { enum: ["task", "reminder", "note"] } } } });
    // M076: the tool's schema offers the alternative, optional and bounded, beside the payload.
    const req = jsonSchemaOf(PARAM_SCHEMAS.request) as { properties: Record<string, { type?: string; maxLength?: number }>; required?: string[] };
    expect(req.properties.alternative).toMatchObject({ type: "string", maxLength: 500 });
    expect(req.required ?? []).not.toContain("alternative");
    const checkin = jsonSchemaOf(PARAM_SCHEMAS.checkin) as { properties: Record<string, Record<string, unknown>>; required?: string[]; additionalProperties: boolean };
    expect(Object.keys(checkin.properties)).toEqual(["seat"]);
    expect(checkin.required ?? []).toEqual([]);
    expect(checkin.additionalProperties).toBe(false);
    expect(wait.properties.ack).toMatchObject({ type: "array", maxItems: 200 });
    expect(post.properties.purpose!.enum).toEqual(["information", "question", "assignment", "decision", "correction", "cancellation"]);
  });
});

describe("the MCP door's handshake", () => {
  it("answers no key, or a key that is not a HAiGEN key, with 401 and where to sign in", async () => {
    for (const auth of [null, "Bearer nope", "Basic abc"]) {
      const out = await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "2025-06-18" }), auth), rig().deps);
      expect(out.status).toBe(401);
      expect(out.headers?.["www-authenticate"]).toBe(`Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource"`);
    }
  });

  it("asks about the key at initialize, so a replaced or revoked key goes back through sign-in", async () => {
    expect((await handleMcpRequest(mcp(rpc("initialize", {})), rig({ unknownKey: true }).deps)).status).toBe(401);
    expect((await handleMcpRequest(mcp(rpc("initialize", {})), rig({ status: "revoked" }).deps)).status).toBe(401);
  });

  it("initializes with the version asked for when it speaks it, the newest otherwise, and tools only", async () => {
    const { deps, calls } = rig();
    const out = await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude" } })), deps);
    expect(out.status).toBe(200);
    const r = (out.body as { result: { protocolVersion: string; capabilities: unknown; serverInfo: { name: string } } }).result;
    expect(r.protocolVersion).toBe("2025-06-18");
    // In the shape of the revision negotiated: the events extension is a 2025-11-25 field, so an older
    // negotiation is told tools only. (This assertion used to pin the extension at every version; that shape
    // is what a strict per-revision scan refuses. See the ChatGPT guard below.)
    expect(r.capabilities).toEqual({ tools: { listChanged: false } });
    expect(r.serverInfo.name).toBe("haigen");
    expect(calls.map((c) => c.fn)).toEqual(["agent_resolve_token", "agent_rate_take", "agent_capabilities"]);
    const odd = await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "1999-01-01" })), rig().deps);
    expect((odd.body as { result: { protocolVersion: string } }).result.protocolVersion).toBe("2025-11-25");
  });

  it("takes a notification with 202 and no body, pings, lists tools, and refuses what it does not know", async () => {
    const { deps } = rig();
    const note = await handleMcpRequest(mcp(rpc("notifications/initialized", undefined, null)), deps);
    expect(note.status).toBe(202);
    expect(note.body).toBeNull();
    expect((await handleMcpRequest(mcp(rpc("ping")), deps)).body).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
    const list = (await handleMcpRequest(mcp(rpc("tools/list")), deps)).body as { result: { tools: { name: string }[] } };
    expect(list.result.tools).toHaveLength(MCP_TOOLS.length);
    expect(((await handleMcpRequest(mcp(rpc("sampling/createMessage")), deps)).body as { error: { code: number } }).error.code).toBe(-32601);
    expect(((await handleMcpRequest(mcp("{not json"), deps)).body as { error: { code: number } }).error.code).toBe(-32700);
    expect((await handleMcpRequest(mcp("", `Bearer ${TOKEN}`, "GET"), deps)).status).toBe(405);
  });

  it("answers a batch as a batch", async () => {
    const out = await handleMcpRequest(mcp(`[${rpc("ping", undefined, 1)},${rpc("tools/list", undefined, 2)}]`), rig().deps);
    expect((out.body as { id: number }[]).map((a) => a.id)).toEqual([1, 2]);
  });
});

describe("a tool call through the MCP door is the gateway call, nothing more", () => {
  it("room_post reaches continuity_room_post_seat with the owner and connection from the key, exactly as POST /api/agent does", async () => {
    const viaMcp = rig();
    const out = await handleMcpRequest(mcp(rpc("tools/call", { name: "room_post", arguments: { body: "On it.", to: "Dot" } })), viaMcp.deps);
    const viaApi = rig();
    await handleAgentRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: JSON.stringify({ protocol_version: 1, method: "room.post", params: { body: "On it.", to: "Dot" } }) }, viaApi.deps);
    expect(viaMcp.calls).toEqual(viaApi.calls);
    expect(viaMcp.calls.at(-1)).toEqual({ fn: "continuity_room_post_seat", args: { p_owner: OWNER, p_connection: CONN, p_seat: "", p_body: "On it.", p_to: "Dot", p_work: null, p_purpose: "information", p_as_of: null, p_reply_to: null } });
    const result = (out.body as { result: { content: { type: string; text: string }[]; isError: boolean } }).result;
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.content[0]!.text)).toMatchObject({ protocol_version: 1, id: "m1", body: "On it." });
  });

  it("checkin reaches continuity_checkin", async () => {
    const { deps, calls } = rig();
    await handleMcpRequest(mcp(rpc("tools/call", { name: "checkin", arguments: {} })), deps);
    expect(calls.at(-1)).toEqual({ fn: "continuity_checkin", args: { p_owner: OWNER, p_connection: CONN } });
  });

  it("Dave's Never holds: talk set to Never refuses room_post before any function runs", async () => {
    const { deps, calls } = rig({ tiers: { talk: "never" } });
    const out = await handleMcpRequest(mcp(rpc("tools/call", { name: "room_post", arguments: { body: "Hello" } })), deps);
    const result = (out.body as { result: { content: { text: string }[]; isError: boolean } }).result;
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text).code).toBe("POLICY_NEVER");
    expect(calls.map((c) => c.fn)).not.toContain("continuity_room_post");
  });

  it("the gateway's strict params hold: an extra key, an owner smuggled in, a wrong tool", async () => {
    const { deps, calls } = rig();
    for (const args of [{ body: "x", owner_id: OWNER }, { body: "" }, {}]) {
      const out = await handleMcpRequest(mcp(rpc("tools/call", { name: "room_post", arguments: args })), deps);
      expect((out.body as { result: { isError: boolean } }).result.isError).toBe(true);
    }
    expect(calls.map((c) => c.fn)).not.toContain("continuity_room_post");
    expect(((await handleMcpRequest(mcp(rpc("tools/call", { name: "connection_revoke", arguments: {} })), deps)).body as { error: { code: number } }).error.code).toBe(-32602);
  });

  it("a key revoked mid-session answers 401, so the platform signs in again", async () => {
    expect((await handleMcpRequest(mcp(rpc("tools/call", { name: "checkin", arguments: {} })), rig({ status: "revoked" }).deps)).status).toBe(401);
  });
});

describe("the connector sign-in (OAuth, PKCE, stateless)", () => {
  const CLAUDE = "https://claude.ai/api/mcp/auth_callback";
  const verifier = "v".repeat(20) + "-._~" + "w".repeat(30);
  const challenge = async () => {
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    return btoa(String.fromCharCode(...d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  it("publishes where to sign in", () => {
    // A second address of the same door, so one account can add it twice (Duet beside P1): each names itself.
    expect(protectedResourceMetadata(ORIGIN, "/mcp/duet").body).toMatchObject({ resource: `${ORIGIN}/mcp/duet` });
    expect(protectedResourceMetadata(ORIGIN).body).toMatchObject({ resource: `${ORIGIN}/mcp`, authorization_servers: [ORIGIN] });
    expect(authorizationServerMetadata(ORIGIN).body).toMatchObject({
      issuer: ORIGIN, authorization_endpoint: `${ORIGIN}/connect`, token_endpoint: `${ORIGIN}/oauth/token`,
      registration_endpoint: `${ORIGIN}/oauth/register`, code_challenge_methods_supported: ["S256"],
    });
  });

  it("registers Claude, ChatGPT and a loopback address only", async () => {
    for (const ok of [CLAUDE, "https://claude.com/api/mcp/auth_callback", "https://chatgpt.com/connector_platform_oauth_redirect", "http://localhost:33418/callback", "http://127.0.0.1:5000/cb"]) expect(redirectAllowed(ok)).toBe(true);
    for (const no of ["https://evil.example/cb", "http://claude.ai/cb", "https://claude.ai.evil.example/cb", "https://claude.ai:8443/cb", "javascript:alert(1)", "https://claude.ai/cb#x"]) expect(redirectAllowed(no)).toBe(false);
    expect((await register(JSON.stringify({ redirect_uris: ["https://evil.example/cb"] }), SECRET, now)).status).toBe(400);
    const r = await register(JSON.stringify({ redirect_uris: [CLAUDE], client_name: "Claude" }), SECRET, now);
    expect(r.status).toBe(201);
    const id = (r.body as { client_id: string }).client_id;
    expect(await readClientId(SECRET, id)).toEqual({ r: [CLAUDE], n: "Claude" });
    expect(await readClientId("another-secret", id)).toBeNull();
    expect(await readClientId(SECRET, id.slice(0, -1) + (id.endsWith("A") ? "B" : "A"))).toBeNull();
  });

  it("the consent page is told who is asking, and a forged return address is refused", async () => {
    const id = await clientIdFor(SECRET, { r: [CLAUDE], n: "Claude" });
    expect((await describeRequest(JSON.stringify({ client_id: id, redirect_uri: CLAUDE }), SECRET)).body).toEqual({ client_name: "Claude", redirect_host: "claude.ai" });
    expect((await describeRequest(JSON.stringify({ client_id: id, redirect_uri: "https://chatgpt.com/x" }), SECRET)).status).toBe(400);
  });

  it("end to end: register, consent with a live key, exchange with the verifier, and the token is the key", async () => {
    const { deps, calls } = rig();
    const reg = await register(JSON.stringify({ redirect_uris: [CLAUDE] }), SECRET, now);
    const client_id = (reg.body as { client_id: string }).client_id;
    const code_challenge = await challenge();
    const issued = await issueCode(JSON.stringify({ client_id, redirect_uri: CLAUDE, state: "s-1", code_challenge, code_challenge_method: "S256", key: TOKEN }), SECRET, deps, now);
    expect(issued.status).toBe(200);
    expect(calls).toEqual([{ fn: "agent_resolve_token", args: { p_token_hash: await sha256Hex(TOKEN) } }]);
    const back = new URL((issued.body as { redirect: string }).redirect);
    expect(back.origin + back.pathname).toBe(CLAUDE);
    expect(back.searchParams.get("state")).toBe("s-1");
    const code = back.searchParams.get("code")!;
    expect(code).not.toContain(TOKEN.slice(13)); // sealed, never the key in the clear

    const form = (over: Record<string, string>) => new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CLAUDE, client_id, code_verifier: verifier, ...over }).toString();
    const tok = await exchange(form({}), "application/x-www-form-urlencoded", null, SECRET, now);
    expect(tok.status).toBe(200);
    // The answer used to be exactly these three fields. Since 31 December 2026 it also carries expires_in and a
    // refresh token: ChatGPT hides the tools of an OAuth connection issued none (see the refresh guard below).
    expect(tok.body).toMatchObject({ access_token: TOKEN, token_type: "Bearer", scope: "haigen", expires_in: ACCESS_SECONDS });
    expect((tok.body as { refresh_token?: string }).refresh_token).toMatch(/^hgr_/);
    expect(tok.headers?.["cache-control"]).toBe("no-store");

    // The key it hands back opens the MCP door.
    const init = await handleMcpRequest(mcp(rpc("initialize", {}), `Bearer ${(tok.body as { access_token: string }).access_token}`), rig().deps);
    expect(init.status).toBe(200);

    expect((await exchange(form({ code_verifier: "x".repeat(50) }), "application/x-www-form-urlencoded", null, SECRET, now)).status).toBe(400);
    expect((await exchange(form({ redirect_uri: "https://chatgpt.com/x" }), "application/x-www-form-urlencoded", null, SECRET, now)).status).toBe(400);
    expect((await exchange(form({ client_id: "hgc_other.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" }), "application/x-www-form-urlencoded", null, SECRET, now)).status).toBe(400);
    // A changed code. The change is made ten characters in from the end and to a different letter for certain: the last character of a
    // base64 signature carries spare bits, so swapping the tail for "AA" could leave the same bytes and pass (seen once, 24 December 2026).
    const at = code.length - 10, forged = code.slice(0, at) + (code[at] === "A" ? "B" : "A") + code.slice(at + 1);
    expect((await exchange(form({ code: forged }), "application/x-www-form-urlencoded", null, SECRET, now)).status).toBe(400);
    const later = () => new Date(now().getTime() + 6 * 60 * 1000);
    expect((await exchange(form({}), "application/x-www-form-urlencoded", null, SECRET, later)).body).toMatchObject({ error: "invalid_grant" });
    expect((await exchange(form({}), "application/x-www-form-urlencoded", null, "another-secret", now)).status).toBe(400);
  });

  it("no code for a key that is not live, nor without PKCE; Not Now goes back with access_denied", async () => {
    const client_id = await clientIdFor(SECRET, { r: [CLAUDE], n: "" });
    const code_challenge = await challenge();
    const base = { client_id, redirect_uri: CLAUDE, state: "s", code_challenge, code_challenge_method: "S256" };
    expect((await issueCode(JSON.stringify({ ...base, key: TOKEN }), SECRET, rig({ unknownKey: true }).deps, now)).status).toBe(400);
    expect((await issueCode(JSON.stringify({ ...base, key: TOKEN }), SECRET, rig({ status: "revoked" }).deps, now)).status).toBe(400);
    expect((await issueCode(JSON.stringify({ ...base, code_challenge: "short", key: TOKEN }), SECRET, rig().deps, now)).status).toBe(400);
    expect((await issueCode(JSON.stringify({ ...base, code_challenge_method: "plain", key: TOKEN }), SECRET, rig().deps, now)).status).toBe(400);
    expect((await issueCode(JSON.stringify({ ...base, redirect_uri: "https://evil.example/cb", key: TOKEN }), SECRET, rig().deps, now)).status).toBe(400);
    const denied = await issueCode(JSON.stringify({ ...base, deny: true }), SECRET, rig().deps, now);
    const u = new URL((denied.body as { redirect: string }).redirect);
    expect(u.searchParams.get("error")).toBe("access_denied");
    expect(u.searchParams.get("code")).toBeNull();
  });

  it("a client that registered with a secret must present the right one if it presents one", async () => {
    const reg = await register(JSON.stringify({ redirect_uris: [CLAUDE], token_endpoint_auth_method: "client_secret_basic" }), SECRET, now);
    const { client_id, client_secret } = reg.body as { client_id: string; client_secret: string };
    expect(client_secret).toMatch(/^hgs_/);
    const issued = await issueCode(JSON.stringify({ client_id, redirect_uri: CLAUDE, state: "s", code_challenge: await challenge(), key: TOKEN }), SECRET, rig().deps, now);
    const code = new URL((issued.body as { redirect: string }).redirect).searchParams.get("code")!;
    const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CLAUDE, code_verifier: verifier }).toString();
    expect((await exchange(body, "application/x-www-form-urlencoded", "Basic " + btoa(`${client_id}:${client_secret}`), SECRET, now)).status).toBe(200);
    expect((await exchange(body, "application/x-www-form-urlencoded", "Basic " + btoa(`${client_id}:wrong`), SECRET, now)).status).toBe(401);
  });

  it("the tool schemas validate what the gateway validates", () => {
    const t = MCP_TOOLS.find((x) => x.name === "room_post")!;
    expect(validate({ body: "hi" }, PARAM_SCHEMAS[t.method]).ok).toBe(true);
  });
});

// THE REFRESH GUARD (31 December 2026, round 2). Round 1 fixed the tools' shape and the handshake, landed, and ChatGPT's
// Refresh STILL failed three times on the live build (05:23 and 05:29 UTC, two browsers and Dave's phone) while the live
// door answered a known-good key perfectly over HTTPS: initialize 200, notification 202, tools/list 200 with 41 tools.
// What was left was the sign-in's other half: the token answer carried no refresh token and no lifetime, and the metadata
// offered no refresh grant. ChatGPT hides an OAuth connection's tools when no refresh token comes back — reported by
// several builders ("all tools are immediately hidden... even before the token expiry", the same server fine in Claude)
// and stated in OpenAI's own help: the provider must be configured to issue refresh tokens, with offline_access listed.
// These cases fail if the refresh token ever goes missing again.
describe("the refresh token (ChatGPT guard, 31 December 2026)", () => {
  const CLAUDE = "https://claude.ai/api/mcp/auth_callback";
  const verifier = "v".repeat(20) + "-._~" + "w".repeat(30);
  const challenge = async () => {
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    return btoa(String.fromCharCode(...d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  /** The whole sign-in, ending in the token answer. */
  async function signIn(deps: GatewayDeps) {
    const reg = await register(JSON.stringify({ redirect_uris: [CLAUDE] }), SECRET, now);
    const client_id = (reg.body as { client_id: string }).client_id;
    const issued = await issueCode(JSON.stringify({ client_id, redirect_uri: CLAUDE, state: "s", code_challenge: await challenge(), code_challenge_method: "S256", key: TOKEN }), SECRET, deps, now);
    const code = new URL((issued.body as { redirect: string }).redirect).searchParams.get("code")!;
    const form = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CLAUDE, client_id, code_verifier: verifier }).toString();
    const tok = await exchange(form, "application/x-www-form-urlencoded", null, SECRET, now, deps);
    return { client_id, code, tok };
  }

  it("the sign-in documents offer the refresh grant and the offline_access scope", async () => {
    const asm = authorizationServerMetadata(ORIGIN).body as { grant_types_supported: string[]; scopes_supported: string[] };
    expect(asm.grant_types_supported).toContain("refresh_token");
    expect(asm.scopes_supported).toContain("offline_access");
    expect((protectedResourceMetadata(ORIGIN).body as { scopes_supported: string[] }).scopes_supported).toContain("offline_access");
    const reg = await register(JSON.stringify({ redirect_uris: [CLAUDE] }), SECRET, now);
    expect((reg.body as { grant_types: string[] }).grant_types).toContain("refresh_token");
  });

  it("the code exchange answers a refresh token and a lifetime, and the refresh grant hands the same key back, chained", async () => {
    const { deps } = rig();
    const { client_id, tok } = await signIn(deps);
    expect(tok.status).toBe(200);
    const first = tok.body as { access_token: string; expires_in: number; refresh_token: string };
    expect(first.access_token).toBe(TOKEN);
    expect(first.expires_in).toBe(ACCESS_SECONDS);
    expect(first.refresh_token).toMatch(/^hgr_/);
    const again = (rt: string) => exchange(new URLSearchParams({ grant_type: "refresh_token", refresh_token: rt, client_id }).toString(), "application/x-www-form-urlencoded", null, SECRET, now, deps);
    const second = await again(first.refresh_token);
    expect(second.status).toBe(200);
    const secondBody = second.body as { access_token: string; refresh_token: string };
    expect(secondBody.access_token).toBe(TOKEN); // the same key: no connection is ever rotated out from under a client
    expect(secondBody.refresh_token).toMatch(/^hgr_/);
    expect((await again(secondBody.refresh_token)).status).toBe(200);
  });

  it("a refresh token is refused for another client, forged, expired, or once its key is no longer connected", async () => {
    const { deps } = rig();
    const { client_id, code, tok } = await signIn(deps);
    const rt = (tok.body as { refresh_token: string }).refresh_token;
    const use = (over: Record<string, string>, d: GatewayDeps = deps, at: () => Date = now) =>
      exchange(new URLSearchParams({ grant_type: "refresh_token", refresh_token: rt, client_id, ...over }).toString(), "application/x-www-form-urlencoded", null, SECRET, at, d);
    expect((await use({ client_id: "hgc_other.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" })).status).toBe(400);
    const at = rt.length - 10, forged = rt.slice(0, at) + (rt[at] === "A" ? "B" : "A") + rt.slice(at + 1);
    expect((await use({ refresh_token: forged })).status).toBe(400);
    const later = () => new Date(now().getTime() + 91 * 86400 * 1000);
    expect((await use({}, deps, later)).status).toBe(400);
    expect((await use({}, rig({ status: "revoked" }).deps)).status).toBe(400);
    expect((await use({}, rig({ unknownKey: true }).deps)).status).toBe(400);
    // The two sealed shapes are not interchangeable: a code is not a refresh token, and a refresh token is not a code.
    expect((await use({ refresh_token: code })).status).toBe(400);
    const asCode = new URLSearchParams({ grant_type: "authorization_code", code: rt, redirect_uri: CLAUDE, client_id, code_verifier: verifier }).toString();
    expect((await exchange(asCode, "application/x-www-form-urlencoded", null, SECRET, now, deps)).status).toBe(400);
  });
});

// THE CHATGPT GUARD (Dave's standing rulings, 30 December 2026: the fix is permanent or it is not a fix; connections
// are forever; no timing out). On 30 December 2026 ChatGPT connected to this door by OAuth, appeared in the chat, and
// still exposed zero tools: its Refresh failed five times while Claude, on the same door, worked. The door's tools
// carried neither of the two per-tool fields OpenAI's MCP build guide names for every tool (a human-readable title
// and the safety annotations), and initialize named the 2025-11-25 events extension to clients that had negotiated
// an older revision, whose shape does not define it. These cases fail if either ever comes back, so the scan can
// never silently go back to a shape ChatGPT refuses.
describe("the ChatGPT shape of the door (guard, 30 December 2026)", () => {
  it("every tool carries a title and truthful annotations, in the list and on the wire", async () => {
    for (const t of MCP_TOOLS) {
      expect(typeof t.title, t.name).toBe("string");
      expect(t.title.length, t.name).toBeGreaterThan(2);
      expect(t.annotations, t.name).toBeDefined();
      expect(typeof t.annotations.readOnlyHint, t.name).toBe("boolean");
      expect(t.annotations.destructiveHint, t.name).toBe(false); // no tool deletes Dave's records; changes are his to approve
      expect(t.annotations.openWorldHint, t.name).toBe(false); // every tool works inside HAiGEN alone
    }
    // The classification is the methods' own semantics, pinned by name so a new tool cannot drift in unclassified.
    const byName = new Map(MCP_TOOLS.map((t) => [t.name, t]));
    for (const read of ["capabilities", "intake", "room_read", "board", "resume", "rules_resolve", "inbox", "request_status", "action_status", "context_preview", "preflight", "review_link"]) {
      expect(byName.get(read)!.annotations.readOnlyHint, read).toBe(true);
    }
    for (const write of ["checkin", "room_post", "room_wait", "room_ack", "wake_open", "request", "checkpoint", "stage", "proposal_submit", "draft_submit", "context_issue", "intake_answer"]) {
      expect(byName.get(write)!.annotations.readOnlyHint, write).toBe(false);
    }
    const list = (await handleMcpRequest(mcp(rpc("tools/list")), rig().deps)).body as {
      result: { tools: { name: string; title?: string; annotations?: { readOnlyHint: boolean } }[] };
    };
    expect(list.result.tools).toHaveLength(MCP_TOOLS.length);
    for (const t of list.result.tools) {
      expect(typeof t.title, t.name).toBe("string");
      expect(t.annotations?.readOnlyHint, t.name).toBe(byName.get(t.name)!.annotations.readOnlyHint);
    }
  });

  it("answers initialize in the shape of the revision negotiated, extensions only in the newest", async () => {
    for (const v of ["2025-06-18", "2025-03-26", "2024-11-05"]) {
      const out = await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: v, capabilities: {}, clientInfo: { name: "chatgpt" } })), rig().deps);
      expect(out.status).toBe(200);
      const r = (out.body as { result: { protocolVersion: string; capabilities: Record<string, unknown> } }).result;
      expect(r.protocolVersion).toBe(v);
      expect(r.capabilities).toEqual({ tools: { listChanged: false } });
      expect("extensions" in r.capabilities).toBe(false);
    }
    const newest = await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "claude" } })), rig().deps);
    const rn = (newest.body as { result: { capabilities: Record<string, unknown> } }).result;
    expect(rn.capabilities).toEqual({ tools: { listChanged: false }, extensions: { "io.modelcontextprotocol/events": {} } });
  });
});

describe("the session id and the SSE framing (ChatGPT guard, 31 December 2026)", () => {
  // The Vercel logs of the 1:15 AM refresh settle where the failure lives: ChatGPT (user-agent openai-mcp/1.0.0)
  // sent exactly ONE POST /mcp, was answered 200 in 40ms, showed "Couldn't update the app. Try again" and never
  // called again — no second POST, no tools/list, no token refresh. It reaches the door and cannot use what comes
  // back. Two things its client needs that a plain JSON answer does not give it: an Mcp-Session-Id on the
  // initialize answer, and SSE framing when its Accept offers text/event-stream. Both are added Claude-neutral:
  // the id is a label, never asked for again, and a JSON-only client is answered byte-for-byte as before.
  const SSE_ACCEPT = "application/json, text/event-stream";
  const mcpA = (bodyText: string, accept: string | null) => ({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText, origin: ORIGIN, accept });
  async function drain(stream: AsyncIterable<string> | undefined): Promise<string> {
    expect(stream, "an SSE answer is a stream").toBeDefined();
    let text = "";
    for await (const f of stream!) text += f;
    return text;
  }
  function sseAnswers(text: string): unknown[] {
    return text.split("\n\n").filter((f) => f.startsWith("event: message\ndata: ")).map((f) => JSON.parse(f.slice("event: message\ndata: ".length)));
  }

  it("initialize carries an Mcp-Session-Id header; no other answer mints one", async () => {
    const out = await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "chatgpt" } })), rig().deps);
    expect(out.status).toBe(200);
    const sid = out.headers?.["mcp-session-id"];
    expect(typeof sid).toBe("string");
    expect(sid!.length).toBeGreaterThanOrEqual(16);
    const list = await handleMcpRequest(mcp(rpc("tools/list")), rig().deps);
    expect(list.headers?.["mcp-session-id"]).toBeUndefined();
  });

  it("an SSE-accepting initialize and tools/list are answered in SSE frames carrying the same JSON-RPC answers as the JSON path", async () => {
    const initBody = rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "chatgpt" } });
    const asJson = await handleMcpRequest(mcp(initBody), rig().deps);
    const asSse = await handleMcpRequest(mcpA(initBody, SSE_ACCEPT), rig().deps);
    expect(asSse.status).toBe(200);
    expect(asSse.headers?.["content-type"]).toBe("text/event-stream");
    expect(typeof asSse.headers?.["mcp-session-id"]).toBe("string");
    expect(sseAnswers(await drain(asSse.stream))).toEqual([asJson.body]);

    const listBody = rpc("tools/list");
    const listJson = await handleMcpRequest(mcp(listBody), rig().deps);
    const listSse = await handleMcpRequest(mcpA(listBody, SSE_ACCEPT), rig().deps);
    expect(listSse.status).toBe(200);
    expect(listSse.headers?.["content-type"]).toBe("text/event-stream");
    const answers = sseAnswers(await drain(listSse.stream)) as { result: { tools: unknown[] } }[];
    expect(answers).toEqual([listJson.body]);
    expect(answers[0]!.result.tools).toHaveLength(MCP_TOOLS.length);
  });

  it("frames every answer of a batch, one event each", async () => {
    const out = await handleMcpRequest(mcpA(`[${rpc("ping", undefined, 1)},${rpc("tools/list", undefined, 2)}]`, SSE_ACCEPT), rig().deps);
    expect(out.status).toBe(200);
    const answers = sseAnswers(await drain(out.stream)) as { id: number }[];
    expect(answers.map((a) => a.id)).toEqual([1, 2]);
  });

  it("a JSON-only client gets the plain JSON answer, exactly as before", async () => {
    const plain = await handleMcpRequest(mcp(rpc("tools/list")), rig().deps);
    const jsonOnly = await handleMcpRequest(mcpA(rpc("tools/list"), "application/json"), rig().deps);
    expect(jsonOnly.stream).toBeUndefined();
    expect(jsonOnly.body).toEqual(plain.body);
    expect(jsonOnly.headers).toEqual(plain.headers);
    expect(jsonOnly.headers?.["content-type"]).toBeUndefined();
  });

  it("the session id is never required: later calls work with no session header at all", async () => {
    const { deps } = rig();
    const init = await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "2025-06-18" })), deps);
    expect(init.status).toBe(200);
    // McpRequest carries no session header, which is the point: the door never asks for the id back,
    // and the bearer key stays the only credential it checks.
    const list = await handleMcpRequest(mcp(rpc("tools/list")), deps);
    expect(list.status).toBe(200);
    expect((list.body as { result: { tools: unknown[] } }).result.tools).toHaveLength(MCP_TOOLS.length);
    const call = await handleMcpRequest(mcp(rpc("tools/call", { name: "checkin", arguments: {} })), deps);
    expect(call.status).toBe(200);
    expect((call.body as { result: { isError: boolean } }).result.isError).toBe(false);
  });
});

// ROUND 7 OBSERVABILITY (31 December 2026). Rounds 1-6 left one blind spot: the route logged only the door and the
// HTTP status, so a 200 that carried a JSON-RPC error looked exactly like a 200 that carried a result, and nobody
// could say which method ChatGPT's single Refresh POST had carried or which connection it belonged to. The door now
// writes one [mcp] line per message: the method, the connection the bearer resolved to, the outcome (with the error
// code and message when it is an error), the tool count on a list, and the framing. These cases pin the line's shape
// — and that no line ever carries the key itself.
describe("the door's log line (round 7 observability, 31 December 2026)", () => {
  function logged() {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => { lines.push(args.map(String).join(" ")); });
    return { lines, restore: () => spy.mockRestore() };
  }
  const mcpLines = (lines: string[]) => lines.filter((l) => l.startsWith("[mcp]"));

  it("an initialize line names the method, the connection the key resolved to, the revision, the client and the session it minted", async () => {
    const cap = logged();
    try {
      await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "openai-mcp" } })), rig().deps);
    } finally { cap.restore(); }
    const line = mcpLines(cap.lines).find((l) => l.includes("method=initialize"));
    expect(line).toBeDefined();
    expect(line).toContain(`conn=${CONN}`);
    expect(line).toContain("outcome=result");
    expect(line).toContain("protocol=2025-06-18");
    expect(line).toContain("client=openai-mcp");
    expect(line).toContain("session=issued");
    expect(line).toContain("framing=json");
  });

  it("a tools/list line carries the tool count and the framing the client was answered in, and says conn=- for a key the door never had to resolve", async () => {
    const cap = logged();
    try {
      await handleMcpRequest(mcp(rpc("tools/list")), rig().deps);
      const sse = await handleMcpRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: rpc("tools/list"), origin: ORIGIN, accept: "application/json, text/event-stream" }, rig().deps);
      if (sse.stream) for await (const _f of sse.stream) { /* drain, as the route does */ }
    } finally { cap.restore(); }
    const lists = mcpLines(cap.lines).filter((l) => l.includes("method=tools/list"));
    expect(lists).toHaveLength(2);
    expect(lists[0]).toContain("outcome=result");
    expect(lists[0]).toContain(`tools=${MCP_TOOLS.length}`);
    expect(lists[0]).toContain("conn=-");
    expect(lists[0]).toContain("framing=json");
    expect(lists[1]).toContain("framing=sse");
    expect(lists[1]).toContain(`tools=${MCP_TOOLS.length}`);
  });

  it("an error line carries the JSON-RPC code and message, a notification is a notification, and a tool call names the tool and the gateway's answer", async () => {
    const cap = logged();
    try {
      const { deps } = rig();
      await handleMcpRequest(mcp(rpc("sampling/createMessage")), deps);
      await handleMcpRequest(mcp(rpc("notifications/initialized", undefined, null)), deps);
      await handleMcpRequest(mcp(rpc("tools/call", { name: "checkin", arguments: {} })), deps);
      await handleMcpRequest(mcp(rpc("tools/call", { name: "nope", arguments: {} })), deps);
    } finally { cap.restore(); }
    const lines = mcpLines(cap.lines);
    const refused = lines.find((l) => l.includes("method=sampling/createMessage"));
    expect(refused).toContain("outcome=error");
    expect(refused).toContain("code=-32601");
    expect(refused).toContain('msg="Method not found."');
    const note = lines.find((l) => l.includes("method=notifications/initialized"));
    expect(note).toContain("outcome=notification");
    const call = lines.find((l) => l.includes("method=tools/call") && l.includes("tool=checkin"));
    expect(call).toContain("outcome=result");
    expect(call).toContain(`conn=${CONN}`);
    expect(call).toContain("gateway_status=200");
    expect(call).not.toContain("tool_error=true");
    const unknown = lines.find((l) => l.includes("method=tools/call") && l.includes("tool=nope"));
    expect(unknown).toContain("outcome=error");
    expect(unknown).toContain("code=-32602");
  });

  it("no log line ever carries the key: the raw bearer string appears in none of them", async () => {
    const cap = logged();
    try {
      const { deps } = rig();
      await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "openai-mcp" } })), deps);
      await handleMcpRequest(mcp(rpc("tools/list")), deps);
      await handleMcpRequest(mcp(rpc("tools/call", { name: "room_post", arguments: { body: "On it." } })), deps);
      await handleMcpRequest(mcp(rpc("tools/call", { name: "checkin", arguments: {} })), deps);
      await handleMcpRequest(mcp("{not json"), deps);
    } finally { cap.restore(); }
    expect(cap.lines.length).toBeGreaterThan(0);
    for (const line of cap.lines) {
      expect(line).not.toContain(TOKEN);
      expect(line).not.toContain(`Bearer ${TOKEN}`);
    }
    // The connection id is the only identity a line may carry, and it does.
    expect(mcpLines(cap.lines).some((l) => l.includes(`conn=${CONN}`))).toBe(true);
  });
});

// ROUND 8: THE DISCOVER ANSWER (31 December 2026). Round 7's log line read ChatGPT's one Refresh POST at last:
//   [mcp] method=server/discover conn=- outcome=result framing=sse   (2026-12-31 01:49:20.089 EST,
//   request vqv8r-1798699760089-2dda2c7b051e, answered 200 in 23ms, no follow-up request of any kind)
// ChatGPT's connector is discovery-first: server/discover is its opening move, and it never sent initialize or
// tools/list in any round. The method belongs to the stateless revision (official MCP schema, draft; published
// as 2026-07-28) — it does not exist in 2025-11-25 at all, which is why seven rounds of initialize-first probes
// never touched it. Against the official schema the door's discover answer was malformed: DiscoverResult
// REQUIRES resultType, cacheScope and ttlMs alongside capabilities and supportedVersions, and the type carries
// no serverInfo; the door omitted all three required fields and sent serverInfo instead. A client validating
// against the schema refuses that answer whole — 200, a result, and silence. These cases pin the corrected
// shape field by field, pin the stateless shape of the follow-up answers (keyed off the revision's per-request
// _meta stamp, io.modelcontextprotocol/protocolVersion), and pin that no session-revision answer changed.
describe("the discover answer and the stateless revision (round 8, 31 December 2026)", () => {
  const META = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };

  it("server/discover answers the official DiscoverResult: every required field, and no serverInfo", async () => {
    const { deps, calls } = rig();
    const out = await handleMcpRequest(mcp(rpc("server/discover", { _meta: META })), deps);
    expect(out.status).toBe(200);
    const r = (out.body as { result: Record<string, unknown> }).result;
    // The official required set, nothing missing and nothing extra: a dropped required field fails here.
    expect(Object.keys(r).sort()).toEqual(["cacheScope", "capabilities", "instructions", "resultType", "supportedVersions", "ttlMs"]);
    expect(r.resultType).toBe("complete");
    expect(r.cacheScope).toBe("public");
    expect(r.ttlMs).toBe(300000);
    expect(r.supportedVersions).toEqual(["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]);
    expect(r.capabilities).toEqual({ tools: { listChanged: false }, extensions: { "io.modelcontextprotocol/events": {} } });
    expect(typeof r.instructions).toBe("string");
    expect("serverInfo" in r).toBe(false);
    // Discover resolves no connection and calls no gateway method: it is metadata, answered as it stands.
    expect(calls).toEqual([]);
  });

  it("the discover answer survives the SSE framing ChatGPT was answered in", async () => {
    const out = await handleMcpRequest({ method: "POST", authorization: `Bearer ${TOKEN}`, bodyText: rpc("server/discover", { _meta: META }), origin: ORIGIN, accept: "application/json, text/event-stream" }, rig().deps);
    expect(out.status).toBe(200);
    expect(out.headers?.["content-type"]).toBe("text/event-stream");
    let text = "";
    for await (const f of out.stream!) text += f;
    const answers = text.split("\n\n").filter((f) => f.startsWith("event: message\ndata: ")).map((f) => JSON.parse(f.slice("event: message\ndata: ".length))) as { result: Record<string, unknown> }[];
    expect(answers).toHaveLength(1);
    expect(answers[0]!.result.resultType).toBe("complete");
    expect(answers[0]!.result.supportedVersions).toEqual(["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]);
  });

  it("a stateless-stamped tools/list, ping, tool call and empty list carry the revision's required fields", async () => {
    const { deps } = rig();
    const list = (await handleMcpRequest(mcp(rpc("tools/list", { _meta: META })), deps)).body as { result: Record<string, unknown> & { tools: unknown[] } };
    expect(list.result.resultType).toBe("complete");
    expect(list.result.cacheScope).toBe("private");
    expect(list.result.ttlMs).toBe(60000);
    expect(list.result.tools).toHaveLength(MCP_TOOLS.length);
    expect(((await handleMcpRequest(mcp(rpc("ping", { _meta: META })), deps)).body as { result: unknown }).result).toEqual({ resultType: "complete" });
    const call = (await handleMcpRequest(mcp(rpc("tools/call", { name: "checkin", arguments: {}, _meta: META })), deps)).body as { result: Record<string, unknown> };
    expect(call.result.resultType).toBe("complete");
    expect(call.result.isError).toBe(false);
    const res = (await handleMcpRequest(mcp(rpc("resources/list", { _meta: META })), deps)).body as { result: Record<string, unknown> };
    expect(res.result).toEqual({ resultType: "complete", resources: [], cacheScope: "private", ttlMs: 60000 });
    const tpl = (await handleMcpRequest(mcp(rpc("resources/templates/list", { _meta: META })), deps)).body as { result: Record<string, unknown> };
    expect(tpl.result).toEqual({ resultType: "complete", resourceTemplates: [], cacheScope: "private", ttlMs: 60000 });
    const prm = (await handleMcpRequest(mcp(rpc("prompts/list", { _meta: META })), deps)).body as { result: Record<string, unknown> };
    expect(prm.result).toEqual({ resultType: "complete", prompts: [], cacheScope: "private", ttlMs: 60000 });
  });

  it("no session-revision answer changed: the same calls without the stamp are byte-for-byte the old shapes", async () => {
    const { deps } = rig();
    const list = (await handleMcpRequest(mcp(rpc("tools/list")), deps)).body as { result: Record<string, unknown> };
    expect(Object.keys(list.result)).toEqual(["tools"]);
    expect(((await handleMcpRequest(mcp(rpc("ping")), deps)).body as { result: unknown }).result).toEqual({});
    const call = (await handleMcpRequest(mcp(rpc("tools/call", { name: "checkin", arguments: {} })), deps)).body as { result: Record<string, unknown> };
    expect("resultType" in call.result).toBe(false);
    expect(((await handleMcpRequest(mcp(rpc("resources/list")), deps)).body as { result: unknown }).result).toEqual({ resources: [] });
    // Initialize is a session-revision method in every revision that has it: the official 2025-11-25
    // InitializeResult (capabilities, protocolVersion, serverInfo, optional instructions) defines no
    // resultType, so even the newest session negotiation must not grow one.
    for (const v of ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]) {
      const init = (await handleMcpRequest(mcp(rpc("initialize", { protocolVersion: v, capabilities: {}, clientInfo: { name: "claude" } })), rig().deps)).body as { result: Record<string, unknown> };
      expect(Object.keys(init.result).sort(), v).toEqual(["capabilities", "instructions", "protocolVersion", "serverInfo"]);
    }
  });
});
