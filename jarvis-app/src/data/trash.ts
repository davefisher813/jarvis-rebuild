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

export interface TrashEntry { id: string; entityType: string; data: ItemData; deletedAt: string; /** What other records lost when this one went (below). Absent on a copy kept before 29 December 2026, and on a record nothing pointed at. */ links?: ClearedLink[] }

// THE LINKS COME BACK WITH IT (M050, 29 December 2026: "Restore brings a record back under its own id; links removed when it was deleted
// stay removed"). Deleting a project takes it off its tasks, a goal off its projects, a contact off their tasks and decisions, a newer
// decision off the one it replaced, a bill off the transaction that paid it: each is a field on ANOTHER record, cleared so nothing points
// at a row that is gone (projects/unfile.ts and its siblings). Whoever clears one says so here (`cleared`), the copy in the Trash keeps
// the list, and a Restore puts each one back by the one rule:
//   only when the other record is still there, and only when that field is still empty.
// A task he has since filed under another project stays where he put it: a restore never writes over a newer choice. What came back and
// what could not is counted and said in the receipt (`linksBackWords`). An Undo of the delete goes by the same rule (the refile functions).
// It is the JSONB field that is written, never item_link: that table is a projection of these fields (0060).

/** One link another record lost: which record, which field, and what the field held. */
export interface ClearedLink {
  on: string;
  field: string;
  /** The id the field held; or, for a record that keeps a LIST of links (a decision's `links`), the one entry that was taken out. */
  was: string | { type: string; id: string; label: string };
  /** A ledger record keeps its own history: the words of the line it gets when the link comes back. */
  log?: string;
}
/** What a restore did with the links: put back, left alone because the field holds something newer, and those whose record is gone. */
export interface LinksBack { back: number; changed: number; gone: number; /** A write that did not go through: said as it is, never as "changed". */ failed?: number }
export const NO_LINKS: LinksBack = { back: 0, changed: 0, gone: 0 };

/** "2 Links Restored · 1 Was Changed Since". Empty when the record had no links to bring back, so a plain restore says what it always said. */
export function linksBackWords(r: LinksBack): string {
  const out: string[] = [], n = (k: number) => `${k} Link${k === 1 ? "" : "s"}`, lead = (k: number) => (out.length ? String(k) : n(k));
  if (r.back) out.push(`${n(r.back)} Restored`);
  if (r.changed) out.push(`${lead(r.changed)} ${r.changed === 1 ? "Was" : "Were"} Changed Since`);
  if (r.gone) out.push(`${lead(r.gone)} ${r.gone === 1 ? "Was" : "Were"} Deleted Since`);
  if (r.failed) out.push(`${lead(r.failed)} Could Not Be Saved`);
  return out.join(" \u00b7 ");
}

// Said a moment before the delete itself, by whoever clears the link; picked up by the delete (withTrash). Held in memory only, and not
// for long: an unfiling whose delete then failed must not be credited to a later delete of the same record.
const CLEARED_FOR_MS = 120_000;
const clearedFor = new Map<string, { at: number; links: ClearedLink[] }>();
/** A link was just taken off another record because `goneId` is being deleted. */
export function cleared(goneId: string, link: ClearedLink): void {
  if (!goneId || !link.on || quiet > 0) return;
  const had = clearedFor.get(goneId), live = had && Date.now() - had.at < CLEARED_FOR_MS ? had.links : [];
  clearedFor.set(goneId, { at: Date.now(), links: [...live.filter((l) => !(l.on === link.on && l.field === link.field)), link] });
}
function takeCleared(goneId: string): ClearedLink[] {
  const had = clearedFor.get(goneId);
  clearedFor.delete(goneId);
  return had && Date.now() - had.at < CLEARED_FOR_MS ? had.links : [];
}

const empty = (v: unknown): boolean => v === undefined || v === null || v === "";
type Linked = { type: string; id: string; label: string };
const listOf = (d: Record<string, unknown>): Linked[] =>
  Array.isArray(d.links) && d.links.length ? d.links as Linked[]
    : typeof d.linkedType === "string" && typeof d.linkedId === "string" ? [{ type: d.linkedType, id: d.linkedId, label: typeof d.linkedLabel === "string" ? d.linkedLabel : "" }] : [];

/** THE ONE RULE, for a Restore and for an Undo: each link goes back only onto a record that is still there, into a field that is still
 *  empty. A field that already holds this very link again is left as it is and counted as nothing. Never thrown past one link: a write
 *  that fails is one that did not come back. */
