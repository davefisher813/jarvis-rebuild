// WAITING, AND WHAT TODAY MAY SAY ABOUT EMAIL (docs/jarvis-unified, slice
// 08; IMPLEMENTATION-SPEC.md 08 E12 to E15, 09 M4 and T1, 12). The tracker's
// doors (resolve, reopen, a local follow-up date) each write one record and
// one receipt on the server; the reads bring the source thread back for the
// evidence, Open in Gmail, New Reply and a follow-up's real address; the
// words here are computed from the record alone, in the person's local
// dates. The Today rows are a pure function and Email's own, nothing else
// (spec section 7, issue 112): the one combined paused-sends card, then the
// open Waiting follow-ups that are due or overdue, five at most, nothing
// padded, nothing proposed. A task, an event or a bill that a capture made is
// its owning module's to show; Email draws no copy of it.

import { callCommand, newRequestId, type CommandResult, type RpcClient } from "../substrate/commands/errors";
import type { WaitingData, WaitingItem } from "../substrate/waiting/types";
import type { InboxRow, MailAddress } from "./emailClient";
import type { Candidate } from "./candidates";
import type { DraftRow } from "./drafts";
import type { EmailFact } from "./format";
import { isAutoSubject } from "./autoReply";

import type { Prompt } from "./followUp";
export interface WaitingWrite {
  action_id?: string | null;
  receipt_id?: string;
  item_id: string;
  item_updated_at: string;
  data: WaitingData;
  state?: string;
  safe_message?: string;
  replay?: boolean;
}

export const resolveWaiting = (client: RpcClient, id: string, note: string | null = null, requestId: string = newRequestId(), expectedUpdatedAt: string | null = null) =>
  callCommand<WaitingWrite>(client, "waiting_resolve", { p_item: id, p_note: note, p_idempotency_key: requestId, p_expected_updated_at: expectedUpdatedAt });
export const reopenWaiting = (client: RpcClient, id: string, requestId: string = newRequestId(), expectedUpdatedAt: string | null = null) =>
  callCommand<WaitingWrite>(client, "waiting_reopen", { p_item: id, p_idempotency_key: requestId, p_expected_updated_at: expectedUpdatedAt });
export const setFollowUp = (client: RpcClient, id: string, date: string | null, requestId: string = newRequestId(), expectedUpdatedAt: string | null = null) =>
  callCommand<WaitingWrite>(client, "waiting_follow_up", { p_item: id, p_date: date, p_idempotency_key: requestId, p_expected_updated_at: expectedUpdatedAt });

export interface ThreadMessage {
  id: string;
  account_id: string;
  account: string;
  provider_id: string;
  thread_id: string;
  internal_date: string;
  from_address: string;
  from_name: string;
  to_addresses: MailAddress[];
  cc_addresses: MailAddress[];
  subject: string;
  snippet: string;
  has_body: boolean;
  deleted: boolean;
  source_hash: string;
  reply_to: string;
  /** The Message-ID header the body kept, so a follow-up threads under it. */
  message_id_header: string;
  references: string[];
}

/** Where a Today row or a card sends the Email tab: the review list of every card to review, the paused sends (V10), or one waiting record. */
export type EmailFocus = { kind: "candidates" } | { kind: "paused" } | { kind: "waiting"; id: string };
export const threadMessages = (client: RpcClient, thread: string, accountId: string | null = null) =>
  callCommand<ThreadMessage[]>(client, "thread_messages", { p_thread: thread, p_account: accountId });

export interface LatestInThread { message_id: string; internal_date: string; from_address: string; from_name: string; subject: string; account_id: string; auto_reply?: boolean }
export const threadsLatest = (client: RpcClient, threads: string[]) =>
  callCommand<Record<string, LatestInThread>>(client, "threads_latest", { p_threads: threads });

export interface Evidence {
  id: string;
  type: "email" | "manual" | "import";
  account_id: string | null;
  message_id: string | null;
  provider_message_id: string | null;
  thread_id: string | null;
  excerpt: string;
  captured_at: string;
  source_timezone: string | null;
  availability: "available" | "deleted" | "disconnected";
}
export const readEvidence = (client: RpcClient, id: string) => callCommand<Evidence>(client, "evidence_read", { p_evidence: id });

export const reviewCount = (client: RpcClient): Promise<CommandResult<{ count: number; messages: number }>> => callCommand(client, "candidate_review_count", {});

/** Every card the count counts, with its message (migration 0068). Absent on a database without 0068: the caller falls back to the loaded pages. */
export interface ReviewList { count: number; rows: InboxRow[]; candidates: Candidate[] }
export const reviewList = (client: RpcClient, limit = 200): Promise<CommandResult<ReviewList>> => callCommand(client, "candidates_to_review", { p_limit: limit });

/** Sends stopped before they reached Gmail, each needing its own fresh review (spec section 7, V10; migration 0068). */
export interface PausedSends { count: number; replies: number; drafts: Array<DraftRow & { paused_reason: string; is_reply: boolean }> }
export const pausedSends = (client: RpcClient): Promise<CommandResult<PausedSends>> => callCommand(client, "paused_sends", {});

