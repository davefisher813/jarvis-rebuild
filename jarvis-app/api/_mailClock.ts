// MAIL COMES IN WHILE HAiGEN IS CLOSED (25 December 2026; Dave: "Do whatever we need to do for Haigen", after he was told mail is read only
// while the app is open). Once an hour Vercel's cron makes one GET to /api/email/sync (vercel.json) and this reads the mailboxes nobody
// has read lately, with the same read the open app makes (sync.ts syncMailbox).
//
// It only reads. It sends nothing, changes no label or permission, asks for no new grant and calls no model. What it writes is the mail cache
// the app already keeps, through the same functions. An underscore file is a module, not a function (src/laws/apiFunctionBudget.test.ts).
//
// It proves itself with the project's CRON_SECRET, the way api/cron/token-keepalive.ts does (Vercel puts it on a cron's request). With no
// secret set it refuses everything, so a forgotten variable cannot open it. It answers counts, never an address, a name or a line of mail.
//
// IT NEVER ADDS TO A BAD MOMENT. The database has stalled before (25 December, midnight to 7:35 AM). So the first thing it does is one small
// read, and if that is slow or refused it goes home until the next hour. Then one mailbox at a time, a few at most, and it starts no
// new one late. A mailbox read in the last twelve minutes is left alone, so while the app is open this finds nothing to do.
//
// WHY ONCE AN HOUR. Dave said yes to about ten cents a month. The first three turns, a quarter hour apart, each ran about 10.7 seconds, because one
// mailbox was still listing its 90 days: about 25 cents a month at that pace, and about 6 at this one (Vercel's own meter, 25 December).
//
// To stop it: take the /api/email/sync line out of the crons in vercel.json. The app goes on reading when it opens, as before.

import { json, readEnv, type EmailEnv } from "./_email";

/** Read more lately than this, a mailbox is left alone. He read it himself moments ago, so there is nothing new to fetch. */
export const DUE_AFTER_MS = 12 * 60_000;
/** Mailboxes one turn may read, longest untouched first. The rest are first in line next time. */
export const MAX_MAILBOXES = 8;
/** No mailbox is started after this much of a turn (a read is bounded at about 10 s, and the edge function answers inside 25 s). */
export const START_UNTIL_MS = 9_000;
/** The first small read must answer within this, or the turn ends there. */
export const PATIENCE_MS = 3_000;

export type ReadMailbox = (env: EmailEnv, userId: string, email: string) => Promise<Response>;
interface Due { owner_id: string; address: string }

/** The clock's request: a GET that carries a secret. A person's request is always a POST with their own sign-in, so the two can never be taken
 *  for each other; a bare GET is refused as the wrong method, as it always was. */
export function isMailClock(req: Request): boolean {
  return req.method === "GET" && req.headers.has("authorization");
}

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Connected mailboxes not read lately, or still listing their 90 days, longest untouched first. Null when the database is slow or says no.
 *  One waiting for its person to sign in again, and one that is paused, are not asked for. */
async function dueMailboxes(env: EmailEnv, now: number): Promise<Due[] | null> {
  const before = new Date(now - DUE_AFTER_MS).toISOString();
  const query = new URLSearchParams({
    select: "owner_id,address",
    state: "eq.connected",
    sync_state: "neq.paused",
    or: `(last_sync_at.is.null,last_sync_at.lt.${before},sync_state.eq.catching_up)`,
    // Longest untouched first. Not by last_sync_at: a mailbox that keeps failing would then be first every time and hold up the rest. Every
    // read touches the row, a failed one too (email_sync_failed), so it goes to the back of the line.
    order: "updated_at.asc",
    limit: String(MAX_MAILBOXES),
  });
  try {
    const r = await fetch(`${env.supaUrl}/rest/v1/email_account?${query}`, {
      headers: { apikey: env.service, Authorization: `Bearer ${env.service}` }, signal: AbortSignal.timeout(PATIENCE_MS),
    });
    if (!r.ok) return null;
    const rows = (await r.json()) as unknown;
    return Array.isArray(rows) ? (rows as Due[]) : null;
  } catch {
    return null;
  }
}

export async function runMailClock(req: Request, read: ReadMailbox): Promise<Response> {
  const secret = process.env.CRON_SECRET || "";
  if (!secret) return json({ code: "NOT_CONFIGURED" }, 501);
  const given = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!sameSecret(given, secret)) return json({ code: "UNAUTHORIZED" }, 401);
  const env = readEnv();
  if (!env) return json({ code: "NOT_CONFIGURED" }, 501);

  const started = Date.now();
  const due = await dueMailboxes(env, started);
  const counts = { due: due?.length ?? 0, read: 0, failed: 0, left: 0 };
  if (due === null) {
    console.log("[mail-clock] 503 the database was slow or refused");
    return json({ ...counts, note: "database unavailable, nothing read" }, 503, { "cache-control": "no-store" });
  }
  for (const [i, box] of due.entries()) {
    if (Date.now() - started >= START_UNTIL_MS) { counts.left = due.length - i; break; }
    // A failure is written down by the read itself (email_sync_failed), as it always was; here it is a count. Once the database or Gmail has
    // failed twice in one turn, the turn ends: whatever is wrong is not this mailbox.
    const ok = await read(env, box.owner_id, box.address).then((r) => r.ok, () => false);
    if (ok) counts.read++;
    else if (++counts.failed >= 2) { counts.left = due.length - i - 1; break; }
  }
  console.log("[mail-clock] 200", JSON.stringify(counts));
  return json(counts, 200, { "cache-control": "no-store" });
}
