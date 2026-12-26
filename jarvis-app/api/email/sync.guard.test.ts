// A BACKLOG LARGER THAN GMAIL'S MINUTE, AND TWO READS AT ONCE (migration 0100, 26 December 2026). The real handler runs over a fake Gmail. The database
// is one of two, and every case here runs the same on both: a small model of the functions (the ordinary test run), or the real functions on a real
// Postgres (MAIL_PG=<database>, run by jarvis-core/supabase/tests/email_read_guard.sh). sync.coverage.test.ts holds the mailbox without 0100.
//
// Gmail here gives 300 message reads a minute, as it does him (6,000 units, 20 a read). His mailbox read about 320 changed messages every hour from
// 5:38 PM on 25 December, was refused, threw them all away and started over.
import { execFileSync } from "node:child_process";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import syncHandler, { CRAWL_MAX_PAGES, READS_PER_CALL } from "./sync";
import searchHandler from "./search";
import { encrypt } from "../_google";

const KEY = Buffer.alloc(32, 7).toString("base64");
const USER = "00000000-0000-0000-0000-00000000000a";
const ACCT = "60000000-0000-0000-0000-0000000000f1";
const DAVE = "dave.backlog@gmail.com";
const PG = process.env.MAIL_PG;

const res = (body: unknown, status = 200): Response => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body }) as Response;

interface Crawl { epoch: number; history_id: string; order: string[]; labels: Record<string, { next: string | null; done: boolean; listed: number }> }
interface Facts { state: string; sync_state: string; sync_epoch: number; coverage_start: string | null; verified_through_at: string | null; last_sync_at: string | null; cursor: string | null; coverage_crawl: Crawl | null; connected_at: string }
type Msg = { provider_id: string; labels: string[] };
interface Backend {
  reset(f: Facts): void;
  facts(): Facts;
  set(f: Partial<Facts>): void;
  put(id: string, labels: string[]): void;
  /** The live copies: id to labels. */
  rows(): Map<string, string[]>;
  /** The error noted on the mailbox. */
  problem(): string | null;
  /** A new grant from Google for this address. */
  signIn(): void;
  rpc(fn: string, b: Record<string, unknown>): unknown;
}

const FRESH: Facts = { state: "connected", sync_state: "not_started", sync_epoch: 0, coverage_start: null, verified_through_at: null, last_sync_at: null, cursor: null, coverage_crawl: null, connected_at: "2026-12-01T00:00:00+00:00" };

