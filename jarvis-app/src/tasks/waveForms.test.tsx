// @vitest-environment jsdom
// Dave, 22 December 2026: M066 (unfinished tasks wait for his day), M057 (Undo), fine:32 (the view remembered), fine:33 (Select), fine:78.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "./TasksService";
import TasksFlow from "./TasksFlow";
import UnfinishedSheet from "./screens/UnfinishedSheet";
import BlockingTaskSheet from "./screens/BlockingTaskSheet";
import { unfinished } from "./autoSweep";
import { readTasksView, writeTasksView } from "./tasksView";
import { todayISO } from "./grouping";
import { addDays } from "../schedule/calendar";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

const today = todayISO(), yesterday = addDays(today, -1);
let seen: ToastState[] = []; let stop = () => {};
beforeEach(() => { localStorage.clear(); resetToasts(); seen = []; stop = subscribeToast((t) => { if (t) seen.push(t); }); });
afterEach(() => stop());
const undo = () => seen.find((t) => t.actionLabel === "Undo");

async function mount(tasks: [string, string][]) {
  const user = "wave-" + Math.random().toString(36).slice(2);
  const store = new Store(new InMemoryAdapter());
  const svc = new TasksService(store, user);
  const ids: string[] = [];
  for (const [t, due] of tasks) ids.push((await svc.createTask(t, { due }))!);
  render(<NotesProvider userId={user} store={store}><TasksFlow /></NotesProvider>);
  await screen.findAllByLabelText(/^More Actions for /, {}, { timeout: 4000 });
  return { svc, ids };
}

describe("M066: nothing moves until he picks its day", () => {
  it("lists only what is behind and unfinished", () => {
    const t = (id: string, data: object) => ({ id, data: { text: id, done: false, ...data } }) as never;
    expect(unfinished([t("late", { due: yesterday }), t("done", { due: yesterday, done: true }), t("now", { due: today }), t("free", {})], today).map((x) => x.id)).toEqual(["late"]);
  });
  it("a chip moves one task, a second tap puts its old day back, and the other is untouched", async () => {
    const onMove = vi.fn(async () => true), onPutBack = vi.fn(async () => true);
    render(<UnfinishedSheet today={today} onMove={onMove} onPutBack={onPutBack} onOpen={() => {}} onClose={() => {}}
      tasks={[{ id: "a", text: "send invoice", prevDue: yesterday, slips: 0 }, { id: "b", text: "call bank", prevDue: yesterday, slips: 0 }]} />);
    expect(onMove).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getAllByText("Tomorrow")[0]!); });
    expect(onMove.mock.calls).toEqual([["a", addDays(today, 1)]]);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-label", "1 Unfinished Task");
    await act(async () => { fireEvent.click(screen.getAllByText("Tomorrow")[0]!); });
    expect(onPutBack).toHaveBeenCalledWith("a");
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-label", "2 Unfinished Tasks");
  });
  it("a move that did not land stays unfinished", async () => {
    render(<UnfinishedSheet today={today} onMove={async () => false} onPutBack={async () => true} onOpen={() => {}} onClose={() => {}} tasks={[{ id: "a", text: "send invoice", prevDue: yesterday, slips: 0 }]} />);
    await act(async () => { fireEvent.click(screen.getByText("Today")); });
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-label", "1 Unfinished Task");
  });
});

describe("fine:78: what it waits on", () => {
  it("never offers a task that is already waiting on this one", () => {
    const t = (id: string, data: object = {}) => ({ id, data: { text: id, done: false, ...data } }) as never;
    const me = t("me");
    const onPick = vi.fn();
    render(<BlockingTaskSheet task={me} tasks={[me, t("permit"), t("slab", { blockedBy: { at: 1,  what: "me", taskId: "me" } })]} onPick={onPick} onClose={() => {}} />);
    expect(screen.queryByText("Slab")).toBeNull();
    fireEvent.click(screen.getByText("Permit"));
    expect(onPick.mock.calls[0]![0].id).toBe("permit");
  });
});

describe("the list", () => {
  it("fine:32: the view is kept, and a word this build does not know falls back", () => {
    writeTasksView({ filter: "all", group: "due" });
    expect(readTasksView()).toEqual({ filter: "all", area: "all", group: "due" });
    localStorage.setItem("haigen.tasks.view.v1", JSON.stringify({ filter: "nope", group: 4 }));
    expect(readTasksView()).toEqual({ filter: "today", area: "all", group: "none" });
  });
  it("M024 and M057: the row's visible menu moves a task to tomorrow, and Undo puts its day back", async () => {
    const { svc, ids } = await mount([["send invoice", today], ["call bank", today]]);
    fireEvent.click(screen.getByLabelText("More Actions for Send Invoice"));
    fireEvent.click(screen.getByText(/^(Snooze|Tomorrow|Move to Tomorrow)$/, { selector: ".action-sheet button" }));
    await waitFor(async () => expect((await svc.task(ids[0]!))!.due).toBe(addDays(today, 1)));
    await waitFor(() => expect(undo()).toBeTruthy());
    await act(async () => { await undo()!.onAction!(); });
    expect((await svc.task(ids[0]!))!.due).toBe(today);
  });
  it("fine:33 and M057: Select is in the bar, and finishing several can be undone", async () => {
    const host = document.createElement("div"); host.id = "select-bar-host"; document.body.appendChild(host);
    const { svc, ids } = await mount([["send invoice", today], ["call bank", today]]);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    for (const n of ["Send Invoice", "Call Bank"]) fireEvent.click(await screen.findByLabelText("Select " + n));
    fireEvent.click(await screen.findByText("Mark Done"));
    await waitFor(async () => expect((await svc.task(ids[1]!))!.done).toBe(true));
    await waitFor(() => expect(undo()).toBeTruthy());
    await act(async () => { await undo()!.onAction!(); });
    expect(await Promise.all(ids.map(async (i) => (await svc.task(i))!.done))).toEqual([false, false]);
    host.remove();
  });
});
