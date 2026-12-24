import type { Category } from "./types";
import { effectiveKind } from "./kinds";

// A PRIVATE AREA STAYS OUT OF SEARCH AND OUT OF WHAT THE AI READS (fine:96 "Exclude private spaces unless unlocked"; Dave, 22 December
// 2026: where a pick and the current app disagree, the pick wins). The mark is one field on the area. Its own page, its lists and the day
// still show it: this is about being found and being sent. Turning the switch off is the unlock.
//
// Which areas are private is remembered here as the areas are read (CategoriesService.list, which every one of these callers goes through
// first), so a caller that searches one kind of record without holding the areas still leaves the private ones out.
const KEY = "jarvis.areas.private.v1";
let ids: Set<string> | null = null;
const known = (): Set<string> => {
  if (ids) return ids;
  try { ids = new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]); } catch { ids = new Set(); }
  return ids;
};
export function rememberPrivateAreas(cats: readonly Pick<Category, "id" | "data">[]): void {
  const next = cats.filter((c) => c.data.private === true).map((c) => c.id);
  if (next.length === known().size && next.every((id) => known().has(id))) return;
  ids = new Set(next);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* read again with the areas next time */ }
}

/** Whether a record sits in a private area by its own link: a category, a contact's areas, or the areas a goal watches. */
export function inPrivateArea(data: object): boolean {
  if (known().size === 0) return false;
  const d = data as { category?: unknown; categoryIds?: unknown; tags?: unknown };
  return [d.category, ...(Array.isArray(d.categoryIds) ? d.categoryIds : []), ...(Array.isArray(d.tags) ? d.tags : [])].some((x) => typeof x === "string" && known().has(x));
}

/** His training and his health numbers carry no area of their own; they live in the Health area, so its mark is theirs. */
export const healthIsPrivate = (cats: readonly Pick<Category, "data">[]): boolean => cats.some((c) => c.data.private === true && effectiveKind(c.data) === "health");

type Rows = readonly { id: string; data: object }[];
interface Lists { categories?: Rows; projects?: Rows; tasks?: Rows; events?: Rows; notes?: Rows; people?: Rows; goals?: Rows; decisions?: Rows }

/** The same lists with everything in a private area left out: also what hangs off a private project, and a decision about any of it. */
export function withoutPrivate<T extends Lists>(lists: T): T {
  if (known().size === 0) return lists;
  const gone = new Set<string>(known());
  const keep = (rows: Rows | undefined, hidden: (d: Record<string, unknown>) => boolean): Rows | undefined =>
    rows?.filter((r) => {
      const out = gone.has(r.id) || inPrivateArea(r.data) || hidden(r.data as Record<string, unknown>);
      if (out) gone.add(r.id);
      return !out;
    });
  const link = (d: Record<string, unknown>) => typeof d.projectId === "string" && gone.has(d.projectId);
  const next: Lists = { categories: keep(lists.categories, () => false), projects: keep(lists.projects, () => false), goals: keep(lists.goals, () => false), people: keep(lists.people, () => false) };
  next.events = keep(lists.events, link);
  next.tasks = keep(lists.tasks, (d) => link(d) || (typeof d.eventId === "string" && gone.has(d.eventId)));
  next.notes = keep(lists.notes, () => false);
  next.decisions = keep(lists.decisions, (d) => (typeof d.linkedId === "string" && gone.has(d.linkedId)) || (Array.isArray(d.links) && (d.links as { id?: string }[]).some((l) => !!l.id && gone.has(l.id))));
  for (const k of Object.keys(next) as (keyof Lists)[]) if (next[k] === undefined) delete next[k];
  return { ...lists, ...next };
}
