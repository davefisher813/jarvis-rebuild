// THE AGENT GATEWAY (docs/jarvis-unified, slice 02; IMPLEMENTATION-SPEC.md
// section 05). One POST, one JSON body `{ protocol_version, method, params }`,
// one bearer token that belongs to a connection JARVIS verified. The whole
// path lives in src/substrate/gateway/handler.ts, where the tests are; this
// file only hands it the environment: a service-role RPC, SHA-256, and the
// cipher for context snapshots.
//
// What this door cannot do, by construction: execute anything, approve
// anything, send anything, read an item outside a granted manifest, or see a
// Gmail token. The functions it calls take the owner from the token's
// connection row and nothing from the request.
export const config = { runtime: "edge" };

import { handleAgentRequest, type RpcResult } from "../src/substrate/gateway/handler";
// The pure flag parser, never src/substrate/flags.ts: that module reads import.meta.env at load, which
// throws under Node and would take every agent method down at cold start (PHASE0-DESIGN.md refutation 2.1).
import { parseFlags } from "../src/substrate/flagList";
import { encrypt } from "./_google";
// THE CONNECTOR DOOR (21 December 2026): MCP and its sign-in, branches of this route (the function budget allows no new file).
// vercel.json rewrites /mcp, /oauth/* and the two /.well-known documents here with ?door=. With no door, this route is exactly
// the agent gateway it always was.
import { handleMcpRequest } from "../src/substrate/gateway/mcp";
import { authorizationServerMetadata, describeRequest, exchange, issueCode, protectedResourceMetadata, register } from "../src/substrate/gateway/oauth";

// THE KNOCK (0087): the scheduled worker behind this route, reached by header, with the clock's own secret and never an assistant's key.
import { KNOCK_WORKER, hostLookup, knockTokens, knockUrls, runKnocks } from "./_knockWorker";
import { PING_WORKER, ledgerSources, runPings, takeReceipt } from "./_pingWorker";
import { RAISED_DAYS, entryFromRows, intakeDesk, intakeFromRows } from "../src/intake/build";
import { leftAloneOf, visitsOf } from "./_visits";

