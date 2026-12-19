// THE OPEN ROOM STAYS CURRENT (Alfred, 19 Dec: a new message showed only after leaving the Room and coming back). While the Room is
// on screen, visible and online, the hub is read again every ROOM_POLL_MS and once when the screen comes back into view. Only the hub
// is read, never the whole page; nothing runs while the Room is closed, hidden or offline; a failed read keeps what is shown. It is a
// view of the server's room, not background work (substrateBoundary law 5 names this file and why).

import { useEffect } from "react";
import { agentHub, type AgentHub, type RpcClient } from "./hubClient";

export const ROOM_POLL_MS = 15_000;

export function useRoomRefresh(client: RpcClient | null, open: boolean, offline: boolean, onHub: (h: AgentHub) => void, everyMs: number = ROOM_POLL_MS): void {
  useEffect(() => {
    if (!client || !open || offline) return;
    let on = true;
    const refresh = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void agentHub(client).then((h) => { if (on && h.ok) onHub(h.value); });
    };
    const id = setInterval(refresh, everyMs);
    const seen = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", seen);
    return () => { on = false; clearInterval(id); document.removeEventListener("visibilitychange", seen); };
  }, [client, open, offline, onHub, everyMs]);
}
