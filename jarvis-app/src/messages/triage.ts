import type { ThreadRow } from "../connections/google/map";
import { noDashes } from "../ai/suggestions";
import { lineCase } from "../shared/casing";
import type { ActProposal } from "./mailAct";
import { HOSTILE_CLAUSE, untrustedBlock } from "./untrusted";
import { evidenceIn, type Evidence } from "./evidence";
import { mailAccountKey, type MailScope } from "./mailIdentity";
import type { NotificationActionKind } from "./mailContracts";
import { NOTIFICATION_ACTION_KINDS, isNotificationKind, redactCodes } from "./notificationActions";

// Triage (email 1): one AI pass sorts the inbox into what needs Dave, what is
// worth knowing, and noise, with a one-line gist per thread so junk never has
// to be opened to be dismissed.
//
// Laws:
//   - The parser is tolerant but never inventive: an unparseable reply means
//     NO triage (the UI falls back to a plain list), not a fabricated one.
//   - A thread the model skipped lands in worth_knowing with its snippet as
//     the gist: visible and safe, never silently hidden in noise.
//   - Results are cached per thread keyed by its latest message id, so a
//     refresh costs nothing and only NEW mail is ever sent to the model.
//   - Only from/subject/snippet travel to the model here, never full bodies.

export type Bucket = "needs_you" | "worth_knowing" | "noise";
// "by" is the answer-by the SENDER stated, never one we invented: "today",
// "friday", "aug 14", or "" when nobody named a time. Fake urgency is the
// thing this feature exists to remove, so an absent deadline stays absent.
export interface Triage {
  bucket: Bucket;
  gist: string;
  by?: string;
  // The dated commitment the email states, UNRESOLVED. See mailAct.ts for why
  // it is validated at render time rather than here.
  act?: ActProposal;
  // UP-MIND-12 (2026-09-05): the sentence each claim came from. Verbatim or
  // absent, never a paraphrase: see evidence.ts. A claim with no evidence
  // still renders, hedged and without a chip.
  byEv?: Evidence;
  actEv?: Evidence;
  // 2026-09-29: what KIND of notification this is, when it clearly is one. A
  // kind and nothing else: never a link, never a code (the model is never
  // shown a code, see redactCodes below). It is a hint that a thread is worth
  // reading for its links; the action itself is built from the message in
  // code (notificationActions.ts). Optional and NOT a schema bump: an entry
  // cached before this field simply has no hint until a newer message
  // arrives, and the deterministic reader covers it meanwhile.
  action?: NotificationActionKind;
}
// An entry the model never actually answered (a batch that failed or timed
// out, or a thread it skipped) is filled from the snippet so it stays visible,
// and says so: `fallback`. It is NOT an AI result, so it must never be treated
// as one (never preselected for a bulk action, never counted as sorted), and
// it is retried a bounded number of times (`tries`) instead of being taken
// for answered forever, which is what the old fill did.
export type TriageMap = Record<string, Triage & { lastMsgId: string; fallback?: true; tries?: number }>;

/** True when the model really read this thread. */
export function isAnalysed(e: { fallback?: true } | undefined): boolean {
  return !!e && !e.fallback;
}

/** How many times a fallback entry is offered to the model again. */
export const FALLBACK_MAX_TRIES = 2;

