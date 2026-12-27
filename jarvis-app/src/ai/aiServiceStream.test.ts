import { describe, it, expect, vi, beforeEach } from "vitest";
import { AIService } from "./AIService";
import { AIProviderError, isProviderError } from "./providerFailure";
import { isBudgetError } from "./aiBudget";
import { clearBudgetBlock } from "./budgetBlock";
import { clearProviderBlock, providerBlocked } from "./providerBlock";
import { setAIControl, setAdminAiBlocked } from "./levelStore";
import { worthAgain } from "./again";
import { chatFailure } from "../chat/failureWords";
import { frame } from "./streamWire";

// THE APP'S HALF OF AN ANSWER SENT AS IT IS WRITTEN (line 19 of his list of 26 December 2026). A scripted proxy that speaks in the
// proxy's own frames; the real AIService. What these hold: a caller that listens is told the words so far in order and still gets the
// whole reply; every way a stream can end badly is thrown as the failure it is, so the thread's words and Try Again follow the rules
// they always did; and a caller that does not listen asks for nothing new.

const MSG = [{ role: "user" as const, content: "Is the plumber booked?" }];
const BUSY = { error: "The AI provider isn't answering right now · Try again in a moment", code: "AI_PROVIDER_BUSY", retryable: true };
const CREDIT = { error: "The AI provider account is out of credit · Add credit, then ask again", code: "AI_PROVIDER_CREDIT", retryable: false };

/** A reply the test writes a frame at a time. `end` closes the body; `drop` breaks it; a Stop from the caller breaks it as a browser does. */
function scripted() {
  const bytes = new TextEncoder();
  let out!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start(c) { out = c; } });
  const sent: Record<string, unknown>[] = [];
  const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    init?.signal?.addEventListener("abort", () => { try { out.error(new DOMException("The operation was aborted.", "AbortError")); } catch { /* over already */ } });
    return new Response(body, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } });
  });
  return {
    s: new AIService({ available: true, fetchImpl: fetchImpl as unknown as typeof fetch, getToken: () => "t" }),
    sent,
    text: (t: string) => out.enqueue(bytes.encode(frame("text", { t }))),
    put: (event: string, data: unknown) => out.enqueue(bytes.encode(frame(event, data))),
    raw: (s: string) => out.enqueue(bytes.encode(s)),
    end: () => out.close(),
    drop: () => out.error(new TypeError("network error")),
  };
}
const beat = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  clearBudgetBlock();
  clearProviderBlock();
  setAdminAiBlocked(false);
  setAIControl({ level: "everything" });
});

describe("a caller that listens", () => {
  it("is told the words so far, in order, and still gets the whole reply", async () => {
    const p = scripted();
    const heard: string[] = [];
    const reply = p.s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: (soFar) => heard.push(soFar) });
    await beat();
    expect(p.sent[0]!.stream).toBe(true);
    p.text("The plumber ");
    await beat();
    expect(heard).toEqual(["The plumber "]);
    p.text("is booked.");
    p.put("done", { text: "The plumber is booked." });
    p.end();
    expect(await reply).toBe("The plumber is booked.");
    expect(heard).toEqual(["The plumber ", "The plumber is booked."]);
  });

  it("a frame cut across two reads is still one frame", async () => {
    const p = scripted();
    const heard: string[] = [];
    const reply = p.s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: (soFar) => heard.push(soFar) });
    await beat();
    const whole = ": on the way\n\n" + frame("text", { t: "Caf\u00e9 is open." }) + frame("done", { text: "Caf\u00e9 is open." });
    p.raw(whole.slice(0, 31));
    await beat();
    p.raw(whole.slice(31));
    p.end();
    expect(await reply).toBe("Caf\u00e9 is open.");
    expect(heard).toEqual(["Caf\u00e9 is open."]);
  });

  it("a tool step: told the model has begun asking, and the calls come back checked as ever", async () => {
    const p = scripted();
    const heard: [string, boolean | undefined][] = [];
    const reply = p.s.completeTurn(MSG, undefined, { tools: ["search_items"], kind: "chat", reads: [], onWords: (soFar, calling) => heard.push([soFar, calling]) });
    await beat();
    expect(p.sent[0]).toMatchObject({ stream: true, tools: ["search_items"] });
    p.text("Let me look.");
    p.put("tool", {});
    p.put("done", { text: "Let me look.", toolCalls: [{ id: "toolu_01AAAAAA", name: "search_items", input: { query: "plumber" } }, { id: 7, name: "x" }], stop: "tool_use" });
    p.end();
    expect(await reply).toEqual({ text: "Let me look.", toolCalls: [{ id: "toolu_01AAAAAA", name: "search_items", input: { query: "plumber" } }], stop: "tool_use" });
    expect(heard).toEqual([["Let me look.", undefined], ["Let me look.", true]]);
  });

  it("a proxy that answers whole (an older deploy) is read whole, and nothing is heard on the way", async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ text: "ok" }), { status: 200, headers: { "content-type": "application/json" } }));
    const s = new AIService({ available: true, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(await s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: (soFar) => heard.push(soFar) })).toBe("ok");
    expect(heard).toEqual([]);
  });
});

