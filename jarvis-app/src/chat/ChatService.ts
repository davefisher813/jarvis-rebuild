import { isDuplicateKey, type Store, type Item, type ItemData } from "@core";
import { ENTITY_CHAT, type ChatMessageData } from "./types";
import { COACH_THREAD } from "./coachThread";
import { waitingAsks } from "./ask";

export interface ChatMessage {
  id: string;
  data: ChatMessageData;
}

/** One of his separate chats, as the sidebar lists it: named by his first words in it. */
export interface ChatThread { id: string; title: string; last: string }

const LISTENERS = new WeakMap<Store, Map<string, Set<() => void>>>();
function earsFor(store: Store, owner: string): Set<() => void> {
  const byOwner = LISTENERS.get(store) ?? new Map<string, Set<() => void>>();
  LISTENERS.set(store, byOwner);
  const ears = byOwner.get(owner) ?? new Set<() => void>();
  byOwner.set(owner, ears);
  return ears;
}

/** How long the conversation waits on a save before it goes on without it. */
export const SAID_WAIT_MS = 1_200;
/** The promise's own answer, or `late()` once `ms` have gone by. 0 waits for it. */
function within<T>(p: Promise<T>, ms: number, late: () => T): Promise<T> {
  if (!ms) return p;
  return new Promise<T>((yes, no) => { const t = setTimeout(() => yes(late()), ms); p.then((v) => { clearTimeout(t); yes(v); }, (e) => { clearTimeout(t); no(e); }); });
}
/** The last read, for a moment when the next one is slow. One store is one signed-in user. */
const LAST = new WeakMap<Store, Item[]>();
/** Said, and on its way to being saved, or saved and not in a read yet. */
interface Said { data: ChatMessageData; saved: boolean; /** Its save, for a change to the same line to follow. */ landing?: Promise<unknown>; /** Which turn of the clock it landed on: a read begun before that has not seen it. */ landed?: number }
let turns = 0;
const SAVING = new WeakMap<Store, Map<string, Map<string, Said>>>();
function savingFor(store: Store, owner: string): Map<string, Said> {
  const byOwner = SAVING.get(store) ?? new Map<string, Map<string, Said>>();
  SAVING.set(store, byOwner);
  const mine = byOwner.get(owner) ?? new Map<string, Said>();
  byOwner.set(owner, mine);
  return mine;
}

// Chat history, stored per user as entities (addendum item 23). Deletable by
// ONE real button in Settings (clearAll), same pattern as the event-log
// delete commitment: deleted means deleted.
//
// ONE MAIN CONVERSATION, SEPARATE CHATS WHEN HE WANTS ONE (F6, Dave 2026-12-20: "Can it be like muse? A main chat but can create separate
// ones if necessary?"). A message of a separate chat carries that chat's id; the main conversation's messages carry none, so everything
// said before this is the main conversation. The service as given reads and writes them all (receipts and Undo look across every chat);
// `in(null)` is the main conversation and `in(id)` one chat.
export class ChatService {
  constructor(private store: Store, private ownerId: string, private thread?: string | null, private dropFiles?: (messageId: string) => Promise<void>) {
    this.listeners = earsFor(store, ownerId);
  }

  private listeners: Set<() => void>;
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  in(thread: string | null): ChatService { return new ChatService(this.store, this.ownerId, thread, this.dropFiles); }

  async list(): Promise<ChatMessage[]> {
    const saving = savingFor(this.store, this.ownerId), kept = LAST.get(this.store), began = ++turns;
    // With a list in hand, a slow read never empties or holds up the conversation: what is known is drawn, with what was said since.
    const items = await within(this.store.listForUser(this.ownerId, ENTITY_CHAT).then((fresh) => {
      LAST.set(this.store, fresh);
      for (const [id, m] of saving) if (m.saved && (m.landed ?? 0) < began) saving.delete(id);
      return fresh;
    }), kept ? SAID_WAIT_MS : 0, () => kept ?? []);
    const rows = items.map((i) => ({ id: i.id, data: saving.get(i.id)?.data ?? i.data as unknown as ChatMessageData }));
    const known = new Set(rows.map((r) => r.id));
    return [...rows, ...[...saving].filter(([id]) => !known.has(id)).map(([id, m]) => ({ id, data: m.data }))]
      .filter((m) => !m.data.receipt)
      .filter((m) => this.thread === undefined || (m.data.chat ?? null) === this.thread)
      .sort((a, b) => a.data.ts.localeCompare(b.data.ts));
  }

