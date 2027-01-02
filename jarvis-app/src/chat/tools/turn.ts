// ONE TURN OF THE CHAT WITH TOOLS (chat box order, 2026-10-24). The model is asked; if it asks for tools the dispatcher runs them and the
// results go back; this repeats until the model answers in words or the turn's budget is spent. The loop is a plain `for` with a ceiling
// in code (MAX_STEPS model calls, MAX_CALLS_PER_TURN tool calls, byte caps on what comes back): nothing the model says can extend it.
//
// It carries the conversation, the proxy stays stateless: each step re-sends the messages so far, with the model's own tool_use blocks
// and the tool_results the dispatcher produced. Each step is its own request (its own request id, its own budget reservation), so the
// dollar cap meters a tool turn exactly as it meters any other calls.
//
// WHAT WAS SENT IS NEVER CHANGED, ONLY ADDED TO (26 December 2026). A model that thinks leaves what it had worked out sealed in its turn (wire.ts, OwnBlock),
// and the seal holds only while everything before it is what it was. So its turn goes back exactly as it came, a line of the app's own that it has
// answered stays where it was, and an answer put together from several parts goes back as words.
//
// What the turn RETURNS is what happened, not what the model said happened: the outcomes are the dispatcher's own, and the thread draws
// receipts and provenance from them (law 3, "action claims render only from dispatcher states, never from the model's words").

import type { AIMessage, AIBlock, AITurn, OnWords } from "../../ai/AIService";
import { TOOL_REGISTRY } from "./registry";
import { MAX_STEPS, dispatch, newBudget, type DispatchDeps, type Outcome, type RecordRef } from "./dispatcher";
import { WRAP_UP, EMPTY_AGAIN } from "./toolPrompt";

export interface TurnDeps {
  /** One model step: the messages so far in, the model's words and its calls out. ChatFlow binds the system prompt, the tool names and the gate. `last`: it
   *  may not ask for more. `words`, handed over only when `writing` is listening, is told the step's words so far as they are written, and `calling` once
   *  the model has begun asking for a tool. A try that died tells it "" before it is made again: what was heard is taken back. */
  step(messages: AIMessage[], last?: boolean, words?: OnWords): Promise<AITurn>;
  /** AS IT IS WRITTEN (line 19 of his list of 26 December 2026). Told the ANSWER's words so far, each time more of them land, with what the turn has done
   *  up to then (so the listener can judge them as the whole answer will be judged). The words of a step that goes on to ask for a tool are not the
   *  answer: it is told again without them. It draws nothing itself; ChatFlow decides what is fit to show (liveWords.ts). */
  writing?(soFar: string, outcomes: readonly Outcome[]): void;
  dispatch: Omit<DispatchDeps, "budget">;
  /** Told, in words, what is being looked at while a call runs ("Checking your schedule"); null when the turn is over. */
  working?(line: string | null): void;
  recordRead?: (tool: string) => Promise<void>;
  /** Told, before each change, which events the calls after it in the same step are about to move: two lessons that trade hours never run into each other. */
  soon?(events: string[]): void;
  maxSteps?: number;
}

/** The events these calls move to another day or hour, or take off. */
const moving = (calls: readonly { name: string; input: Record<string, unknown> }[]): string[] =>
  calls.flatMap((c) => (c.name === "update_event" && typeof c.input.ref === "string" && (c.input.date !== undefined || c.input.start !== undefined) ? [c.input.ref.slice(c.input.ref.indexOf(":") + 1)]
    : c.name === "delete_items" && Array.isArray(c.input.refs) ? c.input.refs.flatMap((r) => (typeof r === "string" && r.startsWith("event:") ? [r.slice(6)] : [])) : []));

export interface TurnResult {
  text: string;
  /** Every call the dispatcher handled, in order. */
  outcomes: Outcome[];
  steps: number;
  /** answered: the model finished in words. asked: it put a question of his up as choices, and the next word is his. cap: it kept asking until the
   *  budget was spent. empty: it finished with nothing to say. */
  ended: "answered" | "asked" | "cap" | "empty";
  /** The answer still stops short: it used every continuation, or one of them failed. */
  cut?: boolean;
}

/** Further calls one turn may make to finish an answer that ran out of room. */
export const MAX_CONTINUES = 4;
const CONTINUE = "Continue your answer from exactly where it was cut off, starting with the very next word: repeat nothing, and add no introduction";

/** The text without its last word. A cut can fall inside a word, on its end or in the space after it, and nothing says which, so that word is written again. */
function wholeWords(text: string): string {
  const last = /\S*\s*$/.exec(text.slice(-80))![0].length;
  // No space near the end (a long link, or writing that uses none): the cut is taken as it stands.
  return last === 80 || !text.slice(0, text.length - last).trim() ? text : text.slice(0, text.length - last);
}

