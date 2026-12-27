// THE LINE BETWEEN THIS CHAT AND HIS AGENTS (chat/team.ts says why). It reads the register when the chat opens, sends his words to the Room under his own
// sign-in, says "has it" only when the server's own delivery record says so, and brings each answer back into the chat it was asked from. It reads
// when the chat opens, when he comes back to it, when a Room message lands, and a few times just after he sends; never on a standing timer.
import { postWhole } from "../box/outbox";
import { newId } from "../box/keep";
import { useCallback, useEffect, useRef } from "react";
import { agentHub, roomLadder, roomState, type RoomMessage, type RpcClient } from "../hub/hubClient";
import { canListen } from "../hub/useRoomRefresh";
import type { ChatMessage, ChatService } from "./ChatService";
import { answersTo, rosterOf, TEAM_WORDS, type Asked, type Member } from "./team";

/** `reached`: whether the register answered. Out of reach is not the same as having no agents. */
export interface Team { members: Member[]; room: RoomMessage[]; reached: boolean }
const NONE: Team = { members: [], room: [], reached: true };
const LOOKS = [1_500, 4_000, 10_000, 25_000];

// WHO THIS ACCOUNT'S AGENTS WERE, THE LAST TIME THE REGISTER ANSWERED (10/10 item 06). With the register out of reach the names still mean
// who they meant, for THIS account: the names were once written into the code, which told every account it had Dave's four. Names and
// connections only: how each stands and what each may do are never kept, so an old list is never read as a present state or a power.
const lastKey = (userId: string) => `haigen.team.v1:${userId}`;
export function lastRoster(userId: string | null): Member[] {
  if (!userId) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(lastKey(userId)) ?? "null") as { members?: unknown } | null;
    if (!raw || !Array.isArray(raw.members)) return [];
    return raw.members.filter((m): m is Member => !!m && typeof (m as Member).name === "string")
      .map((m) => ({ name: m.name, connection: null, ...(m.also ? { also: m.also } : {}), ...(m.role ? { role: m.role } : {}), ...(m.seat ? { seat: true } : {}) }));
  } catch { return []; }
}
function keepRoster(userId: string | null, members: readonly Member[]) {
  if (!userId) return;
  try { localStorage.setItem(lastKey(userId), JSON.stringify({ members: members.map((m) => ({ name: m.name, ...(m.also ? { also: m.also } : {}), ...(m.role ? { role: m.role } : {}), ...(m.seat ? { seat: true } : {}) })) })); } catch { /* private mode */ }
}

