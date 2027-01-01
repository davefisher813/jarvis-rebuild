import type { TasksService } from "./TasksService";
import type { TaskData } from "../notes/types";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";

// One day change from a task, its area, the calendar or a notification.
// A refused move earns no receipt. Undo restores the slip count and the
// previous source too, without overwriting a more recent change of day.
export async function moveWithUndo(
  svc: Pick<TasksService, "task" | "setDue" | "restoreMove">,
  id: string, day: string | null, message: string,
  reload?: () => Promise<unknown>,
  known?: TaskData,
): Promise<void> {
  const before = known ?? await svc.task(id).catch(() => null);
  const ok = await attemptWrite(async () => {
    if (!before || !(await svc.setDue(id, day))) throw new Error("Day not changed");
  });
  await reload?.();
  if (!ok || !before) return;
  offerUndoMove(svc, id, before, day, message, reload);
}

export function offerUndoMove(
  svc: Pick<TasksService, "task" | "restoreMove">, id: string, before: TaskData,
  day: string | null, message: string, reload?: () => Promise<unknown>, restored?: () => void,
): void {
  showToast({
    message, actionLabel: "Undo",
    onAction: async () => {
      await attemptWrite(async () => {
        const current = await svc.task(id);
        if (!current || (current.due ?? null) !== day) {
          showToast({ message: "Task Changed · Nothing Undone" });
          return;
        }
        if (!(await svc.restoreMove(id, before))) throw new Error("Day not restored");
        restored?.();
      });
      await reload?.();
    },
  });
}
