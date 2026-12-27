import { useCallback, useRef } from "react";
import { useAI } from "../ai/useAI";
import { useChat, useTasks } from "../data/NotesProvider";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";
import { showToast } from "../shared/toast";
import { askOf } from "./ask";
import { takeBack } from "./asks";
import type { ChatMessage } from "./ChatService";
import { undoRecord } from "./record";
import { useWrites } from "./tools/useChatTools";

// UNDO, FROM A PAGE THAT IS NOT THE CONVERSATION (Dave's order, 26 December 2026: "Everything it does is undoable"). Needs You and What HAiGEN May Do
// list what was done; the Undo beside a line there is the line's own, by the same road (asks.ts, takeBack), so it says the same thing in the
// conversation and on every device. A receipt an older build wrote goes back the way that build wrote it (record.ts).
export function useUndo(current: () => boolean, reload: () => Promise<unknown>): (m: ChatMessage) => Promise<void> {
  const ai = useAI(), chat = useChat(), tasks = useTasks(), { playBack } = useWrites(ai), at = useRef(new Set<string>());
  return useCallback(async (m) => {
    if (!askOf(m)) return undoRecord(m, chat, tasks, current, reload);
    if (at.current.has(m.id)) return;
    at.current.add(m.id);
    try {
      await takeBack({ now: Date.now, list: () => chat.list(), undo: playBack, revise: (id, text, provenance) => chat.revise(id, text, provenance) }, m.id);
      if (current()) await reload();
    } catch { showToast({ error: true, message: WRITE_FAILED_MESSAGE }); } finally { at.current.delete(m.id); }
  }, [chat, tasks, playBack, current, reload]);
}
