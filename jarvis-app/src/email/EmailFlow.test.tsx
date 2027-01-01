// @vitest-environment jsdom
// THE EMAIL TAB, END TO END AGAINST A FAKE SESSION (docs/jarvis-unified,
// slice 05; IMPLEMENTATION-SPEC.md 08, 09 M1, M2, M8, M9, 13; prompt 05
// "Verify before completing"). The real screens render through the real
// stylesheets' class names; the database functions and the email routes are
// recorders. What each tap SENDS and what each state SAYS is what the tests
// hold: ordering with equal timestamps across accounts, paging that appends,
// chips that filter and All that restores, the message sanitised with remote
// images off, read on open through a provider command that can fail and be
// retried, archive with a receipt and an Undo that is the reverse command,
// search coverage and failure said plainly, offline and reauth states, the
// Gmail link's two honest shapes, attachment limits, and that nothing here
// writes a candidate or a life record.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import EmailFlow, { CRAWL_MAX_IDLE, CRAWL_MAX_ROUNDS } from "./EmailFlow";
import { EMPTY_INBOX, OFFLINE_LINE, REAUTH_LINE, RECONNECT, READ_CONFLICT, READ_FAILED, EMPTY_SEARCH, SEARCH_FAILED, EMPTY_FILTER, OPEN_GMAIL_EXACT, OPEN_GMAIL_GENERIC, GENERIC_WHY, ATTACHMENT_TOO_BIG, IMAGES_OFF, SHOW_IMAGES, ARCHIVED, UNDO, UNSUPPORTED_ACTION, RETENTION_NOTE, LOAD_MORE, STATE_WORD, PAUSED_TITLE, UNKNOWN_TITLE } from "./copy";
import type { EmailAccount, InboxRow, MessageDetail, RpcClient } from "./emailClient";
import { newestFirst } from "./emailClient";
import { saveSnapshot } from "./deviceCache";
import { remember } from "./categories";
import { saveView } from "./sections";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";
import type { Category } from "../categories/types";
import { deriveStatus } from "../connections/connectionStatus";
import { PAUSED_LABEL } from "../connections/incidentView";
import { emptyFields } from "./drafts";
import { CHECK_SEND, SEND_NEEDS_CHECKING } from "./statusHeadline";
import { openInboxOnLoad, stopInboxWatch } from "./inboxDoorKit";

// The inbox is one tap in now (the remodel's finish, audit item 16): open it as Dave does.
beforeEach(openInboxOnLoad);
afterEach(stopInboxWatch);

const NOW = new Date("2026-10-03T15:00:00Z");
const USER = "user-1";
const DAVE = "dave@example.test";
const WORK = "work@example.test";

const account = (o: Partial<EmailAccount>): EmailAccount => ({ id: "acct-dave", address: DAVE, state: "connected", last_sync_at: "2026-10-03T14:50:00Z", sync_error: null, capabilities: { archive: true, trash: true, read: true }, connected_at: "2026-09-01T00:00:00Z", scopes: [], cached: 4, signature_text: "", signature_revision: 1, ...o });
const accounts: EmailAccount[] = [account({}), account({ id: "acct-work", address: WORK, last_sync_at: "2026-10-03T14:40:00Z", cached: 1 })];

const row = (id: string, iso: string, o: Partial<InboxRow> = {}): InboxRow => ({
  id: `u-${id}`, account_id: "acct-dave", account: DAVE, provider_id: id, thread_id: `18f2a9c4e1b7d3a${id.slice(-1)}`, internal_date: iso, from_address: "billing@conedison.test", from_name: "Con Edison",
  subject: `Subject ${id}`, snippet: "Amount due", has_body: true, attachment_metadata: [], provider_labels: ["INBOX"], source_hash: "sh", read: true, ...o,
});
// Two rows share one second across two accounts; the id breaks the tie.
const rows: InboxRow[] = [
  row("m3", "2026-10-03T10:00:00Z", { read: false }),
  row("m2", "2026-10-03T10:00:00Z", { account_id: "acct-work", account: WORK, from_address: "coach@example.test", from_name: "Coach Miller" }),
  row("m1", "2026-10-02T09:00:00Z", { thread_id: "t-a1", attachment_metadata: [{ filename: "huge.zip", mime: "application/zip", attachmentId: "att9", size: 30 * 1024 * 1024 }] }),
  row("m0", "2026-09-28T09:00:00Z", { from_address: "news@shop.test", from_name: "Shop" }),
];
const categories: Category[] = [{ id: "bills", data: { name: "Bills", color: "green", order: 0 } as Category["data"] }, { id: "sport", data: { name: "Sport", color: "sky", order: 1 } as Category["data"] }];

const detailOf = (r: InboxRow, o: Partial<MessageDetail> = {}): MessageDetail => ({
  id: r.id, account_id: r.account_id, account: r.account, provider_id: r.provider_id, thread_id: r.thread_id, internal_date: r.internal_date, from_address: r.from_address, from_name: r.from_name,
  to_addresses: [{ address: DAVE, name: "" }], cc_addresses: [], subject: r.subject, snippet: r.snippet, provider_labels: r.provider_labels, read: r.read, deleted: false, source_hash: r.source_hash,
  attachments: r.attachment_metadata, has_body: true, text: "Amount due $142.30 by Oct 15", html: `<p>Amount due <b>$142.30</b></p><script>alert(1)</script><img src="https://t.example/pixel.gif" alt="tracker">`, ...o,
});

type Fn = (args: Record<string, unknown>) => unknown;
interface Rig { client: RpcClient; calls: Array<{ fn: string; args: Record<string, unknown> }>; posts: Array<{ path: string; body: Record<string, unknown> }> }

