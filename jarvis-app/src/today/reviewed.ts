// W1, "Until reviewed" (Dave's picks of 18 December 2026): "Include each result until its receipt is opened or explicitly marked reviewed.
// Opening Today changes nothing." Which receipts he has reviewed, when, and how (its receipt opened, or marked).
//
// THE SAME ON EVERY DEVICE (migration 0116). The marks were this phone's alone, so his other phone showed every result again. They
// are kept here as before, so marking is instant and works with no signal, and they are also the account's: a mark made here is sent
// once (`out` holds the ones not sent yet, and a mark is never taken off that list until the server has said it has it), and the
// marks made elsewhere are read when the page opens and when the app comes back. The first review of a receipt stands on both sides.
// A server with no 0116 answers nothing: the marks are this phone's, exactly as before, and wait in `out` for the day it is there.
//
// R2: a mark is kept 365 days from the review, here and on the server. The phone holds the newest 200, so it never grows without end;
// the account holds the year.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/agentClient";

export type ReviewedHow = "opened" | "marked";
interface Mark { id: string; at: number; how: ReviewedHow }
interface Held { marks: Mark[]; out: string[]; since: string | null }

export const MARK_DAYS = 365;
const KEEP = 200, BATCH = 200, DAY = 86_400_000;
const keyOf = (owner: string) => `jarvis.away.reviewed.${owner}`;
const ID = /^[A-Za-z0-9:_.-]{1,80}$/;
const live = (m: Mark, now: number) => now - m.at < MARK_DAYS * DAY;

/** What the phone holds. A list of bare ids is the shape from before 0116: each is a mark made at a time nobody wrote down, so it is
 *  dated now, and every one of them is still to be sent. */
function load(owner: string, now = Date.now()): Held {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(keyOf(owner)) ?? "null");
    if (Array.isArray(v)) {
      const ids = v.filter((x): x is string => typeof x === "string");
      return { marks: ids.map((id) => ({ id, at: now, how: "marked" as const })), out: ids.filter((id) => ID.test(id)), since: null };
    }
    const h = v as Partial<Held> | null;
    if (!h || !Array.isArray(h.marks)) return { marks: [], out: [], since: null };
    const marks = h.marks.filter((m): m is Mark => !!m && typeof m.id === "string" && typeof m.at === "number" && (m.how === "opened" || m.how === "marked")).filter((m) => live(m, now));
    const have = new Set(marks.map((m) => m.id));
    return { marks, out: Array.isArray(h.out) ? h.out.filter((x): x is string => typeof x === "string" && have.has(x)) : [], since: typeof h.since === "string" ? h.since : null };
  } catch { return { marks: [], out: [], since: null }; }
}
/** Writes what is held, cut to the newest; answers the marks as kept. */
function save(owner: string, h: Held): Mark[] {
  // What has not been sent is the last thing cut to make room.
  const owed = new Set(h.out), sorted = [...h.marks].sort((a, b) => b.at - a.at);
  const marks = [...sorted.filter((m) => owed.has(m.id)), ...sorted.filter((m) => !owed.has(m.id))].slice(0, KEEP), kept = new Set(marks.map((m) => m.id));
  try { localStorage.setItem(keyOf(owner), JSON.stringify({ v: 2, marks, out: h.out.filter((id) => kept.has(id)), since: h.since })); } catch { /* it holds for this visit */ }
  return marks;
}
/** Two lists of marks as one: a receipt reviewed twice keeps its first review. */
function merged(a: readonly Mark[], b: readonly Mark[]): Mark[] {
  const by = new Map<string, Mark>();
  for (const m of [...a, ...b]) { const had = by.get(m.id); if (!had || m.at < had.at) by.set(m.id, m); }
  return [...by.values()];
}

export function reviewed(owner: string): Set<string> { return new Set(load(owner).marks.map((m) => m.id)); }

/** He reviewed these, here, now. One already reviewed keeps its first review. */
export function markReviewed(owner: string, ids: string[], how: ReviewedHow = "marked"): Set<string> {
  const h = load(owner), had = new Set(h.marks.map((m) => m.id)), now = Date.now();
  const fresh = [...new Set(ids)].filter((id) => !had.has(id));
  const next: Held = { ...h, marks: [...h.marks, ...fresh.map((id) => ({ id, at: now, how }))], out: [...h.out, ...fresh.filter((id) => ID.test(id))] };
  return new Set(save(owner, next).map((m) => m.id));
}

const ask = async (client: RpcClient, fn: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
  try { const { data, error } = await client.rpc(fn, args); const d = data as Record<string, unknown> | null; return !error && d && d.ok === true ? d : null; } catch { return null; }
};
const going = new Map<string, Promise<Set<string> | null>>();

/** Send what is owed, take what was reviewed elsewhere. The marks as they now stand, or null when the server has none of this (no 0116,
 *  no signal): the phone's own marks stand as they are and what is owed stays owed. */
export function syncReviewed(client: RpcClient, owner: string): Promise<Set<string> | null> {
  const already = going.get(owner);
  if (already) return already;
  const run = (async (): Promise<Set<string> | null> => {
    const first = load(owner);
    const sent: string[] = [];
    for (let i = 0; i < first.out.length; i += BATCH) {
      const ids = first.out.slice(i, i + BATCH), by = new Map(first.marks.map((m) => [m.id, m]));
      const took = await ask(client, "receipt_marks_put", { p_marks: ids.flatMap((id) => { const m = by.get(id); return m ? [{ id, at: new Date(m.at).toISOString(), how: m.how }] : []; }) });
      if (!took) return null;
      sent.push(...ids);
    }
    const got = await ask(client, "receipt_marks_read", { p_since: first.since });
    // What he marked while this was on its way is in the phone's copy now, not in `first`: read again before anything is written.
    const now = load(owner), gone = new Set(sent);
    const out = now.out.filter((id) => !gone.has(id));
    if (!got || !Array.isArray(got.marks) || typeof got.at !== "string") return sent.length ? new Set(save(owner, { ...now, out }).map((m) => m.id)) : null;
    const theirs = (got.marks as unknown[]).flatMap((x): Mark[] => {
      const m = (x ?? {}) as { id?: unknown; at?: unknown; how?: unknown }, at = typeof m.at === "string" ? Date.parse(m.at) : NaN;
      return typeof m.id === "string" && ID.test(m.id) && Number.isFinite(at) ? [{ id: m.id, at, how: m.how === "opened" ? "opened" : "marked" }] : [];
    });
    const next: Held = { marks: merged(now.marks, theirs).filter((m) => live(m, Date.now())), out, since: got.at };
    return new Set(save(owner, next).map((m) => m.id));
  })().catch(() => null).finally(() => going.delete(owner));
  going.set(owner, run);
  return run;
}

/** The marks for a page: the phone's at once, the account's when they land, and again each time the app comes back to the front. */
export function useReviewed(owner: string): [Set<string>, (ids: string[], how: ReviewedHow) => void] {
  const [seen, setSeen] = useState(() => reviewed(owner));
  const sync = useCallback(() => {
    const client = supabase as unknown as RpcClient | null;
    if (!client || !owner || owner === "local") return;
    void syncReviewed(client, owner).then((s) => { if (s) setSeen(s); });
  }, [owner]);
  useEffect(() => {
    setSeen(reviewed(owner));
    sync();
    const back = () => { if (!document.hidden) sync(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [owner, sync]);
  const see = useCallback((ids: string[], how: ReviewedHow) => { setSeen(markReviewed(owner, ids, how)); sync(); }, [owner, sync]);
  return [seen, see];
}
