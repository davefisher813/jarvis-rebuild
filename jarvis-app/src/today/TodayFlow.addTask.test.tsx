// @vitest-environment jsdom
// E9 (the easy-for-users list, 28 December 2026): "An empty Full Day gives the one next step. No swipe tip until there is a task to
// swipe. The page ends in 'Add a Task', as an area page already ends in 'Add to ...'."
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { GoogleSessionProvider } from "../connections/google/GoogleSession";
import { makeFakeGoogleApi } from "../connections/google/fakeApi";
import { todayISO } from "../schedule/calendar";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "../tasks/TasksService";
import TodayFlow from "./TodayFlow";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

function mount(userId: string, store: Store) {
  return render(
    <NotesProvider userId={userId} store={store}>
      <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
        <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
      </GoogleSessionProvider>
    </NotesProvider>,
  );
}

describe("Full Day on an account with nothing in it", () => {
  beforeEach(() => { localStorage.clear(); });
  afterEach(() => cleanup());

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
