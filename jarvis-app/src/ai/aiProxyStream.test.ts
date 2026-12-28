import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { FakeBudget } from "./fakeBudgetRpc";
import { actualCostMicrousd } from "./aiBudget";
import { frames, type Frame } from "./streamWire";

// AN ANSWER SENT AS IT IS WRITTEN, AT THE HANDLER (line 19 of his list of 26 December 2026). A scripted provider that speaks in the
// provider's own frames, the real api/ai.ts, and the in-memory budget every other handler test uses. What these hold: the words go on
// to the app in order; the reply still ends in the one envelope; the money is settled on the provider's FINAL usage; a stream that
// breaks keeps its hold and a refusal before it begins gives the hold back; and a caller that did not ask gets exactly what it got before.

let handler: (req: Request, platform?: { waitUntil?(work: Promise<unknown>): void }) => Promise<Response>;
let budget: FakeBudget;
const sent: Record<string, unknown>[] = [];
let upstreamReply: () => Response;

const MODEL = "claude-sonnet-5-5";
const START = { input_tokens: 800, output_tokens: 1 };
const END = { output_tokens: 240 };
const FINAL = { input_tokens: 800, output_tokens: 240 };

// The provider's own frames (its event name, and the same name as `type` inside the data).
const pf = (type: string, data: Record<string, unknown> = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const started = (usage: unknown = START) => pf("message_start", { message: { usage } });
const textOpens = (index = 0) => pf("content_block_start", { index, content_block: { type: "text", text: "" } });
const word = (text: string, index = 0) => pf("content_block_delta", { index, delta: { type: "text_delta", text } });
const closes = (index = 0) => pf("content_block_stop", { index });
const toolOpens = (index: number, id: string, name: string) => pf("content_block_start", { index, content_block: { type: "tool_use", id, name, input: {} } });
const toolPart = (index: number, partial_json: string) => pf("content_block_delta", { index, delta: { type: "input_json_delta", partial_json } });
const ended = (stop_reason = "end_turn", usage: unknown = END) => pf("message_delta", { delta: { stop_reason }, usage }) + pf("message_stop");

/** A provider body made of these pieces. Each piece is its own chunk, so nothing here depends on how the bytes happen to be cut. */
function providerSays(pieces: string[], opts: { breaks?: boolean } = {}): () => Response {
  return () => {
    const bytes = new TextEncoder();
    let i = 0;
    return new Response(new ReadableStream<Uint8Array>({
      pull(c) {
        if (i < pieces.length) { c.enqueue(bytes.encode(pieces[i++]!)); return; }
        if (opts.breaks) c.error(new Error("socket hang up")); else c.close();
      },
    }), { status: 200, headers: { "content-type": "text/event-stream" } });
  };
}

function post(body: unknown): Request {
  return new Request("https://app.test/api/ai", {
    method: "POST",
    headers: { authorization: "Bearer user-token", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const CALL = { messages: [{ role: "user", content: "Is the plumber booked?" }], kind: "chat", stream: true };
const HELLO = [started(), textOpens(), word("The plumber "), word("is booked. "), word("He comes Friday."), closes(), ended()];

async function heard(res: Response): Promise<Frame[]> {
  const out: Frame[] = [];
  for await (const f of frames(res.body!)) out.push(f);
  return out;
}
const dataOf = (f: Frame) => JSON.parse(f.data) as Record<string, unknown>;
const money = () => budget.calls.filter((c) => c !== "ai_budget_status");

let profile: Record<string, unknown>;
let who: Record<string, unknown>;

beforeEach(async () => {
  budget = new FakeBudget();
  sent.length = 0;
  upstreamReply = providerSays(HELLO);
  profile = { ai: { level: "everything" } };
  who = { id: "user-1" };
  vi.stubEnv("AI_SPEND_CAP", "1");
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-test");
  vi.stubEnv("VITE_SUPABASE_URL", "https://supa.test");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/auth/v1/user")) return new Response(JSON.stringify(who), { status: 200 });
    if (url.includes("/rest/v1/item")) return new Response(JSON.stringify([{ data: profile }]), { status: 200 });
    if (url.includes("/rpc/ai_budget")) return budget.handle(url, JSON.parse(String(init?.body ?? "{}")))!;
    if (url.includes("/rpc/ai_try_consume")) return new Response(JSON.stringify({ allowed: true }), { status: 200 });
    if (url.includes("api.anthropic.com")) { sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>); return upstreamReply(); }
    return new Response("{}", { status: 200 });
  }));
  vi.resetModules();
  vi.stubEnv("AI_MODEL", MODEL);
  handler = (await import("../../api/ai")).default;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the words go on as they are written", () => {
  it("asks the provider to stream, and hands each run of words on in order, then the whole reply once", async () => {
    const res = await handler(post(CALL));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.stream).toBe(true);

    const got = await heard(res);
    expect(got.map((f) => f.event)).toEqual(["text", "text", "text", "done"]);
    expect(got.slice(0, 3).map((f) => dataOf(f).t)).toEqual(["The plumber ", "is booked. ", "He comes Friday."]);
    // The closing frame is the envelope a call that did not stream gets, and nothing else.
    expect(dataOf(got[3]!)).toEqual({ text: "The plumber is booked. He comes Friday." });
  });

  it("the same reply, word for word, as a call that did not ask for it", async () => {
    const streamed = dataOf((await heard(await handler(post(CALL)))).at(-1)!);
    upstreamReply = () => new Response(JSON.stringify({ content: [{ type: "text", text: "The plumber is booked. He comes Friday." }], usage: FINAL }), { status: 200 });
    const whole = await handler(post({ ...CALL, stream: undefined }));
    expect(await whole.json()).toEqual(streamed);
  });

  it("a tool turn: the words, a sign that a tool is being asked for, and the calls in the closing frame", async () => {
    upstreamReply = providerSays([
      started(), textOpens(), word("Let me look."), closes(),
      toolOpens(1, "toolu_01AAAAAA", "search_items"), toolPart(1, '{"que'), toolPart(1, 'ry":"plumber"}'), closes(1),
      ended("tool_use"),
    ]);
    const got = await heard(await handler(post({ ...CALL, tools: ["search_items", "get_schedule"] })));
    expect(got.map((f) => f.event)).toEqual(["text", "tool", "done"]);
    expect(dataOf(got[2]!)).toEqual({
      text: "Let me look.",
      toolCalls: [{ id: "toolu_01AAAAAA", name: "search_items", input: { query: "plumber" } }],
      stop: "tool_use",
    });
  });

  it("a tool the request did not name, or an input that never became JSON, is dropped exactly as it is from a whole reply", async () => {
    upstreamReply = providerSays([
      started(),
      toolOpens(0, "toolu_01AAAAAA", "run_query"), toolPart(0, '{"sql":"select 1"}'), closes(0),
      toolOpens(1, "toolu_01BBBBBB", "search_items"), toolPart(1, '{"query":'), closes(1),
      ended("tool_use"),
    ]);
    const got = await heard(await handler(post({ ...CALL, tools: ["search_items"] })));
    expect(dataOf(got.at(-1)!)).toMatchObject({ text: "", toolCalls: [] });
  });
});

