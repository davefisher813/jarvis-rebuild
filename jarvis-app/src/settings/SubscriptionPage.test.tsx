// @vitest-environment jsdom
// YOUR SUBSCRIPTION (the second of Settings' five, Dave's W18 ruling, adopted 26 December 2026). The spending limit's tests came here with the
// limit, from AIControlPage.test.tsx, unchanged in what they hold: the screen shows what the SERVER holds, saves with one explicit tap, and goes
// back to the server's number on any failure.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { subscribeToast } from "../shared/toast";
import SubscriptionPage, { WHEN_IT_RUNS_OUT } from "./SubscriptionPage";

afterEach(() => { vi.restoreAllMocks(); });

// THE SPENDING LIMIT (Dave, 2026-09-28). The screen shows what the SERVER
// holds, saves with one explicit tap, and goes back to the server's number on
// any failure. No write per keystroke, no hopeful local balance.
describe("Your Subscription: the AI allowance", () => {
  const BUDGET = { limitMicrousd: 5_000_000, spentMicrousd: 780_000, heldMicrousd: 0, remainingMicrousd: 4_220_000, period: "since_activation", periodStart: "2026-09-29T12:00:00Z", version: 3, paused: false };
  let patches: { limitMicrousd: number; expectedVersion: number }[] = [];
  let patchReply: () => Response = () => new Response("{}", { status: 500 });

  function stubApi(budget: typeof BUDGET | null = BUDGET) {
    patches = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") { patches.push(JSON.parse(String(init.body))); return patchReply(); }
      if (String(input).includes("/api/ai-usage")) return new Response(JSON.stringify({ count: 0, calls: [], tokens: [], budget }), { status: 200 });
      return new Response("{}", { status: 200 });
    }));
  }
  const mount = (own?: () => void) => render(<NotesProvider userId="u1" accessToken="tok"><SubscriptionPage onBack={() => {}} {...(own ? { onOwnAI: own } : {})} /></NotesProvider>);
  afterEach(() => { vi.unstubAllGlobals(); });

  it("shows the real remaining balance and when it started", async () => {
    stubApi();
    mount();
    expect(await screen.findByText("$4.22 Remaining of $5")).toBeInTheDocument();
    expect(screen.getByText(/^Since /)).toBeInTheDocument();
  });

  it("shows nothing when the server has no budget to report", async () => {
    stubApi(null);
    mount();
    await waitFor(() => expect(screen.getByText("When It Runs Out")).toBeInTheDocument());
    expect(screen.queryByText("Your AI Allowance")).toBeNull();
    expect(screen.queryByLabelText("Limit in dollars")).toBeNull();
  });

  it("names pending holds when there are any", async () => {
    stubApi({ ...BUDGET, heldMicrousd: 120_001 });
    mount();
    expect(await screen.findByText("$0.13 Held")).toBeInTheDocument();
  });

  it("Save is inert until the field differs, and typing writes nothing", async () => {
    stubApi();
    mount();
    const field = await screen.findByLabelText("Limit in dollars");
    const save = screen.getByText("Save Limit").closest(".row")!;
    expect(save.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(field, { target: { value: "8" } });
    fireEvent.change(field, { target: { value: "8.5" } });
    expect(patches).toEqual([]);
    expect(save.getAttribute("aria-disabled")).toBeNull();
  });

  it("one Save sends the exact micro-USD and the version the screen saw, then shows the server's answer", async () => {
    stubApi();
    patchReply = () => new Response(JSON.stringify({ budget: { ...BUDGET, limitMicrousd: 8_500_000, remainingMicrousd: 7_720_000, version: 4 } }), { status: 200 });
    mount();
    const field = await screen.findByLabelText("Limit in dollars");
    fireEvent.change(field, { target: { value: "8.50" } });
    fireEvent.click(screen.getByText("Save Limit").closest(".row")!);
    await waitFor(() => expect(screen.getByText("$7.72 Remaining of $8.50")).toBeInTheDocument());
    expect(patches).toEqual([{ limitMicrousd: 8_500_000, expectedVersion: 3 }]);
    expect((field as HTMLInputElement).value).toBe("8.50");
  });

  it("a failed save puts the field back to what is really in force", async () => {
    stubApi();
    patchReply = () => new Response(JSON.stringify({ error: "AI paused. The spending limit could not be checked.", code: "AI_BUDGET_UNAVAILABLE" }), { status: 503 });
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    mount();
    const field = (await screen.findByLabelText("Limit in dollars")) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "20" } });
    fireEvent.click(screen.getByText("Save Limit").closest(".row")!);
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    expect(field.value).toBe("5");
    expect(screen.getByText("$4.22 Remaining of $5")).toBeInTheDocument();
    stop();
  });

  it("a version conflict shows the limit that is really saved", async () => {
    stubApi();
    patchReply = () => new Response(JSON.stringify({ error: "Your limit changed somewhere else. Reload and try again.", code: "VERSION_CONFLICT", budget: { ...BUDGET, limitMicrousd: 6_000_000, remainingMicrousd: 5_220_000, version: 9 } }), { status: 409 });
    mount();
    const field = (await screen.findByLabelText("Limit in dollars")) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "20" } });
    fireEvent.click(screen.getByText("Save Limit").closest(".row")!);
    await waitFor(() => expect(field.value).toBe("6"));
  });

  it("says AI paused at the cap, and off at zero", async () => {
    stubApi({ ...BUDGET, spentMicrousd: 5_000_000, remainingMicrousd: 0 });
    const { unmount } = mount();
    expect(await screen.findByText("AI paused. You reached your $5 limit.")).toBeInTheDocument();
    unmount();
    stubApi({ ...BUDGET, limitMicrousd: 0, remainingMicrousd: 0 });
    mount();
    expect(await screen.findByText("AI is off. Your spending limit is $0.")).toBeInTheDocument();
  });

  it("refuses text it will not save", async () => {
    stubApi();
    mount();
    const field = await screen.findByLabelText("Limit in dollars");
    fireEvent.change(field, { target: { value: "5.999" } });
    expect(screen.getByText("Save Limit").closest(".row")!.getAttribute("aria-disabled")).toBe("true");
  });
});

