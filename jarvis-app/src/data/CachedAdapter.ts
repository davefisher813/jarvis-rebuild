// Preload layer, part 2 (addendum locked principle 2): the stale-while-
// revalidate adapter. Wraps the real adapter so that a typed list call at
// app open answers instantly from the persisted cache while a background
// refresh runs; when the refresh finds real changes it updates the cache
// and tells the app (onFresh), so a subscribed surface can repaint.
//
// READ-YOUR-WRITES, the rule that makes SWR safe here: every mutation this
// adapter performs is written through into the cached copy synchronously
// (create inserts, apply merges, del removes). A flow that writes and then
// re-lists sees its own write even when the list answers from cache. Without
// this the cache would show a just-deleted row for one repaint, which is the
// tombstone-resurrection feel this rebuild exists to kill.
//
// The cache is per entity type; untyped (whole-account) lists bypass the
// cache entirely, so backup always reads the truth.

import { isNetworkError, mergePatch, type DataAdapter, type Item, type ItemData, type ServerTime } from "@core";
import { listSignature, readPreload, writePreload } from "./preloadCache";
import { refreshStarted } from "./refreshing";
import { ALL_ENTITY_TYPES } from "../backup/entityRegistry";
import { FORGET_KINDS, FRESH_FIRST_MS } from "./forgotten";

export type FreshListener = (entityType: string) => void;

export class CachedAdapter implements DataAdapter {
  constructor(private inner: DataAdapter, private onFresh?: FreshListener,
    private keep?: (ownerId: string, id: string, mine: ItemData, saved: ItemData, at: number) => boolean) {}

  // THE REFRESH THAT ARRIVED LATE (Dave 2026-08-30: "things aren't clearing.
  // There's bugs with tasks and reminders. They eventually did but it took a
  // couple of tries").
  //
  // Read-your-writes above is only true while no refresh is open. A refresh
  // is a network round trip, and the one fired by the render he is looking at
  // is still in flight when he ticks something a second later. That refresh
  // captured the server's list BEFORE the tick; on arrival it called
  // writePreload unconditionally and overwrote the write-through that had
  // just marked the task done. The next reload read the clobbered cache and
  // the task came back undone. Ticking again usually worked, because the
  // second tick landed with nothing in flight -- "a couple of tries" is the
  // signature of this exact race.
  //
  // Every mutation bumps this counter. A refresh notes it on the way out and
  // checks it on the way back: if it moved, a write landed mid-flight and the
  // fresh list is by definition older than what the cache now holds, so it is
  // dropped. The write always wins; the next list call opens a new refresh
  // that will include it, so nothing from another device is lost for longer
  // than one round trip.
  //
  // One counter for all types rather than one per type, because patchCaches
  // and dropFromCaches genuinely do not know an id's type (see below) and so
  // cannot say which type they touched. The cost of the coarser signal is a
  // redundant refresh; the cost of a finer one that guessed wrong is losing
  // the user's write. Err toward the write.
  private writes = 0;

  // Phase 0 D1 change 2 (2026-10-10): the optional ages ride through. The
  // Store's drain hands create, apply and del the moment a held write was
  // made (op.queuedAt); this wrapper sits between the Store and the real
  // adapter in production, and forwarding only the old lists would have
  // dropped every age on the floor exactly where it mattered.
  //
  // THE WRITE-THROUGH IS AN UPSERT, AND THE COUNTER MOVES BEFORE THE AWAIT
  // (2026-10-17, the duplicate rows). A background refresh that went out before
  // this create and came back after the server had the row, or the realtime
  // INSERT beating the HTTP answer, already put the new row in the cache; an
  // append then listed it twice, and the duplicate was saved to disk under the
  // preload key for every service that reads this type. Bumping `writes` before
  // the request goes out makes the refresh that overlaps it stand down, and the
  // merge below replaces a row the cache already holds instead of adding one.
  async create(ownerId: string, entityType: string, data: ItemData, presetId?: string, createdAt?: number): Promise<string> {
    this.writes++;
    const id = await this.inner.create(ownerId, entityType, data, presetId, createdAt);
    this.writes++;
    const cached = readPreload(ownerId, entityType);
    if (cached) {
      const now = Date.now();
      writePreload(ownerId, entityType, upsertRows(cached, [{ id, ownerId, entityType, data, serverTime: now, createdAt: createdAt ?? now }]));
    }
    return id;
  }