describe("the money does not move", () => {
  it("reserves before the provider is called, and settles once, on the usage of the provider's last frame", async () => {
    const res = await handler(post(CALL));
    // The hold stands while the words are still on their way.
    expect(budget.held).toBeGreaterThan(0);
    await heard(res);
    expect(money()).toEqual(["ai_budget_reserve", "ai_budget_mark_dispatched", "ai_budget_settle"]);
    expect(budget.spent).toBe(actualCostMicrousd(MODEL, FINAL));
    expect(budget.held).toBe(0);
  });

  it("a later count stands over an earlier one, cache counts included", async () => {
    const start = { input_tokens: 100, cache_read_input_tokens: 700, cache_creation_input_tokens: 0, output_tokens: 3 };
    upstreamReply = providerSays([started(start), textOpens(), word("Hi."), closes(), ended("end_turn", { output_tokens: 60 })]);
    await heard(await handler(post(CALL)));
    expect(budget.spent).toBe(actualCostMicrousd(MODEL, { ...start, output_tokens: 60 }));
  });

  it("a stream that never said what it used settles at the reserved maximum, the worst case", async () => {
    upstreamReply = providerSays([pf("message_start", { message: {} }), textOpens(), word("Hi."), closes(), pf("message_delta", { delta: { stop_reason: "end_turn" } }), pf("message_stop")]);
    const res = await handler(post(CALL));
    const reserved = budget.held;
    await heard(res);
    expect(budget.spent).toBe(reserved);
    expect(budget.held).toBe(0);
  });

  it("the ledger not confirming the settlement never costs him the answer: the reply says the accounting is pending", async () => {
    budget.failOn = "ai_budget_settle";
    const got = await heard(await handler(post(CALL)));
    expect(dataOf(got.at(-1)!)).toEqual({ text: "The plumber is booked. He comes Friday.", accounting: "pending" });
  });

  it("a stream that drops part-way KEEPS its hold, and the app is told in the typed body", async () => {
    upstreamReply = providerSays([started(), textOpens(), word("The plumber ")], { breaks: true });
    const got = await heard(await handler(post(CALL)));
    expect(got.map((f) => f.event)).toEqual(["text", "error"]);
    expect(dataOf(got[1]!)).toEqual({ error: "The AI provider isn't answering right now · Try again in a moment", code: "AI_PROVIDER_BUSY", retryable: true });
    expect(money()).toEqual(["ai_budget_reserve", "ai_budget_mark_dispatched"]);
    expect(budget.held).toBeGreaterThan(0);
    expect(budget.spent).toBe(0);
  });

  it("a body that simply ends before the provider said it was over is the same drop", async () => {
    upstreamReply = providerSays([started(), textOpens(), word("The plumber ")]);
    const got = await heard(await handler(post(CALL)));
    expect(got.at(-1)!.event).toBe("error");
    expect(dataOf(got.at(-1)!).code).toBe("AI_PROVIDER_BUSY");
    expect(budget.held).toBeGreaterThan(0);
    expect(money()).not.toContain("ai_budget_settle");
    expect(money()).not.toContain("ai_budget_release");
  });

  it("the provider failing part-way, in its own words, is read from its body and keeps the hold", async () => {
    const said = { type: "error", error: { type: "overloaded_error", message: "Overloaded" } };
    upstreamReply = providerSays([started(), textOpens(), word("The plumber "), `event: error\ndata: ${JSON.stringify(said)}\n\n`]);
    const got = await heard(await handler(post(CALL)));
    expect(dataOf(got.at(-1)!)).toEqual({
      error: "The AI provider isn't answering right now · Try again in a moment", code: "AI_PROVIDER_BUSY", retryable: true, detail: JSON.stringify(said),
    });
    expect(budget.held).toBeGreaterThan(0);
    expect(budget.spent).toBe(0);
  });

  it("a 4xx before a word is written is the refusal it always was, and gives the hold back", async () => {
    const credit = JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } });
    upstreamReply = () => new Response(credit, { status: 400 });
    const res = await handler(post(CALL));
    expect(res.status).toBe(502);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({
      error: "The AI provider account is out of credit · Add credit, then ask again", code: "AI_PROVIDER_CREDIT", retryable: false, detail: credit,
    });
    expect(money()).toEqual(["ai_budget_reserve", "ai_budget_mark_dispatched", "ai_budget_release"]);
    expect(budget.held).toBe(0);
    expect(budget.spent).toBe(0);
  });

  it("a 5xx before a word is written keeps the hold", async () => {
    upstreamReply = () => new Response("overloaded", { status: 529 });
    const res = await handler(post(CALL));
    expect(res.status).toBe(502);
    expect(((await res.json()) as { code: string }).code).toBe("AI_PROVIDER_BUSY");
    expect(budget.held).toBeGreaterThan(0);
    expect(money()).not.toContain("ai_budget_release");
  });

  it("an app that stopped listening does not stop the settling: the provider is read to its end", async () => {
    let work: Promise<unknown> | null = null;
    const res = await handler(post(CALL), { waitUntil: (w) => { work = w; } });
    await res.body!.cancel();
    expect(work).not.toBeNull();
    await work;
    expect(budget.spent).toBe(actualCostMicrousd(MODEL, FINAL));
    expect(budget.held).toBe(0);
  });
});

