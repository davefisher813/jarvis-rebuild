// DRAFTS AND THE EXACT SEND, FROM THE CLIENT'S SIDE (docs/jarvis-unified,
// slice 07; IMPLEMENTATION-SPEC.md 07.3, 08 E16 to E19, 09 M5 to M7, 11). A
// draft is 0044's email_draft row: saved on this device first (after a pause
// in typing and on blur), then on the server with the revision this device
// last saw, so two devices never overwrite each other in silence. The review
// is the server's snapshot of the row (send_review); the tap goes through the
// send route, which carries the command out and answers with the draft as it
// stands. Nothing here calls Gmail; nothing here queues a send for later.

import { callCommand, type CommandResult, type RpcClient } from "../substrate/commands/errors";
import { apiPost, type EmailAccount, type Fetch, type MessageDetail } from "./emailClient";
import { ACCOUNT_PREFIX } from "../messages/mailCache";
import { mailAccountKey } from "../messages/mailIdentity";
import { replySubject } from "../connections/google/map";
import { textOf } from "./candidates";
import { shortDate } from "../shared/dateFormat";
import { clock12 } from "../shared/clock";
import { SIGNATURE_DELIM, type SignatureFields, type SignatureImage } from "./signature";

export type SendState = "draft" | "sending" | "sent" | "unknown" | "failed";

export interface AttachmentRef { storage_id: string; filename: string; size_bytes: number; sha256: string; mime_type: string }
export interface ReplyHeaders { in_reply_to: string | null; references: string[]; thread_id: string | null }
export interface DraftFields {
  thread_id: string | null;
  to_addresses: string[];
  cc_addresses: string[];
  bcc_addresses: string[];
  subject: string;
  body_text: string;
  attachment_refs: AttachmentRef[];
  reply_headers: ReplyHeaders;
  /** Which account-signature-revision was last inserted into body_text as the managed signature block; null means no managed block has ever been inserted (spec L3). */
  signature_revision: number | null;
}
export interface DraftRow extends DraftFields {
  id: string;
  account_id: string;
  account: string;
  send_state: SendState;
  saved_at: string;
  revision: number;
  updated_at: string;
  sent_action_id: string | null;
  provider_message_id: string | null;
  action_state: string | null;
  action_verb: string | null;
  outbox_state: string | null;
  error_code: string | null;
  provider_ack: Record<string, unknown> | null;
}
export interface Saved { draft_id: string; revision: number; saved_at: string; send_state: SendState }

export const emptyFields = (): DraftFields => ({ thread_id: null, to_addresses: [], cc_addresses: [], bcc_addresses: [], subject: "", body_text: "", attachment_refs: [], reply_headers: { in_reply_to: null, references: [], thread_id: null }, signature_revision: null });

// ---- the saved signature (slice: Email v1 spec section 6, Dave's locked decision L3) --------------------------------

/** The account's signature as the block startCompose appends, for a non-empty signature only. */
export const signatureBlock = (text: string): string => SIGNATURE_DELIM + text;

/** Appends the account's current signature as a distinct block, unless it is empty (spec: "skip the whole block entirely"; nothing is appended, not an empty block). */
export function withSignature(body: string, text: string): string {
  return text ? body + signatureBlock(text) : body;
}

/** True when body_text's very end is exactly the managed block for this signature text: present and untouched. Empty text never counts as a block to find (there is nothing a fresh compose would have appended). */
export function hasManagedSignature(body: string, text: string): boolean {
  return !!text && body.endsWith(signatureBlock(text));
}

/** Strips the exact managed block for oldText from the end of body, if it is there; otherwise body is returned unchanged. Callers must already know the block is untouched before calling this (hasManagedSignature, or signatureUntouched for an account switch). */
export function stripSignature(body: string, oldText: string): string {
  if (!oldText) return body;
  const block = signatureBlock(oldText);
  return body.endsWith(block) ? body.slice(0, -block.length) : body;
}

/** The idempotent replace at the heart of AC19: swap the old account's untouched managed block for the new one (or drop it, when the new account's signature is empty). Only ever called once signatureUntouched has said the block is still exactly what was inserted. */
export function replaceSignature(body: string, oldText: string, newText: string): string {
  return withSignature(stripSignature(body, oldText), newText);
}

