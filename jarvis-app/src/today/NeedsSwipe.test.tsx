// @vitest-environment jsdom
// NEEDS YOU, A SWIPE RIGHT ON THE TWO LINES THAT HAVE A SAFE FINISH (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all
// items that make sense."). His own task is ticked off and a thing he is waiting on is marked Handled: each is the first button on the sheet the
// line's tap opens, and each has its Undo. A question from an assistant, a flag and everything else that asks stays a tap on its own card.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Store, InMemoryAdapter } from "@core";
import { WaitingService } from "../substrate/waiting/WaitingService";
import type { TaskItem } from "../tasks/TasksService";
import { todayISO } from "../tasks/grouping";
import { addDays } from "../schedule/calendar";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

const h = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) chain[m] = () => chain;
  const q = { list: [] as unknown[] };
  (chain as { then: unknown }).then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: q.list }).then(ok);
  return { chain, q, rpc: {} as Record<string, unknown> };
});
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: () => h.chain, rpc: async (name: string) => (name in h.rpc ? { data: h.rpc[name], error: null } : { data: null, error: { message: "missing" } }) } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => null }));
vi.mock("../shared/webPush", () => ({ currentStatus: async () => "on", enableWebPush: vi.fn() }));
vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<object>()), questionSeen: async () => ({ ok: true, value: {} }), roomState: async () => ({ ok: true, value: { at: "", seats: [], flags: [], watchdog: { last_tick_at: null, overdue: false } } }) }));
vi.mock("../email/MailJobs", () => ({ default: () => null }));
vi.mock("../intake/ownerSide", async (orig) => ({ ...(await orig<object>()), intakeDigest: async () => ({ ok: true, value: { raised: [], sections: [], grants: [] } }) }));

import { Needs } from "./Remodel";
import { forgetRechecks } from "../email/followUpRead";

const TODAY = todayISO();
const task = (id: string, text: string, due: string): TaskItem => ({ id, data: { text, done: false, due, category: "" } } as unknown as TaskItem);
const swipe = (el: Element, dx: number) => {
  fireEvent.touchStart(el, { touches: [{ clientX: 120, clientY: 120 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: 120 + dx, clientY: 120 }] });
  fireEvent.touchEnd(el);
};
const shell = (name: string) => screen.getByText(name).closest(".swipe-row") as HTMLElement | null;

let seen: ToastState[] = [];
let stop: () => void = () => {};
beforeEach(() => { h.q.list = []; h.rpc = { email_accounts: [], threads_latest: {} }; forgetRechecks(); localStorage.clear(); resetToasts(); seen = []; stop = subscribeToast((t) => { if (t) seen.push(t); }); });
afterEach(() => { stop(); cleanup(); });

describe("a task line on Needs You", () => {
  it("swipes right to Done through the caller's own tick, and a tap still opens it", async () => {
    const finish = vi.fn(), open = vi.fn();
    render(<Needs limit={8} tasks={[task("t1", "File the Permit", addDays(TODAY, -2)), task("t2", "Call the Bank", TODAY)]} open={open} finish={finish} owner="user-1" hub={() => {}} more={() => {}} today={TODAY} />);
    await screen.findByText("File the Permit");
    const line = shell("File the Permit")!;
    expect(line.parentElement!.querySelector(".task-done-rail")).toHaveTextContent("Done");
    expect(line.parentElement!.querySelector(".task-del, .task-verb"), "nothing behind a pull to the left").toBeNull();
    swipe(line, 70);
    expect(finish.mock.calls).toEqual([["t1"]]);
    swipe(shell("Call the Bank")!, 20);
    swipe(shell("Call the Bank")!, -90);
    expect(finish).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Call the Bank"));
    expect(open).toHaveBeenCalledWith("t2");
  });

  it("with no tick handed in, the line is the plain line it was", async () => {
    render(<Needs limit={8} tasks={[task("t1", "File the Permit", TODAY)]} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} today={TODAY} />);
    await screen.findByText("File the Permit");
    expect(document.querySelector(".task-swipe")).toBeNull();
  });
});

describe("a thing he is waiting on, on Needs You", () => {
  it("swipes right to Handled: his word settles it, the line goes, and Undo reopens it", async () => {
    const waiting = new WaitingService(new Store(new InMemoryAdapter()), "user-1");
    const id = await waiting.create({ title: "The Signed Lease", waitingFor: "the signed lease", counterpartyDisplay: "Dana Park", status: "open", startedAt: new Date(Date.now() - 5 * 86_400_000).toISOString(), followUpOn: TODAY });
    const openWaiting = vi.fn();
    render(<Needs limit={8} tasks={[]} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} waiting={waiting} today={TODAY} openWaiting={openWaiting} />);
    await screen.findByText("The Signed Lease");
    const line = shell("The Signed Lease")!;
    expect(line.parentElement!.querySelector(".task-done-rail")).toHaveTextContent("Handled");
    fireEvent.click(screen.getByText("The Signed Lease"));
    expect(openWaiting, "the tap is still the sheet, which leads with Mark Handled").toHaveBeenCalledWith(id);
    swipe(line, 70);
    await waitFor(async () => expect((await waiting.get(id))!.data.status).toBe("resolved"));
    expect((await waiting.get(id))!.data.evidence?.kind).toBe("word");
    await waitFor(() => expect(screen.queryByText("The Signed Lease")).not.toBeInTheDocument());
    await waitFor(() => expect(seen[seen.length - 1]?.message).toBe("Marked Handled"));
    expect(seen[seen.length - 1]!.actionLabel).toBe("Undo");
    await seen[seen.length - 1]!.onAction!();
    expect((await waiting.get(id))!.data.status).toBe("open");
    expect(await screen.findByText("The Signed Lease")).toBeInTheDocument();
  });
});

describe("what asks is never a swipe", () => {
  it("an assistant's question stays a plain line: a tap on its own card, nothing behind a gesture", async () => {
    h.q.list = [{ id: "q1", work_item_id: null, asked_by: "Dot", decision_maker: "Dave", question: "Send the Invoice Now or Friday?", alternatives: [], recommendation: null, delay_cost: null,
      deadline: new Date(Date.now() + 3_600_000).toISOString(), fallback: null, blocked_work: ["w1"], status: "queued", answer_key: null }];
    render(<Needs limit={8} tasks={[task("t1", "File the Permit", TODAY)]} open={() => {}} finish={() => {}} owner="user-1" hub={() => {}} more={() => {}} today={TODAY} />);
    await screen.findByText("Send the Invoice Now or Friday?");
    expect(shell("Send the Invoice Now or Friday?")).toBeNull();
    expect(shell("File the Permit")).not.toBeNull();
  });
});
