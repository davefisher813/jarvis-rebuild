// SYNC ONE MAILBOX INTO THE CACHE (docs/jarvis-unified, slice 05;
// IMPLEMENTATION-SPEC.md 08 E02, 11; Email v1 spec 2026-10-08 sections 8.1 and
// 8.3, AC39, AC40). The person pulls to refresh, or opens HAiGEN or Email, or asks for
// the next page, and the open app keeps a crawl moving while it is not done.
// While HAiGEN is closed a clock makes the same read for a mailbox nobody has
// read lately (GET, the project's own cron and nobody else: ../_mailClock.ts).
// The shapes of a person's request:
//
//   { email }                 sync: what this mailbox needs next (below).
//   { email, page }           the next page of the inbox, appended; the
//                             cursor and the freshness do not move.
//
// What { email } does, decided from the account's own sync facts (migration
// 0065, read through email_coverage_state):
//
//   - a mailbox whose 90-day window was listed and reconciled (verified, no
//     crawl open): a refresh from the cursor by Gmail's history, as before;
//     current again when the history was read to its end;
//   - otherwise (a first sync, or Gmail no longer holds the cursor): the
//     coverage crawl. Its start reads the mailbox's history clock FIRST and
//     keeps it as the checkpoint, then lists Inbox and Sent for the last 90
//     days a bounded number of pages per call, each page applied with its
//     progress in one transaction. While it runs the mailbox is catching_up
//     and its freshness does not move. When every label is listed, the
//     changes since the checkpoint are read from Gmail's history and applied,
//     and only then is the mailbox current (verified_through_at, the cursor,
//     last_sync_at). The answer says `coverage_complete` so the app knows to
//     call again.
//
// With migration 0065 not applied yet (the coverage functions answer 404), it
// does exactly what it did before: the first inbox page, or the history.
//
// Freshness advances only on a good, complete sync. A failure records its
// error and leaves the last good cache readable. Transport only: no
// extraction, no inference, no cards.
export const config = { runtime: "edge" };

import { isMailClock, runMailClock } from "../_mailClock";
import { authedUser, ensureAccount, failResponse, fail, fetchMetas, gmail, gmailFail, isEmail, json, mailboxToken, type MailboxAuth, readEnv, readBody, serviceRpc, serviceSelect, META_FIELDS, type EmailEnv, type Fail } from "../_email";

export const INBOX_PAGE = 30;
/** The declared coverage window (8.3): Inbox and Sent, the last 90 days. */
export const COVERAGE_LABELS = ["INBOX", "SENT"] as const;
export const COVERAGE_DAYS = 90;
/** Messages listed per crawl page; each one costs a metadata read. */
export const CRAWL_PAGE = 50;
/** Crawl pages one call may apply. */
export const CRAWL_MAX_PAGES = 5;
/** Messages one call may read, pages and changes together. Gmail gives one person 6,000 units a minute and a message read costs 20 (its quota page,
 *  read 25 December 2026; it was 5 of 15,000), so 300 reads is the whole minute. This leaves room for the mail he opens meanwhile. */
export const READS_PER_CALL = 250;
/** No new crawl page or reconciliation starts after this much of a call has gone (the edge function answers well inside 25 s). */
export const CRAWL_BUDGET_MS = 10_000;
/** Metadata reads in flight during a crawl: gentler than a refresh's six, because a crawl reads hundreds in a row. */
export const CRAWL_CONCURRENCY = 4;
/** History pages one call reads: the refresh as it always was, and the crawl's reconciliation per label. */
const HISTORY_PAGES = 20;
const RECONCILE_PAGES = 10;

interface Body extends Record<string, unknown> { email?: unknown; page?: unknown }

interface LabelProgress { next: string | null; done: boolean; listed: number }
interface Crawl { epoch: number; history_id: string; order: string[]; labels: Record<string, LabelProgress> }
interface Coverage { sync_state: string | null; sync_epoch: number; coverage_start: string | null; verified_through_at: string | null; last_sync_at: string | null; cursor: string | null; crawl: Crawl | null }

async function recordFailure(env: EmailEnv, userId: string, accountId: string, f: Fail): Promise<void> {
  await serviceRpc(env, "email_sync_failed", { p_owner: userId, p_account: accountId, p_error: f.safe_message, p_reauth: f.code === "PROVIDER_AUTH" });
}