function rig(o: { rows?: InboxRow[]; accounts?: EmailAccount[]; rpc?: Partial<Record<string, Fn>>; routes?: (path: string, body: Record<string, unknown>) => { status: number; body: unknown } | undefined } = {}): Rig {
  const all = [...(o.rows ?? rows)].sort(newestFirst);
  const acc = o.accounts ?? accounts;
  const calls: Rig["calls"] = [];
  const posts: Rig["posts"] = [];
  const table: Record<string, Fn> = {
    email_accounts: () => acc,
    email_inbox: (a) => {
      const live = all.filter((r) => acc.find((x) => x.id === r.account_id)?.state !== "disconnected");
      const before = a.p_before as string | null;
      const beforeId = a.p_before_id as string | null;
      const after = before ? live.filter((r) => Date.parse(r.internal_date) < Date.parse(before) || (r.internal_date === before && beforeId !== null && r.provider_id < beforeId)) : live;
      return { rows: after.slice(0, a.p_limit as number), cached_total: live.length, page: a.p_limit };
    },
    email_message_read: (a) => { const r = all.find((x) => x.id === a.p_message); return r ? detailOf(r) : { error: "NOT_FOUND" }; },
    email_search_cached: (a) => { const q = String(a.p_q).toLowerCase(); const hits = all.filter((r) => `${r.from_name} ${r.subject} ${r.snippet}`.toLowerCase().includes(q)); return { rows: hits, coverage: "cached", q: a.p_q, window: all.length }; },
    policy_suggestion_offer: () => ({ suggestion_id: "s1", status: "suggested", replay: false }),
    policy_suggestion_answer: (a) => ({ suggestion_id: a.p_suggestion, status: a.p_answer, replay: false }),
    substrate_readiness: () => ({ registered: ["money_bill", "money_receipt", "task", "event", "waiting"] }),
    candidates_for: () => [],
    candidate_propose: () => ({ candidate_id: "c-x", revision: 1, status: "proposed", payload_hash: "h", replay: false, stale_marked: 0 }),
    ...o.rpc,
  };
  const client: RpcClient = { rpc: async (fn, args) => { calls.push({ fn, args: args as Record<string, unknown> }); const f = table[fn]; if (!f) throw new Error("no fake for " + fn); return { data: f(args as Record<string, unknown>), error: null }; } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    posts.push({ path: url, body });
    const custom = o.routes?.(url, body);
    const answer = custom ?? (
      url.endsWith("/api/email/sync") ? { status: 200, body: { ok: true, synced: 0, removed: 0, next_page: null, complete: true, resynced: false } }
        : url.endsWith("/api/email/message") ? { status: 200, body: { ok: true, message_id: "x", labels: body.op === "unread" ? ["INBOX", "UNREAD"] : body.op === "archive" ? [] : body.op === "trash" ? ["TRASH"] : ["INBOX"], read: body.op !== "unread", in_inbox: body.op !== "archive" && body.op !== "trash", in_trash: body.op === "trash", receipt: body.op === "archive" || body.op === "trash" ? "act-1" : null } }
          : url.endsWith("/api/email/search") ? { status: 200, body: { ok: true, q: `"${body.q}"`, rows: all.filter((r) => r.subject.toLowerCase().includes(String(body.q).toLowerCase())), covered: [DAVE, WORK], failed: [], next_page: null, coverage: "provider" } }
            : url.endsWith("/api/email/accounts") ? { status: 200, body: { ok: true, mirrored: [], disconnected: [] } }
              : { status: 404, body: { code: "NOT_FOUND", safe_message: "That message isn't here." } });
    return { ok: answer.status < 300, status: answer.status, json: async () => answer.body } as Response;
  }));
  return { client, calls, posts };
}

const mount = (r: Rig, extra: Partial<Parameters<typeof EmailFlow>[0]> = {}) => {
  const onOpenConnections = vi.fn();
  const ui = render(<EmailFlow client={r.client} token="jwt" userId={USER} categories={categories} now={() => NOW} onOpenConnections={onOpenConnections} {...extra} />);
  return { ...ui, onOpenConnections };
};
const rowLabels = () => screen.getAllByRole("button").filter((b) => b.className.includes("mrow")).map((b) => b.getAttribute("aria-label")!);
const subjects = () => rowLabels().map((l) => /Subject (\w+)/.exec(l)![1]);

