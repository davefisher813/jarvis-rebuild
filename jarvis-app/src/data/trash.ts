import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemData, Store } from "@core";
import { ENTITY_TASK } from "../notes/types";
import { ENTITY_EVENT } from "../schedule/types";
import { ENTITY_PROJECT } from "../projects/types";
import { ENTITY_GOAL } from "../life/types";
import { ENTITY_PERSON } from "../people/types";
import { ENTITY_DECISION } from "../decisions/types";
import { ENTITY_MONEY_BILL } from "../money/ledger/types";

// DELETED, AND STILL HIS TO TAKE BACK (M050 "Confirm > Move to trash > Restore available"; Dave, 22 December 2026: where a pick and the
// current app disagree, the pick wins). Notes carry their own deleted date and keep their own view. Everything else is really deleted, so
// no reader, count or search has to learn to look past it, and what goes in the trash is a copy: the record as it was, one row in
// scalar_setting under its own id, which the account's rules already keep to its owner and account deletion already erases. Nothing here
// needs a new table. Thirty days, like the notes.
export const TRASH_DAYS = 30;
export const TRASH_TYPES: readonly string[] = [ENTITY_TASK, ENTITY_EVENT, ENTITY_PROJECT, ENTITY_GOAL, ENTITY_MONEY_BILL, ENTITY_PERSON, ENTITY_DECISION];

export interface TrashEntry { id: string; entityType: string; data: ItemData; deletedAt: string }

const TABLE = "scalar_setting";
const PREFIX = "trash.";
/** What has not reached the account yet (offline), or everything where there is no account. Per owner. */
const LOCAL = "jarvis.trash.v1";

const read = (key: string): TrashEntry[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? (v as TrashEntry[]) : []; } catch { return []; }
};

export class TrashService {
  private readonly key: string;
  constructor(private readonly client: SupabaseClient | null, private readonly ownerId: string, private readonly store: Store) { this.key = `${LOCAL}.${ownerId}`; }

  private local(next: TrashEntry[]): void { try { localStorage.setItem(this.key, JSON.stringify(next)); } catch { /* private mode, or full */ } }
  private fresh(e: TrashEntry): boolean { return Date.now() - Date.parse(e.deletedAt) < TRASH_DAYS * 86_400_000; }

  /** Best effort and never thrown: a delete that worked is not a failure because its copy could not be kept. */
  async keep(e: TrashEntry): Promise<void> {
    this.local([e, ...read(this.key).filter((x) => x.id !== e.id && this.fresh(x))]);
    await this.sync();
  }

  /** Sends up what is only on this phone, and clears what is past its thirty days. */
  private async sync(): Promise<void> {
    if (!this.client) return;
    try {
      for (const e of read(this.key)) {
        const { error } = await this.client.from(TABLE).upsert({ owner_id: this.ownerId, key: PREFIX + e.id, value: e }, { onConflict: "owner_id,key" });
        if (error) return;
        this.local(read(this.key).filter((x) => x.id !== e.id));
      }
      await this.client.from(TABLE).delete().eq("owner_id", this.ownerId).like("key", PREFIX + "%").lt("updated_at", new Date(Date.now() - TRASH_DAYS * 86_400_000).toISOString());
    } catch { /* offline: it goes up with the next delete, or when the Trash is opened */ }
  }

  /** Newest first. Throws when the account cannot be read, so the page never says Empty about a trash it could not see. */
  async list(): Promise<TrashEntry[]> {
    await this.sync();
    const rows = new Map<string, TrashEntry>();
    if (this.client) {
      const { data, error } = await this.client.from(TABLE).select("value").eq("owner_id", this.ownerId).like("key", PREFIX + "%");
      if (error) throw new Error("The trash could not be read");
      for (const r of (data ?? []) as { value: TrashEntry }[]) if (r.value?.id) rows.set(r.value.id, r.value);
    }
    for (const e of read(this.key)) rows.set(e.id, e);
    // What an Undo already brought back is not in the trash, whether or not its copy was cleared at the time.
    const live = new Set<string>();
    for (const type of new Set([...rows.values()].map((e) => e.entityType))) for (const i of await this.store.listForUser(this.ownerId, type)) live.add(i.id);
    return [...rows.values()].filter((e) => this.fresh(e) && !live.has(e.id)).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  /** The record as it was, under its own id, so everything that still points at it finds it. */
  async restore(e: TrashEntry): Promise<void> {
    await this.store.create(this.ownerId, e.entityType, e.data, e.id);
    await this.forget(e.id);
  }

  async forget(id: string): Promise<void> {
    this.local(read(this.key).filter((x) => x.id !== id));
    if (!this.client) return;
    const { error } = await this.client.from(TABLE).delete().eq("owner_id", this.ownerId).eq("key", PREFIX + id);
    if (error) throw new Error("The trash could not be changed");
  }
}

let quiet = 0;
/** A rollback takes back rows it made a moment ago. Those were never his, so they are not trash. */
export async function withoutTrash<T>(run: () => Promise<T>): Promise<T> {
  quiet++;
  try { return await run(); } finally { quiet--; }
}

const wrapped = new WeakMap<Store, TrashService>();
/** Every service deletes through the one store, so the one store keeps the copies: no service can forget to, and none had to change. */
export function withTrash(store: Store, client: SupabaseClient | null, ownerId: string): TrashService {
  const had = wrapped.get(store);
  if (had) return had;
  const trash = new TrashService(client, ownerId, store);
  wrapped.set(store, trash);
  const del = store.delete.bind(store);
  const create = store.create.bind(store);
  store.delete = async (owner, id) => {
    const was = owner === ownerId && quiet === 0 ? await store.read(owner, id).catch(() => null) : null;
    await del(owner, id);
    if (was && TRASH_TYPES.includes(was.entityType)) void trash.keep({ id, entityType: was.entityType, data: was.data, deletedAt: new Date().toISOString() });
  };
  store.create = async (owner, type, data, id) => {
    const made = await create(owner, type, data, id);
    if (id && owner === ownerId && TRASH_TYPES.includes(type)) void trash.forget(id).catch(() => { /* list() looks past a record that is back */ });
    return made;
  };
  return trash;
}
