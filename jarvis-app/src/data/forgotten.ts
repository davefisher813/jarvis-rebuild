// WHAT HE FORGOT IS GONE FROM THIS PHONE TOO (his pick M5, 18 December 2026: "Block retrieval immediately. Purge live derived copies
// within 24 hours"; migration 0115).
//
// Forgetting deletes the record on the server at once. The phone he forgot it on drops its own copy in the same tap (CachedAdapter's
// write-through). His OTHER phone still held a copy, and answered from it first, every time, until a fresh list happened to land.
// Two things here close that:
//
//   1. The lists of what HAiGEN remembers are read from the server FIRST (`FORGET_KINDS`, `FRESH_FIRST_MS` in CachedAdapter): the
//      phone's copy answers only when the server has not inside a moment, or there is no signal. A phone with no signal cannot know
//      what was forgotten elsewhere, and that is said in the record, never claimed away.
//   2. When the app opens or comes back to the front, the phone asks the server which ids he has forgotten (`forgotten_list`, ids
//      and times only) and drops its copy of each, whether or not a page that lists them is ever opened.
//
// A server with no 0115 has no such function: nothing is asked twice in a session and nothing changes.

import type { Item } from "@core";
import type { RpcClient } from "../substrate/agentClient";
import { readPreload, writePreload } from "./preloadCache";

/** The kinds that are what HAiGEN remembers about him. The same three as the server's `jarvis_forget_kinds()`; `forgotten.test.ts` holds them to the apps' own constants. */
export const FORGET_KINDS: readonly string[] = ["strand", "brain_memory", "learned_rule"];
/** How long a list of those waits for the server before the phone's own copy answers. */
export const FRESH_FIRST_MS = 1_500;
/** No more often than this, however often the app comes to the front. */
export const ASK_EVERY_MS = 60_000;

const sinceKey = (owner: string) => `haigen.forgotten.${owner}.v1`;
const store = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

/** This phone's copies of these ids, dropped. Answers the kinds that changed. */
export function dropLocal(owner: string, ids: readonly string[]): string[] {
  if (!ids.length) return [];
  const gone = new Set(ids), changed: string[] = [];
  for (const kind of FORGET_KINDS) {
    const held: Item[] | null = readPreload(owner, kind);
    if (!held || !held.some((i) => gone.has(i.id))) continue;
    writePreload(owner, kind, held.filter((i) => !gone.has(i.id)));
    changed.push(kind);
  }
  return changed;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The ids he has forgotten since `since`, and the server's own time for the next ask. Null: no 0115 here, or it could not be read. */
export async function readForgotten(client: RpcClient, since: string | null): Promise<{ ids: string[]; at: string } | null> {
  try {
    const { data, error } = await client.rpc("forgotten_list", { p_since: since });
    const d = data as { ok?: unknown; ids?: unknown; at?: unknown } | null;
    if (error || !d || d.ok !== true || !Array.isArray(d.ids) || typeof d.at !== "string") return null;
    return { ids: d.ids.filter((x): x is string => typeof x === "string" && UUID.test(x)), at: d.at };
  } catch { return null; }
}

/** Ask, drop, and remember when it asked. Answers the kinds whose copy changed (none, most days). */
export async function purgeForgotten(client: RpcClient, owner: string): Promise<string[]> {
  const s = store();
  let since: string | null = null;
  try { since = s?.getItem(sinceKey(owner)) ?? null; } catch { /* asked whole */ }
  const got = await readForgotten(client, since);
  if (!got) return [];
  const changed = dropLocal(owner, got.ids);
  // The next ask starts a minute before this answer, so a forget that landed while this one was on its way is not missed.
  try { s?.setItem(sinceKey(owner), new Date(new Date(got.at).getTime() - 60_000).toISOString()); } catch { /* asked whole next time */ }
  return changed;
}

/** On sign-in and each time the app comes back to the front. `told`: the lists whose copy changed, for the pages that draw them. */
export function watchForgotten(client: RpcClient | null, owner: string | null | undefined, told: (kind: string) => void, now: () => number = Date.now): () => void {
  if (!client || !owner || owner === "local" || typeof document === "undefined") return () => {};
  let last = 0, off = false;
  const ask = () => {
    if (off || document.visibilityState === "hidden" || now() - last < ASK_EVERY_MS) return;
    last = now();
    void purgeForgotten(client, owner).then((kinds) => { if (!off) kinds.forEach(told); });
  };
  ask();
  document.addEventListener("visibilitychange", ask);
  return () => { off = true; document.removeEventListener("visibilitychange", ask); };
}
