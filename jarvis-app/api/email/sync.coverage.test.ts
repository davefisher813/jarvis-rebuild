// THE COVERAGE CRAWL, END TO END OVER A FAKE GMAIL AND A FAKE DATABASE (Email v1 spec 2026-10-08, sections 8.1 and 8.3;
// AC39 "OAuth succeeds but history incomplete -> Connected + Catching up; not Current", AC40 "Expired checkpoint /
// interrupted pages -> safe resync; stable IDs; no premature freshness advancement"). The real handler runs. The database
// is a small in-memory model of migration 0065's functions with the same guards (epoch, expected page token, every label
// listed before completion), so what the route SENDS and what the account ends up saying are both held here; the real
// functions are proven on Postgres by jarvis-core/supabase/tests/email_coverage.sh.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import syncHandler, { COVERAGE_DAYS, CRAWL_MAX_PAGES, CRAWL_PAGE, READS_PER_CALL } from "./sync";
import { encrypt } from "../_google";

const KEY = Buffer.alloc(32, 7).toString("base64");
const USER = "user-1";
const DAVE = "dave@gmail.com";
const ACCT = "acct-dave";

const res = (body: unknown, status = 200): Response => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body }) as Response;
const meta = (id: string, labels: string[]) => ({
  id, threadId: `thr-${id}`, historyId: "h5", internalDate: "1790000000000", snippet: "s", labelIds: labels,
  payload: { headers: [{ name: "From", value: "A <a@x.test>" }, { name: "To", value: DAVE }, { name: "Subject", value: `Subject ${id}` }] },
});

interface Progress { next: string | null; done: boolean; listed: number }
interface Crawl { epoch: number; history_id: string; order: string[]; labels: Record<string, Progress> }

/** Migration 0065's functions, as a model: the same refusals, the same state. */
class Db {
  state = "connected";
  sync_state = "not_started";
  sync_epoch = 0;
  coverage_start: string | null = null;
  verified_through_at: string | null = null;
  last_sync_at: string | null = null;
  cursor: string | null = null;
  crawl: Crawl | null = null;
  rows = new Map<string, string[]>();
  removed = new Set<string>();
  /** provider_revision: the history record each cached copy is as new as. */
  revisions = new Map<string, string>();
  /** updated_at, and when he last signed in. A copy with no time of its own was kept in between. */
  updated = new Map<string, string>();
  connected_at = "2026-12-01T00:00:00+00:00";
  json() { return { account_id: ACCT, sync_state: this.sync_state, sync_epoch: this.sync_epoch, coverage_start: this.coverage_start, verified_through_at: this.verified_through_at, last_sync_at: this.last_sync_at, cursor: this.cursor, crawl: this.crawl ? JSON.parse(JSON.stringify(this.crawl)) : null }; }
  apply(msgs: Array<{ provider_id: string; labels: string[]; history_id?: string }>, gone: string[], cursor: string | null, advance: boolean) {
    for (const m of msgs) { this.removed.delete(m.provider_id); this.rows.set(m.provider_id, m.labels); this.updated.set(m.provider_id, "2026-12-26T12:00:00+00:00"); if (m.history_id) this.revisions.set(m.provider_id, m.history_id); }
    for (const g of gone) { this.rows.delete(g); this.removed.add(g); }
    if (advance) { this.last_sync_at = "2026-10-10T12:00:00Z"; this.cursor = cursor ?? this.cursor; }
  }
  call(fn: string, b: Record<string, unknown>): Response {
    const msgs = (b.p_messages ?? []) as Array<{ provider_id: string; labels: string[] }>;
    switch (fn) {
      case "email_coverage_state": return res(this.json());
      case "email_coverage_begin": {
        const labels = b.p_labels as string[];
        this.sync_epoch++;
        this.sync_state = "catching_up";
        this.coverage_start = new Date(Date.now() - (b.p_days as number) * 86400e3).toISOString();
        this.crawl = { epoch: this.sync_epoch, history_id: String(b.p_history_id), order: labels, labels: Object.fromEntries(labels.map((l) => [l, { next: null, done: false, listed: 0 }])) };
        return res(this.json());
      }
      case "email_coverage_page": {
        const lp = this.crawl?.labels[String(b.p_label)];
        if (!this.crawl || this.sync_epoch !== b.p_epoch || !lp || lp.done || lp.next !== (b.p_page ?? null)) return res({ error: "STALE_PAGE", state: this.json() });
        this.apply(msgs, (b.p_removed ?? []) as string[], null, false);
        this.crawl.labels[String(b.p_label)] = { next: (b.p_next as string | null) ?? null, done: b.p_next == null, listed: lp.listed + msgs.length };
        return res({ upserted: msgs.length, removed: ((b.p_removed ?? []) as string[]).length, state: this.json() });
      }
      case "email_coverage_complete": {
        if (!this.crawl || this.sync_epoch !== b.p_epoch) return res({ error: "STALE_PAGE", state: this.json() });
        if (Object.values(this.crawl.labels).some((l) => !l.done)) return res({ error: "NOT_LISTED", state: this.json() });
        this.apply(msgs, (b.p_removed ?? []) as string[], String(b.p_cursor), true);
        this.sync_state = "current"; this.verified_through_at = "2026-10-10T12:00:00Z"; this.crawl = null;
        return res({ upserted: msgs.length, removed: ((b.p_removed ?? []) as string[]).length, last_sync_at: this.last_sync_at, state: this.json() });
      }
      case "email_coverage_checked": {
        if (this.crawl || this.sync_epoch !== b.p_epoch) return res({ error: "STALE_PAGE", state: this.json() });
        if (!this.verified_through_at) return res({ error: "NOT_LISTED", state: this.json() });
        this.sync_state = b.p_complete ? "current" : "catching_up";
        if (b.p_complete) this.verified_through_at = "2026-10-10T12:30:00Z";
        return res({ state: this.json() });
      }
    }
    throw new Error("unexpected rpc " + fn);
  }
}