let toasts: ToastState[] = [];
let unsub = () => {};
beforeEach(() => {
  localStorage.clear();
  // These cases hold the chronological list (All by Date, spec 3.1). The grouped home has its own cases in EmailFlow.home.test.tsx.
  saveView(USER, "date");
  resetToasts();
  toasts = [];
  unsub = subscribeToast((t) => { if (t) toasts.push(t); });
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(() => { unsub(); cleanup(); vi.unstubAllGlobals(); });

describe("M1: the inbox", () => {
  it("is every account newest first, equal timestamps by id, under day headers, each row saying whose it is", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]));
    // fine:36 "Today or yesterday with date" (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins).
    expect([...document.querySelectorAll(".sh2 .t")].map((e) => e.textContent)).toEqual([expect.stringMatching(/^Today, [A-Z][a-z]{2} \d{1,2}$/), expect.stringMatching(/^Yesterday, [A-Z][a-z]{2} \d{1,2}$/), expect.not.stringMatching(/Today|Yesterday/)]);
    expect(document.querySelectorAll(".macct").length).toBe(4);
    expect(document.querySelector(".mfrom.strong")).toHaveTextContent("Con Edison");
    // One sync per live account, caused by the open; the list is read before it (what the server already holds) and once after.
    expect(r.posts.filter((p) => p.path.endsWith("/api/email/sync")).map((p) => p.body.email).sort()).toEqual([DAVE, WORK]);
    await waitFor(() => expect(r.calls.filter((c) => c.fn === "email_inbox").length).toBe(2));
    expect(screen.getByText("That's everything.")).toBeInTheDocument();
    // Spec 3.1, "Last Checked 9:12 AM": two facts and no middle dot in a string; the word is the line's one grey, the clock small caps.
    const fresh = [...document.querySelectorAll(".email-fresh .facts > .fact")];
    expect(fresh.map((f) => f.textContent)).toEqual(["Last Checked", expect.stringMatching(/^\d{1,2}:\d{2}\s(AM|PM)$/)]); // \s: the clock is bound to its AM or PM (issue 106 V1)
    expect(fresh[1]).toHaveClass("date");
    // The account picker beside it names the mailboxes it shows.
    expect(document.querySelector(".email-acct")).toHaveTextContent("All Accounts");
    expect(document.querySelector(".email-fresh")!.textContent).not.toMatch(/\u00B7/);
  });

  // Alfred, 25 December: a fresh open showed 8 November until every mailbox had been asked again, though the day's mail was already on the server.
  it("shows the mail the server already holds before any mailbox has answered, over this device's older copy", async () => {
    saveSnapshot(USER, { accounts: [], rows: [row("old", "2026-09-01T10:00:00Z")] });
    const r = rig();
    const answers: Array<() => void> = [];
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn((u: string, o?: RequestInit) => (String(u).endsWith("/api/email/sync") ? new Promise((ok) => { answers.push(() => ok(real(u, o))); }) : real(u, o))));
    mount(r);
    await waitFor(() => expect(answers.length).toBe(2));
    await waitFor(() => expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]));
    answers.forEach((go) => go());
    await waitFor(() => expect(r.calls.filter((c) => c.fn === "email_inbox").length).toBe(2));
    expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]);
  });

  it("pages thirty at a time, Load More continues after the last row and appends in order", async () => {
    const many: InboxRow[] = [];
    for (let i = 0; i < 35; i++) many.push(row(`p${String(i).padStart(2, "0")}`, i < 2 ? "2026-10-03T10:00:00Z" : `2026-10-0${i % 2 === 0 ? 2 : 1}T${String(23 - (i % 24)).padStart(2, "0")}:00:00Z`));
    many[29] = row("p29", "2026-10-01T05:00:00Z"); many[30] = row("p30", "2026-10-01T05:00:00Z");
    const r = rig({ rows: many });
    mount(r);
    await waitFor(() => expect(rowLabels().length).toBe(30));
    expect(screen.getByText("Showing what's loaded so far.")).toBeInTheDocument();
    const firstPage = subjects();
    fireEvent.click(screen.getByText(LOAD_MORE));
    await waitFor(() => expect(rowLabels().length).toBe(35));
    const second = r.calls.filter((c) => c.fn === "email_inbox").at(-1)!.args;
    const sorted = [...many].sort(newestFirst);
    expect(second.p_before).toBe(sorted[29]!.internal_date);
    expect(second.p_before_id).toBe(sorted[29]!.provider_id);
    expect(subjects().slice(0, 30)).toEqual(firstPage);
    expect(subjects()).toEqual(sorted.map((x) => x.provider_id));
    expect(new Set(subjects()).size).toBe(35);
    expect(screen.getByText("That's everything.")).toBeInTheDocument();
  });

  it("chips filter what is loaded with a count, All restores every row, and nothing is hidden by a rule", async () => {
    remember({ sender_exact: "billing@conedison.test", account_id: "acct-dave", category_id: "bills" }, null, NOW.toISOString(), localStorage);
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    const bills = screen.getByRole("button", { name: /^Bills/ });
    expect(bills).toHaveTextContent("Bills 2");
    expect(screen.queryByRole("button", { name: /^Sport/ })).toBeNull();
    fireEvent.click(bills);
    expect(subjects()).toEqual(["m3", "m1"]);
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]);
  });

  // Remodel stage 3, audit item 17: "Email Waiting FOLDS IN." There is no Waiting tab to be empty; the inbox is the page's one list.
  it("has no Waiting tab: the inbox is the one list (audit item 17)", async () => {
    mount(rig());
    await waitFor(() => expect(subjects().length).toBe(4));
    expect(screen.queryByRole("tab", { name: "Waiting" })).toBeNull();
  });
});

