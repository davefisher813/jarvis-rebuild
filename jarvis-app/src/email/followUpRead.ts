// THE RECHECK BEFORE A FOLLOW-UP IS SAID (10/10 item 13: "Recheck immediately before prompting"). email/followUp.ts decides the line;
// this reads what it decides from, at the moment the line is about to be drawn: the mailboxes and how lately each was read, the newest
// message in each watched thread, and the opening words of one that might be an answer. A mailbox a due follow-up depends on that has
// gone stale is really read (`recheckStale`) and the line decided again; until that read is back the line says it cannot verify, so a
// follow-up is only ever said over mail that was just checked, and nothing waits on a read that hangs. Only threads he approved tracking are read, in the mailboxes he connected. Every read can fail, and a
// failed read leaves "cannot verify", never "nobody replied".
import type { RpcClient } from "../substrate/commands/errors";
import type { WaitingItem } from "../substrate/waiting/types";
import { listAccounts, syncAccount } from "./emailClient";
import { threadMessages, threadsLatest } from "./waiting";
import { coverageOf, promptFor, type Latest, type Mailbox, type Prompt } from "./followUp";

export interface WatchDeps {
  /** His sign-in, for a real read of a stale mailbox. Absent: no read is tried and a stale mailbox stays stale. */
  token?: () => Promise<string | null>;
  /** The saved addresses of a contact a record names. */
  addressesOf?: (contactId: string) => readonly string[];
  now?: () => number;
}

// A mailbox is really read at most once in ten minutes for this, however often the page redraws.
const tried = new Map<string, number>();
const AGAIN_MS = 10 * 60_000;
/** For tests. */
export function forgetRechecks(): void { tried.clear(); }

const boxFor = (boxes: readonly Mailbox[], w: WaitingItem): Mailbox | null => boxes.find((b) => b.address === w.data.account) ?? (boxes.length === 1 ? boxes[0]! : null);
async function mailboxes(client: RpcClient): Promise<Mailbox[] | null> {
  const r = await listAccounts(client).catch(() => null);
  return r && r.ok ? (r.value as unknown as Mailbox[]) : null;
}

/** Really read each connected mailbox a DUE follow-up depends on that was not read lately. True when one was read, so the caller decides
 *  its lines again. It never throws and sets no time limit of its own: the caller has already drawn what was known. */
export async function recheckStale(client: RpcClient | null, waiting: readonly WaitingItem[], today: string, deps: WatchDeps = {}): Promise<boolean> {
  if (!client || !deps.token) return false;
  const now = deps.now ?? Date.now;
  const due = waiting.filter((w) => w.data.status === "open" && !!w.data.threadId && !!w.data.followUpOn && w.data.followUpOn <= today);
  if (due.length === 0) return false;
  const boxes = await mailboxes(client);
  if (!boxes) return false;
  const stale = new Set<string>();
  for (const w of due) {
    const b = boxFor(boxes, w);
    if (b && b.state === "connected" && !coverageOf(b, now()).fresh && now() - (tried.get(b.address) ?? 0) > AGAIN_MS) stale.add(b.address);
  }
  if (stale.size === 0) return false;
  const token = await deps.token().catch(() => null);
  if (!token) return false;
  for (const a of stale) tried.set(a, now());
  const read = await Promise.all([...stale].map((a) => syncAccount(token, a).then((r) => r.ok, () => false)));
  return read.some(Boolean);
}

/** The one line for each open record, by record id, from what is known right now. With no account to ask (signed out, offline) nothing
 *  about replies is known, and a due follow-up on a tracked thread says so. */
export async function watchWaiting(client: RpcClient | null, waiting: readonly WaitingItem[], today: string, deps: WatchDeps = {}): Promise<Record<string, Prompt>> {
  const now = deps.now ?? Date.now;
  const open = waiting.filter((w) => w.data.status === "open");
  const threaded = open.filter((w) => !!w.data.threadId);
  let boxes: Mailbox[] = client && threaded.length > 0 ? (await mailboxes(client)) ?? [] : [];
  const own = boxes.map((b) => b.address);
  let latest: Record<string, Latest> = {};
  if (client && threaded.length > 0) {
    const r = await threadsLatest(client, [...new Set(threaded.map((w) => w.data.threadId!))]).catch(() => null);
    // The newest message could not be read: nothing is known about replies, so every mailbox counts as unread for this pass.
    if (!r || !r.ok) boxes = boxes.map((b) => ({ ...b, last_sync_at: null }));
    else latest = r.value as Record<string, Latest>;
  }
  // The words of a message that might be the answer, so one that only promises an answer is not taken for one.
  await Promise.all(threaded.map(async (w) => {
    const l = latest[w.data.threadId!];
    if (!client || !l || l.auto_reply || !(Date.parse(l.internal_date) > Date.parse(w.data.startedAt)) || own.some((a) => a.toLowerCase() === l.from_address.toLowerCase())) return;
    const r = await threadMessages(client, w.data.threadId!, l.account_id).catch(() => null);
    const m = r && r.ok ? r.value.find((x) => x.id === l.message_id || x.provider_id === l.message_id) ?? r.value.filter((x) => !x.deleted).sort((a, b) => b.internal_date.localeCompare(a.internal_date))[0] : null;
    if (m?.snippet) latest[w.data.threadId!] = { ...l, snippet: m.snippet };
  }));
  const out: Record<string, Prompt> = {};
  for (const w of open) {
    const theirs = w.data.contactId && deps.addressesOf ? deps.addressesOf(w.data.contactId) : [];
    out[w.id] = promptFor(w, w.data.threadId ? latest[w.data.threadId] : undefined, boxFor(boxes, w), own, theirs, today, now());
  }
  return out;
}
