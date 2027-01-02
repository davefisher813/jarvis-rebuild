// @vitest-environment jsdom
// Dave, 30 December 2026, on his phone: "I had to click the done box 6 times
// for this to clear." The recording shows why: the tick filled, then EMPTIED
// again while the row still stood there (the row cleared its optimistic tick
// on a 600ms timer, before the write and reload had landed), and the re-taps
// that invited flipped the task back open, because the ring's completion was
// toggleDone, a flip. This test slows the completion write so the whole
// window is open, then taps the way he did: once, sees the tick hold, taps
// again while it is still saving. One completion must land, exactly once.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "./TasksService";
import TasksFlow from "./TasksFlow";
import { todayISO } from "./grouping";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

let seen: ToastState[] = [];
let stop: () => void = () => {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("TasksFlow: the done box takes one tap (Dave's six taps, 30 December 2026)", () => {
  beforeEach(() => {
    localStorage.clear();
    resetToasts();
    seen = [];
    stop = subscribeToast((t) => { if (t) seen.push(t); });
  });
  afterEach(() => { stop(); vi.restoreAllMocks(); });

  it("the tick holds while the save is in flight, extra taps change nothing, and one completion lands", async () => {
    const userId = "tasks-checkbox-" + Math.random().toString(36).slice(2);
    const store = new Store(new InMemoryAdapter());
    const svc = new TasksService(store, userId);
    const id = (await svc.createTask("Schedule Winter Practices", { due: todayISO() }))!;
    // Slow ONLY the completion write, so the save is still travelling long
    // after the row's 600ms ceremony has fired the toggle.
    const real = store.update.bind(store);
    vi.spyOn(store, "update").mockImplementation(async (o, i, patch) => {
      const p = patch as Record<string, unknown>;
      if ("done" in p || "lastDone" in p) await sleep(1500);
      return real(o, i, patch);
    });
    render(
      <NotesProvider userId={userId} store={store}>
        <TasksFlow />
      </NotesProvider>,
    );
    const row = () => screen.getByText("Schedule Winter Practices").closest(".task-row") as HTMLElement;
    const check = () => within(row()).getByRole("checkbox");
    await waitFor(() => expect(row()).toBeInTheDocument());

    fireEvent.click(check());
    expect(check()).toHaveAttribute("aria-checked", "true");
    // Past the old 600ms clearing point, with the write still in flight: the
    // tick must still be filled. On the old code it had emptied again here,
    // which is what read to Dave as a tap that did not take.
    await sleep(1000);
    expect(check(), "the tick emptied again while the save was still in flight").toHaveAttribute("aria-checked", "true");
    expect((await svc.task(id))!.done).toBe(false); // the write has not landed yet
    // The re-taps his recording shows: they must not flip it back open.
    fireEvent.click(check());
    fireEvent.click(check());

    await waitFor(async () => expect((await svc.task(id))!.done).toBe(true), { timeout: 8000 });
    await waitFor(() => expect(screen.queryByText("Schedule Winter Practices")).not.toBeInTheDocument(), { timeout: 8000 });
    expect(seen.filter((t) => t.message === "Task Completed")).toHaveLength(1);
    expect((await svc.task(id))!.done).toBe(true);
  }, 20000);
});
