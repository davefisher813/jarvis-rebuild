// WHAT THE PERSON IS ASKED TO APPROVE (chat box order, 2026-10-24: "Reads free, writes ask. Every consequential action shows its EXACT
// content before it can happen. Any edit invalidates the approval: hash-bound, 5-minute expiry, single use").
//
// A model that wants a change does not make it. It PROPOSES: the dispatcher turns the call into a Proposal, a card in the thread shows the
// person exactly what would be saved, and require a tap outside Dave’s Dec 18 inbox grant. This file is the whole of what a proposal is:
//
//   - THE CONTENT is a closed shape per tool (ProposalContent), built from the validated call and from the record as it is NOW. The card is
//     drawn from the content by cardLines, never from the model's words, so the card cannot say anything the change does not do.
//   - THE HASH is of that content, in the one canonical form every approval in this app binds to (substrate/canonical.ts). Approving
//     presents the hash of what the card shows; if it is not the hash the proposal was opened with, nothing happens.
//   - FIVE MINUTES, like the email send review: a card left on the screen goes stale and says so.
//   - ONCE: the moment an approval is accepted the proposal is spent, so a double tap, a retry or a second tab cannot make the change twice.
//   - A newer proposal for the same thing replaces the older one, which can no longer be approved: two cards for one task never both work.
//
// Every card in the conversation is one of these (26 December 2026): the model's writes, and what the app read from his own words (changes.ts).
//
// The substrate's own approvals (server side, migrations 0046 and after) cover email candidates and email-draft sends only. This is the
// chat's version of the same rules for the writes the chat can make, held in the dispatcher where the model cannot reach them. It runs
// nothing: executing is writeTools.ts, reachable only from an approval.

import { ToolLimits } from "./limits";
import { hashPayload } from "../../substrate/canonical";
import type { Json } from "../../substrate/contracts";
import { weekdayShortDate } from "../../shared/dateFormat";
import { titleCase } from "../../shared/casing";
import { rowText, type CardRow } from "../capturePlan";
import { editChange, faceOf, isAppChange, slotOfChange, subjectOfChange, withChangeIds, type AppChange } from "./changes";
import { plain } from "./plain";
import type { WriteToolName } from "./registry";

export const APPROVAL_MS = 5 * 60_000;
export const PROPOSAL_SCHEMA = 1;
/** Cards one turn may put in the thread. A turn that wants more is told to stop: a wall of cards is not a review. */
export const MAX_PROPOSALS_PER_TURN = 10;

export type Priority = "high" | "low";

export { plain };

export type ProposalContent =
  | {
      kind: "create_task"; text: string; due?: string; priority?: Priority; personId?: string; personName?: string;
      /** The id the task will have, chosen when the card goes up: a retry, or the other device, makes it once. */
      id?: string;
      /** An outside agent's request this card came from (the agent layer, Phase 3): the new task carries it as its source. Never on a chat card. */
      origin?: { agentRequest: string };
    }
  | {
      kind: "update_task";
      taskId: string;
      /** The task's words as they were when the card was drawn. */
      title: string;
      /** What the task was, so the change is judged against the record the person saw and not whatever it has become. */
      basis: { text: string; due: string | null; done: boolean; priority: Priority | null };
      change: { due?: string | null; done?: true; text?: string; priority?: Priority | null };
      /** A repeating task is not finished when it is ticked off: it moves to its next date. This is that date, so the card says what will happen. */
      rollsTo?: string;
    }
  /** `from`: the line of his it was said in. */
  | { kind: "capture_decision"; decision: string; why?: string; ruledOut?: string; id?: string; from?: string; /** The decision about the same thing that this one takes the place of. */ replaces?: { id: string; text: string } }
  | AppChange;

/** Who asked for the card: one of the model's tools, or the app itself, reading his own words ("own"), which the chat tools' switches do not govern. */
export type ProposalTool = WriteToolName | "own";
/** The kinds of change each tool may make, and no others. */
const MAKES: Record<WriteToolName, readonly ProposalContent["kind"][]> = {
  create_task: ["create_task", "save"], update_task: ["update_task", "edit"], capture_decision: ["capture_decision"], create_reminder: ["save"],
  create_event: ["save"], update_event: ["move_event", "edit", "save"], create_note: ["save", "add_to_note"], add_to_note: ["add_to_note"], remember: ["remember"],
  log_expense: ["save"], add_bill: ["save"], set_money: ["set_budget", "set_balance", "add_sub"], track_waiting: ["track"], save_contact: ["save"], draft_message: ["draft_message"],
  start_project: ["create_record"], update_record: ["edit", "pay_bill"], log_health: ["log_metric"], keep_free: ["protect"],
  delete_items: ["delete_tasks", "cancel_events", "delete_record", "revoke_decision"],
};
const fits = (tool: ProposalTool, c: ProposalContent): boolean => tool === "own" || MAKES[tool].includes(c.kind);
/** The tool a card is on record under: one of the three first writes by its name, anything else as the app's own. */
export const toolFor = (c: ProposalContent): ProposalTool => (isAppChange(c) ? "own" : c.kind);