describe("a stream that ends badly is thrown as the failure it is", () => {
  it("the provider failing part-way: the typed error, in the proxy's words, with its retry advice", async () => {
    const p = scripted();
    const reply = p.s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: () => {} }).catch((e: unknown) => e);
    await beat();
    p.text("The plumber ");
    p.put("error", BUSY);
    p.end();
    const e = await reply;
    expect(isProviderError(e)).toBe(true);
    expect((e as AIProviderError).code).toBe("AI_PROVIDER_BUSY");
    expect(worthAgain(e)).toBe(true);
    expect(chatFailure(e)).toEqual({ text: BUSY.error, retryable: true });
  });

  it("an outage only a person can fix, said part-way, is remembered like one said at the door", async () => {
    const p = scripted();
    const reply = p.s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: () => {} }).catch((e: unknown) => e);
    await beat();
    p.put("error", CREDIT);
    p.end();
    const e = await reply;
    expect((e as AIProviderError).code).toBe("AI_PROVIDER_CREDIT");
    expect(worthAgain(e)).toBe(false);
    expect(providerBlocked()).not.toBeNull();
  });

  it("a body that just ends is a dropped connection: asked again quietly, and said as one if that fails too", async () => {
    const p = scripted();
    const reply = p.s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: () => {} }).catch((e: unknown) => e);
    await beat();
    p.text("The plumber ");
    p.end();
    const e = await reply;
    expect(e).toBeInstanceOf(Error);
    expect(worthAgain(e)).toBe(true);
    expect(chatFailure(e)).toEqual({ text: "Couldn't reach HAiGEN · Check your connection, then try again", retryable: true });
  });

  it("a body that breaks, in whatever words the browser uses, is the same drop", async () => {
    const p = scripted();
    const reply = p.s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: () => {} }).catch((e: unknown) => e);
    await beat();
    p.text("The plumber ");
    await beat();
    p.drop();
    const e = await reply;
    expect(worthAgain(e)).toBe(true);
    expect(chatFailure(e).text).toBe("Couldn't reach HAiGEN · Check your connection, then try again");
  });

  it("his Stop is his Stop: the reader's own AbortError, never asked again", async () => {
    const p = scripted();
    const stop = new AbortController();
    const reply = p.s.complete(MSG, undefined, { kind: "chat", reads: [], signal: stop.signal, onWords: () => {} }).catch((e: unknown) => e);
    await beat();
    p.text("The plumber ");
    await beat();
    stop.abort();
    const e = await reply;
    expect((e as { name?: string }).name).toBe("AbortError");
    expect(worthAgain(e)).toBe(false);
  });

  it("a refusal at the door is read exactly as it always was", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: "AI paused. You reached your $5 limit.", code: "AI_BUDGET_REACHED", limitMicrousd: 5_000_000, remainingMicrousd: 0 }), { status: 402 }));
    const s = new AIService({ available: true, fetchImpl: fetchImpl as unknown as typeof fetch });
    const e = await s.complete(MSG, undefined, { kind: "chat", reads: [], onWords: () => {} }).catch((x: unknown) => x);
    expect(isBudgetError(e)).toBe(true);
  });
});

describe("a caller that does not listen asks for nothing new", () => {
  it("no stream is asked for, by complete or by a tool step", async () => {
    const sent: Record<string, unknown>[] = [];
    const fetchImpl = vi.fn(async (_u: unknown, init?: RequestInit) => { sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>); return new Response(JSON.stringify({ text: "ok" }), { status: 200 }); });
    const s = new AIService({ available: true, fetchImpl: fetchImpl as unknown as typeof fetch });
    await s.complete(MSG, undefined, { kind: "triage", reads: [] });
    await s.completeTurn(MSG, undefined, { tools: ["search_items"], kind: "chat", reads: [] });
    expect(sent.map((b) => "stream" in b)).toEqual([false, false]);
  });

  it("a structured call never asks, even from a caller that listens", async () => {
    const sent: Record<string, unknown>[] = [];
    const fetchImpl = vi.fn(async (_u: unknown, init?: RequestInit) => { sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>); return new Response(JSON.stringify({ text: "{}" }), { status: 200 }); });
    const s = new AIService({ available: true, fetchImpl: fetchImpl as unknown as typeof fetch });
    await s.complete(MSG, undefined, { kind: "capture", reads: [], schema: { type: "object" }, onWords: () => {} });
    expect("stream" in sent[0]!).toBe(false);
  });
});

describe("a stream that comes back with nothing at all", () => {
  it("is thrown as a lost connection, and the next ask is made whole, the way that always worked", async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl = vi.fn(async (_u: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return bodies.length === 1
        ? new Response(new ReadableStream<Uint8Array>({ start(c) { c.close(); } }), { status: 200, headers: { "content-type": "text/event-stream" } })
        : new Response(JSON.stringify({ text: "Yes, Thursday at nine." }), { status: 200, headers: { "content-type": "application/json" } });
    });
    const ai = new AIService({ available: true, fetchImpl: fetchImpl as unknown as typeof fetch, getToken: () => "t" });
    const heard: string[] = [];
    await expect(ai.complete(MSG, undefined, { kind: "chat", reads: [], onWords: (w) => heard.push(w) })).rejects.toThrow("The network connection was lost");
    expect(bodies[0]!.stream).toBe(true);
    expect(await ai.complete(MSG, undefined, { kind: "chat", reads: [], onWords: (w) => heard.push(w) })).toBe("Yes, Thursday at nine.");
    expect(bodies[1]!.stream).toBeUndefined();
  });
});

