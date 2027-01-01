import { removeFiled, type Filing } from "../data/trashLinks";
import type { Store, ItemData } from "@core";
import { ENTITY_PROJECT, type Project, type ProjectData } from "./types";
import { normalizeProject, needsRepair } from "./backfill";

type Emit = (e: { type: "entity.created" | "entity.updated" | "entity.deleted"; entityType: string; entityId: string }) => void;

const localISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export class ProjectsService {
  constructor(private store: Store, private ownerId: string, private onEvent: Emit = () => {}) {}
  // BACKFILL ON READ (2026-08-21). Older records are missing fields the app
  // now assumes: a project with no status crashed its own detail page, and a
  // project with no order sorted by NaN. Normalising here repairs every
  // record everywhere at once, with no migration to half-run. The repair is
  // written back quietly, once, and never blocks the read.
  async list(): Promise<Project[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_PROJECT);
    const out = items.map((i, idx) => {
      const raw = i.data as unknown as ProjectData;
      const data = normalizeProject(raw, idx);
      if (data !== raw) void this.store.update(this.ownerId, i.id, data as unknown as ItemData).catch(() => {});
      return { id: i.id, data };
    });
    const order = { active: 0, on_hold: 1, done: 2 };
    return out.sort((a, b) => order[a.data.status] - order[b.data.status] || (a.data.order ?? 0) - (b.data.order ?? 0) || a.data.title.localeCompare(b.data.title));
  }
  async get(id: string): Promise<Project | null> {
    const it = await this.store.read(this.ownerId, id);
    if (!it) return null;
    const raw = it.data as unknown as ProjectData;
    const data = normalizeProject(raw);
    if (needsRepair(raw)) void this.store.update(this.ownerId, it.id, data as unknown as ItemData).catch(() => {});
    return { id: it.id, data };
  }
  // LIFE-F-25 (2026-09-05): `id` is for Undo of a delete. Without it the
  // project came back under a new id and the tasks filed under it all read
  // "No project", so the Undo restored the record and quietly lost its work.
  // NotesService.restoreNote set the pattern; Store.create takes the id.
  async create(data: ProjectData, id?: string): Promise<string | null> {
    if (!data.title.trim()) return null;
    const newId = await this.store.create(this.ownerId, ENTITY_PROJECT, { ...data, title: data.title.trim() } as unknown as ItemData, id);
    this.onEvent({ type: "entity.created", entityType: ENTITY_PROJECT, entityId: newId });
    return newId;
  }
  async update(id: string, patch: Partial<ProjectData>): Promise<boolean> {
    const p = await this.get(id); if (!p) return false;
    const next = { ...p.data, ...patch }; if (typeof next.title === "string") next.title = next.title.trim();
    // Stamped at the one door every caller uses (audit 2026-08-25): a
    // project closed without a date is a closure no month can claim.
    if (next.status === "done" && p.data.status !== "done" && !next.closedOn) {
      next.closedOn = localISO();
    }
    await this.store.update(this.ownerId, id, next as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_PROJECT, entityId: id });
    return true;
  }
  async remove(id: string, filing?: Filing): Promise<void> { await removeFiled(this.store, this.ownerId, id, filing); this.onEvent({ type: "entity.deleted", entityType: ENTITY_PROJECT, entityId: id }); }
}