/** The functions of 0065, 0071 and 0100, as a model: the same refusals, the same state. The version moves when a fact does, like the trigger. */
class Model implements Backend {
  private f = { ...FRESH };
  private read: Record<string, string> = {};
  private live = new Map<string, string[]>();
  private n = 0;
  private was = "";
  private error: string | null = null;
  reset(f: Facts) { this.f = structuredClone(f); this.read = {}; this.live = new Map(); this.error = null; }
  facts() { return structuredClone(this.f); }
  set(f: Partial<Facts>) { this.f = { ...this.f, ...structuredClone(f) }; }
  put(id: string, labels: string[]) { this.live.set(id, labels); }
  rows() { return new Map(this.live); }
  problem() { return this.error; }
  signIn() { this.n++; this.read = {}; }
  private version() { const now = JSON.stringify([this.f, this.read]); if (now !== this.was) { this.was = now; this.n++; } return this.n; }
  private json() { const { coverage_crawl, ...f } = this.facts(); return { account_id: ACCT, ...f, crawl: coverage_crawl, sync_version: this.version(), read: { ...this.read } }; }
  private apply(b: Record<string, unknown>) {
    for (const m of (b.p_messages ?? []) as Msg[]) this.live.set(m.provider_id, m.labels);
    for (const g of (b.p_removed ?? []) as string[]) this.live.delete(g);
    return { upserted: ((b.p_messages ?? []) as Msg[]).length, removed: ((b.p_removed ?? []) as string[]).length };
  }
  private stamp = () => new Date(Date.now() + this.n).toISOString();
  rpc(fn: string, b: Record<string, unknown>): unknown {
    if (fn === "email_account_upsert") { if (this.f.state !== "connected") this.set({ state: "connected", connected_at: this.stamp() }); return { account_id: ACCT }; }
    if (fn === "email_coverage_state") return this.json();
    if (fn !== "email_sync_guarded") throw new Error("with 0100 every write goes through the guarded door, not " + fn);
    if (b.p_version !== this.version() || this.f.state === "disconnected" || this.f.sync_state === "paused") return { error: "MOVED", state: this.json() };
    if (b.p_kind === "failed") { const e = b.p_args as { error: string; reauth: boolean }; this.error = e.error; if (e.reauth) this.f.state = "reauth"; return { recorded: true }; }
    const a = b.p_args as { epoch?: number; label?: string; page?: string | null; next?: string | null; labels?: string[]; days?: number };
    const crawl = this.f.coverage_crawl, place = b.p_place as string | null;
    const notListed = !!crawl && Object.values(crawl.labels).some((l) => !l.done);
    let n = { upserted: 0, removed: 0 };
    switch (b.p_kind) {
      case "append": n = this.apply(b); break;
      case "begin": {
        const epoch = this.f.sync_epoch + 1;
        this.set({ sync_epoch: epoch, sync_state: "catching_up", coverage_start: new Date(Date.now() - a.days! * 86400e3).toISOString(), coverage_crawl: { epoch, history_id: place!, order: a.labels!, labels: Object.fromEntries(a.labels!.map((l) => [l, { next: null, done: false, listed: 0 }])) } });
        break;
      }
      case "page": {
        const lp = crawl?.labels[a.label!];
        if (!crawl || this.f.sync_epoch !== a.epoch || !lp || lp.done || lp.next !== (a.page ?? null)) return { error: "STALE_PAGE", state: this.json() };
        n = this.apply(b);
        crawl.labels[a.label!] = { next: a.next ?? null, done: a.next == null, listed: lp.listed + n.upserted };
        break;
      }
      case "part":
        if (notListed) return { error: "NOT_LISTED", state: this.json() };
        n = this.apply(b);
        this.read = { ...(b.p_read as Record<string, string>) };
        this.f.sync_state = "catching_up";
        if (place && crawl) crawl.history_id = place; else if (place) this.f.cursor = place;
        break;
      case "all":
        if (notListed || (!crawl && !this.f.verified_through_at)) return { error: "NOT_LISTED", state: this.json() };
        n = this.apply(b);
        this.read = {};
        this.set({ cursor: place, coverage_crawl: null, sync_state: "current", last_sync_at: this.stamp(), verified_through_at: this.stamp() });
        break;
    }
    this.n++;
    const state = this.json();
    return { ...n, last_sync_at: state.last_sync_at, state };
  }
}

/** The real functions, called as the server calls them. */
class Postgres implements Backend {
  private q(sql: string): string {
    return execFileSync("psql", ["-qAtX", "-v", "ON_ERROR_STOP=1", "-d", PG!], { input: `set client_min_messages = warning; ${sql}`, encoding: "utf8", maxBuffer: 1 << 28 }).trim();
  }
  private lit = (v: unknown): string => (v === null || v === undefined ? "null" : `$q$${typeof v === "object" ? JSON.stringify(v) : String(v)}$q$`);
  private arr = (v: unknown): string => `array(select jsonb_array_elements_text(${this.lit(v ?? [])}::jsonb))`;
  reset(f: Facts) {
    this.q(`delete from email_message where account_id = '${ACCT}'; delete from email_account where id = '${ACCT}'; delete from google_tokens where user_id = '${USER}' and email = '${DAVE}';
      insert into email_account (id, owner_id, provider_subject, address) values ('${ACCT}', '${USER}', '${DAVE}', '${DAVE}');
      insert into google_tokens (user_id, email, token_enc) values ('${USER}', '${DAVE}', 'x');`);
    this.set(f);
  }
  facts(): Facts { return JSON.parse(this.q(`select jsonb_build_object(${Object.keys(FRESH).map((k) => `'${k}', ${k}`).join(", ")}) from email_account where id = '${ACCT}'`)) as Facts; }
  set(f: Partial<Facts>) { this.q(`update email_account set ${Object.entries(f).map(([k, v]) => `${k} = ${this.lit(v)}${k === "coverage_crawl" ? "::jsonb" : ""}`).join(", ")} where id = '${ACCT}';`); }
  put(id: string, labels: string[]) {
    this.q(`insert into email_message (owner_id, account_id, provider_id, thread_id, internal_date, source_hash, provider_labels) values ('${USER}', '${ACCT}', '${id}', '${id}', now(), 'x', ${this.arr(labels)})
      on conflict (account_id, provider_id) do update set provider_labels = excluded.provider_labels, deleted_at = null;`);
  }
  rows() { return new Map(Object.entries(JSON.parse(this.q(`select coalesce(jsonb_object_agg(provider_id, to_jsonb(provider_labels)), '{}') from email_message where account_id = '${ACCT}' and deleted_at is null`)) as Record<string, string[]>)); }
  problem() { return this.q(`select coalesce(sync_error, '') from email_account where id = '${ACCT}'`) || null; }
  signIn() { this.q(`update google_tokens set granted_at = clock_timestamp() where user_id = '${USER}' and email = '${DAVE}';`); }
  rpc(fn: string, b: Record<string, unknown>): unknown {
    const args = Object.entries(b).map(([k, v]) => `${k} => ${k === "p_removed" || k === "p_scopes" || k === "p_labels" ? this.arr(v) : this.lit(v) + (v !== null && typeof v === "object" ? "::jsonb" : "")}`);
    return JSON.parse(this.q(`begin; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true) \\g /dev/null
      select ${fn}(${args.join(", ")}); commit;`)) as unknown;
  }
}

