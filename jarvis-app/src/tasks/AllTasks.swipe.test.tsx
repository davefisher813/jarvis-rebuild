// @vitest-environment jsdom
// WHAT HE IS WAITING ON SWIPES TOO (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense."). On All
// Tasks a Waiting line stands among task rows that swipe. A swipe right marks it Handled, which is the first button on the sheet its tap opens,
// and its Undo reopens it. It has no delete, so it does not move left.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "./TasksService";
import TasksFlow from "./TasksFlow";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

vi.mock("../more/SettingsGuest", () => ({ default: () => null }));

let seen: ToastState[] = [];
let stop: () => void = () => {};
beforeEach(() => { localStorage.clear(); resetToasts(); seen = []; stop = subscribeToast((t) => { if (t) seen.push(t); }); });
afterEach(() => stop());

const world = () => { const userId = "all-swipe-" + Math.random().toString(36).slice(2), store = new Store(new InMemoryAdapter()); return { userId, store, svc: new TasksService(store, userId), waiting: new WaitingService(store, userId) }; };
const mount = (w: ReturnType<typeof world>) => render(<NotesProvider userId={w.userId} store={w.store}><TasksFlow all /></NotesProvider>);
const swipe = (el: Element, dx: number) => {
  fireEvent.touchStart(el, { touches: [{ clientX: 120, clientY: 120 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: 120 + dx, clientY: 120 }] });
  fireEvent.touchEnd(el);
};
const lineOf = (name: string) => screen.getByText(name).closest(".swipe-row") as HTMLElement;

describe("All Tasks: a Waiting line swipes right to Handled", () => {
  it("the swipe marks it handled, says so with Undo, and Undo reopens it", async () => {
    const w = world();
    await w.svc.createTask("Call the Bank");
    const id = await w.waiting.create({ title: "The Signed Roster", waitingFor: "the signed roster", counterpartyDisplay: "Coach Miller", status: "open", startedAt: new Date().toISOString() });
    mount(w);
    await screen.findByText("The Signed Roster");
    const line = lineOf("The Signed Roster");
    expect(line.parentElement!.querySelector(".task-done-rail")).toHaveTextContent("Handled");
    expect(line.parentElement!.querySelector(".task-del"), "it has no delete, so no tray").toBeNull();
    swipe(line, 70);
    await waitFor(async () => expect((await w.waiting.get(id))!.data.status).toBe("resolved"));
    expect((await w.waiting.get(id))!.data.evidence?.kind).toBe("word");
    await waitFor(() => expect(screen.queryByText("The Signed Roster")).not.toBeInTheDocument());
    const said = seen[seen.length - 1]!;
    expect(said.message).toBe("Marked Handled");
    expect(said.actionLabel).toBe("Undo");
    await said.onAction!();
    await waitFor(async () => expect((await w.waiting.get(id))!.data.status).toBe("open"));
    expect(await screen.findByText("The Signed Roster")).toBeInTheDocument();
  });

  it("the same finish is there without a swipe: a tap opens the sheet, and Mark Handled is on it", async () => {
    const w = world();
    const id = await w.waiting.create({ title: "The Signed Roster", waitingFor: "the signed roster", counterpartyDisplay: "Coach Miller", status: "open", startedAt: new Date().toISOString() });
    mount(w);
    fireEvent.click(await screen.findByText("The Signed Roster"));
    fireEvent.click(await screen.findByRole("button", { name: "Mark Handled" }));
    await waitFor(async () => expect((await w.waiting.get(id))!.data.status).toBe("resolved"));
    expect(seen[seen.length - 1]!.actionLabel).toBe("Undo");
  });

  it("a short pull and a pull to the left change nothing", async () => {
    const w = world();
    const id = await w.waiting.create({ title: "The Signed Roster", waitingFor: "the signed roster", counterpartyDisplay: "Coach Miller", status: "open", startedAt: new Date().toISOString() });
    mount(w);
    await screen.findByText("The Signed Roster");
    swipe(lineOf("The Signed Roster"), 30);
    swipe(lineOf("The Signed Roster"), -90);
    await new Promise((r) => setTimeout(r, 30));
    expect((await w.waiting.get(id))!.data.status).toBe("open");
    expect(seen).toEqual([]);
  });
});
