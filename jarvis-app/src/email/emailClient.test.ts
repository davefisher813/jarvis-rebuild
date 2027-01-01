// THE EMAIL TAB'S READS AND COMMANDS (slice 05): the Gmail link's two honest
// shapes, the one order with its tiebreak, a merge that never duplicates,
// and the server's codes carried through as the command vocabulary.
import { describe, it, expect, vi, afterEach } from "vitest";
import { apiPost, openMessage, labelMessage, gmailLink, inboxPage, mergeRows, newestFirst, searchCached, setBuiltSignature, setSignature, type InboxRow, type RpcClient } from "./emailClient";

const row = (id: string, iso: string, extra: Partial<InboxRow> = {}): InboxRow => ({
  id, account_id: "a", account: "dave@example.test", provider_id: id, thread_id: id, internal_date: iso, from_address: "x@y.test", from_name: "",
  subject: "s", snippet: "", has_body: false, attachment_metadata: [], provider_labels: ["INBOX"], source_hash: "h", read: true, ...extra,
});

afterEach(() => vi.unstubAllGlobals());

describe("saved mail search", () => {
  const mail = [
    row("invoice", "2026-10-03T10:00:00Z", { from_name: "Billing Office", subject: "Delivery invoice 2348", snippet: "Boxes arriving Friday" }),
    row("other", "2026-10-02T10:00:00Z", { account_id: "b", subject: "Delivery note 2348", snippet: "Boxes arriving Friday" }),
    row("meeting", "2026-10-01T10:00:00Z", { subject: "Meeting agenda", snippet: "Scheduled Thursday" }),
  ];
  const lookup = async (q: string, scope: string[] | null = null, messages = mail) => {
    const calls: Record<string, unknown>[] = [];
    const client: RpcClient = { rpc: async (fn, args) => {
      expect(fn).toBe("email_search_cached");
      const a = args as Record<string, unknown>;
      calls.push(a);
      const rows = messages.filter((m) => [m.from_address, m.from_name, m.subject, m.snippet, m.id === "meeting" ? "Hidden body text" : ""]
        .some((x) => x.toLowerCase().includes(String(a.p_q).toLowerCase()))).slice(0, Number(a.p_limit));
      return { data: { rows, window: messages.length, coverage: "cached", q: a.p_q }, error: null };
    } };
    const got = await searchCached(client, q, scope);
    expect(got.ok).toBe(true);
    for (const args of calls) expect(args.p_accounts).toEqual(scope);
    expect(calls.length).toBeLessThanOrEqual(3);
    if (!got.ok) throw Error(got.code);
    return { ...got.value, ids: got.value.rows.map((m) => m.id), calls };
  };
  it("matches words on one message in any order, including the sender, and preserves the literal body search", async () => {
    expect((await lookup("Friday delivery billing")).ids).toEqual(["invoice"]);
    expect((await lookup("Friday agenda")).ids).toEqual([]);
    expect((await lookup("hidden body text")).ids).toEqual(["meeting"]);
    expect((await lookup("Friday delivery", ["b"])).ids).toEqual(["other"]);
    expect((await lookup("Friday delivery", [])).ids).toEqual([]);
  });
  it("forgives transpositions but keeps the initial, address, account scope and reference number", async () => {
    expect(await lookup("invioce")).toMatchObject({ ids: ["invoice"], near: true });
    expect(await lookup("delviery friday", ["a"])).toMatchObject({ ids: ["invoice"], near: true });
    expect((await lookup("x@n.test")).calls).toHaveLength(1);
    expect((await lookup("x@n.test")).ids).toEqual([]);
    expect((await lookup("xelivery")).ids).toEqual([]);
    expect((await lookup("delivery 2349")).ids).toEqual([]);
  });
  it("keeps only literal matches when one exists and flags clipped searches", async () => {
    const result = await lookup("invioce", null, [...mail, row("literal", mail[0]!.internal_date, { subject: "Invioce" })]);
    expect(result.ids).toEqual(["literal"]);
    expect(result.near).toBeUndefined();
    const many = Array.from({ length: 201 }, (_, i) => ({ ...mail[0]!, id: String(i) }));
    expect((await lookup("invioce", null, many)).partial).toBe(true);
  });
});

