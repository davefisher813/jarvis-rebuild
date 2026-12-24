// @vitest-environment jsdom
//
// REVOKE, ON THE DECISION'S OWN PAGE (10/10 item 16, 24 December 2026). Astra: "Support correction, forgetting ... revoke it and verify it
// drops out." A revoke is not a delete: the record and its reason are kept, it leaves the list every reader takes, it sits under its own
// head where it can be read and put back, and the day it starts is a row of its own.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useEffect } from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useDecisions } from "../data/NotesProvider";
import type { DecisionService } from "./DecisionService";
import DecisionsFlow from "./DecisionsFlow";

const showToast = vi.fn();
vi.mock("../shared/toast", () => ({ showToast: (...a: unknown[]) => showToast(...a), hideToast: () => {} }));
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

function Seed({ onReady }: { onReady: (s: DecisionService, id: string) => void }) {
  const svc = useDecisions();
  useEffect(() => { void svc.create({ decision: "Scan receipts and shred the paper", why: "the drawer is full" }).then((id) => onReady(svc, id!)); }, [svc, onReady]);
  return null;
}
const menu = async (label: string) => {
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "More" })); });
  await act(async () => { fireEvent.click(await screen.findByRole("button", { name: label })); });
};
const undo = (message: string) => showToast.mock.calls.map((c) => c[0] as { message: string; actionLabel?: string; onAction?: () => void }).filter((c) => c.message === message).at(-1)!;

beforeEach(() => { showToast.mockReset(); localStorage.clear(); });

describe("DecisionsFlow: Revoke It and Put It Back in Force", () => {
  it("revoked is kept, out of the list, under its own head, and comes back whole", async () => {
    let svc: DecisionService | null = null, id = "";
    const { container } = render(<NotesProvider userId="u-dec-revoke"><Seed onReady={(s, made) => { svc = s; id = made; }} /><DecisionsFlow onBack={() => {}} /></NotesProvider>);
    await waitFor(() => { expect(svc).toBeTruthy(); expect(id).toBeTruthy(); });
    const row = await waitFor(() => { const n = container.querySelector(".dec-name"); expect(n?.textContent).toContain("Scan Receipts"); return n!; }, { timeout: 4000 });
    // With nothing revoked the head is not drawn.
    expect(screen.queryByText("No Longer in Force")).toBeNull();
    await act(async () => { fireEvent.click(row); });

    await menu("Revoke It");
    await waitFor(async () => expect((await svc!.list()).map((r) => r.id)).not.toContain(id));
    const kept = (await svc!.get(id))!;
    expect(kept.data.revokedAt).toBeTruthy();
    expect(kept.data.why).toBe("the drawer is full");
    expect(await screen.findByText(/^You revoked this on .+, and it is kept here out of force\.$/)).toBeInTheDocument();
    expect(undo("Revoked").actionLabel).toBe("Undo");
    // A revoked decision is not changed or revoked again: its menu offers the way back.
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "More" })); });
    expect(screen.queryByRole("button", { name: "Revoke It" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Change It" })).toBeNull();
    await act(async () => { fireEvent.click(await screen.findByRole("button", { name: "Put It Back in Force" })); });
    await waitFor(async () => expect((await svc!.list()).map((r) => r.id)).toContain(id));
    expect((await svc!.get(id))!.data.revokedAt).toBeUndefined();
    expect(await screen.findByText(/^You decided this on [^,]+\.$/)).toBeInTheDocument();

    // The toast's Undo is the other one: it revokes again, and the list shows it under its head.
    await act(async () => { undo("Back in Force").onAction!(); });
    await waitFor(async () => expect((await svc!.listRevoked()).map((r) => r.id)).toEqual([id]));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Decisions/ })); });
    expect(await screen.findByText("No Longer in Force")).toBeInTheDocument();
    expect(screen.queryByText("All Decisions")).toBeNull();
    expect(screen.getByText(/^Revoked /)).toBeInTheDocument();
  });

  it("In Force From sets the day it starts, and the page says it has not started", async () => {
    let svc: DecisionService | null = null, id = "";
    const { container } = render(<NotesProvider userId="u-dec-from"><Seed onReady={(s, made) => { svc = s; id = made; }} /><DecisionsFlow onBack={() => {}} /></NotesProvider>);
    await waitFor(() => { expect(svc).toBeTruthy(); expect(id).toBeTruthy(); });
    const row = await waitFor(() => { const n = container.querySelector(".dec-name"); expect(n).not.toBeNull(); return n!; }, { timeout: 4000 });
    await act(async () => { fireEvent.click(row); });
    // Started the day it was recorded: the sentence says so and no section is drawn until he edits.
    expect(screen.queryByText("In Force From")).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Edit" })); });
    await act(async () => { fireEvent.click(await screen.findByText("In Force From")); });
    const next = new Date(); next.setFullYear(next.getFullYear() + 1);
    const day = `${next.getFullYear()}-01-15`;
    await act(async () => { fireEvent.change(screen.getByLabelText("In Force From"), { target: { value: day } }); });
    await waitFor(async () => expect((await svc!.get(id))!.data.effectiveOn).toBe(day));
    expect(await screen.findByText(/^You decided this on .+, to start .+\.$/)).toBeInTheDocument();
  });
});