const DOORS = ["mcp", "prm", "asm", "register", "token", "code", "describe"] as const;
type Door = (typeof DOORS)[number];
function doorOf(url: URL): Door | null {
  const asked = url.searchParams.get("door");
  if (asked && (DOORS as readonly string[]).includes(asked)) return asked as Door;
  const p = url.pathname.replace(/\/+$/, "");
  if (p === "/mcp" || p === "/mcp/duet") return "mcp";
  if (p.startsWith("/.well-known/oauth-protected-resource")) return "prm";
  if (p.startsWith("/.well-known/oauth-authorization-server")) return "asm";
  if (p === "/oauth/register") return "register";
  if (p === "/oauth/token") return "token";
  if (p === "/oauth/code") return "code";
  if (p === "/oauth/describe") return "describe";
  return null;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const QUICK_MS = 4_000;
const QUICK: ReadonlySet<string> = new Set(["agent_resolve_token", "agent_rate_take", "agent_hub_tier", "continuity_room_deliver", "digest_runs_paused"]);
/** His day is one longer read, and a pure one: past this it is said to be unavailable, and the check-in it leads is not lost with it. */
const DAY_MS = 8_000;

export default async function handler(req: Request): Promise<Response> {
  const supaUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  // SECRET, 32 random bytes base64: encrypts every stored context snapshot.
  // Without it context.issue answers 503 rather than storing plaintext.
  const contextKey = process.env.JARVIS_CONTEXT_KEY || "";
  if (!supaUrl || !service) {
    return json({ code: "UNAVAILABLE", safe_message: "Not available yet.", retryable: true, correlation_id: crypto.randomUUID() }, 503);
  }

  const rpc = async (fn: string, args: Record<string, unknown>): Promise<RpcResult> => {
    try {
      const res = await fetch(`${supaUrl}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: service, Authorization: `Bearer ${service}`, "content-type": "application/json" },
        body: JSON.stringify(args),
        // The quick reads at the front of every call and the looks of a wait are given a few seconds, not for ever: a database that is not answering
        // must not hold the call until the host cuts it off. A write is never cut short here: it may have landed.
        ...(QUICK.has(fn) ? { signal: AbortSignal.timeout(QUICK_MS) } : fn === "intake_rows" ? { signal: AbortSignal.timeout(DAY_MS) } : {}),
      });
      if (!res.ok) return { data: null, error: { code: String(res.status) } };
      const text = await res.text();
      return { data: text ? (JSON.parse(text) as unknown) : null, error: null };
    } catch {
      return { data: null, error: { code: "network" } };
    }
  };

  if (req.headers.get("x-jarvis-worker") === KNOCK_WORKER) {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const auth = req.headers.get("authorization") ?? "";
    const out = await runKnocks(auth.startsWith("Bearer ") ? auth.slice(7) : "", { rpc, fetch, tokens: { ...knockTokens(process.env), dot: process.env.JARVIS_WAKE_EMAIL_KEY || "" },
      mail: { from: process.env.JARVIS_WAKE_EMAIL_FROM || "", to: process.env.JARVIS_WAKE_EMAIL_TO || "" },
      // 0110: a webhook door's address is a setting (JARVIS_KNOCK_<NAME>_URL), and the name it answers with is looked up before anything is sent.
      urls: knockUrls(process.env), lookup: hostLookup(fetch) });
    console.log("[knock]", out.status, JSON.stringify(out.body));
    return json(out.body, out.status);
  }

  // Dave's ping (0092): the database calls this the moment something lands for him. The sending key pair is WEB_PUSH_PUBLIC_KEY and
  // WEB_PUSH_PRIVATE_KEY; unset, every ping is written down as NOT_SET_UP and nothing is sent.
  const pingSecret = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (req.headers.get("x-jarvis-worker") === PING_WORKER) {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const auth = req.headers.get("authorization") ?? "";
    const out = await runPings(auth.startsWith("Bearer ") ? auth.slice(7) : "", { rpc, sources: ledgerSources(supaUrl, service, fetch), fetch, secret: pingSecret, now: () => Date.now(),
      vapid: { publicKey: process.env.WEB_PUSH_PUBLIC_KEY || "", privateKey: process.env.WEB_PUSH_PRIVATE_KEY || "", subject: process.env.WEB_PUSH_SUBJECT || "https://jarvis-rebuild.vercel.app" } });
    console.log("[ping]", out.status, JSON.stringify(out.body));
    return json(out.body, out.status);
  }
  // The phone's receipt for a ping: posted by the service worker the moment the alert is on the screen. No sign-in, one ping, one key.
  const got = new URL(req.url).searchParams.get("got");
  if (got !== null) {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const q = new URL(req.url).searchParams;
    const out = await takeReceipt(got, q.get("k") ?? "", q.get("o") === "1", { rpc, secret: pingSecret });
    return json(out.body, out.status, { "cache-control": "no-store" });
  }

  const rest = { url: supaUrl, service };
  const deps = {
    rpc,
    sha256: sha256Hex,
    ...(contextKey ? { encrypt: (plain: string) => encrypt(plain, contextKey) } : {}),
    correlationId: () => crypto.randomUUID(),
    // room.wait's pause between looks (the doorbell). The timer lives here, at the edge, never in the substrate.
    sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    // The intake, read by the app's own calendar and reminder rules (src/intake/build.ts): whole at check-in, in short with whatever an assistant
    // calls first when it comes in (entry.ts), and as the desk its answers are checked at.
    intake: intakeFromRows,
    intakeEntry: entryFromRows,
    intakeDesk,
    leftAlone: (owner: string, conn: string) => leftAloneOf(rest, owner, conn, Date.now() - RAISED_DAYS * 86_400_000),
    visits: visitsOf(rest),
    // The same build string the app reads; record.push is on only when vyzn_sync_v1 is in it.
    flags: parseFlags(process.env.VITE_JARVIS_FLAGS),
    // The stop switch for writes (10/10 item 30): set HAIGEN_WRITES_STOPPED=1 on the deploy and no assistant starts a change.
    writesStopped: process.env.HAIGEN_WRITES_STOPPED === "1",
  };

  const url = new URL(req.url);
  const door = doorOf(url);
  if (door) {
    const host = req.headers.get("x-forwarded-host") || url.host;
    const origin = `https://${host}`;
    const now = () => new Date();
    // The second connector address, for a second assistant on one account. The door, its keys and its tiers are the same.
    const second = url.searchParams.get("as") === "duet" || url.pathname.replace(/\/+$/, "").endsWith("/mcp/duet");
    const bodyText = req.method === "POST" ? await req.text() : "";
    const done = door === "mcp"
      ? await handleMcpRequest({ method: req.method, authorization: req.headers.get("authorization"), bodyText, origin, accept: req.headers.get("accept"), ...(second ? { path: "/mcp/duet" } : {}) }, deps)
      : door === "prm" ? protectedResourceMetadata(origin, second ? "/mcp/duet" : "/mcp")
      : door === "asm" ? authorizationServerMetadata(origin)
      : req.method === "OPTIONS" ? { status: 204, body: null, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "authorization, content-type" } }
      : req.method !== "POST" ? { status: 405, body: { error: "invalid_request" }, headers: { allow: "POST" } }
      : door === "register" ? await register(bodyText, service, now)
      : door === "token" ? await exchange(bodyText, req.headers.get("content-type") ?? "", req.headers.get("authorization"), service, now, deps)
      : door === "describe" ? await describeRequest(bodyText, service)
      : await issueCode(bodyText, service, deps, now);
    // The door, the status and the protocol method only. Never a body, a key, a code or a verifier.
    console.log("[agent]", door, done.status);
    // Round 7 (31 December 2026): the token door's own line — which grant was asked for and whether it was answered.
    // The grant kind is the one word of the request that is not a secret; codes, tokens and verifiers are never logged.
    if (door === "token") {
      let grant = "unknown";
      try {
        const raw: unknown = (req.headers.get("content-type") ?? "").includes("application/json")
          ? (JSON.parse(bodyText) as { grant_type?: unknown } | null)?.grant_type
          : new URLSearchParams(bodyText).get("grant_type");
        if (raw === "authorization_code" || raw === "refresh_token") grant = raw;
      } catch { /* an unparseable body is the exchange's answer to give, not the log's */ }
      console.log("[oauth]", `grant_type=${grant}`, done.status < 400 ? "outcome=success" : "outcome=failure", `status=${done.status}`);
    }
    if (done.stream) {
      // The MCP door's events/stream (THE PING): one SSE frame per Room message, written the moment the held wait answers.
      const frames = done.stream;
      const enc = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        async start(controller) {
          try { for await (const f of frames) controller.enqueue(enc.encode(f)); } catch { /* the client went away; nothing to say */ }
          controller.close();
        },
      });
      return new Response(body, { status: done.status, headers: done.headers ?? {} });
    }
    if (done.body === null) return new Response(null, { status: done.status, headers: done.headers ?? {} });
    return json(done.body, done.status, done.headers ?? {});
  }

  const out = await handleAgentRequest(
    { method: req.method, authorization: req.headers.get("authorization"), bodyText: req.method === "POST" ? await req.text() : "" },
    deps,
  );
  // Observability, minimal: the status, the code and the correlation id.
  // Never the body, a title, an address or a token.
  const code = (out.body as { code?: string } | null)?.code;
  console.log("[agent]", out.status, code ?? "ok", (out.body as { correlation_id?: string } | null)?.correlation_id ?? "");
  return json(out.body, out.status, out.headers ?? {});
}
