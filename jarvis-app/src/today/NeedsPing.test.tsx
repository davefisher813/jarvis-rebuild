// @vitest-environment jsdom
// A TAPPED ALERT ABOUT TROUBLE OPENS NEEDS YOU AT THAT LINE (27 December 2026, line 27 of his list). The shell opens the page; this holds
// what the list does with the flag the alert named (push/pingOwed.ts): the line is gone to and marked, a flag past what the page draws
// opens its own sheet, a flag that is cleared is said in one line, and a read that failed says so with Try Again.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) chain[m] = () => chain;
  (chain as { then: unknown }).then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: [] }).then(ok);
  return { chain, flags: [] as unknown[], down: false, reads: 0 };
});
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: () => h.chain } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => null }));
vi.mock("../shared/webPush", () => ({ currentStatus: async () => "on", enableWebPush: vi.fn() }));
vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<object>()),
  roomState: async () => { h.reads++; return h.down ? { ok: false, code: "UNAVAILABLE" } : { ok: true, value: { at: "", seats: [], flags: h.flags, watchdog: { last_tick_at: null, overdue: false } } }; } }));
vi.mock("../email/MailJobs", () => ({ default: () => null }));
vi.mock("../intake/ownerSide", async (orig) => ({ ...(await orig<object>()), intakeDigest: async () => ({ ok: true, value: { raised: [], sections: [], grants: [] } }) }));

import { Needs } from "./Remodel";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";
import { clearOwedThing, oweThing, owedThing } from "../push/pingOwed";
import { PING_WORDS } from "../push/pingTarget";

const F1 = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1", F2 = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2", GONE = "dddddddd-dddd-4ddd-8ddd-ddddddddddd9";
const flag = (id: string, kind: string, over: Record<string, unknown> = {}) => ({ id, kind, subject: "c1/x", who: "Dot", work_title: "the bus booking", action: null, target: null,
  raised_at: new Date().toISOString(), acknowledged_at: null, ...over });
const draw = (limit = 5, countOnly = false) => render(<Needs limit={limit} tasks={[]} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} {...(countOnly ? { countOnly: true } : {})} />);
const marked = () => [...document.querySelectorAll(".chat-row-found")].map((e) => e.getAttribute("data-about"));

const toasts: ToastState[] = [];
let stop = () => {};
beforeEach(() => { h.flags = [flag(F1, "stalled"), flag(F2, "knock_no_answer")]; h.down = false; h.reads = 0; toasts.length = 0; clearOwedThing(); stop = subscribeToast((t) => { if (t) toasts.push(t); }); });
afterEach(() => { stop(); resetToasts(); cleanup(); clearOwedThing(); });

describe("trouble: Needs You, at that line", () => {
  it("opened from the alert: the flag's own line wears the mark, and only that line", async () => {
    oweThing({ kind: "trouble", id: F2 });
    draw();
    await waitFor(() => expect(marked()).toEqual([`flag:${F2}`]));
    expect(document.querySelector(".chat-row-found")?.textContent).toContain("Dot Could Not Be Woken");
    expect(document.querySelector(".chat-row-found")?.classList.contains("hg-line")).toBe(true);
    expect(owedThing()).toBeNull();
    expect(toasts).toEqual([]);
  });
  it("the page already open: the tap is heard, what needs a look is read once more, and the page goes to the line", async () => {
    h.flags = [flag(F1, "stalled")];
    draw();
    await screen.findByText("Dot Stopped Making Progress");
    const before = h.reads;
    h.flags = [flag(F1, "stalled"), flag(F2, "knock_no_answer")];
    act(() => oweThing({ kind: "trouble", id: F2 }));
    await waitFor(() => expect(marked()).toEqual([`flag:${F2}`]));
    expect(h.reads).toBe(before + 1);
  });
  it("a flag past what the page draws opens its own sheet, with what he can do about it", async () => {
    oweThing({ kind: "trouble", id: F2 });
    draw(1);
    const sheet = (await screen.findByText("Got It")).closest(".sheet-scrim")!;
    expect(sheet.textContent).toContain("Dot Could Not Be Woken");
    expect(sheet.textContent).toContain("Open Assistants");
    expect(marked()).toEqual([]);
  });
  it("cleared, seen already, or not his: the page is open and one line says so", async () => {
    for (const flags of [[flag(F1, "stalled")], [flag(F1, "stalled"), flag(F2, "knock_no_answer", { acknowledged_at: new Date().toISOString() })]]) {
      toasts.length = 0; h.flags = flags;
      oweThing({ kind: "trouble", id: flags.length === 1 ? GONE : F2 });
      const page = draw();
      await waitFor(() => expect(toasts.map((t) => t.message)).toEqual([PING_WORDS.gone.trouble]));
      expect(toasts[0]!.error).toBeFalsy();
      expect(screen.getByText("Dot Stopped Making Progress"), "the page, never a blank one").toBeTruthy();
      expect(marked()).toEqual([]);
      expect(owedThing()).toBeNull();
      page.unmount(); resetToasts();
    }
  });
  it("what needs a look cannot be read: one line says so with Try Again, and Try Again goes to the line", async () => {
    h.down = true;
    oweThing({ kind: "trouble", id: F1 });
    draw();
    await waitFor(() => expect(toasts.some((t) => t.message === PING_WORDS.unread.trouble)).toBe(true));
    const said = toasts.find((t) => t.message === PING_WORDS.unread.trouble)!;
    expect(said).toMatchObject({ error: true, actionLabel: "Try Again" });
    h.down = false;
    act(() => said.onAction!());
    await waitFor(() => expect(marked()).toEqual([`flag:${F1}`]));
  });
  it("the copy of the list that only counts, behind the conversation, never takes it; and a tap settles nothing", async () => {
    oweThing({ kind: "trouble", id: F1 });
    draw(5, true);
    await new Promise((r) => setTimeout(r, 30));
    expect(owedThing()).toMatchObject({ kind: "trouble", id: F1 });
    expect(toasts).toEqual([]);
  });
  it("a message or a question is not this page's to take", async () => {
    oweThing({ kind: "question", id: F1 });
    draw();
    await screen.findByText("Dot Stopped Making Progress");
    await new Promise((r) => setTimeout(r, 30));
    expect(owedThing()).toMatchObject({ kind: "question" });
    expect(marked()).toEqual([]);
  });
});