// HIS RULED CARD, AS FAR AS IT IS TRUE TODAY (26 December 2026): what happens when it runs out, what does not change, and his own AI plan as his
// own act on the same page. No price and no reset date are drawn, because there is nothing to buy here and nothing resets by itself.
describe("Your Subscription: the card", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const BUDGET = { limitMicrousd: 5_000_000, spentMicrousd: 780_000, heldMicrousd: 0, remainingMicrousd: 4_220_000, period: "since_activation", periodStart: "2026-09-29T12:00:00Z", version: 3, paused: false };
  const stub = (budget: typeof BUDGET | null) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ count: 0, calls: [], tokens: [], budget }), { status: 200 })));

  it("says what happens when it runs out, in his four facts, and what does not change", async () => {
    stub(BUDGET);
    render(<NotesProvider userId="u1" accessToken="tok"><SubscriptionPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Your AI Allowance");
    expect(WHEN_IT_RUNS_OUT.map((l) => l.label)).toEqual(["Connected Work Pauses", "Nothing Is Charged", "Work Already Done Stands", "Take Your Data Still Works"]);
    for (const l of WHEN_IT_RUNS_OUT) expect(screen.getByText(l.label)).toBeInTheDocument();
    expect(screen.getByText("Every Feature Stays")).toBeInTheDocument();
    expect(screen.getByText("More Allowance Is More Use, Never More Features")).toBeInTheDocument();
  });

  it("never speaks of tokens or credits, and draws no price and no reset date it does not have", async () => {
    stub(BUDGET);
    const { container } = render(<NotesProvider userId="u1" accessToken="tok"><SubscriptionPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Your AI Allowance");
    const words = container.textContent ?? "";
    expect(words).not.toMatch(/token|credit/i);
    expect(words).not.toMatch(/reset|renew|per month|a month|monthly/i);
    expect(screen.getByText("Nothing Today")).toBeInTheDocument();
  });

  it("the head says it has run out once it has, and his own AI plan is his own tap on the same page", async () => {
    stub({ ...BUDGET, spentMicrousd: 5_000_000, remainingMicrousd: 0 });
    const own = vi.fn();
    render(<NotesProvider userId="u1" accessToken="tok"><SubscriptionPage onBack={() => {}} onOwnAI={own} /></NotesProvider>);
    expect(await screen.findByText("It Has Run Out")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Connect Your Own AI Plan"));
    expect(own).toHaveBeenCalledTimes(1);
  });
});
