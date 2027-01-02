// The open Room reads on a realtime change, on joining again and when he comes back or pulls to refresh.
// A quiet Room asks nothing. Only a read that failed gets one retry, and a stalled read says it is behind.
import { useEffect, useRef } from "react";
import { commitOf, endVisit, noteAnnounced, noteClock, noteRead, recordArrival, type ArrivalKind } from "./roomTiming";
import { liveClosed, liveDown, liveUp } from "../box/trace";
import { agentHub, roomJobs, roomState, type AgentHub, type RoomJobs, type RoomState, type RpcClient } from "./hubClient";
import { PULLED } from "../shared/useTouchMoves";

const RETRY_MS = 3_000, SLOW_MS = 6_000;

/** The four tables the Room is drawn from, published for realtime by 0081. */
export const ROOM_LIVE_TABLES = ["agent_room_message", "agent_checkin", "work_request", "work_stage"] as const;

export interface RoomFreshness { behind: boolean; live: boolean; readAt: number | null; refresh?: () => void }

/** Realtime authorises events under the same select policy as the REST read (owner only). Each event is only a signal.
 *  The screen is always drawn from the hub's own read. */
export interface LiveClient {
  channel: (name: string) => { on: (...a: unknown[]) => unknown; subscribe: (cb?: (status: string) => void) => unknown };
  removeChannel: (c: unknown) => unknown;
}
export const canListen = (c: unknown): c is LiveClient =>
  !!c && typeof (c as LiveClient).channel === "function" && typeof (c as LiveClient).removeChannel === "function";

/** The Hub's first load or an alert's read can finish after a live update. Share the order across all three. */
function roomReads() {
  let asked = 0;
  const drawn = { hub: 0, jobs: 0, state: 0 };
  return () => {
    const n = ++asked;
    return (what: keyof typeof drawn) => {
      if (n < drawn[what]) return false;
      drawn[what] = n;
      return true;
    };
  };
}

export function useRoomRefresh(client: RpcClient | null, open: boolean, offline: boolean, onHub: (h: AgentHub) => void,
  onJobs?: (j: RoomJobs) => void, onState?: (s: RoomState) => void, onFresh?: (f: RoomFreshness) => void) {
  const nextRead = useRef(roomReads()).current;
  useEffect(() => {
    if (!client || !open || offline) return;
    let on = true, asked = 0;
    let retry: ReturnType<typeof setTimeout> | undefined, slow: ReturnType<typeof setTimeout> | undefined;
    const fresh: RoomFreshness = { behind: false, live: false, readAt: null };
    const tell = (f: Partial<RoomFreshness>) => {
      if (!on) return;
      Object.assign(fresh, f);
      onFresh?.({ ...fresh });
    };
    // An insert signal alone is not an arrival. A newer read may win the race, so
    // keep its time until a snapshot actually includes that row. Count a replay once.
    const inserts: Record<ArrivalKind, Map<string, number | null>> = { message: new Map(), job: new Map() };
    const painted = (kind: ArrivalKind, rows: readonly { id: string }[]) => {
      if (typeof requestAnimationFrame !== "function") return;
      const times = inserts[kind];
      for (const { id } of rows) {
        const at = times.get(id);
        if (at == null) continue;
        times.set(id, null);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (on && document.visibilityState !== "hidden") recordArrival(kind, Date.now() - at);
        }));
      }
    };
    const refresh = (retrying = false) => {
      if (!on || document.visibilityState === "hidden") return;
      const n = ++asked, current = nextRead();
      clearTimeout(retry);
      clearTimeout(slow);
      slow = setTimeout(() => tell({ behind: true }), SLOW_MS);
      void agentHub(client).then((h) => {
        if (!on) return;
        if (n === asked) clearTimeout(slow);
        if (!h.ok || !Array.isArray(h.value?.room)) {
          if (n !== asked) return;
          if (retrying) tell({ behind: true });
          else retry = setTimeout(() => refresh(true), RETRY_MS);
          return;
        }
        if (!current("hub")) return;
        tell({ ...(n === asked ? { behind: false } : {}), readAt: Date.now() });
        noteRead(h.value.room.filter((m) => m.from_kind === "agent").map((m) => m.id));
        onHub(h.value); painted("message", h.value.room);
      });
      const t0 = Date.now();
      if (onState) void roomState(client).then((r) => {
        if (on && r.ok && r.value && current("state")) { noteClock(Date.parse(r.value.at), t0, Date.now()); onState(r.value); }
      });
      if (onJobs) void roomJobs(client).then((j) => {
        if (!on || !j.ok || !current("jobs")) return;
        onJobs(j.value);
        painted("job", [...(j.value.waiting ?? []), ...(j.value.settled ?? [])]);
      });
    };
    tell({ refresh: () => refresh() });
    const live = canListen(client) ? (() => {
      try {
        const ch = client.channel("room-live");
        for (const table of ROOM_LIVE_TABLES) {
          ch.on("postgres_changes", { event: "*", schema: "public", table }, (payload: unknown) => {
            if (!on) return;
            const at = (payload as { eventType?: string } | null)?.eventType === "INSERT" ? commitOf(payload) : null;
            if (table === "agent_room_message") noteAnnounced(payload);
            const kind: ArrivalKind | null = table === "agent_room_message" ? "message" : table === "work_request" ? "job" : null;
            const id = (payload as { new?: { id?: unknown } } | null)?.new?.id;
            if (kind && at !== null && typeof id === "string" && id && document.visibilityState !== "hidden") {
              const times = inserts[kind];
              if (!times.has(id)) times.set(id, at);
              if (times.size > 400) times.delete(times.keys().next().value!);
            }
            refresh();
          });
        }
        ch.subscribe((status) => {
          if (!on) return;
          // Even the first join can have missed a post between opening the page and the subscription becoming active.
          if (status === "SUBSCRIBED") { tell({ live: true }); liveUp(); refresh(); }
          else { tell({ live: false }); liveDown(status); }
        });
        return ch;
      } catch { return null; }
    })() : null;
    // Keep the flag channel separate: a missing publication before 0085 must not take down Room messages.
    const flags = canListen(client) && onState ? (() => {
      try {
        const ch = client.channel("room-flags");
        ch.on("postgres_changes", { event: "*", schema: "public", table: "agent_flag" }, () => refresh());
        ch.subscribe((status) => { if (status === "SUBSCRIBED") refresh(); });
        return ch;
      } catch { return null; }
    })() : null;
    const seen = () => refresh();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener(PULLED, seen);
    return () => {
      on = false; liveClosed(); endVisit(); clearTimeout(slow); clearTimeout(retry);
      document.removeEventListener("visibilitychange", seen); window.removeEventListener(PULLED, seen);
      for (const ch of [live, flags]) if (ch && canListen(client)) { try { void client.removeChannel(ch); } catch { /* closing is best effort */ } }
    };
  }, [client, open, offline, onHub, onJobs, onState, onFresh, nextRead]);
  return nextRead;
}
