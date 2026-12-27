import { describe, it, expect } from "vitest";
import { picks, pickKey, roomDoors, REACH_WORDS, type Door } from "./doors";
import type { HubAgent, RoomState, SeatLine } from "./hubClient";

const agent = (id: string, name: string, status = "connected"): HubAgent => ({ connection_id: id, display_name: name, status } as unknown as HubAgent);
const seat = (id: string, s: string, state: SeatLine["state"] = "away"): SeatLine => ({ connection_id: id, name: "x", seat: s, state, occupied: false, available: true });
const state = (seats: SeatLine[]): RoomState => ({ at: "", seats, flags: [], watchdog: { last_tick_at: null, overdue: false } });
const door = (id: string, s: string | null, leads = false, on = true): Door => ({ connection_id: id, name: s ?? "x", seat: s, kind: "claude_task", on, leads });
const AGENTS = [agent("c", "Claude"), agent("d", "Dot"), agent("a", "Alfred CLI"), agent("g", "Gone", "revoked")];

describe("who he can pick", () => {
  it("without the server's doors the names are whoever has been in the Room by name, and what a message does is not claimed", () => {
    const p = picks(AGENTS, null, state([seat("c", "P1"), seat("c", "Duet")]));
    expect(p.map((x) => [x.name, x.seat, x.reach])).toEqual([["P1", "P1", null], ["Duet", "Duet", null], ["Dot", null, null], ["Alfred CLI", null, null]]);
    // With nobody named in the Room either, there is the connection and nothing else.
    expect(picks(AGENTS, null, null).map((x) => [x.name, x.seat])).toEqual([["Claude", null], ["Dot", null], ["Alfred CLI", null]]);
  });
  it("a connection several share is shown as them, each by name, never as itself", () => {
    const p = picks(AGENTS, [door("c", "Duet", true), door("c", "P1")], state([seat("c", "P1"), seat("c", "Duet"), seat("c", "Duet on call"), seat("c", ""), seat("c", "Claude")]));
    expect(p.map((x) => x.name)).toEqual(["Duet", "P1", "Dot", "Alfred CLI"]);
    expect(p.find((x) => x.name === "P1")).toMatchObject({ id: "c", seat: "P1", key: pickKey("c", "P1") });
  });
  it("a name with a door wakes; a name with none, and an assistant with none, is read at its next check-in", () => {
    const p = picks(AGENTS, [door("c", "Duet", true), door("c", "P1")], state([seat("c", "Builder")]));
    expect(Object.fromEntries(p.map((x) => [x.name, x.reach]))).toEqual({ Duet: "wakes", P1: "wakes", Builder: "later", Dot: "later", "Alfred CLI": "later" });
  });
  it("a door that is off wakes nobody, and neither does another name's door", () => {
    const p = picks(AGENTS, [door("c", "Duet", true), door("c", "P1", false, false), door("d", null, true, false)], state([seat("c", "P1")]));
    expect(Object.fromEntries(p.map((x) => [x.name, x.reach]))).toMatchObject({ P1: "later", Dot: "later" });
  });
  it("whoever is holding the line is here, door or not, and its own woken session counts as it", () => {
    const p = picks(AGENTS, [door("c", "Duet", true), door("c", "P1"), door("d", null, true)], state([seat("c", "P1 on call", "holding"), seat("a", "", "holding")]));
    expect(Object.fromEntries(p.map((x) => [x.name, x.reach]))).toEqual({ Duet: "wakes", P1: "here", Dot: "wakes", "Alfred CLI": "here" });
  });
  it("an assistant he has revoked is not offered", () => {
    expect(picks(AGENTS, [], null).map((x) => x.name)).not.toContain("Gone");
  });
  it("every reach has its words, and none of them names a time", () => {
    for (const w of Object.values(REACH_WORDS)) expect(w).not.toMatch(/\d|second|minute|instant/i);
  });
});

describe("reading the doors", () => {
  it("a database without them is not an empty list", async () => {
    expect(await roomDoors({ rpc: async () => ({ data: null, error: { code: "PGRST202", message: "no such function" } }) })).toBeNull();
    expect(await roomDoors({ rpc: async () => ({ data: [door("c", "P1")], error: null }) })).toEqual([door("c", "P1")]);
  });
});
