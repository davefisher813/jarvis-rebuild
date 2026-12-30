// MAIL WHILE HAiGEN IS CLOSED. Held here: only the project's own clock opens it; it asks for the mailboxes that are due and no other; it goes
// home at once when the database is slow; it stops after two failures and never starts a mailbox late; it only reads Gmail; and what it answers
// and logs is counts, never an address or a word of mail. The read itself is the real one (sync.coverage.test.ts holds it).
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DUE_AFTER_MS, MAX_MAILBOXES, PATIENCE_MS, START_UNTIL_MS, runMailClock, type ReadMailbox } from "./_mailClock";
import syncHandler from "./email/sync";
import { encrypt } from "./_google";

const KEY = Buffer.alloc(32, 7).toString("base64");
const res = (body: unknown, status = 200): Response => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body }) as Response;
const get = (secret?: string) => new Request("https://x.test/api/email/sync", { method: "GET", ...(secret ? { headers: { authorization: `Bearer ${secret}` } } : {}) });
const box = (n: number) => ({ owner_id: `u${n}`, address: `box${n}@gmail.com` });

let asked: string[] = [];
let answer: (init?: RequestInit) => Promise<Response>;
let log: ReturnType<typeof vi.spyOn>;
const read = (r: (email: string) => Response | Promise<Response> = () => res({ ok: true })) => vi.fn<ReadMailbox>(async (_e, _u, email) => r(email));

