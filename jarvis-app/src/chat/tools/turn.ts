// ONE TURN OF THE CHAT WITH TOOLS (chat box order, 2026-10-24). The model is asked; if it asks for tools the dispatcher runs them and the
// results go back; this repeats until the model answers in words or the turn's budget is spent. The loop is a plain `for` with a ceiling
// in code (MAX_STEPS model calls, MAX_CALLS_PER_TURN tool calls, byte caps on what comes back): nothing the model says can extend it.
//
// It carries the conversation, the proxy stays stateless: each step re-sends the messages so far, with the model's own tool_use blocks
// and the tool_results the dispatcher produced. Each step is its own request (its own request id, its own budget reservation), so the
// dollar cap meters a tool turn exactly as it meters any other calls.
//
// What the turn RETURNS is what happened, not what the model said happened: the outcomes are the dispatcher's own, and the thread draws
// receipts and provenance from them (law 3, "action claims render only from dispatcher states, never from the model's words").

import type { AIMessage, AIBlock, AITurn } from "../../ai/AIService";
import { TOOL_REGISTRY, WRITE_TOOL_NAMES } from "./registry";
import { MAX_STEPS, dispatch, newBudget, type DispatchDeps, type Outcome, type RecordRef } from "./dispatcher";
import { WRAP_UP, EMPTY_AGAIN } from "./toolPrompt";

export interface TurnDeps {
  /** One model step: the messages so far in, the model's words and its calls out. ChatFlow binds the system prompt, the tool names and the gate.
   *  `words`, handed over only when `writing` is listening, is told the step's words so far as they are written, and `calling` once the
   *  model has begun asking for a tool. A try that failed tells it "" before it is made again: what was heard is taken back. */
  step(messages: AIMessage[], words?: StepWords): Promise<AITurn>;
  /** AS IT IS WRITTEN (line 19 of his list of 26 December 2026). Told the ANSWER's words so far, each time more of them land, with what
   *  the turn has done up to then (so the listener can judge them as the whole answer will be judged). The words of a step that goes on
   *  to ask for a tool are not the answer: it is told again without them. It draws nothing itself; ChatFlow decides what is fit to show. */
  writing?(soFar: string, outcomes: readonly Outcome[]): void;
  dispatch: Omit<DispatchDeps, "budget">;
  /** Told, in words, what is being looked at while a call runs ("Checking your schedule"); null when the turn is over. */
  working?(line: string | null): void;
  recordRead?: (tool: string) => Promise<void>;
  maxSteps?: number;
}

export type StepWords = (soFar: string, calling?: boolean) => void;

export interface TurnResult {
  text: string;
  /** Every call the dispatcher handled, in order. */
  outcomes: Outcome[];
  steps: number;
  /** answered: the model finished in words. cap: it kept asking until the budget was spent. empty: it finished with nothing to say. */
  ended: "answered" | "cap" | "empty";
  /** The answer still stops short: it used every continuation, or one of them failed. */
  cut?: boolean;
}

/** Explicit user requests use the same validation and proposal store as model calls. */
export function proposeInboxTask(text: string, deps: TurnDeps["dispatch"], due?: string) {
  return dispatch({ id: "local_inbox", name: "create_task", input: { text, ...(due ? { due } : {}) } }, { ...deps, budget: newBudget() });
}