// v2: the cached shape gained "by" (the sender's stated deadline). Entries
// written by v1 have no deadline and, because the delta only re-triages a
// thread when a NEW message arrives, they would never get one. Bumping the key
// forces one re-sort, after which deadlines appear on mail that is already in
// the inbox. Any schema change here MUST bump this.
// v3 (2026-08-25): the cached shape gained "act", and the gist rules changed
// from a sentence to a fragment. Both are invisible without a bump, because
// the delta only re-triages a thread when a NEW message arrives: every email
// already in the inbox would keep its old long gist and its missing action
// forever. One re-sort buys both.
// v4 (2026-09-05, UP-MIND-12): the cached shape gained the evidence
// triples. Same reason as v2 and v3: the delta only re-triages a thread
// when a NEW message arrives, so every email already in the inbox would
// keep an entry with no span and never get a chip. One re-sort buys them.
// v5 (2026-09-29): the cache is scoped by owner and account (a map of maps),
// and an entry can be a `fallback`. The unscoped v4 map cannot be attributed to
// an owner or an account, so it is not migrated: one re-sort per account, once.
const CACHE_KEY = "jarvis.mail.triage.v5";
const LEGACY_KEY = "jarvis.mail.triage.v4";
const CACHE_CAP = 300;
// A FRAGMENT, NOT A PARAGRAPH (Dave 2026-08-25: "The subtext on email
// previews feels a little lengthy. It should be right to the point").
//
// This was 140, which is a tweet, and the model filled it: his screenshot
// read "Northside Clinic reminds Dave of video..." under a card
// whose title already said Northside Clinic. Six words is the
// ask; 64 characters is the wall behind it, so a model that ignores the
// instruction still cannot produce a second line.
const GIST_MAX = 64;

export const TRIAGE_PROMPT = `You triage an inbox for a busy person with ADHD. For each thread decide:

- "needs_you": the user must act, reply, decide, pay, sign, confirm, or a deadline is coming. A real person waiting on them is needs_you.
- "worth_knowing": real information, no action required (receipts for things already handled, status updates, genuine announcements).
- "noise": promotions, marketing, social-network notifications, newsletters, automated mail nobody replies to.

Also write "gist": a FRAGMENT, at most 6 words. Not a sentence. The card already shows who it is from, so never name the sender, and never write "Dave", "the user", "you", or "they". Start with the thing itself. Keep numbers, amounts, dates and times; drop everything else.
Good: "Video appt Thu 2 PM" / "Invoice $2,400, signature needed" / "Package arriving Wednesday" / "Renews Sept 1, $74.99"
Bad: "Northside Clinic reminds Sam of video appointment" / "They are asking you to confirm your appointment"

Also write "by": the answer-by the SENDER actually stated, copied in their words and under 20 characters ("today", "Friday", "Aug 14", "end of month"). If the sender did not name a time, use "". NEVER invent a deadline and never guess one from tone.

Also write "bySpan": the WHOLE sentence the deadline came from, copied character for character out of the text you were given. If you cannot copy it exactly, use "". A sentence you rewrote is worse than none.

Also write "act" WHEN AND ONLY WHEN the email states a dated commitment this person now has. This becomes a one-tap button, so every field must be COPIED from the email, never inferred:
- "kind": one of appointment, meeting, call, flight, reservation, class, bill, invoice, payment, renewal, subscription, delivery, package, order. Anything else: leave "act" out entirely.
- "title": what it is, 6 words max, no sender name.
- "date": the exact calendar date as YYYY-MM-DD. If the email says a weekday with no date, work it out ONLY when the year and month are unambiguous; otherwise leave "act" out.
- "start": 24-hour "HH:MM", ONLY when the email states a start time. Omit it rather than guess. An appointment with no stated time is still worth an "act" without a start.
- "durationMin": only if stated.
- "amount": a plain number, only for bills, only when the email states the total.
- "span": the sentence in the email that states this commitment, copied character for character. Use "" if you cannot copy it exactly.
Leave "act" out for anything speculative, for marketing with a deadline, and for anything already in the past.

Also write "action" ONLY when the message is clearly one of these automated notices, and otherwise leave it out: grant_access (someone asks for access to a file), open_share (a file was shared with you), accept_invite (a calendar invitation), sign (a document to sign), track (a parcel), add_travel (a flight or hotel booking), fill_form (a form to fill out), fix_payment (a failed payment), copy_code (a one-time verification code), unsubscribe (a newsletter). It is a kind only: never write a link, an address or a code.

Reply with ONLY a JSON array, one object per thread: [{"id":"...","bucket":"needs_you|worth_knowing|noise","gist":"...","by":"...","act":{...},"action":"..."}]

${HOSTILE_CLAUSE}

THREADS:
`;

