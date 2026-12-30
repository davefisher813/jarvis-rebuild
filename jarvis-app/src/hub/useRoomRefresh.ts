// THE OPEN ROOM STAYS CURRENT (Alfred, 19 Dec: a new message showed only after leaving the Room and coming back). While the Room is
// on screen, visible and online, the hub is read again every ROOM_POLL_MS and once when the screen comes back into view. Only the hub
// is read, never the whole page; nothing runs while the Room is closed, hidden or offline; a failed read keeps what is shown. It is a
// view of the server's room, not background work (substrateBoundary law 5 names this file and why).

import { useEffect } from "react";
import { commitOf, endVisit, noteAnnounced, noteClock, noteRead, recordArrival, type ArrivalKind } from "./roomTiming";
import { liveClosed, liveDown, liveUp } from "../box/trace";
import { agentHub, roomJobs, roomState, type AgentHub, type RoomJobs, type RoomState, type RpcClient } from "./hubClient";
import { PULLED } from "../shared/useTouchMoves";

export const ROOM_POLL_MS = 15_000;
/** After a read that failed the next one is due this soon, not a whole poll later. A read still out is given a whole poll
 *  before the next: a server that is not answering is not asked on top of itself. */
export const REREAD_MS = 3_000;

/** The four tables the Room is drawn from, published for realtime by 0081. */
export const ROOM_LIVE_TABLES = ["agent_room_message", "agent_checkin", "work_request", "work_stage"] as const;

/** Whether the Room on screen can be trusted as current (Astra: "a visible freshness indicator whenever the Room cannot establish that it is
 *  current"). `behind`: two reads in a row failed, or none has come back for two and a half polls. One that failed is only read again. `readAt`: when the Room
 *  last did answer, and nothing until it has. `live`: the realtime channel is up; without it
 *  the poll still carries the Room, a few seconds slower. */
export interface RoomFreshness { behind: boolean; live: boolean; readAt: number | null }

/** The live half (0081, Build 1: "the card lands in under a second ... and Dave sees it on his phone"). A client that can open a realtime
 *  channel (the app's Supabase client; a test's fake cannot) hears a change to any of the Room's tables and reads the hub again at once.
 *  Realtime authorises each event under the same select policy as the REST read (owner only), and the event is only a signal: the screen
 *  is still drawn from the hub's own read. Until 0081 is applied the channel hears nothing and the 15-second read carries on. */
export interface LiveClient {
  channel: (name: string) => { on: (...a: unknown[]) => unknown; subscribe: (cb?: (status: string) => void) => unknown };
  removeChannel: (c: unknown) => unknown;
}
export const canListen = (c: unknown): c is LiveClient =>
  !!c && typeof (c as LiveClient).channel === "function" && typeof (c as LiveClient).removeChannel === "function";

