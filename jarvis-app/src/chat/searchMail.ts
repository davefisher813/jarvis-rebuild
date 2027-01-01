// HIS MAIL, ASKED WHERE IT LIVES (10/10 item 17). The mail the app holds is searched on the server, under his own session and its row
// policies, so nothing he may not read comes back. It gets four seconds: a search that hangs on mail answers from everything else and
// says mail was not searched. `accounts` null means mail could not be asked at all (signed out, offline, or the read failed).
import type { RpcClient } from "../hub/hubClient";
import { messageDay, type Asked } from "../search/find";
import { addDays } from "../schedule/calendar";
import { inboxPage, listAccounts, searchCached, type InboxRow, type PageCursor } from "../email/emailClient";

export interface MailFound { rows: InboxRow[]; accounts: { state: string; last_sync_at?: string | null }[] | null; searched: boolean; partial?: true; near?: true; inboxOnly?: true }
const LIMIT_MS = 4000;
const within = <T,>(p: Promise<T>, ms: number): Promise<T | null> => new Promise((done) => {
  const t = setTimeout(() => done(null), ms);
  p.then((v) => { clearTimeout(t); done(v); }, () => { clearTimeout(t); done(null); });
});

export type MailDates = Asked["spans"];

// The phrase RPC rejects empty text. For a day or month on its own the saved Inbox can
// start just before the next local midnight. Follow its cursor down to the first day,
// observing the same time budget as a text search. An Inbox never claims to include archives.
async function inboxDates(client: RpcClient, spans: NonNullable<MailDates>, until: number) {
  const rows = new Map<string, InboxRow>();
  const incomplete = () => rows.size ? { rows: [...rows.values()], partial: true as const } : null;
  for (const { from, to } of spans) {
    let before: PageCursor = { internal_date: new Date(addDays(to, 1) + "T00:00:00").toISOString(), provider_id: "" };
    const seen = new Set<string>();
    while (true) {
      const left = until - Date.now();
      const key = JSON.stringify(before);
      if (left <= 0 || seen.has(key)) return incomplete();
      seen.add(key);
      const page = await within(inboxPage(client, { before, limit: 100 }), left);
      if (!page?.ok || !Array.isArray(page.value?.rows)) return incomplete();
      const batch = page.value.rows;
      for (const m of batch) {
        const day = messageDay(m.internal_date);
        if (day && day >= from && day <= to) rows.set(m.id, m);
      }
      const last = batch.at(-1);
      if (!last || batch.length < 100 || (messageDay(last.internal_date) ?? "") < from) break;
      before = { internal_date: last.internal_date, provider_id: last.provider_id };
    }
  }
  return { rows: [...rows.values()] };
}

export async function searchMail(client: RpcClient | null, words: string, limitMs: number = LIMIT_MS, spans?: MailDates): Promise<MailFound> {
  if (!client) return { rows: [], accounts: null, searched: false };
  const until = Date.now() + limitMs;
  const byDate = !words && spans?.length ? spans : null;
  const [acc, hit] = await Promise.all([
    within(listAccounts(client), limitMs),
    byDate ? inboxDates(client, byDate, until) : within(searchCached(client, words, null, () => Date.now() < until), limitMs)
      .then((r) => r?.ok ? r.value : null),
  ]);
  const accounts = acc?.ok && Array.isArray(acc.value) ? acc.value : null;
  if (!accounts?.some((a) => a.state === "connected") || !hit) return { rows: [], accounts, searched: false };
  // Apply dates before grouping by thread. A newer message must not hide last week's match.
  const rows = spans?.length ? hit.rows.filter((m) => {
    const day = messageDay(m.internal_date);
    return day && spans.some(({ from, to }) => day >= from && day <= to);
  }) : hit.rows;
  return { rows, accounts, searched: true, ...(byDate ? { inboxOnly: true } : {}),
    ...("partial" in hit && hit.partial ? { partial: true } : {}), ...("near" in hit && hit.near ? { near: true } : {}) };
}
