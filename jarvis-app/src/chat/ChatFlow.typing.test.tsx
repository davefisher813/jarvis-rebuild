// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";

// DAVE'S RECORDING, 23 DECEMBER 2026: "This chat is EXTREMELY glitchy too." Every key searched his records and drew a line above the box, so the
// thread jumped under his thumbs. And what he reported came back as "nothing I can do" and two task cards.
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
const room = vi.hoisted(() => ({ hub: vi.fn(), post: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
vi.mock("../auth/supabaseClient", async (real) => ({ ...(await real<object>()), supabase: {} }));
vi.mock("../data/realtimeSync", async (real) => ({ ...(await real<object>()), wireRealtime: () => () => {} }));
vi.mock("../hub/hubClient", async (real) => ({ ...(await real<object>()), agentHub: room.hub, roomPost: room.post }));

let reads = 0, hold = false;
class Counted extends InMemoryAdapter {
  override listForUser(...a: Parameters<InMemoryAdapter["listForUser"]>) { reads++; return super.listForUser(...a); }
  override create(...a: Parameters<InMemoryAdapter["create"]>) { return hold ? new Promise<never>(() => {}) : super.create(...a); }
}
let tasks!: ReturnType<typeof useTasks>;
function Grab() { tasks = useTasks(); return null; }
const start = async () => {
  render(<NotesProvider userId="typing" store={new Store(new Counted())}><Grab /><ChatFlow /></NotesProvider>);
  await act(async () => { await tasks.createTask("Update the insurance docs"); });
};
const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const send = async (text: string) => {
  fireEvent.change(box(), { target: { value: text } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
};
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const thread = () => document.querySelector(".chat-thread")!;

beforeEach(() => {
  hold = false;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  ai.complete.mockReset().mockResolvedValue("ok"); ai.completeTurn.mockReset().mockResolvedValue({ text: "ok", toolCalls: [] });
  room.hub.mockReset().mockResolvedValue({ ok: true, value: { agents: [{ status: "active" }], room: [] } });
  room.post.mockReset().mockResolvedValue({ ok: true, value: {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("typing touches nothing but the box", () => {
  it("reads no record, moves no line and puts nothing above the box, key by key", async () => {
    await start();
    await send("what's due today");
    await wait(1_500);
    reads = 0;
    let moved = 0;
    const seen = new MutationObserver((m) => { moved += m.length; });
    seen.observe(thread(), { childList: true, subtree: true, characterData: true, attributes: true });
    const words = "update the insurance docs before";
    for (let i = 1; i <= words.length; i++) { fireEvent.change(box(), { target: { value: words.slice(0, i) } }); await wait(60); }
    await wait(600);
    seen.disconnect();
    expect([reads, moved]).toEqual([0, 0]);
    expect(document.body.textContent).not.toContain("Related Records");
    expect(box()).toHaveValue(words);
  });

  it("draws what he said the moment he sends it, once, before any save comes back", async () => {
    await start();
    hold = true;
    fireEvent.change(box(), { target: { value: "what's due today" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(thread().textContent).toContain("what's due today");
    expect(box()).toHaveValue("");
    hold = false;
    await wait(3_000);
    expect(thread().textContent!.split("what's due today")).toHaveLength(2);
  });
});

describe("a problem he reports goes to his team", () => {
  it("posts his own words to the Room, says so, and offers no task", async () => {
    await start();
    await send("This chat is EXTREMELY glitchy too");
    await wait(500);
    expect(room.post).toHaveBeenCalledTimes(1);
    expect(room.post.mock.calls[0]!.slice(1)).toEqual(["This chat is EXTREMELY glitchy too", null]);
    expect(thread().textContent).toContain("That’s with your whole team now");
    expect([ai.complete.mock.calls.length, ai.completeTurn.mock.calls.length]).toEqual([0, 0]);
    expect(await tasks.listTasks()).toHaveLength(1);
  });

  it("never says it went when it did not", async () => {
    room.post.mockResolvedValue({ ok: false });
    await start();
    await send("This chat is EXTREMELY glitchy too");
    await wait(500);
    expect(thread().textContent).toContain("this hasn’t gone to them yet");
    expect(thread().textContent).not.toContain("whole team");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeInTheDocument();
  });

  it("sends nothing of his own life there", async () => {
    await start();
    await send("There's a problem with my car");
    await wait(500);
    expect(room.post).not.toHaveBeenCalled();
  });
});