const db: Backend = PG ? new Postgres() : new Model();
type Call = { url: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
const rpc = (fn: string) => calls.filter((c) => c.url.endsWith(`/rest/v1/rpc/${fn}`)).map((c) => c.body!);
const writes = () => rpc("email_sync_guarded").filter((b) => b.p_kind !== "failed");
const failures = () => rpc("email_sync_guarded").filter((b) => b.p_kind === "failed").map((b) => b.p_args);
const asked = () => calls.filter((c) => c.url.includes("format=metadata")).map((c) => /messages\/([^?]+)/.exec(c.url)![1]!);

type Rec = { id: string; labelsAdded?: Array<{ message: { id: string } }>; labelsRemoved?: Array<{ message: { id: string } }>; messagesDeleted?: Array<{ message: { id: string } }> };
interface Mailbox {
  /** Every change Gmail has recorded, oldest first. A function is asked again at each call. */
  records: Rec[] | (() => Rec[]);
  clock?: string | (() => string);
  labels?: (id: string) => string[];
  meta?: (id: string) => Response | undefined;
  /** Records a page of history holds. */
  per?: number;
  list?: string[];
  /** Right before the first write reaches the database, and right after it is committed. */
  before?: () => void;
  after?: () => void;
  /** The function is stopped as it sends its first write (it never arrives), or right after (it did, and nobody hears). */
  stopped?: "before" | "after";
}
let left = 300;
const quota = () => res({ error: { code: 403, errors: [{ reason: "rateLimitExceeded" }] } }, 403);
const gone = () => res({ error: { code: 404 } }, 404);
const val = <T,>(v: T | (() => T)): T => (typeof v === "function" ? (v as () => T)() : v);

async function gmailIs(box: Mailbox) {
  const enc = await encrypt("1//refresh", KEY);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === "string" && init.body.startsWith("{") ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, body });
    const u = new URL(url, "https://x.test");
    if (url.includes("/auth/v1/user")) return res({ id: USER });
    if (url.includes("oauth2.googleapis.com/token")) return res({ access_token: "ya29.secret", expires_in: 3599 });
    if (url.includes("/rest/v1/google_tokens")) return res([{ email: DAVE, token_enc: enc }]);
    if (url.includes("/rest/v1/email_account?")) return res([{ id: ACCT, cursor: db.facts().cursor, state: db.facts().state }]);
    if (url.includes("/rest/v1/email_message?")) return res([]);
    if (url.includes("/rest/v1/rpc/google_")) return res({}, 404);
    const fn = /\/rest\/v1\/rpc\/(\w+)/.exec(url)?.[1];
    if (fn === "email_sync_guarded") {
      const { before, after, stopped } = box;
      box.before = box.after = box.stopped = undefined;
      before?.();
      if (stopped === "before") throw new Error("the function was stopped");
      const out = db.rpc(fn, body!);
      after?.();
      if (stopped === "after") throw new Error("the function was stopped");
      return res(out);
    }
    if (fn) return res(db.rpc(fn, body ?? {}));
    const path = u.pathname.replace("/gmail/v1/users/me", "");
    const clock = val(box.clock ?? "9000");
    if (path === "/profile") return res({ emailAddress: DAVE, historyId: clock });
    if (path === "/history") {
      const all = u.searchParams.get("labelId") === "INBOX" ? val(box.records).filter((h) => !h.id || Number(h.id) > Number(u.searchParams.get("startHistoryId"))) : [];
      const at = Number(u.searchParams.get("pageToken") ?? 0), per = box.per ?? 5000;
      return res({ history: all.slice(at * per, at * per + per), historyId: clock, ...(all.length > (at + 1) * per ? { nextPageToken: String(at + 1) } : {}) });
    }
    if (path === "/messages") return res({ messages: (box.list ?? []).map((id) => ({ id })) });
    const id = path.replace("/messages/", "");
    // The read is counted, and what Gmail answers is what it held at that moment.
    if (left-- <= 0) return quota();
    return box.meta?.(id) ?? res({ id, threadId: id, historyId: "4990", internalDate: "1790000000000", snippet: "s", labelIds: box.labels?.(id) ?? ["INBOX"], payload: { headers: [{ name: "From", value: "A <a@x.test>" }] } });
  }));
}

