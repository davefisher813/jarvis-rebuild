// @vitest-environment jsdom
// THE HANDOVER IN THE REAL CONVERSATION, ON A THREAD THAT HAS HISTORY (Alfred's check on Dave's own account, 27 December 2026: the
// main chat loaded three times and no line was said). The line was built and walked on an empty thread. On his, the saved thread
// arriving from the server (no messages, then all of them) was read as "he sent something", and the open was over before Needs You's
// list had answered. This is the conversation itself, with a saved thread, so that cannot come back unseen.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { ENTITY_CHAT } from "./types";
import type { AIService } from "../ai/AIService";
import { owedToday, setHandover, type Handing } from "../deliver/handover";
import { todayISO } from "../tasks/grouping";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));

const LEAD: Handing = { about: "task:1", sign: "Pay the Electrician", kind: "task", title: "pay the electrician", why: "2 Days Late", lane: "handover" };
const line = () => document.querySelector("[data-handover]");
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** A thread he has used: his lines and HAiGEN's, the newest a few minutes old (so they are today's and are drawn, except just after midnight). */
async function saved(net: InMemoryAdapter, owner: string) {
  const at = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();
  for (let i = 12; i >= 1; i--) await net.create(owner, ENTITY_CHAT, { role: i % 2 ? "jarvis" : "user", text: i % 2 ? `Saved, line ${i}` : `note ${i}`, ts: at(i * 3) } as never);
}
const open = async (owner: string, history: boolean) => {
  const net = new InMemoryAdapter();
  if (history) await saved(net, owner);
  const goTo = vi.fn();
  render(<NotesProvider userId={owner} store={new Store(net)}><ChatFlow main onOpen={goTo} /></NotesProvider>);
  return goTo;
};

beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { cleanup(); act(() => setHandover(null)); vi.useRealTimers(); });

describe("the handover on a thread with history", () => {
  it("is said after his saved thread has loaded, under its newest line", async () => {
    await open("hand-a", true);
    await wait(300);
    expect(document.querySelector(".chat-thread")!.textContent).toContain("note 2");
    // Needs You's list answers after the thread, as it does on a real account (it waits on the server).
    act(() => setHandover(LEAD));
    await wait(50);
    expect(line()).toHaveTextContent("Pay the Electrician, 2 Days Late.");
    const rows = [...document.querySelectorAll(".chat-thread .chat-row")];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.compareDocumentPosition(line()!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(owedToday("hand-a", LEAD, todayISO())).toBe(true);
  });
  it("and when the list answers first, the thread arriving under it takes nothing away", async () => {
    await open("hand-b", true);
    act(() => setHandover(LEAD));
    await wait(400);
    expect(document.querySelector(".chat-thread")!.textContent).toContain("note 2");
    expect(line()).not.toBeNull();
  });
  it("leaves when he sends a line of his own, and is then not owed again today", async () => {
    await open("hand-c", true);
    await wait(300);
    act(() => setHandover(LEAD));
    await wait(50);
    expect(line()).not.toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "milk" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    await wait(600);
    expect(line()).toBeNull();
    expect(owedToday("hand-c", LEAD, todayISO())).toBe(false);
  });
  it("the name opens Needs You", async () => {
    const goTo = await open("hand-d", false);
    await wait(200);
    act(() => setHandover(LEAD));
    await wait(50);
    fireEvent.click(screen.getByText("Pay the Electrician"));
    expect(goTo).toHaveBeenCalledWith("needs", "");
  });
});
