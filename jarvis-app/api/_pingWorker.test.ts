import { describe, it, expect, vi } from "vitest";
import { ledgerSources, runPings, takeReceipt, type PingDeps, type PingRow } from "./_pingWorker";
import { bytesToB64u, receiptKey } from "../src/push/webPushSend";

// What is handed to the sender, before it is sealed: the real sender still runs, and seals it.
const { payloads } = vi.hoisted(() => ({ payloads: [] as { url: string; title: string; body: string; ping: string }[] }));
vi.mock("../src/push/webPushSend", async (orig) => {
  const real = await orig<typeof import("../src/push/webPushSend")>();
  return { ...real, sendPush: (...a: Parameters<typeof real.sendPush>) => { payloads.push(a[1] as (typeof payloads)[number]); return real.sendPush(...a); } };
});

async function keys() {
  const dev = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const sign = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  return {
    p256dh: bytesToB64u(new Uint8Array(await crypto.subtle.exportKey("raw", dev.publicKey))),
    auth: bytesToB64u(crypto.getRandomValues(new Uint8Array(16))),
    vapid: { publicKey: bytesToB64u(new Uint8Array(await crypto.subtle.exportKey("raw", sign.publicKey))), privateKey: ((await crypto.subtle.exportKey("jwk", sign.privateKey)) as JsonWebKey).d!, subject: "https://example.test" },
  };
}
const PING = "11111111-1111-4111-8111-111111111111";
const WORDS = "Practice moved to five";

async function world(rows: (k: Awaited<ReturnType<typeof keys>>) => PingRow[], answer: (url: string) => number | Error = () => 201, over: Partial<PingDeps> = {}) {
  const k = await keys();
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args });
    if (fn === "knock_cron_ok") return { data: args.p_token === "good", error: null };
    if (fn === "owner_ping_take") return { data: rows(k), error: null };
    return { data: { ok: true }, error: null };
  });
  const sent: { url: string; body: ArrayBuffer }[] = [];
  const doFetch = vi.fn(async (url: string, init: { body: ArrayBuffer }) => {
    sent.push({ url, body: init.body });
    const a = answer(url);
    if (a instanceof Error) throw a;
    return new Response(null, { status: a });
  });
  const deps: PingDeps = { rpc, fetch: doFetch as unknown as typeof fetch, vapid: k.vapid, secret: "server-secret", now: () => Date.now(), ...over };
  return { k, calls, sent, deps, of: (fn: string) => calls.filter((c) => c.fn === fn).map((c) => c.args) };
}
const row = (k: { p256dh: string; auth: string }, devices: string[]): PingRow => ({ id: PING, owner: "o", kind: "message", title: "Dot", body: WORDS, tag: "message:x", url: "/?open=room",
  devices: devices.map((e, i) => ({ id: `d${i}`, endpoint: e, p256dh: k.p256dh, auth: k.auth })) });