const ask = async (handler: (r: Request) => Promise<Response>, body: unknown) => { const r = await handler(new Request("https://x.test/api/email/sync", { method: "POST", headers: { authorization: "Bearer jwt", "content-type": "application/json" }, body: JSON.stringify(body) })); return { status: r.status, json: (await r.json()) as Record<string, unknown> }; };
const sync = (body: unknown = { email: DAVE }) => ask(syncHandler, body);
/** Reads, a minute apart, until the mailbox is current. Answers how many it took. */
const until = async (most: number): Promise<number> => {
  for (let n = 1; n <= most; n++) {
    left = 300;
    const before = db.facts().last_sync_at;
    const r = await sync();
    expect(r.status).toBe(200);
    if (r.json.coverage_complete) return n;
    // No freshness is claimed for a part.
    expect(db.facts().last_sync_at).toBe(before);
  }
  return Infinity;
};

const N = 700;
const ids = Array.from({ length: N }, (_, i) => `c${i}`);
const record = (i: number) => String(5000 + i);
const each = (some: readonly string[]): Rec[] => some.map((id, i) => ({ id: record(i), labelsAdded: [{ message: { id } }] }));
const one = (some: readonly string[], id = "5000"): Rec => ({ id, labelsAdded: some.map((x) => ({ message: { id: x } })) });
const OLD = "2026-12-01T00:00:00+00:00";
const refresh = () => db.reset({ ...FRESH, sync_state: "current", sync_epoch: 1, verified_through_at: OLD, last_sync_at: OLD, coverage_start: "2026-10-01T00:00:00+00:00", cursor: "4000" });
const lastStep = () => db.reset({ ...FRESH, sync_state: "catching_up", sync_epoch: 1, coverage_start: "2026-10-01T00:00:00+00:00", coverage_crawl: { epoch: 1, history_id: "4000", order: ["INBOX", "SENT"], labels: { INBOX: { next: null, done: true, listed: 0 }, SENT: { next: null, done: true, listed: 0 } } } });
const place = () => { const f = db.facts(); return f.coverage_crawl?.history_id ?? f.cursor; };

beforeEach(() => {
  calls = [];
  left = 300;
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "web.apps.googleusercontent.com");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "shh");
  vi.stubEnv("GOOGLE_TOKEN_KEY", KEY);
  vi.stubEnv("VITE_SUPABASE_URL", "https://supa.test");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

/** What can happen to a mailbox while it is being read. */
const changes: Array<[string, () => void]> = [
  ["needs him to sign in again", () => db.set({ state: "reauth" })],
  ["is paused", () => db.set({ sync_state: "paused" })],
  ["is disconnected", () => db.set({ state: "disconnected" })],
  ["starts again (a new epoch)", () => { const f = db.facts(); db.set({ sync_epoch: 2, ...(f.coverage_crawl ? { coverage_crawl: { ...f.coverage_crawl, epoch: 2 } } : {}) }); }],
  ["is signed in to again while still connected", () => db.signIn()],
  ["is signed in to again after it needed it", () => { db.set({ state: "reauth" }); db.rpc("email_account_upsert", { p_owner: USER, p_address: DAVE }); }],
  ["is read by someone else, a part", () => { const f = db.facts(); db.set(f.coverage_crawl ? { coverage_crawl: { ...f.coverage_crawl, history_id: "4100" } } : { cursor: "4100" }); }],
];

