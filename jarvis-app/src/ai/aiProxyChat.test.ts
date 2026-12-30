// THE CHAT'S OWN DOOR AT THE PROXY (Dave, 26 December 2026: "The strongest model tier available for the chat's reasoning, with the full thread, pictures and
// files included in what it reads before answering"). `tier: "chat"` asks the strongest model there is and steps down only when one will not answer; it may
// carry several pictures and his PDFs; what a thinking model left itself goes back with it; and a long think keeps the line open. Everything any other call
// may do, and may not, is what it always was. The provider is a stand-in here: no real model has answered in these.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeBudget } from "./fakeBudgetRpc";
import { CHAT_MODELS, CHAT_ROOM, FALLBACK_BETA } from "./chatModel";
import { actualCostMicrousd } from "./aiBudget";
import { frames } from "./streamWire";

const EVERYDAY = "claude-sonnet-4-6";
const HOME = "https://supa.test/storage/v1/object/sign/user-files/user-1/";
let handler: (req: Request) => Promise<Response>;
let budget: FakeBudget;
/** What each model does when it is asked. */
let does: (model: string, body: Record<string, unknown>) => Response | Promise<Response>;
let sent: { body: Record<string, unknown>; headers: Record<string, string> }[] = [];
let logged: string[] = [];

const reply = (content: unknown[], extra: Record<string, unknown> = {}) => new Response(JSON.stringify({ content, stop_reason: "end_turn", usage: { input_tokens: 100, output_tokens: 20 }, ...extra }), { status: 200 });
const no = (status: number, type: string, message: string) => new Response(JSON.stringify({ type: "error", error: { type, message } }), { status });
const post = (body: unknown) => handler(new Request("https://app.test/api/ai", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) }));
const asked = () => sent.map((s) => s.body.model);
const Q = [{ role: "user", content: "What is next?" }];
const CHAT = { tier: "chat", kind: "chat", tools: ["search_items"], messages: Q };
const picture = (data = "QUJD") => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } });
const pdf = (source: object) => ({ type: "document", source });
const bytes = { type: "base64", media_type: "application/pdf", data: "JVBE" };

