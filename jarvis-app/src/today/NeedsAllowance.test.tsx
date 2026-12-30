// @vitest-environment jsdom
// THE ALLOWANCE, SPENT (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "When the allowance is spent: connected work pauses, one Needs
// You line with three named doors (add more, connect your own AI plan, or wait until the reset date), no automatic charge, work already done
// stands, and Take your data works in every payment state."). Two of the three doors are true of this app and are held here; the third names a
// reset date that does not exist (nothing resets), so it is held here as NOT drawn until one does.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";

const h = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) chain[m] = () => chain;
  (chain as { then: unknown }).then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: [] }).then(ok);
  return { chain, budget: null as unknown, asked: 0, token: "jwt-live" as string | undefined };
});
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: () => h.chain } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => (h.token ? { access_token: h.token } : null) }));
vi.mock("../shared/webPush", () => ({ currentStatus: async () => "on", enableWebPush: async () => "on" }));
vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<object>()), roomState: async () => ({ ok: true, value: { at: "", seats: [], flags: [], watchdog: { last_tick_at: null, overdue: false } } }) }));
vi.mock("../email/MailJobs", () => ({ default: () => null }));
vi.mock("../intake/ownerSide", async (orig) => ({ ...(await orig<object>()), intakeDigest: async () => ({ ok: false, code: "UNAVAILABLE" }) }));

import { Needs } from "./Remodel";
import { SettingsDoorsContext } from "../more/doors";
import { SPENT, WHEN_IT_RUNS_OUT, allowanceSpent, forgetAllowance } from "../ai/allowance";
import { clearBudgetBlock, noteBudgetRefusal } from "../ai/budgetBlock";
import { AIBudgetError, type BudgetStatus } from "../ai/aiBudget";

const BUDGET: BudgetStatus = { limitMicrousd: 5_000_000, spentMicrousd: 5_000_000, heldMicrousd: 0, remainingMicrousd: 0, period: "since_activation", periodStart: "2026-09-29T12:00:00Z", version: 3, paused: false };
const doors = { onSubscription: vi.fn(), onAssistants: vi.fn() };
const draw = () => render(<SettingsDoorsContext.Provider value={doors}><Needs limit={5} tasks={[]} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} /></SettingsDoorsContext.Provider>);

beforeEach(() => {
  h.budget = BUDGET; h.asked = 0; h.token = "jwt-live";
  doors.onSubscription.mockReset(); doors.onAssistants.mockReset();
  forgetAllowance(); clearBudgetBlock();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes("/api/ai-usage")) { h.asked++; return new Response(JSON.stringify({ count: 0, calls: [], tokens: [], budget: h.budget }), { status: 200 }); }
    return new Response("{}", { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("what counts as spent", () => {
  it("a limit above zero with nothing left, or a pause; never his own zero, and never a balance nobody read", () => {
    expect(allowanceSpent(BUDGET)).toBe(true);
    expect(allowanceSpent({ ...BUDGET, remainingMicrousd: 1_000_000, paused: true })).toBe(true);
    expect(allowanceSpent({ ...BUDGET, remainingMicrousd: 10_000 })).toBe(false);
    expect(allowanceSpent({ ...BUDGET, limitMicrousd: 0 })).toBe(false);
    expect(allowanceSpent(null)).toBe(false);
  });
});

describe("Needs You, when the allowance is spent", () => {
  it("draws ONE line, and says what paused", async () => {
    draw();
    const line = await screen.findByText(SPENT.title);
    expect(screen.getAllByText(SPENT.title)).toHaveLength(1);
    expect(line.closest(".hg-line")!.textContent).toContain(SPENT.why);
  });

  it("with allowance left, or no account to ask, nothing is said", async () => {
    h.budget = { ...BUDGET, spentMicrousd: 1_000_000, remainingMicrousd: 4_000_000 };
    draw();
    await waitFor(() => expect(h.asked).toBe(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(SPENT.title)).toBeNull();
    cleanup();
    h.token = undefined; h.budget = BUDGET; forgetAllowance();
    draw();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(SPENT.title)).toBeNull();
    expect(h.asked).toBe(1);
  });

  it("a tap names the doors that are true, then what does and does not happen, and promises no reset date", async () => {
    draw();
    fireEvent.click(await screen.findByText(SPENT.title));
    const sheet = within(document.querySelector<HTMLElement>(".sheet-scrim")!);
    expect(sheet.getByText("Add More")).toBeTruthy();
    expect(sheet.getByText("Connect Your Own AI Plan")).toBeTruthy();
    for (const l of WHEN_IT_RUNS_OUT) expect(sheet.getByText(l.label)).toBeTruthy();
    expect(WHEN_IT_RUNS_OUT.map((l) => l.label)).toContain("Nothing Is Charged");
    const words = document.querySelector(".sheet-scrim")!.textContent ?? "";
    expect(words).not.toMatch(/reset|renew|token|credit/i);
    // The facts are not doors: only the two that lead somewhere can be tapped.
    expect(document.querySelectorAll(".sheet-scrim .row[role='button']")).toHaveLength(2);
  });

  it("Add More opens Your Subscription, where he raises his own limit, and buys nothing", async () => {
    draw();
    fireEvent.click(await screen.findByText(SPENT.title));
    fireEvent.click(screen.getByText("Add More"));
    expect(doors.onSubscription).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".sheet-scrim")).toBeNull();
    expect((fetch as unknown as { mock: { calls: [unknown, RequestInit | undefined][] } }).mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
  });

  it("Connect Your Own AI Plan opens his assistants", async () => {
    draw();
    fireEvent.click(await screen.findByText(SPENT.title));
    fireEvent.click(screen.getByText("Connect Your Own AI Plan"));
    expect(doors.onAssistants).toHaveBeenCalledTimes(1);
  });

  it("a refusal this session already met says it when the balance cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    noteBudgetRefusal(new AIBudgetError({ code: "AI_BUDGET_REACHED", limitMicrousd: 5_000_000 }));
    draw();
    expect(await screen.findByText(SPENT.title)).toBeTruthy();
    cleanup(); clearBudgetBlock(); forgetAllowance();
    // His own Off is not a spent allowance.
    noteBudgetRefusal(new AIBudgetError({ code: "AI_BUDGET_OFF", limitMicrousd: 0 }));
    draw();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(SPENT.title)).toBeNull();
  });

  it("two lists opened together ask the server once", async () => {
    draw(); draw();
    await screen.findAllByText(SPENT.title);
    expect(h.asked).toBe(1);
  });
});
