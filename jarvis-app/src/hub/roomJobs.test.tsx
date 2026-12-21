// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import RoomScreen from "./RoomScreen";
import type { RpcClient, WorkRequest } from "./hubClient";

afterEach(cleanup);
const iso = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();
const req = (o: Partial<WorkRequest>): WorkRequest => ({
  id: "r", request_id: "q", operation: "task.create", payload: { text: "Send the Calder Invoice" }, payload_hash: "h", work_item_id: null,
  work_title: null, agent: "Duet", reason: null, status: "pending", stale_reason: null, created_at: iso(5), expires_at: iso(-60),
  decided_at: null, settled_at: null, result: null, failure: null, ...o,
});

describe("the Room's job cards", () => {
  it("waiting comes before done, its chips act through the Hub's handlers, Undo only where the record kept one", () => {
    const on = { onApprove: vi.fn(), onDecline: vi.fn(), onOpen: vi.fn(), onUndo: vi.fn() };
    const waiting = [req({ id: "w" })];
    const settled = [
      req({ id: "d1", agent: "Alfred", status: "done", settled_at: iso(1), result: { receipt: "Added: Pay Rent", undo: { kind: "delete_task", id: "t9" } }, payload: { text: "Pay Rent" } }),
      req({ id: "d2", agent: "Tyrion", status: "undone", settled_at: iso(2), result: { receipt: "Added: Old" }, payload: { text: "Old" } }),
    ];
    render(<RoomScreen client={{} as RpcClient} room={[]} agents={[]} offline={false} onBack={() => {}} onChanged={() => {}}
      jobs={{ waiting, settled, busy: null, ...on }} />);
    const waitHead = screen.getByText("Waiting for You"), doneHead = screen.getByText("Done Today");
    expect(waitHead.compareDocumentPosition(doneHead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByText("Add Task"));
    expect(on.onApprove).toHaveBeenCalledWith(waiting[0]);
    fireEvent.click(screen.getByText("Not Now"));
    expect(on.onDecline).toHaveBeenCalledWith(waiting[0]);
    fireEvent.click(screen.getByText("“Send the Calder Invoice”"));
    expect(on.onOpen).toHaveBeenCalledWith(waiting[0]);
    expect(screen.getAllByText("Undo")).toHaveLength(1);
    fireEvent.click(screen.getByText("Undo"));
    expect(on.onUndo).toHaveBeenCalledWith(settled[0], { kind: "delete_task", id: "t9" });
    expect(screen.getByText("Undone")).toBeInTheDocument();
  });

  it("offline or busy, no chip can be tapped", () => {
    render(<RoomScreen client={{} as RpcClient} room={[]} agents={[]} offline={true} onBack={() => {}} onChanged={() => {}}
      jobs={{ waiting: [req({})], settled: [], busy: null, onApprove: vi.fn(), onDecline: vi.fn(), onOpen: vi.fn(), onUndo: vi.fn() }} />);
    expect(screen.getByText("Add Task")).toBeDisabled();
  });
});
