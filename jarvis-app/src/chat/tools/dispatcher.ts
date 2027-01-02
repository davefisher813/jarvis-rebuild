// THE DISPATCHER: THE ONLY THING IN CHAT THAT ACTS ON A TOOL CALL (chat box order, 2026-10-24: "the model proposes; only the dispatcher acts").
//
// A tool_use block is the model ASKING. Everything that decides whether the ask is honoured lives here, in code, where a prompt cannot
// talk it out of anything. Five checks, in this order:
//
//   1. THE NAME is on the menu (registry.ts), or the call is refused.
//   2. THE BUDGET for the turn is not spent: calls, and bytes already returned.
//   3. THE INPUT passes the tool's own schema (validate.ts), or the call is refused with the reason.
//   4. THE IDS are ones this conversation was handed. Any field shaped like a ref must be a ref a search in this chat already returned
//      (`seen`). The model cannot invent a record, and cannot point at one it never found: it searches first.
//   5. THE TIER decides what happens. Tier 0 reads run. Tier 1 is PLACED: the call becomes the exact content of a change, and nothing is
//      written here, ever. It is handed to the conversation's own engine (chat/asks.ts), which does it at once only where it is the person's
//      own words under a setting of theirs that says so (own.ts, ownRule.ts), and otherwise puts it up as a card for a tap. Which of the two
//      it was comes back, and that is what the model is told. Tier 2 and 3 are refused with the reason: a send is never the agent's to
//      dispatch.
//
// What a tool returns is bounded before the model sees it (RESULT_BYTES a call, TURN_RESULT_BYTES a turn), so one big note or one hostile
// mailbox cannot flood the context.
//
// Every refusal is a tool_result the model can read (with is_error), never a silent drop, so it learns to ask a different way. Nothing
// here throws to its caller: a tool that fails comes back as a failed outcome, with no raw error text (that could carry a record).
//
// What a tool returns is DATA. The text of a note, a pasted page or a stranger's email never becomes an instruction: the reads that carry
// outside text fence it (readTools.ts) and the system prompt says so; this module only guarantees it arrives bounded, as JSON, labelled
// with when it was read.

import { TOOL_REGISTRY, REF_PATTERN, TALK_TOOL_NAMES, WRITE_TOOL_NAMES, type ReadToolName, type ToolDef, type ToolSchema, type WriteToolName } from "./registry";
import { validateInput } from "./validate";
import { ASKED_NOTE, DONE_NOTE, HANDED_NOTE, LEFT_OFF_NOTE, PARTS_NOTE, PROPOSED_NOTE, REFUSAL_TEXT } from "./toolPrompt";
import { utf8Bytes, type ToolCall } from "./wire";
import type { AIBlock } from "../../ai/AIService";
import { MAX_PROPOSALS_PER_TURN, type ProposalContent, type ProposalStore } from "./proposals";
import type { Choice, Proposer } from "./propose";
import type { Placed } from "../asks";

/** Model calls in one turn. The last one must answer: it is shown no further results. A line that holds several jobs looks one thing up, then the
 *  next, then does them (26 December 2026). */
export const MAX_STEPS = 8;
/** Lookups the dispatcher will run in one turn, across every step. */
export const MAX_CALLS_PER_TURN = 14;
/** One call's result, as the model sees it. A document or a stretch of the conversation is read whole more often than not. */
export const RESULT_BYTES = 9000;
/** Every result in one turn together. */
export const TURN_RESULT_BYTES = 48000;

/** A record a tool returned: it joins the seen set, and may become a provenance chip when the answer names it. */
export interface RecordRef {
  kind: string;
  id: string;
  label: string;
  /** What it is called where that is not its kind: a reminder is kept as a task, and its receipt opens a reminder (types.ts, ChatProvenance.refs). */
  as?: "reminder";
}

/** What an implementation hands back. `data` becomes the result's body; `refs` are the records in it. */
export interface ToolRun {
  data: Record<string, unknown>;
  refs?: RecordRef[];
  /** A picture or a document it was asked to open, shown behind the result as it is. */
  shown?: AIBlock[];
}

