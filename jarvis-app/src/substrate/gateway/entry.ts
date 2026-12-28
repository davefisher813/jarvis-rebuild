// COMING IN (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and idle or due
// items, and surfaces what matters"). Check-in has led with the intake since 0093, but only an assistant that called check-in ever saw it: one that
// came in by reading the Room, or holding a wait, or asking for the board, was handed nothing. So it is no longer the call that brings it, it is
// the coming in: a seat that has not been handed the intake for an hour, or that has just connected again or been woken, is handed it with whatever
// it calls next.
//
// What is kept is one small row per connection: when each of its seats was last handed it. Not who asked for what, and never a word of his. The row
// is written over exactly what was read, so two calls of one seat side by side are one coming in and not two. This server's own memory stands in
// front of it for the first ten minutes, so a call in the middle of a visit asks the database nothing. After that the row is the word on it (another
// server may have handed it over since, or heard this assistant connect again), and the memory stands alone only when the row cannot be kept.
//
// Pure: the store, the clock and the timer are handed in.

import { LIMITS } from "./protocol";

/** When each seat of one connection was last handed the intake. A connection with one runtime has one seat, "". */
export type SeatTimes = Record<string, string>;
export interface VisitRow { seats: SeatTimes; updated_at: string }
export interface Visits {
  /** Null: this connection has none yet. Undefined: it could not be read. */
  read(owner: string, conn: string): Promise<VisitRow | null | undefined>;
  /** Over exactly what was read, or for the first time. "beaten": somebody wrote in between. */
  write(owner: string, conn: string, seats: SeatTimes, was: VisitRow | null): Promise<"written" | "beaten" | "failed">;
  /** This server's own short memory: connection and seat, to the time. */
  here: Map<string, number>;
}

const who = (conn: string, seat: string) => `${conn}|${seat}`;
const unread = (conn: string, seat: string) => `${conn}|${seat}|unread`;
/** Set when the row could not be written: then this server's memory is all there is. */
const alone = (conn: string, seat: string) => `${conn}|${seat}|alone`;
const atOf = (row: VisitRow | null | undefined, seat: string): number => Date.parse(row?.seats[seat] ?? "") || 0;
/** A seat with no time of its own is taken for the runtime that came in without naming one: the usual assistant is one runtime, and it is not handed
 *  the same thing twice because its check-in left its seat out. */
const lastOf = (row: VisitRow | null | undefined, seat: string): number => atOf(row, seat) || atOf(row, "");
function remember(v: Visits, key: string, ms: number): void {
  if (v.here.size > 2000) v.here.clear();
  v.here.set(key, ms);
}
/** The row with this seat's time in it, without the ones long gone. */
function withSeat(row: VisitRow | null, seat: string, nowMs: number): SeatTimes {
  const all = Object.entries({ ...(row?.seats ?? {}), [seat]: new Date(nowMs).toISOString() }).filter(([, at]) => nowMs - Date.parse(at) < LIMITS.entryKeepMs);
  return Object.fromEntries(all.sort(([, a], [, b]) => b.localeCompare(a)).slice(0, LIMITS.entrySeats));
}

/** Is this seat coming in with this call? Null: no. `was` is the row that said so, for `handed`; undefined when there was none to read. */
export async function comingIn(v: Visits, owner: string, conn: string, seat: string, nowMs: number): Promise<{ was: VisitRow | null | undefined } | null> {
  const mine = (key: string) => v.here.get(key) ?? 0;
  if (nowMs - mine(who(conn, seat)) < LIMITS.entryGapMs || nowMs - mine(unread(conn, seat)) < LIMITS.entryRetryMs) return null;
  const was = await v.read(owner, conn).catch(() => undefined);
  const last = was === undefined ? Math.max(mine(who(conn, seat)), mine(who(conn, ""))) : Math.max(lastOf(was, seat), mine(alone(conn, seat)));
  return nowMs - last < LIMITS.entryEveryMs ? null : { was };
}

/** It is being handed over with this answer. True for the one call that is the coming in, and for no other beside it. */
export async function handed(v: Visits, owner: string, conn: string, seat: string, nowMs: number, was: VisitRow | null | undefined): Promise<boolean> {
  if (nowMs - (v.here.get(who(conn, seat)) ?? 0) < LIMITS.entryGapMs) return false;
  remember(v, who(conn, seat), nowMs);
  // With no row to be had, this server's memory is what there is.
  if (was === undefined) return true;
  let row = was;
  for (let go = 0; go < 2; go++) {
    const w = await v.write(owner, conn, withSeat(row, seat, nowMs), row).catch(() => "failed" as const);
    if (w === "failed") remember(v, alone(conn, seat), nowMs);
    if (w !== "beaten") return true;
    // Another call wrote first. The same seat's: it has it. Another seat's on the same connection: this one is still coming in.
    const now = await v.read(owner, conn).catch(() => undefined);
    if (now === undefined) return true;
    if (nowMs - atOf(now, seat) < LIMITS.entryGapMs) return false;
    row = now;
  }
  return true;
}

/** It could not be read: this answer says so, and the seat's next calls are not made to try again for a minute. */
export function notRead(v: Visits, conn: string, seat: string, nowMs: number): void { remember(v, unread(conn, seat), nowMs); }

/** Check-in and `intake` hand it over themselves. `was`: the row, read beside them so neither waits for it. Never fails its caller. */
export async function handedAlready(v: Visits, owner: string, conn: string, seat: string, nowMs: number, was: VisitRow | null | undefined): Promise<void> {
  remember(v, who(conn, seat), nowMs);
  let row = was;
  for (let go = 0; go < 2 && row !== undefined; go++) {
    const w = await v.write(owner, conn, withSeat(row, seat, nowMs), row).catch(() => "failed" as const);
    if (w === "failed") remember(v, alone(conn, seat), nowMs);
    if (w !== "beaten") return;
    row = await v.read(owner, conn).catch(() => undefined);
  }
}

/** A new connection at the connector door, or a session just woken: whoever calls next is coming in, unless it was handed over only moments ago. */
export async function connectedAgain(v: Visits, owner: string, conn: string, nowMs: number): Promise<void> {
  for (const [k, at] of [...v.here]) if (k.startsWith(`${conn}|`) && nowMs - at >= LIMITS.entryGapMs) v.here.delete(k);
  const row = await v.read(owner, conn).catch(() => undefined);
  if (!row) return;
  const kept = Object.fromEntries(Object.entries(row.seats).filter(([, at]) => nowMs - Date.parse(at) < LIMITS.entryGapMs));
  if (Object.keys(kept).length < Object.keys(row.seats).length) await v.write(owner, conn, kept, row).catch(() => "failed" as const);
}