  async createMany(ownerId: string, entityType: string, datas: ItemData[]): Promise<string[]> {
    this.writes++;
    const ids = await this.inner.createMany(ownerId, entityType, datas);
    this.writes++;
    const cached = readPreload(ownerId, entityType);
    if (cached) {
      const now = Date.now();
      writePreload(ownerId, entityType, upsertRows(cached, ids.map((id, i) => ({ id, ownerId, entityType, data: datas[i]!, serverTime: now, createdAt: now }))));
    }
    return ids;
  }

  // NO SIGNAL IS NOT GONE (30 December 2026, Duet's stress test: "I called the plumber", said with no signal, was answered "That task is gone").
  // The lists answer from the phone's own copy with no network, and one record did not: it threw, and every change to it stopped there. It answers
  // from the same copy now, so the change is made here and rides the queue, dated, as an edit from a list always has (a newer one elsewhere still
  // wins). A record this phone holds no copy of is still an error, never null: null means the server said there is no such record.
  async read(ownerId: string, id: string): Promise<Item | null> {
    try { return await this.inner.read(ownerId, id); } catch (e) {
      if (!isNetworkError(e)) throw e;
      for (const t of KNOWN_TYPES) { const at = readPreload(ownerId, t)?.find((i) => i.id === id); if (at) return structuredClone(at); }
      throw e;
    }
  }

  async apply(ownerId: string, id: string, patch: ItemData, serverTime?: ServerTime, clientAt?: number): Promise<boolean> {
    this.writes++;
    const ok = await this.inner.apply(ownerId, id, patch, serverTime, clientAt);
    if (ok) { this.writes++; this.patchCaches(ownerId, id, patch); }
    return ok;
  }

  // THE AGE OF A HELD EDIT NEVER REACHED THE SERVER (found building M048, 22 December 2026). The Store asks its adapter for this method and
  // replays the old way without it, and this wrapper, the one production uses, did not have it: an edit made at 9 AM and replayed at 5 PM
  // replaced a noon edit from another device. A refused edit is kept to compare (data/keptVersions.ts). One the record already says is not a
  // conflict, it is a replay whose first answer was lost, so it is answered "missing": nothing to say and nothing written.
  async applyIfOlder(ownerId: string, id: string, patch: ItemData, clientAt: number): Promise<"applied" | "stale" | "missing"> {
    if (!this.inner.applyIfOlder) return (await this.apply(ownerId, id, patch, undefined, clientAt)) ? "applied" : "missing";
    this.writes++;
    const outcome = await this.inner.applyIfOlder(ownerId, id, patch, clientAt);
    if (outcome === "applied") { this.writes++; this.patchCaches(ownerId, id, patch); }
    if (outcome !== "stale" || !this.keep) return outcome;
    const now = await this.inner.read(ownerId, id);
    return now && this.keep(ownerId, id, patch, now.data, clientAt) ? "stale" : "missing";
  }

  async del(ownerId: string, id: string, clientAt?: number): Promise<void> {
    this.writes++;
    await this.inner.del(ownerId, id, clientAt);
    this.writes++;
    this.dropFromCaches(ownerId, id);
  }