type Call = { url: string; method: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
let db: Db;
const rpc = (fn: string) => calls.filter((c) => c.url.includes(`/rest/v1/rpc/${fn}`)).map((c) => c.body!);
const gmailCalls = () => calls.filter((c) => c.url.includes("gmail.googleapis.com")).map((c) => c.url.replace("https://gmail.googleapis.com/gmail/v1/users/me", ""));
const lists = () => gmailCalls().filter((p) => p.startsWith("/messages?")).map((p) => new URL("https://g.test" + p).searchParams);

/** A mailbox: per label, its pages of ids (token "LABEL:n" is page n); its history since the checkpoint. */
interface Mailbox {
  /** Runs once, right after the first email_sync_apply is committed (or before it, with `before`). */
  afterWrite?: () => void;
  beforeWrite?: () => void;
  pages: Record<string, string[][]>;
  profile?: string;
  history?: (label: string, start: string, pageToken: string | null) => Response;
  meta?: (id: string) => Response | undefined;
  list?: (label: string, pageToken: string | null) => Response | undefined;
}

async function stub(box: Mailbox) {
  const enc = await encrypt("1//refresh", KEY);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, method, body });
    const u = new URL(url, "https://x.test");
    if (url.includes("/auth/v1/user")) return res({ id: USER });
    if (url.includes("oauth2.googleapis.com/token")) return res({ access_token: "ya29.secret", expires_in: 3599 });
    if (url.includes("/rest/v1/google_tokens")) return res([{ email: DAVE, token_enc: enc }]);
    if (url.includes("/rest/v1/rpc/email_account_upsert")) return res({ account_id: ACCT });
    if (url.includes("/rest/v1/email_account?") && method === "PATCH") {
      // PostgREST: the filters and the write are one statement, so a row that no longer matches is not touched.
      const have: Record<string, string> = { state: db.state, sync_state: db.sync_state, sync_epoch: String(db.sync_epoch), cursor: String(db.cursor), coverage_crawl: JSON.stringify(db.crawl), connected_at: db.connected_at };
      for (const [k, v] of u.searchParams) {
        if (k === "id" || k === "owner_id" || k === "select") continue;
        const ok = v === "is.null" ? have[k] === "null" : v.startsWith("eq.") ? have[k] === v.slice(3) : v.startsWith("neq.") ? have[k] !== v.slice(4) : undefined;
        if (ok === undefined || !(k in have)) throw new Error("a filter this model does not know: " + k + "=" + v);
        if (!ok) return res([]);
      }
      if (typeof body!.cursor === "string") db.cursor = body!.cursor;
      if (body!.coverage_crawl) db.crawl = body!.coverage_crawl as Crawl;
      return res([{ id: ACCT }]);
    }
    if (url.includes("/rest/v1/email_account?") && url.includes("coverage_crawl")) return res([{ cursor: db.cursor, state: db.state, sync_state: db.sync_state, sync_epoch: db.sync_epoch, coverage_crawl: db.crawl, connected_at: db.connected_at }]);
    if (url.includes("/rest/v1/email_account?")) return res([{ id: ACCT, cursor: db.cursor, state: "connected", connected_at: db.connected_at }]);
    if (url.includes("/rest/v1/email_message?")) {
      const ids = [...u.searchParams.get("provider_id")!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
      if (method === "PATCH") {
        expect(u.searchParams.get("deleted_at")).toBe("not.is.null");
        const hit = ids.filter((id) => db.removed.has(id) && db.revisions.has(id));
        for (const id of hit) db.revisions.set(id, String(body!.provider_revision));
        return res(hit.map((id) => ({ id })));
      }
      // A removed copy is still a row.
      return res(ids.filter((id) => db.rows.has(id) || (db.removed.has(id) && db.revisions.has(id))).map((id) => ({ provider_id: id, provider_revision: db.revisions.get(id) ?? null, updated_at: db.updated.get(id) ?? "2026-12-21T00:00:00+00:00" })));
    }
    if (url.includes("/rest/v1/rpc/email_sync_apply")) {
      const before = box.beforeWrite, after = box.afterWrite;
      box.beforeWrite = box.afterWrite = undefined;
      before?.();
      db.apply((body!.p_messages ?? []) as Array<{ provider_id: string; labels: string[] }>, (body!.p_removed ?? []) as string[], (body!.p_cursor as string | null) ?? null, !!body!.p_advance);
      after?.();
      return res({ account_id: ACCT, upserted: (body!.p_messages as unknown[]).length, removed: 0, last_sync_at: db.last_sync_at });
    }
    if (url.includes("/rest/v1/rpc/email_sync_failed")) return res({ recorded: true });
    const fn = /\/rest\/v1\/rpc\/(email_coverage_\w+)/.exec(url)?.[1];
    if (fn) return db.call(fn, body ?? {});
    if (url.includes("/rest/v1/rpc/google_")) return res({}, 404);
    if (url.includes("gmail.googleapis.com")) {
      const path = url.replace("https://gmail.googleapis.com/gmail/v1/users/me", "");
      if (path.startsWith("/profile")) return res({ emailAddress: DAVE, historyId: box.profile ?? "h200" });
      if (path.startsWith("/history")) {
        const label = u.searchParams.get("labelId")!;
        return box.history ? box.history(label, u.searchParams.get("startHistoryId")!, u.searchParams.get("pageToken")) : res({ history: [], historyId: "h300" });
      }
      if (path.startsWith("/messages?")) {
        const label = u.searchParams.get("labelIds")!;
        const tok = u.searchParams.get("pageToken");
        const custom = box.list?.(label, tok);
        if (custom) return custom;
        const n = tok ? Number(tok.split(":")[1]) : 0;
        const pages = box.pages[label] ?? [];
        return res({ messages: (pages[n] ?? []).map((id) => ({ id })), ...(n + 1 < pages.length ? { nextPageToken: `${label}:${n + 1}` } : {}) });
      }
      const m = /^\/messages\/([^/?]+)\?format=metadata/.exec(path);
      if (m) {
        const custom = box.meta?.(m[1]!);
        if (custom) return custom;
        const label = Object.entries(box.pages).find(([, ps]) => ps.some((p) => p.includes(m[1]!)))?.[0] ?? "INBOX";
        return res(meta(m[1]!, [label]));
      }
    }
    throw new Error("unexpected " + method + " " + url);
  }));
}

