// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import NotesList, { type NoteListItem } from "./NotesList";
import { capsulesInCards } from "../../laws/catalogCheck";
import { setCategoryRegistry } from "../../shared/categories";

// A NOTE IS A CLEAN ROW (Dave 2026-10-05, locked; docs/jarvis-unified/ROW-ACTIONS-SPEC.md).
//
//   tap          opens the note (a deleted note opens its menu)
//   swipe left   the quickest verb, Archive; then Delete behind it
//   long press   the menu, every action again
//   no pill on the row, and the Add is the page head's (LifeHeader's New Note)

setCategoryRegistry([{ id: "c-work", name: "Work", color: "blue" }]);

const NOW = new Date().getTime();
const live: NoteListItem[] = [
  { id: "n1", title: "coach onboarding plan", edited: NOW, category: "c-work", first: "", body: "" },
];
const archived: NoteListItem[] = [{ id: "a1", title: "Old Roster", edited: NOW, category: "", first: "", body: "", archived: true }];
const deleted: NoteListItem[] = [{ id: "d1", title: "Gone Draft", edited: NOW, category: "", first: "", body: "", deleted: true }];

function openView(name: RegExp) {
  fireEvent.click(screen.getByLabelText("View"));
  fireEvent.click(screen.getByRole("menuitemradio", { name }));
}

describe("NotesList: clean rows", () => {
  it("a live note carries no capsule, and the page's Add is in the head", () => {
    const { container } = render(<NotesList notes={live} onDelete={vi.fn()} onArchive={vi.fn()} onNewNote={vi.fn()} />);
    expect(container.querySelector(".note-row .pill-act, .note-row .row-act, .note-row .btn-sm")).toBeNull();
    expect(capsulesInCards(container)).toEqual([]);
    expect(screen.getByLabelText("New Note").closest(".card")).toBeNull();
  });

  it("swipe left is Archive first and Delete behind it, each naming its note", () => {
    const onArchive = vi.fn();
    const onDelete = vi.fn();
    render(<NotesList notes={live} onDelete={onDelete} onArchive={onArchive} />);
    const tray = document.querySelector(".task-swipe")!;
    const buttons = [...tray.querySelectorAll(":scope > button")];
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Archive coach onboarding plan", "Delete coach onboarding plan"]);
    expect(buttons[0]!.className).toContain("task-verb");
    fireEvent.click(buttons[0]!);
    expect(onArchive).toHaveBeenCalledWith("n1", true);
    // Delete asks first (issue 105): the tray tap opens the sheet and writes nothing.
    fireEvent.click(buttons[1]!);
    expect(onDelete).not.toHaveBeenCalled();
    // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. M029, "Actions side by side": one act and Cancel share a line.
    const sheet = document.querySelector(".sheet-actions-pair") as HTMLElement;
    expect(document.querySelector(".sheet-scrim .eyebrow")!.textContent).toBe("Delete \u201cCoach Onboarding Plan\u201d, Restore It Within 30 Days");
    fireEvent.click(within(sheet).getByText("Delete Note"));
    expect(onDelete).toHaveBeenCalledWith("n1");
  });

  it("an archived note's quickest verb brings it back", () => {
    const onArchive = vi.fn();
    render(<NotesList notes={[...live, ...archived]} onDelete={vi.fn()} onArchive={onArchive} />);
    openView(/Archived/);
    fireEvent.click(screen.getByLabelText("Unarchive Old Roster"));
    expect(onArchive).toHaveBeenCalledWith("a1", false);
  });

  it("the long press is the menu: every action again, and a pick runs it", () => {
    const onAppend = vi.fn();
    const onFile = vi.fn();
    const onArchive = vi.fn();
    const onDelete = vi.fn();
    render(<NotesList notes={live} onAppend={onAppend} onFile={onFile} onArchive={onArchive} onDelete={onDelete} />);
    fireEvent.contextMenu(screen.getByText("Coach Onboarding Plan"));
    const sheet = document.querySelector(".action-sheet")!;
    expect([...sheet.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Add a Line", "File Under an Area", "Archive", "Delete"]);
    fireEvent.click(within(sheet as HTMLElement).getByText("File Under an Area"));
    expect(onFile).toHaveBeenCalledWith("n1");
    // Delete from the menu is not immediate either: it opens the confirm.
    fireEvent.contextMenu(screen.getByText("Coach Onboarding Plan"));
    fireEvent.click(within(document.querySelector(".action-sheet") as HTMLElement).getByText("Delete"));
    expect(onDelete).not.toHaveBeenCalled();
    expect(document.querySelector(".sheet-scrim .eyebrow")!.textContent).toBe("Delete \u201cCoach Onboarding Plan\u201d, Restore It Within 30 Days");
  });

  it("a deleted note has no Restore capsule: its tap is its menu, and its swipe is Restore then Delete Forever", () => {
    const onRestore = vi.fn();
    const onDeleteForever = vi.fn();
    const { container } = render(<NotesList notes={[...live, ...deleted]} onDelete={vi.fn()} onRestore={onRestore} onDeleteForever={onDeleteForever} />);
    openView(/Recently Deleted/);
    expect(container.querySelector(".pill-act")).toBeNull();
    expect(capsulesInCards(container)).toEqual([]);
    const labels = [...container.querySelectorAll(".task-swipe > button")].map((b) => b.getAttribute("aria-label"));
    expect(labels).toEqual(["Restore Gone Draft", "Delete forever: Gone Draft"]);
    fireEvent.click(screen.getByText("Gone Draft"));
    const sheet = document.querySelector(".action-sheet")!;
    expect([...sheet.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Restore", "Delete Forever"]);
    fireEvent.click(within(sheet as HTMLElement).getByText("Restore"));
    expect(onRestore).toHaveBeenCalledWith("d1");
    // Delete Forever (menu or swipe) opens the permanent confirm; nothing is
    // deleted until Delete Note Forever is tapped.
    fireEvent.click(screen.getByLabelText("Delete forever: Gone Draft"));
    expect(onDeleteForever).not.toHaveBeenCalled();
    expect(document.querySelector(".sheet-scrim .eyebrow")!.textContent).toBe("Delete \u201cGone Draft\u201d for Good, No Undo");
    fireEvent.click(screen.getByText("Delete Note Forever"));
    expect(onDeleteForever).toHaveBeenCalledWith("d1");
  });

  it("every title it draws is Title Case", () => {
    render(<NotesList notes={live} onDelete={vi.fn()} />);
    expect(screen.getByText("Coach Onboarding Plan")).toBeInTheDocument();
  });
});
