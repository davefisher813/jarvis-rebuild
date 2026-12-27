// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { AIService } from "../ai/AIService";
import { setAIControl, setAdminAiBlocked } from "../ai/levelStore";
import { clearBudgetBlock } from "../ai/budgetBlock";
import { clearProviderBlock } from "../ai/providerBlock";
import { setAgainWaits } from "../ai/again";
import { frame } from "../ai/streamWire";

// THE ANSWER AS IT IS WRITTEN, END TO END (line 19 of his list of 26 December 2026: answers appear word by word). The real ChatFlow, the
// real turn and the real AIService; only the proxy is scripted, and it speaks in the proxy's own frames, one at a time, as the test says.
// What these hold: words reach the page in order and only as whole judged sentences; a sentence that claims a change is never on the
// page, not in any state the page passed through; what is saved is exactly what a turn that did not stream saves, once; his Stop keeps
// what was shown and says so; a stream that dies leaves no half answer; and a thread he has scrolled up in is not moved.

const scrolled = vi.fn();
Element.prototype.scrollIntoView = scrolled;
const holder = vi.hoisted(() => ({ ai: null as unknown }));
vi.mock("../ai/useAI", () => ({ useAI: () => holder.ai }));
const flags = vi.hoisted(() => ({ tools: true }));
vi.mock("../substrate/flags", async (orig) => {
  const real = await orig<typeof import("../substrate/flags")>();
  return { ...real, flagOn: (f: Parameters<typeof real.flagOn>[0]) => (f === "chat_tools_v1" ? flags.tools : real.flagOn(f)) };
});

// A question no rule of the app's own answers, so it reaches the model.
const Q = "Why does the plumber keep rescheduling?";
const BUSY = { error: "The AI provider isn't answering right now · Try again in a moment", code: "AI_PROVIDER_BUSY", retryable: true };

/** One reply of the scripted proxy: written a frame at a time, ended, dropped, or broken by the caller's own Stop as a browser breaks it. */
interface Reply { asked: Record<string, unknown>; text(t: string): void; put(event: string, data: unknown): void; done(env: Record<string, unknown>): void; drop(): void }
let replies: Reply[] = [];
/** When set, the proxy answers whole, in one JSON body, as it does for a caller that did not ask (and as an older deploy does). */
let whole: Record<string, unknown>[] | null = null;

function proxy(): typeof fetch {
  return (async (_url: unknown, init?: RequestInit) => {
    const asked = JSON.parse(String(init?.body)) as Record<string, unknown>;
    if (whole) return new Response(JSON.stringify(whole.shift()), { status: 200, headers: { "content-type": "application/json" } });
    const bytes = new TextEncoder();
    let out!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start(c) { out = c; } });
    init?.signal?.addEventListener("abort", () => { try { out.error(new DOMException("The operation was aborted.", "AbortError")); } catch { /* over already */ } });
    const put = (event: string, data: unknown) => out.enqueue(bytes.encode(frame(event, data)));
    replies.push({ asked, put, text: (t) => put("text", { t }), done: (env) => { put("done", env); out.close(); }, drop: () => out.error(new TypeError("network error")) });
    return new Response(body, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } });
  }) as unknown as typeof fetch;
}

let chatRef: ReturnType<typeof useChat> | null = null;
let tasksRef: ReturnType<typeof useTasks> | null = null;
function Capture() { chatRef = useChat(); tasksRef = useTasks(); return null; }
const thread = () => document.querySelector(".chat-thread")?.textContent ?? "";

// Every state the conversation passes through, kept, so "never on the page" is checked against all of them and not only the last.
let passed: string[] = [];
let watch: MutationObserver | null = null;

function renderChat(userId: string) {
  render(<div className="app-scroll"><NotesProvider userId={userId}><Capture /><ChatFlow /></NotesProvider></div>);
  watch = new MutationObserver(() => passed.push(thread()));
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
}
async function ask(text: string) {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
}
const reply = async (n: number): Promise<Reply> => { await waitFor(() => expect(replies[n]).toBeDefined()); return replies[n]!; };
/** Do something to the proxy and let the page catch up with it. */
const then = (go: () => void) => act(async () => { go(); await new Promise((r) => setTimeout(r, 0)); });
const jarvis = async () => (await chatRef!.list()).filter((m) => m.data.role === "jarvis").map((m) => ({ text: m.data.text, provenance: m.data.provenance }));
const says = (text: string) => ({ text, toolCalls: [], stop: "end_turn" });

beforeEach(() => {
  replies = []; whole = null; passed = []; chatRef = null; tasksRef = null; flags.tools = true;
  scrolled.mockClear();
  clearBudgetBlock(); clearProviderBlock(); setAdminAiBlocked(false); setAIControl({ level: "everything" });
  holder.ai = new AIService({ available: true, fetchImpl: proxy(), getToken: () => "t" });
});
afterEach(() => { watch?.disconnect(); watch = null; cleanup(); });