describe("M2: the message", () => {
  it.each(["missing labels", "wrong open id", "missing row", "wrong row", "matching body"])(
    "keeps the saved preview until a verified open returns the matching body (%s)", async (reply) => {
      const saved = { ...rows[1]!, has_body: false };
      const preview = detailOf(saved, { has_body: false, html: null, text: null });
      let reads = 0;
      const r = rig({
        rows: [saved],
        rpc: { email_message_read: () => {
          if (++reads === 1) return preview;
          if (reply === "missing row") return null;
          return detailOf(reply === "wrong row" ? rows[0]! : saved, { html: null, text: "Refreshed message body" });
        } },
        routes: (path, body) => path.endsWith("/api/email/message") && body.op === "open"
          ? { status: 200, body: { ok: true, message_id: reply === "wrong open id" ? rows[0]!.id : saved.id,
            labels: reply === "missing labels" ? undefined : [], attachments: 0 } } : undefined,
      });
      mount(r);
      fireEvent.click(await screen.findByRole("button", { name: /Subject m2/ }));
      if (reply === "matching body") expect(await screen.findByText("Refreshed message body", { selector: ".email-body" })).toBeVisible();
      else expect(await screen.findByText(saved.snippet, { selector: ".email-note span" })).toBeVisible();
      expect(reads).toBe(reply === "missing labels" || reply === "wrong open id" ? 1 : 2);
      expect(r.posts.filter((p) => p.path.endsWith("/api/email/message")).map((p) => p.body)).toEqual([{ email: WORK, id: saved.provider_id, op: "open" }]);
    },
  );

  it("opens sanitised with remote images off, marks read through a provider command the open caused, and the list follows", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    expect(rowLabels()[0]).toMatch(/Unread$/);
    fireEvent.click(screen.getAllByRole("button").find((b) => b.className.includes("mrow"))!);
    await waitFor(() => expect(screen.getByText("Subject m3", { selector: ".email-subject" })).toBeInTheDocument());
    const frame = await waitFor(() => document.querySelector("iframe.mail-html") as HTMLIFrameElement);
    const doc = frame.getAttribute("srcdoc")!;
    expect(doc).not.toMatch(/<script/i);
    expect(doc).not.toMatch(/https:\/\/t\.example/);
    expect(frame.getAttribute("sandbox")).not.toMatch(/allow-scripts/);
    expect(screen.getByText(IMAGES_OFF)).toBeInTheDocument();
    fireEvent.click(screen.getByText(SHOW_IMAGES));
    await waitFor(() => expect(document.querySelector("iframe.mail-html")!.getAttribute("srcdoc")).toMatch(/https:\/\/t\.example\/pixel\.gif/));
    await waitFor(() => expect(r.posts.find((p) => p.path.endsWith("/api/email/message") && p.body.op === "read")).toBeTruthy());
    expect(r.posts.find((p) => p.body.op === "read")!.body).toEqual({ email: DAVE, id: "m3", op: "read" });
    fireEvent.click(screen.getByText("Email", { selector: ".msg-sheet-bar .nav-back .back-pill-t" }));
    await waitFor(() => expect(rowLabels()[0]).not.toMatch(/Unread$/));
  });

  it("a refused read restores the badge and offers Retry; a conflicting remote state is said, not hidden", async () => {
    const r = rig({ routes: (path, body) => path.endsWith("/api/email/message") && body.op === "read" ? { status: 503, body: { code: "UNAVAILABLE", safe_message: "Couldn't reach Gmail." } } : undefined });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getAllByRole("button").find((b) => b.className.includes("mrow"))!);
    await waitFor(() => expect(screen.getByText(new RegExp(READ_FAILED))).toBeInTheDocument());
    expect(screen.getByText("Retry")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Email", { selector: ".msg-sheet-bar .nav-back .back-pill-t" }));
    await waitFor(() => expect(rowLabels()[0]).toMatch(/Unread$/));

    cleanup();
    const r2 = rig({ rpc: { email_message_read: (a) => detailOf(rows.find((x) => x.id === a.p_message)!, { read: true }) } });
    mount(r2);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getAllByRole("button").find((b) => b.className.includes("mrow"))!);
    await waitFor(() => expect(screen.getByText(READ_CONFLICT)).toBeInTheDocument());
    expect(r2.posts.find((p) => p.body.op === "read")).toBeUndefined();
  });

  it("archive is explicit, leaves the inbox, and Undo is the reverse provider command that brings the row back", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getAllByRole("button").find((b) => b.className.includes("mrow"))!);
    await waitFor(() => expect(screen.getByText("Subject m3", { selector: ".email-subject" })).toBeInTheDocument());
    // Astra's sheet (2026-10-10): Archive is one of the sheet's own four visible rows now, not behind More.
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(subjects()).toEqual(["m2", "m1", "m0"]));
    expect(r.posts.find((p) => p.body.op === "archive")!.body).toEqual({ email: DAVE, id: "m3", op: "archive" });
    const t = toasts.find((x) => x.message === ARCHIVED)!;
    expect(t.actionLabel).toBe(UNDO);
    await act(async () => { t.onAction!(); });
    await waitFor(() => expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]));
    expect(r.posts.find((p) => p.body.op === "unarchive")).toBeTruthy();
    // Archive is a provider command: nothing here writes a life record or approves a card.
    expect(r.calls.some((c) => /^(capture_approve|action_undo|decision_save|exploration_keep)$/.test(c.fn))).toBe(false);
  });

  it("swiping a row archives it from the list with the same receipt and Undo", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(document.querySelector(".task-swipe .mail-arch") as HTMLElement);
    await waitFor(() => expect(subjects()).toEqual(["m2", "m1", "m0"]));
    expect(r.posts.find((p) => p.body.op === "archive")!.body).toEqual({ email: DAVE, id: "m3", op: "archive" });
    const t = toasts.find((x) => x.message === ARCHIVED)!;
    expect(t.actionLabel).toBe(UNDO);
    await act(async () => { t.onAction!(); });
    await waitFor(() => expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]));
    expect(r.posts.find((p) => p.body.op === "unarchive")).toBeTruthy();
  });

  it("swiping Delete moves the row to Trash, recoverable from the toast", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(document.querySelector(".task-swipe .task-del") as HTMLElement);
    await waitFor(() => expect(subjects()).toEqual(["m2", "m1", "m0"]));
    expect(r.posts.find((p) => p.body.op === "trash")!.body).toEqual({ email: DAVE, id: "m3", op: "trash" });
    expect(toasts.find((x) => x.actionLabel === UNDO)).toBeTruthy();
  });

  it("archive is offered only when the account can do it, said on its own row; trash still needs the More menu", async () => {
    const r = rig({ accounts: [account({ capabilities: { read: true } }), accounts[1]!] });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getAllByRole("button").find((b) => b.className.includes("mrow"))!);
    await waitFor(() => expect(screen.getByText("Subject m3", { selector: ".email-subject" })).toBeInTheDocument());
    const archiveRow = screen.getByText(new RegExp(`Archive · ${UNSUPPORTED_ACTION}`)).closest(".row")!;
    expect(archiveRow).toHaveClass("dim");
    fireEvent.click(archiveRow);
    expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]);
    expect(r.posts.find((p) => p.body.op === "archive")).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const trash = screen.getByText(new RegExp(`Move to Trash · ${UNSUPPORTED_ACTION}`));
    expect(trash.closest("button")).toBeDisabled();
  });

  it("Open in Gmail is exact for a Gmail thread id and says Open Gmail, with why, when the id is not Gmail's", async () => {
    const open = vi.fn(() => ({ opener: null } as unknown as Window));
    vi.stubGlobal("open", open);
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getAllByRole("button").find((b) => b.className.includes("mrow"))!);
    await waitFor(() => expect(screen.getByText(OPEN_GMAIL_EXACT)).toBeInTheDocument());
    fireEvent.click(screen.getByText(OPEN_GMAIL_EXACT));
    expect(open).toHaveBeenCalledWith("https://mail.google.com/mail/?authuser=dave%40example.test#all/18f2a9c4e1b7d3a3", "_blank");
    fireEvent.click(screen.getByText("Email", { selector: ".msg-sheet-bar .nav-back .back-pill-t" }));
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getAllByRole("button").filter((b) => b.className.includes("mrow"))[2]!);
    await waitFor(() => expect(screen.getByText(OPEN_GMAIL_GENERIC)).toBeInTheDocument());
    expect(screen.queryByText(OPEN_GMAIL_EXACT)).toBeNull();
    fireEvent.click(screen.getByText(OPEN_GMAIL_GENERIC));
    expect(open).toHaveBeenLastCalledWith("https://mail.google.com/mail/?authuser=dave%40example.test", "_blank");
    expect(screen.getByText(GENERIC_WHY)).toBeInTheDocument();
  });

  it("an attachment over the cap says so before anything is fetched", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getAllByRole("button").filter((b) => b.className.includes("mrow"))[2]!);
    await waitFor(() => expect(screen.getByText("huge.zip")).toBeInTheDocument());
    fireEvent.click(screen.getByText("huge.zip").closest(".row")!);
    expect(await screen.findByText(ATTACHMENT_TOO_BIG)).toBeInTheDocument();
    expect(r.posts.find((p) => p.path.endsWith("/api/email/attachment"))).toBeUndefined();
  });
});

