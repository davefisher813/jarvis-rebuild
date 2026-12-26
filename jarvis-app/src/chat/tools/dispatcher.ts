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
//   5. THE TIER decides what happens. Tier 0 reads run. Tier 1 is PROPOSED: the call becomes a card that shows the exact content, and
//      nothing is written here, ever; the change is made only by the person's tap (proposals.ts approves it, execute.ts makes it). Tier 2
//      and 3 are refused with the reason until they are built: a send is never the agent's to dispatch.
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

import { TOOL_REGISTRY, REF_PATTERN, WRITE_TOOL_NAMES, type ReadToolName, type ToolDef, type ToolSchema, type WriteToolName } from "./registry";
import { validateInput } from "./validate";
import { PROPOSED_NOTE, REFUSAL_TEXT, SAVED_NOTE } from "./toolPrompt";
import { utf8Bytes, type ToolCall } from "./wire";
import { MAX_PROPOSALS_PER_TURN, cardLines, type Proposal, type ProposalStore } from "./proposals";
import type { Proposer } from "./propose";

/** Model calls in one turn. The last one must answer: it is shown no further results. */
export const MAX_STEPS = 5;
/** Tool calls the dispatcher will run in one turn, across every step. */
export const MAX_CALLS_PER_TURN = 8;
/** One call's result, as the model sees it. */
export const RESULT_BYTES = 4096;
/** Every result in one turn together. */
export const TURN_RESULT_BYTES = 16384;

/** A record a tool returned: it joins the seen set, and may become a provenance chip when the answer names it. */
export interface RecordRef {
  kind: string;
  id: string;
  label: string;
}

/** What an implementation hands back. `data` becomes the result's body; `refs` are the records in it. */
export interface ToolRun {
  data: Record<string, unknown>;
  refs?: RecordRef[];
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
  constructor(code: string, message: string) {
    super(message);
    this.name = "ToolFailure";
    this.code = code;
  }
}

export type ToolRefusal = "unknown_tool" | "not_available" | "bad_input" | "unseen_ref" | "cap";

export interface Outcome {
  call: ToolCall;
  /**
   * ran: it returned data. proposed: a card is waiting for the person's tap, and nothing has changed. made: a task the person asked
   * for in their own words was saved at once, by the app, with its receipt and Undo (`own`, below). refused: the dispatcher said no
   * before running it. failed: it ran and could not answer.
   */
  state: "ran" | "proposed" | "made" | "refused" | "failed";
  /** For a proposal: the card in the thread. */
  proposalId?: string;
  /** Why, for a refusal or a failure. */
  code?: ToolRefusal | "failed" | string;
  /** What goes back to the model: a JSON string, already bounded. */
  content: string;
  isError: boolean;
  refs: RecordRef[];
}

/** What a turn has spent so far. One per turn; the dispatcher reads and advances it. */
export interface TurnBudget {
  calls: number;
  bytes: number;
  /** Cards this turn has put in the thread. */
  proposals: number;
  /** Tasks this turn saved at once from the person's own words. */
  adds: number;
}

export function newBudget(): TurnBudget {
  return { calls: 0, bytes: 0, proposals: 0, adds: 0 };
}

/** Tasks one turn may save at once from his own words. A list he dictates is not three long, and nothing here waits on a tap; the
 *  ceiling is only so that a turn cannot run away. They are not counted against the turn's lookups. */
export const MAX_OWN_ADDS_PER_TURN = 20;

export interface DispatchDeps {
  impls: Partial<Record<ReadToolName, ToolImpl>>;
  /** Tier 1: what turns a call into the content of a card. Read-only (propose.ts). */
  proposers?: Partial<Record<WriteToolName, Proposer>>;
  /** Where the cards live. Without it a tier 1 call is refused. */
  proposals?: ProposalStore;
  limitVersion?: number;
  ctx: ToolContext;
  budget: TurnBudget;
  /**
   * HIS OWN TASKS SAVE AT ONCE (Dave, 26 December 2026: "It was asking me to sign off and approve on adding tasks but I was still
   * speaking"; his five calls of 21 December: his own words save a task at once). Handed in ONLY for a turn that is his own typed or
   * spoken line (never pasted words, never a line brought back from earlier, never a question): a new task is then saved by the app the
   * moment it is asked for, through the same approval path a tap takes, and the answer is the receipt's line. So is his correction of
   * a task he added minutes ago. Null means it was not saved, and the card stands as before. Nothing else is ever made this way: any
   * other change to a task, a decision and everything above tier 1 keep their rules. The dispatcher still writes nothing itself.
   */
  own?: (p: Proposal) => Promise<{ saved: string; ref?: string } | null>;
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

