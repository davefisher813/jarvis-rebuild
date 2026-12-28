// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import GoalDetailPage from "./GoalDetailPage";
import type { Goal } from "../life/types";
import type { GoalReach } from "./reach";

// Dave, 28 December 2026: "Everything should be EASY for users." A basic action never waits on other content, is never behind a
// swipe or a hold alone, and what was finished or put down can be taken back from the page itself.
afterEach(cleanup);

const EMPTY: GoalReach = { filedIds: [], taggedIds: [], openTagged: 0, progress: null };
const iso = (daysAgo: number) => {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const base = { reach: EMPTY, projects: [], nextActionTextOf: () => null, onBack: () => {}, onEdit: () => {}, onOpenProject: () => {}, onAddProject: () => {} };
const goal = (data: Partial<Goal["data"]> = {}): Goal => ({ id: "g", data: { title: "Get a new job", state: "on_track", ...data } });

describe("an achieved goal can be opened again", () => {
  it("draws Reopen This Goal as the page's one quiet block and hands the tap to the flow", () => {
    const onReopen = vi.fn();
    render(<GoalDetailPage {...base} goal={goal({ state: "achieved", achievedOn: iso(3) })} onAchieve={() => {}} onDrop={() => {}} onReopen={onReopen} />);
    const reopen = screen.getByRole("button", { name: "Reopen This Goal" });
    expect(reopen).toHaveClass("btn", "btn-block");
    expect(reopen).not.toHaveClass("btn-primary");
    expect(reopen.parentElement).toHaveClass("pad-x", "conn-action");
    // Nothing that belongs to a live goal stands beside it.
    expect(screen.queryByRole("button", { name: "Mark Achieved" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Drop This Goal" })).toBeNull();
    fireEvent.click(reopen);
    expect(onReopen).toHaveBeenCalledTimes(1);
  });

  it("is not offered on a live goal or on a dropped one", () => {
    render(<GoalDetailPage {...base} goal={goal()} onAchieve={() => {}} onReopen={() => {}} />);
    expect(screen.queryByRole("button", { name: "Reopen This Goal" })).toBeNull();
    cleanup();
    render(<GoalDetailPage {...base} goal={goal({ state: "achieved", dropped: { on: iso(1) } })} onReopen={() => {}} onPickUp={() => {}} />);
    expect(screen.queryByRole("button", { name: "Reopen This Goal" })).toBeNull();
  });
});

describe("a dropped goal can be picked back up", () => {
  it("draws Pick It Back Up above Delete This Goal, which stands under it as words", () => {
    const onPickUp = vi.fn();
    render(<GoalDetailPage {...base} goal={goal({ dropped: { on: iso(2) } })} onDelete={() => {}} onPickUp={onPickUp} />);
    const pick = screen.getByRole("button", { name: "Pick It Back Up" });
    const del = screen.getByRole("button", { name: "Delete This Goal" });
    expect(pick).toHaveClass("btn", "btn-block");
    expect(pick).not.toHaveClass("btn-primary");
    expect(del).toHaveClass("btn-tertiary");
    expect(pick.compareDocumentPosition(del) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(pick);
    expect(onPickUp).toHaveBeenCalledTimes(1);
  });

  it("a dropped date written back as null reads as a goal that was never put down", () => {
    render(<GoalDetailPage {...base} goal={goal({ dropped: null })} onAchieve={() => {}} onDrop={() => {}} onDelete={() => {}} onPickUp={() => {}} />);
    expect(screen.getByRole("button", { name: "Mark Achieved" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Drop This Goal" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pick It Back Up" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete This Goal" })).toBeNull();
  });
});

describe("the first milestone needs no measure first", () => {
  it("a live goal with no finish line draws the Milestones head and adds from it", () => {
    const onAdd = vi.fn();
    render(<GoalDetailPage {...base} goal={goal()} onAchieve={() => {}} onAddMilestone={onAdd} />);
    const add = screen.getByRole("button", { name: "Add Milestone" });
    expect(add.closest(".sh2")!.querySelector(".t")).toHaveTextContent("Milestones");
    // Nothing is listed yet, so there is no card and no count.
    expect(add.closest(".sh2")!.querySelector(".n")).toBeNull();
    fireEvent.click(add);
    const field = screen.getByPlaceholderText(/The Next Milestone/);
    fireEvent.change(field, { target: { value: "Update the resume" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onAdd).toHaveBeenCalledWith("Update the resume");
  });

  it("a measure cleared to null is no measure", () => {
    render(<GoalDetailPage {...base} goal={goal({ measure: null as never })} onAddMilestone={() => {}} />);
    expect(screen.getByRole("button", { name: "Add Milestone" })).toBeInTheDocument();
  });

  it("is never offered where a list would replace what the goal is measured by, or on a goal that is not live", () => {
    const none = (data: Partial<Goal["data"]>) => {
      render(<GoalDetailPage {...base} goal={goal(data)} onAddMilestone={() => {}} />);
      expect(screen.queryByText("Milestones")).toBeNull();
      expect(screen.queryByRole("button", { name: "Add Milestone" })).toBeNull();
      cleanup();
    };
    none({ measure: { kind: "count", target: 12 } });
    none({ measure: { kind: "projects" } });
    none({ moneyTarget: 5000 });
    none({ state: "achieved" });
    none({ dropped: { on: iso(1) } });
  });
});

describe("a milestone's menu is in sight", () => {
  const listed = goal({ measure: { kind: "milestones", items: [{ id: "m1", text: "Sign the lease" }, { id: "m2", text: "Buy racks", done: iso(4) }] } });

  it("every milestone row wears the menu button, and a tap on it does not tick the row", () => {
    const onDone = vi.fn();
    const { container } = render(<GoalDetailPage {...base} goal={listed} onMilestoneDone={onDone} onDeleteMilestone={() => {}} onRenameMilestone={() => {}} />);
    // Next Milestone, then the two in the list.
    expect(container.querySelectorAll(".ms-row .row-menu-btn")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "More Actions for Buy Racks" }));
    expect(onDone).not.toHaveBeenCalled();
    const sheet = document.querySelector(".action-sheet") as HTMLElement;
    expect(within(sheet).getByText("Rename")).toBeInTheDocument();
    expect(within(sheet).getByText("Delete")).toBeInTheDocument();
  });

  it("Rename opens one field holding the words, and Save hands the new ones to the flow", () => {
    const onRename = vi.fn();
    render(<GoalDetailPage {...base} goal={listed} onDeleteMilestone={() => {}} onRenameMilestone={onRename} />);
    fireEvent.click(screen.getByRole("button", { name: "More Actions for Buy Racks" }));
    fireEvent.click(screen.getByText("Rename"));
    expect(screen.getByText("Rename Milestone")).toBeInTheDocument();
    const field = screen.getByLabelText("Milestone name");
    expect(field).toHaveValue("Buy Racks");
    fireEvent.change(field, { target: { value: "  Buy two racks " } });
    fireEvent.click(screen.getByText("Save"));
    expect(onRename).toHaveBeenCalledWith("m2", "Buy two racks");
    expect(screen.queryByText("Rename Milestone")).toBeNull();
  });

  it("an emptied name cannot be saved", () => {
    const onRename = vi.fn();
    render(<GoalDetailPage {...base} goal={listed} onRenameMilestone={onRename} />);
    fireEvent.click(screen.getAllByRole("button", { name: "More Actions for Sign the Lease" })[0]!);
    // One action and a way out is a question: Cancel and Rename share a line.
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Milestone name"), { target: { value: "   " } });
    fireEvent.click(screen.getByText("Save"));
    expect(onRename).not.toHaveBeenCalled();
  });

  it("Delete in the menu is the same delete the swipe makes", () => {
    const onDelete = vi.fn();
    render(<GoalDetailPage {...base} goal={listed} onDeleteMilestone={onDelete} onRenameMilestone={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "More Actions for Buy Racks" }));
    fireEvent.click(within(document.querySelector(".action-sheet") as HTMLElement).getByText("Delete"));
    expect(onDelete).toHaveBeenCalledWith("m2");
  });

  it("a page that can neither rename nor delete draws no menu button", () => {
    const { container } = render(<GoalDetailPage {...base} goal={listed} />);
    expect(container.querySelector(".row-menu-btn")).toBeNull();
  });
});
