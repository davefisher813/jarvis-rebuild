// THE CONNECTOR DOOR'S SIGN-IN (see mcp.ts). OAuth 2.1 with PKCE and dynamic client registration, the way Claude's and ChatGPT's
// connector settings sign in to a server, and stateless: nothing new is stored anywhere.
//
//   register  a client names its redirect addresses; its client id is those addresses, signed. Only Claude's and ChatGPT's own
//             addresses, and a local loopback for a desktop client, are accepted: a stranger's page cannot ask Dave for a key.
//   authorize the app's /connect page. Dave, signed in, picks the assistant; his device makes the key and sets its hash (0079), and
//             the page hands the key here once with the client's PKCE challenge.
//   code      the key sealed with AES-GCM under a key derived from the service secret, bound to the client, its redirect address
//             and the challenge, good for five minutes.
//   token     opens the code only with the PKCE verifier, and answers with the key as the access token, an expires_in, and a
//             refresh token: the key sealed again under its own label, bound to the client, good for ninety days. The refresh
//             grant hands back the same key (it does not age) and a fresh refresh token, and refuses a key that is no longer
//             connected, so replacing or revoking a key in the app still ends every token minted for it. ChatGPT hides the
//             tools of an OAuth connection that was issued no refresh token (see docs/catalog/AGENT-CONNECTOR-DOOR.md,
//             31 December 2026), so the refresh token is not optional decoration; Claude takes one too and is unchanged by it.
//
// The secret is derived from the service role key with HMAC, so no new environment variable exists to be forgotten; a rotated
// service key voids open codes and client ids, which costs one more sign-in.

import type { GatewayDeps, GatewayResponse } from "./handler";

export const KEY_PREFIX = "jarvis_agent_";
const CODE_SECONDS = 300;
/** The access token is the assistant's own key and does not age; this is only the lifetime told to the client, after which it
 *  uses its refresh token. A day keeps refreshes rare; the refresh grant below is the same door either way. */
export const ACCESS_SECONDS = 86400;
/** A refresh token's own life. Each refresh answers a fresh one, so a connection that is used at all never ages out. */
const REFRESH_SECONDS = 90 * 86400;
const CORS = { "access-control-allow-origin": "*" };
const NO_STORE = { "cache-control": "no-store", pragma: "no-cache" };

/** The addresses a connector may come back to. Claude (claude.ai, claude.com), ChatGPT (chatgpt.com, chat.openai.com), and a
 *  loopback address on the person's own machine (a desktop client's sign-in). Nothing else. */
export function redirectAllowed(uri: string): boolean {
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  if (u.hash || u.username || u.password) return false;
  if (u.protocol === "http:") return u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" || u.port) return false;
  return ["claude.ai", "claude.com", "chatgpt.com", "chat.openai.com"].includes(u.hostname);
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch { return null; }
}

async function hmac(secret: string, label: string, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(label + "\n" + data)));
}
async function aesKey(secret: string, purpose: "code" | "refresh" = "code"): Promise<CryptoKey> {
  const raw = await hmac(secret, "haigen-mcp-oauth-v1", purpose);
  return crypto.subtle.importKey("raw", raw as BufferSource, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

interface Client { r: string[]; n: string }

export async function clientIdFor(secret: string, client: Client): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(client)));
  return `hgc_${body}.${b64url(await hmac(secret, "haigen-mcp-oauth-v1", "client:" + body)).slice(0, 32)}`;
}
export async function readClientId(secret: string, id: string): Promise<Client | null> {
  const m = /^hgc_([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{32})$/.exec(id);
  if (!m) return null;
  const [, body = "", sig = ""] = m;
  const want = b64url(await hmac(secret, "haigen-mcp-oauth-v1", "client:" + body)).slice(0, 32);
  if (!same(want, sig)) return null;
  try {
    const c = JSON.parse(dec.decode(unb64url(body) ?? new Uint8Array())) as Client;
    return Array.isArray(c.r) && c.r.every((u) => typeof u === "string") ? c : null;
  } catch { return null; }
}
async function clientSecretFor(secret: string, clientId: string): Promise<string> {
  return "hgs_" + b64url(await hmac(secret, "haigen-mcp-oauth-v1", "secret:" + clientId));
}

interface Sealed { k: string; c: string; r: string; i: string; e: number }

async function seal(secret: string, s: Sealed): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(JSON.stringify(s))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv); out.set(ct, iv.length);
  return "hgo_" + b64url(out);
}
async function unseal(secret: string, code: string): Promise<Sealed | null> {
  const raw = code.startsWith("hgo_") ? unb64url(code.slice(4)) : null;
  if (!raw || raw.length < 29) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, await aesKey(secret), raw.slice(12));
    return JSON.parse(dec.decode(plain)) as Sealed;
  } catch { return null; }
}

