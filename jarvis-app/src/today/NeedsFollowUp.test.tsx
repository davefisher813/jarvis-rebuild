// @vitest-environment jsdom
// 10/10 ITEM 13 (Astra): "Exactly one prompt for a genuinely unresolved deadline. ... Suppress duplicates across mail, tasks and Room. ...
// If coverage is stale, say Cannot verify instead of No reply." In Needs You, each thing he is waiting on gets at most one line, in the
// words of what a recheck of its mail found; what an assistant flagged about that same record is that line, not a second one.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { WaitingService } from "../substrate/waiting/WaitingService";
import type { WaitingItem } from "../substrate/waiting/types";
import { todayISO } from "../tasks/grouping";
import { addDays } from "../schedule/calendar";

const h = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) chain[m] = () => chain;
  (chain as { then: unknown }).then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: [] }).then(ok);
  return { chain, raised: [] as unknown[], rpc: {} as Record<string, unknown> };
});
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: () => h.chain, rpc: async (name: string) => (name in h.rpc ? { data: h.rpc[name], error: null } : { data: null, error: { message: "missing" } }) } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => null }));
vi.mock("../shared/webPush", () => ({ currentStatus: async () => "on", enableWebPush: vi.fn() }));
vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<object>()), roomState: async () => ({ ok: true, value: { at: "", seats: [], flags: [], watchdog: { last_tick_at: null, overdue: false } } }) }));
vi.mock("../email/MailJobs", () => ({ default: () => null }));
vi.mock("../intake/ownerSide", async (orig) => ({ ...(await orig<object>()), intakeDigest: async () => ({ ok: true, value: { raised: h.raised, sections: [], grants: [] } }) }));

import { Needs } from "./Remodel";
import { forgetRechecks } from "../email/followUpRead";

const TODAY = todayISO();
const W1 = "30000000-0000-4000-8000-000000000001", W2 = "30000000-0000-4000-8000-000000000002", W3 = "30000000-0000-4000-8000-000000000003";
const item = (id: string, over: Partial<WaitingItem["data"]> = {}): WaitingItem => ({ id, rev: "1", data: { title: "Reply on the Pledge", waitingFor: "a reply", counterpartyDisplay: "Dana Park", status: "open",
  startedAt: new Date(Date.now() - 7 * 86_400_000).toISOString(), followUpOn: TODAY, threadId: "t-" + id, account: "me@mine.org", ...over } } as unknown as WaitingItem);
const fresh = () => [{ id: "a1", address: "me@mine.org", state: "connected", last_sync_at: new Date().toISOString(), sync_state: "current" }];
const draw = (list: WaitingItem[], openWaiting = vi.fn(), limit = 5) => {
  render(<Needs limit={limit} tasks={[]} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} waiting={{ list: async () => list } as unknown as WaitingService} today={TODAY} openWaiting={openWaiting} />);
  return openWaiting;
};
const lines = () => [...document.querySelectorAll(".hg-line[data-follow]")].map((l) => l.textContent);

beforeEach(() => { h.raised = []; h.rpc = { email_accounts: fresh(), threads_latest: {} }; forgetRechecks(); });
afterEach(() => { cleanup(); });