// Structured-output schema (item 12). The tool input must be an object, so
// the array rides under "threads"; parseTriage already hunts for the first
// "[" and last "]" in the reply, which lands exactly on that array, so the
// tolerant parser keeps working unchanged on the guaranteed shape.
export const TRIAGE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    threads: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          bucket: { type: "string", enum: ["needs_you", "worth_knowing", "noise"] },
          gist: { type: "string", description: "a fragment, at most 6 words, no sender name, no 'you'" },
          by: { type: "string", description: "sender's stated deadline in their words, or empty" },
          action: { type: "string", enum: NOTIFICATION_ACTION_KINDS, description: "the kind of automated notice this is, only when it clearly is one; a kind only, never a link or a code" },
          bySpan: { type: "string", description: "the sender's whole sentence stating that deadline, copied exactly from the text, or empty" },
          act: {
            type: "object",
            description: "a dated commitment stated in the email, every field copied not inferred; omit entirely when there is none",
            properties: {
              kind: { type: "string", description: "appointment|meeting|call|flight|reservation|class|bill|invoice|payment|renewal|subscription|delivery|package|order" },
              title: { type: "string", description: "what it is, 6 words max, no sender name" },
              date: { type: "string", description: "YYYY-MM-DD, copied or unambiguously resolved" },
              start: { type: "string", description: "HH:MM 24-hour, only when the email states a time" },
              durationMin: { type: "number", description: "only if stated" },
              amount: { type: "number", description: "bills only, the stated total" },
              span: { type: "string", description: "the sentence in the email that states this commitment, copied exactly, or empty" },
            },
            required: ["kind", "title", "date"],
          },
        },
        required: ["id", "bucket", "gist", "by"],
      },
    },
  },
  required: ["threads"],
};

// UP-MIND-06 (2026-09-05): from, subject and snippet are all written by
// whoever sent the mail, so the whole listing goes inside the untrusted
// fence and the prompt above says what the fence means. The ids are ours
// and parseTriage drops any the model returns that we did not send, so a
// forged id inside the fence buys nothing.
export function buildTriageInput(rows: ThreadRow[]): string {
  return TRIAGE_PROMPT + untrustedBlock(JSON.stringify(
    // A one-time code is a secret that arrives in the subject or the first
    // words: it is blanked before anything is sent (2026-09-29).
    rows.map((r) => ({ id: r.id, from: r.from, subject: redactCodes(r.subject), snippet: redactCodes(r.snippet.slice(0, 200)) })),
  ));
}

// Tolerant parse: fences and prose stripped, unknown ids dropped, bad buckets
// coerced to worth_knowing (the honest middle, visible, unalarming). Returns
// null when there is nothing usable.
export function parseTriage(raw: string, rows: ThreadRow[]): TriageMap | null {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const out: TriageMap = {};
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) continue;
    const { id, bucket, gist, by, act, bySpan, action } = item as { id?: unknown; bucket?: unknown; gist?: unknown; by?: unknown; act?: unknown; bySpan?: unknown; action?: unknown };
    if (typeof id !== "string") continue;
    const row = byId.get(id);
    if (!row) continue;
    const b: Bucket = bucket === "needs_you" || bucket === "noise" ? bucket : "worth_knowing";
    const g = noDashes(redactCodes(typeof gist === "string" && gist.trim() ? gist.trim().slice(0, GIST_MAX) : row.snippet.slice(0, GIST_MAX)));
    const d = typeof by === "string" ? by.trim().slice(0, 20) : "";
    // Stored RAW, resolved later. readAct needs to know what day it is, and
    // this cache outlives the day it was written: an appointment validated as
    // "next Tuesday" at parse time would still claim to be next Tuesday a
    // fortnight later. Resolving at render means a stale action expires by
    // itself rather than lying quietly.
    const a = act && typeof act === "object" && !Array.isArray(act) ? (act as ActProposal) : undefined;
    // UP-MIND-12 (2026-09-05): the model was shown a 200-character snippet
    // and nothing more, so a span is only kept when it is verbatim inside
    // THAT snippet. Most spans will be absent here and get anchored later
    // against the full body (evidence.ts anchorClaims); a claim with no
    // evidence renders hedged, which is the point of the two states.
    const msgs = [{ id: row.lastMsgId, body: row.snippet }];
    const byEv = typeof bySpan === "string" ? evidenceIn(bySpan, msgs) : null;
    const actSpan = a && typeof (a as { span?: unknown }).span === "string" ? (a as { span?: string }).span! : "";
    const actEv = actSpan ? evidenceIn(actSpan, msgs) : null;
    out[id] = {
      bucket: b, gist: g, lastMsgId: row.lastMsgId,
      ...(d ? { by: d } : {}), ...(a ? { act: a } : {}),
      ...(byEv ? { byEv } : {}), ...(actEv ? { actEv } : {}),
      // Validated against the list: anything else the model wrote is dropped.
      ...(isNotificationKind(action) ? { action } : {}),
    };
  }
  return Object.keys(out).length ? out : null;
}

