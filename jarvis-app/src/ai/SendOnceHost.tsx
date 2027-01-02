import { useEffect, useSyncExternalStore } from "react";
import RowActionSheet from "../shared/RowActionSheet";
import { SEND_ONCE, answerSendOnce, hostSendOnce, onSendOnce, sendOnceOpen } from "./sendOnce";

// The one question of ai/sendOnce.ts, drawn once by the shell with the app's own two-answer sheet (M029: Cancel first, the act at the
// right). Cancel holds the focus, so the safe answer is the default one. A tap outside, Escape and Cancel are all a no.
export default function SendOnceHost() {
  useEffect(() => hostSendOnce(), []);
  const open = useSyncExternalStore(onSendOnce, sendOnceOpen);
  if (!open) return null;
  // The sheet calls its cancel before the pick; the no waits one beat so a yes, when that is what he tapped, is the answer that stands.
  return (
    <RowActionSheet cancelFirst title={SEND_ONCE.says}
      onCancel={() => queueMicrotask(() => answerSendOnce(false))}
      actions={[{ label: SEND_ONCE.yes, onPick: () => answerSendOnce(true) }]} />
  );
}