export function useTeam(client: RpcClient | null, chat: ChatService, reload: () => Promise<unknown>, userId: string | null = null) {
  const team = useRef<Team | null>(null), first = useRef<Promise<Team> | null>(null);
  const live = useRef(true), busy = useRef(false), again = useRef(false);

  const read = useCallback(async (): Promise<Team> => {
    if (!client) return NONE;
    const [h, s] = await Promise.all([agentHub(client).catch(() => null), roomState(client).catch(() => null)]);
    // Out of reach: who they were, with nothing said about how they stand or what they may do now.
    if (!h?.ok || !Array.isArray(h.value?.agents)) return { members: (team.current?.members ?? lastRoster(userId)).map(({ standing: _s, words: _w, may: _m, here: _h, ...m }) => m), room: team.current?.room ?? [], reached: false };
    team.current = { members: rosterOf(h.value, s?.ok ? s.value : null), room: h.value.room ?? [], reached: true };
    keepRoster(userId, team.current.members);
    return team.current;
  }, [client, userId]);

  /** What this chat asked them that is still open, and what is owed back to it. One pass at a time, so nothing is brought twice. */
  const sync = useCallback(async () => {
    if (!client) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    try {
      do {
        again.current = false;
        const now = await read();
        if (!live.current || !now.reached) return;
        const mine = await chat.list();
        const open = mine.filter((m): m is ChatMessage & { data: { provenance: { asked: Asked & { has?: boolean } } } } => !!m.data.provenance?.asked && Date.now() - Date.parse(m.data.ts) < 24 * 3600_000);
        if (!open.length) return;
        const waiting = open.filter((m) => !m.data.provenance.asked.has);
        let changed = false;
        if (waiting.length) {
          const l = await roomLadder(client, new Date(Math.min(...waiting.map((m) => Date.parse(m.data.provenance.asked.at))) - 1_000).toISOString()).catch(() => null);
          for (const m of waiting) {
            const a = m.data.provenance.asked;
            const got = l?.ok && l.value.messages.find((x) => x.id === a.id)?.to.some((d) => d.state === "acknowledged" || d.state === "answered");
            if (got) { await chat.revise(m.id, TEAM_WORDS.has(a.name), { ...m.data.provenance, asked: { ...a, has: true } }); changed = true; }
          }
        }
        // An answer is saved under the Room message's own id, so two of his devices bring one line and never two.
        for (const { m, who } of answersTo(open.map((x) => x.data.provenance.asked), now.room, now.members, new Set(mine.map((x) => x.id)))) {
          await chat.append({ role: "jarvis", text: m.body, provenance: { kind: "team", who } }, m.id).catch(() => {});
          changed = true;
        }
        if (changed && live.current) await reload();
      } while (again.current && live.current);
    } finally { busy.current = false; }
  }, [client, chat, read, reload]);

  useEffect(() => {
    live.current = true;
    if (!client) return;
    first.current = read();
    void first.current.then(() => sync()).catch(() => {});
    const back = () => { if (document.visibilityState === "visible") void sync().catch(() => {}); };
    document.addEventListener("visibilitychange", back);
    const ch = canListen(client) ? (() => {
      try {
        const c = client.channel("room-chat");
        c.on("postgres_changes", { event: "INSERT", schema: "public", table: "agent_room_message" }, () => back());
        c.subscribe();
        return c;
      } catch { return null; }
    })() : null;
    return () => {
      live.current = false;
      document.removeEventListener("visibilitychange", back);
      if (ch && canListen(client)) { try { void client.removeChannel(ch); } catch { /* closing is best effort */ } }
    };
  }, [client, read, sync]);

  /** Who they are, for a line he just sent. It waits a moment for the first read only. */
  const known = useCallback(async (): Promise<Team> => {
    if (!client) return NONE;
    if (team.current) return team.current;
    const first_ = first.current ?? (first.current = read());
    const got = await Promise.race([first_, new Promise<null>((r) => setTimeout(() => r(null), 2_500))]).catch(() => null);
    return got ?? { members: lastRoster(userId), room: [], reached: false };
  }, [client, read, userId]);

  /** Sends his words. Null when they did not go: the caller says so and offers another try. */
  const post = useCallback(async (body: string, to: Member | null, key: string = newId()): Promise<Asked | null> => {
    if (!client) return null;
    let who = to;
    // Known by name while the register was out of reach: it has to answer now, or the words stay here.
    if (to && !to.connection) { const now = await read(); who = now.reached ? now.members.find((m) => m.name === to.name) ?? null : null; if (!who) return null; }
    // A named agent on a shared connection is sent to by name (0105), so its own door is the one knocked.
    const sent = await postWhole(client, body, who?.connection ?? null, key, who?.seat ? who.name : null).catch(() => null);
    return sent ? { id: sent.id, at: sent.at, to: who?.connection ?? null, name: who?.name ?? null } : null;
  }, [client, read]);

  /** The first half minute after he sends: has it landed, and did they answer. */
  const watch = useCallback(async (line: string, asked: Asked) => {
    let was = 0;
    for (const at of LOOKS) {
      await new Promise((r) => setTimeout(r, at - was));
      was = at;
      if (!live.current) return;
      await sync().catch(() => {});
    }
    const now = (await chat.list().catch(() => [])).find((m) => m.data.provenance?.asked?.id === asked.id);
    if (live.current && now && now.data.text === line) { await chat.revise(now.id, TEAM_WORDS.unseen(asked.name), now.data.provenance!).catch(() => {}); await reload(); }
  }, [chat, reload, sync]);

  return { known, post, watch, read };
}
