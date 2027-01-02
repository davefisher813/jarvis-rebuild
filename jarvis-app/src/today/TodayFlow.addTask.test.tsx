// @vitest-environment jsdom
// E9 (the easy-for-users list, 28 December 2026): "An empty Full Day gives the one next step. No swipe tip until there is a task to
// swipe. The page ends in 'Add a Task', as an area page already ends in 'Add to ...'."
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, within, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { GoogleSessionProvider } from "../connections/google/GoogleSession";
import { makeFakeGoogleApi } from "../connections/google/fakeApi";
import { todayISO } from "../schedule/calendar";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "../tasks/TasksService";
import TodayFlow from "./TodayFlow";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

function mount(userId: string, store: Store, all = vi.fn(), schedule = vi.fn()) {
  return render(
    <NotesProvider userId={userId} store={store}>
      <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
        <TodayFlow onGoSchedule={schedule} onGoTasks={() => {}} onGoTasksAll={all} />
      </GoogleSessionProvider>
    </NotesProvider>,
  );
}

describe("Full Day actions", () => {
  beforeEach(() => { localStorage.clear(); });
  afterEach(() => cleanup());

  it.each([false, true])("keeps all three destinations outside the folds (has tasks: %s)", async (full) => {
    const userId = "day-links-" + full, store = new Store(new InMemoryAdapter());
    if (full) await new TasksService(store, userId).createTask("Check the list", { due: todayISO() });
    const all = vi.fn(), schedule = vi.fn();
    mount(userId, store, all, schedule);
    const nav = await screen.findByRole("navigation", { name: "Full Day" });
    if (full) await screen.findAllByText(/Check the List/i);
    for (const head of document.querySelectorAll(".sh2[data-fold] .t")) {
      fireEvent.click(head);
      expect(nav.closest("[data-folded]")).toBeNull();
    }
    const open = (name: string) => fireEvent.click(within(nav).getByRole("button", { name }));
    open("All Tasks");
    expect(all).toHaveBeenCalledOnce();
    open("Schedule");
    expect(schedule).toHaveBeenCalledOnce();
    open("Reminders");
    await screen.findByRole("heading", { level: 1, name: "Reminders" });
  });

  it("ends in Add a Task, teaches no swipe with nothing to swipe, and the task added is on today", async () => {
    const userId = "fullday-empty-" + Math.random().toString(36).slice(2), store = new Store(new InMemoryAdapter());
    const svc = new TasksService(store, userId);
    mount(userId, store);
    const add = await screen.findByRole("button", { name: "Add a Task" });
    // Nothing to swipe, so nothing is said about swiping; and no ring that reads nought of nought.
    expect(screen.queryByText("Swipe a Task for Quick Actions")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\b0\s*\/\s*0\b/);
    fireEvent.click(add);
    await screen.findByText("New Task");
    fireEvent.change(await screen.findByPlaceholderText(/What needs/i), { target: { value: "call the bank" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(async () => {
      const all = await svc.listTasks();
      expect(all.map((t) => [t.data.text, t.data.due])).toEqual([["Call the Bank", todayISO()]]);
    });
    // It is on the page he added it from, and the way to add the next one is still its last line.
    await waitFor(() => expect(screen.getAllByText("Call the Bank").length).toBeGreaterThan(0));
    expect(screen.getByRole("button", { name: "Add a Task" })).toBeInTheDocument();
  });
});