/** L2 (Dave's locked words, Title Case): "2 Replies Need Your Review" when every paused send is a reply; "Messages" when any is not. */
export function pausedLine(count: number, replies: number): string {
  const allReplies = replies === count;
  const noun = allReplies ? (count === 1 ? "Reply" : "Replies") : (count === 1 ? "Message" : "Messages");
  return `${count} ${noun} ${count === 1 ? "Needs" : "Need"} Your Review`;
}

// ---- the words, from the record and the local date ---------------------------

/** The local calendar date of an instant, in the zone given or the device's. */
export function localDate(iso: string, zone?: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso.slice(0, 10);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { ...(zone ? { timeZone: zone } : {}), year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch { return d.toISOString().slice(0, 10); }
}

const DAY_MS = 86_400_000;
/** Whole days between two local dates (YYYY-MM-DD), b minus a. */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY_MS);

/** How long the person has waited, in their own dates: Today, Yesterday, 3 Days, 2 Weeks, 3 Months. No urgency in it. */
export function ageWord(startedAt: string, today: string, zone?: string): string {
  const n = daysBetween(localDate(startedAt, zone), today);
  if (n <= 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n < 14) return `${n} Days`;
  if (n < 60) return `${Math.floor(n / 7)} Weeks`;
  if (n < 365) return `${Math.floor(n / 30)} Months`;
  return `${Math.floor(n / 365)} ${Math.floor(n / 365) === 1 ? "Year" : "Years"}`;
}

/**
 * A date's colour follows the window (the rulebook, settled 2026-09-26): past is
 * red, today or tomorrow is amber, later is a neutral date in small caps.
 * Dates are local YYYY-MM-DD; `today` is the person's own today.
 */
export function windowTone(date: string, today: string): "red" | "warn" | "date" {
  const n = daysBetween(today, date);
  return n < 0 ? "red" : n <= 1 ? "warn" : "date";
}

export type FollowUpState = "none" | "overdue" | "today" | "upcoming";
export function followUpState(followUpOn: string | undefined, today: string): FollowUpState {
  if (!followUpOn) return "none";
  const n = daysBetween(today, followUpOn);
  return n < 0 ? "overdue" : n === 0 ? "today" : "upcoming";
}

/** A reply is a newer cached message in the thread from someone other than the person. It is shown, never acted on.
 *  An automatic reply (an out-of-office, a vacation responder) is not one (spec 5.3): threads_latest skips them once
 *  migration 0071 is applied, and the subject fallback here says the same thing about a database without it. */
export function newReply(item: Pick<WaitingData, "startedAt" | "threadId" | "status">, latest: LatestInThread | undefined, own: readonly string[]): LatestInThread | null {
  if (!latest || !item.threadId || item.status !== "open") return null;
  if (latest.auto_reply === true || isAutoSubject(latest.subject)) return null;
  if (Date.parse(latest.internal_date) <= Date.parse(item.startedAt)) return null;
  const mine = new Set(own.map((a) => a.toLowerCase()));
  if (mine.has(latest.from_address.toLowerCase())) return null;
  return latest;
}

/** The real addresses a follow-up could go to, from the thread's own messages: each sender (its Reply-To first) that is not the person, newest first, each once. Never a guess from a name. */
export function followUpRecipients(msgs: readonly ThreadMessage[], own: readonly string[]): string[] {
  const mine = new Set(own.map((a) => a.toLowerCase()));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of msgs) {
    for (const a of [m.reply_to, m.from_address]) {
      const t = (a || "").trim();
      const low = t.toLowerCase();
      if (!t || !t.includes("@") || mine.has(low) || seen.has(low)) continue;
      seen.add(low);
      out.push(t);
    }
  }
  return out;
}

/** Open first: the overdue and today's follow-ups lead, then the rest newest first; resolved newest first. */
export function orderWaiting(items: readonly WaitingItem[], today: string): { open: WaitingItem[]; resolved: WaitingItem[] } {
  const rank = (d: WaitingData) => { const s = followUpState(d.followUpOn, today); return s === "overdue" ? 0 : s === "today" ? 1 : 2; };
  const open = items.filter((i) => i.data.status === "open").sort((a, b) => rank(a.data) - rank(b.data) || (a.data.followUpOn ?? "").localeCompare(b.data.followUpOn ?? "") || b.data.startedAt.localeCompare(a.data.startedAt) || a.id.localeCompare(b.id));
  const resolved = items.filter((i) => i.data.status === "resolved").sort((a, b) => (b.data.resolvedAt ?? "").localeCompare(a.data.resolvedAt ?? "") || a.id.localeCompare(b.id));
  return { open, resolved };
}

// ---- Today (12, T1; spec section 7, issue 112): Email's own rows and no others ---

export const TODAY_EMAIL_CAP = 5;

/** One fact under a Today Email row. `tone`: warn = due, red = late, date = a neutral time (small caps). No tone = the row's one grey. */
export type TodayEmailFact = EmailFact;