interface SealedRefresh { k: string; i: string; e: number }

/** A refresh token: the key sealed under the refresh label and its own prefix, bound to the client it was issued to. Stateless
 *  like everything else here, so nothing can mark one spent; instead every refresh checks the key is still connected, and
 *  replacing or revoking the key in the app ends all of them at once. */
async function sealRefresh(secret: string, s: SealedRefresh): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret, "refresh"), enc.encode(JSON.stringify(s))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv); out.set(ct, iv.length);
  return "hgr_" + b64url(out);
}
async function unsealRefresh(secret: string, token: string): Promise<SealedRefresh | null> {
  const raw = token.startsWith("hgr_") ? unb64url(token.slice(4)) : null;
  if (!raw || raw.length < 29) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, await aesKey(secret, "refresh"), raw.slice(12));
    return JSON.parse(dec.decode(plain)) as SealedRefresh;
  } catch { return null; }
}

async function s256(verifier: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(verifier))));
}

const err = (status: number, error: string, description: string, extra: Record<string, string> = {}): GatewayResponse =>
  ({ status, body: { error, error_description: description }, headers: { ...CORS, ...NO_STORE, ...extra } });

/** RFC 9728: where this resource's sign-in lives. */
export function protectedResourceMetadata(origin: string, path = "/mcp"): GatewayResponse {
  return {
    status: 200,
    body: { resource: `${origin}${path}`, authorization_servers: [origin], bearer_methods_supported: ["header"], scopes_supported: ["haigen", "offline_access"], resource_name: "HAiGEN" },
    headers: CORS,
  };
}

