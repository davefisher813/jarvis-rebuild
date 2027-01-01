import { removeFiled, type Filing } from "../data/trashLinks";
import type { Store, ItemData } from "@core";
import { ENTITY_GOAL, type Goal, type GoalData } from "./types";

type Emit = (e: { type: "entity.created" | "entity.updated" | "entity.deleted"; entityType: string; entityId: string }) => void;

const localISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export class GoalService {
  constructor(private store: Store, private ownerId: string, private onEvent: Emit = () => {}) {}
  async list(): Promise<Goal[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_GOAL);
    return items.map((i) => ({ id: i.id, data: i.data as unknown as GoalData }))
      .sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0) || a.data.title.localeCompare(b.data.title));
  }
  async get(id: string): Promise<Goal | null> { const it = await this.store.read(this.ownerId, id); return it ? { id: it.id, data: it.data as unknown as GoalData } : null; }
  // LIFE-F-25 (2026-09-05): `id` is for Undo of a delete. Without it the goal
  // came back under a new id and every project filed under it read as
  // unfiled, so the Undo restored the record and quietly lost its links.
  // NotesService.restoreNote set the pattern; Store.create takes the id.
  async create(data: GoalData, id?: string): Promise<string | null> {
    if (!data.title.trim()) return null;
    const newId = await this.store.create(this.ownerId, ENTITY_GOAL, { ...data, title: data.title.trim() } as unknown as ItemData, id);
    this.onEvent({ type: "entity.created", entityType: ENTITY_GOAL, entityId: newId });
    return newId;
  }
  async update(id: string, patch: Partial<GoalData>): Promise<boolean> {
    const g = await this.get(id); if (!g) return false;
    const next = { ...g.data, ...patch }; if (typeof next.title === "string") next.title = next.title.trim();
    // The achieved date, stamped at the ONE door every caller uses (audit
    // 2026-08-25): without it a crossing has no month, and the monthly
    // report cannot name what moved. First achievement keeps its date.
    if (next.state === "achieved" && g.data.state !== "achieved" && !next.achievedOn) {
      next.achievedOn = localISO();
    }
    await this.store.update(this.ownerId, id, next as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_GOAL, entityId: id });
    return true;
  }
  async remove(id: string, filing?: Filing): Promise<void> { await removeFiled(this.store, this.ownerId, id, filing); this.onEvent({ type: "entity.deleted", entityType: ENTITY_GOAL, entityId: id }); }
}
