// THE CHAT THINKS WITH THE STRONGEST MODEL THERE IS (Dave, 26 December 2026: "the same level of intelligence, ability to recall, ability to make
// suggestions ... that you have here in Muse"; his order: "The strongest model tier available for the chat's reasoning, with the full thread, pictures
// and files included in what it reads before answering").
//
// AVAILABLE is the word that matters. Which models an account may use is not something this app can know ahead of time: one may ask for a data setting the
// account does not have, be out of reach for a key, or be busy. So the chat has a list, strongest first, and the everyday model the rest of the app
// uses stands at the end of it, asked exactly the way it always was. A model that turns a request down is not a failure he hears about: the next one
// answers. Only what no other model would mend (no credit, a spent limit, a refused key, more than fits) ends it.
//
// This file is the pure half: the list, how each is asked, and what its answer cost. api/ai.ts sends it. Nothing outside the chat uses these: every
// other call in the app forces a tool to get its shape back (structured.ts), which the newest models refuse.
import { actualCostMicrousd, type UsageCounts } from "./aiBudget";
import type { ProviderFailure } from "./providerFailure";

/** Strongest first. The third needs no thirty days of kept data, which the first two do. */
export const CHAT_MODELS: readonly string[] = ["claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5"];

/** `chosen` (AI_MODEL_CHAT, one or several with commas) takes the place of the list. The everyday model is always the last to be asked. */
export function chatChain(chosen: string | undefined, everyday: string): string[] {
  const named = (chosen ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [...new Set([...(named.length ? named : CHAT_MODELS), everyday])];
}

/** They always think before they answer and take how hard to think as a setting; and a request one of them declines can be answered by another inside the
 *  same call. */
const THINKS = /^claude-(?:fable-5(?:-\d)?|opus-5(?:-\d)?|sonnet-5-[56])$/;
export const thinks = (model: string): boolean => THINKS.test(model);

/** Room for the thinking and the answer both: thinking counts. */
export const CHAT_ROOM = 16_000;
/** The everyday model's, which does not think out of sight. */
export const PLAIN_ROOM = 4_096;
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];
/** Medium is what the maker gives for chat and everyday work: harder thinking takes longer than he will wait. AI_CHAT_EFFORT moves it. */
export const effortOf = (said: string | undefined): Effort => (EFFORTS as readonly string[]).includes(said ?? "") ? said as Effort : "medium";

export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

interface Block { type?: string; text?: string; [k: string]: unknown }
interface Msg { role?: unknown; content?: unknown }
export interface ChatBase { system?: unknown; tools?: readonly unknown[] | null; messages: readonly unknown[] }

/** What only a thinking model writes, and only another of them can read. */
const OWN: readonly string[] = ["thinking", "redacted_thinking", "fallback"];
const MARKABLE: readonly string[] = ["text", "image", "document", "tool_use", "tool_result"];
const blocksOf = (m: Msg): Block[] => typeof m.content === "string" ? [{ type: "text", text: m.content }] : Array.isArray(m.content) ? m.content as Block[] : [];

/** THE CONVERSATION IS PAID FOR ONCE. Everything before the line being answered is the same bytes it was last time (chat/thread.ts), so its end is marked
 *  and the provider reads it back at a small part of the price. The line itself comes with what the app knows right now, which is different every time. */
export function markThread(messages: readonly unknown[]): unknown[] {
  const list = messages as readonly Msg[];
  let at = list.length - 1;
  while (at >= 0 && !(list[at]!.role === "user" && !blocksOf(list[at]!).some((b) => b.type === "tool_result"))) at--;
  if (at < 1) return [...messages];
  const blocks = blocksOf(list[at - 1]!);
  let end = blocks.length - 1;
  while (end >= 0 && !(MARKABLE.includes(String(blocks[end]!.type)) && !(blocks[end]!.type === "text" && !blocks[end]!.text))) end--;
  if (end < 0) return [...messages];
  const marked = { ...(list[at - 1] as object), content: blocks.map((b, i) => (i === end ? { ...b, cache_control: { type: "ephemeral" } } : b)) };
  return messages.map((m, i) => (i === at - 1 ? marked : m));
}

