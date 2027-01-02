// A DOOR PER NAMED AGENT (Dave through Alfred, 27 December 2026: "each named agent has its own door in the app, Dave can pick who he is
// talking to, and a ping to a named agent wakes that agent"). Who he can pick, and what happens when he writes to each, is read here from
// two things the server already says: its doors (0107, `room_doors`) and the one state of who is here (0085). Nothing in this file is a
// list of names in code, and nothing here promises a time: a door that is not there is said as it is.
import { callCommand, type CommandResult, type RpcClient } from "../substrate/commands/errors";
import type { HubAgent, RoomState } from "./hubClient";
import { DOOR_NEEDS } from "../intake/words";

/** One door as the server tells it: whose connection, the name it answers to (none on a door that is its assistant's only one), and whether it is on. */
export interface Door {
  connection_id: string; name: string; seat: string | null; kind: string; on: boolean; leads: boolean;
  /** 0110: whether the server holds what this door needs to work (its start key, its address, the mail sender). False: it cannot wake
   *  anyone yet. Null or absent: the server has not said (no 0110, or its worker has not reported in a day), and nothing is claimed. */
  ready?: boolean | null;
}

/** His doors. A database without 0107 has no such list: that is `null`, never an empty list, and the Room draws as it did. */
export async function roomDoors(client: RpcClient): Promise<Door[] | null> {
  const r: CommandResult<Door[]> = await callCommand<Door[]>(client, "room_doors", {});
  return r.ok && Array.isArray(r.value) ? r.value : null;
}

/** What his message does on the way to someone. here: a session is holding the line and has it at once. wakes: a door is pressed and a
 *  session starts. later: nothing can start one, and it is read at that assistant's next check-in. */
export type Reach = "here" | "wakes" | "later" | "looks" | "unset";
/** What a door that is on does with a message for it (0110). unset: the server says it lacks what the door needs, so nothing can be
 *  started by it yet. looks: a poll door, whose own machine asks for its knock on a loop; nothing is pressed. */
const doorReach = (d: Door): Reach => (d.ready === false ? "unset" : d.kind === "poll" ? "looks" : "wakes");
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
    // The names are the server's own: its doors (0107), and whoever has been in the Room under a name this week (0085). A server that
    // tells no doors still tells who is here, so he can pick them by name today; his message then goes to that agent's connection with
    // the name leading its words (box/outbox.ts), which every seat on it reads.
    const named = [...new Set([
      ...mine.flatMap((d) => (d.seat ? [d.seat] : [])),
      ...seats.map((s) => s.seat.trim()).filter((s) => s && !ON_CALL.test(s) && !same(s, a.display_name)),
    ].map((s) => s.trim()))].filter((s, i, all) => all.findIndex((x) => same(x, s)) === i);
    if (named.length === 0) {
      out.push({ key: pickKey(a.connection_id, null), id: a.connection_id, seat: null, name: a.display_name,
        reach: seats.some((s) => s.state === "holding") ? "here" : doors === null ? null : ((d) => (d ? doorReach(d) : "later"))(mine.find((d) => d.leads || !d.seat)) });
      continue;
    }
    for (const seat of named) {
      out.push({ key: pickKey(a.connection_id, seat), id: a.connection_id, seat, name: seat,
        reach: holding(seat) ? "here" : doors === null ? null : ((d) => (d ? doorReach(d) : "later"))(mine.find((d) => !!d.seat && same(d.seat, seat))) });
    }
  }
  return out;
}

/** The one fact under who it is for. Never a promise of how fast. */
export const REACH_WORDS: Record<Reach, string> = {
  here: "Here Now",
  wakes: "Your Message Wakes It",
  later: "Reads It at Its Next Check-In",
  looks: "Picked Up at Its Next Look",
  unset: "Can’t Be Woken Yet",
};

/** Who Is Here says it too: an assistant that is not here and whose door cannot work yet is not drawn as merely away. */
export function withDoor<T extends { state: { text: string; tone?: string }; at: string }>(line: T, pick: Pick | undefined | null): T {
  if (pick?.reach !== "unset" || line.state.text.startsWith("Here")) return line;
  return { ...line, state: { text: REACH_WORDS.unset, tone: "warn" as const }, at: "" };
}

/** A DOOR THAT CANNOT WORK IS A PROBLEM WITH ITS FIX (0110; Dave, 26 December 2026: "Just don't give me problems without solutions all day").
 *  One per door that is on and that the server says lacks a setting. No tap of his can mend it (the settings are on the server), so its fix
 *  is Hand It to the Team: `says` is what his agents read, and it names each missing setting by its NAME, never a value. */
export interface DoorTrouble { key: string; name: string; title: string; why: string; says: string }
const WHY: Record<string, string> = { wake_email: "Its Wake Email Has No Sender", webhook: "Its Wake Address Is Not Set", claude_task: "Its Start Key Is Not Set" };
export function doorTrouble(doors: readonly Door[] | null): DoorTrouble[] {
  return (doors ?? []).filter((d) => d.on && d.ready === false && WHY[d.kind]).map((d) => {
    const why = WHY[d.kind]!, title = `${d.name} Can’t Be Woken Yet`;
    return { key: `${d.connection_id}/${(d.seat ?? "").toLowerCase()}`, name: d.name, title, why, says: `${title}. ${why}. ${DOOR_NEEDS[d.kind] ?? ""}`.trim() };
  });
}