for (const [name, start] of [["a refresh", refresh], ["the crawl's last step", lastStep]] as const) describe(name, () => {
  it("700 changes: each call keeps what it read, none is read twice, and it finishes in three", async () => {
    start();
    await gmailIs({ records: each(ids) });
    expect((await sync()).json).toMatchObject({ ok: true, synced: READS_PER_CALL, coverage_complete: false, sync_state: "catching_up" });
    expect(place()).toBe(record(READS_PER_CALL - 1));
    expect(db.rows().size).toBe(READS_PER_CALL);
    expect(await until(3)).toBe(2);
    expect(asked().length).toBe(N);
    expect(db.rows().size).toBe(N);
    expect(db.facts()).toMatchObject({ cursor: "9000", sync_state: "current", coverage_crawl: null });
    expect(failures()).toEqual([]);
  });

  it("refused part way, it keeps what it had and asks to be left a minute; refused at the first message, it is a failure as before", async () => {
    start();
    await gmailIs({ records: each(ids) });
    left = 40;
    expect((await sync()).json).toMatchObject({ coverage_complete: false, rest: true, synced: 40 });
    expect(db.rows().size).toBe(40);
    left = 0;
    expect((await sync()).status).toBe(429);
    expect(failures()).toHaveLength(1);
    expect(db.problem()).toBeTruthy();
    expect(db.rows().size).toBe(40);
  });

  it("one message refused while others came through: nothing moves past the one that is missing, and only it is asked for again", async () => {
    start();
    let refuse = true;
    await gmailIs({ records: each(ids.slice(0, 40)), meta: (id) => (id === "c3" && refuse ? quota() : undefined) });
    expect((await sync()).json).toMatchObject({ coverage_complete: false, rest: true });
    expect(place()).toBe(record(2));
    const had = asked().length;
    refuse = false;
    expect(await until(2)).toBe(1);
    expect(asked().length - had).toBe(40 - (had - 1));
  });

  it("the sign-in going part way is a failure, not a rest, and nothing is kept", async () => {
    start();
    await gmailIs({ records: each(ids), meta: () => (left < 260 ? res({ error: { errors: [{ reason: "insufficientPermissions" }] } }, 403) : undefined) });
    expect((await sync()).status).toBe(410);
    expect(failures()).toMatchObject([{ reauth: true }]);
    expect(db.facts().state).toBe("reauth");
    expect(writes()).toEqual([]);
  });

  for (const [what, records] of [["each a change of its own", each(ids.slice(0, 251))], ["all in one change", [one(ids.slice(0, 251))]]] as const) {
    it(`251 messages that have all left Gmail, ${what}: each is asked for once, and it finishes in two`, async () => {
      start();
      for (const id of ids.slice(0, 3)) db.put(id, ["INBOX"]);
      await gmailIs({ records: [...records], meta: gone });
      expect(await until(3)).toBe(2);
      expect(asked().sort()).toEqual(ids.slice(0, 251).sort());
      expect(db.rows().size).toBe(0);
      expect(place()).toBe("9000");
    });

    it(`the same, stopped right after the first write was kept: still each asked for once`, async () => {
      start();
      await gmailIs({ records: [...records], meta: gone, stopped: "after" });
      await sync().catch(() => null);
      expect(await until(3)).toBe(1);
      expect(asked().length).toBe(251);
    });

    it(`the same, stopped before the first write arrived: nothing was kept, nothing is lost`, async () => {
      start();
      await gmailIs({ records: [...records], meta: gone, stopped: "before" });
      await sync().catch(() => null);
      expect(place()).toBe("4000");
      expect(await until(3)).toBe(2);
      expect(asked().length).toBe(250 + 251);
    });
  }

  it("one change that covers 600 messages is finished in three, each read once, whatever stamp Gmail puts on them", async () => {
    start();
    await gmailIs({ records: [one(ids.slice(0, 600))] });
    expect(await until(4)).toBe(3);
    expect(asked().length).toBe(600);
    expect(db.rows().size).toBe(600);
  });

  // Dot, 26 December 2026, 2:11 PM: a stamp on the message itself cannot say whose it is. What was read is kept with the place now, and a copy's own
  // stamp is never asked.
  it("what is in the cache already never counts as read: one change that covers 251 messages reads all 251", async () => {
    start();
    for (const id of ids.slice(200, 251)) db.put(id, ["SENT"]);
    if (PG) execFileSync("psql", ["-qAtX", "-d", PG, "-c", `update email_message set provider_revision = '99999' where account_id = '${ACCT}'`]);
    await gmailIs({ records: [one(ids.slice(0, 251))] });
    expect(await until(3)).toBe(2);
    expect(new Set(asked()).size).toBe(251);
    expect(db.rows().get("c250")).toEqual(["INBOX"]);
  });

  it("a message read in a part that changes again before the rest is in is read again, and only that one", async () => {
    start();
    let more = false;
    await gmailIs({ records: () => [one(ids.slice(0, 251)), ...(more ? [{ id: "6000", labelsRemoved: [{ message: { id: "c0" } }] }] : [])], labels: (id) => (id === "c0" && more ? [] : ["INBOX"]) });
    await sync();
    expect(db.rows().get("c0")).toEqual(["INBOX"]);
    more = true;
    expect(await until(2)).toBe(1);
    expect(asked().filter((id) => id === "c0").length).toBe(2);
    expect(asked().length).toBe(252);
    expect(db.rows().get("c0")).toEqual([]);
  });

  it("signed in to again between two parts: what was read before it no longer counts", async () => {
    start();
    await gmailIs({ records: [one(ids.slice(0, 251))] });
    await sync();
    db.signIn();
    calls = [];
    left = 300;
    await sync();
    expect(asked().length).toBe(READS_PER_CALL);
  });

  it("a history longer than one call reads is read to its end over the next ones", async () => {
    start();
    await gmailIs({ records: Array.from({ length: 210 }, (_, i) => ({ id: record(i), labelsAdded: [{ message: { id: `c${i % 30}` } }] })), per: 10 });
    expect(await until(4)).toBeLessThanOrEqual(3);
    expect(place()).toBe("9000");
  });

  it("a message deleted in a part it read is taken out before anything moves past it", async () => {
    start();
    db.put("dead", ["INBOX"]);
    await gmailIs({ records: [{ id: "4500", messagesDeleted: [{ message: { id: "dead" } }] }, ...each(ids)] });
    await sync();
    expect(db.rows().has("dead")).toBe(false);
    expect(Number(place())).toBeGreaterThan(4500);
  });

  for (const [what, change] of changes) for (const [size, n] of [["all of it", 40], ["a part", N]] as const) {
    it(`${size}: the mailbox ${what} right before the write, and nothing at all is written`, async () => {
      start();
      let then: Facts | null = null;
      await gmailIs({ records: each(ids.slice(0, n)), before: () => { change(); then = db.facts(); } });
      expect((await sync()).status).toBe(200);
      expect(writes()).toHaveLength(1);
      expect(db.rows().size).toBe(0);
      expect(db.facts()).toEqual(then);
    });
  }

  it("the mailbox changes right after a part is kept: the place moved with it, and stays", async () => {
    for (const [, change] of changes.slice(0, 6)) {
      start();
      left = 300;
      await gmailIs({ records: each(ids), after: change });
      await sync();
      expect(place()).toBe(record(READS_PER_CALL - 1));
      expect(db.rows().size).toBe(READS_PER_CALL);
    }
  });

  for (const [size, n] of [["all of it", 40], ["a part", N]] as const) {
    it(`${size}: a newer read runs from start to end meanwhile, and the older one never puts an old copy back`, async () => {
      start();
      let archived = false, inner = false;
      await gmailIs({
        records: () => [...each(ids.slice(0, n)), ...(archived ? [{ id: "8500", labelsRemoved: [{ message: { id: "c0" } }] }] : [])],
        clock: () => (archived ? "9000" : "8000"),
        labels: (id) => (id === "c0" && archived ? [] : ["INBOX"]),
      });
      const real = globalThis.fetch;
      vi.stubGlobal("fetch", async (u: string, o?: RequestInit) => {
        if (u.endsWith("/rpc/email_sync_guarded") && !inner) {
          // The older read has everything in hand. He archives c0, and a newer read starts and finishes before this write arrives.
          inner = true;
          archived = true;
          await until(4);
          expect(db.rows().get("c0")).toEqual([]);
        }
        return real(u, o);
      });
      left = 300;
      expect((await sync()).status).toBe(200);
      expect(db.rows().get("c0")).toEqual([]);
      expect(db.facts()).toMatchObject({ cursor: "9000", sync_state: "current" });
    });
  }
});