/**
 * Whether the draft's managed signature block, if any, is still exactly what was inserted: the only case AC19 lets
 * the account switch replace in silence. False whenever there is nothing to compare (no managed block was ever
 * inserted), the old account's signature has changed since insertion (its current revision no longer matches what
 * the draft recorded, so its text at insertion time is not known here), or the block in body_text does not match
 * byte for byte (the person edited it). A caller that gets false must offer an explicit Keep or Replace choice
 * instead of touching the body.
 */
export function signatureUntouched(body: string, draftSignatureRevision: number | null, account: Pick<EmailAccount, "signature_text" | "signature_revision"> | null): boolean {
  if (draftSignatureRevision === null || !account) return false;
  if (draftSignatureRevision !== account.signature_revision) return false;
  return hasManagedSignature(body, account.signature_text);
}

export function saveDraft(client: RpcClient, draftId: string | null, accountId: string, fields: DraftFields, expectedRevision?: number | null): Promise<CommandResult<Saved>> {
  return callCommand<Saved>(client, "draft_save", { p_draft: draftId, p_account: accountId, p_fields: fields, p_expected_revision: expectedRevision ?? null });
}
export function getDraft(client: RpcClient, id: string): Promise<CommandResult<DraftRow>> {
  return callCommand<DraftRow>(client, "draft_get", { p_draft: id });
}
/** draft_reopen's answer (migration 0069): the draft as it stands, whether this open released it, and whether the composer may take it. */
export interface Reopened extends DraftRow { released: boolean; editable: boolean }
/** Open a paused draft. A send that stopped before Gmail (failed or cancelled, never dispatched) comes back editable in the same transaction; a held, sending, sent or unknown one is returned as it is. */
export function reopenDraft(client: RpcClient, id: string): Promise<CommandResult<Reopened>> {
  return callCommand<Reopened>(client, "draft_reopen", { p_draft: id });
}
export type PausedOpen = { kind: "compose"; draft: DraftRow } | { kind: "outcome"; draft: DraftRow } | { kind: "gone" };
/**
 * Where a row on the paused list goes, from draft_reopen's answer. Editable: the composer, with the server's words and
 * revision as they are now. Not editable (it is the send's: held, sending, sent, unknown): the outcome screen, never a
 * composer that would offer a second send. Gone: back to the list. Any other refusal (offline, a server without the
 * door yet): the composer with the row as listed, where the server's own save and review guards still decide.
 */
export function pausedOpenTarget(listed: DraftRow, answer: CommandResult<Reopened>): PausedOpen {
  if (answer.ok) return answer.value.editable ? { kind: "compose", draft: answer.value } : { kind: "outcome", draft: answer.value };
  if (answer.code === "NOT_FOUND") return { kind: "gone" };
  return { kind: "compose", draft: listed };
}
export function listDrafts(client: RpcClient): Promise<CommandResult<{ drafts: DraftRow[]; sent: DraftRow[] }>> {
  return callCommand(client, "draft_list", {});
}
export function discardDraft(client: RpcClient, id: string): Promise<CommandResult<{ draft_id: string; discarded: true; draft: DraftRow }>> {
  return callCommand(client, "draft_discard", { p_draft: id });
}

/** The snapshot the hash binds, as send_review built it from the row. */
export interface ExactSend {
  account_id: string;
  from_identity: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body_text: string;
  attachments: AttachmentRef[];
  reply_headers: ReplyHeaders;
  draft_id: string;
  draft_revision: number;
  client_message_id: string;
  /** Present only when the draft ends with the account's untouched BUILT signature and that signature has a picture (migration 0072, send_review): the fields and the picture reference the message carries as HTML. */
  signature?: { fields: SignatureFields; image: SignatureImage };
}
export interface Review {
  review: { action_id: string; review_nonce: string; payload_hash: string; expires_at: string; outbox_id: string };
  exact: ExactSend;
  warnings: string[];
  verb: string;
  draft_revision: number;
}
export function reviewSend(client: RpcClient, draftId: string, expectedRevision: number | null): Promise<CommandResult<Review>> {
  return callCommand<Review>(client, "send_review", { p_draft: draftId, p_expected_revision: expectedRevision });
}

export type Outcome = "confirmed" | "failed" | "outcome_unknown" | "pending" | string;
export interface SendAnswer { ok: true; action_id: string; replay: boolean; outcome: Outcome; provider_message_id: string | null; draft: DraftRow | null }
export const sendApproved = (token: string | null | undefined, body: { draft_id: string; review_nonce: string; shown_payload_hash: string; request_id: string; hold?: true }, doFetch?: Fetch) =>
  apiPost<SendAnswer | HeldAnswer>("/api/email/send", body, token, doFetch);
