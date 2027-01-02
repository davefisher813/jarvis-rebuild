// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat, useFileStore, useGoals, useNotes, useProjects, useTasks, useTrash } from "../data/NotesProvider";
import TrashPage from "./TrashPage";
import { unfileProject } from "../projects/unfile";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

describe("TrashPage", () => {
  beforeEach(() => localStorage.clear());
  it("says what will appear, lists a deleted goal by name, and Restore puts it back", async () => {
    let goals!: ReturnType<typeof useGoals>;
    const Grab = () => { goals = useGoals(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
    rerender(<NotesProvider userId="u-tp"><Grab /></NotesProvider>);
    const id = await goals.create({ title: "Run a 10K", state: "steady" });
    await goals.remove(id!);
    rerender(<NotesProvider userId="u-tp"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Run a 10K"));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(async () => expect((await goals.list()).map((g) => g.id)).toEqual([id]));
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
  });

  // 27 December 2026: what a message carried is his until the message is gone for good, and goes with it then.
  it("a deleted message's picture is there while it waits, kept by Restore, and gone with Delete Forever", async () => {
    let chat!: ReturnType<typeof useChat>, trash!: ReturnType<typeof useTrash>, files!: ReturnType<typeof useFileStore>;
    const Grab = () => { chat = useChat(); trash = useTrash(); files = useFileStore(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp2"><Grab /></NotesProvider>);
    const send = async (words: string) => {
      const id = await chat.append({ role: "user", text: words });
      const up = await files!.upload(id, new File([new Uint8Array([1, 2, 3])], "plan.pdf", { type: "application/pdf" }));
      await chat.keepFiles(id, [{ name: up.name, mime: up.mime, path: up.path }]);
      const was = (await chat.remove(id))!;
      await trash.keep({ id, entityType: "chat_message", data: was.data as never, deletedAt: new Date().toISOString() });
      return up.path;
    };
    const kept = await send("The floor plan"), dropped = await send("The old quote");
    rerender(<NotesProvider userId="u-tp2"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("The Floor Plan"));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(async () => expect((await chat.list()).map((m) => m.data.text)).toEqual(["The floor plan"]));
    fireEvent.click(await screen.findByText("The Old Quote"));
    expect(await files!.url(dropped), "still in the Trash, so still his").not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete Forever" }));
    await waitFor(async () => expect(await files!.url(dropped)).toBeNull());
    expect(await files!.url(kept)).not.toBeNull();
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
  });

  // ONE TRASH (E6, 28 December 2026): a deleted note keeps its own deleted date and shows here with everything else.
  it("a deleted note is listed with the rest, and Restore puts it back in Notes", async () => {
    let notes!: ReturnType<typeof useNotes>;
    const Grab = () => { notes = useNotes(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp3"><Grab /></NotesProvider>);
    const id = (await notes.createNote("Camp Packing List", ""))!;
    await notes.trashNote(id);
    rerender(<NotesProvider userId="u-tp3"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Camp Packing List"));
    expect(screen.queryByText(/Deleted notes wait in Notes/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(async () => expect((await notes.listNotes()).map((n) => n.id)).toEqual([id]));
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
  });

  // OPENED FROM ONE LIST (E1): it stands on that list's kind, and the rest is one tap away.
  it("opened on tasks it lists the deleted tasks only, and Show Everything brings the rest", async () => {
    let goals!: ReturnType<typeof useGoals>, tasks!: ReturnType<typeof useTasks>;
    const Grab = () => { goals = useGoals(); tasks = useTasks(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp4"><Grab /></NotesProvider>);
    await goals.remove((await goals.create({ title: "Run a 10K", state: "steady" }))!);
    await tasks.deleteTask((await tasks.createTask("Buy the Paint"))!);
    rerender(<NotesProvider userId="u-tp4"><Grab /><TrashPage onBack={() => {}} kind="task" /></NotesProvider>);
    expect(await screen.findByText("Buy the Paint")).toBeInTheDocument();
    expect(screen.getByText("Deleted Tasks")).toBeInTheDocument();
    expect(screen.queryByText("Run a 10K")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show Everything in the Trash" }));
    expect(await screen.findByText("Run a 10K")).toBeInTheDocument();
    expect(screen.getByText("Buy the Paint")).toBeInTheDocument();
  });
  // A SWIPE RIGHT RESTORES (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense."). The same Restore
  // the line's sheet leads with; Delete Forever has no Undo, so it is never a swipe.
  it("a swipe right on a deleted task restores it and says so; no swipe deletes for good", async () => {
    let tasks!: ReturnType<typeof useTasks>;
    const Grab = () => { tasks = useTasks(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp5s"><Grab /></NotesProvider>);
    const id = (await tasks.createTask("Buy the Paint"))!;
    await tasks.deleteTask(id);
    rerender(<NotesProvider userId="u-tp5s"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    const line = (await screen.findByText("Buy the Paint")).closest(".swipe-row") as HTMLElement;
    expect(line.parentElement!.querySelector(".task-done-rail")).toHaveTextContent("Restore");
    expect(line.parentElement!.querySelector(".task-del, .task-verb"), "nothing destructive behind a swipe").toBeNull();
    // A pull to the left moves nothing and changes nothing.
    fireEvent.touchStart(line, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchMove(line, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(line);
    expect(line.style.transform).toBe("");
    expect((await tasks.listTasks()).map((t) => t.id)).toEqual([]);
    fireEvent.touchStart(line, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(line, { touches: [{ clientX: 170, clientY: 100 }] });
    fireEvent.touchEnd(line);
    await waitFor(async () => expect((await tasks.listTasks()).map((t) => t.id)).toEqual([id]));
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
  });

  // M050 (29 December 2026): the links other records lost when it was deleted come back with it, and the receipt counts them.
  it("Restore brings a project's tasks back under it, leaves one he refiled since, and the receipt says how many", async () => {
    let projects!: ReturnType<typeof useProjects>, tasks!: ReturnType<typeof useTasks>;
    const Grab = () => { projects = useProjects(); tasks = useTasks(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp5"><Grab /></NotesProvider>);
    const pid = (await projects.create({ title: "Kitchen Remodel", status: "active" } as never))!, other = (await projects.create({ title: "Bathroom", status: "active" } as never))!;
    const ids: string[] = [];
    for (const t of ["Order the Tiles", "Call the Plumber", "Pick the Paint"]) { const id = (await tasks.createTask(t))!; await tasks.setProject(id, pid); ids.push(id); }
    // Deleted the way its own page deletes it: the project comes off its tasks, then it goes.
    await unfileProject(pid, tasks);
    await projects.remove(pid);
    await tasks.setProject(ids[2]!, other);
    const said: ToastState[] = [], stop = subscribeToast((t) => { if (t) said.push(t); });
    rerender(<NotesProvider userId="u-tp5"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Kitchen Remodel"));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(said.map((t) => t.message)).toContain("Project Restored · 2 Links Restored · 1 Was Changed Since"));
    expect(await Promise.all(ids.map(async (id) => (await tasks.task(id))?.projectId))).toEqual([pid, pid, other]);
    stop(); resetToasts();
  });

  it("a record nothing pointed at restores with the plain receipt it always had", async () => {
    let tasks!: ReturnType<typeof useTasks>;
    const Grab = () => { tasks = useTasks(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp6"><Grab /></NotesProvider>);
    await tasks.deleteTask((await tasks.createTask("Buy the Paint"))!);
    const said: ToastState[] = [], stop = subscribeToast((t) => { if (t) said.push(t); });
    rerender(<NotesProvider userId="u-tp6"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Buy the Paint"));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(said.map((t) => t.message)).toContain("Task Restored"));
    stop(); resetToasts();
  });
});