const post = (body: unknown) => new Request("https://x.test/api/email/sync", { method: "POST", headers: { authorization: "Bearer jwt", "content-type": "application/json" }, body: JSON.stringify(body) });
const sync = async (body: unknown = { email: DAVE }) => { const r = await syncHandler(post(body)); return { status: r.status, json: (await r.json()) as Record<string, unknown> }; };
/** n pages of two ids each, for one label. */
const pagesOf = (label: string, n: number): string[][] => Array.from({ length: n }, (_, i) => [`${label[0]}${i}a`, `${label[0]}${i}b`]);

beforeEach(() => {
  calls = [];
  db = new Db();
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "web.apps.googleusercontent.com");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "shh");
  vi.stubEnv("GOOGLE_TOKEN_KEY", KEY);
  vi.stubEnv("VITE_SUPABASE_URL", "https://supa.test");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("the first sync is a coverage crawl, not a freshness claim (AC39)", () => {
  it("takes the history checkpoint first, starts catching_up, and does NOT mark current or advance freshness after the first pages", async () => {
    await stub({ pages: { INBOX: pagesOf("INBOX", CRAWL_MAX_PAGES + 2), SENT: pagesOf("SENT", 1) } });
    const r = await sync();
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ ok: true, coverage_complete: false, sync_state: "catching_up", next_page: null, last_sync_at: null });
    // The mailbox's clock is read before anything is listed, and kept as the crawl's checkpoint.
    expect(gmailCalls()[0]).toBe("/profile");
    expect(rpc("email_coverage_begin")[0]).toMatchObject({ p_history_id: "h200", p_labels: ["INBOX", "SENT"], p_days: COVERAGE_DAYS });
    // A bounded number of pages per call, every one applied through the crawl's own door, never through the freshness one.
    expect(rpc("email_coverage_page")).toHaveLength(CRAWL_MAX_PAGES);
    expect(rpc("email_sync_apply")).toEqual([]);
    expect(rpc("email_coverage_complete")).toEqual([]);
    expect(db.sync_state).toBe("catching_up");
    expect(db.last_sync_at).toBeNull();
    expect(db.verified_through_at).toBeNull();
    expect(db.cursor).toBeNull();
    expect(db.crawl!.labels.INBOX).toEqual({ next: `INBOX:${CRAWL_MAX_PAGES}`, done: false, listed: CRAWL_MAX_PAGES * 2 });
    expect(JSON.stringify(r.json)).not.toMatch(/ya29|1\/\/refresh/);
  });

  it("lists Inbox and then Sent, each inside the 90-day window, a page at a time", async () => {
    await stub({ pages: { INBOX: pagesOf("INBOX", 2), SENT: pagesOf("SENT", 2) } });
    await sync();
    const l = lists();
    expect(l.map((p) => p.get("labelIds"))).toEqual(["INBOX", "INBOX", "SENT", "SENT"]);
    const after = l.map((p) => Number(/^after:(\d+)$/.exec(p.get("q") ?? "")?.[1]));
    // One window for the whole crawl, so a page token stays valid between calls: 90 days back from the crawl's start.
    expect(new Set(after).size).toBe(1);
    expect(Math.abs(after[0]! * 1000 - (Date.now() - COVERAGE_DAYS * 86400e3))).toBeLessThan(60_000);
    expect(l.every((p) => p.get("maxResults") === String(CRAWL_PAGE))).toBe(true);
    expect(l.map((p) => p.get("pageToken"))).toEqual([null, "INBOX:1", null, "SENT:1"]);
    expect([...db.rows.keys()].sort()).toEqual(["I0a", "I0b", "I1a", "I1b", "S0a", "S0b", "S1a", "S1b"]);
  });

  it("an id in both Inbox and Sent, or twice on one page, is fetched once per page and kept as one row", async () => {
    await stub({ pages: { INBOX: [["x1", "x1", "x2"]], SENT: [["x2", "s9"]] } });
    await sync();
    const fetched = gmailCalls().filter((p) => p.includes("format=metadata")).map((p) => /messages\/([^?]+)/.exec(p)![1]);
    expect(fetched.filter((id) => id === "x1")).toHaveLength(1);
    expect([...db.rows.keys()].sort()).toEqual(["s9", "x1", "x2"]);
  });

  it("resumes from the persisted page on the next call, then reconciles from the checkpoint, and only then is current", async () => {
    await stub({
      pages: { INBOX: pagesOf("INBOX", CRAWL_MAX_PAGES + 2), SENT: pagesOf("SENT", 1) },
      // While the crawl ran: one message arrived, one was deleted. The history is read from the crawl's checkpoint, per label.
      history: (label, start) => {
        expect(start).toBe("h200");
        return label === "INBOX" ? res({ history: [{ messagesAdded: [{ message: { id: "new1" } }] }, { messagesDeleted: [{ message: { id: "I0a" } }] }], historyId: "h310" }) : res({ history: [], historyId: "h311" });
      },
    });
    const first = await sync();
    expect(first.json.coverage_complete).toBe(false);
    calls = [];
    const second = await sync();
    // Picked up exactly where the first call stopped; no second checkpoint, no restart.
    expect(lists()[0]!.get("pageToken")).toBe(`INBOX:${CRAWL_MAX_PAGES}`);
    expect(rpc("email_coverage_begin")).toEqual([]);
    expect(gmailCalls().some((p) => p === "/profile")).toBe(false);
    expect(gmailCalls().filter((p) => p.startsWith("/history")).map((p) => new URL("https://g.test" + p).searchParams.get("labelId"))).toEqual(["INBOX", "SENT"]);
    expect(rpc("email_coverage_complete")[0]).toMatchObject({ p_epoch: 1, p_cursor: "h310", p_removed: ["I0a"] });
    expect((rpc("email_coverage_complete")[0]!.p_messages as Array<{ provider_id: string }>).map((m) => m.provider_id)).toEqual(["new1"]);
    expect(second.json).toMatchObject({ ok: true, coverage_complete: true, sync_state: "current", last_sync_at: "2026-10-10T12:00:00Z" });
    expect(db).toMatchObject({ sync_state: "current", cursor: "h310", crawl: null, verified_through_at: "2026-10-10T12:00:00Z" });
    expect(db.rows.has("new1")).toBe(true);
    expect(db.rows.has("I0a")).toBe(false);
  });
});

