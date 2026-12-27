// @vitest-environment jsdom
// A ROOM MESSAGE'S OWN MENU (Dave, 26 December 2026: every message action, everywhere). The Room's record is the server's and nothing
// in it is changed from here: the menu offers what leaves the message alone (copy, reply as a quote in his own box, remind, share,
// translate) and never an edit, a delete, a star, a pin or a reaction, which the record cannot take.
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import RoomScreen from "./RoomScreen";
import type { HubAgent, RoomMessage, RpcClient } from "./hubClient";

afterEach(() => { cleanup(); localStorage.clear(); });
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

const agent = { connection_id: "a", display_name: "Dot", status: "connected", rhythm: { every: "none" }, timezone: "UTC", policy: {}, last_checkin_at: null,
  next_due_at: null, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } } as unknown as HubAgent;
const msg = (id: string, o: Partial<RoomMessage>): RoomMessage => ({ id, from: "Dot", from_kind: "agent", from_connection: "a", to: "everyone", to_connection: null, to_name: null,
  work_item_id: null, body: "The wake proof passed on all five doors.", at: new Date().toISOString(), ...o });
const sent: unknown[] = [];
const client = { rpc: async (fn: string, a: unknown) => { sent.push([fn, a]); return { data: {}, error: null }; } } as unknown as RpcClient;
const open = () => render(<RoomScreen client={client} agents={[agent]} offline={false} onBack={() => {}} onChanged={() => {}}
  room={[msg("m1", {}), msg("m2", { from: "Dave", from_kind: "user", from_connection: null, body: "Good. Land it." })]} />);

describe("a Room message's menu", () => {
  it("is behind a button on every message with words, named for who said it", () => {
    open();
    expect(screen.getByRole("button", { name: "More Actions for Dot's Message" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More Actions for Your Message" })).toBeInTheDocument();
  });

  it("offers nothing that would change the Room's record, on his message or an assistant's", async () => {
    open();
    for (const who of ["Dot's Message", "Your Message"]) {
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "More Actions for " + who })); });
      const first = within(document.querySelector<HTMLElement>(".action-sheet")!).getAllByRole("button").map((b) => b.textContent);
      expect(first).toEqual(expect.arrayContaining(["Reply", "Copy", "More"]));
      for (const no of ["Edit", "Star", "Delete"]) expect(first).not.toContain(no);
      expect(document.querySelector(".chat-react-row")).toBeNull();
      await act(async () => { fireEvent.click(screen.getByText("More")); });
      const more = within(document.querySelector<HTMLElement>(".action-sheet")!).getAllByRole("button").map((b) => b.textContent);
      expect(more).toEqual(expect.arrayContaining(["Select Text", "Translate", "Share as Text"]));
      for (const no of ["Delete", "Pin to Top", "Edit and Resend", "Search This Conversation"]) expect(more).not.toContain(no);
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Cancel" })); });
    }
  });

  it("Reply puts a quote at the head of his own box, over what he had typed, and sends nothing", async () => {
    open();
    const box = document.querySelector<HTMLTextAreaElement>("textarea")!;
    fireEvent.change(box, { target: { value: "and the fifth door?" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "More Actions for Dot's Message" })); });
    await act(async () => { fireEvent.click(screen.getByText("Reply")); });
    expect(box.value).toBe("> Dot: The wake proof passed on all five doors.\nand the fifth door?");
    expect(sent.filter((c) => (c as [string])[0] !== "room_doors")).toEqual([]);
  });
});