async function listPage(token: string | MailboxAuth, pageToken?: string): Promise<{ ids: string[]; next?: string } | Fail> {
  const a = await gmail(token, `/messages?labelIds=INBOX&maxResults=${INBOX_PAGE}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, { safeRead: true });
  if (!a.ok) return gmailFail(a);
  const b = a.body as { messages?: { id: string }[]; nextPageToken?: string };
  return { ids: (b.messages ?? []).map((m) => m.id), ...(b.nextPageToken ? { next: b.nextPageToken } : {}) };
}

/** One crawl page of one label inside the window. The query is built from the stored window start, so a page token stays valid across calls. */
async function coveragePage(token: MailboxAuth, label: string, afterSec: number, pageToken: string | null): Promise<{ ids: string[]; next: string | null } | { fail: Fail; badToken: boolean }> {
  const a = await gmail(token, `/messages?labelIds=${label}&q=${encodeURIComponent(`after:${afterSec}`)}&maxResults=${CRAWL_PAGE}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, { safeRead: true });
  // Gmail refuses a page token it no longer takes with a 400; the crawl restarts rather than skip what that page held.
  if (!a.ok) return { fail: gmailFail(a), badToken: a.status === 400 && !!pageToken };
  const b = a.body as { messages?: { id: string }[]; nextPageToken?: string };
  return { ids: [...new Set((b.messages ?? []).map((m) => m.id))], next: b.nextPageToken ?? null };
}

/** A message the history touched: the first and the newest record that did. */
interface Touched { first: string; last: string }
type History = { kind: "expired" } | { kind: "fail"; fail: Fail } | { kind: "ok"; changed: Map<string, Touched>; removed: Set<string>; records: string[]; historyId?: string; truncated: boolean };

const isRecord = (s: string | null | undefined): s is string => !!s && /^\d{1,20}$/.test(s);
/** One touched message seen again. A record that cannot be read leaves both blank, so the message is always read and nothing moves past it. */
function touch(was: Touched | undefined, first: string, last: string = first): Touched {
  if (!was) return { first, last };
  if (![was.first, was.last, first, last].every(isRecord)) return { first: "", last: "" };
  return { first: BigInt(was.first) <= BigInt(first) ? was.first : first, last: BigInt(was.last) >= BigInt(last) ? was.last : last };
}

/** Gmail's history since a checkpoint for one label, bounded, oldest first as Gmail gives it. Cut off at the bound, the caller must not move its
 *  cursor past what was read (AC40): `records` says what that is. */
