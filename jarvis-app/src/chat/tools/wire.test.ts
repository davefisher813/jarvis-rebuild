import { describe, it, expect } from "vitest";
import { MAX_OWN_BYTES, MAX_TOOL_INPUT_BYTES, MAX_TOOL_RESULT_BYTES, MAX_TOOL_USE_PER_REPLY, ownBlockOk, shapeReply, toolBlockOk, utf8Bytes } from "./wire";

// WHAT A TOOL CALL LOOKS LIKE ON THE WIRE (chat box order, 2026-10-24). This is the door a hostile body would use, so both directions
// are held here: what the proxy lets in, and what it lets out.

const ALLOWED = new Set(["search_items", "get_schedule"]);
const use = (over: Record<string, unknown> = {}) => ({ type: "tool_use", id: "toolu_01AbCdEf", name: "search_items", input: { query: "plumber" }, ...over });
const result = (over: Record<string, unknown> = {}) => ({ type: "tool_result", tool_use_id: "toolu_01AbCdEf", content: '{"ok":true}', ...over });

describe("toolBlockOk: a tool_use may only be the assistant's, a tool_result only the person's turn", () => {
  it("accepts a well-formed call and its result in their own roles", () => {
    expect(toolBlockOk(use(), "assistant", ALLOWED)).toBe(true);
    expect(toolBlockOk(result(), "user", ALLOWED)).toBe(true);
    expect(toolBlockOk(result({ is_error: true }), "user", ALLOWED)).toBe(true);
  });

  it("refuses the wrong role", () => {
    expect(toolBlockOk(use(), "user", ALLOWED)).toBe(false);
    expect(toolBlockOk(result(), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(use(), undefined, ALLOWED)).toBe(false);
  });

  it("refuses everything when the request named no tools, so history cannot smuggle a tool in", () => {
    expect(toolBlockOk(use(), "assistant", new Set())).toBe(false);
    expect(toolBlockOk(result(), "user", new Set())).toBe(false);
  });

  it("refuses a tool the request did not offer, even though it is a real one", () => {
    expect(toolBlockOk(use({ name: "recall_facts" }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(use({ name: "run_query" }), "assistant", ALLOWED)).toBe(false);
  });

  it("checks ids, inputs and results are the shapes the provider sends", () => {
    expect(toolBlockOk(use({ id: "short" }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(use({ id: "bad id with spaces" }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(use({ id: undefined }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(use({ input: "query=plumber" }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(use({ input: [1] }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(use({ input: null }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(result({ tool_use_id: "x" }), "user", ALLOWED)).toBe(false);
    expect(toolBlockOk(result({ content: { ok: true } }), "user", ALLOWED)).toBe(false);
    expect(toolBlockOk(result({ is_error: "yes" }), "user", ALLOWED)).toBe(false);
  });

  it("bounds sizes, in bytes", () => {
    expect(toolBlockOk(use({ input: { query: "x".repeat(MAX_TOOL_INPUT_BYTES) } }), "assistant", ALLOWED)).toBe(false);
    expect(toolBlockOk(result({ content: "x".repeat(MAX_TOOL_RESULT_BYTES) }), "user", ALLOWED)).toBe(true);
    expect(toolBlockOk(result({ content: "x".repeat(MAX_TOOL_RESULT_BYTES + 1) }), "user", ALLOWED)).toBe(false);
    // Three bytes a character: the same number of characters is three times the weight.
    expect(toolBlockOk(result({ content: "…".repeat(MAX_TOOL_RESULT_BYTES / 3 + 1) }), "user", ALLOWED)).toBe(false);
    expect(utf8Bytes("…")).toBe(3);
  });

  // 26 December 2026: the chat may be handed the picture or the document it asked to open.
  it("a result may hold what was opened behind its words, judged by whoever asks, and only for the chat", () => {
    const image = { type: "image", source: {} }, held = result({ content: [{ type: "text", text: "{}" }, image] });
    expect(toolBlockOk(held, "user", ALLOWED, () => true)).toBe(true);
    expect(toolBlockOk(held, "user", ALLOWED, () => false)).toBe(false);
    expect(toolBlockOk(held, "user", ALLOWED)).toBe(false);
    expect(toolBlockOk(result({ content: [image] }), "user", ALLOWED, () => true)).toBe(false);
    expect(toolBlockOk(result({ content: [{ type: "text", text: "x".repeat(MAX_TOOL_RESULT_BYTES + 1) }, image] }), "user", ALLOWED, () => true)).toBe(false);
  });

  it("does not judge a block that is not a tool block", () => {
    expect(toolBlockOk({ type: "text", text: "hi" }, "user", ALLOWED)).toBe(false);
    expect(toolBlockOk({ type: "image" }, "user", ALLOWED)).toBe(false);
  });
});

describe("shapeReply: what leaves the proxy", () => {
  it("returns the words and the calls, in order", () => {
    const r = shapeReply([
      { type: "text", text: "Let me look. " },
      { type: "tool_use", id: "toolu_aaaaaaaa", name: "search_items", input: { query: "a" } },
      { type: "text", text: "And the schedule." },
      { type: "tool_use", id: "toolu_bbbbbbbb", name: "get_schedule", input: { from: "2026-10-26", to: "2026-10-26" } },
    ], ALLOWED);
    expect(r.text).toBe("Let me look. And the schedule.");
    expect(r.toolCalls.map((c) => c.name)).toEqual(["search_items", "get_schedule"]);
  });

  it("drops a call to a tool this request did not offer, or with a bad id or input", () => {
    const r = shapeReply([
      { type: "tool_use", id: "toolu_aaaaaaaa", name: "recall_facts", input: {} },
      { type: "tool_use", id: "x", name: "search_items", input: {} },
      { type: "tool_use", id: "toolu_cccccccc", name: "search_items", input: "no" },
      { type: "tool_use", id: "toolu_dddddddd", name: "search_items", input: { query: "ok" } },
    ], ALLOWED);
    expect(r.toolCalls).toEqual([{ id: "toolu_dddddddd", name: "search_items", input: { query: "ok" } }]);
  });

  it("returns at most as many calls as a long list of his needs, so the conversation the app carries stays whole", () => {
    const many = Array.from({ length: MAX_TOOL_USE_PER_REPLY + 5 }, (_, i) => ({ type: "tool_use", id: `toolu_${String(i).padStart(8, "0")}`, name: "search_items", input: { query: String(i) } }));
    expect(shapeReply(many, ALLOWED).toolCalls).toHaveLength(MAX_TOOL_USE_PER_REPLY);
  });

  // What a thinking model leaves itself goes back exactly as it came, or not at all: one that cannot be read takes the rest with it.
  const thought = { type: "thinking", thinking: "", signature: "sealed" }, asks = { type: "tool_use", id: "toolu_01AbCdEf", name: "search_items", input: { query: "plumber" } };
  it("keeps a turn that asked for something whole and in order, without the empty text the provider will not take back", () => {
    const r = shapeReply([thought, { type: "text", text: "" }, { type: "text", text: "Looking." }, asks], ALLOWED);
    expect(r).toEqual({ text: "Looking.", toolCalls: [{ id: asks.id, name: asks.name, input: asks.input }], raw: [thought, { type: "text", text: "Looking." }, asks] });
  });
  it("with one of them unreadable, none of them goes back, and the words and the call still do", () => {
    const r = shapeReply([{ type: "thinking", thinking: "" }, thought, asks] as never, ALLOWED);
    expect(r).not.toHaveProperty("raw");
    expect(r.toolCalls).toHaveLength(1);
  });
  it("an answer in words has nothing to go back with", () => {
    expect(shapeReply([thought, { type: "text", text: "Friday." }], ALLOWED)).toEqual({ text: "Friday.", toolCalls: [] });
  });
  it("what a model asked for before it declined is never run: the one that went on from there is the answer's", () => {
    const turned = { type: "fallback", from: { model: "a" }, to: { model: "b" } };
    const r = shapeReply([{ type: "text", text: "First. " }, { ...asks, id: "toolu_01Before1" }, turned, { type: "text", text: "Then." }, asks] as never, ALLOWED);
    expect(r.text).toBe("First. Then.");
    expect(r.toolCalls.map((x) => x.id)).toEqual([asks.id]);
    expect(r.raw).toEqual([{ type: "text", text: "First. " }, turned, { type: "text", text: "Then." }, asks]);
  });
  it("only a model's own turn may hold one, whole, with nothing beside it, and under a size", () => {
    expect(ownBlockOk(thought, "assistant")).toBe(true);
    expect(ownBlockOk(thought, "user")).toBe(false);
    expect(ownBlockOk({ ...thought, more: 1 }, "assistant")).toBe(false);
    expect(ownBlockOk({ type: "redacted_thinking", data: "x".repeat(MAX_OWN_BYTES) }, "assistant")).toBe(false);
    expect(ownBlockOk({ type: "text", text: "hi" }, "assistant")).toBe(false);
  });

  it("an empty or missing reply is empty, not an error", () => {
    expect(shapeReply(undefined, ALLOWED)).toEqual({ text: "", toolCalls: [] });
    expect(shapeReply([], ALLOWED)).toEqual({ text: "", toolCalls: [] });
  });
});
