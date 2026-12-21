// THE OPEN ROOM STAYS CURRENT (Alfred, 19 Dec: a new message showed only after leaving the Room and coming back). While the Room is
// on screen, visible and online, the hub is read again every ROOM_POLL_MS and once when the screen comes back into view. Only the hub
// is read, never the whole page; nothing runs while the Room is closed, hidden or offline; a failed read keeps what is shown. It is a
// view of the server's room, not background work (substrateBoundary law 5 names this file and why).

import { useEffect } from "react";
import { commitOf, recordArrival, type ArrivalKind } from "./roomTiming";
import { agentHub, roomJobs, type AgentHub, type RoomJobs, type RpcClient } from "./hubClient";

export const ROOM_POLL_MS = 15_000;

/** The four tables the Room is drawn from, published for realtime by 0081. */
export const ROOM_LIVE_TABLES = ["agent_room_message", "agent_checkin", "work_request", "work_stage"] as const;

/** The live half (0081, Build 1: "the card lands in under a second ... and Dave sees it on his phone"). A client that can open a realtime
 *  channel (the app's Supabase client; a test's fake cannot) hears a change to any of the Room's tables and reads the hub again at once.
 *  Realtime authorises each event under the same select policy as the REST read (owner only), and the event is only a signal: the screen
 *  is still drawn from the hub's own read. Until 0081 is applied the channel hears nothing and the 15-second read carries on. */
interface LiveClient {
  channel: (name: string) => { on: (...a: unknown[]) => unknown; subscribe: () => unknown };
  removeChannel: (c: unknown) => unknown;
}
const canListen = (c: unknown): c is LiveClient =>
  !!c && typeof (c as LiveClient).channel === "function" && typeof (c as LiveClient).removeChannel === "function";

/** `onJobs`, when given, takes the Room's job cards (0082) read beside the hub on every refresh; a read that fails keeps what is shown. */
export function useRoomRefresh(client: RpcClient | null, open: boolean, offline: boolean, onHub: (h: AgentHub) => void, everyMs: number = ROOM_POLL_MS,
  onJobs?: (j: RoomJobs) => void): void {
  useEffect(() => {
    if (!client || !open || offline) return;
    let on = true;
    // `timed`: a live event's commit time and kind, so the gap from the database's commit to this screen's paint is measured (roomTiming).
    const refresh = (timed?: { at: number; kind: ArrivalKind }) => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const painted = () => {
        if (timed && typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(() => recordArrival(timed.kind, Date.now() - timed.at)));
      };
      void agentHub(client).then((h) => { if (on && h.ok) { onHub(h.value); if (timed?.kind === "message") painted(); } });
      if (onJobs) void roomJobs(client).then((j) => { if (on && j.ok) { onJobs(j.value); if (timed?.kind === "job") painted(); } });
      else if (timed?.kind === "job") painted();
    };
    const id = setInterval(() => refresh(), everyMs);
    const live = canListen(client) ? (() => {
      try {
        const ch = client.channel("room-live");
        for (const table of ROOM_LIVE_TABLES) {
          // A change is a signal to read the hub again, nothing more (no timer: substrateBoundary allows the 15-second read only).
          ch.on("postgres_changes", { event: "*", schema: "public", table }, (payload: unknown) => {
            const at = (payload as { eventType?: string } | null)?.eventType === "INSERT" ? commitOf(payload) : null;
            const kind: ArrivalKind | null = table === "agent_room_message" ? "message" : table === "work_request" ? "job" : null;
            refresh(at !== null && kind ? { at, kind } : undefined);
          });
        }
        ch.subscribe();
        return ch;
      } catch { return null; }
    })() : null;
    const seen = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", seen);
    return () => {
      on = false; clearInterval(id); document.removeEventListener("visibilitychange", seen);
      if (live && canListen(client)) { try { void client.removeChannel(live); } catch { /* closing is best effort */ } }
    };
  }, [client, open, offline, onHub, everyMs, onJobs]);
}
