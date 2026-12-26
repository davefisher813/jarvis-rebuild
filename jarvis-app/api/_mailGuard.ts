// THE GUARDED DOOR TO THE MAIL CACHE (migration 0100, 26 December 2026). A read of a mailbox takes seconds, and two can run at once. So a read takes
// the mailbox's version first, before it has a sign-in in hand and before it asks Gmail anything, and gives it back with what it wants to write.
// If anything a read depends on moved meanwhile, the database writes nothing at all. A read with no version (0100 not applied) writes as it did before.
import { fail, serviceRpc, type EmailEnv, type Fail } from "./_email";

interface LabelProgress { next: string | null; done: boolean; listed: number }
export interface Crawl { epoch: number; history_id: string; order: string[]; labels: Record<string, LabelProgress> }
export interface Coverage { sync_state: string | null; sync_epoch: number; coverage_start: string | null; verified_through_at: string | null; last_sync_at: string | null; cursor: string | null; crawl: Crawl | null; /** 0100: absent before it. */ sync_version?: number; /** Past the place to read from: what was already read, and up to which history record. */ read?: Record<string, string> }

/** The coverage facts, or null when migration 0065 is not applied (the function is not there: PostgREST answers 404). */
export async function coverageOf(env: EmailEnv, userId: string, accountId: string): Promise<Coverage | null | Fail> {
  const r = await serviceRpc(env, "email_coverage_state", { p_owner: userId, p_account: accountId });
  if (r.error) return (r.error as { status?: number }).status === 404 ? null : fail("UNAVAILABLE");
  const d = r.data as (Coverage & { error?: string }) | null;
  if (!d || d.error) return fail("UNAVAILABLE");
  return d;
}

/** THE GUARDED DOOR (0100). `moved`: the mailbox is no longer as this read found it, and nothing was written. */
export type Guarded = { moved: true } | { fail: Fail } | { upserted: number; removed: number; last_sync_at: string | null; state: Coverage };
export async function guarded(env: EmailEnv, userId: string, accountId: string, version: number, kind: "append" | "begin" | "page" | "part" | "all" | "failed",
  o: { rows?: unknown[]; removed?: string[]; place?: string | null; read?: Record<string, string>; args?: Record<string, unknown> }): Promise<Guarded> {
  const r = await serviceRpc(env, "email_sync_guarded", { p_owner: userId, p_account: accountId, p_version: version, p_kind: kind, p_messages: o.rows ?? [], p_removed: o.removed ?? [], p_place: o.place ?? null, p_read: o.read ?? {}, p_args: o.args ?? {} });
  const d = r.data as { error?: string; upserted: number; removed: number; last_sync_at: string | null; state: Coverage } | null;
  if (r.error || !d) return { fail: fail("UNAVAILABLE") };
  if (d.error === "MOVED" || d.error === "STALE_PAGE" || d.error === "NOT_LISTED") return { moved: true };
  return d.error ? { fail: fail("UNAVAILABLE") } : d;
}

/** The mailbox's version, for a read that needs nothing else about it. Null: there is none, so the write goes the way it always did. */
export async function versionOf(env: EmailEnv, userId: string, accountId: string): Promise<number | null | Fail> {
  const c = await coverageOf(env, userId, accountId);
  return c === null ? null : "code" in c ? c : c.sync_version ?? null;
}

/** Messages kept beside the rest, with nothing else moved (Load More, a search). `moved`: something else was written meanwhile, so read them again. */
export async function append(env: EmailEnv, userId: string, accountId: string, version: number | null, rows: unknown[], removed: string[]): Promise<{ moved: true } | { fail: Fail } | { ok: true }> {
  if (version === null) {
    const r = await serviceRpc(env, "email_sync_apply", { p_owner: userId, p_account: accountId, p_messages: rows, p_removed: removed, p_cursor: null, p_advance: false });
    return r.error ? { fail: fail("UNAVAILABLE") } : { ok: true };
  }
  const r = await guarded(env, userId, accountId, version, "append", { rows, removed });
  return "moved" in r || "fail" in r ? r : { ok: true };
}

/** A read that may be told the mailbox moved (null) starts over, from the version on. Three times at most: whoever keeps moving it is reading it. */
export async function again<T>(once: () => Promise<T | null>): Promise<T | null> {
  for (let i = 0; i < 3; i++) { const r = await once(); if (r !== null) return r; }
  return null;
}