/** The answer to a tap made with hold:true (migration 0059): approved and HELD on the server, nothing sent yet. The three times are the server's. */
export interface HeldAnswer { ok: true; held: true; action_id: string; replay: boolean; hold_until: string; dispatch_deadline: string; server_now: string; outbox_state: string | null; draft: DraftRow | null }
export const isHeld = (a: SendAnswer | HeldAnswer): a is HeldAnswer => "held" in a && a.held === true;
/** What a held command is doing now (send_hold_status): its state, the times, the server's clock, and the draft. */
export interface HoldStatus {
  action_id: string;
  state: "queued" | "claimed" | "dispatched" | "confirmed" | "failed" | "outcome_unknown" | "cancelled" | "reviewed";
  error_code: string | null;
  hold_until: string | null;
  dispatch_deadline: string | null;
  server_now: string;
  draft_id: string | null;
  draft_state: SendState | null;
  provider_message_id: string | null;
}
export const holdStatus = (client: RpcClient, actionId: string): Promise<CommandResult<HoldStatus>> => callCommand<HoldStatus>(client, "send_hold_status", { p_action: actionId });
export interface ReconcileAnswer { ok: true; state: string; found: boolean | null; provider_message_id?: string; draft?: DraftRow | null; checked_at?: string }
export const reconcileSend = (token: string | null | undefined, actionId: string, doFetch?: Fetch) =>
  apiPost<ReconcileAnswer>("/api/email/reconcile", { action_id: actionId }, token, doFetch);

// ---- addresses --------------------------------------------------------------