describe("every gate stands where it stood", () => {
  it("at his limit: the same 402 and words, and the provider is never called", async () => {
    budget.spent = budget.limit;
    const res = await handler(post(CALL));
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: "AI paused. You reached your $5 limit.", code: "AI_BUDGET_REACHED" });
    expect(sent).toHaveLength(0);
  });

  it("AI turned off: refused before anything is counted or sent", async () => {
    profile = { ai: { level: "off" } };
    const res = await handler(post(CALL));
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe("AI_OFF");
    expect(sent).toHaveLength(0);
    expect(money()).toEqual([]);
  });

  it("the admin switch: refused", async () => {
    who = { id: "user-1", app_metadata: { ai_allowed: false } };
    const res = await handler(post(CALL));
    expect(res.status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  it("the hourly count says no: the same 429", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/auth/v1/user")) return new Response(JSON.stringify(who), { status: 200 });
      if (url.includes("/rest/v1/item")) return new Response(JSON.stringify([{ data: profile }]), { status: 200 });
      if (url.includes("/rpc/ai_try_consume")) return new Response(JSON.stringify({ allowed: false, reason: "user" }), { status: 200 });
      if (url.includes("api.anthropic.com")) { sent.push({}); return upstreamReply(); }
      return new Response("{}", { status: 200 });
    }));
    const res = await handler(post(CALL));
    expect(res.status).toBe(429);
    expect(sent).toHaveLength(0);
  });
});

describe("a caller that does not ask gets exactly what it got", () => {
  it("no stream is asked of the provider, and the reply is the one JSON body", async () => {
    upstreamReply = () => new Response(JSON.stringify({ content: [{ type: "text", text: "hi" }], usage: FINAL }), { status: 200 });
    const res = await handler(post({ messages: CALL.messages, kind: "chat" }));
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toEqual({ text: "hi" });
    expect("stream" in sent[0]!).toBe(false);
    expect(budget.spent).toBe(actualCostMicrousd(MODEL, FINAL));
  });

  it("a structured call is one value and is never sent in pieces, even when it asks", async () => {
    upstreamReply = () => new Response(JSON.stringify({ content: [{ type: "tool_use", name: "emit", input: { ok: true } }], usage: FINAL }), { status: 200 });
    const res = await handler(post({ messages: CALL.messages, kind: "chat", stream: true, schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] } }));
    expect(res.headers.get("content-type")).toBe("application/json");
    expect("stream" in sent[0]!).toBe(false);
  });
});
