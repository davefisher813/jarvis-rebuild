// @vitest-environment jsdom
// 10/10 ITEM 11 (Astra): "Take AI offline at 11:59 pm. Say tomorrow morning, restore two days later. Show the original intended date
// and offer recovery. No stale action, silent drop or duplicate."
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useChat, useSchedule, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { LATER_WORDS, laterOpen, readLater, type Later } from "./later";
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { addDays, todayISO } from "../schedule/calendar";
import type { AIService } from "../ai/AIService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));

let failChat = false;
class Adapter extends InMemoryAdapter {
  override async create(...a: Parameters<InMemoryAdapter["create"]>) {
    if (failChat && (a[2] as { role?: string }).role === "jarvis") throw Object.assign(new Error("permission denied"), { code: "42501" });
    return super.create(...a);
  }
}
let sched: ReturnType<typeof useSchedule> | null = null, tasks: ReturnType<typeof useTasks> | null = null, chat: ReturnType<typeof useChat> | null = null;
function Grab() { sched = useSchedule(); tasks = useTasks(); chat = useChat(); return null; }
let n = 0, user = "", store: Store;
const open = async (fresh = true) => {
  if (fresh) { user = "later-" + ++n; store = new Store(new Adapter()); writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 }); }
  render(<NotesProvider userId={user} store={store}><Grab /><ChatFlow /></NotesProvider>);
  await waitFor(() => expect(chat).not.toBeNull());
};
const type = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const settle = (ms = 400) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmt = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
// A line the app cannot read by itself, about a day. The one that stood here ("tell Marco about the plan tomorrow morning and book the court") is
// two tasks read in code since 26 December 2026, with the AI off as well, and "sort the garage thing out somehow tomorrow morning" is one.
const LINE = "put a pin in the uniform thing tomorrow morning";
/** What an open line of his says now: it is held, and goes by itself (item 9: "No 'try again' dead ends"). */
const HELD = /^Holding this/;

beforeEach(() => { cleanup(); sched = null; chat = null; failChat = false; ai.available = false; ai.complete.mockReset(); ai.completeTurn.mockReset(); toast.show.mockReset(); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); });

describe("read against the day he said it", () => {
  const said: Later = { text: "Dinner with Sam tomorrow at 7pm", saidAt: "2026-03-10T23:59:00.000Z", day: "2026-03-10", clock: "23:59" };
  it("means the day after he said it, not the day after it is read", () => {
    expect(readLater(said, "2026-03-10", "23:59")).toMatchObject({ meant: "2026-03-11", start: "19:00", stale: false, run: "Dinner with Sam 3/11 at 7:00 PM" });
    expect(readLater(said, "2026-03-11", "09:00")).toMatchObject({ meant: "2026-03-11", stale: false, run: "Dinner with Sam 3/11 at 7:00 PM" });
  });
  it("is stale once that day, or that time today, is behind him: nothing is left to run", () => {
    expect(readLater(said, "2026-03-12", "09:00")).toMatchObject({ meant: "2026-03-11", stale: true, run: null });
    expect(readLater(said, "2026-03-11", "19:30")).toMatchObject({ stale: true, run: null });
  });
  it("a line the app is not sure of goes to the model with when it was said, never bare", () => {
    const r = readLater({ ...said, text: "put a pin in the thing with Marco in two days" }, "2026-03-12", "09:00");
    expect(r.stale).toBe(false);
    expect(r.run).toContain("put a pin in the thing with Marco in two days\n(I said this on Tue, Mar 10, 11:59 PM.");
    expect(r.run).toContain("If that has passed, ask me before doing anything");
  });
});

