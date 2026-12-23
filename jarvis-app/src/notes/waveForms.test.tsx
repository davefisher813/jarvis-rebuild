// @vitest-environment jsdom
// Dave, 22 December 2026: M068 ("Select lines > Preview tasks > Confirm"), M079 ("Record actual"), fine:32 for Notes.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import CreateTasks from "./screens/CreateTasks";
import NotesList, { type NoteListItem } from "./screens/NotesList";
import MilestoneActualSheet from "../bigger/MilestoneActualSheet";
import { setCategoryRegistry } from "../shared/categories";
import { addDays, todayISO } from "../schedule/calendar";

beforeEach(() => { localStorage.clear(); });

describe("M068", () => {
  it("only the lines left chosen become tasks, and with none chosen there is nothing to make", () => {
    const onCreate = vi.fn();
    render(<CreateTasks category="" categoryLabel="" source="Trip" onCreate={onCreate} items={["Pack", "Fuel", "Tickets"].map((text) => ({ text, due: "", urgency: "muted" as const }))} />);
    fireEvent.click(screen.getByLabelText("Make a task of Fuel"));
    expect(screen.getByLabelText("Make a task of Fuel")).toHaveAttribute("aria-checked", "false");
    for (const n of ["Pack", "Tickets"]) fireEvent.click(screen.getByLabelText("Make a task of " + n));
    expect(screen.getByText("Create 0 Tasks")).toBeDisabled();
    for (const n of ["Pack", "Tickets"]) fireEvent.click(screen.getByLabelText("Make a task of " + n));
    fireEvent.click(screen.getByText("Create 2 Tasks"));
    expect(onCreate).toHaveBeenCalledWith(["Pack", "Tickets"]);
  });
});

describe("M079", () => {
  it("records what was reached and the day, never a day that has not come", () => {
    const onSave = vi.fn();
    render(<MilestoneActualSheet item={{ id: "m", text: "bench 300", done: todayISO() }} today={todayISO()} onSave={onSave} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText("What you reached"), { target: { value: " 305 lb " } });
    const on = screen.getByLabelText("The day you reached it");
    fireEvent.change(on, { target: { value: addDays(todayISO(), 1) } });
    fireEvent.click(screen.getByText("Save"));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Pick today or a day before it")).toBeInTheDocument();
    fireEvent.change(on, { target: { value: addDays(todayISO(), -2) } });
    fireEvent.click(screen.getByText("Save"));
    expect(onSave).toHaveBeenCalledWith("305 lb", addDays(todayISO(), -2));
  });
});

describe("fine:32: Notes opens where he left it", () => {
  setCategoryRegistry([]);
  const n = (id: string, title: string, over: Partial<NoteListItem> = {}): NoteListItem => ({ id, title, edited: 1000, category: "", first: "", body: "", ...over });
  const LIST = [n("a", "Plain"), n("b", "Pinned One", { pinned: true }), n("c", "Gone", { deleted: true })];
  const pick = (name: RegExp) => { fireEvent.click(screen.getByLabelText("View")); fireEvent.click(screen.getByRole("menuitemradio", { name })); };
  it("the view comes back; the trash does not", () => {
    render(<NotesList notes={LIST} />); pick(/^Pinned/); cleanup();
    render(<NotesList notes={LIST} />);
    expect(screen.getByLabelText("View")).toHaveTextContent("Pinned");
    pick(/Deleted/); cleanup();
    render(<NotesList notes={LIST} />);
    expect(screen.getByLabelText("View")).not.toHaveTextContent("Deleted");
  });
});
