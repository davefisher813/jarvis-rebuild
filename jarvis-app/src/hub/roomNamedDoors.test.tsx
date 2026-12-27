// @vitest-environment jsdom
// WHO HE IS TALKING TO (Dave through Alfred, 27 December 2026: "each named agent has its own door in the app, Dave can pick who he is
// talking to"). The names above the box are the named agents, a connection several share is shown as them, the line under them says
// what his message does on the way, and a message to a name is sent by that name.
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import RoomScreen from "./RoomScreen";
import { forgetOutbox } from "../box/outbox";
import type { HubAgent, RoomState, RpcClient } from "./hubClient";
import type { Door } from "./doors";

afterEach(() => { cleanup(); forgetOutbox(); localStorage.clear(); document.getElementById("chat-dock-host")?.remove(); });
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

const agent = (id: string, name: string) => ({ connection_id: id, display_name: name, status: "connected", rhythm: { every: "none" }, timezone: "UTC", policy: {}, last_checkin_at: null,
  next_due_at: null, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } }) as unknown as HubAgent;
const AGENTS = [agent("c", "Claude"), agent("d", "Dot"), agent("a", "Alfred CLI")];
const door = (id: string, seat: string | null, leads = false): Door => ({ connection_id: id, name: seat ?? "x", seat, kind: "claude_task", on: true, leads });
const STATE: RoomState = { at: "", flags: [], watchdog: { last_tick_at: null, overdue: false },
  seats: [{ connection_id: "a", name: "Alfred CLI", seat: "", state: "holding", occupied: false, available: true }] };

function open(doors: Door[] | null, front = true, state: RoomState = STATE) {
  const sent: [string, Record<string, unknown>][] = [];
  const client = { rpc: async (fn: string, a: Record<string, unknown>) => {
    if (fn === "room_doors") return doors === null ? { data: null, error: { code: "PGRST202", message: "none" } } : { data: doors, error: null };
    sent.push([fn, a]);
    if (fn === "room_say" && doors === null) return { data: null, error: { code: "PGRST202", message: "none" } };
    return { data: { id: "m1", body: a?.p_body, at: new Date().toISOString() }, error: null };
  } } as unknown as RpcClient;
  if (front) { const host = document.createElement("div"); host.id = "chat-dock-host"; document.body.appendChild(host); }
  render(<RoomScreen {...(front ? { front: { onConnect: () => {} } } : {})} client={client} agents={AGENTS} state={state} offline={false} onBack={() => {}} onChanged={() => {}} room={[]} />);
  return sent;
}
const names = () => [...document.querySelectorAll(".hub-room-who .chip")].map((b) => b.textContent);
const reach = () => document.querySelector(".hub-room-reach")?.textContent ?? null;