describe("one line for one unresolved deadline", () => {
  it("due today, mail read a moment ago, nothing came: one line, and a tap opens the record", async () => {
    const open = draw([item(W1)]);
    await waitFor(() => expect(lines()).toEqual(["Reply on the PledgeFollow Up Today"]));
    expect(document.querySelector(".hg-line[data-follow] .fact")!.className).toBe("fact warn");
    fireEvent.click(screen.getByText("Reply on the Pledge"));
    expect(open).toHaveBeenCalledWith(W1);
  });

  it("an assistant flagged the same record: still one line, and the flag is not counted a second time", async () => {
    h.raised = [{ key: `waiting:${W1}`, rev: "1", by: "Dot", reason: "Waiting a week", at: "x" }];
    draw([item(W1)]);
    await waitFor(() => expect(lines()).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    expect(document.querySelectorAll(".hg-line")).toHaveLength(1);
  });

  it("a flag about a record with no line of its own still shows", async () => {
    h.raised = [{ key: `waiting:${W2}`, rev: "1", by: "Dot", reason: "Waiting three weeks", at: "x" }];
    draw([item(W1), item(W2, { followUpOn: addDays(TODAY, 5) })]);
    await waitFor(() => expect(lines()).toHaveLength(1));
    expect(await screen.findByText("Your Assistants Flagged 1 Thing")).toBeTruthy();
  });

  it("not due, settled, or due later: no line", async () => {
    draw([item(W1, { followUpOn: addDays(TODAY, 2) }), item(W2, { status: "resolved" }), item(W3, { followUpOn: undefined })]);
    await new Promise((r) => setTimeout(r, 40));
    expect(lines()).toEqual([]);
  });
});

describe("the line says what was found", () => {
  it("an answer came: the follow-up is off and he is asked", async () => {
    h.rpc.threads_latest = { ["t-" + W1]: { message_id: "m2", internal_date: new Date().toISOString(), from_address: "dana@donor.org", from_name: "Dana Park", subject: "Re: Pledge", account_id: "a1" } };
    h.rpc.thread_messages = [{ id: "m2", provider_id: "p", internal_date: new Date().toISOString(), snippet: "Approved. Letter attached.", deleted: false }];
    draw([item(W1, { followUpOn: addDays(TODAY, 3) })]);
    await waitFor(() => expect(lines()).toEqual(["Reply on the PledgeThey Replied"]));
  });

  it("only an out-of-office came: it is still a follow-up", async () => {
    h.rpc.threads_latest = { ["t-" + W1]: { message_id: "m2", internal_date: new Date().toISOString(), from_address: "dana@donor.org", from_name: "Dana Park", subject: "Automatic reply: Pledge", account_id: "a1", auto_reply: true } };
    draw([item(W1)]);
    await waitFor(() => expect(lines()).toEqual(["Reply on the PledgeFollow Up Today"]));
  });

  it("the mailbox is disconnected: cannot verify, and never a follow-up that implies nobody replied", async () => {
    h.rpc.email_accounts = [{ ...fresh()[0], state: "disconnected" }];
    draw([item(W1, { followUpOn: addDays(TODAY, -2) })]);
    await waitFor(() => expect(lines()).toEqual(["Reply on the PledgeCan’t Verify a Reply"]));
    expect(screen.queryByText(/Follow Up/)).toBeNull();
  });

  it("the mailbox was last read days ago and cannot be read now: cannot verify", async () => {
    h.rpc.email_accounts = [{ ...fresh()[0], last_sync_at: new Date(Date.now() - 3 * 86_400_000).toISOString() }];
    draw([item(W1)]);
    await waitFor(() => expect(lines()).toEqual(["Reply on the PledgeCan’t Verify a Reply"]));
  });

  // Changed with 10/10 item 18 (24 December 2026): follow-ups had their own cap of three. Needs You is one ranked queue now, with the
  // page's one limit, so what does not fit goes behind the door at that limit, whatever kind it is.
  it("late ones lead, and past the page's limit the rest go behind one door", async () => {
    draw([item(W1), item(W2, { title: "Signed Lease", followUpOn: addDays(TODAY, -3) }), item(W3, { title: "Invoice" }), item("30000000-0000-4000-8000-000000000004", { title: "Quote" })], vi.fn(), 3);
    await waitFor(() => expect(lines()).toHaveLength(3));
    expect(lines()[0]).toBe("Signed LeaseFollow Up Is Late");
    expect(document.querySelector(".hg-line[data-follow] .fact")!.className).toBe("fact red");
    expect(screen.getByText("All You’re Waiting On")).toBeTruthy();
  });
});
