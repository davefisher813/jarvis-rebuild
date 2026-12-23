import { FILTERS, type TaskFilter } from "./filters";

// WHERE HE LEFT THE TASKS LIST (M052 / fine:32, Dave, 22 December 2026: "Remember per screen"). The view, the Area and the grouping, per
// device. Sort order stays per area, as it was. A stored word this build does not know is ignored, never an empty list.
export type TasksGroupBy = "none" | "category" | "goal" | "due";
export interface TasksView { filter: TaskFilter; area: string; group: TasksGroupBy }
const KEY = "haigen.tasks.view.v1";
const GROUPS: readonly TasksGroupBy[] = ["none", "category", "goal", "due"];
const FRESH: TasksView = { filter: "today", area: "all", group: "none" };

export function readTasksView(): TasksView {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<TasksView>;
    return {
      filter: (FILTERS as string[]).includes(v.filter as string) ? v.filter! : FRESH.filter,
      area: typeof v.area === "string" && v.area ? v.area : FRESH.area,
      group: GROUPS.includes(v.group as TasksGroupBy) ? v.group! : FRESH.group,
    };
  } catch { return { ...FRESH }; }
}
export function writeTasksView(patch: Partial<TasksView>): void {
  try { window.localStorage.setItem(KEY, JSON.stringify({ ...readTasksView(), ...patch })); } catch { /* private mode: it opens on Today */ }
}
