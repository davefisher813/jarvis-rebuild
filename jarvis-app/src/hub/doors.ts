// A DOOR PER NAMED AGENT (Dave through Alfred, 27 December 2026: "each named agent has its own door in the app, Dave can pick who he is
// talking to, and a ping to a named agent wakes that agent"). Who he can pick, and what happens when he writes to each, is read here from
// two things the server already says: its doors (0105, `room_doors`) and the one state of who is here (0085). Nothing in this file is a
// list of names in code, and nothing here promises a time: a door that is not there is said as it is.
import { callCommand, type CommandResult, type RpcClient } from "../substrate/commands/errors";
import type { HubAgent, RoomState } from "./hubClient";

/** One door as the server tells it: whose connection, the name it answers to (none on a door that is its assistant's only one), and whether it is on. */
export interface Door { connection_id: string; name: string; seat: string | null; kind: string; on: boolean; leads: boolean }

/** His doors. A database without 0105 has no such list: that is `null`, never an empty list, and the Room draws as it did. */
export async function roomDoors(client: RpcClient): Promise<Door[] | null> {
  const r: CommandResult<Door[]> = await callCommand<Door[]>(client, "room_doors", {});
  return r.ok && Array.isArray(r.value) ? r.value : null;
}

/** What his message does on the way to someone. here: a session is holding the line and has it at once. wakes: a door is pressed and a
 *  session starts. later: nothing can start one, and it is read at that assistant's next check-in. */
export type Reach = "here" | "wakes" | "later";
export interface Pick {
  /** Stable for a list and for what the box keeps: the connection, and the seat when one is named. */
  key: string;
  id: string; seat: string | null; name: string;
  /** Null where it is not known: a server that tells no doors cannot say what a message to an agent who is away will do. */
  reach: Reach | null;
}
export const pickKey = (id: string, seat: string | null): string => (seat ? `${id}/${seat.toLowerCase()}` : id);

const ON_CALL = /\s+on call$/i;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Everyone he can write to by name. An assistant whose connection several seats share is shown as them, never as itself (chat/team.ts
 *  says the same of the roster). A seat is listed when it has a door, or when it has been in the Room this week: the server takes no other. */
export function picks(agents: readonly HubAgent[], doors: readonly Door[] | null, state: RoomState | null): Pick[] {
  const out: Pick[] = [];
  for (const a of agents) {
    if (a.status === "revoked") continue;
    const seats = (state?.seats ?? []).filter((s) => s.connection_id === a.connection_id);
    const mine = (doors ?? []).filter((d) => d.connection_id === a.connection_id && d.on);
    const holding = (seat: string) => seats.some((s) => s.state === "holding" && (same(s.seat, seat) || same(s.seat.replace(ON_CALL, ""), seat)));
    // The names are the server's own: its doors (0105), and whoever has been in the Room under a name this week (0085). A server that
    // tells no doors still tells who is here, so he can pick them by name today; his message then goes to that agent's connection with
    // the name leading its words (box/outbox.ts), which every seat on it reads.
    const named = [...new Set([
      ...mine.flatMap((d) => (d.seat ? [d.seat] : [])),
      ...seats.map((s) => s.seat.trim()).filter((s) => s && !ON_CALL.test(s) && !same(s, a.display_name)),
    ].map((s) => s.trim()))].filter((s, i, all) => all.findIndex((x) => same(x, s)) === i);
    if (named.length === 0) {
      out.push({ key: pickKey(a.connection_id, null), id: a.connection_id, seat: null, name: a.display_name,
        reach: seats.some((s) => s.state === "holding") ? "here" : doors === null ? null : mine.some((d) => d.leads || !d.seat) ? "wakes" : "later" });
      continue;
    }
    for (const seat of named) {
      out.push({ key: pickKey(a.connection_id, seat), id: a.connection_id, seat, name: seat,
        reach: holding(seat) ? "here" : doors === null ? null : mine.some((d) => d.seat && same(d.seat, seat)) ? "wakes" : "later" });
    }
  }
  return out;
}

/** The one fact under who it is for. Never a promise of how fast. */
export const REACH_WORDS: Record<Reach, string> = {
  here: "Here Now",
  wakes: "Your Message Wakes It",
  later: "Reads It at Its Next Check-In",
};
