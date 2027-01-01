// THE EMAIL TAB'S READS AND COMMANDS (docs/jarvis-unified, slice 05;
// IMPLEMENTATION-SPEC.md 08, 11, 14). Two doors, kept apart on purpose:
//
//   - the cache, read with the person's own session through migration 0048's
//     functions (email_accounts, email_inbox, email_message_read,
//     email_search_cached): the row policies decide, nothing else;
//   - the provider, reached only through api/email/*, where the Gmail token
//     lives. The browser sends the person's JARVIS session and the command;
//     it never sees a Google token and never calls Gmail itself.
//
// Nothing here runs on its own: every call is a tap, a pull, or an open.

import { callCommand, failure, isCommandErrorCode, type CommandFailure, type CommandResult, type RpcClient } from "../substrate/commands/errors";
import { apiUrl } from "../shared/apiBase";
import { b64urlDecodeBytes } from "../connections/google/map";
import { reader } from "../search/words";
import type { SignatureFields, SignatureImage } from "./signature";

export type { RpcClient, CommandFailure, CommandResult };

export const PAGE = 30;
const SEARCH_LIMIT = 50;

export interface AttachmentMeta { filename: string; mime: string; attachmentId: string; size: number }
export interface MailAddress { address: string; name: string }
export type AccountState = "connected" | "reauth" | "disconnected";

export interface EmailAccount {
  id: string;
  address: string;
  state: AccountState;
  last_sync_at: string | null;
  sync_error: string | null;
  capabilities: Record<string, boolean>;
  connected_at: string;
  scopes: string[];
  cached: number;
  /** The one saved plain-text signature for this account (spec L3). Empty is a valid, explicit save. */
  signature_text: string;
  /** Bumped on every signature save; the optimistic-concurrency check for email_signature_set, and what a draft's own signature_revision is compared against. */
  signature_revision: number;
  /** How the signature was made (migration 0072): typed or pasted ("text", no picture) or from the builder ("built"). Absent before 0072: plain text. */
  signature_kind?: "text" | "built";
  /** The builder's six info fields as saved (a blank one is simply absent); {} for a typed signature. */
  signature_fields?: SignatureFields;
  /** The builder's picture: a reference to one small PNG or JPEG in the person's own folder of the private files bucket, or null. */
  signature_image?: SignatureImage | null;
  /** The sync dimension (Email v1 spec 8.1; migration 0065). Absent before 0065: freshness is then last_sync_at alone. */
  sync_state?: SyncState | null;
  /** When the 90-day Inbox and Sent window was last fully listed and reconciled through Gmail's history. */
  verified_through_at?: string | null;
  coverage_start?: string | null;
}

/** 8.1's values. The server writes catching_up and current; the rest are the spec's, read honestly if they ever arrive. */
export type SyncState = "not_started" | "syncing" | "current" | "catching_up" | "stale" | "failed" | "paused";

/** One inbox row as email_inbox returns it: the provider's facts, nothing derived. */
export interface InboxRow {
  id: string;
  account_id: string;
  account: string;
  provider_id: string;
  thread_id: string;
  internal_date: string;
  from_address: string;
  from_name: string;
  subject: string;
  snippet: string;
  has_body: boolean;
  attachment_metadata: AttachmentMeta[];
  provider_labels: string[];
  source_hash: string;
  read: boolean;
  /**
   * The mail home's facts (migration 0067; Email v1 spec 3.2, 3.3). Absent or null on a row cached before 0067 or read
   * before it is applied: the section resolver then has nothing to go on and the row is Other.
   */
  rfc_message_id?: string | null;
  list_id?: string | null;
  list_unsubscribe?: string | null;
  mime_type?: string | null;
  content_class?: string | null;
  /** This account's cached thread holds a SENT message from one of the owner's own addresses (Conversations). */
  own_reply?: boolean | null;
}

export interface MessageDetail {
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
  provider_labels: string[];
  read: boolean;
  deleted: boolean;
  source_hash: string;
  attachments: AttachmentMeta[];
  has_body: boolean;
  text: string | null;
  html: string | null;
  /** The headers a reply needs, kept with the body on open (slice 07). */
  reply_headers?: ReplyHeadersOf;
}

export interface ReplyHeadersOf { message_id?: string; in_reply_to?: string; references?: string[]; reply_to?: string }

export interface InboxPage { rows: InboxRow[]; cached_total: number; page: number }
export interface CachedSearch {
  rows: InboxRow[]; coverage: "cached"; q: string; window: number;
  /** Only spelling matches, to be set aside if another source has a literal answer. */
  near?: true;
  /** A result limit was reached or a supporting read did not answer. */
  partial?: true;
}

// ---- the cache, through the session ---------------------------------------

export function listAccounts(client: RpcClient): Promise<CommandResult<EmailAccount[]>> {
  return callCommand<EmailAccount[]>(client, "email_accounts", {});
}