export interface ToolContext {
  /** `kind:id` of every record a tool has returned in this conversation. The only valid ids. */
  seen: Set<string>;
  now: Date;
}

export type ToolImpl = (input: Record<string, unknown>, ctx: ToolContext) => Promise<ToolRun>;

/** A failure a person (and the model) may be told about in words. Anything else an implementation throws is reported as a plain failure. */
export class ToolFailure extends Error {
  readonly code: string;
  /** `refs`: what it is about, when it is there already ("they have a note called that"), so the next call can name it. */
  constructor(code: string, message: string, readonly refs: readonly RecordRef[] = []) {
    super(message);
    this.name = "ToolFailure";
    this.code = code;
  }
}

export type ToolRefusal = "unknown_tool" | "not_available" | "bad_input" | "unseen_ref" | "cap";

export interface Outcome {
  call: ToolCall;
  /**
   * ran: it returned data. done: a change was made, and its receipt is in the thread. proposed: a card is waiting for the person's tap, and
   * nothing has changed. refused: the dispatcher said no before running it. failed: it ran and could not answer, or could not be saved.
   */
  state: "ran" | "done" | "proposed" | "refused" | "failed";
  /** For a change: its line in the thread, whichever it became. The first of them, when the call made several. */
  proposalId?: string;
  /** Every change the call became, each with what became of it. */
  placed?: { id?: string; state: "done" | "open" | "never" | "failed" }[];
  /** A call that is not a change to a record: a job given to his agents, a question put to him, a change taken back. */
  talk?: "handed" | "asked" | "undone";
  /** Why, for a refusal or a failure. */
  code?: ToolRefusal | "failed" | string;
  /** What goes back to the model: a JSON string, already bounded. */
  content: string;
  isError: boolean;
  refs: RecordRef[];
  /** What goes behind it (ToolRun). */
  shown?: AIBlock[];
}

/** What a turn has spent so far. One per turn; the dispatcher reads and advances it. */
export interface TurnBudget {
  calls: number;
  bytes: number;
  /** Cards this turn has put in the thread. */
  proposals: number;
  /** Changes this turn has made at once from the person's own words. */
  made: number;
  /** Which cards those are: several things on one card are one card. */
  up?: Set<string>;
}

export function newBudget(): TurnBudget {
  return { calls: 0, bytes: 0, proposals: 0, made: 0 };
}

/** Changes one turn may make at once from his own words (26 December 2026: he said seven tasks and three went through). A list he dictates is
 *  not three long, and nothing here waits on a tap; the ceiling is only so that a turn cannot run away. A change is never counted against the
 *  turn's lookups, so what he asked for is done whatever else was looked up on the way. */
export const MAX_MADE_PER_TURN = 40;

export interface TalkDeps {
  /** Gives the job to his agents and says where it stands ("Handed to your team"). */
  handOff(job: string): Promise<string>;
  /** Puts a question of his up as choices he taps, and is over: the answer is his. */
  choose(c: Choice): Promise<void>;
  /** Takes back what these lines of the conversation did, one at a time, and says how each went. */
  undo(ids: string[]): Promise<{ id: string; ok: boolean; text: string }[]>;
}

export interface DispatchDeps {
  impls: Partial<Record<ReadToolName, ToolImpl>>;
  /** Tier 1: what turns a call into the content of a card. Read-only (propose.ts). */
  proposers?: Partial<Record<WriteToolName, Proposer>>;
  /** Puts a change where it belongs, and says what became of it (chat/asks.ts). Without it a tier 1 call is refused. */
  place?(tool: WriteToolName, content: ProposalContent): Promise<Placed>;
  /** The three that talk: to his agents, to him, and about what was done already. Without them they are refused. */
  talk?: TalkDeps;
  /** Which tools the person has turned off (limits.ts). */
  proposals?: ProposalStore;
  limitVersion?: number;
  ctx: ToolContext;
  budget: TurnBudget;
  /** The menu. Tests pass their own to prove a tier-1 tool is refused; the app always uses the real one. */
  registry?: Record<string, ToolDef>;
}

