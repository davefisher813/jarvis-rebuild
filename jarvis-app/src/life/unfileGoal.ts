import type { ProjectsService } from "../projects/ProjectsService";
import { cleared, NO_LINKS, type LinksBack } from "../data/trash";

// WHAT DELETING A GOAL DOES TO ITS PROJECTS (2026-09-22).
//
// Same shape as unfileProject (projects/unfile.ts), one link up the chain:
// removeWithUndo's own comment says "deleting a goal orphans its projects."
// Undo repairs it only because the goal comes back under its own id; a
// delete that is never undone leaves every project's goalId aimed at a row
// that is gone. Named unfileGoal (not life/unfile.ts) so it is not mistaken
// for life/AreaService.ts's unrelated, UI-less life_area entity.

export interface UnfiledFromGoal {
  projects: { id: string }[];
}

/** Take the goal off every project that carries it. Returns what to put back. */
export async function unfileGoal(goalId: string, projects: ProjectsService): Promise<UnfiledFromGoal> {
  const out: UnfiledFromGoal = { projects: [] };
  if (!goalId) return out;
  for (const p of await projects.list()) {
    if (p.data.goalId !== goalId) continue;
    out.projects.push({ id: p.id });
    await projects.update(p.id, { goalId: undefined });
    // The copy in the Trash keeps what was cleared, so a Restore can put it back (M050; data/trash.ts).
    cleared(goalId, { on: p.id, field: "goalId", was: goalId });
  }
  return out;
}

/** Put back what unfileGoal took off, for Undo, by the Trash's own rule (M050, 29 December 2026): only onto a project that is still there
 *  and has no goal now. One he has since put under another goal is left where he put it, and counted. */
export async function refileGoal(goalId: string, prior: UnfiledFromGoal, projects: ProjectsService): Promise<LinksBack> {
  const r = { ...NO_LINKS };
  for (const p of prior.projects) {
    const now = await projects.get(p.id);
    if (!now) { r.gone++; continue; }
    if (now.data.goalId === goalId) continue;
    if (now.data.goalId) { r.changed++; continue; }
    if (await projects.update(p.id, { goalId })) r.back++; else r.gone++;
  }
  return r;
}