export type ProposalState = "open" | "approved" | "executed" | "failed" | "cancelled" | "expired" | "superseded";

export interface Proposal {
  id: string;
  tool: ProposalTool;
  content: ProposalContent;
  hash: string;
  createdAt: number;
  expiresAt: number;
  state: ProposalState;
  /** What this card took the place of (an older open card for the same thing), so the model can be told. Not part of the hash. */
  replaced?: ProposalContent[];
}

/** The hash an approval is bound to: the canonical form of exactly what the card shows. */
export function contentHash(content: ProposalContent): Promise<string> {
  return hashPayload(PROPOSAL_SCHEMA, content as unknown as Json);
}

/** What makes two proposals "the same thing", so a newer one replaces an older one. */
export function slotOf(c: ProposalContent): string {
  switch (c.kind) {
    case "create_task": return `create:${c.text.trim().toLowerCase()}`;
    case "update_task": return `update:${c.taskId}`;
    case "capture_decision": return `decision:${c.decision.trim().toLowerCase()}`;
    default: return slotOfChange(c);
  }
}

/** The change with the ids its records will have, chosen before the card is shown. `id(i)` answers for the i-th record it makes. */
export function withIds(c: ProposalContent, id: (i: number) => string): ProposalContent {
  if (c.kind === "create_task" || c.kind === "capture_decision") return c.id ? c : { ...c, id: id(0) };
  return isAppChange(c) ? withChangeIds(c, id) : c;
}

export type ApprovalVerdict =
  | { ok: true; proposal: Proposal }
  | { ok: false; reason: "gone" | "not_open" | "expired" | "changed" | "superseded" };

export class ProposalStore {
  private all = new Map<string, Proposal>();
  private subs = new Set<() => void>();

  constructor(
    private now: () => number = Date.now,
    // Minted here, never by the model: a model-made id could repeat or collide.
    private newId: () => string = () => crypto.randomUUID(),
    readonly limits = new ToolLimits(),
  ) {}

  private versions = new Map<string, number>();

  allowed(p: Proposal) {
    return fits(p.tool, p.content) && (p.tool === "own" || this.limits.allows(p.tool, this.versions.get(p.id) ?? -1));
  }

  invalidate() {
    for (const p of this.all.values()) if (p.state === "open" && !this.allowed(p)) p.state = "cancelled";
    this.changed();
  }

  subscribe(fn: () => void): () => void {
    this.subs.add(fn);
    return () => { this.subs.delete(fn); };
  }

  private changed() { for (const fn of this.subs) fn(); }

  /**
   * Open a proposal. Any open one for the same thing is superseded, and can no longer be approved. The hash is made first, so the older card
   * is only taken away in the same breath as the newer one is put up: a failure while hashing leaves the person's card where it was.
   */
  async open(tool: ProposalTool, content: ProposalContent, version = this.limits.version): Promise<Proposal> {
    return this.put(this.newId(), tool, content, version);
  }

  /**
   * A card kept with the conversation, put up again under its own id: opened on another device, after the app was closed, or drawn again from
   * the record as it is now. It has five minutes from when it was drawn, and it is approved like any other.
   */
  async adopt(id: string, tool: ProposalTool, content: ProposalContent, drawnAt: number, version = this.limits.version): Promise<Proposal> {
    return this.put(id, tool, content, version, drawnAt);
  }

  private async put(id: string, tool: ProposalTool, content: ProposalContent, version: number, drawnAt?: number): Promise<Proposal> {
    const hash = await contentHash(content);
    if (!fits(tool, content) || (tool !== "own" && !this.limits.allows(tool, version))) throw new Error("Tool unavailable");
    const had = this.all.get(id);
    // One already said yes to is being made, or was: it is never put up again.
    if (had && (had.state === "approved" || had.state === "executed")) return had;
    const slot = slotOf(content);
    const replaced: ProposalContent[] = [];
    for (const p of this.all.values()) if (p.state === "open" && p.id !== id && slotOf(p.content) === slot) { p.state = "superseded"; replaced.push(p.content); }
    this.prune();
    const createdAt = drawnAt ?? this.now();
    const p: Proposal = { id, tool, content, hash, createdAt, expiresAt: createdAt + APPROVAL_MS, state: "open", ...(replaced.length ? { replaced } : {}) };
    this.versions.set(p.id, version);
    this.all.set(p.id, p);
    this.changed();
    return p;
  }

