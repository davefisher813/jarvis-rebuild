// @vitest-environment jsdom
// EVERYTHING HE CAN DO WITH A MESSAGE (Dave, 26 December 2026: "edit options on messages, and all options like that"). The real
// conversation on a thread with history: the menu's actions are taken as he takes them and read back from what was saved. An edit is
// marked and goes back exactly, a delete waits in the Trash under its own id, a reply carries what it answers to the page and to the
// model, a star, a pin and a reaction are said under the message, and a message becomes a task, a reminder or a note with one receipt.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { ChatService } from "./ChatService";
import { ENTITY_CHAT, type ChatMessageData } from "./types";
import type { AIService } from "../ai/AIService";
import { resetToasts, subscribeToast, type ToastState } from "../shared/toast";
import { ENTITY_NOTE, ENTITY_TASK } from "../notes/types";
import { clearReply } from "./replyTo";
import { closeChatTool, openChatTool } from "./chatTools";
import { forgetRoomMarks, markRoom, takeRoomJump } from "../hub/roomMarks";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));

const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** The line is read against his records first, which takes real time on a busy machine: waited for, never guessed at. */
const until = async (ok: () => boolean) => { for (let i = 0; i < 60 && !ok(); i++) await wait(100); };
const asked = () => ai.completeTurn.mock.calls.length + ai.complete.mock.calls.length > 0;
let toast: ToastState | null = null;
let off = () => {};
let net: InMemoryAdapter;
const OWNER = "menu-owner";
const rowsOf = async (type: string) => await net.listForUser(OWNER, type);
const said = async () => (await rowsOf(ENTITY_CHAT)).map((r) => ({ id: r.id, ...(r.data as unknown as ChatMessageData) }));
const byText = async (t: string) => (await said()).find((m) => m.text === t)!;

/** A thread he has used: the newest lines a few minutes old, so they are today's and are drawn. */
async function open() {
  net = new InMemoryAdapter();
  const at = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();
  await net.create(OWNER, ENTITY_CHAT, { role: "user", text: "pay the electrician on friday", ts: at(9) } as never);
  await net.create(OWNER, ENTITY_CHAT, { role: "jarvis", text: "Noted. The electrician is on your list.", ts: at(8) } as never);
  await net.create(OWNER, ENTITY_CHAT, { role: "user", text: "and call the plumber", ts: at(7) } as never);
  await net.create(OWNER, ENTITY_CHAT, { role: "jarvis", text: "The plumber is on your list too.", ts: at(6) } as never);
  render(<NotesProvider userId={OWNER} store={new Store(net)}><ChatFlow main /></NotesProvider>);
  await wait(300);
}
const row = (text: string) => [...document.querySelectorAll<HTMLElement>(".chat-row")].find((r) => r.querySelector(".chat-text")?.textContent === text)!;
/** The message's own menu, by the button a keyboard and VoiceOver get. */
const menu = async (text: string) => {
  await act(async () => { fireEvent.click(row(text).querySelector(".row-menu-btn")!); });
  return document.querySelector<HTMLElement>(".action-sheet")!;
};
const pick = async (name: string | RegExp) => { await act(async () => { fireEvent.click(within(document.querySelector<HTMLElement>(".action-sheet")!).getByRole("button", { name })); }); await wait(50); };
const more = async (text: string, name: string | RegExp) => { await menu(text); await pick("More"); await pick(name); };

beforeEach(() => {
  localStorage.clear(); vi.useFakeTimers({ shouldAdvanceTime: true });
  ai.complete.mockReset(); ai.completeTurn.mockReset();
  toast = null; off = subscribeToast((t) => { if (t) toast = t; });
});
afterEach(() => { cleanup(); off(); act(() => { resetToasts(); clearReply(null); closeChatTool(); }); vi.useRealTimers(); });