// A BLANK EMAIL FROM YOURSELF NEVER NEEDS YOU (2026-08-22, from Dave's
// screenshot: "David Fisher emailed with no subject or content" ranked under
// Needs You). The model, given nothing, wrote a gist about the nothing and
// called it urgent. Deterministic guard, applied after triage: your own
// address plus an empty subject plus an empty snippet is a stray tap on
// Send, not a task. It stays visible in Worth Knowing, because deciding a
// user's own mail is garbage is not this app's call to make.
export function selfBlankGuard(map: TriageMap, rows: ThreadRow[], myEmails: string[]): TriageMap {
  const mine = new Set(myEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));
  if (mine.size === 0) return map;
  const out = { ...map };
  for (const r of rows) {
    if (!mine.has(r.fromEmail.trim().toLowerCase())) continue;
    if (r.subject.trim() !== "" || r.snippet.trim() !== "") continue;
    const cur = out[r.id];
    if (!cur || cur.bucket !== "needs_you") continue;
    out[r.id] = { ...cur, bucket: "worth_knowing", gist: "A blank note from you" };
  }
  return out;
}

// TRIAGE NEVER LEARNS WHO MATTERS (S2-6, 2026-09-04). The model sees only
// id/from/subject/a 200-char snippet -- nothing about who this sender IS to
// the user -- so a sister's routine check-in scores exactly like a
// stranger's cold email. This is a deterministic pass, no AI tokens, works
// with AI off, and cannot be steered by anything the email itself says: the
// match is decided purely against the user's own People list, never the
// message. It only ever promotes OUT of noise, never all the way to
// needs_you -- knowing a sender is a weaker, ambient signal than VIP's
// explicit, opted-in, capped "always needs a reply" (vip.ts); it earns them
// visibility, not top billing.
export interface KnownSender { email?: string; relationship?: string }

export function knownSenderEmails(people: KnownSender[]): Set<string> {
  const out = new Set<string>();
  for (const p of people) {
    const email = p.email?.trim().toLowerCase();
    if (email && p.relationship?.trim()) out.add(email);
  }
  return out;
}

export function applyKnownPeople<T extends { id: string; fromEmail: string }>(
  map: TriageMap,
  rows: T[],
  known: Set<string>,
): TriageMap {
  if (known.size === 0) return map;
  const out = { ...map };
  for (const r of rows) {
    if (!known.has(r.fromEmail.toLowerCase())) continue;
    const cur = out[r.id];
    if (cur && cur.bucket === "noise") out[r.id] = { ...cur, bucket: "worth_knowing" };
  }
  return out;
}

// A skipped thread is surfaced, not hidden: worth_knowing with its snippet,
// flagged `fallback` so it never passes for something the model decided.
export function fillSkipped(map: TriageMap, rows: ThreadRow[]): TriageMap {
  const out = { ...map };
  for (const r of rows) {
    const cur = out[r.id];
    // A real answer for THIS content is never overwritten by a fill.
    if (cur && cur.lastMsgId === r.lastMsgId && !cur.fallback) continue;
    const priorTries = cur && cur.lastMsgId === r.lastMsgId ? cur.tries ?? 1 : 0;
    out[r.id] = { bucket: "worth_knowing", gist: redactCodes(r.snippet.slice(0, GIST_MAX)), lastMsgId: r.lastMsgId, fallback: true, tries: priorTries + 1 };
  }
  return out;
}