export const ADDRESS = /^[^\s@<>,;"\\]+@[^\s@<>,;"\\]+\.[^\s@<>,;"\\]+$/;
export const isAddress = (a: string): boolean => ADDRESS.test(a.trim()) && a.trim().length <= 320;

/** "Name <a@b.test>, c@d.test; e@f.test" to its bare addresses, in order, each once. */
export function splitAddresses(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  // Split only on the commas, semicolons and line breaks BETWEEN entries: a
  // display name may hold a comma ("Doe, Jane" <jane@x.test>).
  const pieces: string[] = [];
  let quoted = false, angled = false, cur = "";
  for (const ch of raw) {
    if (ch === "\"") quoted = !quoted;
    else if (ch === "<" && !quoted) angled = true;
    else if (ch === ">" && !quoted) angled = false;
    if ((ch === "," || ch === ";" || ch === "\n") && !quoted && !angled) { pieces.push(cur); cur = ""; continue; }
    cur += ch;
  }
  pieces.push(cur);
  for (const piece of pieces) {
    const m = /<([^<>]+)>/.exec(piece);
    const a = (m ? m[1]! : piece).trim().replace(/^"|"$/g, "").trim();
    if (!a) continue;
    const low = a.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(a);
  }
  return out;
}

/** The addresses that are not addresses, so the field can be marked before the review refuses it. */
export const badAddresses = (list: readonly string[]): string[] => list.filter((a) => !isAddress(a));

/** The domain lowercased, the local part as typed: what the server binds. */
export function normalizeAddress(a: string): string {
  const t = a.trim();
  const i = t.indexOf("@");
  return i < 0 ? t : t.slice(0, i) + "@" + t.slice(i + 1).toLowerCase();
}

// ---- replies ----------------------------------------------------------------

// A REPLY OPENS WITH THE MESSAGE IT ANSWERS (Dave 2026-10-15, item 3: "opens with an empty draft"). The sender's words ride under the
// person's own, the way every mail client quotes: "On Oct 13, 1:30 PM, Pat wrote:" and each line behind "> ". The saved signature is
// appended after it (it must stay the body's last block), and what the person has TYPED is told apart from the quote by ownWords,
// so the "Answered X of Y" reading never counts the sender's own question as the reply to it.
const QUOTE_HEAD = /^On .+ wrote:$/;
const QUOTE_LINES_MAX = 60;

/** The quoted block for a reply to m: a header line, then the message's own lines, each behind "> ". Empty where the message said nothing. */
export function quoteOf(m: Pick<MessageDetail, "from_name" | "from_address" | "internal_date" | "text" | "html" | "snippet">): string {
  const lines = textOf(m).split(/\r?\n/).map((l) => l.trimEnd());
  const kept: string[] = [];
  for (const l of lines) {
    if (l === "" && (kept.length === 0 || kept[kept.length - 1] === "")) continue;
    kept.push(l);
    if (kept.length >= QUOTE_LINES_MAX) break;
  }
  while (kept.length && kept[kept.length - 1] === "") kept.pop();
  if (kept.length === 0) return "";
  const d = new Date(m.internal_date);
  const when = Number.isNaN(d.getTime()) ? "" : `${shortDate(m.internal_date.slice(0, 10))}, ${clock12(d)}, `;
  const who = m.from_name.trim() || m.from_address;
  return `On ${when}${who} wrote:\n` + kept.map((l) => (l ? `> ${l}` : ">")).join("\n");
}

/** The body without the quoted block: what the person wrote. */
export function ownWords(body: string): string {
  const out: string[] = [];
  let quoting = false;
  for (const l of body.split("\n")) {
    if (!quoting && QUOTE_HEAD.test(l.trim())) { quoting = true; continue; }
    if (quoting && (l.startsWith(">") || l.trim() === "")) continue;
    quoting = false;
    out.push(l);
  }
  return out.join("\n");
}

/** The fields of a reply, from the message's own headers: the sender (or its Reply-To), the subject with its Re:, the thread, the ids. Reply All keeps everyone else, drops the person's own addresses, and never pulls a Bcc from history (there is none to pull). */
export function replyFields(m: MessageDetail, own: readonly string[], all: boolean): DraftFields {
  const mine = new Set(own.map((a) => a.toLowerCase()));
  const h = m.reply_headers ?? {};
  const to = (h.reply_to && isAddress(h.reply_to) ? h.reply_to : m.from_address).trim();
  const seen = new Set<string>([to.toLowerCase(), ...mine]);
  const cc: string[] = [];
  if (all) {
    for (const a of [m.from_address, ...m.to_addresses.map((x) => x.address), ...m.cc_addresses.map((x) => x.address)]) {
      const low = a.trim().toLowerCase();
      if (!low || seen.has(low) || !isAddress(a)) continue;
      seen.add(low);
      cc.push(a.trim());
    }
  }
  const mid = h.message_id?.trim() || null;
  const refs = [...(h.references ?? []).map((r) => r.trim()).filter(Boolean)];
  if (mid && !refs.includes(mid)) refs.push(mid);
  return {
    thread_id: m.thread_id || null,
    to_addresses: [to],
    cc_addresses: cc,
    bcc_addresses: [],
    subject: replySubject(m.subject),
    body_text: quoteOf(m) ? `\n\n${quoteOf(m)}` : "",
    attachment_refs: [],
    reply_headers: { in_reply_to: mid, references: refs, thread_id: m.thread_id || null },
    signature_revision: null,
  };
}

// ---- the local store (11: autosave on this device; recovery after a reload) -

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const localKey = (userId: string): string => ACCOUNT_PREFIX + mailAccountKey({ userId, account: "unified" }) + ":drafts.v1";
const LOCAL_MAX = 50;

export interface LocalDraft {
  /** The server's id once it has one; a device-made key before that. */
  key: string;
  draft_id: string | null;
  account_id: string;
  fields: DraftFields;
  /** The server revision this device last saw, for the next save. */
  revision: number | null;
  saved_at: string;
  server_saved_at: string | null;
}

export function loadLocalDrafts(userId: string, storage: Store = localStorage): Record<string, LocalDraft> {
  try {
    const raw = JSON.parse(storage.getItem(localKey(userId)) || "{}") as unknown;
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, LocalDraft>) : {};
  } catch { return {}; }
}

export function saveLocalDraft(userId: string, d: LocalDraft, storage: Store = localStorage): void {
  const all = loadLocalDrafts(userId, storage);
  all[d.key] = d;
  const keys = Object.keys(all).sort((x, y) => all[y]!.saved_at.localeCompare(all[x]!.saved_at));
  for (const k of keys.slice(LOCAL_MAX)) delete all[k];
  try { storage.setItem(localKey(userId), JSON.stringify(all)); } catch { /* private mode */ }
}

export function clearLocalDraft(userId: string, key: string, storage: Store = localStorage): void {
  const all = loadLocalDrafts(userId, storage);
  if (!(key in all)) return;
  delete all[key];
  try { storage.setItem(localKey(userId), JSON.stringify(all)); } catch { /* private mode */ }
}

/** A local copy that was never saved to the server, or edited since: what a reload must not lose. */
export function unsavedLocal(userId: string, storage: Store = localStorage): LocalDraft[] {
  return Object.values(loadLocalDrafts(userId, storage)).filter((d) => !d.server_saved_at || d.saved_at > d.server_saved_at).sort((a, b) => b.saved_at.localeCompare(a.saved_at));
}