/** For a model that did not write them and could not read them. A turn is never left with nothing in it. */
export function withoutThinking(messages: readonly unknown[]): unknown[] {
  return messages.map((m) => {
    const c = (m as Msg).content;
    if (!Array.isArray(c) || !c.some((b) => OWN.includes(String((b as Block).type)))) return m;
    const left = c.filter((b) => !OWN.includes(String((b as Block).type)));
    return { ...(m as object), content: left.length ? left : [{ type: "text", text: "(nothing said)" }] };
  });
}

/** One request, as this model takes it. `last`: no more lookups are coming, so it answers in words. `bare`: with nothing the everyday model would not
 *  take. */
export function chatRequest(model: string, base: ChatBase, o: { effort: Effort; last?: boolean; bare?: boolean; fallback?: boolean }): { body: Record<string, unknown>; headers: Record<string, string> } {
  const strong = thinks(model), full = strong && !o.bare;
  return {
    body: {
      model,
      max_tokens: strong ? CHAT_ROOM : PLAIN_ROOM,
      ...(full ? { output_config: { effort: o.effort }, cache_control: { type: "ephemeral" }, ...(o.fallback === false ? {} : { fallbacks: "default" }) } : {}),
      ...(base.system === undefined ? {} : { system: base.system }),
      ...(base.tools ? { tools: base.tools, ...(o.last && full ? { tool_choice: { type: "none" } } : {}) } : {}),
      messages: full ? markThread(base.messages) : strong ? [...base.messages] : withoutThinking(base.messages),
    },
    headers: full && o.fallback !== false ? { "anthropic-beta": FALLBACK_BETA } : {},
  };
}

/** Would another model answer what this one would not? The account's own troubles are the same whichever is asked, and so is too much to read. */
export const asksTheNext = (f: ProviderFailure): boolean => f.code === "AI_PROVIDER_ACCESS" || f.code === "AI_PROVIDER_RATE" || f.code === "AI_PROVIDER_BUSY" || f.code === "AI_PROVIDER_REJECTED";
/** It was the way it was asked, and not the model: once more without what is new. */
export const askedWrong = (f: ProviderFailure): boolean => f.code === "AI_PROVIDER_REJECTED" && /fallback|anthropic-beta|output_config|effort|cache_control|tool_choice|extra inputs/i.test(f.said ?? "");

// A model that turned a request down which the next one answered is left alone for a while, so he waits for it once and not on every line.
const resting = new Map<string, number>();
// And one that wanted to be asked the plain way is asked that way from then on.
const plain = new Set<string>();
export const askPlain = (model: string): void => { plain.add(model); };
export const isPlain = (model: string): boolean => plain.has(model);
export const REST_MS = 10 * 60_000, BUSY_REST_MS = 30_000;
export const restModel = (model: string, f: ProviderFailure, now: number): void => { resting.set(model, now + (f.code === "AI_PROVIDER_RATE" || f.code === "AI_PROVIDER_BUSY" ? BUSY_REST_MS : REST_MS)); };
/** The ones to ask now. With every one of them resting they are all asked again: somebody has to answer him. */
export function awake(chain: readonly string[], now: number): string[] {
  const up = chain.filter((m, i) => i === chain.length - 1 || (resting.get(m) ?? 0) <= now);
  return up.length ? up : [...chain];
}
/** For tests: nothing is resting. */
export const wakeModels = (): void => { resting.clear(); plain.clear(); };

interface Iteration extends UsageCounts { type?: unknown; model?: unknown }
/** What it cost, over every model that ran: `usage.iterations` lists each try when one declined and another answered. Null when any of it cannot be priced,
 *  and then the caller takes the most it could have been. */
export function chatCostMicrousd(asked: string, answered: string, usage: UsageCounts & { iterations?: unknown } | undefined, permille: number): number | null {
  const tries = Array.isArray(usage?.iterations) ? (usage.iterations as Iteration[]) : [];
  if (tries.length < 2) return actualCostMicrousd(answered, usage, permille);
  let sum = 0;
  for (const t of tries) {
    const c = actualCostMicrousd(typeof t.model === "string" ? t.model : t.type === "fallback_message" ? answered : asked, t, permille);
    if (c === null) return null;
    sum += c;
  }
  return sum;
}
