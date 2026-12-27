// @vitest-environment jsdom
// 10/10 ITEM 10 (Astra): "Simulate a provider accepting a write then losing its reply. No duplicate. Change the record elsewhere
// before Undo. Show the conflict and preserve the newer edit. A model's claim alone never marks work done."
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useSchedule, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { powerKey, type Power } from "./power";
import { writeMirror } from "../data/SettingsService";
import { addDays, todayISO } from "../schedule/calendar";
import type { AIService } from "../ai/AIService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));

// A provider that takes the write and then loses its answer: the row is in, and the caller is told it failed.
let lose: { type: string; how: "drop" | "timeout"; left: number } | null = null;
class Lossy extends InMemoryAdapter {
  override async create(...a: Parameters<InMemoryAdapter["create"]>) {
    const id = await super.create(...a);
    if (lose && lose.left > 0 && a[1] === lose.type) {
      lose.left--;
      throw lose.how === "drop" ? new TypeError("Load failed") : Object.assign(new Error("upstream request timeout"), { status: 504 });
    }
    return id;
  }
}
let sched: ReturnType<typeof useSchedule> | null = null, tasks: ReturnType<typeof useTasks> | null = null;
function Grab() { sched = useSchedule(); tasks = useTasks(); return null; }
let n = 0;
const open = async (power: Partial<Power> = { eventAdd: "free", eventMove: "free" }) => {
  const user = "proof-" + ++n;
  writeMirror(powerKey(user), { value: power, updatedAt: 0 });
  render(<NotesProvider userId={user} store={new Store(new Lossy())}><Grab /><ChatFlow /></NotesProvider>);
  await waitFor(() => expect(sched).not.toBeNull());
};
const type = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const settle = (ms = 500) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const titles = async () => (await sched!.listEvents()).map((e) => e.data.title);
// On the line itself, for as long as the change can still be taken back.
const undo = () => fireEvent.click(screen.getAllByRole("button", { name: "Undo" }).at(-1)!);
const TOMORROW = addDays(todayISO(), 1);

beforeEach(() => { cleanup(); sched = null; lose = null; ai.available = false; ai.complete.mockReset(); ai.completeTurn.mockReset(); toast.show.mockReset(); localStorage.clear(); });

describe("a write the provider took and then lost the answer to", () => {
  it.each(["drop", "timeout"] as const)("is never made twice, however he retries (%s)", async (how) => {
    await open();
    lose = { type: "event", how, left: 1 };
    await type("Dinner with Sam tomorrow at 7pm");
    await settle();
    // Whatever the thread says, he does the natural thing: taps Try Again if it is offered, or says it again.
    const said = [...document.querySelectorAll(".chat-thread .chat-jarvis")].map((e) => e.textContent).join(" | ");
    const again = screen.queryByRole("button", { name: "Try Again" });
    if (again) fireEvent.click(again); else if (!/Saved: /.test(said)) await type("Dinner with Sam tomorrow at 7pm");
    await settle();
    expect(await titles()).toEqual(["Dinner with Sam"]);
  });

  it("says a change is on this phone, never Done, until it has gone up", async () => {
    await open();
    lose = { type: "event", how: "drop", left: 1 };
    await type("Dinner with Sam tomorrow at 7pm");
    await screen.findByText(/^Saved: /);
    expect(await screen.findByText("On This Phone · Goes Up When You’re Back Online")).toBeInTheDocument();
    expect(screen.queryByText("Done")).toBeNull();
  });

  it("says Done for a change read back from his records", async () => {
    await open();
    await type("Dinner with Sam tomorrow at 7pm");
    await screen.findByText(/^Saved: /);
    expect(await screen.findByText("Done")).toHaveClass("good");
  });
});

describe("Undo after the record was changed somewhere else", () => {
  it("a moved event edited since is left as it is, and the thread says so", async () => {
    await open();
    let id = "";
    await act(async () => { id = (await sched!.createEvent("Dinner with Marco", { date: TOMORROW, start: "19:00" }))!; });
    await type("move dinner with Marco to 8pm");
    await screen.findByText(/^Moved Dinner with Marco/);
    // Elsewhere (the Schedule page, another device): he moves it again.
    await act(async () => { await sched!.editTime(id, "21:30"); });
    await act(async () => { undo(); });
    await screen.findByText(/Dinner with Marco Changed Since · Undo Left It Alone/);
    expect((await sched!.event(id))!.start).toBe("21:30");
  });

  it("an event he just added and then edited is not deleted by Undo", async () => {
    await open();
    await type("Dinner with Sam tomorrow at 7pm");
    await screen.findByText(/^Saved: /);
    const ev = (await sched!.listEvents())[0]!;
    await act(async () => { await sched!.editTime(ev.id, "20:15"); });
    await act(async () => { undo(); });
    await screen.findByText(/Dinner with Sam Changed Since · Undo Left It Alone/);
    expect((await sched!.event(ev.id))!.start).toBe("20:15");
  });

  it("untouched, the same Undo puts it back", async () => {
    await open();
    let id = "";
    await act(async () => { id = (await sched!.createEvent("Dinner with Marco", { date: TOMORROW, start: "19:00" }))!; });
    await type("move dinner with Marco to 8pm");
    await screen.findByText(/^Moved Dinner with Marco/);
    await act(async () => { undo(); });
    await screen.findByText(/^Undone, Dinner with Marco Is Back/);
    expect((await sched!.event(id))!.start).toBe("19:00");
  });
});

describe("a model's claim alone never marks work done", () => {
  it("'Done, I completed it' with no tool call changes nothing and is not shown as done", async () => {
    ai.available = true;
    await open();
    let id = "";
    await act(async () => { id = (await tasks!.createTask("Call the plumber"))!; });
    ai.completeTurn.mockResolvedValue({ text: "Done. I marked Call the plumber as complete and moved your dinner to 8.", toolCalls: [], stop: "end_turn" });
    // His plain words for it ("the plumber thing is sorted, tick it off for me") are ticked off by the app itself. This one only the model can read.
    await type("you know that thing with the plumber, we're good on that now");
    await settle(800);
    expect((await tasks!.task(id))!.done).toBeFalsy();
    expect(screen.queryByText(/I marked Call the plumber as complete/)).toBeNull();
  });
});