describe("Astra's pass test, in the conversation", () => {
  it("AI off at 11:59 PM, 'tomorrow morning', back two days later: the day it meant is shown, nothing is done on a stale day, nothing is dropped or doubled", async () => {
    // 11:59 PM, two days ago. Only the clock is faked: timers run.
    const then = new Date(); then.setDate(then.getDate() - 2); then.setHours(23, 59, 0, 0);
    vi.useFakeTimers({ toFake: ["Date"], now: then });
    await open();
    await type(LINE);
    await screen.findByText(HELD);
    const kept = laterOpen(await chat!.list());
    expect(kept).toHaveLength(1);
    expect(kept[0]!.later).toMatchObject({ text: LINE, day: iso(then), clock: "23:59", why: "off" });
    // No Try Again that would read it against another day, and nothing made.
    expect(screen.queryByRole("button", { name: "Try Again" })).toBeNull();
    expect(await tasks!.listTasks()).toHaveLength(0);
    expect(screen.queryByRole("group", { name: "Saved for Later" })).toBeNull();
    cleanup();

    // Two days later, the app is opened again and the AI is back.
    vi.useRealTimers();
    ai.available = true;
    ai.completeTurn.mockResolvedValue({ text: "ok", toolCalls: [], stop: "end_turn" });
    await open(false);
    const card = await screen.findByRole("group", { name: "Saved for Later" });
    const meant = new Date(then); meant.setDate(meant.getDate() + 1);
    expect(card).toHaveTextContent(`“${LINE}”`);
    expect(card).toHaveTextContent(`Said ${fmt(iso(then))}, 11:59 PM`);
    expect(card).toHaveTextContent(`Meant ${fmt(iso(meant))}`);
    expect(card).toHaveTextContent("That Has Passed");
    // The only way forward is his own: say it again, or drop it. Never "do it".
    expect(screen.queryByRole("button", { name: "Do It Now" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Say It Again" }));
    await screen.findByText("Back in the box · Say it again with the new day");
    await waitFor(() => expect(screen.getByPlaceholderText("Ask, Tell or Paste")).toHaveValue(LINE));
    // Nothing was done with the stale words: the model was not asked, nothing was made, and the card is gone for good.
    expect(ai.completeTurn).not.toHaveBeenCalled();
    expect(ai.complete).not.toHaveBeenCalled();
    expect(await tasks!.listTasks()).toHaveLength(0);
    expect(await sched!.listEvents()).toHaveLength(0);
    expect(screen.queryByRole("group", { name: "Saved for Later" })).toBeNull();
    expect(laterOpen(await chat!.list())).toHaveLength(0);
    cleanup();
    await open(false);
    await settle();
    expect(screen.queryByRole("group", { name: "Saved for Later" })).toBeNull();
  }, 30_000);

  it("a line whose day is still ahead is done once, on the day it meant, however often he taps", async () => {
    const then = new Date(); then.setDate(then.getDate() - 1); then.setHours(23, 59, 0, 0);
    vi.useFakeTimers({ toFake: ["Date"], now: then });
    await open();
    // Said yesterday at 11:59 PM about "Thursday next week": still ahead today. Kept by hand, as the app keeps it.
    const ahead = addDays(iso(then), 9);
    const [, mo, d] = ahead.split("-").map(Number);
    await act(async () => { await chat!.appendSaved({ role: "jarvis", text: LATER_WORDS, provenance: { kind: "records", later: { text: `Dinner with Sam ${mo}/${d} at 7pm`, saidAt: then.toISOString(), day: iso(then), clock: "23:59" } } }); });
    cleanup();
    vi.useRealTimers();
    ai.available = true;
    await open(false);
    const card = await screen.findByRole("group", { name: "Saved for Later" });
    expect(card).toHaveTextContent(`Meant ${fmt(ahead)}, 7:00 PM`);
    expect(card).not.toHaveTextContent("That Has Passed");
    const go = screen.getByRole("button", { name: "Do It Now" });
    fireEvent.click(go); fireEvent.click(go);
    await screen.findByText(/^Saved: /);
    await settle();
    expect((await sched!.listEvents()).map((e) => [e.data.title, e.data.date, e.data.start])).toEqual([["Dinner with Sam", ahead, "19:00"]]);
    expect(laterOpen(await chat!.list())).toHaveLength(0);
  }, 30_000);

  it("says Saved for later only once it is saved; a write that does not land gives him his words back", async () => {
    await open();
    failChat = true;
    await type(LINE);
    await waitFor(() => expect(screen.getByPlaceholderText("Ask, Tell or Paste")).toHaveValue(LINE));
    expect(screen.queryByText(LATER_WORDS)).toBeNull();
    failChat = false;
    expect(laterOpen(await chat!.list())).toHaveLength(0);
  });

  it("the same words said again while the AI is still off are kept once", async () => {
    await open();
    await type(LINE);
    await screen.findByText(HELD);
    await type(LINE);
    await screen.findByText(/^I have that one already/);
    expect(laterOpen(await chat!.list())).toHaveLength(1);
  });

  it("filed by hand meanwhile, it is not offered again", async () => {
    await open();
    await type("put a pin in the uniform thing");
    await screen.findByText(HELD);
    fireEvent.click(await screen.findByRole("button", { name: "Save as Task" }));
    await waitFor(async () => expect(await tasks!.listTasks()).toHaveLength(1));
    await settle();
    expect(laterOpen(await chat!.list())).toHaveLength(0);
  });

  // Held past the day it was about, it is not done and not dropped: it is put to him, and going by itself is over.
  it("dropping one says so and saves nothing", async () => {
    const then = new Date(); then.setDate(then.getDate() - 2); then.setHours(10, 0, 0, 0);
    vi.useFakeTimers({ toFake: ["Date"], now: then });
    await open();
    await type(LINE);
    await screen.findByText(HELD);
    cleanup();
    vi.useRealTimers();
    ai.available = true;
    await open(false);
    await screen.findByRole("group", { name: "Saved for Later" });
    fireEvent.click(screen.getByRole("button", { name: "Drop It" }));
    await screen.findByText("Dropped · Nothing was saved");
    expect(ai.completeTurn).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: "Saved for Later" })).toBeNull();
  });

  it("local capture and reading stay available with the AI off", async () => {
    await open();
    await type("Dinner with Sam tomorrow at 7pm");
    await screen.findByText(/^Saved: /);
    await type("what's on tomorrow?");
    await screen.findByText(/Dinner with Sam · 7:00 PM/);
    expect(todayISO()).toBe(iso(new Date()));
  });
});