  /** His separate chats, the one used last first. The coach's has its own line in the sidebar, so it is not listed twice. */
  async threads(): Promise<ChatThread[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_CHAT);
    const by = new Map<string, ChatMessageData[]>();
    for (const i of items) {
      const d = i.data as unknown as ChatMessageData;
      if (d.chat && d.chat !== COACH_THREAD) by.set(d.chat, [...(by.get(d.chat) ?? []), d]);
    }
    return Array.from(by, ([id, rows]) => {
      const sorted = rows.sort((a, b) => a.ts.localeCompare(b.ts));
      const first = (sorted.find((r) => r.role === "user") ?? sorted[0]!).text.trim().split("\n")[0]!;
      return { id, title: first.length > 60 ? first.slice(0, 57).trimEnd() + "…" : first, last: sorted[sorted.length - 1]!.ts };
    }).sort((a, b) => b.last.localeCompare(a.last));
  }

  /** What is kept of a change once its chat is gone (R1): what was done, to which thing, when, and how it ended. */
  async receipts(): Promise<ChatMessage[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_CHAT);
    return items.map((i) => ({ id: i.id, data: i.data as unknown as ChatMessageData })).filter((m) => !!m.data.receipt);
  }

  // R1, "Keep minimal receipts" (Dave's picks, in the build 2026-12-22): the words go, and so does the way back; the record that a change was
  // made stays. The receipt is written before the message it stands for is deleted, so a failure between the two never loses the record.
  private async drop(rows: { id: string; data: unknown }[]) {
    const last = new Map<string, string>();
    for (const i of rows) {
      const d = i.data as ChatMessageData, op = d.provenance?.kind === "action" ? d.provenance.operation : undefined;
      if (op && !d.receipt) last.set(op.id, op.state === "undone" ? "undone" : last.get(op.id) ?? i.id);
    }
    for (const i of rows) {
      const d = i.data as ChatMessageData, op = d.provenance?.operation;
      if (op && last.get(op.id) === i.id) {
        const text = op.tool === "create_task" ? "Task Added" : op.tool === "update_task" ? "Task Changed" : "Change Saved";
        await this.store.create(this.ownerId, ENTITY_CHAT, { role: "jarvis", receipt: true, text, ts: d.ts, provenance: { kind: "action", operation: op } } as unknown as ItemData);
      }
      await this.store.delete(this.ownerId, i.id);
      if (d.files?.length) void this.dropFiles?.(i.id).catch(() => {});
    }
    this.listeners.forEach(fn => fn());
  }

  /** Deletes one separate chat, every message in it. The main conversation is never deleted here. */
  async deleteThread(id: string): Promise<void> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_CHAT);
    await this.drop(items.filter((i) => (i.data as unknown as ChatMessageData).chat === id));
  }

  async recordReads(messageId: string, reads: string[]) {
    const row = await this.store.read(this.ownerId, messageId);
    if (!row || row.entityType !== ENTITY_CHAT || row.data.role !== "user") throw new Error("Missing request");
    const prior = Array.isArray(row.data.reads) ? row.data.reads : [];
    if (await this.store.update(this.ownerId, messageId, { reads: [...prior, ...reads] }) === false) throw new Error("Receipt unavailable");
  }

  /** `id`: the page has drawn the line already under this id, so the saved one is the same line and never a second. `settled`: the save itself has answered, which
   *  can be after this one has. */
  async append(data: Omit<ChatMessageData, "ts">, id: string = crypto.randomUUID(), settled?: (saved: boolean) => void): Promise<string> {
    const full: ChatMessageData = { ...data, ...(this.thread ? { chat: this.thread } : {}), ts: new Date().toISOString() };
    // SAID IS SAID (23 December 2026). His words, and the answer to them, are in the conversation at once and do not wait on the network: a
    // save that has not come back in a moment goes on behind them. One the server refuses is taken out again and is the caller's to say.
    const saving = savingFor(this.store, this.ownerId);
    const said: Said = { data: full, saved: false };
    saving.set(id, said);
    const write = this.store.create(this.ownerId, ENTITY_CHAT, full as unknown as ItemData, id)
      // Our own id is there already: an earlier try landed and its answer was lost.
      .catch((e: unknown) => { if (isDuplicateKey(e)) return id; throw e; }).then((v) => { said.saved = true; said.landed = ++turns; settled?.(true); return v; });
    said.landing = write;
    write.catch(() => { saving.delete(id); settled?.(false); this.listeners.forEach(fn => fn()); });
    await within(write, SAID_WAIT_MS, () => id);
    this.listeners.forEach(fn => fn());
    return id;
  }

  /** WRITTEN FIRST, SHOWN AFTER (10/10 item 11: "Show Saved for later only after durable persistence"). For a line whose own words say
   *  something is saved: it is not in the conversation until the write has landed, on the server or in the phone's own queue. Throws when it does not. */
  async appendSaved(data: Omit<ChatMessageData, "ts">, id: string = crypto.randomUUID()): Promise<string> {
    const full: ChatMessageData = { ...data, ...(this.thread ? { chat: this.thread } : {}), ts: new Date().toISOString() };
    await this.store.create(this.ownerId, ENTITY_CHAT, full as unknown as ItemData, id).catch((e: unknown) => { if (isDuplicateKey(e)) return id; throw e; });
    this.listeners.forEach(fn => fn());
    return id;
  }

  /** What he sent with a line, once the bytes are in his storage. False: the line is still being saved. "gone": he deleted it. */
  async keepFiles(id: string, files: NonNullable<ChatMessageData["files"]>): Promise<boolean | "gone"> {
    if ((await this.store.update(this.ownerId, id, { files } as unknown as ItemData)) !== false) return true;
    return savingFor(this.store, this.ownerId).get(id)?.saved === false ? false : "gone";
  }

  /** The same line, said more truly ("Sent to Alfred" becomes "Alfred has it"; a card becomes its receipt). Every screen shows it at once and
   *  the save goes on behind it, after the line's own and after any change to it still on its way. It is tried three times. Throws when the line
   *  is gone, or when a save that answered in time was refused. */
  async revise(id: string, text: string, provenance: ChatMessageData["provenance"]): Promise<void> {
    const saving = savingFor(this.store, this.ownerId), was = saving.get(id);
    const base = was?.data ?? (LAST.get(this.store)?.find((i) => i.id === id)?.data ?? (await this.store.read(this.ownerId, id))?.data) as unknown as ChatMessageData | undefined;
    if (!base) throw new Error("Not saved");
    const next: Said = { data: { ...base, text, provenance }, saved: false };
    saving.set(id, next);
    this.listeners.forEach(fn => fn());
    const save = async () => {
      await was?.landing?.catch(() => {});
      // A newer version of the same line is on its way behind this one, with everything this one says: only that one is written.
      if (saving.get(id) !== next) return;
      for (let tries = 1; ; tries++) {
        try { if (await this.store.update(this.ownerId, id, { text, provenance } as unknown as ItemData) === false) throw new Error("Not saved"); return; }
        catch (e) { if (tries >= 3) throw e; await new Promise((r) => setTimeout(r, tries * 400)); }
      }
    };
    const write = save().then(() => { next.saved = true; next.landed = ++turns; });
    next.landing = write;
    write.catch(() => { if (saving.get(id) === next) { saving.delete(id); this.listeners.forEach(fn => fn()); } });
    await within(write, SAID_WAIT_MS, () => undefined);
  }

  /** The line as the server has it at this moment, and from here on every screen shows that. Null: it is gone. undefined: it could not be had in
   *  time, and what is on the screen stands. */
  async fresh(id: string): Promise<ChatMessage | null | undefined> {
    const saving = savingFor(this.store, this.ownerId);
    // A change of ours still on its way is newer than anything the server can say.
    if (saving.get(id)?.saved === false) return undefined;
    const row = await within(this.store.read(this.ownerId, id).then((r) => r, () => undefined), SAID_WAIT_MS, () => undefined);
    if (!row) return row;
    const data = row.data as unknown as ChatMessageData, had = saving.get(id)?.data ?? LAST.get(this.store)?.find((i) => i.id === id)?.data as unknown as ChatMessageData | undefined;
    if (JSON.stringify(had?.provenance) !== JSON.stringify(data.provenance)) { saving.set(id, { data, saved: true, landed: ++turns }); this.listeners.forEach(fn => fn()); }
    return { id: row.id, data };
  }

  /** Everything in his conversations still waiting on him, in every chat, oldest first (chat/ask.ts). */
  async asks(): Promise<ChatMessage[]> { return waitingAsks(await new ChatService(this.store, this.ownerId).list()); }

  // HIS OWN HAND ON ONE MESSAGE (26 December 2026). Each of these is one message, by id, in whichever chat it stands, and each tells the open
  // conversation at once. False: it is not there any more.
  /** A star, a pin, a reaction: set, or taken off with `undefined`. */
  async mark(id: string, fields: Pick<ChatMessageData, "star" | "pin" | "react">): Promise<boolean> {
    const row = await this.store.read(this.ownerId, id);
    if (!row || row.entityType !== ENTITY_CHAT) return false;
    // A field taken off is written as null, which the store keeps as "not set": an absent key would leave the old value standing.
    const next = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === undefined || (Array.isArray(v) && !v.length) ? null : v]));
    if (await this.store.update(this.ownerId, id, next as unknown as ItemData) === false) return false;
    this.listeners.forEach(fn => fn());
    return true;
  }

  /** His words, changed in place. The line says it was edited; `was` puts it back exactly (its Undo). */
  async edit(id: string, text: string, was?: { text: string; edited?: string }): Promise<boolean> {
    const row = await this.store.read(this.ownerId, id);
    if (!row || row.entityType !== ENTITY_CHAT || !text.trim()) return false;
    const fields = was ? { text: was.text, edited: was.edited ?? null } : { text: text.trim(), edited: new Date().toISOString() };
    if (await this.store.update(this.ownerId, id, fields as unknown as ItemData) === false) return false;
    this.listeners.forEach(fn => fn());
    return true;
  }

  /** One message, taken out of the conversation. The caller keeps the copy that goes to the Trash; a change it made keeps its bare receipt
   *  (R1), exactly as a deleted chat's does. What was sent with it is not deleted here: see `forget`. */
  async remove(id: string): Promise<ChatMessage | null> {
    const row = await this.store.read(this.ownerId, id);
    if (!row || row.entityType !== ENTITY_CHAT) return null;
    const d = row.data as unknown as ChatMessageData, op = d.provenance?.kind === "action" ? d.provenance.operation : undefined;
    if (op && !d.receipt) {
      const text = op.tool === "create_task" ? "Task Added" : op.tool === "update_task" ? "Task Changed" : "Change Saved";
      await this.store.create(this.ownerId, ENTITY_CHAT, { role: "jarvis", receipt: true, stoodFor: id, text, ts: d.ts, ...(d.chat ? { chat: d.chat } : {}), provenance: { kind: "action", operation: op } } as unknown as ItemData);
    }
    await this.store.delete(this.ownerId, id);
    LAST.set(this.store, (LAST.get(this.store) ?? []).filter((i) => i.id !== id));
    savingFor(this.store, this.ownerId).delete(id);
    this.listeners.forEach(fn => fn());
    return { id, data: d };
  }

  /** A removed message, back where it stood, under its own id. */
  async putBack(m: ChatMessage): Promise<void> {
    await this.store.create(this.ownerId, ENTITY_CHAT, m.data as unknown as ItemData, m.id).catch((e: unknown) => { if (!isDuplicateKey(e)) throw e; });
    await this.heard(m.id);
  }

  /** The bytes that went with a removed message, once its Undo has passed. */
  forget(id: string): void { void this.dropFiles?.(id).catch(() => {}); }

  /** Every message he starred, in every chat, the newest star first. */
  async starred(): Promise<ChatMessage[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_CHAT);
    return items.map((i) => ({ id: i.id, data: i.data as unknown as ChatMessageData })).filter((m) => !m.data.receipt && !!m.data.star)
      .sort((a, b) => (b.data.star ?? "").localeCompare(a.data.star ?? ""));
  }

  /** A message came back (Undo, or Restore on the Trash page): the bare receipt that stood in its place goes, and every open
   *  conversation reads again. Without this the change it made was said twice. */
  async heard(id?: string): Promise<void> {
    if (id) {
      const items = await this.store.listForUser(this.ownerId, ENTITY_CHAT).catch(() => [] as Item[]);
      for (const r of items) if ((r.data as unknown as ChatMessageData).stoodFor === id) await this.store.delete(this.ownerId, r.id).catch(() => {});
    }
    this.listeners.forEach(fn => fn());
  }

  // The Settings button. Hard deletes, every word; what was changed keeps its bare receipt.
  async clearAll(): Promise<number> {
    const items = (await this.store.listForUser(this.ownerId, ENTITY_CHAT)).filter((i) => !(i.data as unknown as ChatMessageData).receipt);
    await this.drop(items);
    return items.length;
  }
}
