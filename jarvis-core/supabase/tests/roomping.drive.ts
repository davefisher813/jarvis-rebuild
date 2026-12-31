// The driver for roomping.sh: the REAL gateway and MCP door (jarvis-app/src/substrate/gateway) against a local Postgres holding
// every migration through 0080, with two TEST keys. Each database call is its own psql session, as each PostgREST request is its
// own connection, so a held wait in one session sees a post committed by another. Nothing here touches a real project.
import { execFile, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { handleAgentRequest, type GatewayDeps, type RpcResult } from "../../../jarvis-app/src/substrate/gateway/handler";
import { handleMcpRequest } from "../../../jarvis-app/src/substrate/gateway/mcp";
import { runKnocks } from "../../../jarvis-app/api/_knockWorker";

const run = promisify(execFile);
const DB = process.env.ROOMPING_DB!;
const DUET = process.env.ROOMPING_DUET_KEY!;
const DOT = process.env.ROOMPING_DOT_KEY!;
const DAVE = process.env.ROOMPING_DAVE!;
const quiet = { ...process.env, PGOPTIONS: "-c client_min_messages=warning" };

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
      if (ty === "uuid[]" && Array.isArray(args[k])) return `${k} => array(select jsonb_array_elements_text(j->'${k}'))::uuid[]`;
      return args[k] === null || args[k] === undefined ? `${k} => null::${ty}` : /^jsonb?$/.test(ty) ? `${k} => (j->'${k}')::${ty}` : `${k} => (j->>'${k}')::${ty}`;
    }).join(", ");
    const sql = `select coalesce(to_jsonb(public.${fn}(${call}))::text, 'null') from (select $rpj$${JSON.stringify(args)}$rpj$::jsonb as j) s`;
    const { stdout } = await run("psql", ["-qAt", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", "set role service_role", "-c", sql], { encoding: "utf8", env: quiet });
    return { data: JSON.parse(stdout.trim()), error: null };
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

const gw = (key: string, method: string, params: unknown = {}) =>
  handleAgentRequest({ method: "POST", authorization: `Bearer ${key}`, bodyText: JSON.stringify({ protocol_version: 1, method, params }) }, deps);

// This driver is the receiver. A cursor or an SSE write never confirms receipt.
// Confirm only what we parsed, after timing it, so an earlier leg cannot replay
// into a later one when the walk takes longer than the replay window.
async function acknowledge(key: string, ids: string[]) {
  if (!ids.length) return;
  const ack = await gw(key, "room.ack", { ids });
  if ((ack.body as { acked?: number }).acked !== ids.length) throw new Error("Room receipt count did not match the messages read");
}

/** Dave posts as himself, signed in, through room_post (0078), in his own session. Resolves when the row is committed. */
async function davePosts(body: string): Promise<void> {
  const sql = `select room_post($rp$${body}$rp$, null, null)`;
  await run("psql", ["-qAt", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", "set role authenticated",
    "-c", `select set_config('request.jwt.claims', '{"sub":"${DAVE}","role":"authenticated"}', false)`, "-c", sql], { encoding: "utf8", env: quiet });
}

const say = (label: string, value: unknown) => console.log(`${label}=${typeof value === "string" ? value : JSON.stringify(value)}`);
const ms = (a: bigint, b: bigint) => Number(b - a) / 1e6;
const pause = (n: number) => new Promise((r) => setTimeout(r, n));
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

/** Holds a wait for `key`, posts after `after` ms with `post`, and measures from the moment the post is committed to the answer. */
async function timeOne(key: string, post: () => Promise<void>, after = 1500) {
  const waited = gw(key, "room.wait", { wait_seconds: 20 });
  let committed = 0n;
  let started = 0n;
  const posting = pause(after).then(async () => { started = process.hrtime.bigint(); await post(); committed = process.hrtime.bigint(); });
  const out = await waited;
  const answered = process.hrtime.bigint();
  await posting;
  const b = out.body as { rang?: boolean; messages?: { id: string; body: string }[] };
  await acknowledge(key, (b.messages ?? []).map((m) => m.id));
  return { rang: b.rang === true, body: b.messages?.[0]?.body ?? "", fromCommit: ms(committed, answered), fromPost: ms(started, answered) };
}

async function main() {
  const step = process.argv[2];
  if (step === "held") {
    // One: a held wait answers the moment Dave posts, and the moment another assistant posts. Five of each.
    const dave: number[] = [];
    const daveFromPost: number[] = [];
    let rangAll = true;
    for (let i = 0; i < 5; i++) {
      const t = await timeOne(DUET, () => davePosts(`Dave ping ${i}`));
      rangAll &&= t.rang && t.body === `Dave ping ${i}`;
      dave.push(t.fromCommit); daveFromPost.push(t.fromPost);
    }
    say("dave_rang", rangAll);
    say("dave_median_ms", Math.round(median(dave)));
    say("dave_max_ms", Math.round(Math.max(...dave)));
    say("dave_post_to_answer_median_ms", Math.round(median(daveFromPost)));
    const agent: number[] = [];
    let agentRang = true;
    for (let i = 0; i < 5; i++) {
      const t = await timeOne(DUET, async () => { await gw(DOT, "room.post", { body: `Dot ping ${i}` }); });
      agentRang &&= t.rang && t.body === `Dot ping ${i}`;
      agent.push(t.fromCommit);
    }
    say("agent_rang", agentRang);
    say("agent_median_ms", Math.round(median(agent)));
    say("agent_max_ms", Math.round(Math.max(...agent)));
    // Its own message never rings it: Duet posts while holding, the wait runs on to its end.
    const own = gw(DUET, "room.wait", { wait_seconds: 2 });
    await pause(300);
    await gw(DUET, "room.post", { body: "Duet talking to itself" });
    say("own_rang", ((await own).body as { rang?: boolean }).rang);
  } else if (step === "wake") {
    // Two: Dot is holding nothing. Dave posts. Dot's very next touch, of any kind, leads with it; the next one does not repeat it.
    await gw(DOT, "room.read", {});
    await davePosts("Dot, look at the board when you can.");
    const first = await gw(DOT, "board", {});
    const keys = Object.keys(first.body as object);
    say("wake_first_key", keys[0]);
    const room = (first.body as { room?: { messages?: { body: string }[] } }).room;
    say("wake_has_it", (room?.messages ?? []).some((m) => m.body === "Dot, look at the board when you can."));
    say("wake_board_still_there", "board" in (first.body as object) || keys.length > 2);
    const second = await gw(DOT, "board", {});
    say("wake_second_room", "room" in (second.body as object));
    // Through MCP the same wake is the first thing the assistant reads in the tool's answer.
    await davePosts("Dot, one more.");
    const mcp = await handleMcpRequest({ method: "POST", authorization: `Bearer ${DOT}`, origin: "https://haigen.test",
      bodyText: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "board", arguments: {} } }) }, deps);
    const content = (mcp.body as { result: { content: { text: string }[] } }).result.content;
    say("mcp_lead", content[0]!.text.split("\n")[0]);
    say("mcp_lead_has_it", content[0]!.text.includes("Dot, one more."));
  } else if (step === "stream") {
    // Three: the platform's own notification. events/stream over MCP, the push a client that speaks the events extension holds.
    const out = await handleMcpRequest({ method: "POST", authorization: `Bearer ${DUET}`, origin: "https://haigen.test",
      bodyText: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "events/stream", params: { name: "room.message", arguments: {} } }) }, deps);
    say("stream_type", out.headers?.["content-type"]);
    const it = out.stream![Symbol.asyncIterator]();
    const active = JSON.parse((await it.next()).value.replace(/^event: message\ndata: /, "")) as { method: string };
    say("stream_first", active.method);
    let committed = 0n;
    const posting = pause(1500).then(async () => { await davePosts("Through the stream."); committed = process.hrtime.bigint(); });
    // With 0083 the stream first hands over what this seat is owed and has not acknowledged (nothing is lost across a restart),
    // then the new post. Read past what was owed; the time is the new post's.
    type Ev = { method: string; params: { data: { id: string; body: string }; _meta: Record<string, unknown> } };
    const owed: string[] = [];
    let ev: Ev;
    for (;;) {
      ev = JSON.parse((await it.next()).value.replace(/^event: message\ndata: /, "")) as Ev;
      if (ev.method !== "notifications/events/event" || ev.params.data.body === "Through the stream.") break;
      owed.push(ev.params.data.id);
    }
    const got = process.hrtime.bigint();
    say("stream_owed_first", owed.length);
    await posting;
    say("stream_event", ev.method);
    say("stream_body", ev.params.data.body);
    say("stream_sub_id", ev.params._meta["io.modelcontextprotocol/subscriptionId"]);
    say("stream_ms", Math.round(ms(committed, got)));
    await it.return?.(undefined);
    await acknowledge(DUET, [...new Set([...owed, ev.params.data.id])]);
    // events/poll: from now, then what came after.
    const poll = (cursor: string | null) => handleMcpRequest({ method: "POST", authorization: `Bearer ${DUET}`, origin: "https://haigen.test",
      bodyText: JSON.stringify({ jsonrpc: "2.0", id: 8, method: "events/poll", params: { name: "room.message", arguments: {}, cursor } }) }, deps);
    const p0 = (await poll(null)).body as { result: { events: unknown[]; cursor: string } };
    say("poll_start_events", p0.result.events.length);
    await davePosts("Polled.");
    const p1 = (await poll(p0.result.cursor)).body as { result: { events: { data: { body: string } }[] } };
    say("poll_next", p1.result.events.map((e) => e.data.body).join("|"));
  } else if (step === "named") {
    // Stub the clock authorization and external provider. The worker takes and settles a real local knock.
    const wake = () => JSON.parse(execFileSync("psql", ["-qAt", "-v", "ON_ERROR_STOP=1", "-d", DB, "-f", process.env.ROOMPING_PROOF!],
      { encoding: "utf8", env: quiet })).wakes[0];
    let prompt = "";
    const fired = await runKnocks("local", {
      rpc: (fn, args) => fn === "knock_cron_ok" ? Promise.resolve({ data: true, error: null }) : rpc(fn, args),
      fetch: async (_, init) => { prompt = JSON.parse(String(init?.body)).text; return Response.json({}); },
      tokens: { claude: "local" }, mail: { from: "", to: "" },
    });
    const seat = "P1 on call";
    const accepted = wake();
    say("named_knock", fired.body.accepted === 1 && prompt === `You have a message in the Room for P1. Check in as ${seat}.`
      && !!accepted.provider_said_yes && !accepted.awake && !accepted.answer && accepted.proven_under_minute === false);
    const waited = await gw(DUET, "room.wait", { seat, wait_seconds: 1 });
    const id = (waited.body as { messages?: { id: string }[] }).messages?.[0]?.id;
    if (!id || id !== process.env.ROOMPING_MESSAGE) throw new Error("The named seat did not receive the question");
    const ack = await gw(DUET, "room.ack", { seat, ids: [id] });
    const arrived = wake();
    say("named_arrival", (ack.body as { acked?: number }).acked === 1 && !!arrived.awake && !arrived.answer && arrived.proven_under_minute === false);
    const reply = await gw(DUET, "room.post", { seat, body: "Here.", reply_to: id });
    const answered = wake();
    say("named_reply", reply.status === 201 && answered.seat === seat && answered.for === "P1"
      && !!answered.question && !!answered.knock && !!answered.awake && !!answered.answer && answered.proven_under_minute === true);
  } else if (step === "never") {
    // Dave's Never on talk ends a held wait, and the wake never hands the Room over.
    const w = await gw(DUET, "room.wait", { wait_seconds: 2 });
    say("never_wait", (w.body as { code?: string }).code);
    const b = await gw(DUET, "board", {});
    say("never_wake_room", "room" in (b.body as object));
  }
}
void main().catch((e) => { console.error("driver failed", e instanceof Error ? e.message : e); process.exit(2); });
