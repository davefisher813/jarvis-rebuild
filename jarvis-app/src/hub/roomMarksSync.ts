// HIS MARKS ON A ROOM MESSAGE, ON EVERY PHONE OF HIS (0113). hub/roomMarks.ts keeps a star, a pin and a reaction on the phone that made
// them. This carries them to the one small place on the server that is his alone (`room_mark`, his own sign-in only) and brings back
// what his other phone made. The Room's record is never touched and no assistant is told of a mark.
//
//   - A mark he makes is put on a list on this phone first (per account), and the list is sent: with no signal it waits and settles
//     when there is one. Only what the server took is taken off the list, and only if he has not changed that mark again since.
//   - The marks this phone already held go up once, the first time the server can take them, so nothing made before this is lost.
//   - The newer change of a message wins, by when the change was made (the server's rule, 0113). A mark taken off on one phone is
//     taken off here; a mark this phone has changed and not yet sent is never written over by what the server says.
//   - A server without 0113 says it has no such function: that is remembered for the visit, nothing is asked again, and the marks
//     are on this phone exactly as before. The list of changes is kept, so they go up the day the server can take them.
import { useEffect } from "react";
import type { RpcClient } from "../substrate/commands/errors";
import { onRoomMark, putRoomMarks, roomMarks, type RoomMark, type RoomMarks } from "./roomMarks";

interface Out { star?: string; pin?: string; react?: string[]; at: string }
type Queue = Record<string, Out>;
interface Row { id: string; star: string | null; pin: string | null; react: string[] | null; at: string; who: string; text: string; said_at: string }

const OUT = "jarvis.room.marks.out.v1", UP = "jarvis.room.marks.up.v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MOST = 200;

function readQueue(owner: string): Queue {
  try { const v: unknown = JSON.parse(localStorage.getItem(OUT + ":" + owner) ?? "{}"); return v && typeof v === "object" && !Array.isArray(v) ? (v as Queue) : {}; }
  catch { return {}; }
}
function writeQueue(owner: string, q: Queue): void {
  try { if (Object.keys(q).length) localStorage.setItem(OUT + ":" + owner, JSON.stringify(q)); else localStorage.removeItem(OUT + ":" + owner); } catch { /* it goes at the next change */ }
}
const outOf = (m: RoomMark | null, at: string): Out => ({ ...(m?.star ? { star: m.star } : {}), ...(m?.pin ? { pin: m.pin } : {}), ...(m?.react?.length ? { react: m.react } : {}), at });

/** A mark he made here: on the list, to be sent. */
export function noteMark(owner: string, id: string, mark: RoomMark | null, now: Date = new Date()): void {
  if (!UUID.test(id)) return;   // a line that never reached the server has no id there to mark
  const q = readQueue(owner);
  q[id] = outOf(mark, now.toISOString());
  writeQueue(owner, q);
}
export const marksWaiting = (owner: string): number => Object.keys(readQueue(owner)).length;

let missing = false;
const running = new Map<string, Promise<SyncResult>>();
/** Tests only. */
export function forgetMarksSync(): void { missing = false; running.clear(); }

export type SyncResult = "synced" | "off" | "later";
const isMissing = (error: unknown): boolean => { const c = (error as { code?: unknown } | null)?.code; return c === "PGRST202" || c === "42883"; };

/** Sends what waits, then reads his marks and puts the other phone's into this one. Never throws. off: the server has no 0113.
 *  later: it could not be reached or refused; everything still waits on this phone. */
export function syncRoomMarks(client: RpcClient, owner: string): Promise<SyncResult> {
  if (missing) return Promise.resolve("off");
  const going = running.get(owner);
  if (going) return going;
  const run = once(client, owner).finally(() => { running.delete(owner); });
  running.set(owner, run);
  return run;
}