describe("Dave's ping, sent", () => {
  it("is refused without the clock's own token, before anything is taken", async () => {
    const w = await world((k) => [row(k, ["https://web.push.apple.com/1"])]);
    expect((await runPings("", w.deps)).status).toBe(401);
    expect((await runPings("bad", w.deps)).status).toBe(401);
    expect(w.of("owner_ping_take")).toHaveLength(0);
    expect(w.sent).toHaveLength(0);
  });
  it("goes to every device, each result is written down, and the ping is settled sent", async () => {
    const w = await world((k) => [row(k, ["https://web.push.apple.com/1", "https://web.push.apple.com/2"])]);
    const out = await runPings("good", w.deps);
    expect(out).toEqual({ status: 200, body: { sent: 1, failed: 0, devices: 2, gone: 0 } });
    // The two go out side by side, so which lands first is not promised.
    expect(w.sent.map((s) => s.url).sort()).toEqual(["https://web.push.apple.com/1", "https://web.push.apple.com/2"]);
    expect(w.of("push_device_result").sort((x, y) => String(x.p_device).localeCompare(String(y.p_device)))).toEqual([{ p_device: "d0", p_ok: true, p_gone: false }, { p_device: "d1", p_ok: true, p_gone: false }]);
    expect(w.of("owner_ping_settle")).toEqual([{ p_ping: PING, p_outcome: "sent", p_code: null, p_devices: 2 }]);
  });
  it("the words leave sealed: nothing readable is on the wire or in anything written down", async () => {
    const w = await world((k) => [row(k, ["https://web.push.apple.com/1"])]);
    await runPings("good", w.deps);
    expect(new TextDecoder().decode(w.sent[0]!.body)).not.toContain("Practice");
    expect(JSON.stringify(w.calls)).not.toContain("Practice");
  });
  it("one device gone and one good is still sent, and the gone one is marked", async () => {
    const w = await world((k) => [row(k, ["https://web.push.apple.com/gone", "https://web.push.apple.com/2"])], (u) => (u.endsWith("gone") ? 410 : 201));
    const out = await runPings("good", w.deps);
    expect(out.body).toEqual({ sent: 1, failed: 0, devices: 1, gone: 1 });
    // The two sends run side by side, so which result is recorded first is not fixed: find the gone one by its device.
    const results = w.of("push_device_result") as { p_device: string }[];
    expect(results.find((r) => r.p_device === "d0")).toEqual({ p_device: "d0", p_ok: false, p_gone: true });
    expect(results.find((r) => r.p_device === "d1")).toEqual({ p_device: "d1", p_ok: true, p_gone: false });
    expect(w.of("owner_ping_settle")[0]).toMatchObject({ p_outcome: "sent", p_devices: 1 });
  });
  it("every device failing is a failure with the service's own code, never a silent yes", async () => {
    const w = await world((k) => [row(k, ["https://web.push.apple.com/1"])], () => 500);
    expect((await runPings("good", w.deps)).body).toEqual({ sent: 0, failed: 1, devices: 0, gone: 0 });
    expect(w.of("owner_ping_settle")).toEqual([{ p_ping: PING, p_outcome: "failed", p_code: "500", p_devices: 0 }]);
  });
  it("a push service that never answers is a failure, and the worker still finishes", async () => {
    const w = await world((k) => [row(k, ["https://web.push.apple.com/1"])], () => new Error("down"));
    expect((await runPings("good", w.deps)).body).toMatchObject({ failed: 1 });
    expect(w.of("owner_ping_settle")[0]).toMatchObject({ p_outcome: "failed", p_code: "NO_ANSWER" });
  });
  it("with no sending key set up, nothing is sent and the ping says why", async () => {
    const w = await world((k) => [row(k, ["https://web.push.apple.com/1"])], () => 201, { vapid: { publicKey: "", privateKey: "", subject: "" } });
    await runPings("good", w.deps);
    expect(w.sent).toHaveLength(0);
    expect(w.of("owner_ping_settle")).toEqual([{ p_ping: PING, p_outcome: "failed", p_code: "NOT_SET_UP", p_devices: 0 }]);
  });
  it("the database not answering is said, not swallowed", async () => {
    const w = await world(() => []);
    (w.deps.rpc as ReturnType<typeof vi.fn>).mockImplementation(async (fn: string) => (fn === "knock_cron_ok" ? { data: true, error: null } : { data: null, error: { code: "500" } }));
    expect((await runPings("good", w.deps)).status).toBe(503);
  });
});

// 27 December 2026, line 27 of his list: a notification opens the exact thing. The ledger row holds what a ping is owed for; the alert's
// address now carries that id, and nothing else new.
describe("the alert names the exact thing", () => {
  const SRC = "33333333-3333-4333-8333-333333333333";
  const P = (n: number) => `${n}${PING.slice(1)}`;
  const kinds: [string, string, string][] = [["message", "/?open=room", `/?open=room&what=message&id=${SRC}`], ["question", "/?open=hub", `/?open=hub&what=question&id=${SRC}`],
    ["request", "/?open=hub", `/?open=hub&what=request&id=${SRC}`], ["trouble", "/?open=hub", `/?open=hub&what=trouble&id=${SRC}`]];
  const rowsOf = (k: { p256dh: string; auth: string }): PingRow[] => kinds.map(([kind, url], i) => ({ ...row(k, ["https://web.push.apple.com/" + i]), id: P(i + 1), kind, url }));

  it("a message, a question, a request and trouble each carry their own id in the address, and the words are as they were", async () => {
    payloads.length = 0;
    const sources = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, SRC])));
    const w = await world(rowsOf, () => 201, { sources });
    expect((await runPings("good", w.deps)).body).toMatchObject({ sent: 4, failed: 0 });
    for (const [i, [, , want]] of kinds.entries()) {
      const sent = payloads.find((p) => p.ping === P(i + 1))!;
      expect(sent.url).toBe(want);
      expect(sent).toMatchObject({ title: "Dot", body: WORDS });
    }
    // Asked once, for exactly what was taken, and by id only.
    expect(sources).toHaveBeenCalledTimes(1);
    expect([...sources.mock.calls[0]![0]].sort()).toEqual([P(1), P(2), P(3), P(4)]);
  });
  it("the id is on the wire sealed like the words, and never in anything written down", async () => {
    const w = await world(rowsOf, () => 201, { sources: async (ids) => Object.fromEntries(ids.map((id) => [id, SRC])) });
    await runPings("good", w.deps);
    for (const s of w.sent) expect(new TextDecoder().decode(s.body)).not.toContain(SRC);
    expect(JSON.stringify(w.calls)).not.toContain(SRC);
  });
  it("the ledger not answering, answering late with an error, or not being asked at all sends the alert with its place, on time", async () => {
    for (const sources of [async () => { throw new Error("down"); }, async () => ({}), undefined] as (PingDeps["sources"] | undefined)[]) {
      payloads.length = 0;
      const w = await world((k) => [row(k, ["https://web.push.apple.com/1"])], () => 201, sources ? { sources } : {});
      expect((await runPings("good", w.deps)).body).toEqual({ sent: 1, failed: 0, devices: 1, gone: 0 });
      expect(payloads.map((p) => p.url)).toEqual(["/?open=room"]);
      expect(w.of("owner_ping_settle")).toEqual([{ p_ping: PING, p_outcome: "sent", p_code: null, p_devices: 1 }]);
    }
  });
  it("a source that is not an id, or belongs to another ping, changes nothing", async () => {
    payloads.length = 0;
    const w = await world((k) => [row(k, ["https://web.push.apple.com/1"])], () => 201, { sources: async () => ({ [PING]: "Practice moved&open=hub", [P(9)]: SRC }) });
    await runPings("good", w.deps);
    expect(payloads.map((p) => p.url)).toEqual(["/?open=room"]);
  });
  it("a test alert opens the app and names nothing", async () => {
    payloads.length = 0;
    const w = await world((k) => [{ ...row(k, ["https://web.push.apple.com/1"]), kind: "test", url: "/" }], () => 201, { sources: async (ids) => Object.fromEntries(ids.map((id) => [id, SRC])) });
    await runPings("good", w.deps);
    expect(payloads.map((p) => p.url)).toEqual(["/"]);
  });
  it("nothing taken, or no sending key, and the ledger is not asked", async () => {
    const sources = vi.fn(async () => ({}));
    await runPings("good", (await world(() => [], () => 201, { sources })).deps);
    await runPings("good", (await world((k) => [row(k, ["https://web.push.apple.com/1"])], () => 201, { sources, vapid: { publicKey: "", privateKey: "", subject: "" } })).deps);
    await runPings("bad", (await world((k) => [row(k, ["https://web.push.apple.com/1"])], () => 201, { sources })).deps);
    expect(sources).not.toHaveBeenCalled();
  });
});