  async listForUser(ownerId: string, entityType?: string): Promise<Item[]> {
    // Whole-account reads (backup) never touch the cache.
    if (!entityType) return this.inner.listForUser(ownerId);

    const cached = readPreload(ownerId, entityType);
    if (cached) {
      // Answer stale, refresh in background. Errors are swallowed: the user
      // is looking at yesterday's list, which is exactly what SWR promises
      // when the network is down.
      const sentAt = this.writes;
      const checked = refreshStarted(entityType); // the page may say so (M055)
      const landed: { fresh: Item[] | null } = { fresh: null };
      const refresh = this.inner
        .listForUser(ownerId, entityType)
        .then((fresh) => {
          // A write landed while this was in flight. The fresh list predates
          // it, so writing it back would undo the user's own action.
          if (this.writes !== sentAt) return;
          const changed = listSignature(fresh) !== listSignature(cached);
          writePreload(ownerId, entityType, fresh);
          if (changed) this.onFresh?.(entityType);
          landed.fresh = fresh;
        })
        .catch(() => { /* stale stands until the network returns */ })
        .finally(checked);
      // WHAT HE FORGOT IS NOT HANDED BACK FROM AN OLD COPY (his pick M5, "Block retrieval immediately"; data/forgotten.ts). A list of what
      // HAiGEN remembers is the server's when the server answers inside a moment: his other phone forgot it, and this copy does not know.
      // Past the moment, or with no signal, the copy answers as every other list does, and the refresh goes on behind it.
      if (FORGET_KINDS.includes(entityType)) {
        await Promise.race([refresh, new Promise<void>((r) => setTimeout(r, FRESH_FIRST_MS))]);
        return landed.fresh ?? readPreload(ownerId, entityType) ?? cached;
      }
      return cached;
    }

    // A cold read has no cached copy to protect, but it can still be
    // overtaken: a write can land between the request going out and the
    // answer coming back. Same rule, same reason -- and the counter must be
    // read BEFORE the await, or it is comparing a value to itself.
    const coldSentAt = this.writes;
    const fresh = await this.inner.listForUser(ownerId, entityType);
    if (this.writes === coldSentAt) writePreload(ownerId, entityType, fresh);
    return fresh;
  }

  // The write-through maintenance. Cache keys are per type and we do not
  // know the type of an id, so patch/delete walk the types we have cached.
  private patchCaches(ownerId: string, id: string, patch: ItemData): void {
    this.eachCachedType(ownerId, (entityType, items) => {
      const idx = items.findIndex((i) => i.id === id);
      if (idx < 0) return null;
      const cur = items[idx]!;
      const next = [...items];
      // SCHED-F-01 (2026-09-05): merge exactly as the server does (null
      // clears, then strips), so the cached row is the shape the refresh
      // will bring back. A plain spread here used to SHOW a clear that the
      // wire had dropped, which is why the value "came back" on refresh.
      next[idx] = { ...cur, data: mergePatch(cur.data, patch), serverTime: Date.now() };
      return next;
    });
  }

  private dropFromCaches(ownerId: string, id: string): void {
    this.eachCachedType(ownerId, (entityType, items) =>
      items.some((i) => i.id === id) ? items.filter((i) => i.id !== id) : null,
    );
  }

  private eachCachedType(ownerId: string, fn: (entityType: string, items: Item[]) => Item[] | null): void {
    for (const t of KNOWN_TYPES) {
      const items = readPreload(ownerId, t);
      if (!items) continue;
      const next = fn(t, items);
      if (next) writePreload(ownerId, t, next);
    }
  }

  async getSubscriptionTier(): Promise<string> {
    return this.inner.getSubscriptionTier();
  }
}

// PLUMB-F-03 (2026-09-05): every entity type this build knows about, taken
// from the one registry (backup/entityRegistry.ts) rather than a second
// hand-typed list. The old list here held 15 of 33 types and its own comment
// promised a missing type "just skips write-through", which is only true
// when nothing is cached for it: a deleted strand, decision, learned rule,
// metric log, chat message, health log or file row stayed in its preload
// cache, so the next list showed it again until a refresh happened to win.
// One import, and the next new type cannot be missed.
export const KNOWN_TYPES: readonly string[] = ALL_ENTITY_TYPES;

/** The cached list with these rows merged in: a row whose id is already there is replaced in place, the rest are appended. */
export function upsertRows(cached: Item[], rows: Item[]): Item[] {
  const next = [...cached];
  for (const r of rows) {
    const idx = next.findIndex((i) => i.id === r.id);
    if (idx >= 0) next[idx] = r; else next.push(r);
  }
  return next;
}
