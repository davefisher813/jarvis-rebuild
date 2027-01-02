// @vitest-environment jsdom
// WHAT HE SAID AS HIS PHONE WROTE IT DOWN goes with the send when he has put it right since (chat/lesson.ts): that is where a name's spelling is learned from. Words he left
// alone, words he typed, and a box he emptied in between carry nothing.
import "@testing-library/jest-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import ChatBox, { type Sent } from "./ChatBox";
import { lateWords } from "./keep";

afterEach(() => { cleanup(); localStorage.clear(); });
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const type = (v: string) => { fireEvent.change(box(), { target: { value: v } }); };
const hear = (words: string) => act(async () => { lateWords("chat:u", words); });
const send = () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); };
const open = () => { const sent = vi.fn((_: Sent) => undefined); render(<ChatBox boxKey="chat:u" label="Message" placeholder="Ask" onSend={sent} />); return sent; };

describe("what was heard, beside what he sent", () => {
  it("one name put right", async () => {
    const sent = open();
    await hear("call Carrigan tomorrow"); type("call Kerrigan tomorrow"); send();
    expect(sent.mock.calls[0]![0]).toMatchObject({ text: "call Kerrigan tomorrow", heard: "call Carrigan tomorrow" });
  });
  it("two stretches, with the fix between them", async () => {
    const sent = open();
    await hear("call Carrigan"); type("call Kerrigan"); await hear("about the roof"); send();
    expect(sent.mock.calls[0]![0]).toMatchObject({ text: "call Kerrigan about the roof", heard: "call Carrigan about the roof" });
  });
  it("left alone, typed, or emptied first: nothing", async () => {
    const sent = open();
    await hear("call Carrigan tomorrow"); send();
    type("call Kerrigan tomorrow"); send();
    await hear("call Carrigan tomorrow"); type(""); type("buy milk"); send();
    expect(sent.mock.calls.map(([m]) => m.heard)).toEqual([undefined, undefined, undefined]);
  });
});
