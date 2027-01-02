// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { WhatCounts } from "./SubscriptionPage";
import type { RpcClient } from "../substrate/commands/errors";

const DAY = 86_400_000, now = Date.now(), since = new Date(now - 10 * DAY).toISOString();
const row = (id: string, kind: string, state = "confirmed") => ({
  receipt_id: `r-${id}`, action_id: id, sequence: 1, state, exact_verb: "Did It", occurred_at: new Date(now - DAY).toISOString(), actor_kind: "agent", actor_display: "Assistant",
  assurance: "verified_jarvis", error_code: null, erased: false, reversal_action_id: null, kind, surface: "project", destination_id: null, undoable: false,
});
const client = (rows: unknown[] | null) => ({ rpc: async () => (rows ? { data: { rows, email_review_count: 0, scope: "global" }, error: null } : { data: null, error: { message: "down" } }) }) as unknown as RpcClient;

describe("Your Subscription says what counts toward the allowance, from his own record", () => {
  it("draws the plain quantity, its two kinds, and the way to count them himself", async () => {
    const open = vi.fn();
    render(<WhatCounts since={since} client={client([row("1", "task_create"), row("2", "task_update"), row("3", "export_context"), row("4", "read_context"), row("5", "task_create", "failed")])} onActivity={open} />);
    await waitFor(() => expect(screen.getByText("3 Acts")).toBeTruthy());
    expect(screen.getByText("AI Actions").closest(".row")?.textContent).toContain("2");
    expect(screen.getByText("Copied Briefs").closest(".row")?.textContent).toContain("1");
    expect(screen.getByText(/Only what is filed in Activity counts/)).toBeTruthy();
    fireEvent.click(screen.getByText("Count Them Yourself"));
    expect(open).toHaveBeenCalledTimes(1);
  });
  it("draws no number when the record could not be read", async () => {
    const { container } = render(<WhatCounts since={since} client={client(null)} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.textContent).toBe("");
  });
});