describe("no premature freshness (AC40)", () => {
  it("an interrupted page (a metadata read that fails) writes nothing and the next call retries the same page", async () => {
    let broken = true;
    await stub({ pages: { INBOX: pagesOf("INBOX", 3), SENT: [] }, meta: (id) => (id === "I1b" && broken ? res({ error: "down" }, 503) : undefined) });
    const r = await sync();
    expect(r.status).toBe(503);
    // Page 0 is durable with its progress; page 1 wrote nothing, and its token is still the one awaited.
    expect(rpc("email_coverage_page").map((b) => b.p_page)).toEqual([null]);
    expect(db.crawl!.labels.INBOX).toMatchObject({ next: "INBOX:1", done: false, listed: 2 });
    expect(db.rows.has("I1a")).toBe(false);
    expect(db.last_sync_at).toBeNull();
    expect(rpc("email_sync_failed")[0]).toMatchObject({ p_account: ACCT, p_reauth: false });
    broken = false;
    calls = [];
    const again = await sync();
    expect(lists()[0]!.get("pageToken")).toBe("INBOX:1");
    expect(again.json).toMatchObject({ coverage_complete: true, sync_state: "current" });
  });

  it("completion waits for every label: a reconciliation cut off at its bound stays catching up, and only the crawl's checkpoint moves", async () => {
    await stub({ profile: "4000", pages: { INBOX: pagesOf("INBOX", 1), SENT: pagesOf("SENT", 1) }, history: (_l, _s, page) => res({ history: [{ id: String(4001 + Number(page ?? 0)) }], historyId: "9999", nextPageToken: String(Number(page ?? 0) + 1) }) });
    const r = await sync();
    expect(r.json).toMatchObject({ coverage_complete: false, sync_state: "catching_up" });
    expect(rpc("email_coverage_complete")).toEqual([]);
    expect(db).toMatchObject({ sync_state: "catching_up", last_sync_at: null, cursor: null, verified_through_at: null });
    expect(db.crawl!.labels).toMatchObject({ INBOX: { done: true }, SENT: { done: true } });
  });

  it("a crawl that outlives Gmail's history restarts as a bounded full resync from a fresh checkpoint, keeping what is cached", async () => {
    await stub({ pages: { INBOX: pagesOf("INBOX", 1), SENT: [] }, history: () => res({ error: "gone" }, 404) });
    const first = await sync();
    expect(first.json).toMatchObject({ coverage_complete: false, sync_state: "catching_up", resynced: true });
    expect(db.sync_epoch).toBe(2);
    expect(db.crawl).toMatchObject({ epoch: 2, labels: { INBOX: { next: null, done: false } } });
    expect(db.rows.size).toBe(2);
    expect(db.last_sync_at).toBeNull();
    expect(rpc("email_coverage_begin")).toHaveLength(2);
  });

  it("a page token Gmail no longer takes restarts the crawl rather than skip what that page held", async () => {
    await stub({ pages: { INBOX: pagesOf("INBOX", 3), SENT: [] }, list: (_l, tok) => (tok === "INBOX:1" ? res({ error: "Invalid pageToken" }, 400) : undefined) });
    const r = await sync();
    expect(r.json).toMatchObject({ coverage_complete: false, resynced: true });
    expect(rpc("email_coverage_begin")).toHaveLength(2);
    expect(db.crawl!.labels.INBOX).toMatchObject({ next: null, done: false });
  });

  it("a page another call already applied is refused whole by the database, and this call stops without failing", async () => {
    await stub({ pages: { INBOX: pagesOf("INBOX", 3), SENT: [] } });
    db.call("email_coverage_begin", { p_history_id: "h200", p_labels: ["INBOX", "SENT"], p_days: 90 });
    // The other call moved the crawl on between this call's read of the state and its first page.
    const realCall = db.call.bind(db);
    let raced = false;
    db.call = (fn, b) => {
      if (fn === "email_coverage_page" && !raced) { raced = true; db.crawl!.labels.INBOX!.next = "INBOX:1"; }
      return realCall(fn, b);
    };
    const r = await sync();
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ coverage_complete: false, synced: 0 });
    expect(db.rows.size).toBe(0);
  });
});

