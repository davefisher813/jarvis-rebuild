// WHAT A TOOL CALL LOOKS LIKE ON THE WIRE (chat box order, 2026-10-24). Pure and shared: the proxy checks every tool block that arrives
// and shapes every reply that leaves with these, and the app builds the same blocks, so both ends hold one definition.
//
// The proxy stays stateless. A tool turn is a conversation the APP carries: it sends the messages so far plus the names of the tools it
// wants, the proxy returns the model's text and any tool calls, the app's dispatcher runs them, and the next request carries what they
// returned as tool_result blocks. Nothing here runs a tool. A tool_use block is the model asking; only the dispatcher acts.
//
// Every block is bounded here, because this is the door a hostile body would use:
//   - a tool_use may appear only in an assistant message and a tool_result only in a user one;
//   - only a tool NAMED on this request may be used or answered, so history cannot smuggle in a tool the request did not offer;
//   - ids are the provider's own shape, an input is a plain object under a size, a result is a string under a size.

import type { ToolName } from "./registry";

/** One call the model asked for, after the proxy has checked it. */
export interface ToolCall {
  id: string;
  name: ToolName;
  input: Record<string, unknown>;
}

/** A list he dictates is one call for each thing in it, all in one reply (26 December 2026: he said seven tasks; four was the most that got through), and a
 *  season on one sheet of paper is one for each game. */
export const MAX_TOOL_USE_PER_REPLY = 60;
/** A note he dictates goes through as its own words, up to what the note tool takes (registry.ts), and a job for his agents whole. */
export const MAX_TOOL_INPUT_BYTES = 16000;
export const MAX_TOOL_RESULT_BYTES = 12000;

const ID = /^[A-Za-z0-9_-]{8,64}$/;

export function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).length;
}

function plainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Is this tool_use or tool_result block acceptable in a message of this role, given the tools this request names? Anything else about
 * a block (text, an image) is the proxy's own check; this only judges the two tool kinds, and says no to a kind it does not know.
 * `opened`: the chat may be handed the picture or the document it asked to open, behind the words of the result. Judged by whoever asks.
 */
export function toolBlockOk(blk: Record<string, unknown>, role: unknown, allowed: ReadonlySet<string>, opened?: (b: Record<string, unknown>) => boolean): boolean {
  if (allowed.size === 0) return false;
  if (blk.type === "tool_use") {
    if (role !== "assistant") return false;
    if (typeof blk.id !== "string" || !ID.test(blk.id)) return false;
    if (typeof blk.name !== "string" || !allowed.has(blk.name)) return false;
    if (!plainObject(blk.input)) return false;
    return utf8Bytes(JSON.stringify(blk.input)) <= MAX_TOOL_INPUT_BYTES;
  }
  if (blk.type === "tool_result") {
    if (role !== "user") return false;
    if (typeof blk.tool_use_id !== "string" || !ID.test(blk.tool_use_id)) return false;
    const [words, ...files] = typeof blk.content === "string" ? [{ type: "text", text: blk.content }] : opened && Array.isArray(blk.content) ? blk.content as Record<string, unknown>[] : [];
    if (words?.type !== "text" || typeof words.text !== "string" || utf8Bytes(words.text) > MAX_TOOL_RESULT_BYTES) return false;
    if (!files.every((f) => plainObject(f) && opened!(f))) return false;
    return blk.is_error === undefined || typeof blk.is_error === "boolean";
  }
  return false;
}

/** WHAT A MODEL THAT THINKS LEAVES ITSELF (ai/chatModel.ts): what it had worked out when it asked for a lookup, sealed by its maker. It goes back exactly as
 *  it came with the lookup's result, or it starts over. Nobody here reads it and no screen draws it; the seal is checked by the provider. */
export type OwnBlock =
  | { type: "thinking"; thinking: string; signature: string }
  | { type: "redacted_thinking"; data: string }
  | { type: "fallback"; from: { model: string }; to: { model: string } };