export interface PageCursor { internal_date: string; provider_id: string }

export function inboxPage(client: RpcClient, o: { accounts?: string[] | null; before?: PageCursor | null; limit?: number } = {}): Promise<CommandResult<InboxPage>> {
  return callCommand<InboxPage>(client, "email_inbox", {
    p_accounts: o.accounts ?? null,
    p_before: o.before?.internal_date ?? null,
    p_before_id: o.before?.provider_id ?? null,
    p_limit: o.limit ?? PAGE,
  });
}

export async function readMessage(client: RpcClient, id: string): Promise<CommandResult<MessageDetail>> {
  const r = await callCommand<MessageDetail>(client, "email_message_read", { p_message: id });
  // The first read can be a deep link. A later one must never replace its preview with another row.
  return r.ok && (r.value?.id !== id || typeof r.value.has_body !== "boolean") ? failure("UNAVAILABLE") : r;
}

// The cache RPC reads a literal phrase, including saved bodies. Keep those hits.
// For other word orders, ask the same RPC for the longest word and check the
// other words on that message alone. If that word was misspelled, the next
// longest can still find the message. A single misspelled word keeps its first
// letter (search/words). At most two extra reads, both under the original scope.
const CANDIDATE_LIMIT = 200; // email_search_cached's own ceiling
export async function searchCached(client: RpcClient, q: string, accounts: string[] | null = null, current = () => true): Promise<CommandResult<CachedSearch>> {
  const read = async (text: string, limit: number): Promise<CommandResult<CachedSearch>> => {
    const r = await callCommand<CachedSearch>(client, "email_search_cached", { p_q: text, p_accounts: accounts, p_limit: limit });
    if (!r.ok) return r;
    if (!Array.isArray(r.value?.rows)) return failure("UNAVAILABLE");
    const rows = accounts === null ? r.value.rows : r.value.rows.filter((m) => accounts.includes(m.account_id));
    return { ok: true, value: { ...r.value, rows, ...(r.value.rows.length >= limit ? { partial: true } : {}) } };
  };
  const phrase = await read(q, SEARCH_LIMIT);
  if (!phrase.ok || !phrase.value.window || phrase.value.rows.length >= SEARCH_LIMIT) return phrase;
  const terms = [...new Set(q.trim().toLowerCase().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
  const first = terms[0];
  if (!first) return phrase;
  const single = terms.length === 1;
  // Addresses, short words and numbers standing alone are always literal.
  if (single && (phrase.value.rows.length || first.length < 4 || !/^\p{L}+$/u.test(first))) return phrase;

  let partial = false;
  const exact = [...phrase.value.rows], near: InboxRow[] = [];
  // A selective prefix reaches older messages in a large cache. Fall back
  // to the fixed initial if the slip was in the prefix itself.
  const letters = Array.from(first);
  const probes = single ? [letters.slice(0, Math.ceil(letters.length / 2)).join(""), letters[0]!] : terms.slice(0, 2);
  for (const term of probes) {
    if (!current()) break;
    const got = await read(term, CANDIDATE_LIMIT);
    if (!got.ok) { partial = true; break; }
    partial ||= !!got.value.partial;
    // An exact word can be in the body, which stays on the server. A
    // prefix is only a lead and can never count as the word itself.
    const rest = terms.filter((w) => w !== term);
    const literal = reader(rest.join(" "), false);
    const close = rest.map((w) => ({ w, reads: reader(w, true) }));
    for (const m of got.value.rows) {
      const text = [m.from_name, m.subject, m.snippet].join(" ");
      const address = m.from_address.toLowerCase();
      if (literal(text + " " + address)) exact.push(m);
      else if (close.every(({ w, reads }) => address.includes(w) || reads(text))) near.push(m);
    }
    if (exact.length || (single && near.length)) break;
  }
  const rows = mergeRows([], exact.length ? exact : near);
  return { ok: true, value: { ...phrase.value, rows: rows.slice(0, SEARCH_LIMIT),
    ...(!exact.length && near.length ? { near: true } : {}),
    ...(partial || rows.length > SEARCH_LIMIT ? { partial: true } : {}) } };
}

export interface RuleShape { sender_exact: string; account_id: string; category_id: string }

/** What the signature doors answer with: the new text and revision, and (migration 0072) how it was made. */
export interface SignatureAnswer {
  account_id: string;
  signature_text: string;
  signature_revision: number;
  signature_kind?: "text" | "built";
  signature_fields?: SignatureFields;
  signature_image?: SignatureImage | null;
}

/** Save the account's one signature (spec L3): email_signature_set. Empty text is a valid, explicit save. p_expected_revision null skips the conflict check. Typed words are the whole signature: any builder picture is removed with it. */
export function setSignature(client: RpcClient, ownerId: string, accountId: string, text: string, expectedRevision: number | null = null): Promise<CommandResult<SignatureAnswer>> {
  return callCommand(client, "email_signature_set", { p_owner: ownerId, p_account: accountId, p_text: text, p_expected_revision: expectedRevision });
}

/** Save the account's signature from the builder (migration 0072): the info fields and one picture reference (or none). The server composes the lines and keeps the picture only while the signature stays built. */
export function setBuiltSignature(client: RpcClient, ownerId: string, accountId: string, fields: SignatureFields, image: SignatureImage | null, expectedRevision: number | null = null): Promise<CommandResult<SignatureAnswer>> {
  return callCommand(client, "email_signature_build_set", { p_owner: ownerId, p_account: accountId, p_fields: fields, p_image: image, p_expected_revision: expectedRevision });
}

export function offerSuggestion(client: RpcClient, rule: RuleShape, tapIds: string[]): Promise<CommandResult<{ suggestion_id: string; status: string; replay: boolean }>> {
  return callCommand(client, "policy_suggestion_offer", { p_rule: rule, p_evidence_tap_ids: tapIds });
}

export function answerSuggestion(client: RpcClient, id: string, answer: "accepted" | "dismissed"): Promise<CommandResult<{ suggestion_id: string; status: string; replay: boolean }>> {
  return callCommand(client, "policy_suggestion_answer", { p_suggestion: id, p_answer: answer });
}

// ---- the provider, through the server --------------------------------------

/** `coverage_complete` false: the coverage crawl has more to list or reconcile, so call again (a little later). Absent before migration 0065. */
export interface SyncResult { synced: number; removed: number; next_page: string | null; complete: boolean; resynced: boolean; last_sync_at?: string | null; coverage_complete?: boolean; sync_state?: SyncState; /** Gmail gave this mailbox all it will this minute: asking again right away brings nothing. */ rest?: boolean }
export interface OpenResult { message_id: string; labels: string[]; attachments: number }
export interface LabelResult { message_id: string; labels: string[]; read: boolean; in_inbox: boolean; in_trash: boolean; receipt: string | null }
export type MessageOp = "open" | "read" | "unread" | "archive" | "unarchive" | "trash" | "untrash";
export interface ProviderSearch { q: string; rows: InboxRow[]; covered: string[]; failed: { email: string; code: string }[]; next_page: { email: string; page: string } | null; coverage: "provider" }
export interface Downloaded { filename: string; mime: string; size: number; data: string }
export interface Mirrored { mirrored: string[]; disconnected: string[] }

export type Fetch = typeof fetch;

function offline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** One POST to an email route with the person's session. The server's code is the answer; its safe line rides as detail. */
export async function apiPost<T>(path: string, body: Record<string, unknown>, token: string | null | undefined, doFetch: Fetch = fetch): Promise<CommandResult<T>> {
  if (!token) return failure("AUTH_REQUIRED");
  if (offline()) return failure("OFFLINE");
  let r: Response;
  try {
    r = await doFetch(apiUrl(path), { method: "POST", headers: { "content-type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
  } catch {
    return failure(offline() ? "OFFLINE" : "UNAVAILABLE");
  }
  const j = (await r.json().catch(() => null)) as (Record<string, unknown> & { code?: unknown; safe_message?: unknown; retry_after?: unknown }) | null;
  if (!r.ok) {
    const code = isCommandErrorCode(j?.code) ? j.code : r.status === 413 ? "UNSUPPORTED" : "UNAVAILABLE";
    return failure(code, { status: r.status, ...(typeof j?.retry_after === "number" ? { retry_after: j.retry_after } : {}) }, typeof j?.safe_message === "string" ? j.safe_message : undefined);
  }
  return { ok: true, value: (j ?? {}) as T };
}

export const syncAccount = (token: string | null | undefined, email: string, page?: string | null, doFetch?: Fetch) =>
  apiPost<SyncResult>("/api/email/sync", { email, ...(page ? { page } : {}) }, token, doFetch);

// A 2xx without the actual message and its labels is not a provider receipt.
// Retain the saved preview on a failed open and let a label change take its normal retry path.
const hasMessageLabels = (answer: OpenResult | LabelResult): boolean =>
  typeof answer.message_id === "string" && !!answer.message_id.trim()
  && Array.isArray(answer.labels) && answer.labels.every((s) => typeof s === "string");

export async function openMessage(token: string | null | undefined, email: string, id: string, doFetch?: Fetch): Promise<CommandResult<OpenResult>> {
  const r = await apiPost<OpenResult>("/api/email/message", { email, id, op: "open" }, token, doFetch);
  return r.ok && !hasMessageLabels(r.value) ? failure("UNAVAILABLE") : r;
}

export async function labelMessage(token: string | null | undefined, email: string, id: string, op: Exclude<MessageOp, "open">, doFetch?: Fetch): Promise<CommandResult<LabelResult>> {
  const r = await apiPost<LabelResult>("/api/email/message", { email, id, op }, token, doFetch);
  return r.ok && (!hasMessageLabels(r.value) || typeof r.value.read !== "boolean"
    || typeof r.value.in_inbox !== "boolean" || typeof r.value.in_trash !== "boolean") ? failure("UNAVAILABLE") : r;
}

/** The bulk op's per-item answer (api/email/message.ts, a body with `items`). */
export type BatchOp = "read" | "unread" | "archive" | "unarchive" | "trash" | "untrash";
export type ItemStatus = "accepted" | "conflict" | "unknown" | "failed";
export interface BatchItem { email: string; id: string }
export interface ItemResult { email: string; id: string; status: ItemStatus; message_id?: string; labels?: string[]; read?: boolean; in_inbox?: boolean; receipt?: string | null; code?: string; retryable?: boolean }
export interface BatchResult { op: BatchOp; results: ItemResult[] }
/** One request names at most this many ids (spec 11). */
export const BATCH_MAX = 100;

export const batchMessages = (token: string | null | undefined, op: BatchOp, items: BatchItem[], doFetch?: Fetch) =>
  apiPost<BatchResult>("/api/email/message", { op, items }, token, doFetch);

export const searchGmail = (token: string | null | undefined, q: string, email: string | null, page: { email: string; page: string } | null = null, doFetch?: Fetch) =>
  apiPost<ProviderSearch>("/api/email/search", { q, ...(page ? { email: page.email, page: page.page } : email ? { email } : {}) }, token, doFetch);

export const downloadAttachment = (token: string | null | undefined, email: string, id: string, attachmentId: string, doFetch?: Fetch) =>
  apiPost<Downloaded>("/api/email/attachment", { email, id, attachmentId }, token, doFetch);

export const mirrorAccounts = (token: string | null | undefined, doFetch?: Fetch) =>
  apiPost<Mirrored>("/api/email/accounts", {}, token, doFetch);

// ---- small facts the screens share -----------------------------------------

/** The provider's bytes, as Gmail hands them (base64url), as a file to save. */
export function attachmentBlob(d: Downloaded): Blob {
  const bytes = b64urlDecodeBytes(d.data);
  // A fresh buffer, so the part is a plain ArrayBuffer view and nothing shared.
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy], { type: d.mime || "application/octet-stream" });
}

/** The largest calendar file read for its event (ruling 6): an invite is a few kilobytes; anything bigger is not one. */
export const MAX_CALENDAR_FILE = 256 * 1024;

/** A calendar file attached to a message: text/calendar, application/ics, or a .ics name. */
export function isCalendarFile(a: Pick<AttachmentMeta, "filename" | "mime" | "size">): boolean {
  const mime = (a.mime || "").toLowerCase();
  return (mime === "text/calendar" || mime === "application/ics" || /\.ics$/i.test(a.filename || "")) && (!a.size || a.size <= MAX_CALENDAR_FILE);
}

/** The provider's bytes as UTF-8 text, for a calendar file the rules read. */
export function attachmentText(d: Pick<Downloaded, "data">): string {
  return new TextDecoder("utf-8").decode(b64urlDecodeBytes(d.data));
}

/**
 * E20: the exact Gmail thread when the account and thread id are known and
 * look like Gmail's own (hex), the account's inbox when they are not. The
 * second case is labelled "Open Gmail", never "Open This Email".
 */
export function gmailLink(address: string, threadId: string | null | undefined): { href: string; exact: boolean } {
  const base = `https://mail.google.com/mail/?authuser=${encodeURIComponent(address)}`;
  const exact = typeof threadId === "string" && /^[0-9a-f]{8,32}$/i.test(threadId);
  return exact ? { href: `${base}#all/${threadId}`, exact: true } : { href: base, exact: false };
}

/** Newest first by the provider's receipt time, then by id: the one order every list keeps (E01). */
export function newestFirst(a: Pick<InboxRow, "internal_date" | "provider_id">, b: Pick<InboxRow, "internal_date" | "provider_id">): number {
  const t = Date.parse(b.internal_date) - Date.parse(a.internal_date);
  if (t !== 0 && !Number.isNaN(t)) return t;
  return b.provider_id < a.provider_id ? -1 : b.provider_id > a.provider_id ? 1 : 0;
}

/** Rows merged by id, the incoming facts winning, in the one order. A refresh never reorders what was already there except by the clock. */
export function mergeRows(existing: readonly InboxRow[], incoming: readonly InboxRow[]): InboxRow[] {
  const byId = new Map<string, InboxRow>();
  for (const r of existing) byId.set(r.id, r);
  for (const r of incoming) byId.set(r.id, r);
  return [...byId.values()].sort(newestFirst);
}