describe("the ledger read behind it", () => {
  const SRC = "33333333-3333-4333-8333-333333333333";
  const answer = (status: number, body: unknown) => vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
  it("asks this app's own database for ids only, by id, with the server's key and a short limit", async () => {
    const f = answer(200, [{ id: PING, source_id: SRC }]);
    expect(await ledgerSources("https://db.example", "service-key", f as unknown as typeof fetch)([PING])).toEqual({ [PING]: SRC });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`https://db.example/rest/v1/owner_ping?select=id,source_id&id=in.(${PING})`);
    expect(init!.headers).toEqual({ apikey: "service-key", Authorization: "Bearer service-key" });
    expect(init!.signal).toBeInstanceOf(AbortSignal);
    expect(init!.method ?? "GET").toBe("GET");
  });
  it("puts nothing in the address that is not an id, and asks nothing when there is nothing to ask", async () => {
    const f = answer(200, []);
    const read = ledgerSources("https://db.example", "service-key", f as unknown as typeof fetch);
    await read([PING, "x) or (1=1", "", "../auth/users"]);
    expect(f.mock.calls[0]![0]).toBe(`https://db.example/rest/v1/owner_ping?select=id,source_id&id=in.(${PING})`);
    await read(["nope"]); await read([]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(await ledgerSources("", "", f as unknown as typeof fetch)([PING])).toEqual({});
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("a refusal, or an answer that is not rows of ids, is no ids", async () => {
    expect(await ledgerSources("https://db.example", "k", answer(401, { message: "no" }) as unknown as typeof fetch)([PING])).toEqual({});
    expect(await ledgerSources("https://db.example", "k", answer(200, { id: PING }) as unknown as typeof fetch)([PING])).toEqual({});
    expect(await ledgerSources("https://db.example", "k", answer(200, [{ id: PING, source_id: 7 }, null, { id: 1 }]) as unknown as typeof fetch)([PING])).toEqual({});
  });
});

describe("the phone's receipt", () => {
  const deps = () => { const rpc = vi.fn(async () => ({ data: { ok: true, ms: 900 }, error: null })); return { rpc, secret: "server-secret" }; };
  it("with the ping's own key, the arrival is stamped", async () => {
    const d = deps();
    const out = await takeReceipt(PING, await receiptKey("server-secret", PING), false, d);
    expect(out).toEqual({ status: 200, body: { ok: true } });
    expect(d.rpc).toHaveBeenCalledWith("owner_ping_got", { p_ping: PING, p_opened: false });
  });
  it("a tap on the alert says it was opened", async () => {
    const d = deps();
    await takeReceipt(PING, await receiptKey("server-secret", PING), true, d);
    expect(d.rpc).toHaveBeenCalledWith("owner_ping_got", { p_ping: PING, p_opened: true });
  });
  it("a wrong key, another ping's key, no key and a thing that is no id all answer the same and stamp nothing", async () => {
    const d = deps();
    const other = await receiptKey("server-secret", "22222222-2222-4222-8222-222222222222");
    for (const [p, k] of [[PING, "x".repeat(32)], [PING, other], [PING, ""], ["not-an-id", "k"], ["'; drop table x; --", "k"]] as const) {
      expect(await takeReceipt(p, k, false, d)).toEqual({ status: 404, body: { ok: false } });
    }
    expect(d.rpc).not.toHaveBeenCalled();
  });
});