/** RFC 8414: the sign-in's own addresses. */
export function authorizationServerMetadata(origin: string): GatewayResponse {
  return {
    status: 200,
    body: {
      issuer: origin,
      authorization_endpoint: `${origin}/connect`,
      token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`,
      response_types_supported: ["code"],
      // RFC 9207: the authorize answer carries iss, so the metadata says so. Round 5's experiment (31 December 2026):
      // see docs/catalog/AGENT-CONNECTOR-DOOR.md.
      authorization_response_iss_parameter_supported: true,
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
      scopes_supported: ["haigen", "offline_access"],
      service_documentation: `${origin}/connect`,
    },
    headers: CORS,
  };
}

/** RFC 7591, stateless. */
export async function register(bodyText: string, secret: string, now: () => Date): Promise<GatewayResponse> {
  let b: { redirect_uris?: unknown; client_name?: unknown; token_endpoint_auth_method?: unknown };
  try { b = JSON.parse(bodyText) as typeof b; } catch { return err(400, "invalid_client_metadata", "Not JSON."); }
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length || uris.length > 5 || uris.some((u) => u.length > 512)) return err(400, "invalid_redirect_uri", "Name one to five redirect addresses.");
  if (!uris.every(redirectAllowed)) return err(400, "invalid_redirect_uri", "HAiGEN connects to Claude and ChatGPT.");
  const name = typeof b.client_name === "string" ? b.client_name.slice(0, 60) : "";
  const client_id = await clientIdFor(secret, { r: uris, n: name });
  const method = b.token_endpoint_auth_method === "client_secret_post" || b.token_endpoint_auth_method === "client_secret_basic" ? b.token_endpoint_auth_method : "none";
  return {
    status: 201,
    body: {
      client_id, client_id_issued_at: Math.floor(now().getTime() / 1000), redirect_uris: uris, ...(name ? { client_name: name } : {}),
      grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: method,
      ...(method === "none" ? {} : { client_secret: await clientSecretFor(secret, client_id), client_secret_expires_at: 0 }),
    },
    headers: { ...CORS, ...NO_STORE },
  };
}

/** What the /connect page shows before Dave picks: which client, coming back to which address. Refuses anything not registered. */
export async function describeRequest(bodyText: string, secret: string): Promise<GatewayResponse> {
  let b: Record<string, unknown>;
  try { b = JSON.parse(bodyText) as Record<string, unknown>; } catch { return err(400, "invalid_request", "Not JSON."); }
  const client = typeof b.client_id === "string" ? await readClientId(secret, b.client_id) : null;
  if (!client) return err(400, "invalid_client", "This connection request isn't from a registered client.");
  const redirect = typeof b.redirect_uri === "string" ? b.redirect_uri : client.r.length === 1 ? client.r[0] ?? "" : "";
  if (!client.r.includes(redirect) || !redirectAllowed(redirect)) return err(400, "invalid_request", "The return address doesn't match.");
  return { status: 200, body: { client_name: client.n || null, redirect_host: new URL(redirect).hostname }, headers: NO_STORE };
}

/** The consent page's answer: a sealed code for an allowed key, or a refusal handed back to the client. Every answer that
 *  goes back (the code, and the access_denied refusal) carries iss, the issuer the metadata names (RFC 9207), so a client
 *  that supports the parameter can check the answer is this server's and use its stable callback. The outright refusals
 *  (bad client, bad return address) are not redirects and carry none, as they must not. */
export async function issueCode(bodyText: string, secret: string, deps: Pick<GatewayDeps, "rpc" | "sha256">, now: () => Date, origin: string): Promise<GatewayResponse> {
  let b: Record<string, unknown>;
  try { b = JSON.parse(bodyText) as Record<string, unknown>; } catch { return err(400, "invalid_request", "Not JSON."); }
  const client = typeof b.client_id === "string" ? await readClientId(secret, b.client_id) : null;
  if (!client) return err(400, "invalid_client", "This connection request isn't from a registered client.");
  const redirect = typeof b.redirect_uri === "string" ? b.redirect_uri : client.r.length === 1 ? client.r[0] ?? "" : "";
  if (!client.r.includes(redirect) || !redirectAllowed(redirect)) return err(400, "invalid_request", "The return address doesn't match.");
  const back = (params: Record<string, string>) => {
    const u = new URL(redirect);
    u.searchParams.set("iss", origin);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    if (typeof b.state === "string" && b.state) u.searchParams.set("state", b.state);
    return { status: 200, body: { redirect: u.toString() }, headers: NO_STORE };
  };
  if (b.deny === true) return back({ error: "access_denied" });
  const challenge = typeof b.code_challenge === "string" ? b.code_challenge : "";
  if ((b.code_challenge_method ?? "S256") !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return err(400, "invalid_request", "PKCE (S256) is required.");
  const key = typeof b.key === "string" ? b.key : "";
  if (!key.startsWith(KEY_PREFIX) || key.length < KEY_PREFIX.length + 32 || key.length > 200) return err(400, "invalid_request", "No key.");
  // The key must already be live: set a moment ago, on his device, by the key door. The same lookup the gateway makes.
  const who = await deps.rpc("agent_resolve_token", { p_token_hash: await deps.sha256(key) });
  if (who.error) return err(503, "temporarily_unavailable", "Couldn't reach HAiGEN.");
  const status = (who.data as { status?: unknown } | null)?.status;
  if (status !== "connected") return err(400, "access_denied", "That key isn't connected.");
  const code = await seal(secret, { k: key, c: challenge, r: redirect, i: b.client_id as string, e: Math.floor(now().getTime() / 1000) + CODE_SECONDS });
  return back({ code });
}

/** RFC 6749 4.1.3 with PKCE: the code and the verifier for the access token, which is the assistant's key. The answer also
 *  carries a refresh token (see sealRefresh), and the refresh grant (6) hands the same key back with a fresh one. `deps` is
 *  the token lookup, needed only by the refresh grant: a replaced or revoked key must not be renewable. */
export async function exchange(bodyText: string, contentType: string, authorization: string | null, secret: string, now: () => Date, deps?: Pick<GatewayDeps, "rpc" | "sha256">): Promise<GatewayResponse> {
  let b: Record<string, string> = {};
  if (contentType.includes("application/json")) {
    try { b = JSON.parse(bodyText) as Record<string, string>; } catch { return err(400, "invalid_request", "Not JSON."); }
  } else {
    b = Object.fromEntries(new URLSearchParams(bodyText));
  }
  let basicId = "", basicSecret = "";
  if (authorization?.startsWith("Basic ")) {
    try {
      const [id, sec] = atob(authorization.slice(6).trim()).split(":");
      basicId = decodeURIComponent(id ?? ""); basicSecret = decodeURIComponent(sec ?? "");
    } catch { return err(401, "invalid_client", "Bad client credentials."); }
  }
  const clientId = b.client_id || basicId;
  const presented = b.client_secret || basicSecret;
  if (b.grant_type === "refresh_token") {
    const sealedR = typeof b.refresh_token === "string" ? await unsealRefresh(secret, b.refresh_token) : null;
    if (!sealedR || sealedR.e < Math.floor(now().getTime() / 1000)) return err(400, "invalid_grant", "The refresh token is wrong or has expired.");
    if (clientId && clientId !== sealedR.i) return err(400, "invalid_grant", "The refresh token was issued to another client.");
    if (presented && !same(presented, await clientSecretFor(secret, sealedR.i))) return err(401, "invalid_client", "Bad client credentials.");
    if (!deps) return err(503, "temporarily_unavailable", "Couldn't reach HAiGEN.");
    const who = await deps.rpc("agent_resolve_token", { p_token_hash: await deps.sha256(sealedR.k) });
    if (who.error) return err(503, "temporarily_unavailable", "Couldn't reach HAiGEN.");
    if ((who.data as { status?: unknown } | null)?.status !== "connected") return err(400, "invalid_grant", "That key isn't connected any more.");
    const fresh = await sealRefresh(secret, { k: sealedR.k, i: sealedR.i, e: Math.floor(now().getTime() / 1000) + REFRESH_SECONDS });
    return { status: 200, body: { access_token: sealedR.k, token_type: "Bearer", scope: "haigen", expires_in: ACCESS_SECONDS, refresh_token: fresh }, headers: { ...CORS, ...NO_STORE } };
  }
  if (b.grant_type !== "authorization_code") return err(400, "unsupported_grant_type", "Only authorization_code and refresh_token.");
  const sealed = typeof b.code === "string" ? await unseal(secret, b.code) : null;
  if (!sealed || sealed.e < Math.floor(now().getTime() / 1000)) return err(400, "invalid_grant", "The code is wrong or has expired.");
  if (clientId && clientId !== sealed.i) return err(400, "invalid_grant", "The code was issued to another client.");
  if (presented && !same(presented, await clientSecretFor(secret, sealed.i))) return err(401, "invalid_client", "Bad client credentials.");
  if (b.redirect_uri && b.redirect_uri !== sealed.r) return err(400, "invalid_grant", "The return address doesn't match.");
  if (typeof b.code_verifier !== "string" || !/^[A-Za-z0-9._~-]{43,128}$/.test(b.code_verifier) || !same(await s256(b.code_verifier), sealed.c)) {
    return err(400, "invalid_grant", "The PKCE verifier doesn't match.");
  }
  const refresh = await sealRefresh(secret, { k: sealed.k, i: sealed.i, e: Math.floor(now().getTime() / 1000) + REFRESH_SECONDS });
  return { status: 200, body: { access_token: sealed.k, token_type: "Bearer", scope: "haigen", expires_in: ACCESS_SECONDS, refresh_token: refresh }, headers: { ...CORS, ...NO_STORE } };
}