export async function putLinksBack(store: Store, ownerId: string, links: readonly ClearedLink[] | undefined, told?: (entityType: string, id: string) => void): Promise<LinksBack> {
  const r: LinksBack = { ...NO_LINKS };
  for (const l of links ?? []) {
    try {
      const other = await store.read(ownerId, l.on);
      if (!other) { r.gone++; continue; }
      const d = other.data as Record<string, unknown>;
      if (typeof l.was === "string") {
        const cur = d[l.field];
        if (cur === l.was) continue;
        if (!empty(cur)) { r.changed++; continue; }
        const history = l.log && Array.isArray(d.history) ? { history: [...d.history, { at: new Date().toISOString(), by: "user", action: l.log, changes: { [l.field]: { to: l.was } } }] } : {};
        await store.update(ownerId, other.id, { [l.field]: l.was, ...history } as ItemData);
      } else {
        const was = l.was, cur = listOf(d);
        if (cur.some((x) => x.type === was.type && x.id === was.id)) continue;
        const next = [...cur, was];
        await store.update(ownerId, other.id, { links: next, linkedType: next[0]!.type, linkedId: next[0]!.id, linkedLabel: next[0]!.label } as unknown as ItemData);
      }
      r.back++;
      told?.(other.entityType, other.id);
    } catch { r.failed = (r.failed ?? 0) + 1; }
  }
  return r;
}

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
/** Whose folders its files stand in: its own, and the earlier line's whose picture it took on when it was sent in place of that one (chat/inPlaceOf.ts). */
const folders = (e: Pick<TrashEntry, "id" | "data">): string[] =>
  [...new Set([e.id, ...(e.data.files as { of?: unknown }[]).flatMap((f) => (typeof f.of === "string" ? [f.of] : []))])];
const ids = (key: string): string[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
};

const read = (key: string): TrashEntry[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? (v as TrashEntry[]) : []; } catch { return []; }
};

export class TrashService {
  private readonly key: string;
  private readonly owedKey: string;
  private filesGo?: FilesGo;
  private told?: (entityType: string, id: string) => void;
  private settling: Promise<void> | null = null;
  constructor(private readonly client: SupabaseClient | null, private readonly ownerId: string, private readonly store: Store) {
    this.key = `${LOCAL}.${ownerId}`;
    this.owedKey = `${OWED_FILES}.${ownerId}`;
  }

  private local(next: TrashEntry[]): void { try { localStorage.setItem(this.key, JSON.stringify(next)); } catch { /* private mode, or full */ } }
  private fresh(e: TrashEntry): boolean { return Date.now() - Date.parse(e.deletedAt) < TRASH_DAYS * 86_400_000; }

  /** Who is told that another record changed because a link came back to it, so an open page draws it. Set once, by the provider. */
  tells(told: (entityType: string, id: string) => void): void { this.told = told; }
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
    this.owe(old.filter(carried).flatMap(folders));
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
    this.owe(((data ?? []) as { value: TrashEntry | null }[]).flatMap((r) => (r.value?.id && carried(r.value) ? folders(r.value) : [])));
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
    return [...rows.values()].filter((e) => this.fresh(e) && !live.has(e.id)).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  /** The record as it was, under its own id, so everything that still points at it finds it; then the links other records lost when it
   *  went, by the one rule (`putLinksBack`). The answer says how many came back and how many could not. A copy with no list of links (an
   *  older one, or a record nothing pointed at) comes back as it always did. */
  async restore(e: TrashEntry): Promise<LinksBack> {
    await this.store.create(this.ownerId, e.entityType, e.data, e.id);
    const links = await putLinksBack(this.store, this.ownerId, e.links, this.told);
    await this.forget(e.id);
    return links;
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
    if (carried(e)) this.owe(folders(e));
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
  store.delete = async (owner, id) => {
    const was = owner === ownerId && quiet === 0 ? await store.read(owner, id).catch(() => null) : null;
    await del(owner, id);
    const links = takeCleared(id);
    if (was && TRASH_TYPES.includes(was.entityType) && !isSample(was.data)) void trash.keep({ id, entityType: was.entityType, data: was.data, deletedAt: new Date().toISOString(), ...(links.length ? { links } : {}) });
  };
  store.create = async (owner, type, data, id) => {
    const made = await create(owner, type, data, id);
    if (id && owner === ownerId && TRASH_TYPES.includes(type)) void trash.forget(id).catch(() => { /* list() looks past a record that is back */ });
    return made;
  };
  return trash;
}