// Threads with no cache entry, or with a NEW latest message (someone wrote
// again, whatever it was before, it may need Dave now).
//
// A `fallback` entry is only offered again when the caller says a retry is
// due (its cooldown has passed, or the person tapped Try Again), and only
// while it has tries left, so a thread the model keeps skipping is not paid
// for on every visit.
export function triageDelta(rows: ThreadRow[], cache: TriageMap, opts: { retryFallback?: boolean } = {}): ThreadRow[] {
  return rows.filter((r) => {
    const e = cache[r.id];
    if (!e || e.lastMsgId !== r.lastMsgId) return true;
    return !!(opts.retryFallback && e.fallback && (e.tries ?? 1) < FALLBACK_MAX_TRIES);
  });
}

// Stored evidence is read back with the same suspicion as everything else in
// this cache: a triple missing a field is dropped, not repaired.
function readEv(v: unknown): Evidence | null {
  if (typeof v !== "object" || v === null) return null;
  const { sourceMsgId, span, confidence } = v as { sourceMsgId?: unknown; span?: unknown; confidence?: unknown };
  if (typeof sourceMsgId !== "string" || !sourceMsgId) return null;
  if (typeof span !== "string" || !span.trim()) return null;
  return { sourceMsgId, span, confidence: confidence === "low" ? "low" : "high" };
}

function readEntries(raw: unknown): TriageMap {
  const out: TriageMap = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v !== "object" || v === null) continue;
    const { bucket, gist, lastMsgId, by, act, byEv, actEv, fallback, tries, action } = v as { bucket?: unknown; gist?: unknown; lastMsgId?: unknown; by?: unknown; act?: unknown; byEv?: unknown; actEv?: unknown; fallback?: unknown; tries?: unknown; action?: unknown };
    if ((bucket === "needs_you" || bucket === "worth_knowing" || bucket === "noise")
      && typeof gist === "string" && typeof lastMsgId === "string") {
      // Carried through unread. Dropping it here would mean the button
      // appears once, on the pass that triaged the thread, and never again.
      const a = act && typeof act === "object" && !Array.isArray(act) ? (act as ActProposal) : undefined;
      out[id] = {
        bucket, gist, lastMsgId,
        ...(typeof by === "string" && by ? { by } : {}), ...(a ? { act: a } : {}),
        ...(readEv(byEv) ? { byEv: readEv(byEv)! } : {}), ...(readEv(actEv) ? { actEv: readEv(actEv)! } : {}),
        ...(isNotificationKind(action) ? { action } : {}),
        ...(fallback === true ? { fallback: true as const } : {}),
        ...(typeof tries === "number" && tries > 0 ? { tries: Math.floor(tries) } : {}),
      };
    }
  }
  return out;
}

interface AccountTriage { entries: TriageMap; retryAfter?: number }
type AllTriage = Record<string, AccountTriage>;

// The fallback memory, for the same reason as the mail cache: a phone that
// refuses the write must not cost a re-sort on remount. Held only while the
// durable write is failing, so it never shadows what storage holds.
const triageMemory = new WeakMap<object, string>();