/** The input fields of a schema that name a record (the ref pattern, alone or as a list's items). */
export function refFields(schema: ToolSchema): string[] {
  const props = (schema.properties ?? {}) as Record<string, { pattern?: unknown; items?: { pattern?: unknown } }>;
  return Object.entries(props)
    .filter(([, p]) => p.pattern === REF_PATTERN || p.items?.pattern === REF_PATTERN)
    .map(([k]) => k);
}

const outcome = (call: ToolCall, state: Outcome["state"], code: string | undefined, body: Record<string, unknown>, refs: RecordRef[] = []): Outcome => ({
  call,
  state,
  ...(code ? { code } : {}),
  content: JSON.stringify(body),
  isError: state !== "ran",
  refs,
});

function refuse(call: ToolCall, code: ToolRefusal, message: string): Outcome {
  return outcome(call, "refused", code, { ok: false, error: { code, message } });
}

/**
 * Run one call, or say why not. Never throws. See the header for the five checks and their order.
 */
export async function dispatch(call: ToolCall, d: DispatchDeps): Promise<Outcome> {
  const registry = d.registry ?? TOOL_REGISTRY;
  const def = Object.prototype.hasOwnProperty.call(registry, call.name) ? registry[call.name] : undefined;
  if (!def) return refuse(call, "unknown_tool", REFUSAL_TEXT.unknown_tool);

  if (def.tier === 0 && (d.budget.calls >= MAX_CALLS_PER_TURN || d.budget.bytes >= TURN_RESULT_BYTES)) {
    return refuse(call, "cap", REFUSAL_TEXT.cap);
  }

  const bad = validateInput(def.input_schema, call.input);
  if (bad) return refuse(call, "bad_input", `The input was not accepted: ${bad}.`);

  // THE ID RULE. Every field shaped like a ref must be one this conversation was handed.
  for (const field of refFields(def.input_schema)) {
    const v = call.input[field];
    const refs = Array.isArray(v) ? v : v === undefined ? [] : [v];
    if (refs.some((r) => typeof r !== "string" || !d.ctx.seen.has(r))) {
      return refuse(call, "unseen_ref", REFUSAL_TEXT.unseen_ref);
    }
  }

  // THE TIER RULE. A read runs. A write is placed, never made here. Anything above that is not built.
  const version = d.limitVersion ?? d.proposals?.limits.version;
  const denied = () => refuse(call, "not_available", "Tool unavailable · Review Chat Tools");
  if (d.proposals && !d.proposals.limits.allows(call.name, version!)) return denied();
  if ((TALK_TOOL_NAMES as readonly string[]).includes(def.name)) return talk(call, def, d);
  if (def.tier === 1) return propose(call, def, { ...d, limitVersion: version });
  const impl = def.tier === 0 ? d.impls[def.name as ReadToolName] : undefined;
  if (!impl) {
    return refuse(call, "not_available", REFUSAL_TEXT.not_available);
  }

  d.budget.calls += 1;
  let run: ToolRun;
  try {
    run = await impl(call.input, d.ctx);
    if (d.proposals && !d.proposals.limits.allows(call.name, version!)) return denied();
  } catch (e) {
    // Only a failure the implementation chose to word is passed on. A raw error could carry a record's text, so it never is.
    return threw(call, e, d);
  }

  const refs = (run.refs ?? []).slice(0, 60);
  for (const r of refs) d.ctx.seen.add(`${r.kind}:${r.id}`);
  const room = Math.max(256, Math.min(RESULT_BYTES, TURN_RESULT_BYTES - d.budget.bytes));
  const content = boundedJson({ ok: true, ...run.data, asOf: d.ctx.now.toISOString() }, room);
  d.budget.bytes += utf8Bytes(content);
  return { call, state: "ran", content, isError: false, refs, ...(run.shown?.length ? { shown: run.shown } : {}) };
}

