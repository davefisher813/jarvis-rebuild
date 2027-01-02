// @vitest-environment jsdom
// A NOTE'S LINE ON AN AREA PAGE SWIPES AS IT DOES IN NOTES (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that
// make sense."). Left is Delete: it asks once by name, the note goes to Recently Deleted, and Undo brings it back. A tap still opens the
// note, whose own page holds the same delete. A note has nothing to finish, so it does not move right.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useCategories, useNotes } from "../data/NotesProvider";
import CategoryDetail from "./CategoryDetail";
import { eventLog } from "../events";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

let notes!: ReturnType<typeof useNotes>;
let noteId = "";
function Area({ onOpenNote }: { onOpenNote: (id: string) => void }) {
  const cats = useCategories();
  notes = useNotes();
  const [cid, setCid] = useState("");
  useEffect(() => {
    void (async () => {
      const id = (await cats.create("Family", "pink" as never))!;
      noteId = (await notes.createNote("Camp Packing List", id))!;
      setCid(id);
    })();
  }, [cats]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} onOpenNote={onOpenNote} /> : null;
}

let seen: ToastState[] = [];
let stop: () => void = () => {};
beforeEach(() => { try { localStorage.clear(); } catch { /* best-effort */ } eventLog.clear(); resetToasts(); seen = []; stop = subscribeToast((t) => { if (t) seen.push(t); }); });
afterEach(() => stop());
const row = () => screen.getByText("Camp Packing List").closest(".task-row") as HTMLElement;

describe("an area page's note line", () => {
  it("opens on a tap, and its Delete asks once by name before anything goes", async () => {
    const onOpenNote = vi.fn();
    render(<NotesProvider userId="area-note-1"><Area onOpenNote={onOpenNote} /></NotesProvider>);
    await screen.findByText("Camp Packing List");
    expect(row().parentElement!.querySelector(".task-done-rail"), "a note has nothing to finish").toBeNull();
    fireEvent.click(row());
    expect(onOpenNote).toHaveBeenCalledWith(noteId);
    fireEvent.click(screen.getByRole("button", { name: "Delete Camp Packing List" }));
    expect(screen.getByRole("dialog", { name: "Delete “Camp Packing List”" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect((await notes.listNotes()).map((n) => n.id)).toEqual([noteId]);
    expect(seen).toEqual([]);
  });

  it("a swipe left opens the tray; Delete Note moves it to Recently Deleted with Undo, and Undo puts it back on the page", async () => {
    render(<NotesProvider userId="area-note-2"><Area onOpenNote={() => {}} /></NotesProvider>);
    await screen.findByText("Camp Packing List");
    fireEvent.touchStart(row(), { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchMove(row(), { touches: [{ clientX: 220, clientY: 100 }] });
    fireEvent.touchEnd(row());
    expect(row().style.transform).toBe("translateX(-88px)");
    fireEvent.click(screen.getByRole("button", { name: "Delete Camp Packing List" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Note" }));
    await waitFor(async () => expect(await notes.listNotes()).toEqual([]));
    expect((await notes.listNotes({ includeDeleted: true })).map((n) => n.id), "it waits in Recently Deleted, it is not gone").toEqual([noteId]);
    await waitFor(() => expect(screen.queryByText("Camp Packing List")).not.toBeInTheDocument());
    const said = seen[seen.length - 1]!;
    expect(said.message).toBe("Note Deleted");
    expect(said.actionLabel).toBe("Undo");
    await said.onAction!();
    expect((await notes.listNotes()).map((n) => n.id)).toEqual([noteId]);
    expect(await screen.findByText("Camp Packing List")).toBeInTheDocument();
  });
});