/** Two parts of one answer as one: words said again at the seam are kept once, and the space between them is neither lost nor doubled.
 *  `dropped` is the last word the first part had begun, which the second was to start with. */
export function joinParts(head: string, next: string, dropped = ""): string {
  const spaced = /\s$/.test(head);
  // Indentation after a line break belongs to the next part; any other space there is a second copy.
  const rest = !spaced ? next : head.endsWith("\n") ? next.replace(/^\s*\n/, "") : next.trimStart();
  if (!spaced) {
    for (let n = Math.min(200, head.length, rest.length); n >= 8; n--) if (head.endsWith(rest.slice(0, n))) return head + rest.slice(n);
    return head + rest;
  }
  // It picked up at the dropped word, as asked: what follows is the answer's own, a repeated line included.
  if (dropped && rest.trimStart().startsWith(dropped)) return head + rest;
  const a = [...head.slice(-2000).matchAll(/\S+/g)], b = rest.trimStart().split(/\s+/, 60);
  for (let n = Math.min(a.length, b.length, 60); n > 0; n--) {
    const from = a.length - n;
    // A repeated bracket, bullet or number is the answer's own.
    if (!a.slice(from).every((w, i) => w[0] === b[i]) || !/\p{L}/u.test(b.slice(0, n).join(""))) continue;
    // The first copy goes, so the spacing the second was written with stands.
    return head.slice(0, head.length - Math.min(2000, head.length) + a[from]!.index!) + rest.trimStart();
  }
  return head + rest;
}

const stopped = (e: unknown) => (e as { name?: unknown } | null)?.name === "AbortError";

