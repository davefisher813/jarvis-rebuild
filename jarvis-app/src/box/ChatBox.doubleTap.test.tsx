// @vitest-environment jsdom
// ZERO DUPLICATE ACTIONS (Astra's release bar; 10/10 item 30). Found by the release journeys in the real app: a double tap on Send sent
// the words, and the second tap landed on the microphone, which stands where the arrow was the moment the box is empty.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

const mic = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }));
vi.mock("../shared/useDictation", () => ({
  spokenInto: (_b: unknown, text: string) => text,
  useDictation: () => ({ supported: true, status: "idle", error: null, start: mic.start, stop: mic.stop }),
}));
import ChatBox, { SEND_BEAT_MS, type Sent } from "./ChatBox";

beforeEach(() => { vi.useFakeTimers(); mic.start.mockClear(); localStorage.setItem("jarvis.mic.explained.v1", "1"); });
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("a double tap on Send", () => {
  it("sends once and starts no recording; the mic takes a tap again a beat later", () => {
    const sent: Sent[] = [];
    render(<ChatBox boxKey="main:u1" label="Message" placeholder="Say It" onSend={(s) => { sent.push(s); }} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "Renew the passport" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    // The box is empty, so the arrow is gone and the mic is in its place: the second tap of a double tap lands here.
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    expect(sent.map((s) => s.text)).toEqual(["Renew the passport"]);
    expect(mic.start).not.toHaveBeenCalled();

    vi.advanceTimersByTime(SEND_BEAT_MS + 1);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    expect(mic.start).toHaveBeenCalledTimes(1);
  });

  it("with no send before it, the mic takes the first tap", () => {
    render(<ChatBox boxKey="main:u1" label="Message" placeholder="Say It" onSend={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    expect(mic.start).toHaveBeenCalledTimes(1);
  });
});