describe("a mailbox already verified refreshes from its cursor, as before", () => {
  const verified = () => { db.sync_state = "current"; db.sync_epoch = 1; db.verified_through_at = "2026-10-09T09:00:00Z"; db.last_sync_at = "2026-10-09T09:00:00Z"; db.cursor = "h100"; };

  it("reads INBOX history from the cursor, applies it through the freshness door, and is current again", async () => {
    verified();
    await stub({ pages: {}, history: () => res({ history: [{ messagesAdded: [{ message: { id: "m7" } }] }], historyId: "h300" }) });
    const r = await sync();
    expect(gmailCalls()[0]).toMatch(/^\/history\?startHistoryId=h100&labelId=INBOX/);
    expect(rpc("email_sync_apply")[0]).toMatchObject({ p_cursor: "h300", p_advance: true });
    expect(rpc("email_coverage_checked")[0]).toMatchObject({ p_epoch: 1, p_complete: true });
    expect(r.json).toMatchObject({ ok: true, synced: 1, truncated: false, coverage_complete: true, sync_state: "current" });
    expect(lists()).toEqual([]);
  });

  it("a history read cut off at its bound moves the cursor to what was read and no further, claims no freshness, and is catching up", async () => {
    verified();
    db.cursor = "4000";
    await stub({ pages: {}, history: (_l, _s, page) => res({ history: [{ id: String(4001 + Number(page ?? 0)) }], historyId: "9999", nextPageToken: String(Number(page ?? 0) + 1) }) });
    const r = await sync();
    expect(rpc("email_sync_apply")[0]).toMatchObject({ p_cursor: null, p_advance: false });
    expect(r.json).toMatchObject({ truncated: true, coverage_complete: false, sync_state: "catching_up" });
    expect(db).toMatchObject({ cursor: "4020", last_sync_at: "2026-10-09T09:00:00Z", verified_through_at: "2026-10-09T09:00:00Z" });
  });

  it("cut off with nothing to say how far it got, it lists the window again instead of reading the same pages for ever", async () => {
    verified();
    await stub({ pages: { INBOX: pagesOf("INBOX", CRAWL_MAX_PAGES + 1), SENT: [] }, history: () => res({ history: [], historyId: "h999", nextPageToken: "more" }) });
    expect((await sync()).json).toMatchObject({ resynced: true, coverage_complete: false, sync_state: "catching_up" });
    expect(rpc("email_coverage_begin")).toHaveLength(1);
    expect(db).toMatchObject({ cursor: "h100", last_sync_at: "2026-10-09T09:00:00Z" });
  });

  it("an expired cursor (Gmail 404) restarts the crawl as catching_up and never claims freshness for it", async () => {
    verified();
    await stub({ pages: { INBOX: pagesOf("INBOX", CRAWL_MAX_PAGES + 1), SENT: [] }, history: () => res({ error: "expired" }, 404) });
    const r = await sync();
    expect(r.json).toMatchObject({ ok: true, resynced: true, coverage_complete: false, sync_state: "catching_up" });
    expect(rpc("email_coverage_begin")).toHaveLength(1);
    expect(db).toMatchObject({ sync_state: "catching_up", sync_epoch: 2, last_sync_at: "2026-10-09T09:00:00Z", cursor: "h100" });
  });

  it("a mailbox with a cursor but never verified (synced before coverage existed) crawls instead of refreshing", async () => {
    db.cursor = "h100";
    db.sync_state = "catching_up";
    await stub({ pages: { INBOX: pagesOf("INBOX", 1), SENT: [] } });
    const r = await sync();
    expect(gmailCalls()[0]).toBe("/profile");
    expect(r.json).toMatchObject({ coverage_complete: true, sync_state: "current" });
    expect(db.cursor).toBe("h300");
  });

  it("the next-page path is untouched by coverage: appended, no freshness, no coverage call", async () => {
    verified();
    await stub({ pages: {}, list: (label, tok) => (label === "INBOX" && tok === "p2" ? res({ messages: [{ id: "m3" }] }) : undefined) });
    const r = await sync({ email: DAVE, page: "p2" });
    expect(r.json).toMatchObject({ ok: true, synced: 1, next_page: null, complete: true, resynced: false });
    expect(rpc("email_sync_apply")[0]).toMatchObject({ p_cursor: null, p_advance: false });
    expect(calls.some((c) => c.url.includes("email_coverage_"))).toBe(false);
  });
});