/** `onJobs`, when given, takes the Room's job cards (0082) read beside the hub on every refresh; a read that fails keeps what is shown. */
export function useRoomRefresh(client: RpcClient | null, open: boolean, offline: boolean, onHub: (h: AgentHub) => void, everyMs: number = ROOM_POLL_MS,
  onJobs?: (j: RoomJobs) => void, onState?: (s: RoomState) => void, onFresh?: (f: RoomFreshness) => void): void {
  useEffect(() => {
    if (!client || !open || offline) return;
    let on = true;
    // Reads can overlap, and an older one can come back last. Each read carries its number; one older than what is drawn is dropped.
    let asked = 0;
    const drawn = { hub: 0, jobs: 0, state: 0 };
    const newer = (what: "jobs" | "state", n: number) => { if (n < drawn[what]) return false; drawn[what] = n; return true; };
    const opened = Date.now();
    let missed = 0, due = opened + everyMs, asking = 0;
    const fresh: RoomFreshness = { behind: false, live: true, readAt: null };
    onFresh?.({ ...fresh });
    const tell = (f: Partial<RoomFreshness>) => {
      if (!on || !onFresh) return;
      const was = fresh.behind + ":" + fresh.live;
      Object.assign(fresh, f);
      if (fresh.behind + ":" + fresh.live !== was) onFresh({ ...fresh });
    };
    // `timed`: a live event's commit time and kind, so the gap from the database's commit to this screen's paint is measured (roomTiming).
    const refresh = (timed?: { at: number; kind: ArrivalKind }) => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const n = ++asked;
      due = Date.now() + everyMs;
      asking = Date.now();
      const painted = () => {
        if (timed && typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(() => recordArrival(timed.kind, Date.now() - timed.at)));
      };
      void agentHub(client).then((h) => {
        if (n === asked) asking = 0;
        if (!on || n < drawn.hub) return;
        if (!h.ok) { due = Date.now() + Math.min(REREAD_MS, everyMs); if (++missed > 1) tell({ behind: true }); return; }
        missed = 0;
        drawn.hub = n;
        tell({ behind: false, readAt: Date.now() });
        // What the live feed never announced is counted apart (10/10 item 15): only his assistants' messages, by id.
        noteRead(h.value.room.filter((m) => m.from_kind === "agent").map((m) => m.id));
        onHub(h.value); if (timed?.kind === "message") painted();
      });
      // The state's read carries the server's own time: the round trip bounds how far this phone's clock is from it (roomTiming).
      const t0 = Date.now();
      if (onState) void roomState(client).then((r) => { if (r.ok) noteClock(Date.parse(r.value.at), t0, Date.now()); if (on && r.ok && newer("state", n)) onState(r.value); });
      if (onJobs) void roomJobs(client).then((j) => { if (on && j.ok && newer("jobs", n)) { onJobs(j.value); if (timed?.kind === "job") painted(); } });
      else if (timed?.kind === "job") painted();
    };
    const id = setInterval(() => {
      // A read that never comes back is as bad as one that fails.
      if (document.visibilityState !== "hidden" && Date.now() - (fresh.readAt ?? opened) > everyMs * 2.5) tell({ behind: true });
      if (Date.now() < due || (asking && Date.now() - asking < everyMs)) return;
      refresh();
    }, Math.min(REREAD_MS, everyMs));
    const live = canListen(client) ? (() => {
      try {
        const ch = client.channel("room-live");
        for (const table of ROOM_LIVE_TABLES) {
          // A change is a signal to read the hub again, nothing more (no timer: substrateBoundary allows the 15-second read only).
          ch.on("postgres_changes", { event: "*", schema: "public", table }, (payload: unknown) => {
            const at = (payload as { eventType?: string } | null)?.eventType === "INSERT" ? commitOf(payload) : null;
            if (table === "agent_room_message") noteAnnounced(payload);
            const kind: ArrivalKind | null = table === "agent_room_message" ? "message" : table === "work_request" ? "job" : null;
            refresh(at !== null && kind ? { at, kind } : undefined);
          });
        }
        // A channel that drops says so; the poll carries the Room until the client joins again, and one read then catches up.
        let up = false;
        ch.subscribe((status) => {
          if (status === "SUBSCRIBED") { if (!fresh.live) refresh(); up = true; tell({ live: true }); liveUp(); }
          else if (up || status === "CHANNEL_ERROR" || status === "TIMED_OUT") { tell({ live: false }); if (on) liveDown(status); }
        });
        return ch;
      } catch { return null; }
    })() : null;
    // The flags have their own channel: before 0085 the table is not published, and a refused channel must not take the Room's down.
    const flags = canListen(client) && onState ? (() => {
      try {
        const ch = client.channel("room-flags");
        ch.on("postgres_changes", { event: "*", schema: "public", table: "agent_flag" }, () => refresh());
        ch.subscribe();
        return ch;
      } catch { return null; }
    })() : null;
    const seen = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", seen);
    // A page pulled down from its top (shared/useTouchMoves.ts) reads the Room again now, as every other list does.
    const pulled = () => refresh();
    window.addEventListener(PULLED, pulled);
    return () => {
      on = false; liveClosed(); endVisit(); clearInterval(id); document.removeEventListener("visibilitychange", seen); window.removeEventListener(PULLED, pulled);
      for (const ch of [live, flags]) if (ch && canListen(client)) { try { void client.removeChannel(ch); } catch { /* closing is best effort */ } }
    };
  }, [client, open, offline, onHub, everyMs, onJobs, onState, onFresh]);
}
