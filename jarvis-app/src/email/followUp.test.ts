// 10/10 ITEM 13 (Astra): "Replay early, late, unrelated, out-of-office and ambiguous replies plus a disconnected inbox. Exactly one prompt
// for a genuinely unresolved deadline. If coverage is stale, say Cannot verify instead of No reply."
import { describe, it, expect, vi, beforeEach } from "vitest";
import { coverageOf, promptFor, replyKind, replyWords, promptFact, FRESH_MS, type Latest, type Mailbox } from "./followUp";
import { watchWaiting, recheckStale, forgetRechecks } from "./followUpRead";
import { emailTodayRows } from "./waiting";
import type { WaitingItem } from "../substrate/waiting/types";
import type { RpcClient } from "../substrate/commands/errors";

const NOW = Date.parse("2026-03-11T15:00:00Z");
const TODAY = "2026-03-11";
const ME = ["me@mine.org"];
const item = (over: Partial<WaitingItem["data"]> = {}, id = "w1"): WaitingItem => ({ id, rev: "1", data: { title: "Reply on the Pledge", waitingFor: "a reply on the pledge", counterpartyDisplay: "Dana Park", status: "open",
  startedAt: "2026-03-04T10:00:00Z", followUpOn: TODAY, threadId: "t-9", account: "me@mine.org", ...over } } as unknown as WaitingItem);
const box = (over: Partial<Mailbox> = {}): Mailbox => ({ id: "a1", address: "me@mine.org", state: "connected", last_sync_at: new Date(NOW - 60_000).toISOString(), sync_state: "current", ...over });
const msg = (over: Partial<Latest> = {}): Latest => ({ message_id: "m2", internal_date: "2026-03-09T12:00:00Z", from_address: "dana@donor.org", from_name: "Dana Park", subject: "Re: The pledge", account_id: "a1", ...over });
const day = (iso: string) => iso;

describe("what the newest message is, against the record", () => {
  it("an answer from the person he is waiting on", () => {
    expect(replyKind(item().data, msg({ snippet: "Yes, the board approved it. Letter attached." }), ME)).toBe("answer");
  });
  it("his own message, an older message and a record with no thread are nothing", () => {
    expect(replyKind(item().data, msg({ from_address: "ME@mine.org" }), ME)).toBe("none");
    expect(replyKind(item().data, msg({ internal_date: "2026-03-03T12:00:00Z" }), ME)).toBe("none");
    expect(replyKind(item({ threadId: undefined }).data, msg(), ME)).toBe("none");
    expect(replyKind(item().data, undefined, ME)).toBe("none");
  });
  it("an out-of-office is not an answer, by the server's mark or by its subject", () => {
    expect(replyKind(item().data, msg({ auto_reply: true }), ME)).toBe("auto");
    expect(replyKind(item().data, msg({ subject: "Automatic reply: The pledge" }), ME)).toBe("auto");
    expect(replyKind(item().data, msg({ subject: "Out of Office Re: The pledge" }), ME)).toBe("auto");
  });
  it("a reply that only promises one is said as that", () => {
    for (const s of ["Got it, thanks!", "Thanks", "Let me check with the board and get back to you.", "I'll look into it this week", "Working on it", "Will send it by Friday", "Still waiting on our treasurer."])
      expect([s, replyKind(item().data, msg({ snippet: s }), ME)]).toEqual([s, "vague"]);
  });
  it("a real answer that opens politely is still an answer", () => {
    expect(replyKind(item().data, msg({ snippet: "Thanks for following up. The pledge is confirmed at $5,000 and the letter is attached." }), ME)).toBe("answer");
    expect(replyKind(item().data, msg({ snippet: "No, we can't do it this year." }), ME)).toBe("answer");
  });
  it("somebody else on the thread is not the person he is waiting on", () => {
    expect(replyKind(item().data, msg({ from_address: "sam@vendor.com", from_name: "Sam Ortiz", snippet: "Looping in billing." }), ME)).toBe("other");
    // With her addresses saved, the address decides, whatever name the mail wears.
    expect(replyKind(item().data, msg({ from_address: "dana.p@gmail.com", from_name: "D" }), ME, ["dana.p@gmail.com"])).toBe("answer");
    expect(replyKind(item().data, msg({ from_address: "dana@donor.org", from_name: "Dana Park" }), ME, ["dana.p@gmail.com"])).toBe("other");
    // A record that names nobody cannot rule anybody out: the reply is his to look at.
    expect(replyKind(item({ counterpartyDisplay: "" }).data, msg({ from_address: "sam@vendor.com", from_name: "Sam" }), ME)).toBe("answer");
  });
});

