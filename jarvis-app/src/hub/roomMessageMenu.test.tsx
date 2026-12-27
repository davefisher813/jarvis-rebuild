// @vitest-environment jsdom
// A ROOM MESSAGE'S OWN MENU (Dave, 26 December 2026: every message action, everywhere; 27 December: none of it may wait). It is the one
// menu every message has. The Room's record is the server's and append-only, so nothing in it is changed from here, and each thing is
// done the Room's way: an edit of his own message is a correction posted in reply to it, a delete is a taking back posted as a
// cancellation once his Undo has left the screen, his reactions, stars and pins are kept on the phone, and an assistant can be made quiet.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import RoomScreen from "./RoomScreen";
import type { HubAgent, RoomMessage, RpcClient } from "./hubClient";
import { HOLD_MS, forgetOutbox, outbox } from "../box/outbox";
import { resetToasts, subscribeToast, type ToastState } from "../shared/toast";
import { forgetRoomMarks, markRoom, oweRoomJump, roomMarks } from "./roomMarks";
import { forgetRoomQuiet } from "./roomQuiet";
import { roomStarred } from "../chat/ConversationTools";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

const agent = { connection_id: "a", display_name: "Dot", status: "connected", rhythm: { every: "none" }, timezone: "UTC", policy: {}, last_checkin_at: null,
  next_due_at: null, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } } as unknown as HubAgent;
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (id: string, o: Partial<RoomMessage>): RoomMessage => ({ id, from: "Dot", from_kind: "agent", from_connection: "a", to: "everyone", to_connection: null, to_name: null,
  work_item_id: null, body: "The wake proof passed on all five doors.", at: ago(5), ...o });
const his = (id: string, o: Partial<RoomMessage> = {}) => msg(id, { from: "Dave", from_kind: "user", from_connection: null, body: "Good. Land it.", at: ago(4), ...o });

type Call = [string, Record<string, unknown>];
let calls: Call[] = [];
/** What the stand-in server does with his edits and takings back, and whether it is reading his quiet list. */
let server: { say: "ok" | "missing"; quietLive: boolean; quiet: string[] };
const client = { rpc: async (fn: string, a: Record<string, unknown>) => {
  // The Room reads its doors when it opens (hub/doors.ts): a read of who can be named, which this server does not have. Not counted below.
  if (fn === "room_doors") return { data: null, error: { code: "PGRST202", message: "Could not find the function public.room_doors" } };
  calls.push([fn, a]);
  if (fn === "owner_ping_agents") return { data: { ok: true, live: server.quietLive, quiet: server.quiet }, error: null };
  if (fn === "owner_ping_agent_set") { server.quiet = a.p_how === "quiet" ? [...server.quiet, String(a.p_connection)] : server.quiet.filter((x) => x !== a.p_connection); return { data: { ok: true, live: true }, error: null }; }
  if (fn === "room_say") return server.say === "missing" ? { data: null, error: { code: "PGRST202", message: "Could not find the function public.room_say" } }
    : { data: { id: "srv-" + String(a.p_key), body: a.p_body, from_kind: "user", at: new Date().toISOString() }, error: null };
  return { data: {}, error: null };
} } as unknown as RpcClient;
const posts = () => calls.filter(([fn]) => fn === "room_say" || fn.startsWith("room_post"));