  // A task of his own being saved is not a lookup: a list he dictated is saved whole, whatever else the turn looked up.
  const ownAdd = !!d.own && (def.name === "create_task" || def.name === "update_task");
  if ((!ownAdd && d.budget.calls >= MAX_CALLS_PER_TURN) || d.budget.bytes >= TURN_RESULT_BYTES) {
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

  // THE TIER RULE. A read runs. A write is proposed, never made. Anything above that is not built.
  const version = d.limitVersion ?? d.proposals?.limits.version;
  const denied = () => refuse(call, "not_available", "Tool unavailable · Review Chat Tools");
  if (d.proposals && !d.proposals.limits.allows(call.name, version!)) return denied();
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
    if (e instanceof ToolFailure) return outcome(call, "failed", e.code, { ok: false, error: { code: e.code, message: e.message } });
    return outcome(call, "failed", "failed", { ok: false, error: { code: "failed", message: REFUSAL_TEXT.failed } });
  }

  const refs = (run.refs ?? []).slice(0, 50);
  for (const r of refs) d.ctx.seen.add(`${r.kind}:${r.id}`);
  const room = Math.max(256, Math.min(RESULT_BYTES, TURN_RESULT_BYTES - d.budget.bytes));
  const content = boundedJson({ ok: true, ...run.data, asOf: d.ctx.now.toISOString() }, room);
  d.budget.bytes += utf8Bytes(content);
  return { call, state: "ran", content, isError: false, refs };
}

// Tier 1. The call becomes a card; the model is told one is waiting and that nothing has changed. The proposer only READS (propose.ts);
// the write itself is execute.ts, reached from the person's tap and from nowhere in here.
async function propose(call: ToolCall, def: ToolDef, d: DispatchDeps): Promise<Outcome> {
  const proposer = (WRITE_TOOL_NAMES as readonly string[]).includes(def.name) ? d.proposers?.[def.name as WriteToolName] : undefined;
  if (!proposer || !d.proposals) return refuse(call, "not_available", REFUSAL_TEXT.not_available);
  // A new task, or a change to a task: the two things `own` may save at once. Which changes it takes is its own rule (approval.ts).
  const ownAdd = !!d.own && (def.name === "create_task" || def.name === "update_task");
  if (ownAdd ? d.budget.adds >= MAX_OWN_ADDS_PER_TURN : d.budget.proposals >= MAX_PROPOSALS_PER_TURN) return refuse(call, "cap", REFUSAL_TEXT.too_many_cards);
  if (!ownAdd) d.budget.calls += 1;
  try {
    const asked = await proposer(call.input);
    // A name in the words never picks a person (Dave, 27 October 2026): a task saved with no tap carries no contact the model chose.
    const content = ownAdd && asked.kind === "create_task" ? (({ personId: _i, personName: _n, ...bare }) => bare)(asked) : asked;
    const p = await d.proposals.open(def.name as WriteToolName, content, d.limitVersion);
    if (ownAdd) {
      let saved: { saved: string; ref?: string } | null;
      // The write did not land: said to the model as it is, and the thread says it to him. Never a card that looks like a second ask.
      try { saved = await d.own!(p); } catch { return outcome(call, "failed", "not_saved", { ok: false, error: { code: "not_saved", message: REFUSAL_TEXT.not_saved } }); }
      if (saved !== null) {
        d.budget.adds += 1;
        // The task's ref goes back with it, and is one this conversation has now seen: "make those due Friday" needs no search.
        if (saved.ref) d.ctx.seen.add(saved.ref);
        const body = JSON.stringify({ ok: true, status: "saved", saved: saved.saved, ...(saved.ref ? { ref: saved.ref } : {}), note: SAVED_NOTE });
        d.budget.bytes += utf8Bytes(body);
        return { call, state: "made", proposalId: p.id, content: body, isError: false, refs: [] };
      }
      // Not saved at once (a change to a task he did not just add, or adding is switched off here): its card is up, as it always
      // was, and a turn still puts up three cards at most.
      if (d.budget.proposals >= MAX_PROPOSALS_PER_TURN) { d.proposals.cancel(p.id); return refuse(call, "cap", REFUSAL_TEXT.too_many_cards); }
      d.budget.calls += 1;
    }
    d.budget.proposals += 1;
    // What the model is shown is the card's own lines, so what it says about the proposal cannot differ from what the person reads.
    // A card that took the place of an older one for the same thing says so, with what the older one asked, so the model does not describe
    // both as waiting when the person sees one.
    const replaced = (p.replaced ?? []).map((r) => cardLines(r));
    const body = JSON.stringify({ ok: true, status: "awaiting_approval", card: cardLines(content), ...(replaced.length ? { replaced_earlier_card: replaced } : {}), note: PROPOSED_NOTE });
    d.budget.bytes += utf8Bytes(body);
    return { call, state: "proposed", proposalId: p.id, content: body, isError: false, refs: [] };
  } catch (e) {
    if (e instanceof ToolFailure) return outcome(call, "failed", e.code, { ok: false, error: { code: e.code, message: e.message } });
    return outcome(call, "failed", "failed", { ok: false, error: { code: "failed", message: REFUSAL_TEXT.failed } });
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