  /** Where each of these cards stands now, for the line the thread writes at the end of a turn (what is still waiting, what was made). */
  tally(ids: readonly string[]): { opened: number; waiting: number; made: number } {
    let waiting = 0;
    let made = 0;
    for (const id of ids) {
      const st = this.all.get(id)?.state;
      if (st === "open") waiting++;
      else if (st === "approved" || st === "executed") made++;
    }
    return { opened: ids.length, waiting, made };
  }

  get(id: string): Proposal | undefined {
    return this.all.get(id);
  }

  /**
   * Everything still on the screen, oldest first: the open ones, the one being made right now (approved, until its receipt is written),
   * and the ones that ran out of time. A card that was replaced is simply gone.
   */
  list(): Proposal[] {
    return [...this.all.values()].filter((p) => p.state === "open" || p.state === "approved" || p.state === "expired").sort((a, b) => a.createdAt - b.createdAt);
  }

  /**
   * The person tapped the card. `shownHash` is the hash of the content the card DREW. Accepted only while the proposal is open, inside
   * its five minutes, and bound to that very content; accepting spends it, so it can never be accepted twice. Nothing else changes anything.
   *
   * The hash is taken again from the content as it stands NOW, so an edit made to a proposal after the card was drawn (by anything) is
   * caught here and not honoured. The single await comes first on purpose: everything after it runs without a break, so two taps that
   * arrive together are decided one after the other, and the second finds the first one's claim.
   */
  async approve(id: string, shownHash: string): Promise<ApprovalVerdict> {
    const p = this.all.get(id);
    if (!p) return { ok: false, reason: "gone" };
    const current = await contentHash(p.content);
    if (p.state === "superseded") return { ok: false, reason: "superseded" };
    if (p.state === "open" && this.now() >= p.expiresAt) { p.state = "expired"; this.changed(); }
    if (p.state === "expired") return { ok: false, reason: "expired" };
    if (p.state !== "open") return { ok: false, reason: "not_open" };
    if (!this.allowed(p)) return { ok: false, reason: "changed" };
    if (shownHash !== p.hash || current !== p.hash) return { ok: false, reason: "changed" };
    p.state = "approved";
    this.changed();
    return { ok: true, proposal: p };
  }

  finish(id: string, ok: boolean): void {
    const p = this.all.get(id);
    if (p && p.state === "approved") { p.state = ok ? "executed" : "failed"; this.changed(); }
  }

  cancel(id: string): boolean {
    const p = this.all.get(id);
    if (!p || p.state !== "open") return false;
    p.state = "cancelled";
    this.changed();
    return true;
  }

  /** Mark what has run out of time. Called when the screen redraws and again at the tap. */
  sweep(): void {
    let any = false;
    for (const p of this.all.values()) if (p.state === "open" && this.now() >= p.expiresAt) { p.state = "expired"; any = true; }
    if (any) this.changed();
  }

  /** The person closed a card that had run out of time. An open one is never dismissed, only cancelled or approved. */
  dismiss(id: string): boolean {
    const p = this.all.get(id);
    if (!p || p.state !== "expired") return false;
    { this.all.delete(id); this.versions.delete(id); }
    this.changed();
    return true;
  }

  /** Forget what is spent: replaced, cancelled, finished or failed cards an hour old, so a long session holds nothing it does not need. */
  private prune(): void {
    const cutoff = this.now() - 60 * 60_000;
    for (const [id, p] of this.all) if (p.state !== "open" && p.state !== "expired" && p.state !== "approved" && p.createdAt < cutoff) this.all.delete(id);
  }
}

// ---- WHAT THE CARD SAYS ----
//
// Drawn from the content alone, as lines of text: the question first, then the facts of the change, one to a line. A line is never a run of
// facts joined by a separator (the catalog draws those as spans), and nothing is cut: a task's words show whole, however long.

/** "Fri, Oct 30", and the year only where the day could be taken for another year's: a card must not show 2025 and 2026 as the same day, and a bill due on
 *  January 2 is not "Sat, Jan 2, 2027" on New Year's Eve (1 January 2027). Within six months either way the nearest day of that name is the one meant. */
