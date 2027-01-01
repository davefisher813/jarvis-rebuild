import { restoreFiling, type Filing } from "./trashLinks";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemData, Store } from "@core";
import { ENTITY_TASK } from "../notes/types";
import { ENTITY_EVENT } from "../schedule/types";
import { ENTITY_PROJECT } from "../projects/types";
import { ENTITY_GOAL } from "../life/types";
import { ENTITY_PERSON } from "../people/types";
import { ENTITY_DECISION } from "../decisions/types";
import { ENTITY_MONEY_BILL } from "../money/ledger/types";
import { ENTITY_ACCOUNT } from "../money/types";
import { ENTITY_MONEY_ACCOUNT, ENTITY_MONEY_SUB } from "../money/tracker";
import { ENTITY_CATEGORY } from "../categories/types";
import { ENTITY_CHAT } from "../chat/types";

// DELETED, AND STILL HIS TO TAKE BACK (M050 "Confirm > Move to trash > Restore available"; Dave, 22 December 2026: where a pick and the
// current app disagree, the pick wins). Notes carry their own deleted date and keep their own view. Everything else is really deleted, so
// no reader, count or search has to learn to look past it, and what goes in the trash is a copy: the record as it was, one row in
// scalar_setting under its own id, which the account's rules already keep to its owner and account deletion already erases. Nothing here
// needs a new table. Thirty days, like the notes.
export const TRASH_DAYS = 30;
/** How long after the app opens the Trash is looked over once (`tidy`). Well past the first screen: nothing he sees waits on it. */
export const TRASH_TIDY_MS = 20_000;
export const TRASH_TYPES: readonly string[] = [ENTITY_TASK, ENTITY_EVENT, ENTITY_PROJECT, ENTITY_GOAL, ENTITY_MONEY_BILL, ENTITY_PERSON, ENTITY_DECISION,
  // An area, an account and a subscription had the toast's Undo and nothing after it (31 December 2026, the basic-actions sweep). A payment
  // is not here: a receipt or a bill can be matched to it, and a copy put back whole would claim a match that is no longer there.
  ENTITY_CATEGORY, ENTITY_ACCOUNT, ENTITY_MONEY_ACCOUNT, ENTITY_MONEY_SUB];
/** The Tracker's made-up sample rows are nobody's, so taking them out is not a delete of his. */
const isSample = (d: ItemData): boolean => (d as { sample?: unknown }).sample === true;

export interface TrashEntry { filing?: Filing; retryFiling?: boolean; id: string; entityType: string; data: ItemData; deletedAt: string }

const TABLE = "scalar_setting";
const PREFIX = "trash.";
/** What has not reached the account yet (offline), or everything where there is no account. Per owner. */
const LOCAL = "jarvis.trash.v1";
// WHAT A MESSAGE CARRIED GOES WHEN THE MESSAGE IS GONE FOR GOOD, AND NOT BEFORE (27 December 2026). A message he deletes waits here with the
// names of what he sent with it, and the picture or file itself stays in his storage for as long as he can still take the message back.
// Once it ages out, or he taps Delete Forever, nothing can bring it back, so its file is owed a removal: the id is written here first, per
// owner, and taken off only when storage has said the file is gone. A removal that fails holds nothing up and is tried at the next look.
// Ids only: no word of his is in this list.
const OWED_FILES = "jarvis.trash.files.v1";
/** Removes everything a message carried. It throws when storage did not answer, so the removal is still owed. */
export type FilesGo = (messageId: string) => Promise<void>;
const carried = (e: Pick<TrashEntry, "entityType" | "data">): boolean => e.entityType === ENTITY_CHAT && Array.isArray(e.data.files) && e.data.files.length > 0;
const ids = (key: string): string[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
};

const read = (key: string): TrashEntry[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? (v as TrashEntry[]) : []; } catch { return []; }
};

export class TrashService {
  private readonly key: string;
  private restoring = new Set<string>();
  isRestoring(id: string) { return this.restoring.has(id); }
  private readonly owedKey: string;
  private filesGo?: FilesGo;
  private settling: Promise<void> | null = null;
  constructor(private readonly client: SupabaseClient | null, private readonly ownerId: string, private readonly store: Store) {
    this.key = `${LOCAL}.${ownerId}`;
    this.owedKey = `${OWED_FILES}.${ownerId}`;
  }

  private local(next: TrashEntry[]): void { try { localStorage.setItem(this.key, JSON.stringify(next)); } catch { /* private mode, or full */ } }
  private fresh(e: TrashEntry): boolean { return Date.now() - Date.parse(e.deletedAt) < TRASH_DAYS * 86_400_000; }

  /** Who removes a message's files from his storage. Set once, by the one place that holds the storage. */
  dropsFiles(go: FilesGo): void { this.filesGo = go; }
  /** The messages gone for good whose files are still in his storage. */
  filesOwed(): string[] { return ids(this.owedKey); }
  private owe(gone: readonly string[]): void {
    if (!gone.length) return;
    try { localStorage.setItem(this.owedKey, JSON.stringify([...new Set([...ids(this.owedKey), ...gone])])); } catch { /* private mode, or full: the file stays, which loses nothing of his */ }
  }
  private paid(id: string): void {
    const left = ids(this.owedKey).filter((x) => x !== id);
    try { if (left.length) localStorage.setItem(this.owedKey, JSON.stringify(left)); else localStorage.removeItem(this.owedKey); } catch { /* it is asked again, and a second removal removes nothing */ }
  }

