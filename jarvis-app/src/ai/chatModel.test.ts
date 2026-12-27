// THE CHAT'S MODELS (Dave, 26 December 2026: "The strongest model tier available for the chat's reasoning"). The pure half of it: which ones, in what
// order, how each is asked, which refusals the next one mends, and what an answer cost. api/ai.ts sends it (aiProxyChat.test.ts).
import { beforeEach, describe, expect, it } from "vitest";
import { askedWrong, askPlain, asksTheNext, awake, BUSY_REST_MS, chatChain, chatCostMicrousd, CHAT_MODELS, chatRequest, CHAT_ROOM, effortOf, FALLBACK_BETA, isPlain, markThread, PLAIN_ROOM, restModel, REST_MS, thinks, wakeModels, withoutThinking } from "./chatModel";
import { actualCostMicrousd, nanoPriceOf } from "./aiBudget";
import { classifyUpstream } from "./providerFailure";

const EVERYDAY = "claude-sonnet-4-6";
const said = (status: number, type: string, message: string) => classifyUpstream(status, JSON.stringify({ type: "error", error: { type, message } }));
beforeEach(() => wakeModels());

describe("which models, in what order", () => {
  it("strongest first, and the everyday one is always the last to be asked", () => {
    expect(chatChain(undefined, EVERYDAY)).toEqual([...CHAT_MODELS, EVERYDAY]);
    expect(chatChain("", EVERYDAY)).toEqual([...CHAT_MODELS, EVERYDAY]);
  });
  it("AI_MODEL_CHAT takes the place of the list, one or several, and nothing is asked twice", () => {
    expect(chatChain("claude-opus-5-6", EVERYDAY)).toEqual(["claude-opus-5-6", EVERYDAY]);
    expect(chatChain(" claude-opus-5-6 , claude-opus-5-5 ", EVERYDAY)).toEqual(["claude-opus-5-6", "claude-opus-5-5", EVERYDAY]);
    expect(chatChain(EVERYDAY, EVERYDAY)).toEqual([EVERYDAY]);
  });
  it("each of them has a price, so money can be counted with them on", () => {
    for (const m of CHAT_MODELS) expect(nanoPriceOf(m), m).toBeTruthy();
  });
  it("how hard to think is one of the five words, and medium when it is not", () => {
    expect(effortOf("high")).toBe("high");
    for (const x of [undefined, "", "HIGH", "a lot"]) expect(effortOf(x)).toBe("medium");
  });
});

describe("how each one is asked", () => {
  const base = { system: "RULES", tools: [{ name: "search_items" }], messages: [{ role: "user", content: "hi" }, { role: "assistant", content: "Hello" }, { role: "user", content: "What is next?" }] };
  it("the strong ones think, with room for it, and may be answered for by another when one declines", () => {
    const { body, headers } = chatRequest(CHAT_MODELS[0]!, base, { effort: "medium" });
    expect(body).toMatchObject({ model: CHAT_MODELS[0], max_tokens: CHAT_ROOM, output_config: { effort: "medium" }, fallbacks: "default", system: "RULES", tools: base.tools });
    expect(headers).toEqual({ "anthropic-beta": FALLBACK_BETA });
    // They think without being told to, and refuse a request that says how.
    for (const k of ["thinking", "temperature", "top_p", "top_k", "tool_choice"]) expect(body).not.toHaveProperty(k);
  });
  it("on the last step it may not ask for more, and it answers in words", () => {
    expect(chatRequest(CHAT_MODELS[0]!, base, { effort: "low", last: true }).body.tool_choice).toEqual({ type: "none" });
    expect(chatRequest(CHAT_MODELS[0]!, { ...base, tools: null }, { effort: "low", last: true }).body).not.toHaveProperty("tool_choice");
  });
  it("asked the plain way it carries nothing the everyday model would not take, and keeps the room to think", () => {
    const { body, headers } = chatRequest(CHAT_MODELS[0]!, base, { effort: "medium", bare: true, last: true });
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "system", "tools"]);
    expect(body.max_tokens).toBe(CHAT_ROOM);
    expect(headers).toEqual({});
  });
  it("while money is counted, nothing runs inside the call that was not held for", () => {
    const { body, headers } = chatRequest(CHAT_MODELS[0]!, base, { effort: "medium", fallback: false });
    expect(body).not.toHaveProperty("fallbacks");
    expect(headers).toEqual({});
  });
  it("the everyday model is asked exactly the way it always was, with nothing of another's thinking in it", () => {
    expect(thinks(EVERYDAY)).toBe(false);
    const turn = { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "s" }, { type: "tool_use", id: "toolu_00000001", name: "search_items", input: {} }] };
    const { body, headers } = chatRequest(EVERYDAY, { ...base, messages: [...base.messages, turn] }, { effort: "max", last: true });
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "system", "tools"]);
    expect(body.max_tokens).toBe(PLAIN_ROOM);
    expect(JSON.stringify(body.messages)).not.toContain("thinking");
    expect(headers).toEqual({});
  });
});