describe("the answer arrives as it is written", () => {
  it("the working line stands until the first whole sentence, then the words come in order, and the answer is saved once", async () => {
    renderChat("u-stream-order");
    await ask(Q);
    const r = await reply(0);
    // The step asked for its words as they come, with the tools it always names.
    expect(r.asked.stream).toBe(true);
    expect(Array.isArray(r.asked.tools)).toBe(true);

    await then(() => r.text("The plumber is "));
    expect(thread()).toContain("Thinking…");
    expect(thread()).not.toContain("The plumber is");

    await then(() => r.text("booked. He comes "));
    expect(thread()).toContain("The plumber is booked.");
    expect(thread()).not.toContain("He comes");
    expect(thread()).not.toContain("Thinking…");

    await then(() => r.text("Friday. Bring "));
    expect(thread()).toContain("The plumber is booked. He comes Friday.");
    expect(thread()).not.toContain("Bring");

    await then(() => { r.text("the key."); r.done(says("The plumber is booked. He comes Friday. Bring the key.")); });
    await screen.findByText("The plumber is booked. He comes Friday. Bring the key.");
    // Drawn once: the words on their way gave place to the saved message, they did not stand beside it.
    await waitFor(() => expect(thread().split("The plumber is booked.").length).toBe(2));
    expect(await jarvis()).toEqual([{ text: "The plumber is booked. He comes Friday. Bring the key.", provenance: { kind: "ai" } }]);
    expect(replies).toHaveLength(1);
  });

  it("a sentence that claims a change is never on the page, and what is saved is what a turn that did not stream saves", async () => {
    const SAID = "Here is what I found. I've moved the plumber to Friday. It is still open. Nothing else is due.";
    renderChat("u-stream-claim");
    await ask(Q);
    const r = await reply(0);
    for (const piece of ["Here is what ", "I found. I've mov", "ed the plumber to Fri", "day. It is still ", "open. Nothing else "]) await then(() => r.text(piece));
    expect(thread()).toContain("Here is what I found. It is still open.");
    await then(() => { r.text("is due."); r.done(says(SAID)); });
    await screen.findByText(/Nothing was changed/);
    const streamed = await jarvis();
    expect(streamed).toEqual([{
      text: "Here is what I found. It is still open. Nothing else is due.\nNothing was changed · Ask again and I'll put it on a card for you to confirm",
      provenance: { kind: "ai" },
    }]);
    // Not in the last state of the page, and not in any state it passed through.
    expect(passed.length).toBeGreaterThanOrEqual(4);
    expect(passed.some((state) => state.includes("Here is what I found.") && !state.includes("Nothing was changed"))).toBe(true);
    for (const state of [...passed, thread()]) expect(state).not.toMatch(/moved the plumber|I've mov/);

    // The same reply, answered whole: the saved words are the same, to the letter.
    watch?.disconnect(); cleanup();
    whole = [says(SAID)];
    renderChat("u-stream-claim-whole");
    await ask(Q);
    await screen.findByText(/Nothing was changed/);
    expect(await jarvis()).toEqual(streamed);
  });

  it("the words of a step that goes on to look something up are taken back, and the answer's own words follow", async () => {
    renderChat("u-stream-lookup");
    await waitFor(() => expect(tasksRef).not.toBeNull());
    await tasksRef!.createTask("Call the plumber");
    await ask(Q);
    const first = await reply(0);
    await then(() => first.text("Let me check. One moment "));
    expect(thread()).toContain("Let me check.");
    await then(() => { first.put("tool", {}); });
    expect(thread()).not.toContain("Let me check.");
    await then(() => first.done({ text: "Let me check. One moment ", toolCalls: [{ id: "toolu_01AAAAAA", name: "search_items", input: { query: "plumber" } }], stop: "tool_use" }));

    const second = await reply(1);
    await then(() => second.text("Call the plumber is open. It has "));
    expect(thread()).toContain("Call the plumber is open.");
    await then(() => { second.text("no date."); second.done(says("Call the plumber is open. It has no date.")); });
    await screen.findByText("Call the plumber is open. It has no date.");
    const saved = await jarvis();
    expect(saved).toHaveLength(1);
    expect(saved[0]!.text).toBe("Call the plumber is open. It has no date.");
    expect(thread()).not.toContain("Let me check.");
  });

  it("the plain chat, with no tools: whole sentences as they come, and the answer saved as it always was", async () => {
    flags.tools = false;
    renderChat("u-stream-plain");
    await ask(Q);
    const r = await reply(0);
    expect(r.asked.stream).toBe(true);
    expect("tools" in r.asked).toBe(false);
    await then(() => r.text(" He is busy. He "));
    expect(thread()).toContain("He is busy.");
    expect(thread()).not.toContain("He is busy. He");
    await then(() => { r.text("will call."); r.done({ text: " He is busy. He will call." }); });
    await screen.findByText("He is busy. He will call.");
    expect(await jarvis()).toEqual([{ text: "He is busy. He will call.", provenance: { kind: "ai" } }]);
  });
});

describe("an answer that does not finish", () => {
  it("his Stop ends it and keeps what was shown, marked as stopped", async () => {
    renderChat("u-stream-stop");
    await ask(Q);
    const r = await reply(0);
    await then(() => r.text("The plumber is booked. He comes Fri"));
    expect(thread()).toContain("The plumber is booked.");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Stop" })); });
    await screen.findByText("Stopped");
    expect(await jarvis()).toEqual([
      { text: "The plumber is booked.", provenance: { kind: "ai" } },
      { text: "Stopped", provenance: { kind: "records" } },
    ]);
    // Only what was shown was kept: the sentence still being written was never drawn and is not saved.
    expect(thread()).not.toContain("He comes");
    expect(await screen.findByRole("button", { name: "Try Again" })).toBeInTheDocument();
    expect(replies).toHaveLength(1);
  });

  it("a Stop before the first whole sentence is the Stopped it always was, with nothing kept", async () => {
    renderChat("u-stream-stop-early");
    await ask(Q);
    const r = await reply(0);
    await then(() => r.text("The plumber is"));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Stop" })); });
    await screen.findByText("Stopped");
    expect(await jarvis()).toEqual([{ text: "Stopped", provenance: { kind: "records" } }]);
  });

  it("the provider failing part-way: the words drawn are taken away, and the thread says what failed, with Try Again", async () => {
    renderChat("u-stream-fail");
    await ask(Q);
    const r = await reply(0);
    await then(() => r.text("The plumber is booked. He comes "));
    expect(thread()).toContain("The plumber is booked.");
    await then(() => { r.put("error", BUSY); });
    await screen.findByText(BUSY.error);
    expect(thread()).not.toContain("The plumber is booked.");
    expect(await jarvis()).toEqual([{ text: BUSY.error, provenance: { kind: "error" } }]);
    expect(await screen.findByRole("button", { name: "Try Again" })).toBeInTheDocument();
  });

  it("a connection that drops part-way is asked again quietly: the first try's words go, and the second try's answer is the answer", async () => {
    setAgainWaits([0]);
    renderChat("u-stream-again");
    await ask(Q);
    const first = await reply(0);
    await then(() => first.text("The plumber is booked. He comes "));
    expect(thread()).toContain("The plumber is booked.");
    await then(() => first.drop());
    const second = await reply(1);
    expect(thread()).not.toContain("The plumber is booked.");
    expect(thread()).toContain("Thinking…");
    await then(() => { second.text("He moved it twice. "); second.done(says("He moved it twice.")); });
    await screen.findByText("He moved it twice.");
    expect(await jarvis()).toEqual([{ text: "He moved it twice.", provenance: { kind: "ai" } }]);
  });

  it("a connection that drops and stays down leaves no half answer: the failure's own words, and Try Again", async () => {
    renderChat("u-stream-drop");
    await ask(Q);
    const r = await reply(0);
    await then(() => r.text("The plumber is booked. He comes "));
    await then(() => r.drop());
    await screen.findByText("Couldn't reach HAiGEN · Check your connection, then try again");
    expect(thread()).not.toContain("The plumber is booked.");
    expect((await jarvis()).map((m) => m.provenance?.kind)).toEqual(["error"]);
    expect(await screen.findByRole("button", { name: "Try Again" })).toBeInTheDocument();
  });
});

describe("the page does not move under him", () => {
  it("scrolled up while the words arrive and when the answer lands: nothing pulls him down, and the way down says it is there", async () => {
    renderChat("u-stream-reading");
    const page = document.querySelector<HTMLElement>(".app-scroll")!;
    let top = 2400;
    Object.defineProperty(page, "scrollHeight", { configurable: true, get: () => 3000 });
    Object.defineProperty(page, "clientHeight", { configurable: true, get: () => 600 });
    Object.defineProperty(page, "scrollTop", { configurable: true, get: () => top, set: (v: number) => { top = v; } });
    await ask(Q);
    const r = await reply(0);
    // He is at the foot, then scrolls up to read something older while the answer is on its way.
    await then(() => { fireEvent.scroll(page); });
    await then(() => { top = 900; fireEvent.scroll(page); });
    scrolled.mockClear();

    await then(() => r.text("The plumber is booked. He comes Friday. Bring "));
    expect(thread()).toContain("The plumber is booked. He comes Friday.");
    await then(() => { r.text("the key."); r.done(says("The plumber is booked. He comes Friday. Bring the key.")); });
    await screen.findByText("The plumber is booked. He comes Friday. Bring the key.");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Stop" })).toBeNull());

    expect(scrolled).not.toHaveBeenCalled();
    expect(top).toBe(900);
    expect(await screen.findByRole("button", { name: /New Answer/ })).toBeInTheDocument();
  });
});