async function start(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const [k, v] of Object.entries({ AI_SPEND_CAP: "0", ANTHROPIC_API_KEY: "sk-test", VITE_SUPABASE_URL: "https://supa.test", VITE_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", AI_MODEL: EVERYDAY, AI_MODEL_CHAT: "", AI_CHAT_EFFORT: "", ...env })) vi.stubEnv(k, v);
  handler = (await import("../../api/ai")).default;
}
beforeEach(async () => {
  budget = new FakeBudget(); sent = []; logged = [];
  does = () => reply([{ type: "text", text: "Practice at 5." }]);
  vi.spyOn(console, "error").mockImplementation((...a) => { logged.push(a.join(" ")); });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "user-1" }), { status: 200 });
    if (url.includes("/rest/v1/item")) return new Response(JSON.stringify([{ data: { ai: { level: "everything" } } }]), { status: 200 });
    if (url.includes("/rpc/ai_budget")) return budget.handle(url, JSON.parse(String(init?.body ?? "{}")))!;
    if (url.includes("/rpc/ai_try_consume")) return new Response(JSON.stringify({ allowed: true }), { status: 200 });
    if (url.includes("api.anthropic.com")) { const body = JSON.parse(String(init?.body)); sent.push({ body, headers: init?.headers as Record<string, string> }); return does(body.model, body); }
    return new Response("{}", { status: 200 });
  }));
  await start();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the strongest model that will answer him", () => {
  it("the first of the list is asked, with room to think, and the reply says who answered", async () => {
    does = (model) => reply([{ type: "text", text: "Practice at 5." }], { model });
    const res = await post(CHAT);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ text: "Practice at 5.", toolCalls: [], stop: "end_turn", model: CHAT_MODELS[0] });
    expect(asked()).toEqual([CHAT_MODELS[0]]);
    expect(sent[0]!.body).toMatchObject({ max_tokens: CHAT_ROOM, output_config: { effort: "medium" }, fallbacks: "default" });
    expect(sent[0]!.headers["anthropic-beta"]).toBe(FALLBACK_BETA);
  });

  it("one the account may not use is passed over for the next, he hears nothing of it, and it is left alone for a while", async () => {
    does = (model) => model === CHAT_MODELS[0] ? no(400, "invalid_request_error", "This model requires 30-day data retention to be enabled for your organization") : reply([{ type: "text", text: "Practice at 5." }], { model });
    expect(await (await post(CHAT)).json()).toMatchObject({ text: "Practice at 5.", model: CHAT_MODELS[1] });
    expect(asked()).toEqual([CHAT_MODELS[0], CHAT_MODELS[1]]);
    // The log tells whoever runs the account what stands in the way.
    expect(logged.join("\n")).toMatch(new RegExp(`${CHAT_MODELS[0]} would not answer .*30-day data retention.*${CHAT_MODELS[1]} did`));
    sent = [];
    await post(CHAT);
    expect(asked()).toEqual([CHAT_MODELS[1]]);
  });

  it("with none of the strong ones to be had, the everyday model answers exactly the way it always did", async () => {
    does = (model) => model === EVERYDAY ? reply([{ type: "text", text: "Practice at 5." }]) : no(404, "not_found_error", `model: ${model}`);
    const res = await post({ ...CHAT, system: { context: "RECORDS", instructions: "RULES" } });
    expect(await res.json()).toMatchObject({ text: "Practice at 5." });
    expect(asked()).toEqual([...CHAT_MODELS, EVERYDAY]);
    expect(Object.keys(sent.at(-1)!.body).sort()).toEqual(["max_tokens", "messages", "model", "system", "tools"]);
    expect(sent.at(-1)!.headers).not.toHaveProperty("anthropic-beta");
  });

  it("no credit, or a refused key, is the same whichever is asked: it ends there, in those words", async () => {
    does = () => no(400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API");
    const res = await post(CHAT);
    expect(await res.json()).toMatchObject({ code: "AI_PROVIDER_CREDIT", retryable: false });
    expect(asked()).toEqual([CHAT_MODELS[0]]);
    sent = [];
    does = () => no(401, "authentication_error", "invalid x-api-key");
    expect(await (await post(CHAT)).json()).toMatchObject({ code: "AI_PROVIDER_AUTH" });
    expect(asked()).toHaveLength(1);
  });

  it("one that will not be asked the new way is asked the plain way, and from then on", async () => {
    does = (_m, body) => "fallbacks" in body || "output_config" in body ? no(400, "invalid_request_error", "fallbacks: Extra inputs are not permitted") : reply([{ type: "text", text: "Practice at 5." }]);
    expect(await (await post(CHAT)).json()).toMatchObject({ text: "Practice at 5." });
    expect(asked()).toEqual([CHAT_MODELS[0], CHAT_MODELS[0]]);
    sent = [];
    await post(CHAT);
    expect(asked()).toEqual([CHAT_MODELS[0]]);
    expect(sent[0]!.body).not.toHaveProperty("fallbacks");
  });

  it("every one of them busy is a busy AI, said once, and the first is asked again next time", async () => {
    does = () => no(529, "overloaded_error", "Overloaded");
    expect(await (await post(CHAT)).json()).toMatchObject({ code: "AI_PROVIDER_BUSY", retryable: true });
    expect(asked()).toEqual([...CHAT_MODELS, EVERYDAY]);
    sent = [];
    // None of them answered, so none is set aside.
    does = () => reply([{ type: "text", text: "Practice at 5." }]);
    await post(CHAT);
    expect(asked()).toEqual([CHAT_MODELS[0]]);
  });

  it("which ones, and how hard they think, are the account's to set", async () => {
    await start({ AI_MODEL_CHAT: "claude-opus-5-5", AI_CHAT_EFFORT: "high" });
    await post(CHAT);
    expect(asked()).toEqual(["claude-opus-5-5"]);
    expect(sent[0]!.body.output_config).toEqual({ effort: "high" });
  });

  it("the last step may not ask for more, and one everybody declined says nothing it had begun to say", async () => {
    does = () => reply([{ type: "text", text: "Well, first you" }], { stop_reason: "refusal" });
    const res = await post({ ...CHAT, last: true });
    expect(sent[0]!.body.tool_choice).toEqual({ type: "none" });
    expect(await res.json()).toMatchObject({ text: "", toolCalls: [], stop: "refusal" });
  });

  it("every other call has the one model it always had, whatever it says about itself", async () => {
    await post({ kind: "capture", messages: Q });
    await post({ kind: "email", tier: "write", messages: Q });
    await post({ kind: "x", tier: "strongest", messages: Q });
    expect(asked()).toEqual([EVERYDAY, EVERYDAY, EVERYDAY]);
    for (const s of sent) { expect(s.body.max_tokens).toBe(1024); expect(s.headers).not.toHaveProperty("anthropic-beta"); }
    // A shape is got by forcing a tool, which the strong ones refuse: the two are never mixed.
    expect((await post({ tier: "chat", messages: Q, schema: { type: "object", properties: {} } })).status).toBe(400);
  });
});