describe("the crawl's pages and its start go through the same door", () => {
  const listing = () => db.reset({ ...FRESH, sync_state: "catching_up", sync_epoch: 1, coverage_start: "2026-10-01T00:00:00+00:00", coverage_crawl: { epoch: 1, history_id: "4000", order: ["INBOX", "SENT"], labels: { INBOX: { next: null, done: false, listed: 0 }, SENT: { next: null, done: false, listed: 0 } } } });

  it("a first read lists the window, reconciles and is current", async () => {
    db.reset(FRESH);
    await gmailIs({ records: [], list: ["a", "b"] });
    expect((await sync()).json).toMatchObject({ coverage_complete: true, sync_state: "current" });
    expect(writes().map((w) => w.p_kind)).toEqual(["begin", "page", "page", "all"]);
    expect(writes().length).toBeLessThanOrEqual(CRAWL_MAX_PAGES + 2);
    expect([...db.rows().keys()].sort()).toEqual(["a", "b"]);
  });

  for (const [what, change] of changes.slice(0, 6)) {
    it(`a page: the mailbox ${what} meanwhile, and nothing is written`, async () => {
      listing();
      await gmailIs({ records: [], list: ["a"], before: change });
      expect((await sync()).status).toBe(200);
      expect(db.rows().size).toBe(0);
    });
  }

  it("a mailbox paused while a new crawl was about to start stays paused", async () => {
    db.reset(FRESH);
    await gmailIs({ records: [], list: ["a"], before: () => db.set({ sync_state: "paused" }) });
    expect((await sync()).status).toBe(200);
    expect(db.facts()).toMatchObject({ sync_state: "paused", coverage_crawl: null });
  });

  it("history cut off with nothing to say how far it got: the window is listed again rather than the same pages for ever", async () => {
    refresh();
    await gmailIs({ records: Array.from({ length: 30 }, () => ({ id: "" })), per: 1, list: ["a"] });
    expect((await sync()).json).toMatchObject({ resynced: true });
    expect(writes()[0]).toMatchObject({ p_kind: "begin" });
  });
});