const ROOM = [msg("m1", {}), his("m2")];
const Room = ({ room }: { room: RoomMessage[] }) => <RoomScreen client={client} agents={[agent]} offline={false} onBack={() => {}} onChanged={() => {}} room={room} />;
let view: ReturnType<typeof render>;
const open = async (room: RoomMessage[] = ROOM) => { view = render(<Room room={room} />); await run(20); };
const run = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const line = (id: string) => document.querySelector<HTMLElement>(`.hub-room-msg[data-mid="${id}"]`);
const sheet = () => within([...document.querySelectorAll<HTMLElement>(".action-sheet")][0]!);
const menu = async (who: string) => { await act(async () => { fireEvent.click(screen.getByRole("button", { name: "More Actions for " + who })); }); };
const pick = async (name: string) => { await act(async () => { fireEvent.click(sheet().getByRole("button", { name })); }); await run(10); };
const names = () => sheet().getAllByRole("button").map((b) => b.textContent);
const cancel = async () => { await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Cancel" })); }); };
const editTo = async (words: string) => {
  await menu("Your Message"); await pick("Edit");
  fireEvent.change(screen.getByRole("textbox", { name: "Your message" }), { target: { value: words } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
  await run(10);
};
const takeBack = async () => {
  await menu("Your Message"); await pick("More"); await pick("Delete");
  expect(screen.getByText("Delete This Message?")).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Delete Message" })); });
  await run(10);
};

let toast: ToastState | null = null;
let off = () => {};
beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); forgetOutbox(); forgetRoomMarks(); forgetRoomQuiet();
  calls = []; server = { say: "ok", quietLive: false, quiet: [] };
  toast = null; off = subscribeToast((t) => { if (t) toast = t; });
});
afterEach(() => { cleanup(); off(); act(() => resetToasts()); forgetOutbox(); forgetRoomMarks(); forgetRoomQuiet(); vi.useRealTimers(); });