describe("the names above the box", () => {
  it("are his assistants as they were while the server has no doors to tell", async () => {
    open(null);
    await act(async () => {});
    expect(names()).toEqual(["Everyone", "Claude", "Dot", "Alfred CLI"]);
  });
  it("are the named agents today where they have been in the Room by name, and a message to one leads with its name", async () => {
    const NAMED: RoomState = { ...STATE, seats: [...STATE.seats, { connection_id: "c", name: "Claude", seat: "P1", state: "away", occupied: false, available: true },
      { connection_id: "c", name: "Claude", seat: "Duet on call", state: "away", occupied: false, available: true }, { connection_id: "c", name: "Claude", seat: "Duet", state: "away", occupied: false, available: true }] };
    const sent = open(null, true, NAMED);
    await waitFor(() => expect(names()).toEqual(["Everyone", "P1", "Duet", "Dot", "Alfred CLI"]));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "P1" })); });
    expect(reach()).toBeNull();
    fireEvent.change(document.querySelector<HTMLTextAreaElement>("textarea")!, { target: { value: "where is the build" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    await waitFor(() => expect(sent.some(([fn]) => fn === "room_post_once")).toBe(true));
    expect(sent.find(([fn]) => fn === "room_post_once")![1]).toMatchObject({ p_body: "@P1 where is the build", p_to: "c" });
  });
  it("are the named agents once it does: Claude's connection is shown as Duet and P1", async () => {
    open([door("c", "Duet", true), door("c", "P1")]);
    await waitFor(() => expect(names()).toEqual(["Everyone", "Duet", "P1", "Dot", "Alfred CLI"]));
    expect(reach()).toBeNull();
  });
  it("picking one says what his message does on the way, in words that name no time", async () => {
    open([door("c", "Duet", true), door("c", "P1")]);
    await waitFor(() => expect(names()).toContain("P1"));
    const tap = (n: string) => act(async () => { fireEvent.click(screen.getByRole("button", { name: n })); });
    await tap("P1");
    expect(screen.getByRole("button", { name: "P1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Duet" })).toHaveAttribute("aria-pressed", "false");
    expect(reach()).toBe("Your Message Wakes It");
    await tap("Dot");
    expect(reach()).toBe("Reads It at Its Next Check-In");
    await tap("Alfred CLI");
    expect(reach()).toBe("Here Now");
    await tap("Everyone");
    expect(reach()).toBeNull();
  });
  it("a message to P1 is sent to P1 by name, and the pick is kept with the box", async () => {
    const sent = open([door("c", "Duet", true), door("c", "P1")]);
    await waitFor(() => expect(names()).toContain("P1"));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "P1" })); });
    const box = document.querySelector<HTMLTextAreaElement>("textarea")!;
    expect(box.placeholder).toBe("Message P1");
    fireEvent.change(box, { target: { value: "where is the build" } });
    expect(Object.values({ ...localStorage }).map((v) => JSON.parse(String(v)).to)).toContainEqual({ id: "c", name: "P1", seat: "P1" });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    await waitFor(() => expect(sent.some(([fn]) => fn === "room_say")).toBe(true));
    expect(sent.find(([fn]) => fn === "room_say")![1]).toMatchObject({ p_body: "where is the build", p_to: "c", p_seat: "P1" });
    expect(sent.some(([fn]) => fn === "room_post_once" || fn === "room_post")).toBe(false);
  });
  it("a message to Dot, who has one name, goes as it always has", async () => {
    const sent = open([door("c", "Duet", true), door("c", "P1")]);
    await waitFor(() => expect(names()).toContain("P1"));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Dot" })); });
    fireEvent.change(document.querySelector<HTMLTextAreaElement>("textarea")!, { target: { value: "check this" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    await waitFor(() => expect(sent.some(([fn]) => fn === "room_post_once")).toBe(true));
    expect(sent.some(([fn]) => fn === "room_say")).toBe(false);
  });
  it("on the Hub's own Room page the sheet lists the same names, each with what a message does", async () => {
    open([door("c", "Duet", true), door("c", "P1")], false);
    await act(async () => {});
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send To" })); });
    await waitFor(() => expect(document.querySelector(".sheet-scrim .row")).not.toBeNull());
    const rows = [...document.querySelectorAll(".sheet-scrim .row")].map((b) => (b.textContent ?? "").replace(/\s+/g, " ").trim());
    expect(rows.some((r) => r.startsWith("P1") && r.includes("Your Message Wakes It"))).toBe(true);
    expect(rows.some((r) => r.startsWith("Dot") && r.includes("Reads It at Its Next Check-In"))).toBe(true);
    expect(rows.some((r) => r.startsWith("Claude"))).toBe(false);
  });
  it("Who Is Here names them too, and a draft addressed to the shared connection is not sent until he picks a name", async () => {
    localStorage.setItem("haigen.box.v1:room:local", JSON.stringify({ text: "old words", files: [], pasted: null, to: { id: "c", name: "Claude" } }));
    const sent = open([door("c", "Duet", true), door("c", "P1")]);
    await waitFor(() => expect(names()).toContain("P1"));
    const here = [...document.querySelectorAll(".core-line-title")].map((n) => n.textContent);
    expect(here).toEqual(expect.arrayContaining(["Duet", "P1", "Dot", "Alfred CLI"]));
    expect(here).not.toContain("Claude");
    expect(document.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("old words");
    expect(document.querySelectorAll('.hub-room-who .chip[aria-pressed="true"]').length).toBe(0);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    expect(sent.some(([fn]) => fn === "room_post_once" || fn === "room_say" || fn === "room_post")).toBe(false);
    expect(document.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("old words");
    expect(document.body.textContent).toContain("Choose Who");
  });
});