describe("Load More and a search never put an old copy back", () => {
  for (const [what, go] of [["Load More", () => sync({ email: DAVE, page: "p2" })], ["a search", () => ask(searchHandler, { q: "invoice", email: DAVE })]] as const) {
    it(`${what}: a newer read finished meanwhile, so it asks Gmail again and keeps what is true now`, async () => {
      refresh();
      let archived = false;
      await gmailIs({ records: [], list: ["c0"], labels: () => (archived ? [] : ["INBOX"]), before: () => { archived = true; db.put("c0", []); db.set({ cursor: "8900", last_sync_at: "2026-12-26T00:00:00+00:00" }); } });
      expect((await go()).status).toBe(200);
      expect(db.rows().get("c0")).toEqual([]);
      expect(writes().map((w) => w.p_kind)).toEqual(["append", "append"]);
      expect(db.facts()).toMatchObject({ cursor: "8900", sync_state: "current" });
    });

    it(`${what}: an ordinary one is one write, and moves neither the place nor the freshness`, async () => {
      refresh();
      const was = db.facts();
      await gmailIs({ records: [], list: ["c0"] });
      expect((await go()).status).toBe(200);
      expect(writes()).toHaveLength(1);
      expect(db.rows().get("c0")).toEqual(["INBOX"]);
      expect(db.facts()).toEqual(was);
    });
  }

  // Dot, 26 December 2026, 3:13 PM: neither of these moves a fact about the mailbox, so two that began together both got in, last one last.
  for (const [older, first] of [["Load More", () => sync({ email: DAVE, page: "p2" })], ["a search", () => ask(searchHandler, { q: "invoice", email: DAVE })]] as const)
    for (const [newer, second] of [["Load More", () => sync({ email: DAVE, page: "p3" })], ["a search", () => ask(searchHandler, { q: "invoice", email: DAVE })], ["a refresh", () => sync()]] as const) {
      it(`${older} held up while ${newer} runs from start to end: the older copy never lands`, async () => {
        refresh();
        let archived = false;
        await gmailIs({ records: () => (archived ? [{ id: "8500", labelsRemoved: [{ message: { id: "c0" } }] }] : []), list: ["c0"], labels: () => (archived ? [] : ["INBOX", "UNREAD"]) });
        const real = globalThis.fetch;
        let inner = false;
        vi.stubGlobal("fetch", async (u: string, o?: RequestInit) => {
          if (u.endsWith("/rpc/email_sync_guarded") && !inner) {
            inner = true;
            archived = true;
            expect((await second()).status).toBe(200);
            expect(db.rows().get("c0")).toEqual([]);
          }
          return real(u, o);
        });
        expect((await first()).status).toBe(200);
        expect(db.rows().get("c0")).toEqual([]);
      });
    }

  for (const [newer, second] of [["Load More", () => sync({ email: DAVE, page: "p3" })], ["a search", () => ask(searchHandler, { q: "invoice", email: DAVE })]] as const) {
    it(`a refresh held up while ${newer} runs from start to end: the older copy never lands`, async () => {
      refresh();
      let archived = false;
      await gmailIs({ records: [one(["c0"])], list: ["c0"], labels: () => (archived ? [] : ["INBOX", "UNREAD"]) });
      const real = globalThis.fetch;
      let inner = false;
      vi.stubGlobal("fetch", async (u: string, o?: RequestInit) => {
        if (u.endsWith("/rpc/email_sync_guarded") && !inner) { inner = true; archived = true; await second(); }
        return real(u, o);
      });
      expect((await sync()).status).toBe(200);
      expect(db.rows().get("c0")).toEqual([]);
      left = 300;
      expect(await until(1)).toBe(1);
      expect(db.rows().get("c0")).toEqual([]);
    });
  }
});