export interface TodayEmailRow {
  /** Only Email's own: the combined paused-sends card and a Waiting follow-up that is due. A task, an event or a bill a capture made is the owning module's row. */
  kind: "paused" | "waiting";
  /** The destination item id, or "paused" for the combined paused-sends card. */
  id: string;
  title: string;
  /** What sits under the title, as FACTS (the catalog: separate .fact spans, the separator is drawn by CSS,
   *  never a middle dot baked into a string; a fact with a meaning wears its key colour; a row with nothing
   *  to say shows nothing). An empty list draws no line at all. */
  facts: TodayEmailFact[];
  /** Overdue items first (0), then today's (1); then the date, then the id. */
  sort: [number, string, string];
}

/** Oct 15 from 2026-10-15, without a zone shift. */
function monthDayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1)).toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * The rows Today may show for Email (spec section 7, issue 112): the one combined paused-sends card when there is paused work, then the open Waiting
 * items whose follow-up is today or overdue. Five at most, each destination once, nothing padded, and never anything for tomorrow.
 *
 * There is no task, event or bill input on purpose. A confirmed task or event is shown by Tasks and Schedule on Today, once (today/onceOnToday.ts);
 * a bill by Money. A Waiting item is neither, no other Today surface draws it, so an approved Track This would vanish from Today without its row here.
 */
export function emailTodayRows(input: { paused?: { count: number; replies: number } | null; waiting: readonly WaitingItem[]; today: string; cap?: number;
  /** FOLLOW-UP THAT STOPS ITSELF (10/10 item 13, email/followUp.ts): the one line each open record gets, decided after the recheck. Without
   *  it (no mail to check, an old caller) the rows are the record's own day, as before. */
  prompts?: Readonly<Record<string, Prompt>> }): TodayEmailRow[] {
  const cap = input.cap ?? TODAY_EMAIL_CAP;
  const rows: TodayEmailRow[] = [];
  const seen = new Set<string>();
  const take = (r: TodayEmailRow) => { if (seen.has(r.id)) return; seen.add(r.id); rows.push(r); };
  for (const w of input.waiting) {
    const d = w.data;
    const p = input.prompts?.[w.id];
    if (p) {
      if (d.status !== "open" || p.kind === "none") continue;
      const who = { text: `Waiting On ${d.counterpartyDisplay || "Someone"}` };
      const day = d.followUpOn ?? input.today;
      if (p.kind === "review") take({ kind: "waiting", id: w.id, title: d.title, facts: [{ text: "They Replied", tone: "warn" }, { text: "Is This Handled?" }, who], sort: [0, localDate(p.at), w.id] });
      else if (p.kind === "cannot_verify") take({ kind: "waiting", id: w.id, title: d.title,
        facts: [{ text: "Can’t Verify a Reply", tone: "warn" }, { text: p.why === "disconnected" ? "Mail Not Connected" : p.since ? "Mail Last Checked " + monthDayOf(localDate(p.since)) : "Mail Not Checked" }, who], sort: [p.overdue ? 0 : 1, day, w.id] });
      else take({ kind: "waiting", id: w.id, title: d.title,
        facts: [p.overdue ? { text: "Follow Up Was " + monthDayOf(day), tone: "red" } : { text: "Follow Up Today", tone: "warn" },
          ...(p.note === "auto" ? [{ text: "Only an Auto-Reply Came" }] : p.note === "vague" ? [{ text: "They Said They’d Get Back" }] : p.note === "other" ? [{ text: "Someone Else Replied" }] : []), who],
        sort: [p.overdue ? 0 : 1, day, w.id] });
      continue;
    }
    if (d.status !== "open" || !d.followUpOn || d.followUpOn > input.today) continue;
    const overdue = d.followUpOn < input.today;
    // 2026-10-05: the toned fact leads and the free-text name goes last. A facts line ellipsizes only its LAST
    // fact, so a long counterparty ("Peña's Transcript Coordinator, Registrar's Office") used to push "Follow Up
    // Today" off the row before it shortened itself; the colour is the part that must always survive.
    take({ kind: "waiting", id: w.id, title: d.title, facts: [overdue ? { text: "Follow Up Was " + monthDayOf(d.followUpOn), tone: "red" } : { text: "Follow Up Today", tone: "warn" }, { text: `Waiting On ${d.counterpartyDisplay || "Someone"}` }], sort: [overdue ? 0 : 1, d.followUpOn, w.id] });
  }
  rows.sort((a, b) => a.sort[0] - b.sort[0] || a.sort[1].localeCompare(b.sort[1]) || a.sort[2].localeCompare(b.sort[2]));
  // The generic proposal-review count is NOT here (spec section 7, Dave 2026-10-12): it stays on the Email surface.
  const p = input.paused;
  const head: TodayEmailRow[] = p && p.count > 0 ? [{ kind: "paused", id: "paused", title: pausedLine(p.count, p.replies), facts: [], sort: [-1, "", ""] }] : [];
  return [...head, ...rows].slice(0, cap);
}
