// @vitest-environment jsdom
// SHELL-F-14 (2026-09-05): AI Control had no test file. The level applied to
// the session the instant it was tapped and the profile write behind it was
// unguarded, so a failed save left the running app at one level and the next
// launch at another, with nothing on screen having said a word. This is the
// setting that decides what JARVIS may do on its own, so a silent
// disagreement about it is the worst one in the app.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { ProfileService } from "../profile/ProfileService";
import { subscribeToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";
import { getAIControl, setAIControl } from "../ai/levelStore";
import { DEFAULT_AI_LEVEL } from "../ai/aiGate";
import AIControlPage from "./AIControlPage";

afterEach(() => { vi.restoreAllMocks(); setAIControl(undefined); });

describe("AIControlPage", () => {
  it("a level that could not be saved goes back, in this session too", async () => {
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    vi.spyOn(ProfileService.prototype, "save").mockRejectedValue(new Error("network"));
    render(<NotesProvider userId="u1"><AIControlPage onBack={() => {}} /></NotesProvider>);

    const row = screen.getByText("Everything").closest(".row")!;
    fireEvent.click(row);
    await waitFor(() => expect(seen).toContain(WRITE_FAILED_MESSAGE));

    expect(row.getAttribute("aria-checked")).toBe("false");
    expect(getAIControl().level).toBe(DEFAULT_AI_LEVEL);
    stop();
  });

  it("a level that saved stays put", async () => {
    vi.spyOn(ProfileService.prototype, "save").mockResolvedValue({} as never);
    render(<NotesProvider userId="u1"><AIControlPage onBack={() => {}} /></NotesProvider>);
    const row = screen.getByText("Everything").closest(".row")!;
    fireEvent.click(row);
    await waitFor(() => expect(row.getAttribute("aria-checked")).toBe("true"));
    expect(getAIControl().level).toBe("everything");
  });
});

// ONE AI SWITCH (Dave, 2026-09-29): off is the Off level, on returns to the
// level it was at, and the list below always agrees with it.
describe("AIControlPage on/off switch", () => {
  it("turns AI off, then back to the level it was at", async () => {
    vi.spyOn(ProfileService.prototype, "save").mockResolvedValue({} as never);
    render(<NotesProvider userId="u1"><AIControlPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(screen.getByText("Everything").closest(".row")!);
    await waitFor(() => expect(getAIControl().level).toBe("everything"));

    const sw = screen.getByRole("switch", { name: "AI on or off" });
    expect(sw.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sw);
    await waitFor(() => expect(getAIControl().level).toBe("off"));
    expect(screen.getByRole("switch", { name: "AI on or off" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("Off").closest(".row")!.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByRole("switch", { name: "AI on or off" }));
    await waitFor(() => expect(getAIControl().level).toBe("everything"));
  });

  it("a switch that could not be saved goes back", async () => {
    vi.spyOn(ProfileService.prototype, "save").mockRejectedValue(new Error("network"));
    render(<NotesProvider userId="u1"><AIControlPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(screen.getByRole("switch", { name: "AI on or off" }));
    await waitFor(() => expect(getAIControl().level).toBe(DEFAULT_AI_LEVEL));
    expect(screen.getByRole("switch", { name: "AI on or off" }).getAttribute("aria-checked")).toBe("true");
  });
});

// THE SPENDING LIMIT LEFT THIS PAGE (26 December 2026). Settings is a closed list of five by Dave's W18 ruling and AI Control is not one of them,
// so the amount his account may use stands on Your Subscription (settings/SubscriptionPage.test.tsx holds every line of it). What ran today stays.
describe("AIControlPage after the limit moved", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("draws what ran and no limit, even when the server reports one", async () => {
    const budget = { limitMicrousd: 5_000_000, spentMicrousd: 780_000, heldMicrousd: 0, remainingMicrousd: 4_220_000, period: "since_activation", periodStart: "2026-09-29T12:00:00Z", version: 3, paused: false };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ count: 0, calls: [], tokens: [], budget }), { status: 200 })));
    render(<NotesProvider userId="u1" accessToken="tok"><AIControlPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("AI Calls Today")).toBeInTheDocument());
    expect(screen.queryByLabelText("Limit in dollars")).toBeNull();
    expect(screen.queryByText(/Remaining of/)).toBeNull();
    expect(screen.queryByText("Keep the Mic Ready")).toBeNull();
  });
});