describe("E20: the Gmail link", () => {
  it("is exact for the account and a hex thread id", () => {
    expect(gmailLink("dave@example.test", "18f2a9c4e1b7d3a2")).toEqual({ href: "https://mail.google.com/mail/?authuser=dave%40example.test#all/18f2a9c4e1b7d3a2", exact: true });
  });
  it("falls back to the account's Gmail, labelled as such, when the thread id is not Gmail's", () => {
    expect(gmailLink("dave@example.test", null)).toEqual({ href: "https://mail.google.com/mail/?authuser=dave%40example.test", exact: false });
    expect(gmailLink("dave@example.test", "t-a1").exact).toBe(false);
    expect(gmailLink("dave@example.test", "<script>").href).not.toContain("<");
  });
});

describe("E01: the order", () => {
  it("is newest first, equal timestamps by id descending, across accounts", () => {
    const rows = [row("a", "2026-10-03T10:00:00Z"), row("c", "2026-10-03T10:00:00Z", { account: "work@example.test" }), row("b", "2026-10-03T11:00:00Z")];
    expect([...rows].sort(newestFirst).map((r) => r.id)).toEqual(["b", "c", "a"]);
  });
  it("a merge keeps one row per id, the incoming facts winning, in the one order", () => {
    const merged = mergeRows([row("a", "2026-10-03T10:00:00Z", { read: false }), row("b", "2026-10-02T10:00:00Z")], [row("a", "2026-10-03T10:00:00Z", { read: true }), row("z", "2026-10-04T10:00:00Z")]);
    expect(merged.map((r) => r.id)).toEqual(["z", "a", "b"]);
    expect(merged[1]!.read).toBe(true);
  });
});

describe("the page call", () => {
  it("sends the keyset cursor the function expects, never an offset", async () => {
    const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const client: RpcClient = { rpc: async (fn, args) => { calls.push({ fn, args: args as Record<string, unknown> }); return { data: { rows: [], cached_total: 0, page: 30 }, error: null }; } };
    await inboxPage(client, { before: { internal_date: "2026-10-03T10:00:00Z", provider_id: "m9" }, accounts: ["acct-1"] });
    expect(calls[0]).toEqual({ fn: "email_inbox", args: { p_accounts: ["acct-1"], p_before: "2026-10-03T10:00:00Z", p_before_id: "m9", p_limit: 30 } });
  });
});

