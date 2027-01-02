import type { WaitingService } from "../substrate/waiting/WaitingService";
import type { WaitingData } from "../substrate/waiting/types";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";

// HANDLED, FROM THE LINE (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense."). A swipe right on
// something he is waiting on does what Mark Handled does on its sheet (core/recordViews.tsx `settle`): his word settles it, what settled
// it is kept with it, and Undo reopens it. It is a second way and never the only one; nothing here sends anything to anybody.
export async function markHandled(svc: WaitingService, id: string, o: {
  /** Their answer on the thread, when the line was saying so: Handled then keeps WHICH message settled it. Absent, it is his word. */
  by?: WaitingData["evidence"];
  /** The lists that show it are read again, after the change and after its Undo. */
  after?: () => void | Promise<void>;
} = {}): Promise<boolean> {
  if (!(await attemptWrite(async () => { if (!(await svc.resolve(id, undefined, o.by))) throw new Error("not written"); }))) return false;
  await o.after?.();
  showToast({ message: "Marked Handled", actionLabel: "Undo", onAction: async () => { await attemptWrite(async () => { await svc.reopen(id); }); await o.after?.(); } });
  return true;
}