async function readHistory(tok: MailboxAuth, start: string, label: string, maxPages: number): Promise<History> {
  const changed = new Map<string, Touched>();
  const removed = new Set<string>();
  const records: string[] = [];
  let historyId: string | undefined;
  let pageToken: string | undefined;
  let truncated = false;
  for (let i = 0; i < maxPages; i++) {
    const a = await gmail(tok, `/history?startHistoryId=${encodeURIComponent(start)}&labelId=${label}&maxResults=500${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, { safeRead: true });
    if (a.status === 404) return { kind: "expired" };
    if (!a.ok) return { kind: "fail", fail: gmailFail(a) };
    const b = a.body as { history?: Array<{ id?: string; messagesAdded?: Array<{ message: { id: string } }>; messagesDeleted?: Array<{ message: { id: string } }>; labelsAdded?: Array<{ message: { id: string } }>; labelsRemoved?: Array<{ message: { id: string } }> }>; historyId?: string; nextPageToken?: string };
    for (const h of b.history ?? []) {
      records.push(h.id ?? "");
      for (const x of [...(h.messagesAdded ?? []), ...(h.labelsAdded ?? []), ...(h.labelsRemoved ?? [])]) changed.set(x.message.id, touch(changed.get(x.message.id), h.id ?? ""));
      for (const x of h.messagesDeleted ?? []) { removed.add(x.message.id); changed.delete(x.message.id); }
    }
    historyId = b.historyId ?? historyId;
    pageToken = b.nextPageToken;
    if (!pageToken) break;
    // The loop is bounded. If Gmail still has pages after the last one, what was read is applied but the cursor must NOT
    // move to the clock it answered with, or the changes in the unread pages would be skipped for good (Email spec AC40).
    if (i === maxPages - 1) truncated = true;
  }
  return { kind: "ok", changed, removed, records, ...(historyId ? { historyId } : {}), truncated };
}

/** The newest of these records, or null when there is none or one of them cannot be read. */
const newestRecord = (records: readonly string[]): string | null =>
  records.length > 0 && records.every(isRecord) ? records.reduce((a, b) => (BigInt(b) > BigInt(a) ? b : a)) : null;

/** HOW FAR THE HISTORY IS SETTLED (Dot's two cases, 26 December 2026): the newest record with nothing unread at or before it. Moving there after each
 *  part is what makes any backlog finish: a message that has left Gmail (a 404, which leaves nothing in the cache to remember it by) and a history
 *  longer than one call reads both count as done, and are not met again. Null: nothing is settled, or a record cannot be read, so nothing moves. */
function settledTo(records: readonly string[], changed: ReadonlyMap<string, Touched>, unread: readonly string[], horizon: string | null): string | null {
  if (!records.every(isRecord)) return null;
  const firsts = unread.map((id) => changed.get(id)!.first);
  if (!firsts.every(isRecord)) return null;
  const stop = firsts.length ? firsts.map(BigInt).reduce((a, b) => (b < a ? b : a)) : null;
  return newestRecord(records.filter((r) => (stop === null || BigInt(r) < stop) && (horizon === null || BigInt(r) <= BigInt(horizon))));
}

/** Ids asked for in one read of the cache. */
const HELD_CHUNK = 100;
const some = (ids: readonly string[]): string => `provider_id=in.(${encodeURIComponent(ids.map((id) => `"${id}"`).join(","))})`;

/** The history record each cached copy is as new as, for these ids; an id with no copy is absent. A copy marked removed counts. A copy kept before he last
 *  signed in to this mailbox has no stamp worth trusting: the account is its address, and the address may be another mailbox since (Dot, 26 December
 *  2026). Its stamp reads as null, so the message is read. Null: the cache could not be read. */
async function heldAt(env: EmailEnv, userId: string, accountId: string, signedIn: string | undefined, ids: readonly string[]): Promise<Map<string, string | null> | null> {
  const held = new Map<string, string | null>();
  for (let i = 0; i < ids.length; i += HELD_CHUNK) {
    const rows = await serviceSelect<{ provider_id: string; provider_revision: string | null; updated_at: string }>(env, "email_message",
      `owner_id=eq.${userId}&account_id=eq.${accountId}&${some(ids.slice(i, i + HELD_CHUNK))}&select=provider_id,provider_revision,updated_at`);
    if (!rows) return null;
    for (const r of rows) held.set(r.provider_id, signedIn && Date.parse(r.updated_at) > Date.parse(signedIn) ? r.provider_revision : null);
  }
  return held;
}

type Row = Awaited<ReturnType<typeof fetchMetas>>["rows"][number];
interface Changes { rows: Row[]; gone: string[]; failed: Fail | null; unread: string[] }

/** THE CHANGES, A BOUNDED NUMBER A CALL (26 December 2026). This read every changed message in one go or kept none of them. A mailbox with more than
 *  about 300 changes waiting can never do that inside Gmail's minute: it read 320, was refused, threw them away, and read the same 320 an hour
 *  later. So a message whose cached copy is already as new as its last change is not read at all, and one call reads so many and no more, oldest
 *  change first. Each copy is stamped with the change it was read for, or with Gmail's own stamp when that is later. `unread` is what is still to read. */
async function readChanged(env: EmailEnv, userId: string, accountId: string, signedIn: string | undefined, tok: MailboxAuth, changed: ReadonlyMap<string, Touched>, limit: number): Promise<Changes> {
  const at = (id: string): bigint => { const f = changed.get(id)!.first; return isRecord(f) ? BigInt(f) : 0n; };
  const ids = [...changed.keys()].sort((x, y) => (at(x) < at(y) ? -1 : at(x) > at(y) ? 1 : 0));
  // A small change is simply read. The cache is asked only when it can save something.
  const held = (ids.length > CRAWL_PAGE ? await heldAt(env, userId, accountId, signedIn, ids) : null) ?? new Map<string, string | null>();
  const todo = ids.filter((id) => {
    const have = held.get(id), last = changed.get(id)!.last;
    return !(isRecord(have) && isRecord(last) && BigInt(have) >= BigInt(last));
  });
  const metas = await fetchMetas(tok, todo.slice(0, Math.max(0, limit)));
  const rows = metas.rows.map((r) => {
    const last = changed.get(r.provider_id)!.last;
    return isRecord(last) && !(isRecord(r.history_id) && BigInt(r.history_id) >= BigInt(last)) ? { ...r, history_id: last } : r;
  });
  const done = new Set([...rows.map((r) => r.provider_id), ...metas.gone]);
  return { rows, gone: metas.gone, failed: metas.failed, unread: todo.filter((id) => !done.has(id)) };
}

/** A message Gmail no longer has, kept only as removed: no list, count or search reads it. */
const removedMark = (id: string, last: string): Row => ({
  provider_id: id, thread_id: id, internal_date: new Date(0).toISOString(), from_address: "", from_name: "", to_addresses: [], cc_addresses: [], subject: "", snippet: "",
  labels: [], attachments: [], history_id: last, rfc_message_id: null, list_id: null, list_unsubscribe: null, mime_type: null, content_class: null, auto_reply: false,
});

/** ONE CHANGE THAT COVERS MORE MESSAGES THAN A CALL READS (Dot's third case, 26 December 2026). The place to read from cannot move into the middle of one
 *  record, so the messages of that record already looked at have to be remembered one by one. A message that came back is: its copy carries the stamp.
 *  One that has left Gmail left nothing behind. It gets a removed mark with the same stamp, or its old copy, already marked removed, gets the stamp.
 *  Only for the record the place is stuck at, so an ordinary day writes none. */
async function writePart(env: EmailEnv, userId: string, accountId: string, signedIn: string | undefined, changed: ReadonlyMap<string, Touched>, part: Changes, removed: readonly string[]): Promise<{ error: unknown }> {
  const firsts = part.unread.map((id) => changed.get(id)!.first);
  let stuck: string[] = [];
  if (firsts.length && firsts.every(isRecord)) {
    const stop = firsts.map(BigInt).reduce((a, b) => (b < a ? b : a));
    stuck = part.gone.filter((id) => { const t = changed.get(id)!; return isRecord(t.first) && isRecord(t.last) && BigInt(t.first) >= stop; });
  }
  const held = stuck.length ? await heldAt(env, userId, accountId, signedIn, stuck) : null;
  const marks = held ? stuck.filter((id) => !held.has(id)).map((id) => removedMark(id, changed.get(id)!.last)) : [];
  // The marks go in and are marked removed in the same transaction: none of them is ever a message on a screen. (An old copy gets its stamp just after,
  // in a statement of its own. Cut off in between, that message is asked for once more.)
  const applied = await serviceRpc(env, "email_sync_apply", { p_owner: userId, p_account: accountId, p_messages: [...part.rows, ...marks], p_removed: [...removed, ...part.gone], p_cursor: null, p_advance: false });
  if (applied.error) return { error: applied.error };
  const byStamp = new Map<string, string[]>();
  for (const id of held ? stuck.filter((x) => held.has(x)) : []) { const last = changed.get(id)!.last; byStamp.set(last, [...(byStamp.get(last) ?? []), id]); }
  for (const [last, ids] of byStamp) for (let i = 0; i < ids.length; i += HELD_CHUNK)
    await patch(env, "email_message", `owner_id=eq.${userId}&account_id=eq.${accountId}&deleted_at=not.is.null&${some(ids.slice(i, i + HELD_CHUNK))}`, { provider_revision: last });
  return { error: null };
}

/** A service-role write of the rows a filter names, in one statement. True when at least one matched. */
async function patch(env: EmailEnv, table: string, where: string, set: Record<string, unknown>): Promise<boolean> {
  try {
    const r = await fetch(`${env.supaUrl}/rest/v1/${table}?${where}&select=id`, {
      method: "PATCH", headers: { apikey: env.service, Authorization: `Bearer ${env.service}`, "content-type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(set),
    });
    if (!r.ok) return false;
    const rows = (await r.json()) as unknown;
    return Array.isArray(rows) && rows.length > 0;
  } catch { return false; }
}

/** Where a read started from: the cursor or the open crawl, in which generation: when he last signed in to the mailbox, and the crawl's epoch (null before
 *  0065, which has none). Signing in again does not start a new epoch, so it takes both. */
type Place = ({ cursor: string } | { crawl: Crawl }) & { signedIn: string | undefined; epoch: number | null };
interface Now { cursor: string | null; state: string; connected_at: string; sync_state?: string | null; sync_epoch?: number; coverage_crawl?: Crawl | null }

const placeNow = async (env: EmailEnv, userId: string, accountId: string, epoch: number | null): Promise<Now | null> =>
  (await serviceSelect<Now>(env, "email_account", `id=eq.${accountId}&owner_id=eq.${userId}&select=cursor,state,connected_at${epoch === null ? "" : ",sync_state,sync_epoch,coverage_crawl"}`))?.[0] ?? null;

/** The mailbox is still connected, not paused and in the generation this read started in. */
const alive = (was: Place, now: Now | null): now is Now =>
  !!now && !!was.signedIn && now.state === "connected" && now.connected_at === was.signedIn && now.sync_state !== "paused" && (was.epoch === null || now.sync_epoch === was.epoch);

/** And exactly where this read started. */
function sameAs(was: Place, now: Now | null): boolean {
  if (!alive(was, now)) return false;
  return "crawl" in was ? now.coverage_crawl?.history_id === was.crawl.history_id : !now.coverage_crawl && now.cursor === was.cursor;
}

/** WHERE THE NEXT READ STARTS, after a part was written. It moves only while the mailbox is `alive`, and the statement that moves it asks the same again:
 *  paused, signed out, disconnected, signed in to again or started again meanwhile, the place is not this read's to move, either way.
 *  Forward to `to`, from exactly where this read started. Or BACK: when a newer read finished in the moment between this one's last look and its write,
 *  an older copy may have landed over a newer one. A whole read puts that right by itself, since it leaves the place where it started; a part does the
 *  same here, so the next read meets the change again. Freshness and state are never touched.
 *  NOT CLOSED HERE, and it takes a guard inside the database: that older copy can show until the next read, and it can stay until the message changes
 *  again if, in that same moment, the newer read finished and the mailbox also changed, or this function was stopped before the move. */
async function movePlace(env: EmailEnv, userId: string, accountId: string, was: Place, to: string | null): Promise<void> {
  if (!was.signedIn) return;
  const live = `id=eq.${accountId}&owner_id=eq.${userId}&state=eq.connected&connected_at=eq.${encodeURIComponent(was.signedIn)}${was.epoch === null ? "" : `&sync_state=neq.paused&sync_epoch=eq.${was.epoch}`}`;
  const crawlIs = (c: Crawl) => `coverage_crawl=eq.${encodeURIComponent(JSON.stringify(c))}`;
  const cursorIs = (c: string) => `cursor=eq.${encodeURIComponent(c)}${was.epoch === null ? "" : "&coverage_crawl=is.null"}`;
  if (to) {
    if ("crawl" in was ? await patch(env, "email_account", `${live}&${crawlIs(was.crawl)}`, { coverage_crawl: { ...was.crawl, history_id: to } })
      : await patch(env, "email_account", `${live}&${cursorIs(was.cursor)}`, { cursor: to })) return;
  }
  const back = to ?? ("crawl" in was ? was.crawl.history_id : was.cursor);
  if (!isRecord(back)) return;
  for (let i = 0; i < 3; i++) {
    const now = await placeNow(env, userId, accountId, was.epoch);
    if (!alive(was, now)) return;
    const crawl = now.coverage_crawl ?? null;
    const place = crawl ? crawl.history_id : now.cursor;
    if (!isRecord(place) || BigInt(place) <= BigInt(back)) return;
    if (crawl ? await patch(env, "email_account", `${live}&${crawlIs(crawl)}`, { coverage_crawl: { ...crawl, history_id: back } })
      : await patch(env, "email_account", `${live}&${cursorIs(place)}`, { cursor: back })) return;
  }
}

/** The coverage facts, or null when migration 0065 is not applied (the function is not there: PostgREST answers 404). */
async function coverageOf(env: EmailEnv, userId: string, accountId: string): Promise<Coverage | null | Fail> {
  const r = await serviceRpc(env, "email_coverage_state", { p_owner: userId, p_account: accountId });
  if (r.error) return (r.error as { status?: number }).status === 404 ? null : fail("UNAVAILABLE");
  const d = r.data as (Coverage & { error?: string }) | null;
  if (!d || d.error) return fail("UNAVAILABLE");
  return d;
}

export default async function handler(req: Request): Promise<Response> {
  if (isMailClock(req)) return runMailClock(req, (env, userId, email) => syncMailbox(env, userId, email, null, true));
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const env = readEnv();
  if (!env) return failResponse(fail("UNAVAILABLE"));
  const who = await authedUser(req, env);
  if ("code" in who) return failResponse(who);
  const body = await readBody<Body>(req);
  if (!body || !isEmail(body.email)) return failResponse(fail("INVALID_PAYLOAD"));
  const email = body.email.toLowerCase();
  const page = typeof body.page === "string" && body.page.length <= 512 ? body.page : null;
  return syncMailbox(env, who.id, email, page);
}

/** One mailbox, read once: the whole of what a request does after it has proved whose it is. The person's request and the clock both end here. */
export async function syncMailbox(env: EmailEnv, userId: string, email: string, page: string | null, clock = false): Promise<Response> {
  const account = await ensureAccount(env, userId, email);
  if ("code" in account) return failResponse(account);
  const tok = await mailboxToken(env, userId, email);
  if (!tok.ok) { await recordFailure(env, userId, account.id, tok.fail); return failResponse(tok.fail); }
  const failed = async (f: Fail): Promise<Response> => { await recordFailure(env, userId, account.id, f); return failResponse(f); };

  // THE CLOCK GIVES WAY (25 December 2026, Dot's finding in the Room). He can open HAiGEN while the clock is still reading, and the write takes
  // whatever comes last: an older read landing after his would put back a message he had just removed, until the next read. A mailbox he pauses
  // or disconnects meanwhile is not the clock's to write to either. So the clock looks once more right before it writes, and drops what it
  // read if anyone else got there first. Losing one turn costs nothing: the next one reads the same changes.
  const seen = account.cursor;
  const mine = async (): Promise<boolean> => {
    if (!clock) return true;
    const rows = await serviceSelect<{ state: string; sync_state: string | null; cursor: string | null }>(env, "email_account", `id=eq.${account.id}&owner_id=eq.${userId}&select=state,sync_state,cursor`);
    const now = rows?.[0];
    return !!now && now.state === "connected" && now.sync_state !== "paused" && now.cursor === seen;
  };
  const gaveWay = () => json({ ok: true, synced: 0, removed: 0, next_page: null, complete: false, resynced: false, gave_way: true });

  // The next page: appended, nothing else moves.
  if (page) {
    const listed = await listPage(tok, page);
    if ("code" in listed) return failed(listed);
    const metas = await fetchMetas(tok, listed.ids);
    if (metas.failed) return failed(metas.failed);
    const applied = await serviceRpc(env, "email_sync_apply", { p_owner: userId, p_account: account.id, p_messages: metas.rows, p_removed: metas.gone, p_cursor: null, p_advance: false });
    if (applied.error) return failed(fail("UNAVAILABLE"));
    return json({ ok: true, synced: metas.rows.length, removed: metas.gone.length, next_page: listed.next ?? null, complete: !listed.next, resynced: false });
  }

  const cov = await coverageOf(env, userId, account.id);
  if (cov !== null && "code" in cov) return failed(cov);
  const covered = cov !== null && !cov.crawl && !!cov.verified_through_at && !!cov.cursor;
  // Before 0065 the cursor alone decides, exactly as it always did; after it, only a mailbox whose window was verified refreshes.
  const cursor = cov === null ? account.cursor : covered ? cov.cursor : null;

  // A refresh from the cursor: what changed since, by Gmail's own history.
  let resynced = false;
  if (cursor) {
    const h = await readHistory(tok, cursor, "INBOX", HISTORY_PAGES);
    if (h.kind === "fail") return failed(h.fail);
    if (h.kind === "ok") {
      const metas = await readChanged(env, userId, account.id, account.connected_at, tok, h.changed, READS_PER_CALL);
      if (metas.failed && !canKeep(metas)) return failed(metas.failed);
      const all = !h.truncated && metas.unread.length === 0;
      // Cut off with nothing to say how far it got: the window is listed again from a fresh checkpoint rather than the same pages for ever.
      const lost = h.truncated && newestRecord(h.records) === null;
      if (!lost) {
        if (!(await mine())) return gaveWay();
        // A part is written only while the mailbox is where this read found it. Someone read it further, or he paused or left it: nothing is written.
        const was: Place = { cursor, signedIn: account.connected_at, epoch: cov === null ? null : cov.sync_epoch };
        if (!all && !sameAs(was, await placeNow(env, userId, account.id, was.epoch))) return gaveWay();
        const gone = [...h.removed, ...metas.gone];
        const applied = all
          ? await serviceRpc(env, "email_sync_apply", { p_owner: userId, p_account: account.id, p_messages: metas.rows, p_removed: gone, p_cursor: h.historyId ?? cursor, p_advance: true })
          : { data: null, ...(await writePart(env, userId, account.id, account.connected_at, h.changed, metas, [...h.removed])) };
        if (applied.error) return failed(fail("UNAVAILABLE"));
        // Not all of it: what was read is kept and the next call starts after it. The freshness stays where it was until the rest is in.
        if (!all) await movePlace(env, userId, account.id, was, settledTo(h.records, h.changed, metas.unread, null));
        const r = applied.data as { last_sync_at?: string } | null;
        const out = { ok: true, synced: metas.rows.length, removed: gone.length, next_page: null, complete: false, resynced: false, truncated: h.truncated, last_sync_at: r?.last_sync_at ?? cov?.last_sync_at ?? null, ...(metas.failed ? { rest: true } : {}) };
        if (cov === null) return json(out);
        // Current again only when the history was read to its end; cut off at the bound, it is catching up.
        const checked = await serviceRpc(env, "email_coverage_checked", { p_owner: userId, p_account: account.id, p_epoch: cov.sync_epoch, p_complete: all });
        const state = (checked.data as { state?: Coverage } | null)?.state;
        return json({ ...out, coverage_complete: !checked.error && all && state?.sync_state === "current", sync_state: state?.sync_state ?? cov.sync_state });
      }
    }
    resynced = true;
  }

  if (cov === null) {
    // Before 0065: the first page of the inbox, and a fresh cursor from the mailbox's own clock.
    const prof = await gmail(tok, "/profile", { safeRead: true });
    if (!prof.ok) return failed(gmailFail(prof));
    const historyId = (prof.body as { historyId?: string }).historyId ?? null;
    const listed = await listPage(tok);
    if ("code" in listed) return failed(listed);
    const metas = await fetchMetas(tok, listed.ids);
    if (metas.failed) return failed(metas.failed);
    if (!(await mine())) return gaveWay();
    const applied = await serviceRpc(env, "email_sync_apply", { p_owner: userId, p_account: account.id, p_messages: metas.rows, p_removed: metas.gone, p_cursor: historyId, p_advance: true });
    if (applied.error) return failed(fail("UNAVAILABLE"));
    const r = applied.data as { last_sync_at?: string } | null;
    return json({ ok: true, synced: metas.rows.length, removed: metas.gone.length, next_page: listed.next ?? null, complete: !listed.next, resynced, last_sync_at: r?.last_sync_at ?? null });
  }

  return crawl(env, userId, account.id, account.connected_at, tok, cov, resynced, failed, mine);
}

/** Gmail said "wait a minute" part way: what was read before that is worth keeping, and it is not a failure. Anything else it says still is. */
const canKeep = (m: { rows: unknown[]; gone: unknown[]; failed: Fail | null }): boolean => m.failed?.code === "RATE_LIMITED" && m.rows.length + m.gone.length > 0;

/** The crawl's start: the history checkpoint first (the mailbox's clock now), then catching_up with a fresh epoch. */
async function begin(env: EmailEnv, userId: string, accountId: string, tok: MailboxAuth): Promise<Coverage | Fail> {
  const prof = await gmail(tok, "/profile", { safeRead: true });
  if (!prof.ok) return gmailFail(prof);
  const historyId = (prof.body as { historyId?: string }).historyId;
  if (!historyId) return fail("UNAVAILABLE");
  const r = await serviceRpc(env, "email_coverage_begin", { p_owner: userId, p_account: accountId, p_history_id: historyId, p_labels: [...COVERAGE_LABELS], p_days: COVERAGE_DAYS });
  const d = r.data as (Coverage & { error?: string }) | null;
  if (r.error || !d || d.error || !d.crawl) return fail("UNAVAILABLE");
  return d;
}

async function crawl(env: EmailEnv, userId: string, accountId: string, signedIn: string | undefined, tok: MailboxAuth, start: Coverage, resyncedIn: boolean, failed: (f: Fail) => Promise<Response>, mine: () => Promise<boolean>): Promise<Response> {
  const started = Date.now();
  let st = start;
  let resynced = resyncedIn;
  let synced = 0;
  let removed = 0;
  let pages = 0;
  let reads = 0;
  // `rest`: Gmail has given this mailbox all it will this minute, so asking again right away brings nothing.
  const answer = (o: { coverage_complete: boolean; last_sync_at?: string | null; rest?: boolean }) =>
    json({ ok: true, synced, removed, next_page: null, complete: false, resynced, coverage_complete: o.coverage_complete, sync_state: o.coverage_complete ? "current" : "catching_up", last_sync_at: o.last_sync_at ?? st.last_sync_at ?? null, ...(o.rest ? { rest: true } : {}) });
  const resting = (f: Fail): boolean => f.code === "RATE_LIMITED" && pages > 0;

  if (!st.crawl) {
    const b = await begin(env, userId, accountId, tok);
    if ("code" in b) return failed(b);
    st = b;
  }

  // The pages: one label at a time, in the crawl's order, each page durable with its progress before the next is listed.
  while (pages < CRAWL_MAX_PAGES && Date.now() - started < CRAWL_BUDGET_MS) {
    const c = st.crawl!;
    const label = c.order.find((l) => c.labels[l] && !c.labels[l]!.done);
    if (!label) break;
    const lp = c.labels[label]!;
    const afterSec = Math.floor(Date.parse(st.coverage_start ?? "") / 1000);
    if (!Number.isFinite(afterSec)) return failed(fail("UNAVAILABLE"));
    const listed = await coveragePage(tok, label, afterSec, lp.next);
    if ("fail" in listed) {
      if (!listed.badToken) return resting(listed.fail) ? answer({ coverage_complete: false, rest: true }) : failed(listed.fail);
      const b = await begin(env, userId, accountId, tok);
      if ("code" in b) return failed(b);
      st = b;
      resynced = true;
      return answer({ coverage_complete: false });
    }
    // An interrupted page (a metadata read that failed) writes nothing: the crawl resumes from the same token next call.
    const metas = await fetchMetas(tok, listed.ids, CRAWL_CONCURRENCY);
    // Gmail's minute ran out after earlier pages of this call were kept: that is progress, not a failure.
    if (metas.failed) return resting(metas.failed) ? answer({ coverage_complete: false, rest: true }) : failed(metas.failed);
    reads += listed.ids.length;
    if (!(await mine())) return answer({ coverage_complete: false });
    const applied = await serviceRpc(env, "email_coverage_page", { p_owner: userId, p_account: accountId, p_epoch: c.epoch, p_label: label, p_page: lp.next, p_next: listed.next, p_messages: metas.rows, p_removed: metas.gone });
    const d = applied.data as { error?: string; upserted?: number; removed?: number; state?: Coverage } | null;
    if (applied.error || !d) return failed(fail("UNAVAILABLE"));
    // Another call moved the crawl on (or restarted it) first: this page was refused whole; the next call carries on from there.
    if (d.error === "STALE_PAGE") return answer({ coverage_complete: false });
    if (d.error || !d.state?.crawl) return failed(fail("UNAVAILABLE"));
    synced += d.upserted ?? 0;
    removed += d.removed ?? 0;
    st = d.state;
    pages++;
  }

  const c = st.crawl!;
  if (c.order.some((l) => c.labels[l] && !c.labels[l]!.done) || Date.now() - started >= CRAWL_BUDGET_MS) return answer({ coverage_complete: false });

  // Every label listed. Reconcile what changed since the checkpoint taken at the crawl's start, for each label, before
  // calling the mailbox current (8.3). The cursor it moves to is the EARLIEST clock the reads answered with, so nothing
  // between the two reads can be skipped.
  const changed = new Map<string, Touched>();
  const gone = new Set<string>();
  const records: string[] = [];
  let horizon: string | null = null;
  let truncated = false;
  let cursor: string | undefined;
  for (const label of c.order) {
    const h = await readHistory(tok, c.history_id, label, RECONCILE_PAGES);
    if (h.kind === "fail") return resting(h.fail) ? answer({ coverage_complete: false, rest: true }) : failed(h.fail);
    const reached = h.kind === "ok" && h.truncated ? newestRecord(h.records) : null;
    if (h.kind === "expired" || (h.truncated && reached === null)) {
      // The crawl outlived Gmail's history, or was cut off with nothing to say how far it got: a bounded full resync of the window, from a fresh checkpoint.
      const b = await begin(env, userId, accountId, tok);
      if ("code" in b) return failed(b);
      st = b;
      resynced = true;
      return answer({ coverage_complete: false });
    }
    if (reached !== null) { truncated = true; horizon = horizon === null || BigInt(reached) < BigInt(horizon) ? reached : horizon; }
    records.push(...h.records);
    for (const [id, t] of h.changed) changed.set(id, touch(changed.get(id), t.first, t.last));
    for (const id of h.removed) { gone.add(id); changed.delete(id); }
    if (!cursor) cursor = h.historyId;
  }
  const metas = await readChanged(env, userId, accountId, signedIn, tok, changed, READS_PER_CALL - reads);
  if (metas.failed && !canKeep(metas)) return resting(metas.failed) ? answer({ coverage_complete: false, rest: true }) : failed(metas.failed);
  if (!(await mine())) return answer({ coverage_complete: false });
  if (truncated || metas.unread.length > 0) {
    // Not all of it: what was read is kept, and the crawl's checkpoint moves up to it, so the next call reads on from there. The cursor and the freshness wait.
    // Written only while the mailbox is where this read found it.
    const was: Place = { crawl: c, signedIn, epoch: c.epoch };
    if (!sameAs(was, await placeNow(env, userId, accountId, was.epoch))) return answer({ coverage_complete: false });
    const left = [...gone, ...metas.gone];
    if (metas.rows.length + left.length > 0) {
      const part = await writePart(env, userId, accountId, signedIn, changed, metas, [...gone]);
      if (part.error) return failed(fail("UNAVAILABLE"));
      synced += metas.rows.length;
      removed += left.length;
    }
    await movePlace(env, userId, accountId, was, settledTo(records, changed, metas.unread, horizon));
    return answer({ coverage_complete: false, rest: !!metas.failed });
  }
  const done = await serviceRpc(env, "email_coverage_complete", { p_owner: userId, p_account: accountId, p_epoch: c.epoch, p_messages: metas.rows, p_removed: [...gone, ...metas.gone], p_cursor: cursor ?? c.history_id });
  const d = done.data as { error?: string; upserted?: number; removed?: number; last_sync_at?: string; state?: Coverage } | null;
  if (done.error || !d) return failed(fail("UNAVAILABLE"));
  if (d.error === "STALE_PAGE" || d.error === "NOT_LISTED") return answer({ coverage_complete: false });
  if (d.error) return failed(fail("UNAVAILABLE"));
  synced += d.upserted ?? 0;
  removed += d.removed ?? 0;
  if (d.state) st = d.state;
  return answer({ coverage_complete: true, last_sync_at: d.last_sync_at ?? null });
}

// The metadata fields a sync asks for, exported for the tests that pin them.
export { META_FIELDS };
