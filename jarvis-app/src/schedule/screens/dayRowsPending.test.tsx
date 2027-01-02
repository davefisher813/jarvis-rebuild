// @vitest-environment jsdom
// PENDING ON THE DAY CARD'S ROWS (M096 "Show pending beside each change > Retry"; fine:48; Dave, 28 December 2026: "Pending on day card rows").
// Every kind of row the day card holds says Pending while its own save has not reached the server, and nothing when it has. The rows draw it;
// the frozen guide that holds them is not touched (laws/tvGuide.test.ts), and where it sits is measured in a browser (laws/wholeDayRender.test.ts).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, act, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Store, InMemoryAdapter, type ItemData, type QueuedOp } from "@core";
import { NotesProvider } from "../../data/NotesProvider";
import { publishHeld } from "../../data/heldRows";
import { writePreload, clearPreload } from "../../data/preloadCache";
import DayRow from "./DayRow";
import ProposedRow, { HeldProposalRow } from "./ProposedRow";
import LockedRow from "./LockedRow";
import YourDay from "../../today/YourDay";
import type { EventItem } from "../types";
import { subscribeToast, resetToasts } from "../../shared/toast";

const OWNER = "day-rows";
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const ev = (id: string, title: string): EventItem => ({ id, data: { title, date: today(), start: "13:00", end: "13:30", category: "" } });
const block = { taskId: "t1", text: "Review Pull Request", category: "", start: "10:00", end: "10:30" };
const upd = (id: string, patch: ItemData): QueuedOp => ({ op: "update", id, ownerId: OWNER, patch, queuedAt: Date.now() });
const noop = () => {};
const store = () => new Store(new InMemoryAdapter(), { load: () => [], save: publishHeld });
const inApp = (ui: React.ReactNode, s = store()) => render(<NotesProvider userId={OWNER} store={s}>{ui}</NotesProvider>);
const pending = () => screen.queryAllByRole("button", { name: /^Not Synced Yet, Try .+ Again$/ });

beforeEach(() => { localStorage.clear(); clearPreload(); publishHeld([]); resetToasts(); });
afterEach(cleanup);

describe("a day row whose save is still on the phone says Pending", () => {
  it("an event: nothing while it is saved, Pending while its change is held, nothing again once it has gone", () => {
    inApp(<DayRow plain e={ev("e1", "standup")} conflict={false} isNext={false} isPast={false} now="08:00" />);
    expect(pending()).toHaveLength(0);
    act(() => publishHeld([upd("e1", { start: "13:15" })]));
    expect(screen.getByRole("button", { name: "Not Synced Yet, Try Standup Again" })).toHaveTextContent("Pending");
    act(() => publishHeld([]));
    expect(pending()).toHaveLength(0);
  });
  it("the mark is a line of the row's body, never a column beside the title", () => {
    const { container } = inApp(<DayRow plain e={ev("e1", "standup")} conflict={false} isNext={false} isPast={false} now="08:00" />);
    act(() => publishHeld([upd("e1", { start: "13:15" })]));
    expect(container.querySelector(".sched-body > .row-ctx")).toHaveTextContent("Pending");
    expect(container.querySelector(".sched-row > .row-ctx")).toBeNull();
  });
  it("another row's held save marks nothing here", () => {
    inApp(<DayRow plain e={ev("e1", "standup")} conflict={false} isNext={false} isPast={false} now="08:00" />);
    act(() => publishHeld([upd("e2", { start: "13:15" })]));
    expect(pending()).toHaveLength(0);
  });
  it("a proposed row and a task held in a block follow the task they are", () => {
    const { container } = inApp(<>
      <ProposedRow plain block={block} open={false} onToggle={noop} onDuration={noop} onDrop={noop} />
      <HeldProposalRow plain block={{ ...block, taskId: "t2", text: "Stretch" }} onOpen={noop} />
    </>);
    expect(pending()).toHaveLength(0);
    act(() => publishHeld([upd("t1", { due: today() }), upd("t2", { due: today() })]));
    expect(screen.getByRole("button", { name: "Not Synced Yet, Try Review Pull Request Again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not Synced Yet, Try Stretch Again" })).toBeInTheDocument();
    // The held task's mark is in the title's column, where the grid has a place for it.
    expect(container.querySelector(".block-held-col > .row-ctx")).toHaveTextContent("Pending");
  });
  it("a protected block wears it only when the held save of the routine changes THAT block", () => {
    const deep = { id: "blk-deep", label: "Deep Work", startMin: 540, endMin: 720 }, lunch = { id: "blk-lunch", label: "Lunch", startMin: 720, endMin: 780 };
    writePreload(OWNER, "routine", [{ id: "r1", ownerId: OWNER, entityType: "routine", data: { protectedBlocks: [deep, lunch] }, serverTime: Date.now(), createdAt: Date.now() }]);
    inApp(<>
      <LockedRow plain past={false} l={{ s: 540, e: 735, label: "Deep Work", id: "blk-deep" }} />
      <LockedRow plain past={false} l={{ s: 720, e: 780, label: "Lunch", id: "blk-lunch" }} />
    </>);
    expect(pending()).toHaveLength(0);
    act(() => publishHeld([upd("r1", { wakeMin: 400, protectedBlocks: [{ ...deep, endMin: 735 }, lunch] })]));
    expect(pending().map((b) => b.getAttribute("aria-label"))).toEqual(["Not Synced Yet, Try Deep Work Again"]);
  });
  it("a tap tries the held saves again now, and says how it went", async () => {
    const s = store();
    const id = await s.create(OWNER, "event", { title: "standup" });
    const seen: string[] = [];
    const off = subscribeToast((t) => { if (t) seen.push(t.message); });
    inApp(<DayRow plain e={ev(id, "standup")} conflict={false} isNext={false} isPast={false} now="08:00" />, s);
    act(() => s.goOffline());
    await act(async () => { await s.update(OWNER, id, { start: "13:15" }); });
    fireEvent.click(screen.getByRole("button", { name: "Not Synced Yet, Try Standup Again" }));
    await waitFor(() => expect(seen).toContain("All Changes Synced"));
    expect(pending()).toHaveLength(0);
    off();
  });
});

describe("in Today's day card itself", () => {
  it("the card's own rows carry the mark, with the card as it was around them", () => {
    const { container } = inApp(
      <YourDay events={[ev("e1", "standup")]} locked={[{ s: 540, e: 720, label: "Deep Work", id: "blk-deep" }]} now="08:30" nowLabel="8:30" onSeeAll={noop}
        proposed={{ blocks: [{ ...block, start: "09:30", end: "10:00" }, { ...block, taskId: "t9", text: "Write Notes", start: "14:00", end: "14:30" }], openId: null, onToggle: noop, onDuration: noop, onDrop: noop, onOpen: noop }} />,
    );
    expect(pending()).toHaveLength(0);
    const rowsBefore = container.querySelectorAll(".sched-row, .block-held-prop").length;
    act(() => publishHeld([upd("e1", { start: "13:15" }), upd("t1", { due: today() }), upd("t9", { due: today() })]));
    const names = new Set(pending().map((b) => b.getAttribute("aria-label")));
    expect(names).toEqual(new Set(["Not Synced Yet, Try Standup Again", "Not Synced Yet, Try Review Pull Request Again", "Not Synced Yet, Try Write Notes Again"]));
    expect(container.querySelectorAll(".sched-row, .block-held-prop").length, "no row was added or taken away").toBe(rowsBefore);
  });
});