describe("a Room message's menu", () => {
  it("is behind a button on every message with words, named for who said it", async () => {
    await open();
    expect(screen.getByRole("button", { name: "More Actions for Dot's Message" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More Actions for Your Message" })).toBeInTheDocument();
  });

  it("is the one menu: his own message can be edited and deleted, an assistant's cannot, and both take his marks", async () => {
    await open();
    await menu("Your Message");
    expect(names()).toEqual(expect.arrayContaining(["Reply", "Copy", "Edit", "Star", "More"]));
    expect(document.querySelectorAll(".chat-react-pick")).toHaveLength(6);
    await pick("More");
    expect(names()).toEqual(expect.arrayContaining(["Select Text", "Pin to Top", "Translate", "Share as Text", "Delete"]));
    for (const no of ["Edit and Resend", "Search This Conversation", "Quiet This Assistant"]) expect(names()).not.toContain(no);
    await cancel();
    await menu("Dot's Message");
    expect(names()).toEqual(expect.arrayContaining(["Reply", "Copy", "Star", "More"]));
    expect(names()).not.toContain("Edit");
    expect(document.querySelectorAll(".chat-react-pick")).toHaveLength(6);
    await pick("More");
    expect(names()).toContain("Pin to Top");
    for (const no of ["Delete", "Edit and Resend", "Search This Conversation"]) expect(names()).not.toContain(no);
  });

  it("Reply puts a quote at the head of his own box, over what he had typed, and sends nothing", async () => {
    await open();
    const box = document.querySelector<HTMLTextAreaElement>("textarea")!;
    fireEvent.change(box, { target: { value: "and the fifth door?" } });
    await menu("Dot's Message"); await pick("Reply");
    expect(box.value).toBe("> Dot: The wake proof passed on all five doors.\nand the fifth door?");
    await run(HOLD_MS * 2);
    expect(posts()).toEqual([]);
  });
});

describe("editing his own Room message", () => {
  it("the line reads the new words and says Edited at once, and once Undo has left the screen a correction is posted in reply to it", async () => {
    await open();
    await editTo("Good. Land it today.");
    expect(line("m2")).toHaveTextContent("Good. Land it today.");
    expect(line("m2")).toHaveTextContent("Edited");
    expect(document.querySelectorAll(".hub-room-msg.mine"), "the correction is never a line of its own").toHaveLength(1);
    expect(toast).toMatchObject({ message: "Message Edited", actionLabel: "Undo" });
    await run(HOLD_MS - 1_000);
    expect(posts(), "nothing is posted while Undo is on the screen").toEqual([]);
    await run(1_500);
    expect(posts()).toHaveLength(1);
    expect(posts()[0]).toEqual(["room_say", expect.objectContaining({ p_body: "Good. Land it today.", p_to: null, p_purpose: "correction", p_reply_to: "m2" })]);
    expect(posts()[0]![1].p_key, "under the key of the entry on the phone, so a second try is the same message").toBe(outbox()[0]!.id);
  });

  it("a private message's correction goes to the same assistant and nobody else", async () => {
    await open([msg("m1", {}), his("m2", { to: "agent", to_connection: "a", to_name: "Dot" })]);
    await editTo("Only for Dot, corrected.");
    await run(HOLD_MS + 200);
    expect(posts()[0]![1]).toMatchObject({ p_to: "a", p_purpose: "correction", p_reply_to: "m2" });
  });

  it("Undo truly un-sends: his first words are back and nothing is ever posted", async () => {
    await open();
    await editTo("Good. Land it today.");
    await act(async () => { toast!.onAction!(); });
    await run(HOLD_MS * 3);
    expect(line("m2")).toHaveTextContent("Good. Land it.");
    expect(line("m2")).not.toHaveTextContent("Edited");
    expect(posts()).toEqual([]);
    expect(outbox()).toEqual([]);
  });

  it("when the Room holds the correction, the first line is drawn with it and the correction is not drawn", async () => {
    await open([...ROOM, his("m3", { purpose: "correction", reply_to: "m2", body: "Good. Land it tonight.", at: ago(1) })]);
    expect(line("m2")).toHaveTextContent("Good. Land it tonight.");
    expect(line("m2")).toHaveTextContent("Edited");
    expect(line("m3")).toBeNull();
    expect(document.querySelectorAll(".hub-room-msg[data-mid]")).toHaveLength(2);
  });

  it("an edit that changes nothing posts nothing", async () => {
    await open();
    await menu("Your Message"); await pick("Edit");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
    await run(HOLD_MS * 2);
    expect(posts()).toEqual([]);
    expect(toast).toBeNull();
  });

  it("a Room that cannot take it yet: his first words are back, it says so plainly with Try Again, and no plain post is made in its place", async () => {
    server.say = "missing";
    await open();
    await editTo("Good. Land it today.");
    await run(HOLD_MS + 500);
    expect(line("m2")).toHaveTextContent("Good. Land it.");
    expect(line("m2")).not.toHaveTextContent("Edited");
    expect(line("m2")).toHaveTextContent("Edit Not Sent");
    expect(line("m2")).toHaveTextContent("The Room Cannot Take That Yet");
    expect(posts().map(([fn]) => fn)).toEqual(["room_say"]);
    server.say = "ok";
    await act(async () => { fireEvent.click(within(line("m2")!).getByRole("button", { name: "Try Again" })); });
    await run(500);
    expect(posts().map(([fn, a]) => [fn, a.p_purpose])).toEqual([["room_say", "correction"], ["room_say", "correction"]]);
    expect(line("m2")).toHaveTextContent("Good. Land it today.");
    expect(line("m2")).not.toHaveTextContent("Edit Not Sent");
  });
});

describe("taking back his own Room message", () => {
  it("asks once, the line goes with Undo, and once Undo has left the screen a cancellation is posted in reply to it", async () => {
    await open();
    await takeBack();
    expect(line("m2")).toBeNull();
    expect(toast).toMatchObject({ message: "Message Deleted · Assistants Who Read It Are Told", actionLabel: "Undo" });
    await run(HOLD_MS - 1_000);
    expect(posts(), "nothing is posted while Undo is on the screen").toEqual([]);
    await run(1_500);
    expect(posts()).toHaveLength(1);
    expect(posts()[0]).toEqual(["room_say", expect.objectContaining({ p_to: null, p_purpose: "cancellation", p_reply_to: "m2" })]);
    expect(String(posts()[0]![1].p_body)).toBe("I took this message back. Please disregard it.\n> Good. Land it.");
    expect(line("m2")).toBeNull();
    expect(document.querySelectorAll(".hub-room-msg.mine"), "the cancellation is never a line").toHaveLength(0);
  });

  it("Cancel at the question leaves everything as it was", async () => {
    await open();
    await menu("Your Message"); await pick("More"); await pick("Delete");
    await cancel();
    await run(HOLD_MS * 2);
    expect(line("m2")).toHaveTextContent("Good. Land it.");
    expect(posts()).toEqual([]);
  });

  it("Undo truly un-sends: the line is back and nothing is ever posted", async () => {
    await open();
    await takeBack();
    await act(async () => { toast!.onAction!(); });
    await run(HOLD_MS * 3);
    expect(line("m2")).toHaveTextContent("Good. Land it.");
    expect(posts()).toEqual([]);
  });

  it("an Undo that comes after it was posted says it cannot be undone, and takes nothing back", async () => {
    await open();
    await takeBack();
    const undo = toast!.onAction!;
    await run(HOLD_MS + 500);
    await act(async () => { undo(); });
    expect(toast).toMatchObject({ error: true, message: "Already Taken Back · It Cannot Be Undone" });
    expect(posts()).toHaveLength(1);
  });

  it("when the Room holds the cancellation, neither it nor the message it took back is drawn", async () => {
    await open([...ROOM, his("m3", { purpose: "cancellation", reply_to: "m2", body: "I took this message back. Please disregard it.\n> Good. Land it.", at: ago(1) })]);
    expect(line("m2")).toBeNull();
    expect(line("m3")).toBeNull();
    expect(line("m1")).not.toBeNull();
  });

  it("a post that fails puts the line back and says so with Try Again; Leave It keeps the message", async () => {
    server.say = "missing";
    await open();
    await takeBack();
    expect(line("m2")).toBeNull();
    await run(HOLD_MS + 500);
    expect(line("m2")).toHaveTextContent("Good. Land it.");
    expect(line("m2")).toHaveTextContent("Not Taken Back");
    expect(posts().map(([fn]) => fn), "never a plain post in its place").toEqual(["room_say"]);
    server.say = "ok";
    await act(async () => { fireEvent.click(within(line("m2")!).getByRole("button", { name: "Try Again" })); });
    await run(500);
    expect(line("m2")).toBeNull();
    expect(posts()).toHaveLength(2);
  });

  it("Leave It on a failed taking back keeps the message and drops the try", async () => {
    server.say = "missing";
    await open();
    await takeBack();
    await run(HOLD_MS + 500);
    await act(async () => { fireEvent.click(within(line("m2")!).getByRole("button", { name: "Leave It" })); });
    expect(line("m2")).toHaveTextContent("Good. Land it.");
    expect(line("m2")).not.toHaveTextContent("Not Taken Back");
    expect(outbox()).toEqual([]);
  });
});

describe("his marks on a Room message", () => {
  it("a reaction is a chip on the line, kept on this phone under his account, and nothing is posted for it", async () => {
    await open();
    await menu("Dot's Message");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "React 👍" })); });
    expect(within(line("m1")!).getByRole("button", { name: "Remove 👍" })).toBeInTheDocument();
    expect(Object.keys(localStorage).filter((k) => k.startsWith("jarvis.room.marks"))).toEqual(["jarvis.room.marks.v1:local"]);
    expect(roomMarks("local").m1).toMatchObject({ react: ["👍"], who: "Dot", text: "The wake proof passed on all five doors." });
    await act(async () => { fireEvent.click(within(line("m1")!).getByRole("button", { name: "Remove 👍" })); });
    expect(within(line("m1")!).queryByRole("button", { name: "Remove 👍" })).toBeNull();
    expect(roomMarks("local")).toEqual({});
    await run(HOLD_MS * 2);
    expect(posts()).toEqual([]);
  });

  it("a star is said on the line and is in Starred Messages with the rest; Remove Star takes it off", async () => {
    await open();
    await menu("Dot's Message"); await pick("Star");
    expect(line("m1")).toHaveTextContent("Starred");
    expect(roomStarred(roomMarks("local")).map((m) => [m.id, m.data.text])).toEqual([["m1", "The wake proof passed on all five doors."]]);
    await menu("Dot's Message");
    expect(names()).toContain("Remove Star");
    await pick("Remove Star");
    expect(line("m1")).not.toHaveTextContent("Starred");
    expect(roomStarred(roomMarks("local"))).toEqual([]);
    expect(posts()).toEqual([]);
  });

  it("a pin is said on the line and named in one line at the top of the Room, and Unpin takes the line away", async () => {
    await open();
    expect(document.querySelector(".chat-pinned")).toBeNull();
    await menu("Your Message"); await pick("More"); await pick("Pin to Top");
    expect(line("m2")).toHaveTextContent("Pinned");
    expect(screen.getByRole("button", { name: "Pinned: Good. Land it." })).toBeInTheDocument();
    await menu("Your Message"); await pick("More"); await pick("Unpin");
    expect(document.querySelector(".chat-pinned")).toBeNull();
    expect(posts()).toEqual([]);
  });

  it("a tap on the pinned line goes to the message, and one further back than the Room shows says so", async () => {
    markRoom("local", "m1", { who: "Dot", text: "The wake proof passed on all five doors.", at: ago(5) }, { pin: ago(1) });
    await open();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pinned: The wake proof passed on all five doors." })); });
    expect(line("m1")).toHaveClass("chat-row-found");
    cleanup(); localStorage.clear(); forgetRoomMarks();
    markRoom("local", "long-gone", { who: "Dot", text: "An old line.", at: ago(9000) }, { pin: ago(1) });
    await open();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Pinned: An old line." })); });
    expect(toast?.message).toBe("That Message Is Further Back Than the Room Shows");
  });

  it("a Room message picked in Starred Messages is gone to when the Room is on the screen", async () => {
    oweRoomJump("m2");
    await open();
    expect(line("m2")).toHaveClass("chat-row-found");
    expect(line("m1")).not.toHaveClass("chat-row-found");
  });

  it("his marks are his account's: another account on this phone sees none of them", async () => {
    await open();
    await menu("Dot's Message"); await pick("Star");
    expect(roomMarks("someone-else")).toEqual({});
  });
});

