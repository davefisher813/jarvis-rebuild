import type { Store, ItemData } from "@core";
import type { Unfiled } from "../categories/unfile";
import type { UnfiledFromGoal } from "../life/unfileGoal";
import type { UnfiledFromProject } from "../projects/unfile";
import type { UnfiledFromPerson } from "../people/unfile";
import { linksOf, type DecisionRecordData } from "../decisions/types";

export type Filing = { area: Unfiled } | { goal: UnfiledFromGoal } | { project: UnfiledFromProject } | { person: UnfiledFromPerson };

// The same unfiling receipt that powers immediate Undo travels with the deletion,
// never in a global "last deletion" slot. A store without Trash ignores it.
export function removeFiled(store: Store, owner: string, id: string, filing?: Filing) {
  const decorated: Store & { delete(owner: string, id: string, filing?: Filing): Promise<void> } = store;
  return decorated.delete(owner, id, filing);
}

export async function restoreFiling(store: Store, owner: string, id: string, filing: Filing) {
  // Never restore a whole child snapshot. Keep later edits, skip missing rows
  // and refuse a replacement parent or a changed set of tags.
  const change = async (child: string, type: string, patch: (d: ItemData) => object | null) => {
    const row = await store.read(owner, child);
    if (row?.entityType !== type) return;
    const fields = patch(row.data);
    if (fields) await store.update(owner, child, fields as ItemData);
  };
  const vacant = (field: string) => (d: ItemData) => d[field] ? null : { [field]: id };
  if ("project" in filing) {
    for (const t of filing.project.tasks) await change(t.id, "task", vacant("projectId"));
  } else if ("goal" in filing) {
    for (const p of filing.goal.projects) await change(p.id, "project", vacant("goalId"));
  } else if ("person" in filing) {
    for (const t of filing.person.tasks) await change(t.id, "task", vacant("personId"));
    for (const rec of filing.person.decisions) await change(rec.id, "decision_record", d => {
      const prior = linksOf(d as unknown as DecisionRecordData);
      if (prior.some(l => l.type === "person" && l.id === id)) return null;
      const links = [...prior, { type: "person", id, label: rec.label }];
      const first = links[0]!;
      return { links, linkedType: first.type, linkedId: first.id, linkedLabel: first.label };
    });
  } else {
    const a = filing.area;
    for (const [type, rows] of [["event", a.events], ["note", a.notes], ["project", a.projects]] as const)
      for (const r of rows) await change(r.id, type, vacant("category"));
    const same = (now: unknown[], before: string[]) => before.includes(id) &&
      JSON.stringify(now) === JSON.stringify(before.filter(x => x !== id));
    for (const t of a.tasks) await change(t.id, "task", d => {
      const now = [d.category, ...(Array.isArray(d.extraCategories) ? d.extraCategories : [])].filter(Boolean);
      return same(now, t.categories) ? { category: t.categories[0], extraCategories: t.categories.slice(1) } : null;
    });
    for (const p of a.people) await change(p.id, "person", d =>
      same(Array.isArray(d.categoryIds) ? d.categoryIds : [], p.categoryIds) ? { categoryIds: p.categoryIds } : null);
  }
}