export function proposeDecision(decision: string, deps: TurnDeps["dispatch"]) {
  return dispatch({ id: "local_decision", name: "capture_decision", input: { decision } }, { ...deps, budget: newBudget() });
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
  // The answer so far, as the listener is told it: what earlier steps wrote and kept, then this step's words. Only the start is trimmed,
  // so each telling begins with the one before it.
  const tell = deps.writing ? (part: string) => deps.writing!([before, part.trimStart()].filter((s) => s.trim()).join("\n\n"), outcomes) : undefined;
  // A step heard from its first word. Once it begins asking for a tool its words are not the answer, and are taken back.
  const first: StepWords | undefined = tell && ((soFar, calling) => tell(calling ? "" : soFar));
  // One step, its answer whole. Each part is its own request, reserved and settled like any other.
  const ask = async (): Promise<{ turn: AITurn; text: string; joined: boolean; cut: boolean }> => {
    let turn = await deps.step([...messages], first);
    let text = turn.text, joined = false;
    while (turn.stop === "max_tokens" && turn.toolCalls.length === 0 && text.trim()) {
      if (left-- <= 0) return { turn, text, joined, cut: true };
      const head = wholeWords(text);
      const had = text;
      let next: AITurn;
      try {
        // The next part is heard joined to the parts before it, the way it will be kept; with nothing of its own yet, those parts stand.
        next = await deps.step([...messages, { role: "assistant", content: head.trimEnd() }, { role: "user", content: CONTINUE }],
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
      let { turn, text: said, joined, cut } = await ask();
      // AN EMPTY REPLY IS ASKED AGAIN, ONCE (26 December 2026: "I didn't get an answer back · Try again" on a message the server had
      // answered with a 200). The model sometimes ends a turn with no words and no call. Nothing was done with that reply, so the same
      // step is asked once more, with a line saying what happened; only a second empty one reaches him.
      if (turn.toolCalls.length === 0 && !said.trim() && !before && emptyLeft-- > 0) {
        const last = messages.at(-1);
        const nudged: AIMessage[] = last && last.role === "user"
          ? [...messages.slice(0, -1), { role: "user", content: typeof last.content === "string" ? `${last.content}\n\n${EMPTY_AGAIN}` : [...last.content, { type: "text", text: EMPTY_AGAIN }] }]
          : [...messages];
        const again = await deps.step(nudged, first).catch((e) => { if (stopped(e)) throw e; return null; });
        if (again && (again.text.trim() || again.toolCalls.length)) { turn = again; said = again.text; joined = false; cut = false; }
      }
      const text = said.trim();
      const whole = [before, text].filter(Boolean).join("\n\n");
      if (turn.toolCalls.length === 0) return { text: whole, outcomes, steps: step, ended: whole ? "answered" : "empty", ...(cut ? { cut } : {}) };
      // The last step may not ask for more: nothing it asks for would be run, and the conversation it would need cannot be sent.
      if (step === max) return joined || before ? { text: whole, outcomes, steps: step, ended: "answered", cut: true } : { text, outcomes, steps: step, ended: "cap" };
      if (joined) before = whole;
      // The step asked for a tool: only words the answer keeps (a long answer that went on to look something up) stay drawn.
      deps.writing?.(before, outcomes);

      // The model's own turn goes back exactly as it asked (a text block only when there is text: an empty one is refused upstream).
      const asked: AIBlock[] = [
        ...(text ? [{ type: "text" as const, text }] : []),
        ...turn.toolCalls.map((c): AIBlock => ({ type: "tool_use", id: c.id, name: c.name, input: c.input })),
      ];
      messages.push({ role: "assistant", content: asked });

      const results: AIBlock[] = [];
      for (const call of turn.toolCalls) {
        deps.working?.(TOOL_REGISTRY[call.name]?.working ?? null);
        const o = await dispatch(call, { ...deps.dispatch, budget });
        if (o.state === "ran") await deps.recordRead?.(call.name);
        outcomes.push(o);
        results.push({ type: "tool_result", tool_use_id: call.id, content: o.content, ...(o.isError ? { is_error: true } : {}) });
      }
      // Before the last step the model is told, in the same message as the last results, that no more lookups are coming.
      messages.push({ role: "user", content: step + 1 === max ? [...results, { type: "text", text: WRAP_UP }] : results });
    }
    return { text: "", outcomes, steps: max, ended: "cap" };
  } finally {
    deps.working?.(null);
  }
}

/**
 * HOW A TURN'S WORDS ARE READ, from what the turn did and what he asked. One function for the answer when it is whole and for its words
 * as they are written (turnWords.ts wordsSoFar), so the two can never be read by different rules.
 *   strict      the turn is about changing something: a write tool was asked for, or his line asked for a change
 *   reportOnly  it only read the activity log, so "I added ..." is reporting earlier work, which is true and is left alone
 *   cardIds     the cards it put up, for where each stands now (the store's own tally)
 */
export function readingOf(outcomes: readonly Outcome[], asksChange: boolean): { strict: boolean; reportOnly: boolean; cardIds: string[] } {
  const strict = outcomes.some((o) => (WRITE_TOOL_NAMES as readonly string[]).includes(o.call.name)) || asksChange;
  return {
    strict,
    reportOnly: !strict && outcomes.some((o) => o.call.name === "get_activity" && o.state === "ran"),
    cardIds: outcomes.flatMap((o) => ((o.state === "proposed" || o.state === "made") && o.proposalId ? [o.proposalId] : [])),
  };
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
