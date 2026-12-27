// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useSchedule, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { dayPlus, isoOf } from "../ai/clock";

// THE FREEZE OF 23 DECEMBER 2026, 12:27 AM. Dave asked "What's my schedule tomorrow" on his phone and the chat sat there: "It's just froze not
// doing anything?" A request that never answers and never fails held the whole turn, with Send off and nothing on the screen.
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const never = () => new Promise<never>(() => {});
class Hung extends InMemoryAdapter {
  writes = false; reads = false;
  override create(...a: Parameters<InMemoryAdapter["create"]>) { return this.writes ? never() : super.create(...a); }
  override listForUser(...a: Parameters<InMemoryAdapter["listForUser"]>) { return this.reads ? never() : super.listForUser(...a); }
}
let net: Hung, schedule!: ReturnType<typeof useSchedule>, tasks!: ReturnType<typeof useTasks>;
function Grab() { schedule = useSchedule(); tasks = useTasks(); return null; }
const start = async () => {
  net = new Hung();
  render(<NotesProvider userId="freeze" store={new Store(net)}><Grab /><ChatFlow /></NotesProvider>);
  await act(async () => { await schedule.createEvent("Practice", { date: isoOf(dayPlus(new Date(), 1)), start: "08:30" }); });
};
const ask = async (text: string) => {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
};
/** Time passes in small steps, as it does: a page is only drawn between them, and what waits on the page (his next line going) waits with it. */
const wait = async (ms: number) => { for (let left = ms; left > 0; left -= 250) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(250, left)); }); };
const thread = () => document.querySelector(".chat-thread")!.textContent ?? "";
/** Until it is said, and never past `most`: how long each step takes on a busy machine is not what is being tested. */
const until = async (words: string, most: number) => { for (let left = most; left > 0 && !thread().includes(words); left -= 250) await wait(250); expect(thread()).toContain(words); };

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); ai.complete.mockReset().mockResolvedValue("ok"); ai.completeTurn.mockReset().mockResolvedValue({ text: "ok", toolCalls: [], stop: "end_turn" }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("a question is never left hanging", () => {
  it("answers tomorrow's schedule when the save of his own message never comes back", async () => {
    await start();
    net.writes = true;
    await ask("What's my schedule tomorrow");
    await wait(3_000);
    expect(thread()).toContain("What's my schedule tomorrow");
    expect(thread()).toContain("Practice · 8:30 AM");
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  // His line is held and goes again by itself (26 December 2026: "No 'try again' dead ends."). It was a Try Again he had to come back and tap.
  it("says so, and holds his line, when his records never come back", async () => {
    await start();
    await ask("milk");
    await until("Saved: Milk", 60_000); // how long a save takes on a busy machine is not what is being tested
    await wait(500);
    net.reads = true;
    vi.spyOn(schedule, "eventsOn").mockImplementation(never);
    await ask("What's my schedule tomorrow");
    await wait(700);
    expect(thread()).toContain("Looking…");
    await until("I couldn’t reach your records in time", 30_000);
    expect(thread()).toContain("It goes again by itself");
    expect(screen.getByRole("button", { name: "Try Now" })).toBeInTheDocument();
    // They are back: it is answered in its own line, with nothing more from him.
    net.reads = false;
    vi.mocked(schedule.eventsOn).mockRestore();
    await until("Practice · 8:30 AM", 40_000);
    await wait(500);
    expect(thread()).not.toContain("Holding this");
  });

  // The server went quiet half a second into a save, and "Looking…" stood for good with his next line behind it (found 27 December 2026).
  it("a save that neither lands nor fails is let go of: his line is held, and the line he said after it is answered", async () => {
    await start();
    await ask("milk");
    await wait(300);
    net.reads = true;
    await ask("What's my schedule tomorrow");
    await until("It goes again by itself", 90_000);
    net.reads = false;
    await until("Practice · 8:30 AM", 90_000);
    await wait(3_000);
    expect(thread()).not.toContain("Looking…");
    expect((await tasks.listTasks()).filter((t) => t.data.text === "Milk")).toHaveLength(1);
  });

  // "WHAT HE SAYS IS NEVER AN ANSWER TO A CARD" (26 December 2026: his next message turned down every card he had not got to). The card folds
  // to one row and waits; it used to be marked left alone.
  it("lets him talk over a card: the change is not made, his question is answered, and the card waits as one row", async () => {
    await start();
    await act(async () => { await tasks.createTask("Buy eggs"); });
    await ask("Delete all my tasks");
    expect(await screen.findByRole("button", { name: "Delete Task" })).toBeInTheDocument();
    await ask("What's my schedule tomorrow");
    expect(await screen.findByRole("button", { name: /^Delete This Task\?/ })).toBeInTheDocument();
    await wait(500);
    expect(screen.queryByRole("button", { name: "Delete Task" })).toBeNull();
    expect(thread()).toContain("Practice · 8:30 AM");
    expect(await tasks.listTasks()).toHaveLength(1);
  });

  it("never mind over a card is his no", async () => {
    await start();
    await act(async () => { await tasks.createTask("Buy eggs"); });
    await ask("Delete all my tasks");
    // His no answers a card he has seen: it is on the screen before he types.
    await screen.findByRole("button", { name: "Delete Task" });
    await ask("actually never mind");
    await wait(300);
    expect(screen.queryByRole("button", { name: "Delete Task" })).toBeNull();
    // The card itself says so now, above his "never mind", in place of a line of its own under it.
    expect(thread()).toMatch(/Left it alone[\s\S]*Nothing was deleted[\s\S]*actually never mind/);
    expect(await tasks.listTasks()).toHaveLength(1);
  });

  it("has nothing that explains the system: no To line, no panel", async () => {
    await start();
    expect(document.body.textContent).not.toMatch(/Your Space|Sent to the AI to Answer|A Card Waits/);
  });
});