export async function runToolTurn(history: AIMessage[], deps: TurnDeps): Promise<TurnResult> {
  const messages: AIMessage[] = [...history];
  const outcomes: Outcome[] = [];
  const budget = newBudget();
  let left = MAX_CONTINUES;
  let emptyLeft = 1;
  // A long answer that went on to look something up: its words so far, which the last step's words follow.
  let before = "";
  // The answer so far, as the listener is told it: what earlier steps wrote and kept, then this step's words. Only the start is trimmed, so each telling
  // begins with the one before it.
  const tell = deps.writing ? (part: string) => deps.writing!([before, part.trimStart()].filter((s) => s.trim()).join("\n\n"), outcomes) : undefined;
  // A step heard from its first word. Once it begins asking for a tool its words are not the answer, and are taken back.
  const first: OnWords | undefined = tell && ((soFar, calling) => tell(calling ? "" : soFar));
  // One step, its answer whole. Each part is its own request, reserved and settled like any other.
  const ask = async (last: boolean): Promise<{ turn: AITurn; text: string; joined: boolean; cut: boolean }> => {
    let turn = await deps.step([...messages], last, first);
    let text = turn.text, joined = false;
    while (turn.stop === "max_tokens" && turn.toolCalls.length === 0 && text.trim()) {
      if (left-- <= 0) return { turn, text, joined, cut: true };
      const head = wholeWords(text), had = text;
      let next: AITurn;
      try {
        // The next part is heard joined to the parts before it, the way it will be kept; with nothing of its own yet, those parts stand.
        next = await deps.step([...messages, { role: "assistant", content: head.trimEnd() }, { role: "user", content: CONTINUE }], last,
          tell && ((soFar) => tell(soFar.trim() ? joinParts(head, soFar, had.slice(head.length).trim()) : had)));
      } catch (e) {
        // What was written is paid for and is his; only his own Stop, or the time limit, ends the turn.
        if (stopped(e)) throw e;
        return { turn, text, joined, cut: true };
      }
      if (!next.text.trim() && next.toolCalls.length === 0) return { turn: next, text, joined, cut: next.stop === "max_tokens" };
      if (next.text.trim()) text = joinParts(head, next.text, text.slice(head.length).trim());
      joined = true;
      turn = next;
    }
    return { turn, text, joined, cut: false };
  };
  const max = Math.max(1, Math.min(deps.maxSteps ?? MAX_STEPS, MAX_STEPS));
  try {
    for (let step = 1; step <= max; step++) {
      // A copy: the step's caller may keep what it was handed, and this array grows as the turn goes on.
      let { turn, text: said, joined, cut } = await ask(step === max);
      // AN EMPTY REPLY IS ASKED AGAIN, ONCE (26 December 2026: "I didn't get an answer back · Try again" on a message the server had
      // answered with a 200). The model sometimes ends a turn with no words and no call. Nothing was done with that reply, so the same
      // step is asked once more, with a line saying what happened; only a second empty one reaches him. One that declined would decline again. After a change
      // it made, nothing more to say is what it was told it may say (DONE_NOTE), and asking again only makes it say the receipt twice. So it is with a card,
      // a choice or a hand-off it put in front of him: the conversation shows it, and there is nothing it owes him beside it.
      if (turn.toolCalls.length === 0 && !said.trim() && !before && turn.stop !== "refusal" && !outcomes.some((o) => o.state === "done" || o.state === "proposed" || o.talk) && emptyLeft-- > 0) {
        const last = messages.at(-1);
        const nudged: AIMessage[] = last && last.role === "user"
          ? [...messages.slice(0, -1), { role: "user", content: typeof last.content === "string" ? `${last.content}\n\n${EMPTY_AGAIN}` : [...last.content, { type: "text", text: EMPTY_AGAIN }] }]
          : [...messages];
        const again = await deps.step(nudged, step === max, first).catch((e) => { if (stopped(e)) throw e; return null; });
        if (again && (again.text.trim() || again.toolCalls.length)) { turn = again; said = again.text; joined = false; cut = false; messages.splice(0, messages.length, ...nudged); }
      }
      const text = said.trim();
      const whole = [before, text].filter(Boolean).join("\n\n");
      // It asked for something, or declined after it had begun: only words the answer keeps (a long one that went on to look something up) stay drawn.
      if (turn.toolCalls.length || !text) deps.writing?.(joined && turn.toolCalls.length ? whole : before, outcomes);
      if (turn.toolCalls.length === 0) return { text: whole, outcomes, steps: step, ended: whole ? "answered" : "empty", ...(cut ? { cut } : {}) };
      // The last step may not ask for more: nothing it asks for would be run, and the conversation it would need cannot be sent.
      if (step === max) return joined || before ? { text: whole, outcomes, steps: step, ended: "answered", cut: true } : { text, outcomes, steps: step, ended: "cap" };
      if (joined) before = whole;

      // The model's own turn goes back exactly as it asked (a text block only when there is text: an empty one is refused upstream).
      const asked: AIBlock[] = turn.raw && !joined ? turn.raw : [
        ...(text ? [{ type: "text" as const, text }] : []),
        ...turn.toolCalls.map((c): AIBlock => ({ type: "tool_use", id: c.id, name: c.name, input: c.input })),
      ];
      messages.push({ role: "assistant", content: asked });

      const results: AIBlock[] = [];
      for (const [i, call] of turn.toolCalls.entries()) {
        deps.working?.(TOOL_REGISTRY[call.name]?.working ?? null);
        deps.soon?.(moving(turn.toolCalls.slice(i + 1)));
        const o = await dispatch(call, { ...deps.dispatch, budget });
        if (o.state === "ran" && !o.talk) await deps.recordRead?.(call.name);
        outcomes.push(o);
        results.push({ type: "tool_result", tool_use_id: call.id, content: o.shown ? [{ type: "text", text: o.content }, ...o.shown] : o.content, ...(o.isError ? { is_error: true } : {}) });
      }
      // The choices are the question, and nothing more is said until he has picked. What else it asked for in the same breath is done by now.
      if (turn.toolCalls.some((c, i) => c.name === "offer_choices" && outcomes[outcomes.length - turn.toolCalls.length + i]?.talk === "asked")) return { text: whole, outcomes, steps: step, ended: "asked" };
      // Before the last step the model is told, in the same message as the last results, that no more lookups are coming.
      messages.push({ role: "user", content: step + 1 === max ? [...results, { type: "text", text: WRAP_UP }] : results });
    }
    return { text: "", outcomes, steps: max, ended: "cap" };
  } finally {
    deps.working?.(null);
  }
}

/**
 * The records an answer was built from: those the turn's tools returned whose title the answer actually names, most relevant first, at
 * most `max`. A record that came back from a search but is not in the answer is not a source, so it earns no chip.
 */
export function citedRefs(text: string, outcomes: readonly Outcome[], max = 4): RecordRef[] {
  const said = text.toLowerCase();
  const out: RecordRef[] = [];
  const seen = new Set<string>();
  for (const o of outcomes) {
    for (const r of o.refs) {
      const key = `${r.kind}:${r.id}`;
      if (seen.has(key) || !r.label || !said.includes(r.label.toLowerCase().replace(/…$/, ""))) continue;
      seen.add(key);
      out.push(r);
      if (out.length >= max) return out;
    }
  }
  return out;
}
