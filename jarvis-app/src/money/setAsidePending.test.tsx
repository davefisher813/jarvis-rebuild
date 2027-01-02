// @vitest-environment jsdom
// PENDING ON A SET-ASIDE (M096 "Show pending beside each change > Retry"; fine:48; Dave, 28 December 2026: "Pending on day card rows and
// set-asides"). A set-aside is an entry inside the profile record, not a row that saves by itself, which is why it had no mark: the held ids
// can only say the profile is waiting. It wears Pending while a held save of the profile changes THAT set-aside, and every set-aside does
// where the server's copy is not on the phone to compare against. The real page, a real Store taken offline.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Store, InMemoryAdapter } from "@core";
import { NotesProvider, useProfile, useTasks } from "../data/NotesProvider";
import { publishHeld } from "../data/heldRows";
import { writePreload, clearPreload } from "../data/preloadCache";
import MoneyFlow from "./MoneyFlow";
import { todayISO } from "../tasks/grouping";
import { resetToasts } from "../shared/toast";

vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: false, complete: async () => "" }) }));
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

const OWNER = "set-aside-1";
const GAS = { id: "env_gas", name: "Gas", amount: 120 };

function Seeded() {
  const profile = useProfile();
  const tasks = useTasks();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      await profile.save({ template: "personal", payday: { amount: 500, next: todayISO(), freq: "biweekly" as const }, envelopes: [GAS] });
      // One bill, so the page is past its empty state and the half that holds Set Aside is drawn.
      await tasks.recreateFrom({ text: "Rent", category: "", done: false, bill: { amount: 100 } });
      setReady(true);
    })();
  }, [profile, tasks]);
  return ready ? <MoneyFlow /> : null;
}

let store: Store;
const mount = () => render(<NotesProvider userId={OWNER} store={store}><Seeded /></NotesProvider>);
const mark = (name: string) => screen.queryByRole("button", { name: `Not Synced Yet, Try ${name} Again` });
/** What the cache holds in the app: the profile as the server last gave it. A held save never reaches it. */
const serverCopy = async () => {
  const row = (await store.listForUser(OWNER, "profile"))[0]!;
  writePreload(OWNER, "profile", [row]);
};
const addGroceries = async () => {
  fireEvent.click(screen.getByText("Set Money Aside"));
  fireEvent.change(screen.getByPlaceholderText("What For"), { target: { value: "Groceries" } });
  fireEvent.change(screen.getAllByPlaceholderText("0")[0]!, { target: { value: "300" } });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
};

beforeEach(() => { localStorage.clear(); clearPreload(); publishHeld([]); resetToasts(); store = new Store(new InMemoryAdapter(), { load: () => [], save: publishHeld }); });
afterEach(cleanup);

describe("a set-aside whose save is still on the phone says Pending", () => {
  it("saved: no mark on any set-aside", async () => {
    mount();
    await waitFor(() => expect(screen.getByText("Gas")).toBeInTheDocument());
    expect(mark("Gas")).toBeNull();
  });

  it("one added while the server cannot be reached: that one says Pending, the one already saved does not, and it clears when the save lands", async () => {
    mount();
    await waitFor(() => expect(screen.getByText("Gas")).toBeInTheDocument());
    await serverCopy();
    act(() => store.goOffline());
    await addGroceries();
    await waitFor(() => expect(mark("Groceries")).toBeInTheDocument());
    expect(mark("Groceries")).toHaveTextContent("Pending");
    expect(mark("Gas"), "Gas did not change: it is not waiting on anything").toBeNull();
    // The amount is still on the row, the mark after it.
    const row = screen.getByText("Groceries").closest(".task-row")!;
    expect(row.querySelector(".money-amt + .row-ctx")).toHaveTextContent("Pending");
    await act(async () => { await store.reconnect(); });
    await waitFor(() => expect(mark("Groceries")).toBeNull());
  });

  it("with no copy of the server's on the phone to compare against, every set-aside says it while the save is held", async () => {
    mount();
    await waitFor(() => expect(screen.getByText("Gas")).toBeInTheDocument());
    act(() => store.goOffline());
    await addGroceries();
    await waitFor(() => expect(mark("Groceries")).toBeInTheDocument());
    expect(mark("Gas")).toBeInTheDocument();
  });

  it("a held save of something else on the profile marks no set-aside", async () => {
    mount();
    await waitFor(() => expect(screen.getByText("Gas")).toBeInTheDocument());
    await serverCopy();
    act(() => store.goOffline());
    const id = (await store.listForUser(OWNER, "profile"))[0]!.id;
    await act(async () => { await store.update(OWNER, id, { name: "Sam" }); });
    expect(mark("Gas")).toBeNull();
  });
});