describe("one assistant, quiet", () => {
  it("is not offered until the server says it reads his list", async () => {
    await open();
    await menu("Dot's Message"); await pick("More");
    expect(names()).not.toContain("Quiet This Assistant");
  });

  it("opening the Room asks the server nothing about it: the list is read when he opens an assistant's menu", async () => {
    server.quietLive = true;
    await open();
    await run(HOLD_MS);
    expect(calls).toEqual([]);
    await menu("Your Message");
    expect(calls).toEqual([]);
    await cancel();
    await menu("Dot's Message");
    await run(10);
    expect(calls.map(([fn]) => fn)).toEqual(["owner_ping_agents"]);
  });

  it("Quiet This Assistant is under More on that assistant's message, sets it on the server, and turns into the way back", async () => {
    server.quietLive = true;
    await open();
    await menu("Dot's Message"); await pick("More");
    expect(names()).toContain("Quiet This Assistant");
    await pick("Quiet This Assistant");
    expect(calls.filter(([fn]) => fn === "owner_ping_agent_set")).toEqual([["owner_ping_agent_set", { p_connection: "a", p_how: "quiet" }]]);
    expect(toast).toMatchObject({ message: "Dot Is Quiet · Its Messages Still Arrive", actionLabel: "Undo" });
    expect(line("m1"), "the line still arrives").toHaveTextContent("The wake proof passed on all five doors.");
    await menu("Dot's Message"); await pick("More");
    expect(names()).toContain("Let This Assistant Buzz");
    await pick("Let This Assistant Buzz");
    expect(calls.filter(([fn]) => fn === "owner_ping_agent_set").at(-1)).toEqual(["owner_ping_agent_set", { p_connection: "a", p_how: "buzz" }]);
    expect(posts(), "nothing is said in the Room about it").toEqual([]);
  });

  it("is never offered on his own message", async () => {
    server.quietLive = true;
    await open();
    await menu("Your Message"); await pick("More");
    expect(names()).not.toContain("Quiet This Assistant");
  });
});
