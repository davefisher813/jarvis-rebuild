// WHAT HIS AGENTS SAID WHILE HE WAS AWAY (Dot's check on the front door, 23 December 2026). The Your Agents side says how many messages they
// have written to him or to everyone since he last had it open; what they say to each other is not counted. It is read when the app opens,
// when it comes back into view and when a message lands (the Room's own realtime signal), never on a timer. What he has seen is the newest
// message the server had when he looked, kept on this device, so a wrong phone clock cannot hide one. A read that fails changes nothing.
import { useEffect, useState } from "react";
import { canListen } from "./useRoomRefresh";
import { agentHub, type RoomMessage, type RpcClient } from "./hubClient";

const KEY = "haigen.agents.seen.v1";
const seen = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (at: string) => { try { localStorage.setItem(KEY, at); } catch { /* counted again next time */ } } };
const ms = (at: string) => Date.parse(at) || 0;

export function unreadFrom(room: readonly RoomMessage[], since: string): number {
  return room.filter((m) => m.from_kind === "agent" && m.to !== "agent" && ms(m.at) > ms(since)).length;
}

/** How many wait on the agents' side. `open`: he is looking at it, so there are none and what is there is seen. */
export function useAgentsUnread(client: RpcClient | null, open: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!client) return;
    let on = true;
    if (open) setN(0);
    let asked = 0, drawn = 0;
    const read = (looked: boolean, order = ++asked) => void agentHub(client).then((r) => {
      if (!on || order < drawn || !r.ok || !Array.isArray(r.value?.room)) return;
      drawn = order;
      const newest = r.value.room.reduce((a, m) => (ms(m.at) > ms(a) ? m.at : a), "");
      const since = seen.get();
      // The first time on this device nothing is owed: what is already there is history.
      if ((looked || since === null) && newest) { seen.set(newest); if (on) setN(0); return; }
      if (on) setN(unreadFrom(r.value.room, since ?? ""));
    }).catch(() => { /* what is shown stands */ });
    read(open);
    const back = () => { if (on && document.visibilityState === "visible") read(open); };
    document.addEventListener("visibilitychange", back);
    const ch = canListen(client) ? (() => {
      try {
        const c = client.channel("room-front");
        c.on("postgres_changes", { event: "INSERT", schema: "public", table: "agent_room_message" }, () => back());
        c.subscribe((status) => { if (status === "SUBSCRIBED") back(); });
        return c;
      } catch { return null; }
    })() : null;
    return () => {
      on = false;
      document.removeEventListener("visibilitychange", back);
      if (ch && canListen(client)) { try { void client.removeChannel(ch); } catch { /* closing is best effort */ } }
    };
  }, [client, open]);
  return open ? 0 : n;
}