function dayLabel(iso: string, now: Date): string {
  const year = Number(iso.slice(0, 4)), off = Math.abs(new Date(`${iso}T12:00:00`).getTime() - now.getTime()) / 86_400_000;
  return year === now.getFullYear() || off <= 183 ? weekdayShortDate(iso) : `${weekdayShortDate(iso)}, ${year}`;
}

const only = (text: string): CardRow => [{ text }];
const dueRow = (due: string, now: Date, was = ""): CardRow =>
  [{ text: "Due" }, { text: dayLabel(due, now), edit: { key: "due", kind: "day", value: due, label: "Change the Day" } }, ...(was ? [{ text: was }] : [])];

/** The card: its question, its lines (a day or a time in them can be tapped), and whether it takes something away. */
export function cardFace(c: ProposalContent, now: Date = new Date()): { title: string; rows: CardRow[]; danger?: true } {
  switch (c.kind) {
    case "create_task":
      return { title: "Add this task?", rows: [
        only(c.text),
        ...(c.due ? [dueRow(c.due, now)] : []),
        ...(c.priority ? [only(`${titleCase(c.priority)} Priority`)] : []),
        ...(c.personName ? [only(`About ${plain(c.personName)}`)] : []),
      ] };
    case "update_task": {
      const rows = [only(plain(c.title))];
      const ch = c.change;
      if (ch.done) rows.push(only(c.rollsTo ? `Tick it off for today (repeats, next due ${dayLabel(c.rollsTo, now)})` : "Mark it done"));
      if (ch.text !== undefined) rows.push(only(`New words: ${ch.text}`), only(`Old words: ${plain(c.basis.text)}`));
      if (ch.due !== undefined) {
        const was = c.basis.due ? `(was ${dayLabel(c.basis.due, now)})` : "";
        rows.push(ch.due === null ? only(`Clear the due date${was ? " " + was : ""}`) : dueRow(ch.due, now, was));
      }
      if (ch.priority !== undefined) rows.push(only((ch.priority === null ? "Clear the priority" : `${titleCase(ch.priority)} Priority`) + ` (was ${c.basis.priority ? titleCase(c.basis.priority) : "None"})`));
      return { title: "Change this task?", rows };
    }
    case "capture_decision":
      return { title: "Save this decision?", rows: [only(c.decision), ...(c.why ? [only(`Why: ${c.why}`)] : []), ...(c.ruledOut ? [only(`Instead of: ${c.ruledOut}`)] : []), ...(c.replaces ? [only(`Takes the Place of: ${c.replaces.text}`)] : [])] };
    default: {
      const f = faceOf(c);
      return { title: f.title, rows: f.rows, ...(f.danger ? { danger: true as const } : {}) };
    }
  }
}

export function cardLines(c: ProposalContent, now: Date = new Date()): string[] {
  const f = cardFace(c, now);
  return [f.title, ...f.rows.map(rowText)];
}

/** The new exact version of a card after he changed the day or the time on it, or null when the card cannot take that. */
export function applyEdit(c: ProposalContent, key: string, value: string): ProposalContent | null {
  if (isAppChange(c)) return editChange(c, key, value);
  if (key !== "due" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  if (c.kind === "create_task") return { ...c, due: value };
  if (c.kind === "update_task" && c.change.due) return value === c.basis.due ? null : { ...c, change: { ...c.change, due: value } };
  return null;
}

/** The button that makes the change, named for what it does (Title Case: it is a control). */
export function confirmLabel(c: ProposalContent): string {
  switch (c.kind) {
    case "create_task": return "Add Task";
    case "capture_decision": return "Save Decision";
    case "update_task": {
      const ch = c.change;
      const keys = Object.keys(ch).filter((k) => (ch as Record<string, unknown>)[k] !== undefined);
      if (keys.length === 1 && ch.done) return c.rollsTo ? "Tick Off Today" : "Mark Done";
      if (keys.length === 1 && ch.due !== undefined) return ch.due === null ? "Clear Date" : "Move Task";
      return "Change Task";
    }
    default: return faceOf(c).yes;
  }
}

export const CANCEL_LABEL = "Not Now";

/** What the change is about, in a few words, for the line the thread keeps when a card is set aside. */
export function subjectOf(c: ProposalContent): string {
  switch (c.kind) {
    case "create_task": return c.text;
    case "update_task": return plain(c.title);
    case "capture_decision": return c.decision;
    default: return subjectOfChange(c);
  }
}
