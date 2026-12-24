// HOW OLD IS TOO OLD, BY SOURCE AND BY WHAT IT IS USED FOR (10/10 item 21, Astra: "Stamp last successful sync by source. Set a freshness
// limit per connector and purpose ... No false all-clear."). One table, read by every place that would otherwise say "nothing" on the
// strength of a source it has not heard from. A glance (a count on a page) can rest on older data than a decision (telling him nothing
// needs him, or that nobody replied). Past its limit a source is not hidden and not trusted: what rests on it says as of when.
// Pure: the clock is handed in.
export type Source = "mail" | "assistants" | "money";
export type Purpose = "glance" | "decide";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const FRESH_FOR: Record<Source, Record<Purpose, number>> = {
  // Mail is polled. A day without a read is the app's own line for stale (connections/connectionStatus SYNC_STALE_MS); an all-clear needs an hour.
  mail: { glance: DAY, decide: HOUR },
  // The one state is read when a page opens and when it comes back into view; two and a half minutes covers a slow phone.
  assistants: { glance: 5 * MIN, decide: 150_000 },
  // Balances are typed by him, never synced: the stamp is the day he typed them.
  money: { glance: 30 * DAY, decide: 7 * DAY },
};

/** Whether a source's last good read is recent enough for the purpose. Never read: not fresh. */
export function isFresh(source: Source, lastOk: string | number | null | undefined, now: number, purpose: Purpose): boolean {
  const at = typeof lastOk === "number" ? lastOk : lastOk ? Date.parse(lastOk) : NaN;
  return !Number.isNaN(at) && now - at <= FRESH_FOR[source][purpose];
}

/** "3:40 PM" for today, "Dec 22, 3:40 PM" for another day. */
export function asOf(lastOk: string | number, now: number): string {
  const d = new Date(lastOk), n = new Date(now);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const same = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  return same ? time : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
}

export interface MailState { state: string; lastSuccessfulSyncAt: string | null }
/** WHAT AN ALL-CLEAR CANNOT VOUCH FOR. One sentence per source that could be hiding something, or none. Mail that is not connected, or
 *  not read inside the limit for a decision, says when it was last read; assistants that could not be read say so. */
export function cannotVouch(o: { mail?: readonly MailState[] | null; assistantsUnread?: boolean }, now: number): string[] {
  const out: string[] = [];
  const mail = o.mail ?? [];
  const off = mail.filter((a) => a.state !== "connected"), old = mail.filter((a) => a.state === "connected" && !isFresh("mail", a.lastSuccessfulSyncAt, now, "decide"));
  const worst = [...off, ...old];
  if (worst.length) {
    const last = worst.map((a) => a.lastSuccessfulSyncAt).filter((x): x is string => !!x).sort()[0];
    out.push((off.length ? "Mail is not connected" : "Mail has not been read lately") + (last ? `, last read ${asOf(last, now)}.` : ", and has never been read."));
  }
  if (o.assistantsUnread) out.push("Your assistants could not be read.");
  return out;
}