beforeEach(() => {
  asked = [];
  answer = async () => res([]);
  for (const [k, v] of Object.entries({ CRON_SECRET: "cron-secret", VITE_SUPABASE_URL: "https://supa.test", VITE_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", GOOGLE_TOKEN_KEY: KEY, GOOGLE_CLIENT_ID: "web.apps", GOOGLE_CLIENT_SECRET: "shh" })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => { asked.push(url); return answer(init); }));
  log = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("who may start it", () => {
  it("nobody when no secret is set, and only the clock's own secret otherwise, before anything is read", async () => {
    const r = read();
    vi.stubEnv("CRON_SECRET", "");
    expect((await runMailClock(get("cron-secret"), r)).status).toBe(501);
    vi.stubEnv("CRON_SECRET", "cron-secret");
    for (const s of [undefined, "nope", "cron-secre", "cron-secret2"]) expect((await runMailClock(get(s), r)).status).toBe(401);
    expect(asked).toEqual([]);
    expect(r).not.toHaveBeenCalled();
  });
  it("a person's request still needs a person's sign-in: the clock's secret opens nothing by POST", async () => {
    answer = async () => res({}, 401);
    const r = await syncHandler(new Request("https://x.test/api/email/sync", { method: "POST", headers: { authorization: "Bearer cron-secret", "content-type": "application/json" }, body: JSON.stringify({ email: "box1@gmail.com" }) }));
    expect(r.status).toBe(401);
    expect(asked).toEqual(["https://supa.test/auth/v1/user"]);
  });
});

describe("which mailboxes", () => {
  it("connected, not paused, not read in the last twelve minutes or still catching up; longest untouched first, a few at most", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T17:00:00Z") });
    await runMailClock(get("cron-secret"), read());
    const u = new URL(asked[0]!);
    expect(u.pathname).toBe("/rest/v1/email_account");
    expect(Object.fromEntries(u.searchParams)).toEqual({
      select: "owner_id,address", state: "eq.connected", sync_state: "neq.paused",
      or: `(last_sync_at.is.null,last_sync_at.lt.${new Date(Date.parse("2026-12-25T17:00:00Z") - DUE_AFTER_MS).toISOString()},sync_state.eq.catching_up)`,
      order: "updated_at.asc", limit: String(MAX_MAILBOXES),
    });
  });
  it("none due: one small question and nothing else", async () => {
    const r = read();
    const out = await runMailClock(get("cron-secret"), r);
    expect(await out.json()).toEqual({ due: 0, read: 0, failed: 0, left: 0 });
    expect(asked).toHaveLength(1);
    expect(r).not.toHaveBeenCalled();
  });
  it("each due one is read once, for its own owner, one at a time", async () => {
    answer = async () => res([box(1), box(2), box(3)]);
    let open = 0, most = 0;
    const r = vi.fn<ReadMailbox>(async () => { most = Math.max(most, ++open); await Promise.resolve(); open--; return res({ ok: true }); });
    expect(await (await runMailClock(get("cron-secret"), r)).json()).toEqual({ due: 3, read: 3, failed: 0, left: 0 });
    expect(r.mock.calls.map((c) => c.slice(1))).toEqual([["u1", "box1@gmail.com"], ["u2", "box2@gmail.com"], ["u3", "box3@gmail.com"]]);
    expect(most).toBe(1);
  });
});

describe("a bad moment", () => {
  it("a database that says no: nothing is read", async () => {
    answer = async () => res({ message: "timeout" }, 504);
    const r = read();
    expect((await runMailClock(get("cron-secret"), r)).status).toBe(503);
    expect(r).not.toHaveBeenCalled();
  });
  it("a database that hangs: it gives up on its own and nothing is read", async () => {
    let limit: AbortSignal | null | undefined;
    const spy = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => { expect(ms).toBe(PATIENCE_MS); const c = new AbortController(); setTimeout(() => c.abort(), 5); return c.signal; });
    answer = (init) => new Promise((_, no) => { limit = init?.signal; limit?.addEventListener("abort", () => no(new Error("aborted"))); });
    const r = read();
    expect((await runMailClock(get("cron-secret"), r)).status).toBe(503);
    expect(spy).toHaveBeenCalled();
    expect(r).not.toHaveBeenCalled();
  });
  it("one failure is passed over, a second ends the turn, and a read that throws counts as one", async () => {
    answer = async () => res([box(1), box(2), box(3), box(4), box(5)]);
    const r = read((e) => { if (e.startsWith("box2")) return res({}, 503); if (e.startsWith("box4")) throw new Error("gone"); return res({ ok: true }); });
    expect(await (await runMailClock(get("cron-secret"), r)).json()).toEqual({ due: 5, read: 2, failed: 2, left: 1 });
    expect(r).toHaveBeenCalledTimes(4);
  });
  it("no mailbox is started late: the rest wait for the next turn", async () => {
    vi.useFakeTimers({ now: 0 });
    answer = async () => res([box(1), box(2), box(3)]);
    const r = read(() => { vi.setSystemTime(Date.now() + START_UNTIL_MS / 2); return res({ ok: true }); });
    expect(await (await runMailClock(get("cron-secret"), r)).json()).toEqual({ due: 3, read: 2, failed: 0, left: 1 });
  });
});

describe("through the real route", () => {
  it("reads new mail into the cache, only ever GETs from Gmail, and says and logs counts alone", async () => {
    const enc = await encrypt("1//refresh", KEY);
    const calls: { url: string; method: string; body: Record<string, unknown> | null }[] = [];
    const state = { sync_state: "current", sync_epoch: 1, coverage_start: null, verified_through_at: "2026-12-25T10:00:00Z", last_sync_at: "2026-12-25T10:00:00Z", cursor: "h1", crawl: null };
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET", body: typeof init?.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) as Record<string, unknown> : null });
      if (url.includes("limit=" + MAX_MAILBOXES)) return res([box(1)]);
      if (url.includes("oauth2.googleapis.com/token")) return res({ access_token: "ya29.secret", expires_in: 3599 });
      if (url.includes("/rest/v1/google_tokens")) return res([{ email: "box1@gmail.com", token_enc: enc }]);
      if (url.includes("/rpc/email_account_upsert")) return res({ account_id: "a1" });
      if (url.includes("/rest/v1/email_account?")) return res([{ id: "a1", cursor: "h1", state: "connected" }]);
      if (url.includes("/rpc/email_coverage_state")) return res(state);
      if (url.includes("/rpc/email_coverage_checked")) return res({ state });
      if (url.includes("/rpc/email_sync_apply")) return res({ last_sync_at: "2026-12-25T17:00:00Z" });
      if (url.includes("/rpc/google_")) return res({}, 404);
      if (url.includes("/history?")) return res({ history: [{ messagesAdded: [{ message: { id: "m1" } }] }], historyId: "h2" });
      if (url.includes("/messages/m1")) return res({ id: "m1", threadId: "t1", internalDate: "1790000000000", snippet: "the secret words", labelIds: ["INBOX"], payload: { headers: [{ name: "From", value: "A <a@x.test>" }, { name: "Subject", value: "Private subject" }] } });
      throw new Error("unexpected " + url);
    }));
    const r = await syncHandler(get("cron-secret"));
    const text = JSON.stringify(await r.json());
    expect(JSON.parse(text)).toEqual({ due: 1, read: 1, failed: 0, left: 0 });
    const applied = calls.filter((c) => c.url.includes("/rpc/email_sync_apply"));
    expect(applied).toHaveLength(1);
    expect(applied[0]!.body).toMatchObject({ p_owner: "u1", p_account: "a1", p_cursor: "h2", p_advance: true });
    expect((applied[0]!.body!.p_messages as { provider_id: string }[]).map((m) => m.provider_id)).toEqual(["m1"]);
    const google = calls.filter((c) => c.url.includes("gmail.googleapis.com"));
    expect(google.length).toBeGreaterThan(0);
    expect(google.every((c) => c.method === "GET")).toBe(true);
    expect(calls.some((c) => c.url.includes("/auth/v1/"))).toBe(false);
    expect(text + JSON.stringify(log.mock.calls)).not.toMatch(/box1|gmail\.com|u1|secret|Private|ya29/);
  });
});