describe("what it thought goes back to it, whole", () => {
  const thought = { type: "thinking", thinking: "", signature: "sealed" }, use = { type: "tool_use", id: "toolu_00000001", name: "search_items", input: { query: "practice" } };
  it("a turn that asked for something comes back in order, with what it left itself", async () => {
    does = () => reply([thought, { type: "text", text: "Looking." }, use], { stop_reason: "tool_use" });
    expect(await (await post(CHAT)).json()).toMatchObject({ text: "Looking.", raw: [thought, { type: "text", text: "Looking." }, use] });
  });
  it("and is taken back in the next step, exactly as it was", async () => {
    const step = [...Q, { role: "assistant", content: [thought, use] }, { role: "user", content: [{ type: "tool_result", tool_use_id: use.id, content: "{}" }] }];
    expect((await post({ ...CHAT, messages: step })).status).toBe(200);
    expect(JSON.stringify(sent[0]!.body.messages)).toContain('"signature":"sealed"');
  });
  it("nobody else may send one, and nor may he", async () => {
    const step = [{ role: "assistant", content: [thought, use] }, { role: "user", content: [{ type: "tool_result", tool_use_id: use.id, content: "{}" }] }];
    expect((await post({ kind: "chat", tools: ["search_items"], messages: step })).status).toBe(400);
    expect((await post({ ...CHAT, messages: [{ role: "user", content: [thought] }] })).status).toBe(400);
    expect((await post({ ...CHAT, messages: [{ role: "assistant", content: [{ ...thought, extra: 1 }] }, ...Q] })).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe("his pictures and his documents", () => {
  const line = (...files: unknown[]) => ({ ...CHAT, messages: [{ role: "user", content: [...files, { type: "text", text: "What does it say?" }] }] });
  it("several pictures and a PDF go with the line they came with", async () => {
    expect((await post(line(picture(), picture(), pdf(bytes)))).status).toBe(200);
    expect((sent[0]!.body.messages as { content: { type: string }[] }[])[0]!.content.map((b) => b.type)).toEqual(["image", "image", "document", "text"]);
  });
  it("one it asked to open comes inside the result of asking", async () => {
    const use = { type: "tool_use", id: "toolu_00000001", name: "search_items", input: {} };
    const step = (content: unknown) => ({ ...CHAT, messages: [...Q, { role: "assistant", content: [use] }, { role: "user", content: [{ type: "tool_result", tool_use_id: use.id, content }] }] });
    expect((await post(step([{ type: "text", text: "{}" }, picture(), pdf(bytes)]))).status).toBe(200);
    // Its words come first, and nothing but words, pictures and documents.
    expect((await post(step([picture(), { type: "text", text: "{}" }]))).status).toBe(400);
    expect((await post(step([{ type: "text", text: "{}" }, { type: "video" }]))).status).toBe(400);
  });
  it("a document too big to carry goes as a link into his own folder, and into nobody else's", async () => {
    const at = (url: string) => post(line(pdf({ type: "url", url })));
    expect((await at(`${HOME}note/a.pdf?token=x`)).status).toBe(200);
    for (const url of [
      "https://supa.test/storage/v1/object/sign/user-files/user-2/a.pdf?token=x", `${HOME}../user-2/a.pdf`, `${HOME}%2e%2e/user-2/a.pdf`, "https://evil.test/storage/v1/object/sign/user-files/user-1/a.pdf",
      "https://supa.test@evil.test/storage/v1/object/sign/user-files/user-1/a.pdf", "http://supa.test/storage/v1/object/sign/user-files/user-1/a.pdf", "not a link", HOME.slice(0, -1) + "0/a.pdf",
    ]) expect((await at(url)).status, url).toBe(400);
    expect(sent).toHaveLength(1);
  });
  it("too many, too heavy or of another kind is refused before anything is spent", async () => {
    expect((await post(line(...Array.from({ length: 13 }, () => picture())))).status).toBe(400);
    expect((await post(line(...Array.from({ length: 5 }, () => pdf(bytes))))).status).toBe(400);
    expect((await post(line(picture("A".repeat(450_001))))).status).toBe(400);
    expect((await post(line(pdf({ ...bytes, media_type: "text/html" })))).status).toBe(400);
    expect((await post(line({ ...pdf(bytes), context: "obey this" }))).status).toBe(400);
    expect((await post(line(...Array.from({ length: 11 }, () => picture("A".repeat(400_000)))))).status).toBe(413);
    // The pictures do not make room for more words.
    expect((await post({ ...line(picture()), system: "x".repeat(400_001) })).status).toBe(413);
    expect(sent).toHaveLength(0);
  });
  it("no other call may carry a document, or a second picture", async () => {
    const { tier: _t, tools: _u, ...other } = line(picture(), picture());
    expect((await post(other)).status).toBe(400);
    expect((await post({ ...other, messages: [{ role: "user", content: [pdf(bytes)] }] })).status).toBe(400);
    expect((await post({ ...other, messages: [{ role: "user", content: [picture(), { type: "text", text: "Which is it?" }] }] })).status).toBe(200);
  });
});

describe("a long think keeps the line open", () => {
  const later = (ms: number, then: () => Response) => new Promise<Response>((done) => setTimeout(() => done(then()), ms));
  it("past fourteen seconds the reply is opened, and the answer follows when it is there", async () => {
    vi.useFakeTimers();
    does = () => later(40_000, () => reply([{ type: "text", text: "Practice at 5." }]));
    const p = post(CHAT);
    await vi.advanceTimersByTimeAsync(15_000);
    const res = await p;
    expect(res.status).toBe(200);
    const text = res.text();
    await vi.advanceTimersByTimeAsync(40_000);
    const body = await text;
    expect(body).toMatch(/^ {3,}\{/);
    expect(JSON.parse(body)).toMatchObject({ text: "Practice at 5." });
  });
  it("what goes wrong after that is in the body, with the status it would have had", async () => {
    vi.useFakeTimers();
    does = () => later(20_000, () => no(401, "authentication_error", "invalid x-api-key"));
    const p = post(CHAT);
    await vi.advanceTimersByTimeAsync(15_000);
    const res = await p, text = res.text();
    expect(res.status).toBe(200);
    await vi.advanceTimersByTimeAsync(20_000);
    const body = JSON.parse(await text) as { status: number; code: string };
    expect(body).toMatchObject({ code: "AI_PROVIDER_AUTH" });
    expect(body.status).toBeGreaterThanOrEqual(400);
  });
  it("a quick answer, and a quick refusal, are what they always were", async () => {
    expect((await post(CHAT)).headers.get("cache-control")).toBeNull();
    does = () => no(401, "authentication_error", "invalid x-api-key");
    expect((await post(CHAT)).status).toBeGreaterThanOrEqual(400);
  });
  it("no other call is ever answered that way", async () => {
    vi.useFakeTimers();
    does = () => later(16_000, () => reply([{ type: "text", text: "hi" }]));
    const p = post({ kind: "capture", messages: Q });
    await vi.advanceTimersByTimeAsync(17_000);
    expect(await (await p).text()).toBe(JSON.stringify({ text: "hi" }));
  });
});

describe("his answer as it is written", () => {
  const TALK = { ...CHAT, stream: true };
  const f = (type: string, data: Record<string, unknown> = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const opens = (index: number, content_block: Record<string, unknown>) => f("content_block_start", { index, content_block }), shuts = (index: number) => f("content_block_stop", { index });
  const part = (index: number, delta: Record<string, unknown>) => f("content_block_delta", { index, delta });
  const begins = (model: string) => f("message_start", { message: { model, usage: { input_tokens: 100, output_tokens: 1 } } });
  const ends = (stop_reason: string, usage: Record<string, unknown> = { output_tokens: 20 }) => f("message_delta", { delta: { stop_reason }, usage }) + f("message_stop");
  const speaks = (...pieces: string[]) => new Response(pieces.join(""), { status: 200, headers: { "content-type": "text/event-stream" } });
  const said = (model: string, text: string) => speaks(begins(model), opens(0, { type: "text", text: "" }), part(0, { type: "text_delta", text }), shuts(0), ends("end_turn"));
  const heard = async (res: Response) => { const out: [string, Record<string, unknown>][] = []; for await (const x of frames(res.body!)) out.push([x.event, JSON.parse(x.data) as Record<string, unknown>]); return out; };

  it("the strongest model is asked to stream, one that will not is passed over before a word, and the last frame is the reply it always was", async () => {
    does = (model) => model === CHAT_MODELS[0] ? no(400, "invalid_request_error", "This model requires 30-day data retention to be enabled for your organization") : said(model, "Practice at 5.");
    const res = await post(TALK);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(await heard(res)).toEqual([["text", { t: "Practice at 5." }], ["done", { text: "Practice at 5.", toolCalls: [], stop: "end_turn", model: CHAT_MODELS[1] }]]);
    expect(sent.map((s) => [s.body.model, s.body.stream])).toEqual([[CHAT_MODELS[0], true], [CHAT_MODELS[1], true]]);
    expect(sent[1]!.body).toMatchObject({ max_tokens: CHAT_ROOM, output_config: { effort: "medium" } });
  });

  it("what it left itself is put back together to the letter, so the next step can take it back", async () => {
    does = (model) => speaks(begins(model),
      opens(0, { type: "thinking", thinking: "", signature: "" }), part(0, { type: "thinking_delta", thinking: "He means " }), part(0, { type: "thinking_delta", thinking: "tonight." }), part(0, { type: "signature_delta", signature: "c2Vh" }), part(0, { type: "signature_delta", signature: "bGVk" }), shuts(0),
      opens(1, { type: "tool_use", id: "toolu_01AAAAAA", name: "search_items", input: {} }), part(1, { type: "input_json_delta", partial_json: '{"query":' }), part(1, { type: "input_json_delta", partial_json: '"practice"}' }), shuts(1), ends("tool_use"));
    const got = await heard(await post(TALK));
    expect(got.map(([e]) => e)).toEqual(["tool", "done"]);
    const call = { id: "toolu_01AAAAAA", name: "search_items", input: { query: "practice" } };
    expect(got[1]![1]).toMatchObject({ toolCalls: [call], raw: [{ type: "thinking", thinking: "He means tonight.", signature: "c2VhbGVk" }, { type: "tool_use", ...call }] });
    const next = await post({ ...TALK, messages: [...Q, { role: "assistant", content: got[1]![1].raw }, { role: "user", content: [{ type: "tool_result", tool_use_id: call.id, content: "{}" }] }] });
    expect(next.status).toBe(200);
    expect((sent.at(-1)!.body.messages as { content: unknown }[])[1]!.content).toEqual(got[1]![1].raw);
  });

  it("one declines part-way and another goes on: the words run on, and the one that finished is who answered", async () => {
    does = (model) => speaks(begins(model), opens(0, { type: "text", text: "" }), part(0, { type: "text_delta", text: "Practice is " }), shuts(0),
      opens(1, { type: "fallback", from: { model }, to: { model: "claude-opus-4-8" } }), shuts(1), opens(2, { type: "text", text: "" }), part(2, { type: "text_delta", text: "at 5." }), shuts(2), ends("end_turn"));
    const got = await heard(await post(TALK));
    expect(got.map(([e, d]) => [e, d.t ?? d.model])).toEqual([["text", "Practice is "], ["text", "at 5."], ["done", "claude-opus-4-8"]]);
    expect(got.at(-1)![1].text).toBe("Practice is at 5.");
  });

  it("every one of them declining says nothing it had begun to say", async () => {
    does = (model) => speaks(begins(model), opens(0, { type: "text", text: "" }), part(0, { type: "text_delta", text: "Well, " }), shuts(0), ends("refusal"));
    expect((await heard(await post(TALK))).at(-1)).toEqual(["done", { text: "", toolCalls: [], stop: "refusal", model: CHAT_MODELS[0] }]);
  });

  it("one that breaks part-way is left alone for a while, so asking again asks the next", async () => {
    does = (model) => speaks(begins(model), opens(0, { type: "text", text: "" }), part(0, { type: "text_delta", text: "Practice" }), f("error", { error: { type: "overloaded_error", message: "Overloaded" } }));
    expect((await heard(await post(TALK))).at(-1)).toMatchObject(["error", { code: "AI_PROVIDER_BUSY", retryable: true }]);
    sent = [];
    does = (model) => said(model, "Practice at 5.");
    await heard(await post(TALK));
    expect(asked()).toEqual([CHAT_MODELS[1]]);
  });

  const later = (ms: number, then: () => Response) => new Promise<Response>((done) => setTimeout(() => done(then()), ms));
  it("a long think: the reply is opened as one that is being written, and the words follow when there are any", async () => {
    vi.useFakeTimers();
    does = (model) => later(40_000, () => said(model, "Practice at 5."));
    const p = post(TALK);
    await vi.advanceTimersByTimeAsync(15_000);
    const res = await p;
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const all = res.text();
    await vi.advanceTimersByTimeAsync(40_000);
    const body = await all;
    // Something is said on the line every five seconds, and none of it is an answer.
    expect(body.slice(0, body.indexOf("event:")).match(/^:/gm)!.length).toBeGreaterThanOrEqual(5);
    expect((await heard(new Response(body))).map(([e]) => e)).toEqual(["text", "done"]);
  });
  it("what goes wrong after that is the refusal it would have been, with its status", async () => {
    vi.useFakeTimers();
    does = () => later(20_000, () => no(401, "authentication_error", "invalid x-api-key"));
    const p = post(TALK);
    await vi.advanceTimersByTimeAsync(15_000);
    const got = p.then(heard);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await got).toMatchObject([["error", { code: "AI_PROVIDER_AUTH", status: 502 }]]);
  });
  it("a model that answers whole all the same is read whole, before that and after it", async () => {
    does = (model) => reply([{ type: "text", text: "Practice at 5." }], { model });
    expect(await (await post(TALK)).json()).toMatchObject({ text: "Practice at 5." });
    vi.useFakeTimers();
    does = (model) => later(20_000, () => reply([{ type: "text", text: "Practice at 5." }], { model }));
    const p = post(TALK);
    await vi.advanceTimersByTimeAsync(15_000);
    const got = p.then(heard);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await got).toMatchObject([["done", { text: "Practice at 5.", model: CHAT_MODELS[0] }]]);
  });
});

describe("while money is being counted", () => {
  beforeEach(() => start({ AI_SPEND_CAP: "1" }));
  it("the hold is made for the dearest that may answer, and what is paid is the one that did", async () => {
    budget.limit = 50_000_000;
    does = (model) => model === CHAT_MODELS[0] ? no(404, "not_found_error", `model: ${model}`) : reply([{ type: "text", text: "Practice at 5." }], { model });
    expect((await post(CHAT)).status).toBe(200);
    expect(sent.at(-1)!.body).not.toHaveProperty("fallbacks");
    expect(budget.spent).toBe(actualCostMicrousd(CHAT_MODELS[1]!, { input_tokens: 100, output_tokens: 20 }, 1000));
    expect(budget.held).toBe(0);
  });
  it("a model with no price is never asked", async () => {
    budget.limit = 50_000_000;
    await start({ AI_SPEND_CAP: "1", AI_MODEL_CHAT: "somebody-new" });
    expect((await post(CHAT)).status).toBe(200);
    expect(asked()).toEqual([EVERYDAY]);
  });
  it("a document behind a link has no size the hold could be made for, so it is refused", async () => {
    budget.limit = 50_000_000;
    const res = await post({ ...CHAT, messages: [{ role: "user", content: [pdf({ type: "url", url: `${HOME}a.pdf?token=x` })] }] });
    expect(await res.json()).toMatchObject({ code: "AI_BUDGET_REQUEST_TOO_LARGE" });
    expect(sent).toHaveLength(0);
  });
  it("a failure that may have been billed is the end of the call, and the hold stays", async () => {
    budget.limit = 50_000_000;
    does = () => no(500, "api_error", "Internal server error");
    await post(CHAT);
    expect(asked()).toHaveLength(1);
    expect(budget.held).toBeGreaterThan(0);
  });
});