describe("the server's answers", () => {
  const res = (body: unknown, status: number) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
  it("refuses an incomplete successful response instead of confirming an open or a read", async () => {
    for (const reply of [null, {}, { ok: true, message_id: "message" }, { message_id: "message", labels: [null] },
      { labels: [] }, { message_id: " ", labels: [] }, { message_id: "message", labels: "UNREAD" }]) {
      const fetcher = async () => res(reply, 200);
      expect(await openMessage("session", "me@example.test", "id", fetcher)).toMatchObject({ ok: false, code: "UNAVAILABLE" });
      expect(await labelMessage("session", "me@example.test", "id", "read", fetcher)).toMatchObject({ ok: false, code: "UNAVAILABLE" });
    }
    const opened = { ok: true, message_id: "message", labels: [], attachments: 0 };
    expect(await openMessage("session", "me@example.test", "id", async () => res(opened, 200))).toMatchObject({ ok: true, value: opened });
    expect(await labelMessage("session", "me@example.test", "id", "read", async () => res(opened, 200))).toMatchObject({ ok: false });
    const read = { ...opened, read: true, in_inbox: false, in_trash: false, receipt: null };
    expect(await labelMessage("session", "me@example.test", "id", "read", async () => res(read, 200))).toEqual({ ok: true, value: read });
    expect(await openMessage("session", "me@example.test", "id", async () => res({ code: "PROVIDER_AUTH" }, 403))).toMatchObject({ ok: false, code: "PROVIDER_AUTH" });
  });
  it("needs a session before it needs a network", async () => {
    const f = vi.fn();
    expect((await apiPost("/api/email/sync", {}, null, f as unknown as typeof fetch))).toMatchObject({ ok: false, code: "AUTH_REQUIRED" });
    expect(f).not.toHaveBeenCalled();
  });
  it("carries the route's code and safe line, and a size refusal as unsupported with its status", async () => {
    const f = vi.fn(async () => res({ code: "PROVIDER_AUTH", safe_message: "Reconnect Gmail to continue.", retryable: false }, 410));
    const r = await apiPost("/api/email/sync", { email: "d@x.test" }, "jwt", f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false, code: "PROVIDER_AUTH", detail: "Reconnect Gmail to continue." });
    const big = await apiPost("/api/email/attachment", {}, "jwt", (async () => res({ code: "STORAGE_LIMIT", safe_message: "Too big." }, 413)) as unknown as typeof fetch);
    expect(big).toMatchObject({ ok: false, code: "UNSUPPORTED", data: { status: 413 } });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/email/sync");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer jwt");
  });
  it("a dropped connection is unavailable, not a blank", async () => {
    const r = await apiPost("/api/email/sync", {}, "jwt", (async () => { throw new Error("down"); }) as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false, code: "UNAVAILABLE" });
  });
  it("a good answer is the body", async () => {
    const r = await apiPost<{ synced: number }>("/api/email/sync", {}, "jwt", (async () => res({ ok: true, synced: 3 }, 200)) as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, value: { ok: true, synced: 3 } });
  });
});

describe("the signature doors (migration 0072)", () => {
  const recorder = (answer: unknown) => {
    const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const client: RpcClient = { rpc: async (fn, args) => { calls.push({ fn, args: (args ?? {}) as Record<string, unknown> }); return { data: answer, error: null }; } };
    return { calls, client };
  };
  it("the builder's door sends the owner, the account, the details, the picture reference and the revision it saw", async () => {
    const { calls, client } = recorder({ account_id: "a1", signature_text: "Dave", signature_revision: 5, signature_kind: "built", signature_fields: { name: "Dave" }, signature_image: null });
    const r = await setBuiltSignature(client, "u1", "a1", { name: "Dave" }, null, 4);
    expect(calls).toEqual([{ fn: "email_signature_build_set", args: { p_owner: "u1", p_account: "a1", p_fields: { name: "Dave" }, p_image: null, p_expected_revision: 4 } }]);
    expect(r).toEqual({ ok: true, value: expect.objectContaining({ signature_kind: "built", signature_revision: 5 }) });
  });
  it("carries the server's refusal as the command vocabulary (a stale revision, a detail it will not take)", async () => {
    const stale = await setBuiltSignature(recorder({ error: "SIGNATURE_CONFLICT", signature_revision: 9 }).client, "u1", "a1", { name: "D" }, null, 1);
    expect(stale).toMatchObject({ ok: false, code: "SIGNATURE_CONFLICT", data: { signature_revision: 9 } });
    const bad = await setBuiltSignature(recorder({ error: "INVALID_PAYLOAD", detail: "image" }).client, "u1", "a1", { name: "D" }, null);
    expect(bad).toMatchObject({ ok: false, code: "INVALID_PAYLOAD", detail: "image" });
  });
  it("the plain door is unchanged on the wire", async () => {
    const { calls, client } = recorder({ account_id: "a1", signature_text: "Words", signature_revision: 2 });
    await setSignature(client, "u1", "a1", "Words", 1);
    expect(calls).toEqual([{ fn: "email_signature_set", args: { p_owner: "u1", p_account: "a1", p_text: "Words", p_expected_revision: 1 } }]);
  });
});