// Dot, 25 December: he can open HAiGEN, pause a mailbox or disconnect it while the clock is still reading it.
describe("the clock gives way", () => {
  const run = async (now: Record<string, unknown>, method: "GET" | "POST" = "GET") => {
    const enc = await encrypt("1//refresh", KEY);
    const state = { sync_state: "current", sync_epoch: 1, coverage_start: null, verified_through_at: "2026-12-25T10:00:00Z", last_sync_at: "2026-12-25T10:00:00Z", cursor: "h1", crawl: null };
    let applied = 0, looked = false;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("/auth/v1/user")) return res({ id: "u1" });
      if (url.includes("limit=" + MAX_MAILBOXES)) return res([box(1)]);
      if (url.includes("oauth2.googleapis.com/token")) return res({ access_token: "ya29.secret", expires_in: 3599 });
      if (url.includes("/rest/v1/google_tokens")) return res([{ email: "box1@gmail.com", token_enc: enc }]);
      if (url.includes("/rpc/email_account_upsert")) return res({ account_id: "a1" });
      if (url.includes("select=state,sync_state,cursor")) { looked = true; return res([{ state: "connected", sync_state: "current", cursor: "h1", ...now }]); }
      if (url.includes("/rest/v1/email_account?")) return res([{ id: "a1", cursor: "h1", state: "connected" }]);
      if (url.includes("/rpc/email_coverage_state")) return res(state);
      if (url.includes("/rpc/email_coverage_checked")) return res({ state });
      if (url.includes("/rpc/email_sync_apply")) { applied++; return res({ last_sync_at: "2026-12-25T17:00:00Z" }); }
      if (url.includes("/rpc/google_")) return res({}, 404);
      if (url.includes("/history?")) return res({ history: [{ messagesAdded: [{ message: { id: "m1" } }] }], historyId: "h2" });
      if (url.includes("/messages/m1")) return res({ id: "m1", threadId: "t1", internalDate: "1790000000000", snippet: "s", labelIds: ["INBOX"], payload: { headers: [] } });
      throw new Error("unexpected " + url);
    }));
    const r = await syncHandler(method === "GET" ? get("cron-secret") : new Request("https://x.test/api/email/sync", { method: "POST", headers: { authorization: "Bearer person", "content-type": "application/json" }, body: JSON.stringify({ email: "box1@gmail.com" }) }));
    expect(r.status).toBe(200);
    return { applied, looked };
  };
  it("nothing changed meanwhile: it writes, after one last look", async () => { expect(await run({})).toEqual({ applied: 1, looked: true }); });
  it("he read it first, paused it or disconnected it: what the clock read is dropped", async () => {
    for (const now of [{ cursor: "h3" }, { sync_state: "paused" }, { state: "disconnected" }]) expect(await run(now), JSON.stringify(now)).toEqual({ applied: 0, looked: true });
  });
  it("his own refresh is as it was", async () => { expect(await run({ cursor: "h3" }, "POST")).toEqual({ applied: 1, looked: false }); });
});

it("the clock is set to this route, once an hour, and off the hour's crowded minutes", () => {
  const { crons } = JSON.parse(readFileSync(resolve(__dirname, "../vercel.json"), "utf8")) as { crons: { path: string; schedule: string }[] };
  expect(crons.filter((c) => c.path === "/api/email/sync")).toEqual([{ path: "/api/email/sync", schedule: "37 * * * *" }]);
});