describe("is the mailbox read lately enough to say", () => {
  it("fresh, stale, disconnected, unknown", () => {
    expect(coverageOf(box(), NOW)).toEqual({ fresh: true });
    expect(coverageOf(box({ last_sync_at: new Date(NOW - FRESH_MS - 1000).toISOString() }), NOW)).toMatchObject({ fresh: false, why: "stale" });
    expect(coverageOf(box({ last_sync_at: null }), NOW)).toMatchObject({ fresh: false, why: "stale" });
    expect(coverageOf(box({ sync_state: "failed" }), NOW)).toMatchObject({ fresh: false, why: "stale" });
    expect(coverageOf(box({ state: "reauth" }), NOW)).toMatchObject({ fresh: false, why: "disconnected" });
    expect(coverageOf(null, NOW)).toMatchObject({ fresh: false, why: "unknown" });
  });
});

describe("Astra's replay: one record, one deadline, each kind of reply", () => {
  const p = (w: WaitingItem, l: Latest | undefined, b: Mailbox | null = box(), today = TODAY) => promptFor(w, l, b, ME, [], today, NOW);

  it("nothing came and the day is here: exactly one follow-up", () => {
    expect(p(item(), undefined)).toEqual({ kind: "follow_up", overdue: false });
    expect(p(item({ followUpOn: "2026-03-09" }), undefined)).toEqual({ kind: "follow_up", overdue: true });
  });
  it("an EARLY reply, before the day: the follow-up never fires, and he is asked whether it is handled", () => {
    const w = item({ followUpOn: "2026-03-13" });
    expect(p(w, undefined)).toEqual({ kind: "none" });
    expect(p(w, msg({ snippet: "Approved, letter attached." }))).toMatchObject({ kind: "review", from: "Dana Park" });
    // And on the day itself it is still the answer, not a nudge to chase her.
    expect(p(w, msg({ snippet: "Approved, letter attached." }), box(), "2026-03-13")).toMatchObject({ kind: "review" });
  });
  it("a LATE reply, after the follow-up was already up: the follow-up comes down", () => {
    const w = item({ followUpOn: "2026-03-09" });
    expect(p(w, undefined).kind).toBe("follow_up");
    expect(p(w, msg({ internal_date: "2026-03-11T14:00:00Z", snippet: "Sorry for the delay. Approved." })).kind).toBe("review");
  });
  it("an UNRELATED reply from somebody else leaves the deadline unresolved, and says who it was not", () => {
    expect(p(item(), msg({ from_address: "sam@vendor.com", from_name: "Sam Ortiz" }))).toEqual({ kind: "follow_up", overdue: false, note: "other" });
  });
  it("an OUT-OF-OFFICE leaves it unresolved and is named", () => {
    expect(p(item(), msg({ auto_reply: true }))).toEqual({ kind: "follow_up", overdue: false, note: "auto" });
    // Before the day an auto-reply is nothing at all.
    expect(p(item({ followUpOn: "2026-03-13" }), msg({ auto_reply: true }))).toEqual({ kind: "none" });
  });
  it("an AMBIGUOUS reply leaves it unresolved and is named", () => {
    expect(p(item(), msg({ snippet: "Let me check and get back to you." }))).toEqual({ kind: "follow_up", overdue: false, note: "vague" });
  });
  it("a DISCONNECTED or stale inbox: cannot verify, never a follow-up that implies nobody replied", () => {
    expect(p(item(), undefined, box({ state: "disconnected" }))).toMatchObject({ kind: "cannot_verify", why: "disconnected" });
    expect(p(item(), undefined, box({ last_sync_at: "2026-03-09T08:00:00Z" }))).toEqual({ kind: "cannot_verify", overdue: false, why: "stale", since: "2026-03-09T08:00:00Z" });
    expect(p(item(), undefined, null)).toMatchObject({ kind: "cannot_verify", why: "unknown" });
    // An answer already in hand is still an answer, however old the last read.
    expect(p(item(), msg({ snippet: "Approved." }), box({ state: "disconnected" })).kind).toBe("review");
  });
  it("something tracked from his own words has no mail to check: its day is its day", () => {
    expect(p(item({ threadId: undefined, account: undefined }), undefined, null)).toEqual({ kind: "follow_up", overdue: false });
  });
  it("a settled record prompts nothing, whatever arrives", () => {
    expect(p(item({ status: "resolved" }), msg())).toEqual({ kind: "none" });
  });
  it("the words: never 'no reply' over a mailbox that was not read", () => {
    const stale = p(item(), undefined, box({ last_sync_at: "2026-03-09T08:00:00Z" }));
    expect(promptFact(stale)).toEqual({ text: "Can’t Verify a Reply", tone: "warn" });
    expect(replyWords(stale, day)).toBe("Can’t Verify · Mail Last Checked 2026-03-09");
    expect(replyWords(p(item(), undefined, box({ state: "reauth" })), day)).toBe("Can’t Verify · Mail Not Connected");
    expect(replyWords(p(item(), undefined), day)).toBe("None Yet");
    expect(replyWords(p(item(), msg({ auto_reply: true })), day)).toBe("Only an Auto-Reply Came");
    expect(replyWords(p(item(), msg({ snippet: "will do" })), day)).toBe("They Said They’d Get Back");
    expect(promptFact(p(item({ followUpOn: "2026-03-01" }), undefined))).toEqual({ text: "Follow Up Is Late", tone: "red" });
  });
});