function readAll(storage: Pick<Storage, "getItem">): AllTriage {
  try {
    const raw = triageMemory.get(storage) ?? storage.getItem(CACHE_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as { v?: unknown; accounts?: unknown } | null;
    if (!p || p.v !== 5 || typeof p.accounts !== "object" || p.accounts === null || Array.isArray(p.accounts)) return {};
    const out: AllTriage = {};
    for (const [k, v] of Object.entries(p.accounts as Record<string, unknown>)) {
      const acc = v as { entries?: unknown; retryAfter?: unknown } | null;
      if (!acc || typeof acc !== "object") continue; // one bad account never takes the rest
      out[k] = { entries: readEntries(acc.entries), ...(typeof acc.retryAfter === "number" ? { retryAfter: acc.retryAfter } : {}) };
    }
    return out;
  } catch {
    return {};
  }
}

function writeAll(storage: Pick<Storage, "setItem">, all: AllTriage): void {
  const text = JSON.stringify({ v: 5, accounts: all });
  try {
    storage.setItem(CACHE_KEY, text);
    triageMemory.delete(storage);
  } catch {
    // Storage full or unavailable: memory has it, and worst case triage re-runs next launch.
    triageMemory.set(storage, text);
  }
}

/** One account's triage. */
export function loadTriageFor(scope: MailScope, storage: Pick<Storage, "getItem"> = localStorage): TriageMap {
  return readAll(storage)[mailAccountKey(scope)]?.entries ?? {};
}

// Insertion order is preserved by JSON.stringify/parse, so trimming the front
// drops the oldest entries first.
export function saveTriageFor(scope: MailScope, map: TriageMap, storage: Pick<Storage, "getItem" | "setItem"> = localStorage): void {
  const all = readAll(storage);
  const k = mailAccountKey(scope);
  const ids = Object.keys(map);
  const keep = ids.length > CACHE_CAP ? ids.slice(ids.length - CACHE_CAP) : ids;
  const entries: TriageMap = {};
  for (const id of keep) entries[id] = map[id]!;
  all[k] = { entries, ...(all[k]?.retryAfter !== undefined ? { retryAfter: all[k]!.retryAfter } : {}) };
  writeAll(storage, all);
}

/** When an account's failed analysis may be offered again. 0 means now. */
export function triageRetryAfter(scope: MailScope, storage: Pick<Storage, "getItem"> = localStorage): number {
  return readAll(storage)[mailAccountKey(scope)]?.retryAfter ?? 0;
}

export function setTriageRetryAfter(scope: MailScope, at: number | null, storage: Pick<Storage, "getItem" | "setItem"> = localStorage): void {
  const all = readAll(storage);
  const k = mailAccountKey(scope);
  const cur = all[k] ?? { entries: {} };
  all[k] = at === null ? { entries: cur.entries } : { entries: cur.entries, retryAfter: at };
  writeAll(storage, all);
}

/**
 * The view every screen wants: one map keyed by thread id across the accounts
 * on screen, each row looked up in ITS OWN account's cache. The store is
 * scoped; the view is flat only because every screen indexes it by thread id.
 * Two accounts sharing a thread id would collide in the view (never in the
 * store), which real Gmail ids do not do.
 */
export function loadTriageView(userId: string, accounts: readonly string[], storage: Pick<Storage, "getItem"> = localStorage): TriageMap {
  const all = readAll(storage);
  const out: TriageMap = {};
  for (const account of accounts) Object.assign(out, all[mailAccountKey({ userId, account })]?.entries ?? {});
  return out;
}

/** Writes a flat view back, split by the account each row belongs to. Entries
 *  for threads not in `rows` are left as they were. */
export function saveTriageView(userId: string, rows: readonly (ThreadRow & { account?: string })[], view: TriageMap, storage: Pick<Storage, "getItem" | "setItem"> = localStorage): void {
  const byAccount = new Map<string, TriageMap>();
  for (const r of rows) {
    if (!r.account || !view[r.id]) continue;
    const m = byAccount.get(r.account) ?? {};
    m[r.id] = view[r.id]!;
    byAccount.set(r.account, m);
  }
  for (const [account, slice] of byAccount) {
    const scope = { userId, account };
    saveTriageFor(scope, { ...loadTriageFor(scope, storage), ...slice }, storage);
  }
}

/** Removes the pre-scoping cache. Safe to call every time. */
export function dropLegacyTriage(storage: Pick<Storage, "removeItem"> = localStorage): void {
  try { storage.removeItem(LEGACY_KEY); } catch { /* private mode */ }
}

// --- Presentation helpers ---

export function splitByBucket(rows: ThreadRow[], map: TriageMap): {
  needsYou: ThreadRow[]; worthKnowing: ThreadRow[]; noise: ThreadRow[];
} {
  const needsYou: ThreadRow[] = [];
  const worthKnowing: ThreadRow[] = [];
  const noise: ThreadRow[] = [];
  for (const r of rows) {
    const b = map[r.id]?.bucket ?? "worth_knowing";
    (b === "needs_you" ? needsYou : b === "noise" ? noise : worthKnowing).push(r);
  }
  return { needsYou, worthKnowing, noise };
}

// The headline the tab lives by: the count that matters, never unread totals.
export function headline(needsYou: number, total: number): string {
  if (total === 0) return "Inbox Is Quiet";
  if (needsYou === 0) return "Nothing Needs You";
  return lineCase(needsYou === 1 ? "1 needs you · Rest handled" : needsYou + " need you · Rest handled");
}

// "DoorDash, LinkedIn +3 more", enough to trust Archive All without opening.
export function noiseLine(noise: ThreadRow[]): string {
  const names = [...new Set(noise.map((r) => r.from))];
  const shown = names.slice(0, 3).join(", ");
  const extra = names.length - 3;
  return extra > 0 ? shown + " +" + extra + " more" : shown;
}

// Ranking for the answer-by the sender stated. Lower sorts first. Anything we
// cannot read stays in the middle: an unparsed phrase must never jump the
// queue, and "no rush" must never outrank a real date.
//
// EMAIL-F-11 (2026-09-05): three ways this invented urgency, all verified by
// running. "aug 14" read at 2pm on Aug 13 ranked 0 (Today) because the parsed
// date is local midnight and `now` is mid-day, so a 10-hour gap rounded to
// zero; the rail went hot and the Today card made a task due today. "once
// you know" ranked 0 because the keyword alternation had no word boundaries
// and matched the "now" inside "know". "month end" ranked as Monday because
// the weekday test was a three-letter prefix. Calendar days are compared as
// calendar days, every keyword is a whole word, and a weekday is a weekday
// word at the start of the phrase.
const WEEKDAY = /^(sun|mon|tue|wed|thu|fri|sat)(day|sday|nesday|rsday|urday|s|es|rs)?\b/;
const WEEKDAY_INDEX: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const startOfDay = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
export function byRank(by: string | undefined, now = new Date()): number {
  const t = (by || "").trim().toLowerCase();
  if (!t) return 500;
  if (/\b(no rush|whenever|any ?time|when you can)\b/.test(t)) return 900;
  if (/\b(asap|urgent|now|today|end of day|eod)\b/.test(t)) return 0;
  if (/\btomorrow\b/.test(t)) return 1;
  const wd = WEEKDAY.exec(t);
  if (wd) {
    const day = WEEKDAY_INDEX[wd[1]!]!;
    const delta = (day - now.getDay() + 7) % 7;
    return delta === 0 ? 7 : delta; // "friday" said ON friday means next friday
  }
  if (/\b(this week|end of week)\b/.test(t)) return 5;
  if (/\bnext week\b/.test(t)) return 10;
  if (/\b(this month|end of month)\b/.test(t)) return 20;
  // Without a day number, Date can discard every word and return January 1
  // of the appended year. An unplaced phrase must stay unplaced even then.
  if (!/\b\d{1,2}\b/.test(t)) return 500;
  // Words with no day in them ("sometime soon") and a year behind them parse as January 1, so on New Year's Day they all read as due today (1 January 2027).
  const d = new Date(t + " " + now.getFullYear());
  if (/\d|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(t) && !isNaN(d.getTime())) {
    // Whole local days between the two dates, so "aug 14" is one day away
    // all of Aug 13, morning and afternoon alike.
    const days = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
    if (days >= -1 && days < 365) return Math.max(0, days);
  }
  return 500;
}

// Needs You in the order the SENDERS need it, not the order it arrived.
// Equal deadlines fall back to newest first, which is the old behaviour.
export function sortByDeadline(rows: ThreadRow[], map: TriageMap, now = new Date()): ThreadRow[] {
  return [...rows].sort((a, b) => {
    const ra = byRank(map[a.id]?.by, now);
    const rb = byRank(map[b.id]?.by, now);
    return ra !== rb ? ra - rb : b.dateMs - a.dateMs;
  });
}

// EMAIL-F-29 (2026-09-05): todayEmailLine and needsYouCount were written for
// a Today mail line that shipped as MailNotices instead, which counts and
// phrases its own rows. Neither had a caller outside relief2.test.ts.