describe("an error that arrives late says nothing about the mailbox now", () => {
  const refused = () => res({ error: { errors: [{ reason: "insufficientPermissions" }] } }, 403);
  const paths: Array<[string, () => Promise<{ status: number }>]> = [["a refresh", () => sync()], ["Load More", () => sync({ email: DAVE, page: "p2" })]];
  for (const [what, go] of paths) {
    it(`${what}: he signed in again and a newer read went well meanwhile, and he is not asked to sign in for nothing`, async () => {
      refresh();
      let old = true;
      await gmailIs({ records: each(ids.slice(0, 5)), list: ["c1"], meta: () => (old ? refused() : undefined) });
      const real = globalThis.fetch;
      vi.stubGlobal("fetch", async (u: string, o?: RequestInit) => {
        if (u.endsWith("/rpc/email_sync_guarded") && old) { old = false; db.signIn(); expect((await sync()).json).toMatchObject({ sync_state: "current" }); }
        return real(u, o);
      });
      expect((await go()).status).toBe(410);
      expect(db.facts()).toMatchObject({ state: "connected", sync_state: "current", cursor: "9000" });
      expect(db.problem()).toBeNull();
    });

    for (const [how, change] of [["paused", { sync_state: "paused" }], ["disconnected", { state: "disconnected" }]] as const) {
      it(`${what}: ${how} meanwhile, it stays ${how}, with no error put on it`, async () => {
        refresh();
        await gmailIs({ records: each(ids.slice(0, 5)), list: ["c1"], meta: () => { db.set(change); return refused(); } });
        expect((await go()).status).toBe(410);
        expect(db.facts()).toMatchObject(change);
        expect(db.problem()).toBeNull();
      });
    }

    it(`${what}: with nothing changed meanwhile it is noted, and he is asked to sign in, as before`, async () => {
      refresh();
      await gmailIs({ records: each(ids.slice(0, 5)), list: ["c1"], meta: refused });
      expect((await go()).status).toBe(410);
      expect(db.facts().state).toBe("reauth");
      expect(db.problem()).toBeTruthy();
    });
  }

  it("the crawl: refused after pages of its own were kept, the error is still noted", async () => {
    db.reset(FRESH);
    await gmailIs({ records: each(ids.slice(0, 5)), clock: "4000", list: ["a"], meta: (id) => (id === "a" ? undefined : refused()) });
    expect((await sync()).status).toBe(410);
    expect(db.rows().has("a")).toBe(true);
    expect(db.facts().state).toBe("reauth");
  });
});
