// The driver for mcpdoor.sh: the REAL MCP door and its sign-in (jarvis-app/src/substrate/gateway), against a local Postgres
// holding the real migrations, with a test key. The database is reached as the service role through psql, the way the edge
// route reaches it through PostgREST. Nothing here touches a real project. Bundled and run by mcpdoor.sh.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import type { GatewayDeps, RpcResult } from "../../../jarvis-app/src/substrate/gateway/handler";
import { handleMcpRequest } from "../../../jarvis-app/src/substrate/gateway/mcp";
import { exchange, issueCode, register } from "../../../jarvis-app/src/substrate/gateway/oauth";

const DB = process.env.MCPDOOR_DB!;
const KEY = process.env.MCPDOOR_KEY!;
const ORIGIN = "https://haigen.test";
const SECRET = "local-test-service-secret";
const now = () => new Date();
const quiet = { ...process.env, PGOPTIONS: "-c client_min_messages=warning" };

const psql = (sql: string) =>
  execFileSync("psql", ["-qAt", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", "set role service_role", "-c", sql], { encoding: "utf8", env: quiet, stdio: ["ignore", "pipe", "ignore"] }).trim();

const types = new Map<string, Map<string, string>>();
function argTypes(fn: string): Map<string, string> {
  if (!types.has(fn)) {
    const row = execFileSync("psql", ["-qAt", "-d", DB, "-c",
      `select array_to_json(proargnames)::text || '|' || array_to_json(proargtypes::regtype[]::text[])::text from pg_proc where proname = '${fn.replace(/'/g, "")}' and pronamespace = 'public'::regnamespace limit 1`], { encoding: "utf8", env: quiet }).trim();
    const [names, ts] = row.split("|");
    const n = JSON.parse(names || "[]") as string[];
    const t = JSON.parse(ts || "[]") as string[];
    types.set(fn, new Map(n.map((name, i) => [name, t[i]!])));
  }
  return types.get(fn)!;
}

const rpc = async (fn: string, args: Record<string, unknown>): Promise<RpcResult> => {
  try {
    const t = argTypes(fn);
    const call = Object.keys(args).map((k) => {
      const ty = t.get(k);
      if (!ty) throw new Error("no arg " + k);
      return args[k] === null || args[k] === undefined ? `${k} => null::${ty}` : /^jsonb?$/.test(ty) ? `${k} => (j->'${k}')::${ty}` : `${k} => (j->>'${k}')::${ty}`;
    }).join(", ");
    const out = psql(`select coalesce(to_jsonb(public.${fn}(${call}))::text, 'null') from (select $mcpj$${JSON.stringify(args)}$mcpj$::jsonb as j) s`);
    return { data: JSON.parse(out), error: null };
  } catch {
    return { data: null, error: { code: "pg" } };
  }
};

const deps: GatewayDeps = {
  rpc,
  sha256: async (s) => createHash("sha256").update(s).digest("hex"),
  correlationId: () => randomUUID(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let n = 0;
const call = (method: string, params: unknown, token: string) =>
  handleMcpRequest({ method: "POST", authorization: `Bearer ${token}`, bodyText: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }), origin: ORIGIN }, deps);
const toolText = (out: { body: unknown }) => {
  const r = (out.body as { result: { content: { text: string }[]; isError: boolean } }).result;
  return { isError: r.isError, data: JSON.parse(r.content[r.content.length - 1]!.text) as Record<string, unknown> };
};
const say = (label: string, value: unknown) => console.log(`${label}=${typeof value === "string" ? value : JSON.stringify(value)}`);

async function main() {
  const step = process.argv[2];
  if (step === "connect") {
    // The platform's whole sign-in, with the consent page's key: register, code, token.
    const CB = "https://claude.ai/api/mcp/auth_callback";
    const reg = await register(JSON.stringify({ redirect_uris: [CB], client_name: "Claude" }), SECRET, now);
    const client_id = (reg.body as { client_id: string }).client_id;
    const verifier = b64url(Buffer.from(randomUUID() + randomUUID()));
    const challenge = b64url(createHash("sha256").update(verifier).digest());
    const issued = await issueCode(JSON.stringify({ client_id, redirect_uri: CB, state: "st", code_challenge: challenge, code_challenge_method: "S256", key: KEY }), SECRET, deps, now);
    say("code_status", issued.status);
    const code = new URL((issued.body as { redirect: string }).redirect).searchParams.get("code") ?? "";
    const tok = await exchange(new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CB, client_id, code_verifier: verifier }).toString(), "application/x-www-form-urlencoded", null, SECRET, now);
    say("token_status", tok.status);
    const access = (tok.body as { access_token?: string }).access_token ?? "";
    say("token_is_key", access === KEY);

    const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test" } }, access);
    say("init_status", init.status);
    const list = await call("tools/list", {}, access);
    say("tools", ((list.body as { result: { tools: unknown[] } }).result.tools).length);
    const checkin = toolText(await call("tools/call", { name: "checkin", arguments: {} }, access));
    say("checkin_error", checkin.isError);
    say("checkin_keys", Object.keys(checkin.data).sort().join(","));
    const post = toolText(await call("tools/call", { name: "room_post", arguments: { body: "Hello from the MCP door." } }, access));
    say("post_error", post.isError);
    const read = toolText(await call("tools/call", { name: "room_read", arguments: {} }, access));
    say("read_has_it", ((read.data.messages as { body: string }[]) ?? []).some((m) => m.body === "Hello from the MCP door."));
  } else if (step === "never") {
    const post = toolText(await call("tools/call", { name: "room_post", arguments: { body: "Should not land." } }, KEY));
    say("never_code", post.data.code);
  } else if (step === "bogus") {
    const out = await call("initialize", {}, "jarvis_agent_" + "z".repeat(43));
    say("bogus_status", out.status);
  }
}
void main().catch((e) => { console.error("driver failed", e instanceof Error ? e.message : e); process.exit(2); });
