// THE RECHECK BEFORE A FOLLOW-UP IS SAID (10/10 item 13: "Recheck immediately before prompting"). email/followUp.ts decides the line;
// this reads what it decides from, at the moment the line is about to be drawn: the mailboxes and how lately each was read, a real read
// of any mailbox a due follow-up depends on that has gone stale, the newest message in each watched thread, and the opening words of
// one that might be an answer. Only threads he approved tracking are read, in the mailboxes he connected. Every read can fail, and a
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
  /** How long a real read may take before the line is drawn without it. */
  limitMs?: number;
}

// A mailbox is really read at most once in ten minutes for this, however often the page redraws.
const tried = new Map<string, number>();
const AGAIN_MS = 10 * 60_000;
/** For tests. */
export function forgetRechecks(): void { tried.clear(); }

const within = <T,>(p: Promise<T>, ms: number): Promise<T | null> => new Promise((done) => {
  const t = setTimeout(() => done(null), ms);
  p.then((v) => { clearTimeout(t); done(v); }, () => { clearTimeout(t); done(null); });
});

/** The one line for each open record, by record id. With no account to ask (signed out, offline) nothing about replies is known, and a
 *  due follow-up on a tracked thread says so. */
export async function watchWaiting(client: RpcClient | null, waiting: readonly WaitingItem[], today: string, deps: WatchDeps = {}): Promise<Record<string, Prompt>> {
  const now = deps.now ?? Date.now;
  const open = waiting.filter((w) => w.data.status === "open");
  const threaded = open.filter((w) => !!w.data.threadId);
  let boxes: Mailbox[] = [];
  if (client && threaded.length > 0) {
    const read = async () => { const r = await listAccounts(client).catch(() => null); return r && r.ok ? (r.value as unknown as Mailbox[]) : null; };
    boxes = (await read()) ?? [];
    const boxOf = (w: WaitingItem) => boxes.find((b) => b.address === w.data.account) ?? (boxes.length === 1 ? boxes[0]! : null);
    // A due follow-up whose mailbox was not read lately: read it now, once, before anything is said about replies.
    const stale = new Set<string>();
    for (const w of threaded) {
      const b = boxOf(w);
      if (b && b.state === "connected" && !!w.data.followUpOn && w.data.followUpOn <= today && !coverageOf(b, now()).fresh && now() - (tried.get(b.address) ?? 0) > AGAIN_MS) stale.add(b.address);
    }
    if (stale.size > 0 && deps.token) {
      const token = await deps.token().catch(() => null);
      if (token) {
        for (const a of stale) tried.set(a, now());
        await within(Promise.all([...stale].map((a) => syncAccount(token, a).catch(() => null))), deps.limitMs ?? 6_000);
        boxes = (await read()) ?? boxes;
      }
    }
  }
  const boxOf = (w: WaitingItem) => boxes.find((b) => b.address === w.data.account) ?? (boxes.length === 1 ? boxes[0]! : null);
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
    if (!l || l.auto_reply || !(Date.parse(l.internal_date) > Date.parse(w.data.startedAt)) || own.some((a) => a.toLowerCase() === l.from_address.toLowerCase())) return;
    if (!client) return;
    const r = await threadMessages(client, w.data.threadId!, l.account_id).catch(() => null);
    const m = r && r.ok ? r.value.find((x) => x.id === l.message_id || x.provider_id === l.message_id) ?? r.value.filter((x) => !x.deleted).sort((a, b) => b.internal_date.localeCompare(a.internal_date))[0] : null;
    if (m?.snippet) latest[w.data.threadId!] = { ...l, snippet: m.snippet };
  }));
  const out: Record<string, Prompt> = {};
  for (const w of open) {
    const theirs = w.data.contactId && deps.addressesOf ? deps.addressesOf(w.data.contactId) : [];
    out[w.id] = promptFor(w, w.data.threadId ? latest[w.data.threadId] : undefined, boxOf(w), own, theirs, today, now());
  }
  return out;
}
