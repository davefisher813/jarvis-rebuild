// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { publishHeld } from "../../data/heldRows";
import ProposedRow, { HeldProposalRow } from "./ProposedRow";

const retry = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../data/NotesProvider", async importOriginal => ({
  ...await importOriginal<typeof import("../../data/NotesProvider")>(),
  useStore: () => ({ reconnect: retry }),
}));
vi.mock("../../shared/toast", () => ({ showToast: vi.fn() }));
afterEach(() => { cleanup(); publishHeld([]); });

it("only offers retry on the queued task, including inside a protected block", async () => {
  const block = { taskId: "one", category: "work", text: "First", start: "08:00", end: "08:30" };
  const open = vi.fn();
  render(<>
    <ProposedRow plain block={block} open={false} onOpen={open} onToggle={open} onDrop={open} onDuration={open} />
    <HeldProposalRow plain block={{ ...block, taskId: "two", text: "Second" }} onOpen={open} />
  </>);
  const queued = (id: string) => act(() => publishHeld([{ op: "update", ownerId: "a", id, patch: { done: false } }]));
  expect(screen.queryByText("Pending")).toBeNull();
  queued("one");
  expect(screen.getByText("Pending").getAttribute("aria-label")).toContain("First");
  queued("two");
  const held = screen.getByText("Pending");
  expect(held.getAttribute("aria-label")).toContain("Second");
  await act(async () => { fireEvent.click(held); });
  expect(retry).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  act(() => publishHeld([]));
  expect(screen.queryByText("Pending")).toBeNull();
});