export const MAX_OWN_BYTES = 200_000;
const modelNamed = (v: unknown): boolean => plainObject(v) && typeof v.model === "string" && v.model.length <= 80;
export const isOwnKind = (type: unknown): boolean => type === "thinking" || type === "redacted_thinking" || type === "fallback";
/** One of those, whole, and in the model's own turn. */
export function ownBlockOk(blk: Record<string, unknown>, role: unknown): blk is OwnBlock {
  if (role !== "assistant" || !isOwnKind(blk.type) || utf8Bytes(JSON.stringify(blk)) > MAX_OWN_BYTES) return false;
  if (blk.type === "thinking") return typeof blk.thinking === "string" && typeof blk.signature === "string" && Object.keys(blk).length === 3;
  if (blk.type === "redacted_thinking") return typeof blk.data === "string" && Object.keys(blk).length === 2;
  return modelNamed(blk.from) && modelNamed(blk.to) && Object.keys(blk).length === 3;
}
/** One of those as the provider sent it, with nothing beside it. */
function ownBlock(b: Record<string, unknown>): OwnBlock | null {
  const o = b.type === "thinking" ? { type: b.type, thinking: b.thinking ?? "", signature: b.signature } : b.type === "redacted_thinking" ? { type: b.type, data: b.data }
    : b.type === "fallback" ? { type: b.type, from: b.from, to: b.to } : null;
  return o && ownBlockOk(o, "assistant") ? o : null;
}

export type RawBlock = OwnBlock | { type: "text"; text: string } | { type: "tool_use"; id: string; name: ToolName; input: Record<string, unknown> };
export interface Reply {
  text: string;
  toolCalls: ToolCall[];
  /** Its whole turn in order, when it asked for something and left itself anything: what goes back with the results. */
  raw?: RawBlock[];
}

interface ReplyBlock { type?: string; text?: string; id?: string; name?: string; input?: unknown }

/**
 * The model's reply as the app receives it: its words, and the calls it asked for. A call that names a tool this request did not offer,
 * carries an id of the wrong shape or an input that is not a plain object is dropped here rather than forwarded, and so are the calls
 * past the limit: the app answers exactly the calls it was shown, so the conversation it carries stays whole.
 */
export function shapeReply(content: ReplyBlock[] | undefined, allowed: ReadonlySet<string>): Reply {
  // One model declined part way and another went on from there: what the first had worked out and asked for is not the answer's. Its words are.
  const all = content ?? [], turned = all.map((b) => b.type).lastIndexOf("fallback"), blocks = all.filter((b, i) => i >= turned || b.type === "text" || b.type === "fallback");
  const text = blocks.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  const toolCalls: ToolCall[] = [];
  for (const b of blocks) {
    if (b.type !== "tool_use" || toolCalls.length >= MAX_TOOL_USE_PER_REPLY) continue;
    if (typeof b.id !== "string" || !ID.test(b.id) || typeof b.name !== "string" || !allowed.has(b.name) || !plainObject(b.input)) continue;
    toolCalls.push({ id: b.id, name: b.name as ToolName, input: b.input });
  }
  if (!toolCalls.length || !blocks.some((b) => isOwnKind(b.type))) return { text, toolCalls };
  const kept = new Map(toolCalls.map((c) => [c.id, c]));
  const raw = blocks.map((b): RawBlock | null | undefined => {
    // A text with nothing in it is refused when it comes back, and is not counted when what came before is compared.
    if (b.type === "text") return b.text?.trim() ? { type: "text", text: b.text } : undefined;
    if (b.type === "tool_use") { const c = kept.get(String(b.id)); return c && { type: "tool_use", ...c }; }
    return isOwnKind(b.type) ? ownBlock(b as Record<string, unknown>) : undefined;
  });
  // Each of them leans on the one before it: with one that cannot be read, none of them goes back.
  return raw.includes(null) ? { text, toolCalls } : { text, toolCalls, raw: raw.filter((b): b is RawBlock => !!b) };
}
