// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { ByFreedom, ChooseRows, DecisionFirst, DraftPreview, EXCERPT_MAX, HOLD_CHECKS_MS, HoldCard, NextAction, QuotedEvidence, TargetLine, excerpt } from "./picks";
import { parkDraft, parkedDraft } from "../chat/parkedDraft";

// Each test holds one of Dave's final picks (edition quiet-5, 2026-12-18) to its own words.
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("the AI-core picks", () => {
  it("c At the composer: one target line that opens the scope", () => {
    render(<TargetLine target="HAiGEN · Your Space" scope={["Your Words · Sent to the AI to Answer"]} />);
    expect(screen.queryByText("Your Words · Sent to the AI to Answer")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /HAiGEN · Your Space/ }));
    expect(screen.getByText("Your Words · Sent to the AI to Answer")).toBeTruthy();
  });

  it("d Labeled rows: up to 3 rows with a full name and workspace; a fourth is one tap away", () => {
    const pick = vi.fn();
    const rows = ["Maya Chen", "Maya Ortiz", "Maya Patel", "Maya Stone"].map((n, i) => ({ id: "p" + i, label: n, sub: "Work" }));
    render(<ChooseRows rows={rows} onPick={pick} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByText("Work")).toHaveLength(3);
    fireEvent.click(screen.getByText("Show 1 More"));
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    fireEvent.click(screen.getByText("Maya Ortiz"));
    expect(pick).toHaveBeenCalledWith("p1");
  });

  it("e Next action: one current step and a count, the full sequence on expand", () => {
    const steps = ["Move Tuesday's session", "Tell Henry", "Add a follow-up"];
    render(<NextAction steps={steps} label={(s) => s} render={(s) => <div key={s} data-testid="card">{s}</div>} />);
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    expect(screen.getAllByTestId("card")).toHaveLength(1);
    fireEvent.click(screen.getByText("See All Steps"));
    expect(screen.getAllByTestId("card")).toHaveLength(3);
  });

  it("f Draft preview: the words and one Resume; nothing sends", () => {
    const resume = vi.fn();
    render(<DraftPreview text={"line one\nline two\nline three"} onResume={resume} onDiscard={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(resume).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /send/i })).toBeNull();
  });

  it("f the parked draft belongs to one person and is cleared by an empty box", () => {
    parkDraft("u1", "Call Henry about");
    expect(parkedDraft("u1")).toBe("Call Henry about");
    expect(parkedDraft("u2")).toBeNull();
    parkDraft("u1", "");
    expect(parkedDraft("u1")).toBeNull();
    parkDraft("u1", "old", Date.now() - 25 * 3600e3);
    expect(parkedDraft("u1")).toBeNull();
  });

  it("g Quoted evidence: one excerpt of up to 64 characters and one source link", () => {
    const long = "The invoice for the Calder onboarding is attached and Net 15 starts Monday after the call";
    expect(excerpt(long).length).toBeLessThanOrEqual(EXCERPT_MAX);
    const open = vi.fn();
    render(<QuotedEvidence quote={long} source="Open Email" onOpen={open} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Open Email" }));
    expect(open).toHaveBeenCalledOnce();
  });

  it("h By freedom: Free first, then Ask me and Never; each opens to its account and actions", () => {
    render(<ByFreedom rows={[
      { key: "a", freedom: "never", account: "HAiGEN", action: "Search Email" },
      { key: "b", freedom: "ask", account: "Always the approval card", action: "Delete Anything" },
      { key: "c", freedom: "free", account: "HAiGEN", action: "Read Schedule" },
    ]} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["You’re Free1", "Ask Me1", "Never1"]);
    expect(screen.getByText("Read Schedule")).toBeTruthy();
    fireEvent.click(screen.getByText("Ask Me"));
    expect(screen.getByText("Always the approval card")).toBeTruthy();
    expect(screen.getByText("Delete Anything")).toBeTruthy();
  });

  it("i Hold card: checks at 30 seconds and 5 minutes, then stops; it never resends", async () => {
    vi.useFakeTimers();
    const since = Date.now();
    const check = vi.fn().mockResolvedValue("unknown");
    render(<HoldCard what="Move Task · Call Henry" since={since} check={check} clock={(ms) => String(ms - since)} />);
    expect(screen.getByText("On Hold · Not Confirmed")).toBeTruthy();
    expect(screen.getByText(/Next Check 30000/)).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(HOLD_CHECKS_MS[0]); });
    expect(check).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Next Check 300000/)).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(HOLD_CHECKS_MS[1]); });
    expect(check).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(3_600_000); });
    expect(check).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Still Not Confirmed/)).toBeTruthy();
  });

  it("j Decision first: the open decision above at most 3 changes", () => {
    const changes = [1, 2, 3, 4].map((n) => ({ key: String(n), text: "Change " + n, when: "9:0" + n + " AM" }));
    const { container } = render(<DecisionFirst decision={<div>Approve the Calder invoice</div>} changes={changes} />);
    const text = container.textContent ?? "";
    expect(text.indexOf("Approve the Calder invoice")).toBeLessThan(text.indexOf("Change 1"));
    expect(screen.queryByText("Change 4")).toBeNull();
  });
});