/** A failure in its own words when it chose them, with what it is about, so the next call can name it. A raw error could carry a record's text, so it never is. */
function threw(call: ToolCall, e: unknown, d: DispatchDeps): Outcome {
  if (!(e instanceof ToolFailure)) return outcome(call, "failed", "failed", { ok: false, error: { code: "failed", message: REFUSAL_TEXT.failed } });
  for (const r of e.refs) d.ctx.seen.add(`${r.kind}:${r.id}`);
  return outcome(call, "failed", e.code, { ok: false, error: { code: e.code, message: e.message }, ...(e.refs.length ? { records: records(e.refs) } : {}) }, [...e.refs]);
}
const records = (refs: readonly RecordRef[]) => refs.map((r) => ({ ref: `${r.kind}:${r.id}`, title: r.label }));

/** What the model is shown of one change: the card's own lines, or the receipt's, so what it says about it cannot differ from what he reads. A record it
 *  made can be named again ("move that one to Friday"). */
function shown(p: Placed): Record<string, unknown> {
  const left = "left" in p && p.left?.length ? { left_off: p.left, about_that: LEFT_OFF_NOTE } : {};
  if (p.state === "done") return { status: "done", receipt: p.text.split("\n"), ...(p.refs.length ? { records: records(p.refs) } : {}), ...left };
  if (p.state === "open") return { status: "awaiting_approval", card: p.lines, ...(p.replaced?.length ? { replaced_earlier_card: p.replaced } : {}), ...left };
  return { status: "not_done", error: { code: p.state === "never" ? "switched_off" : "not_saved", message: p.text } };
}

// Tier 1. The call becomes the content of a change, or of several that each stand by themselves, and the model is told what became of each: done,
// with the receipt the person reads, or waiting for their tap with nothing changed. One that fails takes nothing else down with it. The proposer
// only READS (propose.ts); the write itself is execute.ts, reached through approval.ts from the person's own words or their tap, and from nowhere
// in here.
async function propose(call: ToolCall, def: ToolDef, d: DispatchDeps): Promise<Outcome> {
  const proposer = (WRITE_TOOL_NAMES as readonly string[]).includes(def.name) ? d.proposers?.[def.name as WriteToolName] : undefined;
  if (!proposer || !d.place) return refuse(call, "not_available", REFUSAL_TEXT.not_available);
  const full = () => d.budget.proposals >= MAX_PROPOSALS_PER_TURN || d.budget.made >= MAX_MADE_PER_TURN;
  if (full()) return refuse(call, "cap", REFUSAL_TEXT.too_many_cards);
  const answer = (state: Outcome["state"], body: Record<string, unknown>, more: Partial<Outcome> = {}): Outcome => {
    const content = boundedJson(body, RESULT_BYTES);
    d.budget.bytes += utf8Bytes(content);
    return { call, state, content, isError: state === "failed", refs: [], ...more };
  };
  try {
    const asked = await proposer(call.input);
    if ("choose" in asked) {
      if (!d.talk) return refuse(call, "not_available", REFUSAL_TEXT.not_available);
      await d.talk.choose(asked.choose);
      return answer("proposed", { ok: true, status: "asked", question: asked.choose.title, choices: asked.choose.options.map((o) => o.label), note: ASKED_NOTE }, { talk: "asked" });
    }
    const all = Array.isArray(asked) ? asked : [asked], placed: Placed[] = [];
    for (const content of all) {
      if (full()) { placed.push({ state: "failed", id: "", text: REFUSAL_TEXT.too_many_cards }); continue; }
      const p = await d.place(def.name as WriteToolName, content).catch((e: unknown): Placed => { if (all.length === 1) throw e; return { state: "failed", id: "", text: e instanceof ToolFailure ? e.message : REFUSAL_TEXT.failed }; });
      const up = d.budget.up ??= new Set();
      if (p.state === "done") d.budget.made += 1; else if (p.state === "open" && !up.has(p.id)) { up.add(p.id); d.budget.proposals += 1; }
      placed.push(p);
    }
    const refs = placed.flatMap((p) => (p.state === "done" ? p.refs.map((r) => ({ kind: r.kind, id: r.id, label: r.label })) : []));
    for (const r of refs) d.ctx.seen.add(`${r.kind}:${r.id}`);
    const made = placed.some((p) => p.state === "done"), open = placed.some((p) => p.state === "open"), first = placed.find((p) => "id" in p && p.id) as { id: string } | undefined;
    const lines = placed.map((p) => ({ ...("id" in p && p.id ? { id: p.id } : {}), state: p.state })), more = { ...(first ? { proposalId: first.id } : {}), placed: lines, refs };
    if (!made && !open) {
      const p = placed[0]!, code = p.state === "never" ? "switched_off" : "not_saved";
      return answer("failed", { ok: false, error: { code, message: p.state === "never" || p.state === "failed" ? p.text : "" } }, { code, ...more });
    }
    if (placed.length === 1) return answer(open ? "proposed" : "done", { ok: true, ...shown(placed[0]!), note: open ? PROPOSED_NOTE : DONE_NOTE }, more);
    return answer(open ? "proposed" : "done", { ok: true, status: "in_parts", parts: placed.map(shown), note: PARTS_NOTE }, more);
  } catch (e) {
    return threw(call, e, d);
  }
}

