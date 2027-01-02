// @vitest-environment jsdom
// fine:96: an AI action he taps on ONE item in a private area asks first, sends nothing before his yes, and the yes is for that one
// action on that one item: never stored, never wider.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import SendOnceHost from "./SendOnceHost";
import { SEND_ONCE, answerSendOnce, keptFromAI, sendOnceOpen, sendThisOnce } from "./sendOnce";
import { rememberPrivateAreas } from "../categories/privateAreas";
import { NotSent, runAction } from "../notes/aiActions";
import { findInNote } from "../notes/jarvisFound";
import { breakDownTask } from "../tasks/taskMoves";
import type { AIService } from "./AIService";
import type { NoteData } from "../notes/types";

const PRIVATE = "area-private", OPEN = "area-open";
const area = (id: string, isPrivate: boolean) => ({ id, data: { name: id, color: "slate", private: isPrivate } as never });
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => { rememberPrivateAreas([area(PRIVATE, true), area(OPEN, false)]); });
afterEach(() => { answerSendOnce(false); cleanup(); rememberPrivateAreas([]); vi.restoreAllMocks(); });

describe("the one gate", () => {
  it("is true at once, and asks nothing, for a record in no private area", async () => {
    render(<SendOnceHost />);
    expect(await sendThisOnce({ category: OPEN })).toBe(true);
    expect(await sendThisOnce({ text: "No area at all" }, null, undefined)).toBe(true);
    expect(sendOnceOpen()).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("reads private from the record's own link: its area, a contact's areas, the areas a goal watches, or anything handed with it", () => {
    expect(keptFromAI({ category: PRIVATE })).toBe(true);
    expect(keptFromAI({ categoryIds: [OPEN, PRIVATE] })).toBe(true);
    expect(keptFromAI({ tags: [PRIVATE] })).toBe(true);
    expect(keptFromAI({ category: OPEN }, { category: PRIVATE })).toBe(true);
    expect(keptFromAI({ category: OPEN }, null)).toBe(false);
  });
  it("with nowhere to ask, a private record is not sent", async () => {
    expect(await sendThisOnce({ category: PRIVATE })).toBe(false);
    expect(sendOnceOpen()).toBe(false);
  });
  it("asks in the app's own two-answer sheet, in those words, and Send This Once is the only yes", async () => {
    render(<SendOnceHost />);
    let said: boolean | null = null;
    void sendThisOnce({ category: PRIVATE }).then((v) => { said = v; });
    await settle();
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain(SEND_ONCE.says);
    expect(SEND_ONCE.says).toBe("In a Private Area \u00b7 Sends This One Item to the AI, This One Time");
    expect([...dialog.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Cancel", "Send This Once"]);
    expect(said).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Send This Once" }));
    await settle();
    expect(said).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("Cancel and a tap outside are a no", async () => {
    render(<SendOnceHost />);
    for (const leave of [() => fireEvent.click(screen.getByRole("button", { name: "Cancel" })), () => fireEvent.click(document.querySelector(".sheet-scrim")!)]) {
      let said: boolean | null = null;
      void sendThisOnce({ category: PRIVATE }).then((v) => { said = v; });
      await settle();
      leave();
      await settle();
      expect(said).toBe(false);
      expect(screen.queryByRole("dialog")).toBeNull();
    }
  });
  it("the yes is for that one time: the same record asks again at the next tap", async () => {
    render(<SendOnceHost />);
    const item = { category: PRIVATE };
    const first = sendThisOnce(item);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Send This Once" }));
    expect(await first).toBe(true);
    await settle();
    let second: boolean | null = null;
    void sendThisOnce(item).then((v) => { second = v; });
    await settle();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(second).toBeNull();
    expect(keptFromAI(item)).toBe(true);
  });
  it("a second question while one is up is a no, and the page leaving answers the open one with no", async () => {
    const host = render(<SendOnceHost />);
    const first = sendThisOnce({ category: PRIVATE });
    await settle();
    expect(await sendThisOnce({ category: PRIVATE })).toBe(false);
    host.unmount();
    expect(await first).toBe(false);
  });
});

describe("nothing is sent before his yes", () => {
  const ai = () => ({ available: true, complete: vi.fn(async () => "- [ ] One\n- [ ] Two") });
  it("a note action on a private note calls the AI only after Send This Once", async () => {
    render(<SendOnceHost />);
    const a = ai();
    const run = runAction(a as unknown as AIService, "checklist", "Call the bank and the school", { category: PRIVATE });
    await settle();
    expect(a.complete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send This Once" }));
    expect(await run).toContain("One");
    expect(a.complete).toHaveBeenCalledTimes(1);
  });
  it("his Cancel sends nothing and is not said as a failure of the AI", async () => {
    render(<SendOnceHost />);
    const a = ai();
    const run = runAction(a as unknown as AIService, "shorten", "A private line", { category: PRIVATE }).catch((e: unknown) => e);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await run).toBeInstanceOf(NotSent);
    expect(a.complete).not.toHaveBeenCalled();
  });
  it("a note in no private area goes as it always did, with no question", async () => {
    render(<SendOnceHost />);
    const a = ai();
    expect(await runAction(a as unknown as AIService, "checklist", "Call the bank", { category: OPEN })).toContain("One");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("Break It Down on a private task he cancels changes nothing and says why", async () => {
    render(<SendOnceHost />);
    const a = ai();
    const writer = { task: vi.fn(), createTask: vi.fn(), recreateFrom: vi.fn(), deleteTask: vi.fn() };
    const original = { id: "t1", data: { text: "Sort the move", done: false, category: PRIVATE } as never };
    const run = breakDownTask("Sort the move", original, new Date().toISOString().slice(0, 10), a as unknown as AIService, writer as never, "");
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const r = await run;
    expect(r.reason).toBe("kept");
    expect(r.made).toEqual([]);
    expect(a.complete).not.toHaveBeenCalled();
    expect(writer.createTask).not.toHaveBeenCalled();
    expect(writer.deleteTask).not.toHaveBeenCalled();
  });
  it("what the app finds in a note by itself never reads a private one, and never asks", async () => {
    render(<SendOnceHost />);
    const a = ai();
    const note = { title: "A private note", category: PRIVATE, text: "x".repeat(200), blocks: [{ type: "text", text: "Call the bank about the loan and ask the school about the form." }] } as unknown as NoteData;
    expect(await findInNote(a as unknown as AIService, note, [], [])).toEqual([]);
    expect(a.complete).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    // The same note in an open area is read, so the line above is the gate and not a note too short to read.
    await findInNote(a as unknown as AIService, { ...note, category: OPEN }, [], []).catch(() => []);
    expect(a.complete).toHaveBeenCalledTimes(1);
  });
});