describe("the conversation is paid for once", () => {
  const marked = (m: unknown[]) => m.map((x) => (x as { content: unknown }).content).map((c) => (Array.isArray(c) ? c.map((b) => !!(b as { cache_control?: unknown }).cache_control) : false));
  it("the end of what came before his line is marked, and his line is not", () => {
    const out = markThread([{ role: "user", content: "one" }, { role: "assistant", content: "two" }, { role: "user", content: [{ type: "text", text: "records" }, { type: "text", text: "three" }] }]);
    expect(marked(out)).toEqual([false, [true], [false, false]]);
    // The words are what they were.
    expect(JSON.stringify(out)).toContain("two");
  });
  it("in the middle of a turn the mark stays where it was: before the line that began it", () => {
    const thread = [{ role: "user", content: "one" }, { role: "assistant", content: "two" }, { role: "user", content: "three" }];
    const step = [...thread, { role: "assistant", content: [{ type: "tool_use", id: "toolu_00000001", name: "x", input: {} }] }, { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_00000001", content: "{}" }] }];
    expect(marked(markThread(step)).slice(0, 3)).toEqual(marked(markThread(thread)));
  });
  it("a first line has nothing before it to mark", () => {
    const one = [{ role: "user", content: "hi" }];
    expect(markThread(one)).toEqual(one);
  });
  it("a turn that held only thinking is never left with nothing in it", () => {
    expect(withoutThinking([{ role: "assistant", content: [{ type: "redacted_thinking", data: "x" }] }])).toEqual([{ role: "assistant", content: [{ type: "text", text: "(nothing said)" }] }]);
    const plain = [{ role: "user", content: "hi" }];
    expect(withoutThinking(plain)[0]).toBe(plain[0]);
  });
});

describe("what a refusal means", () => {
  it("no access, too many at once, busy, or a request it will not take: the next one is asked", () => {
    expect(asksTheNext(said(403, "permission_error", "Your account does not have access to this model"))).toBe(true);
    expect(asksTheNext(said(404, "not_found_error", "model: claude-fable-5-2"))).toBe(true);
    expect(asksTheNext(said(429, "rate_limit_error", "This request would exceed your rate limit"))).toBe(true);
    expect(asksTheNext(said(529, "overloaded_error", "Overloaded"))).toBe(true);
    expect(asksTheNext(said(400, "invalid_request_error", "This model requires 30-day data retention"))).toBe(true);
  });
  it("no credit, a spent limit, a refused key or too much to read is the same whoever is asked", () => {
    expect(asksTheNext(said(400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API"))).toBe(false);
    expect(asksTheNext(said(400, "invalid_request_error", "You have reached your specified API usage limits"))).toBe(false);
    expect(asksTheNext(said(401, "authentication_error", "invalid x-api-key"))).toBe(false);
    expect(asksTheNext(said(413, "request_too_large", "Request exceeds the maximum size"))).toBe(false);
  });
  it("one that will not take what is new in the request is asked once more the plain way", () => {
    expect(askedWrong(said(400, "invalid_request_error", "fallbacks: Extra inputs are not permitted"))).toBe(true);
    expect(askedWrong(said(400, "invalid_request_error", "output_config.effort: not supported"))).toBe(true);
    expect(askedWrong(said(400, "invalid_request_error", "This model requires 30-day data retention"))).toBe(false);
    askPlain("claude-opus-5-6");
    expect(isPlain("claude-opus-5-6")).toBe(true);
    expect(isPlain("claude-opus-5-5")).toBe(false);
  });
});

describe("one that would not answer is left alone for a while", () => {
  const chain = ["a", "b", "everyday"], now = 1_000_000;
  it("ten minutes for a setting, half a minute for a busy one, and then it is asked again", () => {
    restModel("a", said(404, "not_found_error", "model: a"), now);
    restModel("b", said(529, "overloaded_error", "Overloaded"), now);
    expect(awake(chain, now + 1)).toEqual(["everyday"]);
    expect(awake(chain, now + BUSY_REST_MS)).toEqual(["b", "everyday"]);
    expect(awake(chain, now + REST_MS)).toEqual(chain);
  });
  it("the last one is always asked: somebody has to answer him", () => {
    restModel("everyday", said(529, "overloaded_error", "Overloaded"), now);
    expect(awake(chain, now + 1)).toEqual(chain);
  });
});

describe("what an answer cost", () => {
  const usage = { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  it("is the price of the model that answered", () => {
    expect(chatCostMicrousd("claude-fable-5-2", "claude-fable-5-2", usage, 1000)).toBe(actualCostMicrousd("claude-fable-5-2", usage, 1000));
  });
  it("is every try, each at its own price, when one declined and another answered", () => {
    const iterations = [{ type: "message", model: "claude-fable-5-2", ...usage }, { type: "fallback_message", model: "claude-opus-5-5", ...usage }];
    expect(chatCostMicrousd("claude-fable-5-2", "claude-opus-5-5", { ...usage, iterations }, 1000)).toBe(actualCostMicrousd("claude-fable-5-2", usage, 1000)! + actualCostMicrousd("claude-opus-5-5", usage, 1000)!);
  });
  it("is unknown when any of it cannot be priced, and the caller takes the most it could have been", () => {
    const iterations = [{ type: "message", model: "claude-fable-5-2", ...usage }, { type: "fallback_message", model: "somebody-new", ...usage }];
    expect(chatCostMicrousd("claude-fable-5-2", "somebody-new", { ...usage, iterations }, 1000)).toBeNull();
  });
});
