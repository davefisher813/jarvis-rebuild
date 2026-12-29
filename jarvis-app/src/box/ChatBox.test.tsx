// @vitest-environment jsdom
// ONE BOX (Astra's item 01 and 04): what he types is his until it is sent. It survives the page closing, belongs to one account and one conversation,
// keeps who it was for, and a send that is still going never takes the next words with it.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ChatBox, { type Sent } from "./ChatBox";
import { readBox } from "./keep";

afterEach(() => { cleanup(); localStorage.clear(); });
const box = () => screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
const type = (v: string) => fireEvent.change(box(), { target: { value: v } });
const draw = (key: string | null, onSend: (s: Sent) => boolean | void = () => {}, to: { id: string; name: string } | null = null) =>
  render(<ChatBox boxKey={key} label="Message" placeholder="Say It" to={to} onSend={onSend} />);

describe("the box keeps his words", () => {
  it("Send is live the moment there is a word and off only when there is none", () => {
    draw("room:dave");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    type("a");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("the draft and who it was for are there after the page closes, for this account and this conversation only", () => {
    const first = draw("room:dave", () => {}, { id: "c-dot", name: "Dot" });
    type("Just for Dot, not finished");
    first.unmount();
    expect(readBox("room:dave")).toMatchObject({ text: "Just for Dot, not finished", to: { id: "c-dot", name: "Dot" } });
    draw("room:someone-else").unmount();
    expect(readBox("room:someone-else").text).toBe("");
    draw("chat:dave").unmount();
    expect(readBox("chat:dave").text).toBe("");
    draw("room:dave");
    expect(box()).toHaveValue("Just for Dot, not finished");
  });

  it("a send that is refused leaves every word in the box", () => {
    draw("room:dave", () => false);
    type("Not lost");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(box()).toHaveValue("Not lost");
    expect(readBox("room:dave").text).toBe("Not lost");
  });

  it("A is still going when B is typed: nothing A does later can clear B", async () => {
    const going: Array<() => void> = [];
    const onSend = vi.fn((_s: Sent) => { void new Promise<void>((done) => going.push(done)); });
    draw("room:dave", onSend);
    type("A");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(box()).toHaveValue("");
    type("B, still being written");
    going.forEach((done) => done());
    await Promise.resolve();
    expect(box()).toHaveValue("B, still being written");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("pasted words keep their lines and are marked as pasted", () => {
    const sent: Sent[] = [];
    draw("room:dave", (s) => { sent.push(s); });
    fireEvent.paste(box(), { clipboardData: { files: [], getData: () => "Milk\r\nEggs\r\nCall Marco" } });
    expect(box().value).toBe("Milk\nEggs\nCall Marco");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(sent[0]!.pasted).toBeTruthy();
  });

  it("a long message goes whole", () => {
    const sent: Sent[] = [], long = "word ".repeat(12_000).trim();
    draw("room:dave", (s) => { sent.push(s); });
    type(long);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(sent[0]!.text).toHaveLength(long.length);
  });
});

describe("the hint fits the box it stands in", () => {
  const wide = window.innerWidth;
  afterEach(() => { Object.defineProperty(window, "innerWidth", { value: wide, configurable: true }); });
  it("the smallest phone gets the short one, whole; every other phone gets his words", () => {
    const at = (w: number) => { Object.defineProperty(window, "innerWidth", { value: w, configurable: true }); const r = render(<ChatBox boxKey={null} label="Message" placeholder="Tell HAiGEN what you need…" shortHint="Tell HAiGEN…" onSend={() => {}} />); const h = box().placeholder; r.unmount(); return h; };
    expect(at(320)).toBe("Tell HAiGEN…");
    expect(at(375)).toBe("Tell HAiGEN what you need…");
  });
});

describe("one line above the box", () => {
  it("what the conversation has to say stands above the names, with its one action, and swipes away", () => {
    const act = vi.fn(), away = vi.fn();
    render(<ChatBox boxKey={null} label="Message" placeholder="Say It" onSend={() => {}} above={<div data-testid="names" />} note={{ id: "back", text: "Not Sent", act: { label: "Try Again", onClick: act }, onAway: away }} />);
    const note = screen.getByRole("alert");
    expect(note.compareDocumentPosition(screen.getByTestId("names")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The words and the button are two things: "Voice Is Busy · Try AgainTry Again" was one run of text on his phone.
    expect(note.querySelector(".conn-strip-text")).not.toHaveTextContent("Try Again");
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(act).toHaveBeenCalledOnce();
  });
});

it("an iPhone keyboard committing a candidate cannot also send it", () => {
  const sent = vi.fn();
  draw("chat:ime", sent);
  type("Draft");
  fireEvent.compositionStart(box());
  fireEvent.keyDown(box(), { key: "Enter", ctrlKey: true });
  fireEvent.compositionEnd(box());
  fireEvent.keyDown(box(), { key: "Enter", keyCode: 229, ctrlKey: true });
  expect(sent).not.toHaveBeenCalled();
  expect(box()).toHaveValue("Draft");
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(sent).toHaveBeenCalledTimes(1);
});
