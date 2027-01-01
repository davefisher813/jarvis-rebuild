import type { TasksService } from "./TasksService";
import type { ReminderInfo, TaskData } from "../notes/types";
import { attemptWrite } from "../shared/guard";
import { savedToastText } from "../shared/saved";
import { showToast } from "../shared/toast";

// A reminder can be changed from several places. Only a successful write
// closes the form, and each receipt is bound to the record it changed.
export async function changeReminder(
  tasks: TasksService, id: string, write: () => Promise<boolean>,
  message: string, reload?: () => Promise<void>,
): Promise<boolean> {
  const before = await tasks.task(id).catch(() => null);
  const ok = await attemptWrite(async () => {
    if (!before?.reminder || !(await write())) throw new Error("Reminder not changed");
  });
  if (!ok || !before) return false;
  const after = await tasks.task(id).catch(() => null);
  if (after?.reminder) {
    showToast({
      message: savedToastText(message, "On This Device · Will Sync", tasks.pending()), actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => {
          if (!(await tasks.undoReminder(id, before, after))) showToast({ error: true, message: "Couldn’t Restore That Reminder · Check Reminders" });
        });
        await reload?.();
      },
    });
  } else showToast({ error: true, message: "Couldn’t Verify the Change · Check Reminders" });
  await reload?.();
  return true;
}

export function moveReminderWithUndo(
  tasks: TasksService, id: string, from: string, to: string, time: string, message: string, reload: () => Promise<void>,
) {
  return changeReminder(tasks, id, () => tasks.moveOccurrence(id, from, to, time), message, reload);
}

export function restoreReminderWithUndo(tasks: TasksService, id: string, date: string, reload: () => Promise<void>) {
  return changeReminder(tasks, id, () => tasks.restoreOccurrence(id, date), "Occurrence Restored", reload);
}

export async function saveReminder(
  tasks: TasksService, id: string | null, text: string, reminder: ReminderInfo,
  extra: { due: string | null; category: string; receipt: string }, reload: () => Promise<void>,
): Promise<boolean> {
  const { category, due, receipt } = extra;
  if (id !== null) return changeReminder(tasks, id, () => tasks.saveReminderDetails(id, text, reminder, due, category), receipt, reload);
  let created: string | null = null;
  const ok = await attemptWrite(async () => {
    created = await tasks.createTask(text, { reminder, category, due });
    if (!created) throw new Error("Reminder not created");
  });
  if (!ok || !created) return false;
  const savedId: string = created;
  const saved = await tasks.task(savedId).catch(() => null);
  if (saved) offerUndoAddition(tasks, savedId, saved, receipt, reload);
  else showToast({ error: true, message: "Couldn’t Verify the Change · Check Reminders" });
  await reload();
  return true;
}

// Undo an addition only while it is still the same record. An edit made in
// the meantime must never disappear with an older receipt.
export function offerUndoAddition(tasks: TasksService, id: string, saved: TaskData, message: string, reload?: () => Promise<void>, restored?: () => void): void {
  showToast({
    message: savedToastText(message, "On This Device · Will Sync", tasks.pending()), actionLabel: "Undo",
    onAction: async () => {
      await attemptWrite(async () => {
        const current = await tasks.task(id);
        if (!current || JSON.stringify(saved) !== JSON.stringify(current)) {
          showToast({ message: "Item Changed · Nothing Undone" });
          return;
        }
        await tasks.deleteTask(id);
        restored?.();
      });
      await reload?.();
    },
  });
}
