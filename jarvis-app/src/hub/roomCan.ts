// WHO CAN DO THIS, ASKED IN THE ROOM (10/10 item 06, Astra: "ask Who can do this? from Home and Room. Answers match the server.").
// His words still go to the Room as he sent them: it is his agents' conversation and nothing he says there is swallowed. Beside them the
// app answers from his tiers as the Room's own read holds them, the same words the main conversation gives (chat/team.ts), so what an
// assistant says about its own reach is never the only answer he has. An answer is the app's line on this phone: it is never posted, so
// no assistant reads it as his words, and it is gone after a day.
import { canWords, readTeam, rosterOf } from "../chat/team";
import type { HubAgent, RoomMessage, RoomState } from "./hubClient";

/** The answer to a line he sent in the Room, or null when the line asks nothing about what an assistant may do. `current` false is
 *  a Room whose read is behind: the answer is then an honest unknown, never the last list. */
export function roomCan(text: string, agents: readonly HubAgent[], room: readonly RoomMessage[], state: RoomState | null, current: boolean, now: Date = new Date()): string | null {
  const members = rosterOf({ agents: [...agents], room: [...room] }, state, now);
  const line = readTeam(text, members);
  if (!line || line.kind !== "can") return null;
  // No record is named in the Room, so "this" asks about everything each of them may do.
  return canWords(members, line.what === "this" ? null : line.what, current, line.member ? members.find((m) => m.name === line.member!.name) : undefined);
}

const DAY = 24 * 3600_000;
const kept = new Map<string, RoomMessage[]>();
/** The app's answers on this phone, as lines the thread can draw in time order. */
export function roomAnswers(owner: string, now = Date.now()): RoomMessage[] {
  const live = (kept.get(owner) ?? []).filter((m) => now - Date.parse(m.at) < DAY);
  kept.set(owner, live);
  return live;
}
export function keepRoomAnswer(owner: string, body: string, now = Date.now()): RoomMessage[] {
  // A second and a half on: his own message is stamped by the server, and the answer reads after it.
  const m: RoomMessage = { id: `can-${now}`, from: "HAiGEN", from_kind: "agent", from_connection: null, to: "owner", to_connection: null, to_name: null, work_item_id: null, body, at: new Date(now + 1_500).toISOString() };
  const next = [...roomAnswers(owner, now), m].slice(-20);
  kept.set(owner, next);
  return next;
}