export const newLocalKey = (now: () => Date = () => new Date()): string => "local:" + now().getTime().toString(36) + ":" + Math.random().toString(36).slice(2, 8);

/** The same words in both copies: nothing to choose between. */
export function sameFields(a: DraftFields, b: DraftFields): boolean {
  return JSON.stringify(canonicalFields(a)) === JSON.stringify(canonicalFields(b));
}
export function canonicalFields(f: DraftFields): DraftFields {
  return {
    thread_id: f.thread_id || null,
    to_addresses: [...f.to_addresses], cc_addresses: [...f.cc_addresses], bcc_addresses: [...f.bcc_addresses],
    subject: f.subject, body_text: f.body_text,
    attachment_refs: f.attachment_refs.map((r) => ({ storage_id: r.storage_id, filename: r.filename, size_bytes: r.size_bytes, sha256: r.sha256, mime_type: r.mime_type })),
    reply_headers: { in_reply_to: f.reply_headers.in_reply_to || null, references: [...f.reply_headers.references], thread_id: f.reply_headers.thread_id || null },
    signature_revision: f.signature_revision ?? null,
  };
}

/** The fields of a server row, as the composer edits them. */
export const fieldsOf = (d: DraftRow): DraftFields => canonicalFields({ thread_id: d.thread_id, to_addresses: d.to_addresses, cc_addresses: d.cc_addresses, bcc_addresses: d.bcc_addresses, subject: d.subject, body_text: d.body_text, attachment_refs: d.attachment_refs, reply_headers: d.reply_headers ?? { in_reply_to: null, references: [], thread_id: null }, signature_revision: d.signature_revision });

/**
 * The device copies the Drafts list still has to show beside the server's rows. A copy is the SAME draft, not a second one, when
 * the server lists its id (as a draft, or already sent) and either holds the same words or was saved later than the copy was
 * written (another device got there after it). Words the server does not have, edited here since the last save or never sent at
 * all, stay listed: nothing typed is ever hidden. The id decides, never the two clocks alone: a copy is written a moment AFTER
 * the save it follows, by this phone's clock, so by the clocks it always looked newer than the server's row and one draft was
 * listed twice (issue 103).
 */
export function deviceOnly(locals: readonly LocalDraft[], listed: readonly DraftRow[]): LocalDraft[] {
  return locals.filter((l) => {
    const id = l.draft_id ?? l.key;
    const d = listed.find((x) => x.id === id);
    return !(d && (d.saved_at >= l.saved_at || sameFields(fieldsOf(d), l.fields)));
  });
}

export const MAX_ATTACHMENTS_BYTES = 20 * 1024 * 1024;
export const attachmentsBytes = (refs: readonly AttachmentRef[]): number => refs.reduce((n, r) => n + r.size_bytes, 0);

/** SHA-256 of bytes as lowercase hex: the hash an attachment ref carries, computed here from the bytes that were uploaded. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const buf = new Uint8Array(bytes.byteLength);
  buf.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A review is good for five minutes (07.1). */
export function reviewExpired(expiresAt: string, now: Date): boolean {
  const e = Date.parse(expiresAt);
  return !Number.isFinite(e) || now.getTime() >= e;
}

/** The outcome word for a sent row. */
export function outcomeOf(d: Pick<DraftRow, "send_state" | "action_state" | "outbox_state">): "sent" | "failed" | "unknown" | "sending" | "draft" {
  if (d.send_state === "sent") return "sent";
  if (d.send_state === "unknown") return "unknown";
  if (d.send_state === "failed") return "failed";
  if (d.send_state === "sending") {
    if (d.outbox_state === "confirmed") return "sent";
    if (d.outbox_state === "outcome_unknown") return "unknown";
    if (d.outbox_state === "failed" || d.outbox_state === "cancelled") return "failed";
    return "sending";
  }
  return "draft";
}

/**
 * QUEUED (fine:85 "Queued, sent, failed with retry"; M096; Dave, 28 December 2026: "Queued on mail"). A message he approved that is waiting
 * in the send queue: the server's own outbox row is `queued` (held for its 30 seconds, or past them and not yet claimed by a worker). It is
 * read from the one queue there is, the server's; nothing here keeps a second one. Once a worker has it the word is Sending.
 */
export function isQueued(d: Pick<DraftRow, "send_state" | "action_state" | "outbox_state">): boolean {
  return outcomeOf(d) === "sending" && d.outbox_state === "queued";
}
