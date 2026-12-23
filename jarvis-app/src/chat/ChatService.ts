import type { Store, ItemData } from "@core";
import { ENTITY_CHAT, type ChatMessageData } from "./types";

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

// Chat history, stored per user as entities (addendum item 23). Deletable by
// ONE real button in Settings (clearAll), same pattern as the event-log
// delete commitment: deleted means deleted.
//
// ONE MAIN CONVERSATION, SEPARATE CHATS WHEN HE WANTS ONE (F6, Dave 2026-12-20: "Can it be like muse? A main chat but can create separate
// ones if necessary?"). A message of a separate chat carries that chat's id; the main conversation's messages carry none, so everything
// said before this is the main conversation. The service as given reads and writes them all (receipts and Undo look across every chat);
// `in(null)` is the main conversation and `in(id)` one chat.
export class ChatService {
  constructor(private store: Store, private ownerId: string, private thread?: string | null) {
    this.listeners = earsFor(store, ownerId);
  }

  private listeners: Set<() => void>;
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  in(thread: string | null): ChatService { return new ChatService(this.store, this.ownerId, thread); }

  async list(): Promise<ChatMessage[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_CHAT);
    return items
      .map((i) => ({ id: i.id, data: i.data as unknown as ChatMessageData }))
      .filter((m) => !m.data.receipt)
      .filter((m) => this.thread === undefined || (m.data.chat ?? null) === this.thread)
      .sort((a, b) => a.data.ts.localeCompare(b.data.ts));
  }

  /** His separate chats, the one used last first. */
  async threads(): Promise<ChatThread[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_CHAT);
    const by = new Map<string, ChatMessageData[]>();
    for (const i of items) {
      const d = i.data as unknown as ChatMessageData;
      if (d.chat) by.set(d.chat, [...(by.get(d.chat) ?? []), d]);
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

  async append(data: Omit<ChatMessageData, "ts">): Promise<string> {
    const full: ChatMessageData = { ...data, ...(this.thread ? { chat: this.thread } : {}), ts: new Date().toISOString() };
    const id = await this.store.create(this.ownerId, ENTITY_CHAT, full as unknown as ItemData);
    this.listeners.forEach(fn => fn());
    return id;
  }

  // The Settings button. Hard deletes, every word; what was changed keeps its bare receipt.
  async clearAll(): Promise<number> {
    const items = (await this.store.listForUser(this.ownerId, ENTITY_CHAT)).filter((i) => !(i.data as unknown as ChatMessageData).receipt);
    await this.drop(items);
    return items.length;
  }
}