// HIS GMAIL MAILBOX, 25 December 2026: every hour from 5:38 PM it read about 320 changed messages, was refused by Gmail's per-minute limit, threw
// them all away and started over. Gmail here gives 300 message reads a minute, as it does him (6,000 units, 20 a read).
describe("more changes than Gmail gives in one minute", () => {
  const N = 700;
  const ids = Array.from({ length: N }, (_, i) => `c${i}`);
  const record = (i: number) => String(5000 + i);
  let left = 300;
  const reads = () => gmailCalls().filter((p) => p.includes("format=metadata")).length;
  const quota = () => res({ error: { code: 403, errors: [{ reason: "rateLimitExceeded" }] } }, 403);
  const box = (over: Partial<Mailbox> = {}): Mailbox => ({
    pages: { INBOX: [], SENT: [] },
    history: (label, start) => res({ history: label === "INBOX" ? ids.map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] })).filter((h) => Number(h.id) > Number(start)) : [], historyId: "9000" }),
    meta: (id) => (left-- > 0 ? res({ ...meta(id, ["INBOX"]), historyId: record(Number(id.slice(1))) }) : quota()),
    ...over,
  });
  const listed = () => {
    db.sync_state = "catching_up"; db.sync_epoch = 1; db.coverage_start = "2026-10-01T00:00:00Z";
    db.crawl = { epoch: 1, history_id: "4000", order: ["INBOX", "SENT"], labels: { INBOX: { next: null, done: true, listed: 0 }, SENT: { next: null, done: true, listed: 0 } } };
  };
  beforeEach(() => { left = 300; });

  it("the last step of the crawl keeps what it read each time, never reads it twice, and finishes", async () => {
    listed();
    await stub(box());
    const seen: number[] = [];
    for (let turn = 1; turn <= 3; turn++) {
      left = 300;
      const r = await sync();
      expect(r.status).toBe(200);
      seen.push(db.rows.size);
      expect(r.json.coverage_complete).toBe(turn === 3);
      // The freshness and the cursor wait for all of it.
      if (turn < 3) { expect(db.last_sync_at).toBeNull(); expect(db.cursor).toBeNull(); expect(db.sync_state).toBe("catching_up"); expect(db.crawl!.history_id).toBe(record(turn * READS_PER_CALL - 1)); }
    }
    expect(seen).toEqual([READS_PER_CALL, 2 * READS_PER_CALL, N]);
    expect(reads()).toBe(N);
    expect(db.sync_state).toBe("current");
    expect(db.cursor).toBe("9000");
    expect(rpc("email_sync_failed")).toEqual([]);
  });

  it("a refresh from the cursor does the same", async () => {
    db.sync_state = "current"; db.sync_epoch = 1; db.verified_through_at = "2026-12-01T00:00:00Z"; db.last_sync_at = "2026-12-01T00:00:00Z"; db.cursor = "4000";
    await stub(box());
    const first = await sync();
    expect(first.json).toMatchObject({ ok: true, synced: READS_PER_CALL, coverage_complete: false, sync_state: "catching_up" });
    expect(db.cursor).toBe(record(READS_PER_CALL - 1));
    expect(db.last_sync_at).toBe("2026-12-01T00:00:00Z");
    left = 300; await sync();
    left = 300;
    expect((await sync()).json).toMatchObject({ coverage_complete: true, sync_state: "current" });
    expect(reads()).toBe(N);
    expect(db.cursor).toBe("9000");
  });

  it("refused part way, it keeps what it had and asks to be left a minute; refused at the first message, it is a failure as before", async () => {
    listed();
    await stub(box());
    left = 40;
    const r = await sync();
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ coverage_complete: false, rest: true, synced: 40 });
    expect(db.rows.size).toBe(40);
    expect(rpc("email_sync_failed")).toEqual([]);
    left = 0;
    const again = await sync();
    expect(again.status).toBe(429);
    expect(rpc("email_sync_failed").length).toBe(1);
    expect(db.rows.size).toBe(40);
  });

  it("a message that changed again since it was read is read again; one that did not is not", async () => {
    listed();
    ids.forEach((id, i) => { db.rows.set(id, ["INBOX"]); db.revisions.set(id, i < 10 ? "4999" : record(i)); });
    await stub(box());
    expect((await sync()).json).toMatchObject({ coverage_complete: true });
    expect(reads()).toBe(10);
  });

  it("the sign-in going part way is still a failure, not a rest", async () => {
    listed();
    await stub(box({ meta: (id) => (left-- > 260 ? res({ ...meta(id, ["INBOX"]), historyId: record(Number(id.slice(1))) }) : res({ error: { errors: [{ reason: "insufficientPermissions" }] } }, 403)) }));
    expect((await sync()).status).toBe(410);
    expect(rpc("email_sync_failed")[0]).toMatchObject({ p_reauth: true });
  });

  it("while listing, a page Gmail refuses after others were kept is a rest, and that page is asked for again next time", async () => {
    await stub(box({ pages: { INBOX: [["a1", "a2"], ["b1", "b2"]], SENT: [] }, meta: (id) => (id.startsWith("b") ? quota() : undefined) }));
    const r = await sync();
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ coverage_complete: false, rest: true, synced: 2 });
    expect(db.crawl!.labels.INBOX).toMatchObject({ next: "INBOX:1", done: false });
  });

  // Dot's two cases, 26 December 2026, each for the refresh and for the crawl's last step.
  const current = () => { db.sync_state = "current"; db.sync_epoch = 1; db.verified_through_at = "2026-12-01T00:00:00Z"; db.last_sync_at = "2026-12-01T00:00:00Z"; db.cursor = "4000"; };
  const until = async (turns: number) => {
    for (let n = 1; n <= turns; n++) {
      const before = { at: db.last_sync_at, cursor: db.cursor };
      left = 300;
      const r = await sync();
      expect(r.status).toBe(200);
      if (r.json.coverage_complete) return n;
      // No freshness is claimed for a part.
      expect(db.last_sync_at).toBe(before.at);
    }
    return Infinity;
  };
  for (const [name, start] of [["a refresh", current], ["the crawl's last step", listed]] as const) {
    it(`${name}: 251 changed messages that have all left Gmail are each asked for once, and it finishes`, async () => {
      start();
      const some = ids.slice(0, 251);
      await stub(box({
        history: (label, from) => res({ history: label === "INBOX" ? some.map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] })).filter((h) => Number(h.id) > Number(from)) : [], historyId: "9000" }),
        meta: () => res({ error: { code: 404 } }, 404),
      }));
      expect(await until(3)).toBe(2);
      const asked = gmailCalls().filter((p) => p.includes("format=metadata")).map((p) => /messages\/([^?]+)/.exec(p)![1]);
      expect(asked.length).toBe(251);
      expect(new Set(asked)).toEqual(new Set(some));
      expect(db.cursor).toBe("9000");
    });

    it(`${name}: a history longer than one call reads is read to its end over the next ones`, async () => {
      start();
      // 21 pages from the first cursor, ten records a page, the same few messages touched again and again.
      const all = Array.from({ length: 210 }, (_, i) => ({ id: record(i), labelsAdded: [{ message: { id: `c${i % 30}` } }] }));
      const last = (id: string) => String(5000 + Math.max(...all.map((h, i) => (h.labelsAdded[0]!.message.id === id ? i : -1))));
      let furthest = 0;
      await stub(box({
        history: (label, from, page) => {
          if (label !== "INBOX") return res({ history: [], historyId: "9000" });
          const rest = all.filter((h) => Number(h.id) > Number(from)), at = Number(page ?? 0);
          const got = rest.slice(at * 10, at * 10 + 10);
          for (const h of got) furthest = Math.max(furthest, Number(h.id));
          return res({ history: got, historyId: "9000", ...(rest.length > (at + 1) * 10 ? { nextPageToken: String(at + 1) } : {}) });
        },
        meta: (id) => res({ ...meta(id, ["INBOX"]), historyId: last(id) }),
      }));
      expect(await until(3)).toBeLessThanOrEqual(3);
      expect(furthest).toBe(5209);
      expect(db.cursor).toBe("9000");
      expect(db.sync_state).toBe("current");
    });
  }

  it("a message deleted in a part it read is taken out of the cache before anything moves past it", async () => {
    current();
    db.rows.set("dead", ["INBOX"]);
    await stub(box({ history: (label, from) => res({ history: (label === "INBOX" ? [{ id: "4500", messagesDeleted: [{ message: { id: "dead" } }] }, ...ids.map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] }))] : []).filter((h) => Number(h.id) > Number(from)), historyId: "9000" }) }));
    await sync();
    expect(db.rows.has("dead")).toBe(false);
    expect(Number(db.cursor)).toBeGreaterThan(4500);
  });

  const place = () => db.crawl?.history_id ?? db.cursor;
  it("a place someone else moved to in the moment before the write is moved back to what this part read, and never forward", async () => {
    for (const [theirs, ends] of [["8000", record(READS_PER_CALL - 1)], ["4100", "4100"]] as const) {
      current();
      left = 300;
      await stub(box({ beforeWrite: () => { db.cursor = theirs; } }));
      await sync();
      expect(db.cursor).toBe(ends);
    }
  });

  // Dot's proof, 26 December 2026, 1:14 PM: the mailbox changes right after a part is committed and before the place moves. And the same while it reads.
  const changes: Array<[string, () => void]> = [
    ["needs him to sign in again", () => { db.state = "reauth"; }], ["is paused", () => { db.sync_state = "paused"; }],
    ["is disconnected", () => { db.state = "disconnected"; }], ["starts again (a new epoch)", () => { db.sync_epoch++; if (db.crawl) db.crawl = { ...db.crawl, epoch: db.sync_epoch }; }],
  ];
  for (const [name, start] of [["a refresh", current], ["the crawl's last step", listed]] as const) for (const [what, change] of changes) {
    it(`${name}: the mailbox ${what} between the write and the move, and the place does not move`, async () => {
      start();
      db.state = "connected";
      await stub(box({ afterWrite: change }));
      await sync();
      expect(rpc("email_sync_apply")).toHaveLength(1);
      expect(place()).toBe("4000");
      expect(db.last_sync_at).toBe(start === current ? "2026-12-01T00:00:00Z" : null);
    });

    it(`${name}: the mailbox ${what} while it is being read, and nothing is written at all`, async () => {
      start();
      db.state = "connected";
      await stub(box({ meta: (id) => { if (id === "c9") change(); return res({ ...meta(id, ["INBOX"]), historyId: record(Number(id.slice(1))) }); } }));
      await sync();
      expect(rpc("email_sync_apply")).toEqual([]);
      expect(db.rows.size).toBe(0);
      expect(place()).toBe("4000");
    });
  }

  for (const [name, start] of [["a refresh", current], ["the crawl's last step", listed]] as const) {
    it(`${name}: cut off after the write and before the move, it loses nothing, and a copy that was kept is not read again`, async () => {
      start();
      await stub(box());
      const real = globalThis.fetch;
      let cut = true;
      vi.stubGlobal("fetch", vi.fn((u: string, o?: RequestInit) => (o?.method === "PATCH" && cut ? Promise.reject(new Error("the function was stopped")) : real(u, o))));
      await sync();
      expect(place()).toBe("4000");
      expect(db.rows.size).toBe(READS_PER_CALL);
      cut = false;
      expect(await until(4)).toBe(2);
      expect(reads()).toBe(N);
      expect(db.cursor).toBe("9000");
    });

    it(`${name}: cut off there with 251 messages that have left Gmail, each a change of its own, it asks for the kept 250 once more and finishes`, async () => {
      start();
      const gone = ids.slice(0, 251);
      await stub(box({ history: (label, from) => res({ history: label === "INBOX" ? gone.map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] })).filter((h) => Number(h.id) > Number(from)) : [], historyId: "9000" }), meta: () => res({ error: { code: 404 } }, 404) }));
      const real = globalThis.fetch;
      let cut = true;
      vi.stubGlobal("fetch", vi.fn((u: string, o?: RequestInit) => (o?.method === "PATCH" && cut ? Promise.reject(new Error("the function was stopped")) : real(u, o))));
      await sync();
      cut = false;
      expect(await until(4)).toBe(2);
      expect(reads()).toBe(250 + 251);
      expect(db.cursor).toBe("9000");
    });

    it(`${name}: a newer read that finishes in the moment before an older part is written is put right by the next read`, async () => {
      start();
      let archived = false;
      await stub(box({
        beforeWrite: () => {
          archived = true;
          for (const [i, x] of ids.entries()) { db.rows.set(x, ["INBOX"]); db.revisions.set(x, record(i)); }
          db.rows.set("c0", []); db.revisions.set("c0", "8500");
          db.cursor = "9000"; db.crawl = null; db.sync_state = "current"; db.verified_through_at = "2026-12-26T00:00:00Z";
        },
        history: (label, from) => res({ history: label === "INBOX" ? [...ids.map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] })), ...(archived ? [{ id: "8500", labelsRemoved: [{ message: { id: "c0" } }] }] : [])].filter((h) => Number(h.id) > Number(from)) : [], historyId: archived ? "9000" : "8000" }),
        meta: (id) => res({ ...meta(id, id === "c0" && archived ? [] : ["INBOX"]), historyId: id === "c0" ? (archived ? "8500" : "5000") : record(Number(id.slice(1))) }),
      }));
      await sync();
      expect(db.rows.get("c0")).toEqual(["INBOX"]);
      await until(4);
      expect(db.rows.get("c0")).toEqual([]);
      expect(db.cursor).toBe("9000");
    });
  }

  // Dot's retest, 26 December 2026, 1:42 PM: a newer read finished AND the mailbox changed, both after the part was committed. The place is another
  // generation's then, and this read moves it neither way.
  for (const [name, start] of [["a refresh", current], ["the crawl's last step", listed]] as const) for (const [what, change] of [...changes, ["is signed in to again", () => { db.connected_at = "2026-12-26T13:00:00.000001+00:00"; }] as [string, () => void]]) {
    it(`${name}: a newer read finished and the mailbox ${what} after the write, and the place is not moved back`, async () => {
      start();
      await stub(box({ afterWrite: () => { db.crawl = null; db.cursor = "9000"; change(); } }));
      await sync();
      expect(rpc("email_sync_apply")).toHaveLength(1);
      expect(db.cursor).toBe("9000");
    });
  }

  // Dot: the account is the address, and signing in again does not start a new epoch, so a stamp from before it may be another mailbox's.
  it("a copy kept before he last signed in is never taken for read, whatever its stamp says", async () => {
    current();
    ids.slice(0, 100).forEach((id, i) => { db.rows.set(id, ["INBOX"]); db.revisions.set(id, "8999"); db.updated.set(id, i < 40 ? "2026-12-19T00:00:00+00:00" : "2026-12-21T00:00:00+00:00"); });
    db.connected_at = "2026-12-20T00:00:00+00:00";
    await stub(box({ history: (label, from) => res({ history: label === "INBOX" ? ids.slice(0, 100).map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] })).filter((h) => Number(h.id) > Number(from)) : [], historyId: "9000" }) }));
    await sync();
    expect(reads()).toBe(40);
  });

  // Dot's third case: one record cannot be split, so what was looked at inside it is remembered message by message.
  for (const [name, start] of [["a refresh", current], ["the crawl's last step", listed]] as const) for (const [what, cached] of [["never cached", 0], ["some of them cached before", 120]] as const) {
    it(`${name}: one change covering 251 messages that have all left Gmail (${what}) is finished, each asked for once`, async () => {
      start();
      const some = ids.slice(0, 251);
      for (const id of some.slice(0, cached)) { db.rows.set(id, ["INBOX"]); db.revisions.set(id, "3000"); }
      await stub(box({
        history: (label, from) => res({ history: label === "INBOX" && Number(from) < 5000 ? [{ id: "5000", labelsAdded: some.map((id) => ({ message: { id } })) }] : [], historyId: "9000" }),
        meta: () => res({ error: { code: 404 } }, 404),
      }));
      expect(await until(4)).toBe(2);
      const asked = gmailCalls().filter((p) => p.includes("format=metadata")).map((p) => /messages\/([^?]+)/.exec(p)![1]);
      expect(asked.length).toBe(251);
      expect(new Set(asked)).toEqual(new Set(some));
      expect(db.cursor).toBe("9000");
      // None of them is a message on any screen, and nothing was written over a copy that was there.
      expect(some.filter((id) => db.rows.has(id))).toEqual([]);
      const sent = rpc("email_sync_apply").flatMap((b) => (b.p_messages as Array<{ provider_id: string }>).map((m) => m.provider_id));
      expect(sent.filter((id) => some.indexOf(id) < cached)).toEqual([]);
    });
  }

  it("one change covering 600 messages that are still there is finished too, even when Gmail stamps them older than the change", async () => {
    current();
    const many = ids.slice(0, 600);
    await stub(box({
      history: (label, from) => res({ history: label === "INBOX" && Number(from) < 5000 ? [{ id: "5000", labelsAdded: many.map((id) => ({ message: { id } })) }] : [], historyId: "9000" }),
      meta: (id) => res({ ...meta(id, ["INBOX"]), historyId: "4990" }),
    }));
    expect(await until(4)).toBe(3);
    expect(reads()).toBe(600);
  });

  it("an ordinary day writes no removed marks", async () => {
    current();
    await stub(box({ history: () => res({ history: ids.slice(0, 5).map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] })), historyId: "9000" }), meta: () => res({ error: { code: 404 } }, 404) }));
    await sync();
    expect(rpc("email_sync_apply")[0]!.p_messages).toEqual([]);
  });

  it("the first of them refused while others came through: nothing moves past the one that is missing", async () => {
    current();
    await stub(box({ meta: (id) => (id === "c3" ? quota() : res({ ...meta(id, ["INBOX"]), historyId: record(Number(id.slice(1))) })) }));
    expect((await sync()).json).toMatchObject({ coverage_complete: false, rest: true });
    expect(db.cursor).toBe(record(2));
  });

  // TWO READS AT ONCE (Dot, 25 and 26 December 2026). An older read's rows can still land after a newer read's: only a guard inside the database can
  // stop that. What must always hold here is that it does not last: the next read meets the change again and puts it right.
  for (const [name, start] of [["a refresh", current], ["the crawl's last step", listed]] as const) for (const [size, n] of [["all of it", 40], ["a part", N]] as const) {
    it(`${name}, ${size}: an older read landing after a newer one is put right by the next read`, async () => {
      start();
      let archived = false;
      const some = ids.slice(0, n);
      await stub(box({
        history: (label, from) => res({
          history: label === "INBOX" ? [...some.map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] })), ...(archived ? [{ id: "8500", labelsRemoved: [{ message: { id: "c0" } }] }] : [])].filter((h) => Number(h.id) > Number(from)) : [],
          historyId: archived ? "9000" : "8000",
        }),
        meta: (id) => {
          if (id === "c7" && !archived) {
            // While this read is under way he archives c0, and a newer read runs from start to end.
            archived = true;
            for (const [i, x] of some.entries()) { db.rows.set(x, ["INBOX"]); db.revisions.set(x, record(i)); }
            db.rows.set("c0", []); db.revisions.set("c0", "8500");
            db.cursor = "9000"; db.crawl = null; db.sync_state = "current"; db.verified_through_at = "2026-12-26T00:00:00Z"; db.last_sync_at = "2026-12-26T00:00:00Z";
          }
          return res({ ...meta(id, id === "c0" && archived ? [] : ["INBOX"]), historyId: id === "c0" ? (archived ? "8500" : "5000") : record(Number(id.slice(1))) });
        },
      }));
      await sync();
      for (let i = 0; i < 4; i++) { left = 300; await sync(); }
      expect(db.rows.get("c0")).toEqual([]);
      expect(db.sync_state).toBe("current");
    });
  }
});