describe("the rows: one line a record, in the words of what was found", () => {
  it("each record once, an answered one as a question and a stale one as unverified", () => {
    const ws = [item({}, "a"), item({ title: "Signed Lease" }, "b"), item({ title: "Invoice" }, "c"), item({ title: "Quote", followUpOn: "2026-03-20" }, "d")];
    const rows = emailTodayRows({ waiting: ws, today: TODAY, prompts: {
      a: { kind: "follow_up", overdue: false, note: "auto" }, b: { kind: "review", from: "Lee", at: "2026-03-10T09:00:00Z" },
      c: { kind: "cannot_verify", overdue: false, why: "stale", since: "2026-03-09T08:00:00Z" }, d: { kind: "none" } } });
    expect(rows.map((r) => [r.id, r.facts.map((f) => f.text)])).toEqual([
      ["b", ["They Replied", "Is This Handled?", "Waiting On Dana Park"]],
      ["a", ["Follow Up Today", "Only an Auto-Reply Came", "Waiting On Dana Park"]],
      ["c", ["Can’t Verify a Reply", "Mail Last Checked Mar 9", "Waiting On Dana Park"]],
    ]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });
});

describe("the recheck, immediately before anything is said", () => {
  beforeEach(() => forgetRechecks());
  const rpc = (answers: Record<string, unknown>) => {
    const calls: string[] = [];
    const client = { rpc: async (name: string) => { calls.push(name); const v = answers[name]; return v === undefined ? { data: null, error: { message: "missing" } } : { data: typeof v === "function" ? (v as () => unknown)() : v, error: null }; } } as unknown as RpcClient;
    return { client, calls };
  };
  const now = () => NOW;

  it("reads the mailboxes, the thread's newest message and its words, then decides", async () => {
    const { client, calls } = rpc({ email_accounts: [box()], threads_latest: { "t-9": msg() }, thread_messages: [{ id: "m2", provider_id: "p2", internal_date: msg().internal_date, snippet: "Let me check and get back to you.", deleted: false }] });
    expect(await watchWaiting(client, [item()], TODAY, { now })).toEqual({ w1: { kind: "follow_up", overdue: false, note: "vague" } });
    expect(calls).toEqual(["email_accounts", "threads_latest", "thread_messages"]);
  });

  it("a stale mailbox says cannot verify, is really read once, and what that finds decides", async () => {
    let read = 0;
    const { client } = rpc({ email_accounts: () => [box({ last_sync_at: read ? new Date(NOW - 1000).toISOString() : "2026-03-09T08:00:00Z" })], threads_latest: {} });
    const fetchMock = vi.fn(async () => { read++; return new Response(JSON.stringify({ synced: 0, removed: 0, next_page: null, complete: true, resynced: false }), { status: 200 }); });
    vi.stubGlobal("fetch", fetchMock);
    const deps = { now, token: async () => "tok" };
    try {
      // Before the read: not a follow-up. The app has not looked, so it does not imply nobody replied.
      expect(await watchWaiting(client, [item()], TODAY, deps)).toMatchObject({ w1: { kind: "cannot_verify", why: "stale" } });
      expect(await recheckStale(client, [item()], TODAY, deps)).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(await watchWaiting(client, [item()], TODAY, deps)).toEqual({ w1: { kind: "follow_up", overdue: false } });
      // A second look inside ten minutes does not read the mailbox again.
      read = 0;
      expect(await recheckStale(client, [item()], TODAY, deps)).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it("a read that fails leaves cannot verify, never a follow-up", async () => {
    const { client } = rpc({ email_accounts: [box({ last_sync_at: "2026-03-09T08:00:00Z" })], threads_latest: {} });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const deps = { now, token: async () => "tok" };
    try {
      expect(await recheckStale(client, [item()], TODAY, deps)).toBe(false);
      expect(await watchWaiting(client, [item()], TODAY, deps)).toMatchObject({ w1: { kind: "cannot_verify", why: "stale" } });
    } finally { vi.unstubAllGlobals(); }
  });

  it("nothing due, a fresh mailbox or a record with no thread: no mailbox is read", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const deps = { now, token: async () => "tok" };
    try {
      expect(await recheckStale(rpc({ email_accounts: [box()] }).client, [item()], TODAY, deps)).toBe(false);
      expect(await recheckStale(rpc({ email_accounts: [box({ last_sync_at: null })] }).client, [item({ followUpOn: "2026-03-20" })], TODAY, deps)).toBe(false);
      expect(await recheckStale(rpc({ email_accounts: [box({ last_sync_at: null })] }).client, [item({ threadId: undefined })], TODAY, deps)).toBe(false);
      expect(f).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("the newest message could not be read: cannot verify", async () => {
    const { client } = rpc({ email_accounts: [box()] });
    expect(await watchWaiting(client, [item()], TODAY, { now })).toMatchObject({ w1: { kind: "cannot_verify" } });
  });

  it("a disconnected inbox is never read and never called 'no reply'", async () => {
    const { client, calls } = rpc({ email_accounts: [box({ state: "disconnected" })], threads_latest: {} });
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    try { expect(await recheckStale(client, [item()], TODAY, { now, token: async () => "tok" })).toBe(false); expect(await watchWaiting(client, [item()], TODAY, { now })).toMatchObject({ w1: { kind: "cannot_verify", why: "disconnected" } }); expect(f).not.toHaveBeenCalled(); }
    finally { vi.unstubAllGlobals(); }
    expect(calls).not.toContain("thread_messages");
  });

  it("with nobody to ask (signed out, offline) a tracked thread says it cannot verify, and his own-words record keeps its day", async () => {
    expect(await watchWaiting(null, [item(), item({ threadId: undefined, account: undefined }, "w2")], TODAY, { now })).toEqual({
      w1: { kind: "cannot_verify", overdue: false, why: "unknown", since: null }, w2: { kind: "follow_up", overdue: false } });
  });

  it("her saved addresses match the reply to the right person", async () => {
    const { client } = rpc({ email_accounts: [box()], threads_latest: { "t-9": msg({ from_address: "sam@vendor.com", from_name: "Sam" }) }, thread_messages: [] });
    expect(await watchWaiting(client, [item({ contactId: "p1" })], TODAY, { now, addressesOf: () => ["dana@donor.org"] })).toEqual({ w1: { kind: "follow_up", overdue: false, note: "other" } });
  });
});
