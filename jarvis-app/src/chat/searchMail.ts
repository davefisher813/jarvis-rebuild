// HIS MAIL, ASKED WHERE IT LIVES (10/10 item 17). The mail the app holds is searched on the server, under his own session and its row
// policies, so nothing he may not read comes back. It gets four seconds: a search that hangs on mail answers from everything else and
// says mail was not searched. `accounts` null means mail could not be asked at all (signed out, offline, or the read failed).
import type { RpcClient } from "../hub/hubClient";
import { listAccounts, searchCached, type InboxRow } from "../email/emailClient";

export interface MailFound { rows: InboxRow[]; accounts: { state: string; last_sync_at?: string | null }[] | null; searched: boolean; partial?: true; near?: true }
const LIMIT_MS = 4000;
const within = <T,>(p: Promise<T>, ms: number): Promise<T | null> => new Promise((done) => {
  const t = setTimeout(() => done(null), ms);
  p.then((v) => { clearTimeout(t); done(v); }, () => { clearTimeout(t); done(null); });
});

export async function searchMail(client: RpcClient | null, words: string, limitMs: number = LIMIT_MS): Promise<MailFound> {
  if (!client) return { rows: [], accounts: null, searched: false };
  const until = Date.now() + limitMs;
  const [acc, hit] = await Promise.all([within(listAccounts(client), limitMs), within(searchCached(client, words, null, () => Date.now() < until), limitMs)]);
  const accounts = acc && acc.ok ? (acc.value as unknown as { state: string; last_sync_at?: string | null }[]) : null;
  if (!accounts || !accounts.some((a) => a.state === "connected")) return { rows: [], accounts, searched: false };
  if (!hit?.ok) return { rows: [], accounts, searched: false };
  return { rows: hit.value.rows, accounts, searched: true, ...(hit.value.partial ? { partial: true } : {}), ...(hit.value.near ? { near: true } : {}) };
}
