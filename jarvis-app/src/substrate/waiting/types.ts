// WAITING (IMPLEMENTATION-SPEC.md sections 03.2 and 12). A request the person
// is waiting on somebody else for: approved from an email, tracked here,
// resolved by the person. A committed life record, so it lives in `item`
// under its own kind (registered by migration 0044). Never a task: a follow
// up date is tracker metadata, not a deadline.

import type { Source } from "../../shared/provenance";

export const ENTITY_WAITING = "waiting";

export type WaitingStatus = "open" | "resolved" | "withdrawn";

export interface WaitingData {
  title: string;
  /** What is owed: "the transcript", "a signed agreement". */
  waitingFor: string;
  /** Who owes it, as shown: a name, never a guessed address. */
  counterpartyDisplay: string;
  contactId?: string;
  /** The source_evidence row this was tracked from. */
  sourceEvidenceId?: string;
  status: WaitingStatus;
  /** ISO instant. */
  startedAt: string;
  /** Local date, chosen by the person. Absent means no date and no urgency. */
  followUpOn?: string;
  resolvedAt?: string;
  resolutionNote?: string;
  /** The mail thread and account it came from, for Open in Gmail and New reply. */
  threadId?: string;
  account?: string;
  source?: Source;
  // A COMMITMENT WITH AN END CONDITION (10/10 item 12, 24 December 2026). All optional: a record written before reads as it did.
  /** His own words, when it was tracked from something he said. The evidence a record from chat opens to. */
  said?: string;
  /** What he does next about it: "Follow up with Kim". */
  nextAction?: string;
  /** When it is owed, as he said it: a local date, a clock time, and the zone that time was said in. Never a deadline on a task. */
  dueOn?: string;
  dueTime?: string;
  zone?: string;
  /** What he does if it never comes. */
  fallback?: string;
  /** What settled it. A draft he wrote is never this: only an answer that arrived, or his own word that it is handled. */
  evidence?: { kind: "reply" | "word"; at: string; from?: string; messageId?: string; words?: string };
}

export interface WaitingItem { id: string; data: WaitingData }