async function once(client: RpcClient, owner: string): Promise<SyncResult> {
  try {
    // What this phone held before it could be sent goes up once, older than anything made since.
    let first = false;
    try { first = localStorage.getItem(UP + ":" + owner) !== "1"; } catch { /* then every visit offers them, and the server keeps the newer */ }
    if (first) {
      const q = readQueue(owner), had = roomMarks(owner);
      for (const [id, m] of Object.entries(had)) if (UUID.test(id) && !q[id]) q[id] = outOf(m, new Date(0).toISOString());
      writeQueue(owner, q);
    }
    const sent = readQueue(owner), ids = Object.keys(sent).slice(0, MOST);
    if (ids.length) {
      const { data, error } = await client.rpc("room_marks_put", { p_marks: ids.map((id) => ({ id, star: sent[id]!.star ?? null, pin: sent[id]!.pin ?? null, react: sent[id]!.react ?? [], at: sent[id]!.at })) });
      if (isMissing(error)) { missing = true; return "off"; }
      if (error || (data as { ok?: unknown } | null)?.ok !== true) return "later";
      const now = readQueue(owner);
      for (const id of ids) if (now[id] && now[id]!.at === sent[id]!.at) delete now[id];
      writeQueue(owner, now);
    }
    const { data, error } = await client.rpc("room_marks", {});
    if (isMissing(error)) { missing = true; return "off"; }
    const rows = (data as { ok?: unknown; marks?: unknown } | null)?.ok === true && Array.isArray((data as { marks?: unknown }).marks) ? (data as { marks: Row[] }).marks : null;
    if (error || !rows) return "later";
    if (first) { try { localStorage.setItem(UP + ":" + owner, "1"); } catch { /* offered again next visit */ } }
    const waiting = readQueue(owner);
    putRoomMarks(owner, (had) => mergeMarks(had, rows, waiting));
    return "synced";
  } catch { return "later"; }
}

/** The server's marks laid over this phone's. A message with a change still waiting here keeps this phone's; a row with nothing in it is a
 *  mark taken off; a mark this phone holds that the server has never heard of is kept. The same object back when nothing changed. Pure. */
export function mergeMarks(had: RoomMarks, rows: readonly Row[], waiting: Readonly<Record<string, unknown>>): RoomMarks {
  const next: RoomMarks = { ...had };
  let changed = false;
  for (const r of rows) {
    if (!r || typeof r.id !== "string" || waiting[r.id]) continue;
    const react = Array.isArray(r.react) ? r.react.filter((x): x is string => typeof x === "string") : [];
    const was = had[r.id];
    if (!r.star && !r.pin && react.length === 0) { if (was) { delete next[r.id]; changed = true; } continue; }
    const now: RoomMark = { ...(r.star ? { star: r.star } : {}), ...(r.pin ? { pin: r.pin } : {}), ...(react.length ? { react } : {}),
      who: was?.who ?? r.who, text: was?.text ?? r.text, at: was?.at ?? r.said_at };
    if (was && (was.star ?? "") === (now.star ?? "") && (was.pin ?? "") === (now.pin ?? "") && (was.react ?? []).join("\u0000") === react.join("\u0000")) continue;
    next[r.id] = now; changed = true;
  }
  return changed ? next : had;
}

/** The Room's: his marks are carried while it is open. When it opens, when he marks something, when the signal comes back and when the
 *  app comes back to the front. */
export function useRoomMarksSync(client: RpcClient | null, owner: string | null): void {
  useEffect(() => {
    if (!client || !owner || owner === "local") return;
    // No timer (the substrate law: the Hub runs none but the Room's own read deadline). A mark is sent the moment it is made; one made
    // while a send is on its way is sent when that one lands, so a run of quick marks is two sends at most and the last is never left waiting.
    let live = true, busy = false, again = false;
    const go = () => {
      if (busy) { again = true; return; }
      busy = true;
      void syncRoomMarks(client, owner).finally(() => { busy = false; if (again && live) { again = false; go(); } });
    };
    const off = onRoomMark((who, id, mark) => {
      if (who !== owner) return;
      noteMark(owner, id, mark);
      go();
    });
    const seen = () => { if (document.visibilityState !== "hidden") go(); };
    go();
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", seen);
    return () => { live = false; off(); window.removeEventListener("online", go); document.removeEventListener("visibilitychange", seen); };
  }, [client, owner]);
}
