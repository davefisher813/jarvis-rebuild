import { useSyncExternalStore } from "react";
import { useStore, useUserId } from "../data/NotesProvider";
import { isHeld, subscribeHeld } from "../data/heldRows";
import { entryHeld } from "../data/heldEntries";
import RowCtxAction from "./RowCtxAction";
import { showToast } from "./toast";

// A ROW WHOSE CHANGE IS STILL ON THE PHONE SAYS SO (M096 "Show pending beside each change > Retry"; fine:48; Dave, 22 December 2026). The
// row's one quiet text action, there only while the change is held; a tap tries the held changes again now. A synced row draws nothing.
function Mark({ held, what }: { held: boolean; what: string }) {
  const store = useStore();
  const retry = async () => {
    if (!store) return;
    if (navigator.onLine === false) { showToast({ message: "Still Offline · Syncs When You're Back" }); return; }
    try { await store.reconnect(); showToast({ message: "All Changes Synced" }); }
    catch { showToast({ error: true, message: "Couldn't Sync · Still Saved on This Phone" }); }
  };
  return <RowCtxAction when={held && !!store} label="Pending" ariaLabel={"Not Synced Yet, Try " + what + " Again"} onAct={() => void retry()} />;
}

export default function PendingMark({ id, what }: { id: string; what: string }) {
  return <Mark held={useSyncExternalStore(subscribeHeld, () => isHeld(id))} what={what} />;
}

/** The same mark for a thing that is an entry inside one record and never saves by itself: a set-aside (the profile's `envelopes`), a
 *  protected block (the routine's `protectedBlocks`). It is there while a held write of that record changes THIS entry (data/heldEntries.ts). */
export function PendingEntryMark({ entityType, field, id, what }: { entityType: string; field: string; id: string; what: string }) {
  const owner = useUserId();
  return <Mark held={useSyncExternalStore(subscribeHeld, () => entryHeld(owner, entityType, field, id))} what={what} />;
}
