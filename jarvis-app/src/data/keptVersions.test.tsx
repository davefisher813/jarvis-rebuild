// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InMemoryAdapter, Store, type ItemData } from "@core";
import { CachedAdapter } from "./CachedAdapter";
import { queuePersistence } from "./store";
import { NotesProvider } from "./NotesProvider";
import { keepVersion, readKept } from "./keptVersions";
import PendingMark from "../shared/PendingMark";
import ToastHost from "../shared/ToastHost";
import { resetToasts } from "../shared/toast";

// M048 "Save draft locally > Show pending > Confirm server save", fine:56 "Compare both before merging", M096 "Show pending beside each
// change > Retry" (Dave, 22 December 2026). The store is built as production builds it: the cache wrapper around the adapter.
const U = "u1";
const HOUR = 3_600_000;
function rig() {
  let now = Date.now();
  const inner = new InMemoryAdapter(() => now);
  const store = new Store(new CachedAdapter(inner, undefined, keepVersion), queuePersistence(U));
  return { inner, store, at: (t: number) => { now = t; } };
}
/** One task, edited with no signal, then changed on another device before the replay. */
async function refused(mine: ItemData, theirs: ItemData) {
  const r = rig();
  const id = await r.store.create(U, "task", { text: "Call Sam" });
  r.store.goOffline();
  await r.store.update(U, id, mine);
  r.at(Date.now() + HOUR);
  await r.inner.apply(U, id, theirs);
  return { ...r, id };
}
beforeEach(() => { localStorage.clear(); resetToasts(); });
afterEach(() => { cleanup(); act(() => resetToasts()); });

describe("an older edit refused at the replay", () => {
  it("leaves the newer record alone and keeps his version beside it", async () => {
    const { store, inner, id } = await refused({ text: "Call Sam at Noon" }, { text: "Call Sam Tomorrow" });
    await store.reconnect();
    expect((await inner.read(U, id))!.data.text).toBe("Call Sam Tomorrow");
    expect(readKept(U)).toMatchObject([{ id, mine: { text: "Call Sam at Noon" }, saved: { text: "Call Sam Tomorrow" } }]);
  });

  it("is no conflict when the record already says it (a replay whose first answer was lost)", async () => {
    const { store } = await refused({ text: "Same Words" }, { text: "Same Words" });
    const told: number[] = [];
    store.onKeptNewer((n) => told.push(n));
    await store.reconnect();
    expect(readKept(U)).toEqual([]);
    expect(told).toEqual([]);
  });

  it("asks him to compare, shows both, and Use Mine saves his", async () => {
    const { store, inner, id } = await refused({ text: "Call Sam at Noon" }, { text: "Call Sam Tomorrow" });
    render(<NotesProvider userId={U} store={store}><ToastHost /></NotesProvider>);
    await act(async () => { await store.reconnect(); });
    fireEvent.click(await screen.findByRole("button", { name: "Compare" }));
    screen.getByText("Call Sam at Noon");
    expect(screen.getAllByText("Call Sam Tomorrow").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Use Mine" }));
    await waitFor(async () => expect((await inner.read(U, id))!.data.text).toBe("Call Sam at Noon"));
    await waitFor(() => expect(readKept(U)).toEqual([]));
  });

  it("Keep What Is Saved drops his version and writes nothing", async () => {
    const { store, inner, id } = await refused({ text: "Call Sam at Noon" }, { text: "Call Sam Tomorrow" });
    render(<NotesProvider userId={U} store={store}><ToastHost /></NotesProvider>);
    await act(async () => { await store.reconnect(); });
    fireEvent.click(await screen.findByRole("button", { name: "Compare" }));
    fireEvent.click(screen.getByText("Keep What Is Saved"));
    expect(readKept(U)).toEqual([]);
    expect((await inner.read(U, id))!.data.text).toBe("Call Sam Tomorrow");
  });
});

describe("the pending mark", () => {
  it("stands on the row whose change is held, on no other, and a tap syncs it", async () => {
    const { store, inner } = rig();
    const a = await store.create(U, "task", { text: "Held" });
    const b = await store.create(U, "task", { text: "Synced" });
    render(<NotesProvider userId={U} store={store}><PendingMark id={a} what="Held" /><PendingMark id={b} what="Synced" /></NotesProvider>);
    expect(screen.queryByText("Pending")).toBeNull();
    await act(async () => { store.goOffline(); await store.update(U, a, { text: "Held Edit" }); });
    fireEvent.click(screen.getByRole("button", { name: "Not Synced Yet, Try Held Again" }));
    expect(screen.queryByRole("button", { name: /Try Synced/ })).toBeNull();
    await waitFor(() => expect(screen.queryByText("Pending")).toBeNull());
    expect((await inner.read(U, a))!.data.text).toBe("Held Edit");
  });
});