  /** Removes what is owed. Never thrown and never in the way: a file that would not go is asked again at the next look. One run at a time. */
  private settle(): Promise<void> {
    if (this.settling) return this.settling;
    const run = (async () => {
      const go = this.filesGo;
      if (!go) return;
      for (const id of ids(this.owedKey)) {
        try {
          // Back in the conversation (an Undo that landed after Delete Forever was tapped): it is his again, and so is its file.
          if (await this.store.read(this.ownerId, id)) { this.paid(id); continue; }
          await go(id);
          this.paid(id);
        } catch { /* storage did not answer, or the conversation could not be read: still owed */ }
      }
    })().finally(() => { this.settling = null; });
    this.settling = run;
    return run;
  }

  /** What is only on this phone and past its thirty days leaves the list, and what it carried is owed its removal. */
  private age(): void {
    const all = read(this.key), old = all.filter((x) => !this.fresh(x));
    if (!old.length) return;
    this.owe(old.filter(carried).map((x) => x.id));
    this.local(all.filter((x) => this.fresh(x)));
  }

  /** Best effort and never thrown: a delete that worked is not a failure because its copy could not be kept. */
  async keep(e: TrashEntry): Promise<void> {
    this.age();
    this.local([e, ...read(this.key).filter((x) => x.id !== e.id)]);
    await this.sync();
  }

  /** The once-a-visit look: what is past its thirty days is cleared and the files of what is gone for good are removed. Never thrown. */
  async tidy(): Promise<void> { await this.sync(); }

  /** Sends up what is only on this phone, and clears what is past its thirty days. */
  private async sync(): Promise<void> {
    this.age();
    if (this.client) await this.account(this.client).catch(() => { /* offline: it goes up with the next delete, or when the Trash is opened */ });
    // After the purge and never before it: a file that will not go holds up nothing.
    void this.settle();
  }

  private async account(client: SupabaseClient): Promise<void> {
    for (const e of read(this.key)) {
      const { error } = await client.from(TABLE).upsert({ owner_id: this.ownerId, key: PREFIX + e.id, value: e }, { onConflict: "owner_id,key" });
      if (error) return;
      this.local(read(this.key).filter((x) => x.id !== e.id));
    }
    const before = new Date(Date.now() - TRASH_DAYS * 86_400_000).toISOString();
    // Read before it is cleared: a copy past its days is the only place that says the message carried a file. Unread, nothing is cleared
    // this time, so no file is ever left behind by a purge that did not know about it.
    const { data, error } = await client.from(TABLE).select("value").eq("owner_id", this.ownerId).like("key", PREFIX + "%").lt("updated_at", before);
    if (error) return;
    this.owe(((data ?? []) as { value: TrashEntry | null }[]).flatMap((r) => (r.value?.id && carried(r.value) ? [r.value.id] : [])));
    await client.from(TABLE).delete().eq("owner_id", this.ownerId).like("key", PREFIX + "%").lt("updated_at", before);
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
    return [...rows.values()].filter((e) => this.fresh(e) && (!live.has(e.id) || (e.retryFiling && e.filing))).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  /** The record as it was, under its own id, so everything that still points at it finds it. */
  async restore(e: TrashEntry): Promise<void> {
    if (!this.fresh(e)) throw new Error("This record has expired");
    if (this.restoring.has(e.id)) throw new Error("Restore in progress");
    this.restoring.add(e.id);
    try {
      if (e.filing) {
        // Keep the link receipt until every child has been considered. A
        // retry may resume after the parent was restored on another device.
        const parent = await this.store.read(this.ownerId, e.id);
        if (parent && (!e.retryFiling || parent.entityType !== e.entityType)) throw new Error("Record already exists");
        if (!parent) {
          await this.keep({ ...e, retryFiling: true });
          await this.store.create(this.ownerId, e.entityType, e.data, e.id);
        }
        await restoreFiling(this.store, this.ownerId, e.id, e.filing);
      } else await this.store.create(this.ownerId, e.entityType, e.data, e.id);
      await this.forget(e.id);
    } finally { this.restoring.delete(e.id); }
  }

  /** Takes the copy out of the Trash and nothing else: a Restore and an Undo end here, and what the record carried stays his. */
  async forget(id: string): Promise<void> {
    this.local(read(this.key).filter((x) => x.id !== id));
    if (!this.client) return;
    const { error } = await this.client.from(TABLE).delete().eq("owner_id", this.ownerId).eq("key", PREFIX + id);
    if (error) throw new Error("The trash could not be changed");
  }

  /** Delete Forever. The copy goes first; only once it is gone is what it carried owed its removal, so a copy that could not be deleted
   *  still has its file. Throws as `forget` does. `settled` is for a caller that wants to know the removal has been tried. */
  async gone(e: TrashEntry): Promise<{ settled: Promise<void> }> {
    await this.forget(e.id);
    if (carried(e)) this.owe([e.id]);
    return { settled: this.settle() };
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
  store.delete = async (owner, id, filing?: Filing) => {
    const was = owner === ownerId && quiet === 0 ? await store.read(owner, id).catch(() => null) : null;
    await del(owner, id);
    if (was && TRASH_TYPES.includes(was.entityType) && !isSample(was.data)) void trash.keep({ id, ...(filing ? { filing } : {}), entityType: was.entityType, data: was.data, deletedAt: new Date().toISOString() });
  };
  store.create = async (owner, type, data, id) => {
    const made = await create(owner, type, data, id);
    if (id && owner === ownerId && !trash.isRestoring(id) && TRASH_TYPES.includes(type)) void trash.forget(id).catch(() => { /* list() looks past a record that is back */ });
    return made;
  };
  return trash;
}
