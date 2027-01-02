// A MAIL MOVE HE CAN TAKE BACK, ON EVERY DEVICE (migration 0116). The receipts of his own archive and trash moves were kept in one tab
// of one phone (MailJobs.tsx, sessionStorage): his other phone, and the same phone after the tab closed, had no way back. The server
// now holds the same thing the tab does and no more: which move, when, and the ids of the messages. Never a subject or a sender; the
// message itself is still read through the signed-in mailbox when its line opens.
//
// The tab's own list stays the one the page draws. What is here keeps it and the account's in step:
//   a move made here is sent (queued on the phone until it is, so no signal loses nothing);
//   a message taken back here, or settled, is taken off the account's copy too;
//   the account's moves are read when While You Were Away opens and when the app comes back, and become the tab's list.
// A server with no 0116 answers nothing: the tab's list is the whole truth, exactly as before, and the queue waits.
import type { RpcClient } from "../substrate/agentClient";

export type MailMove = "archive" | "trash";
export interface MailJob { at: number; op: MailMove; ids: string[] }
type Owed = { t: "put"; at: number; op: MailMove; ids: string[] } | { t: "drop"; ids: string[] };

const DAY = 86_400_000;
const outKey = (owner: string) => "haigen.mail.jobs.out.v1:" + owner;
const keyOf = (j: { at: number; op: MailMove }) => `${j.at}:${j.op}`;
const MOVES: readonly string[] = ["archive", "trash"];

function owed(owner: string): Owed[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(outKey(owner)) ?? "[]");
    return Array.isArray(v) ? (v as Owed[]).filter((o) => o && Array.isArray(o.ids) && o.ids.length > 0 && (o.t === "drop" || (o.t === "put" && MOVES.includes(o.op) && Date.now() - o.at < DAY))) : [];
  } catch { return []; }
}
function keep(owner: string, list: Owed[]): void {
  try { if (list.length) localStorage.setItem(outKey(owner), JSON.stringify(list.slice(-200))); else localStorage.removeItem(outKey(owner)); } catch { /* sent while the tab lives, at least */ }
}
/** A change the tab just made to its list, owed to the account: these ids leave every move, and with `op` they are a new move made at
 *  `at`. `whole`: a move the tab already holds, owed as it stands, with nothing taken off anything first. */
export function oweMailJobs(owner: string, ids: string[], op: MailMove | undefined, at: number, whole?: string[]): void {
  if (whole) { if (op && whole.length) keep(owner, [...owed(owner), { t: "put", at, op, ids: [...new Set(whole)] }]); return; }
  if (!ids.length) return;
  keep(owner, [...owed(owner), { t: "drop", ids }, ...(op ? [{ t: "put" as const, at, op, ids: [...new Set(ids)] }] : [])]);
}

const call = async (client: RpcClient, fn: string, args: Record<string, unknown>): Promise<"ok" | "refused" | "down"> => {
  try {
    const { data, error } = await client.rpc(fn, args);
    if (error) return "down";
    const d = data as { ok?: unknown } | null;
    return d?.ok === true ? "ok" : d && d.ok === false ? "refused" : "down";
  } catch { return "down"; }
};
/** The account's moves as the server holds them, unread; null when it could not be read. */
const read = async (client: RpcClient): Promise<unknown[] | null> => {
  try {
    const { data, error } = await client.rpc("mail_receipts_read", {});
    const d = data as { ok?: unknown; jobs?: unknown } | null;
    return !error && d?.ok === true && Array.isArray(d.jobs) ? d.jobs : null;
  } catch { return null; }
};
const going = new Map<string, Promise<MailJob[] | null>>();

/** Send what is owed, in the order it was made, then read the account's moves. Null: nothing was read (no 0116, no signal), and the tab's
 *  own list stands. Otherwise the list the tab should now hold. `local` is the tab's list as it is. */
export function syncMailJobs(client: RpcClient, owner: string, local: () => MailJob[]): Promise<MailJob[] | null> {
  const already = going.get(owner);
  if (already) return already;
  const run = (async (): Promise<MailJob[] | null> => {
    let list = owed(owner);
    while (list.length) {
      const o = list[0]!;
      const r = o.t === "put"
        ? await call(client, "mail_receipts_put", { p_key: keyOf(o), p_op: o.op, p_ids: o.ids, p_at: new Date(o.at).toISOString() })
        : await call(client, "mail_receipts_drop", { p_ids: o.ids });
      if (r === "down") return null;
      // Sent, or refused for good (a move past its day): either way it is not owed any more. What was queued meanwhile is kept.
      list = owed(owner).slice(1);
      keep(owner, list);
    }
    const got = await read(client);
    if (!got) return null;
    const theirs = got.flatMap((x): MailJob[] => {
      const j = (x ?? {}) as { key?: unknown; op?: unknown; ids?: unknown }, at = typeof j.key === "string" ? Number(j.key.split(":")[0]) : NaN;
      const ids = Array.isArray(j.ids) ? j.ids.filter((i): i is string => typeof i === "string") : [];
      return Number.isSafeInteger(at) && typeof j.op === "string" && MOVES.includes(j.op) && ids.length && Date.now() - at < DAY ? [{ at, op: j.op as MailMove, ids }] : [];
    });
    // A move made in this tab while the read was on its way is owed and not yet the account's: it stays.
    const waiting = new Set(owed(owner).flatMap((o) => (o.t === "put" ? [keyOf(o)] : []))), have = new Set(theirs.map(keyOf));
    return [...theirs, ...local().filter((j) => waiting.has(keyOf(j)) && !have.has(keyOf(j)))].sort((a, b) => b.at - a.at);
  })().catch(() => null).finally(() => going.delete(owner));
  going.set(owner, run);
  // A change queued after this one had passed the sending goes now, not at the next visit. Only when the server answered: a server
  // that is down is not asked in a loop.
  void run.then((got) => { if (got && owed(owner).length) void syncMailJobs(client, owner, local); });
  return run;
}