describe("a message's own menu", () => {
  it("offers his own message an edit and HAiGEN's none, and both the same reactions", async () => {
    await open();
    const mine = await menu("and call the plumber");
    const names = within(mine).getAllByRole("button").map((b) => b.textContent);
    expect(names).toEqual(expect.arrayContaining(["Reply", "Copy", "Edit", "Star", "Remind Me", "Make a Task", "More"]));
    expect(document.querySelectorAll(".chat-react-pick")).toHaveLength(6);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Cancel" })); });
    const theirs = await menu("Noted. The electrician is on your list.");
    expect(within(theirs).queryByRole("button", { name: "Edit" })).toBeNull();
    expect(within(theirs).getByRole("button", { name: "Reply" })).toBeInTheDocument();
  });

  it("edits his words where they stand, says Edited, and Undo puts them back exactly", async () => {
    await open();
    await menu("and call the plumber"); await pick("Edit");
    fireEvent.change(screen.getByRole("textbox", { name: "Your message" }), { target: { value: "and call the plumber before noon" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
    await wait(100);
    const after = await byText("and call the plumber before noon");
    expect(after.edited).toBeTruthy();
    expect(row("and call the plumber before noon")).toHaveTextContent("Edited");
    expect(toast?.message).toBe("Message Edited");
    await act(async () => { toast!.onAction!(); });
    await wait(100);
    const back = await byText("and call the plumber");
    expect(back.edited).toBeUndefined();
    expect(row("and call the plumber")).not.toHaveTextContent("Edited");
  });

  it("an edit that changes nothing saves nothing", async () => {
    await open();
    await menu("and call the plumber"); await pick("Edit");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
    await wait(100);
    expect((await byText("and call the plumber")).edited).toBeUndefined();
    expect(toast).toBeNull();
  });

  it("a star, a pin and a reaction are saved on the message and said under it; the pin is named at the top", async () => {
    await open();
    await menu("and call the plumber"); await pick("Star");
    await more("and call the plumber", "Pin to Top");
    await menu("and call the plumber");
    await act(async () => { fireEvent.click(document.querySelector(".chat-react-pick")!); });
    await wait(100);
    const m = await byText("and call the plumber");
    expect(m.star).toBeTruthy(); expect(m.pin).toBeTruthy(); expect(m.react).toHaveLength(1);
    const marks = row("and call the plumber").querySelector(".chat-marks")!;
    expect(marks).toHaveTextContent("Starred"); expect(marks).toHaveTextContent("Pinned");
    expect(document.querySelector(".chat-pinned")).toHaveTextContent("and call the plumber");
    // The same menu takes each one off again, and the pinned line goes with its pin.
    await menu("and call the plumber"); await pick("Remove Star");
    await more("and call the plumber", "Unpin");
    await act(async () => { fireEvent.click(row("and call the plumber").querySelector(".chat-reacted")!); });
    await wait(100);
    const clear = await byText("and call the plumber");
    expect(clear.star).toBeUndefined(); expect(clear.pin).toBeUndefined(); expect(clear.react ?? []).toHaveLength(0);
    expect(document.querySelector(".chat-pinned")).toBeNull();
    expect(row("and call the plumber").querySelector(".chat-marks")).toBeNull();
  });

  it("Starred Messages lists a starred Room message with the rest, says where it is, and a tap goes to the Room for it", async () => {
    forgetRoomMarks();
    markRoom(OWNER, "room-m1", { who: "Dot", text: "The wake proof passed on all five doors.", at: new Date().toISOString() }, { star: new Date().toISOString() });
    net = new InMemoryAdapter();
    await net.create(OWNER, ENTITY_CHAT, { role: "user", text: "and call the plumber", ts: new Date(Date.now() - 60_000).toISOString(), star: new Date(Date.now() - 30_000).toISOString() } as never);
    const went: string[] = [];
    render(<NotesProvider userId={OWNER} store={new Store(net)}><ChatFlow main onOpen={(kind) => went.push(kind)} /></NotesProvider>);
    await wait(300);
    await act(async () => { openChatTool("starred"); });
    await wait(100);
    const rows = [...document.querySelectorAll<HTMLElement>(".chat-tool-sheet .chat-said-row")];
    expect(rows.map((r) => r.querySelector(".chat-said-line")?.textContent)).toEqual(["The wake proof passed on all five doors.", "and call the plumber"]);
    expect(rows[0]).toHaveTextContent("Dot"); expect(rows[0]).toHaveTextContent("The Room");
    expect(rows[1]).not.toHaveTextContent("The Room");
    await act(async () => { fireEvent.click(rows[0]!); });
    expect(went).toEqual(["room"]);
    expect(takeRoomJump(), "the Room is owed the line to go to").toBe("room-m1");
    forgetRoomMarks();
  });

  it("a reply names what it answers above the box, carries it on the line, and tells the model as a quote", async () => {
    await open();
    ai.completeTurn.mockResolvedValue({ text: "About four hundred.", toolCalls: [], stop: "end_turn" });
    ai.complete.mockResolvedValue("About four hundred.");
    await menu("Noted. The electrician is on your list."); await pick("Reply");
    expect(document.querySelector("[data-replying]")).toHaveTextContent("Replying to HAiGEN: Noted. The electrician is on your list.");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "what was the quote he gave me, do you remember it" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    await until(asked);
    await wait(300);
    const sent = await byText("what was the quote he gave me, do you remember it");
    expect(sent.reply).toMatchObject({ role: "jarvis", text: "Noted. The electrician is on your list." });
    expect(document.querySelector("[data-replying]")).toBeNull();
    expect(row("what was the quote he gave me, do you remember it").querySelector(".chat-quote")).toHaveTextContent("Noted. The electrician is on your list.");
    const sentToModel = JSON.stringify([...ai.completeTurn.mock.calls, ...ai.complete.mock.calls]);
    expect(sentToModel).toContain("Replying to your earlier message");
  });

  it("Stop Replying takes the quote off, and the next line carries none", async () => {
    await open();
    ai.completeTurn.mockResolvedValue({ text: "Fine.", toolCalls: [], stop: "end_turn" });
    ai.complete.mockResolvedValue("Fine.");
    await menu("Noted. The electrician is on your list."); await pick("Reply");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Stop Replying" })); });
    expect(document.querySelector("[data-replying]")).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "how is the weather looking for the weekend ahead" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    await wait(800);
    expect((await byText("how is the weather looking for the weekend ahead")).reply).toBeUndefined();
  });

  it("Delete asks once, the message waits in the Trash, and Undo brings it back under its own id", async () => {
    await open();
    const before = await byText("and call the plumber");
    await more("and call the plumber", "Delete");
    expect(screen.getByText("Delete This Message?")).toBeInTheDocument();
    // Nothing has gone yet: the question is the only thing that happened.
    expect((await said()).some((m) => m.id === before.id)).toBe(true);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Delete Message" })); });
    await wait(200);
    expect((await said()).some((m) => m.id === before.id)).toBe(false);
    expect(row("and call the plumber")).toBeUndefined();
    expect(toast?.message).toBe("Message Deleted");
    await act(async () => { toast!.onAction!(); });
    await wait(200);
    const back = (await said()).find((m) => m.id === before.id);
    expect(back?.text).toBe("and call the plumber");
    expect(row("and call the plumber")).toBeDefined();
  });

  it("a deleted message that made a change leaves its bare receipt, and bringing it back takes the receipt away again", async () => {
    net = new InMemoryAdapter();
    const chat = new ChatService(new Store(net), OWNER);
    const id = await net.create(OWNER, ENTITY_CHAT, { role: "jarvis", text: "Added pay the electrician", ts: new Date().toISOString(), provenance: { kind: "action", operation: { id: "op-1", tool: "create_task", state: "saved" } } } as never);
    const was = await chat.remove(id);
    let all = await said();
    expect(all.map((m) => m.text)).toEqual(["Task Added"]);
    expect(all[0]).toMatchObject({ receipt: true, stoodFor: id });
    await chat.putBack(was!);
    all = await said();
    expect(all.map((m) => m.text)).toEqual(["Added pay the electrician"]);
    expect(all[0]!.id).toBe(id);
  });

  it("a message becomes a task, a reminder or a note in his own words, each with a receipt and an Undo that takes it back", async () => {
    await open();
    await menu("and call the plumber"); await pick("Make a Task");
    await wait(200);
    let tasks = await rowsOf(ENTITY_TASK);
    expect(tasks.map((t) => (t.data as { text: string }).text)).toEqual(["and call the plumber"]);
    expect(toast?.message).toBe("Task Added");
    await act(async () => { toast!.onAction!(); });
    await wait(200);
    expect(await rowsOf(ENTITY_TASK)).toHaveLength(0);

    await menu("and call the plumber"); await pick("Remind Me");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Tomorrow Morning" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Set" })); });
    await wait(200);
    tasks = await rowsOf(ENTITY_TASK);
    const rem = (tasks[0]!.data as { text: string; reminder?: { time: string; repeat: { kind: string }; startDate: string } });
    expect(rem.text).toBe("and call the plumber");
    expect(rem.reminder?.repeat.kind).toBe("once");
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA");
    expect(rem.reminder?.startDate).toBe(tomorrow);
    expect(toast?.message).toMatch(/^Reminder Set/);

    await more("and call the plumber", "Make a Note");
    await wait(300);
    const notes = await rowsOf(ENTITY_NOTE);
    expect(notes).toHaveLength(1);
    expect(toast?.message).toBe("Note Saved");
  });

  it("a reminder in the past is refused in words and saves nothing", async () => {
    await open();
    await menu("and call the plumber"); await pick("Remind Me");
    fireEvent.change(document.querySelector<HTMLInputElement>(".sheet-form input[type=time]")!, { target: { value: "00:00" } });
    const day = document.querySelector<HTMLElement>(".sheet-form .chip[aria-pressed='false']");
    expect(day).not.toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Today" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Set" })); });
    await wait(200);
    expect(screen.getByText("Pick a Time Still Ahead")).toBeInTheDocument();
    expect(await rowsOf(ENTITY_TASK)).toHaveLength(0);
  });

  it("search inside the conversation forgives a slip and says so; a tap closes the sheet", async () => {
    await open();
    await more("and call the plumber", "Search This Conversation");
    const field = screen.getByRole("searchbox", { name: "Search this conversation" });
    fireEvent.change(field, { target: { value: "plumber" } });
    await wait(50);
    let hits = [...document.querySelectorAll(".chat-said-row")].map((r) => r.textContent);
    expect(hits).toHaveLength(2);
    expect(screen.queryByText(/These Are Close/)).toBeNull();
    fireEvent.change(field, { target: { value: "electrican" } });
    await wait(50);
    hits = [...document.querySelectorAll(".chat-said-row")].map((r) => r.textContent);
    expect(hits.length).toBeGreaterThan(0);
    expect(screen.getByText(/These Are Close/)).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "zebra crossing" } });
    await wait(50);
    expect(screen.getByText("Nothing in This Conversation Says That")).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "electrician" } });
    await wait(50);
    await act(async () => { fireEvent.click(document.querySelector(".chat-said-row")!); });
    await wait(50);
    expect(screen.queryByRole("searchbox", { name: "Search this conversation" })).toBeNull();
  });
});
