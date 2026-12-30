import type { TasksService } from "./TasksService";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";

// For a task tick outside the main lists. A repeating task rolls forward, so
// Undo restores its date and completion history instead of ticking it again.
export async function toggleWithUndo(svc: TasksService, id: string, reload: () => Promise<void>): Promise<void> {
  const before = await svc.task(id).catch(() => null);
  const ok = await attemptWrite(async () => {
    if (!before || !(await svc.toggleDone(id))) throw new Error("Task not written");
  });
  if (ok && before) showToast({
    message: before.done ? "Task Reopened" : "Task Completed",
    actionLabel: "Undo",
    onAction: async () => {
      await attemptWrite(async () => {
        if (!(await svc.restoreCompletion(id, before))) throw new Error("Task not restored");
      });
      await reload();
    },
  });
  await reload();
}