describe("M8: search", () => {
  it("keeps saved matches in any order and with a typo after Gmail answers the unmodified phrase", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const box = screen.getByPlaceholderText("Search Mail");
    for (const q of ["due Miller", "Milelr"]) {
      fireEvent.change(box, { target: { value: q } });
      fireEvent.keyDown(box, { key: "Enter" });
      await waitFor(() => expect(document.querySelector(".email-cover")).toHaveTextContent("GmailSaved MailAll Accounts1 Message"));
      expect(subjects()).toEqual(["m2"]);
      expect(r.posts.filter((p) => p.path.endsWith("/api/email/search")).at(-1)?.body).toEqual({ q });
    }
  });

  it("drops near matches when Gmail has an exact result and ignores an older late response", async () => {
    let finish!: (v: unknown) => void;
    const pending = new Promise((resolve) => { finish = resolve; });
    const r = rig({ rpc: { email_search_cached: (a) => {
      if (a.p_q === "previous") return pending;
      return { rows: a.p_q === "m" ? [rows[1]] : [], window: 4 };
    } }, routes: (path) => path.endsWith("/api/email/search") ? { status: 200, body: { rows: [rows[2]], covered: [DAVE, WORK], failed: [], next_page: null } } : undefined });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const box = screen.getByPlaceholderText("Search Mail");
    for (const q of ["previous", "Milelr"]) {
      fireEvent.change(box, { target: { value: q } });
      fireEvent.keyDown(box, { key: "Enter" });
    }
    await waitFor(() => expect(subjects()).toEqual(["m1"]));
    await act(async () => { finish({ rows: [rows[3]], window: 4 }); await pending; });
    expect(r.posts.filter((p) => p.path.endsWith("/api/email/search")).map((p) => p.body)).toEqual([{ q: "Milelr" }]);
    expect(subjects()).toEqual(["m1"]);
  });

  it("answers from saved mail first, labelled, then from Gmail with its coverage, and a result opens and comes back to the query", async () => {
    const r = rig({ routes: (path, body) => path.endsWith("/api/email/search") ? { status: 200, body: { ok: true, q: `"${body.q}"`, rows: [rows[0]], covered: [DAVE], failed: [{ email: WORK, code: "UNAVAILABLE" }], next_page: null, coverage: "provider" } } : undefined });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(screen.getByPlaceholderText("Search Mail"), { target: { value: "Subject m3" } });
    await waitFor(() => expect(document.querySelector(".email-cover")).toHaveTextContent(/^Gmail1 Account CoveredDidn't Answer: work@example.test1 Message$/));
    expect([...document.querySelectorAll(".email-cover .fact")].map((f) => f.textContent)).toEqual(["Gmail", "1 Account Covered", "Didn't Answer: work@example.test", "1 Message"]);
    expect(r.calls.find((c) => c.fn === "email_search_cached")!.args).toMatchObject({ p_q: "Subject m3", p_accounts: null });
    expect(r.posts.find((p) => p.path.endsWith("/api/email/search"))!.body).toEqual({ q: "Subject m3" });
    fireEvent.click(screen.getAllByRole("button").find((b) => b.className.includes("mrow"))!);
    await waitFor(() => expect(screen.getByText("Subject m3", { selector: ".email-subject" })).toBeInTheDocument());
    fireEvent.click(screen.getByText("Email", { selector: ".msg-sheet-bar .nav-back .back-pill-t" }));
    await waitFor(() => expect(screen.getByPlaceholderText("Search Mail")).toHaveValue("Subject m3"));
  });

  it("a transport failure keeps the saved hits and never says No Matching Mail; no saved hit is its own distinct state", async () => {
    const r = rig({ routes: (path) => path.endsWith("/api/email/search") ? { status: 503, body: { code: "UNAVAILABLE", safe_message: "Couldn't reach Gmail." } } : undefined });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(screen.getByPlaceholderText("Search Mail"), { target: { value: "Coach" } });
    await waitFor(() => expect(document.querySelector(".email-cover")).toHaveTextContent(/^Saved Mail4 Messages SearchedCouldn't Reach HAiGEN/));
    expect(subjects()).toEqual(["m2"]);
    expect(screen.queryByText(EMPTY_SEARCH.title)).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Search Mail"), { target: { value: "zzz-nothing" } });
    await waitFor(() => expect(screen.getByText(SEARCH_FAILED.title)).toBeInTheDocument());
    expect(screen.queryByText(EMPTY_SEARCH.title)).toBeNull();
  });

  it("no match anywhere is No Matching Mail with a way out", async () => {
    const r = rig({ routes: (path) => path.endsWith("/api/email/search") ? { status: 200, body: { ok: true, q: '"zzz"', rows: [], covered: [DAVE, WORK], failed: [], next_page: null, coverage: "provider" } } : undefined });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(screen.getByPlaceholderText("Search Mail"), { target: { value: "zzz" } });
    await waitFor(() => expect(screen.getByText(EMPTY_SEARCH.title)).toBeInTheDocument());
    fireEvent.click(screen.getByText(EMPTY_SEARCH.action));
    expect(screen.getByPlaceholderText("Search Mail")).toHaveValue("");
  });
});

/** An alert's words, whole: its parts are drawn one by one so a line can turn between them (shared/AlertWords). */
const said = (words: string | RegExp) => [...document.querySelectorAll(".alert-words")].find((e) => (typeof words === "string" ? e.textContent === words : words.test(e.textContent ?? ""))) ?? null;

describe("E21, E22, E28: accounts and states", () => {
  it("offline shows the saved page with the banner and asks Gmail for nothing", async () => {
    saveSnapshot(USER, { accounts, rows }, () => NOW.toISOString());
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    const r = rig();
    mount(r);
    // The inbox is one tap in now (the remodel's finish, audit item 16): the saved page's door opens it.
    await waitFor(() => expect(subjects()).toEqual(["m3", "m2", "m1", "m0"]));
    expect(said(OFFLINE_LINE)).toBeInTheDocument();
    expect(r.posts).toEqual([]);
    // The one question asked of the database offline is which doors are open; no mail is asked for.
    expect(r.calls.filter((c) => c.fn !== "substrate_readiness")).toEqual([]);
  });

  it("a mailbox that needs reconnecting keeps its mail and asks for the one fix, which goes to Connections", async () => {
    const r = rig({ accounts: [account({ state: "reauth", sync_error: "Reconnect Gmail to continue." }), accounts[1]!] });
    const { onOpenConnections } = mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    expect(said(REAUTH_LINE)).toBeInTheDocument();
    fireEvent.click(screen.getByText(RECONNECT));
    expect(onOpenConnections).toHaveBeenCalled();
  });

  // SPEC 3 (Foundation Fix): the loud banner, end to end through the real status hook and ledger.
  const statusRoute = (a: Record<string, unknown>) => (path: string) => path.includes("/api/connections/status")
    ? { status: 200, body: { checkedAt: new Date().toISOString(), accounts: [a] } } : undefined;
  const lostAccount = (extra: Record<string, unknown> = {}) => ({
    ...deriveStatus({ email: DAVE, refresh: { ok: false, error: "invalid_grant" }, read: null, lastSyncAt: "2026-10-06T20:12:00.000Z", now: new Date() }),
    incident: { id: "JC-0A1B2C3D", kind: "auth", openedAt: "2026-10-07T09:00:00.000Z", cause: null }, paused: { replies: 2, other: 1 }, ...extra,
  });

  it("a confirmed loss is an amber banner at the top: the exact words, the three ways out, and it replaces the quieter note", async () => {
    const r = rig({ routes: statusRoute(lostAccount()) });
    const { onOpenConnections } = mount(r);
    const banner = await screen.findByRole("alert");
    expect(banner).toHaveClass("conn-banner");
    expect(banner).toHaveTextContent("Gmail Needs Reconnecting");
    expect(banner).toHaveTextContent(DAVE);
    expect(banner).toHaveTextContent(/Mail last updated .+ at .+\./);
    expect(banner).toHaveTextContent("New mail may be missing.");
    expect(banner).toHaveTextContent("2 Replies Unsent · 1 Other Action Paused");
    expect([...banner.querySelectorAll("button:not(.swipe-away-key)")].map((b) => b.textContent)).toEqual(["Reconnect dave@example.test", "View Paused Actions", "Open Gmail"]);
    expect(said(REAUTH_LINE)).toBeNull();
    expect(document.body.textContent).not.toMatch(/all caught up/i);
    fireEvent.click(within(banner).getByText(/^Reconnect /));
    expect(onOpenConnections).toHaveBeenCalled();
  });

  it("acknowledging compacts it to a strip that stays, and the ledger remembers across a remount", async () => {
    const r = rig({ routes: statusRoute(lostAccount()) });
    const first = mount(r);
    const banner = await screen.findByRole("alert");
    fireEvent.click(banner);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveClass("conn-strip"));
    first.unmount();
    mount(rig({ routes: statusRoute(lostAccount()) }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveClass("conn-strip"));
    expect(screen.getByRole("alert")).toHaveTextContent("Gmail Needs Reconnecting");
  });

  it("an outage is NOT a reconnect: no banner, no Reconnect, only the quiet note that JARVIS keeps retrying", async () => {
    const transient = { ...deriveStatus({ email: DAVE, refresh: { thrown: true }, read: null, lastSyncAt: null, now: new Date() }), incident: null };
    const r = rig({ routes: statusRoute(transient) });
    mount(r);
    await waitFor(() => expect(screen.getByText(/Service Unavailable/)).toBeInTheDocument());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(RECONNECT)).toBeNull();
    expect(said(REAUTH_LINE)).toBeNull();
  });

  it("a trouble that has lasted gets the loud banner but never the reconnect", async () => {
    const lasting = { ...deriveStatus({ email: DAVE, refresh: { thrown: true }, read: null, lastSyncAt: null, now: new Date() }), incident: { id: "JC-AAAA1111", kind: "degraded", openedAt: "2026-10-06T09:00:00.000Z", cause: "failures" }, paused: { replies: 0, other: 0 } };
    mount(rig({ routes: statusRoute(lasting) }));
    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent("Gmail Isn't Updating");
    expect(within(banner).queryByText(/^Reconnect /)).toBeNull();
  });

  it("the banner is amber (Banner color: Dave ruled AMBER, 2026-10-12), and View Paused Actions opens the paused replies list", async () => {
    const draft = { ...emptyFields(), id: "d-1", account_id: "acct-dave", account: DAVE, to_addresses: ["coach@example.test"], subject: "Re: Roster", body_text: "Tuesday works.", send_state: "draft", saved_at: NOW.toISOString(), revision: 3, updated_at: NOW.toISOString(), sent_action_id: null, provider_message_id: null, action_state: null, action_verb: null, outbox_state: null, error_code: null, provider_ack: null, paused_reason: "PROVIDER_AUTH", is_reply: true };
    const r = rig({ routes: statusRoute(lostAccount()), rpc: { paused_sends: () => ({ count: 1, replies: 1, drafts: [draft] }) } });
    mount(r);
    const banner = await screen.findByRole("alert");
    fireEvent.click(within(banner).getByText(PAUSED_LABEL));
    await waitFor(() => expect(screen.getAllByText(PAUSED_TITLE).length).toBeGreaterThan(0));
    await waitFor(() => expect(document.querySelector('[data-paused="d-1"]')).toBeTruthy());
  });

  it("with nothing paused there is no View Paused Actions: a button to an empty list is not offered", async () => {
    const r = rig({ routes: statusRoute(lostAccount({ paused: { replies: 0, other: 0 } })), rpc: { paused_sends: () => ({ count: 0, replies: 0, drafts: [] }) } });
    mount(r);
    const banner = await screen.findByRole("alert");
    await waitFor(() => expect(r.calls.some((c) => c.fn === "paused_sends")).toBe(true));
    expect(within(banner).queryByText(PAUSED_LABEL)).toBeNull();
    expect([...banner.querySelectorAll("button:not(.swipe-away-key)")].map((b) => b.textContent)).toEqual(["Reconnect dave@example.test", "Open Gmail"]);
  });

  it("a send whose outcome is unknown is its own headline, A Send Needs Checking, and Check Send opens its Check Again screen", async () => {
    const unknown = { ...emptyFields(), id: "d-9", account_id: "acct-dave", account: DAVE, to_addresses: ["coach@example.test"], subject: "Re: Bus", body_text: "7.", send_state: "unknown", saved_at: NOW.toISOString(), revision: 2, updated_at: NOW.toISOString(), sent_action_id: "act-9", provider_message_id: null, action_state: "outcome_unknown", action_verb: null, outbox_state: "outcome_unknown", error_code: null, provider_ack: null };
    const r = rig({ rpc: { draft_list: () => ({ drafts: [], sent: [unknown] }) } });
    mount(r);
    const note = await waitFor(() => { const n = document.querySelector('[data-headline="send"]') as HTMLElement; expect(n).toBeTruthy(); return n; });
    expect(note).toHaveTextContent(SEND_NEEDS_CHECKING);
    expect(note.querySelector(".alert-words")).toHaveTextContent(SEND_NEEDS_CHECKING);
    fireEvent.click(within(note).getByRole("button", { name: CHECK_SEND }));
    expect(await screen.findAllByText(UNKNOWN_TITLE)).not.toHaveLength(0);
  });

  it("a confirmed loss outranks an unknown send: the banner speaks for it, and the send still says so (different states)", async () => {
    const unknown = { ...emptyFields(), id: "d-9", account_id: "acct-dave", account: DAVE, to_addresses: [], subject: "Re: Bus", body_text: "", send_state: "unknown", saved_at: NOW.toISOString(), revision: 2, updated_at: NOW.toISOString(), sent_action_id: "act-9", provider_message_id: null, action_state: null, action_verb: null, outbox_state: null, error_code: null, provider_ack: null };
    const r = rig({ accounts: [account({ state: "reauth" })], rpc: { draft_list: () => ({ drafts: [], sent: [unknown] }) } });
    mount(r);
    await waitFor(() => expect(said(REAUTH_LINE)).toBeInTheDocument());
    // Precedence: authorization first, so the headline is the reconnect line, not the send.
    expect(document.querySelector('[data-headline="auth"]')).toBeTruthy();
    expect(document.querySelector('[data-headline="send"]')).toBeNull();
  });

  it("recovery: the banner goes, Access Restored shows by itself, and Mail Up to Date is a separate note after a later sync", async () => {
    const first = mount(rig({ routes: statusRoute(lostAccount()) }));
    await screen.findByRole("alert");
    first.unmount();
    const healthy = (sync: string | null) => ({ ...deriveStatus({ email: DAVE, refresh: { ok: true, scope: "gmail.send" }, read: { ok: true, status: 200, emailAddress: DAVE }, lastSyncAt: sync, now: new Date() }), incident: null });
    // The announcer lives in AppShell; here the ledger is advanced the way it does.
    const { planAnnouncements, readLedger, writeLedger } = await import("../connections/incidentLedger");
    writeLedger(planAnnouncements(readLedger(USER), [lostAccount() as never], new Date()).ledger);
    const h = healthy(null);
    writeLedger(planAnnouncements(readLedger(USER), [h], new Date()).ledger);
    mount(rig({ routes: statusRoute(h) }));
    await waitFor(() => expect(said(/Access Restored/)).toBeInTheDocument());
    expect(said(/Mail Up to Date/)).toBeNull();
    expect(screen.queryByText("Gmail Needs Reconnecting")).toBeNull();
  });

  it("the accounts screen says each state and what a disconnect keeps; a disconnected mailbox is off the page", async () => {
    const r = rig({ accounts: [accounts[0]!, account({ id: "acct-work", address: WORK, state: "disconnected", cached: 1 })] });
    mount(r);
    await waitFor(() => expect(subjects()).toEqual(["m3", "m1", "m0"]));
    expect(document.querySelector(".email-fresh")).toHaveTextContent(/^Last Checked\s?\d{1,2}:\d{2} (AM|PM)$/);
    fireEvent.click(document.querySelector(".email-fresh") as HTMLElement);
    await waitFor(() => expect(screen.getAllByText("Accounts").length).toBeGreaterThan(0));
    expect(screen.getByText(STATE_WORD.disconnected)).toBeInTheDocument();
    expect(screen.getByText(RETENTION_NOTE)).toBeInTheDocument();
  });

  it("a filter with nothing under it says so and offers All; one account failing to refresh is a line, not a blank", async () => {
    const r = rig({ routes: (path, body) => path.endsWith("/api/email/sync") && body.email === WORK ? { status: 503, body: { code: "UNAVAILABLE", safe_message: "Couldn't reach Gmail." } } : undefined });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    expect(said(/^Didn't Refresh · work@example.test/)).toBeInTheDocument();
    const m0 = screen.getAllByRole("button").filter((b) => b.className.includes("mrow"))[3]!;
    fireEvent.click(m0);
    await waitFor(() => expect(screen.getByText("Subject m0", { selector: ".email-subject" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByText("File Under"));
    fireEvent.click(screen.getByText("Sport"));
    fireEvent.click(screen.getByText("Email", { selector: ".msg-sheet-bar .nav-back .back-pill-t" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Sport/ })).toHaveTextContent("Sport 1"));
    fireEvent.click(screen.getByRole("button", { name: /^Sport/ }));
    expect(subjects()).toEqual(["m0"]);
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    expect(subjects().length).toBe(4);
    expect(within(document.body).queryByText(EMPTY_FILTER.title)).toBeNull();
  });
});

// NO MAILBOX, NO BUTTONS THAT NEED ONE (the tap sweep, 2026-10-04, Dave: no dead
// buttons). With no client (the not-set-up state) Search and Refresh did nothing
// when tapped: the screen only ever showed the not-set-up card. They are not
// offered there, and are with a client.
describe("EmailFlow header with no mailbox client", () => {
  it("offers Search and Refresh when there is a client", async () => {
    const r = rig();
    render(<EmailFlow client={r.client} token="jwt" userId={USER} categories={categories} now={() => NOW} onOpenConnections={() => {}} />);
    expect(await screen.findByRole("button", { name: "Search" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
  });

  it("offers neither when there is none, and still offers the way to Connections", async () => {
    render(<EmailFlow client={null} token="jwt" userId={USER} categories={categories} now={() => NOW} onOpenConnections={() => {}} />);
    expect(await screen.findByText(/Open Connections/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Search" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh" })).not.toBeInTheDocument();
  });
});


// CATCHING UP IS NOT CURRENT (Email v1 spec 2026-10-08, 8.1, 8.3, 3.1; AC39). While a mailbox is still listing its 90-day
// window the header says Catching Up on Mail, one line, never a time and never an empty-inbox claim; the open screen keeps
// the crawl moving (one call after the other, no timer, capped, stopped by a failure, by no progress, or by closing); once
// current, the header is the checked time.
describe("the coverage crawl, as the inbox shows it", () => {
  const syncs = (r: Rig, email = DAVE) => r.posts.filter((p) => p.path.endsWith("/api/email/sync") && p.body.email === email).length;
  /** A mailbox whose crawl finishes on the nth sync call: email_accounts follows what the server would say. */
  const crawling = (doneOn: number, o: { rows?: InboxRow[]; synced?: number; fail?: (n: number) => { status: number; body: unknown } | undefined } = {}) => {
    let n = 0;
    let state: "catching_up" | "current" = "catching_up";
    return rig({
      rows: o.rows ?? [],
      accounts: [account({})],
      rpc: { email_accounts: () => [account({ sync_state: state, last_sync_at: state === "current" ? "2026-10-03T14:58:00Z" : null, verified_through_at: state === "current" ? "2026-10-03T14:58:00Z" : null })] },
      routes: (path) => {
        if (!path.endsWith("/api/email/sync")) return undefined;
        n++;
        const failed = o.fail?.(n);
        if (failed) return failed;
        if (n >= doneOn) state = "current";
        return { status: 200, body: { ok: true, synced: o.synced ?? 50, removed: 0, next_page: null, complete: false, resynced: false, coverage_complete: n >= doneOn, sync_state: state } };
      },
    });
  };
  const settle = (ms = 40) => act(() => new Promise<void>((res) => setTimeout(res, ms)));
  /** Every request takes a moment, as a real one does. */
  const slowFetch = (ms: number) => { const inner = globalThis.fetch; vi.stubGlobal("fetch", async (...a: Parameters<typeof fetch>) => { await new Promise((res) => setTimeout(res, ms)); return inner(...a); }); };

  it("says Catching Up on Mail as the one status line, and never claims an empty inbox or the end of the list", async () => {
    const r = crawling(99, { synced: 0 });
    slowFetch(5);
    mount(r);
    await waitFor(() => expect(document.querySelector(".email-fresh")).toHaveTextContent(/^Catching Up on Mail$/));
    await waitFor(() => expect(r.calls.some((c) => c.fn === "email_inbox")).toBe(true));
    const facts = [...document.querySelectorAll(".email-fresh .facts > .fact")].map((f) => f.textContent);
    expect(facts).toEqual(["Catching Up on Mail"]);
    expect(document.querySelectorAll(".email-fresh .facts").length).toBe(1);
    expect(document.querySelector(".email-fresh")!.textContent).not.toMatch(/\d:\d{2}|Checked|Not Synced|\u00B7/);
    // Nothing cached yet is still loading, not "Nothing in Your Inbox".
    expect(screen.queryByText(EMPTY_INBOX.title)).toBeNull();
    expect(document.querySelector(".skel-row")).not.toBeNull();
    expect(screen.queryByText("That's everything.")).toBeNull();
  });

  it("with mail already cached, the list's floor says what's loaded so far, never That's everything.", async () => {
    const r = crawling(99, { rows, synced: 0 });
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    expect(document.querySelector(".email-fresh")).toHaveTextContent(/^Catching Up on Mail/);
    expect(screen.queryByText("That's everything.")).toBeNull();
    expect(screen.getByText("Showing what's loaded so far.")).toBeInTheDocument();
  });

  it("keeps the crawl moving while open, then says Checked and the time once the mailbox is current, and stops calling", async () => {
    const r = crawling(3, { rows });
    mount(r);
    await waitFor(() => expect(document.querySelector(".email-fresh")).toHaveTextContent(/^Last Checked\s?\d{1,2}:\d{2} (AM|PM)$/));
    const fresh = [...document.querySelectorAll(".email-fresh .facts > .fact")];
    expect(fresh.map((f) => f.textContent)).toEqual(["Last Checked", expect.stringMatching(/^\d{1,2}:\d{2}\s(AM|PM)$/)]); // \s: the clock is bound to its AM or PM (issue 106 V1)
    expect(fresh[1]).toHaveClass("date");
    // The open's sync, then two more, one after the other; each crawl call reads the cache's first page again, after the one read before any of them.
    expect(syncs(r)).toBe(3);
    await waitFor(() => expect(r.calls.filter((c) => c.fn === "email_inbox").length).toBe(4));
    await settle();
    expect(syncs(r)).toBe(3);
    expect(screen.getByText("That's everything.")).toBeInTheDocument();
  });

  it("a failure stops the crawl and says so on its line: no retrying without the person; a pull starts it again", async () => {
    const r = crawling(99, { fail: (n) => (n === 2 ? { status: 503, body: { code: "UNAVAILABLE", safe_message: "Couldn't reach Gmail." } } : undefined) });
    mount(r);
    await waitFor(() => expect(syncs(r)).toBe(2));
    await waitFor(() => expect(said(/^Didn't Refresh · dave@example.test/)).toBeInTheDocument());
    await settle();
    expect(syncs(r)).toBe(2);
    expect(document.querySelector(".email-fresh")).toHaveTextContent(/^Catching Up on Mail/);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(syncs(r)).toBeGreaterThan(3));
  });

  it("a mailbox that makes no progress twice running waits for the next open", async () => {
    const r = crawling(99, { synced: 0 });
    mount(r);
    await waitFor(() => expect(syncs(r)).toBe(1 + CRAWL_MAX_IDLE));
    await settle();
    expect(syncs(r)).toBe(1 + CRAWL_MAX_IDLE);
  });

  it("is capped per open, however long the crawl", async () => {
    const r = crawling(10_000);
    mount(r);
    await waitFor(() => expect(syncs(r)).toBe(1 + CRAWL_MAX_ROUNDS), { timeout: 5000 });
    await settle(80);
    expect(syncs(r)).toBe(1 + CRAWL_MAX_ROUNDS);
  });

  it("stops when the screen closes", async () => {
    const r = crawling(10_000);
    slowFetch(15);
    const ui = mount(r);
    await waitFor(() => expect(syncs(r)).toBeGreaterThanOrEqual(2));
    ui.unmount();
    const at = syncs(r);
    await new Promise((res) => setTimeout(res, 120));
    expect(syncs(r)).toBeLessThanOrEqual(at + 1);
  });

  it("a server without coverage (no coverage_complete in its answer) is never looped on", async () => {
    const r = rig();
    mount(r);
    await waitFor(() => expect(subjects().length).toBe(4));
    await settle();
    expect(r.posts.filter((p) => p.path.endsWith("/api/email/sync")).length).toBe(2);
  });
});