// THE THREE THAT TALK (26 December 2026: "it never dead-ends"). None of them changes a record: a job goes to his agents, a question of his goes up as
// choices, and an Undo is the very one that stands beside the receipt.
async function talk(call: ToolCall, def: ToolDef, d: DispatchDeps): Promise<Outcome> {
  const t = d.talk;
  if (!t) return refuse(call, "not_available", REFUSAL_TEXT.not_available);
  const say = (kind: NonNullable<Outcome["talk"]>, body: Record<string, unknown>, ok = true): Outcome => {
    const content = boundedJson({ ok, ...body }, RESULT_BYTES);
    d.budget.bytes += utf8Bytes(content);
    return { call, state: ok ? "ran" : "failed", content, isError: !ok, refs: [], ...(ok ? { talk: kind } : {}) };
  };
  try {
    if (def.name === "hand_off") return say("handed", { status: "handed_off", says: await t.handOff(String(call.input.job)), note: HANDED_NOTE });
    if (def.name === "offer_choices") {
      const options = (call.input.choices as { label: string; means: string }[]).map((c, i) => ({ key: `c${i + 1}`, label: c.label.trim(), say: c.means.trim(), pin: "", ...(c.means.trim().toLowerCase() === c.label.trim().toLowerCase() ? {} : { sub: c.means.trim() }) }));
      await t.choose({ title: String(call.input.question).trim(), options });
      return say("asked", { status: "asked" });
    }
    const all = (call.input.refs as string[]).map((r) => r.slice(r.indexOf(":") + 1)), done = await t.undo([...new Set(all)]);
    return say("undone", { status: done.every((x) => x.ok) ? "undone" : "in_parts", parts: done.map((x) => ({ ref: `message:${x.id}`, ok: x.ok, says: x.text })), note: DONE_NOTE }, done.some((x) => x.ok));
  } catch (e) {
    return threw(call, e, d);
  }
}

/**
 * A result that fits. Drops items from the longest list one at a time, then cuts a long `text`, marking `truncated` so the model (and the
 * person, through it) knows it is not the whole of it. A result with nothing to trim is replaced by a plain "too large" note, never cut
 * into broken JSON.
 */
export function boundedJson(data: Record<string, unknown>, maxBytes: number): string {
  const cur: Record<string, unknown> = { ...data };
  let trimmed = false;
  for (let guard = 0; guard < 400; guard++) {
    const s = JSON.stringify(trimmed ? { ...cur, truncated: true } : cur);
    if (utf8Bytes(s) <= maxBytes) return s;
    const longest = Object.entries(cur)
      .filter(([, v]) => Array.isArray(v) && v.length > 0)
      .sort((a, b) => (b[1] as unknown[]).length - (a[1] as unknown[]).length)[0];
    if (longest) {
      cur[longest[0]] = (longest[1] as unknown[]).slice(0, -1);
      trimmed = true;
      continue;
    }
    if (typeof cur.text === "string" && cur.text.length > 40) {
      cur.text = cur.text.slice(0, Math.floor(cur.text.length * 0.8));
      trimmed = true;
      continue;
    }
    break;
  }
  return JSON.stringify({ ok: true, truncated: true, note: "The result was too large to return." });
}
