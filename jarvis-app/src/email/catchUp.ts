// MAIL CATCHES UP WHEN THE APP OPENS (25 December 2026). Mail was read only while the Email page itself was open, so a mailbox he had not
// looked at for a day said "Mail Not Updating" with nothing wrong. This is the same read the Email page makes (emailClient.ts syncAccount,
// the server's own bounded work), asked for once when HAiGEN opens or comes back to the front, on any page (shell/useMailCatchUp.ts).
//
// It only reads. It sends nothing, changes no label, account or permission, and calls no model. One mailbox at a time and one call at a
// time, so it never crowds the page he is on. A mailbox read lately is left alone; one that needs him to sign in again is left to the
// banner that says so. A mailbox still listing its 90 days is asked again until it is done, under the same limits the Email page keeps; the
// server holds the progress, so stopping part way loses nothing and the next open carries on. A failure is recorded by the server as it
// always was and tried again at the next open, never in a loop.
import type { RpcClient } from "../substrate/commands/errors";
import { listAccounts, syncAccount, type EmailAccount, type Fetch } from "./emailClient";

/** Read more lately than this, a mailbox is left alone. */
export const FRESH_MS = 10 * 60_000;
/** Calls one mailbox may take in one opening, and how many in a row may bring nothing (the Email page's own limits). */
export const MAX_ROUNDS = 40;
export const MAX_IDLE = 2;

/** True when this mailbox is worth reading now. */
export function isDue(a: Pick<EmailAccount, "state" | "last_sync_at" | "sync_state">, now: number): boolean {
  if (a.state !== "connected" || a.sync_state === "paused") return false;
  if (a.sync_state === "catching_up" || a.sync_state === "syncing") return true;
  const at = a.last_sync_at ? Date.parse(a.last_sync_at) : NaN;
  return !Number.isFinite(at) || now - at >= FRESH_MS;
}

// When each mailbox was last asked from here, so going back and forth between apps does not ask again and again.
const asked = new Map<string, number>();
/** For tests. */
export function forgetCatchUps(): void { asked.clear(); }

export interface CatchUpDeps {
  /** His sign-in as it is at each call: it can be renewed while a long read is under way. */
  token: () => string | null | undefined;
  /** False stops it before the next call: the app went to the back, the Email page opened (it reads for itself), or he signed out. */
  carryOn: () => boolean;
  now?: () => number;
  doFetch?: Fetch;
}

/** Reads every mailbox that is due. Answers how many were read, so the caller can ask for the connection status again. Never throws. */
export async function catchUpMail(client: RpcClient | null, deps: CatchUpDeps): Promise<number> {
  const now = deps.now ?? Date.now;
  if (!client || !deps.token() || !deps.carryOn()) return 0;
  const list = await listAccounts(client).catch(() => null);
  if (!list || !list.ok || !Array.isArray(list.value)) return 0;
  let read = 0;
  for (const a of list.value) {
    const tried = asked.get(a.address);
    if (!isDue(a, now()) || (tried !== undefined && now() - tried < FRESH_MS)) continue;
    let idle = 0, good = false;
    for (let round = 0; round < MAX_ROUNDS && idle < MAX_IDLE; round++) {
      if (!deps.carryOn()) return read + (good ? 1 : 0);
      asked.set(a.address, now());
      const r = await syncAccount(deps.token(), a.address, null, deps.doFetch).catch(() => null);
      if (!r || !r.ok) break;
      good = true;
      if (r.value.coverage_complete !== false || r.value.rest) break;
      idle = r.value.synced + r.value.removed > 0 ? 0 : idle + 1;
    }
    if (good) read++;
  }
  return read;
}

/** ONE MAILBOX, READ NOW, because he tapped (Dave, 26 December 2026: a problem carries its fix). The same bounded read as above with no
 *  wait for "lately": a tap is the asking. Answers whether the server took the read. Never throws. */
export async function readMailNow(token: string | null | undefined, address: string, doFetch?: Fetch): Promise<boolean> {
  if (!token) return false;
  let idle = 0, good = false;
  for (let round = 0; round < MAX_ROUNDS && idle < MAX_IDLE; round++) {
    asked.set(address, Date.now());
    const r = await syncAccount(token, address, null, doFetch).catch(() => null);
    if (!r || !r.ok) return good;
    good = true;
    // Gmail has given it all it will this minute: asking again at once would only be refused, and leave an error on a mailbox that is catching up.
    if (r.value.coverage_complete !== false || r.value.rest) break;
    idle = r.value.synced + r.value.removed > 0 ? 0 : idle + 1;
  }
  return good;
}
