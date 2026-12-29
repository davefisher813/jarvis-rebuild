// @vitest-environment jsdom
// THE ONE CHAT BOX WHILE HE TALKS (speech, 26 December 2026). His words come into the box as he says them. They are a preview until the recording
// has had its say, so nothing about the box that mattered before changes: Send sends what is settled, the kept draft holds what is settled, and a
// key he types is never lost under the words coming in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

type Opts = { onText: (t: string, final: boolean) => void; live?: boolean; keep?: string | null; onClipped?: () => void };
const mic = vi.hoisted(() => ({
  opts: null as Opts | null,
  state: { supported: true, status: "idle" as string, error: null as string | null, startedAt: null as number | null, again: false, canRetry: false, stream: null },
  start: vi.fn(), stop: vi.fn(), ready: vi.fn(), cancel: vi.fn(), retry: vi.fn(), aside: vi.fn(),
}));
vi.mock("../shared/useDictation", async (orig) => ({
  ...(await orig<typeof import("../shared/useDictation")>()),
  useDictation: (o: Opts) => { mic.opts = o; return { ...mic.state, start: mic.start, stop: mic.stop, ready: mic.ready, cancel: mic.cancel, retry: mic.retry, aside: mic.aside }; },
}));
const toast = vi.hoisted(() => ({ shown: [] as { message: string }[] }));
vi.mock("../shared/toast", () => ({ showToast: (t: { message: string }) => { toast.shown.push(t); } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => ({ access_token: "t", user: { id: "u1" } }) }));

import { act } from "react";
import ChatBox, { SEND_BEAT_MS, type Sent } from "./ChatBox";
import { readBox } from "./keep";

const KEY = "chat:u1";
const box = () => screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
const hear = (words: string, final = false) => act(() => { mic.opts!.onText(words, final); });
function mount(sent: Sent[] = []) {
  const ui = () => <ChatBox boxKey={KEY} label="Message" placeholder="Say It" onSend={(s) => { sent.push(s); }} />;
  const r = render(ui());
  return { sent, to: (status: string, startedAt: number | null = null, more: { error?: string; canRetry?: boolean } = {}) => { mic.state = { ...mic.state, error: null, canRetry: false, ...more, status, startedAt }; r.rerender(ui()); } };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("jarvis.mic.explained.v1", "1");
  mic.state = { supported: true, status: "idle", error: null, startedAt: null, again: false, canRetry: false, stream: null };
  for (const f of [mic.start, mic.stop, mic.ready, mic.cancel, mic.retry, mic.aside]) f.mockClear();
  toast.shown = [];
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("the microphone is opened by the first touch", () => {
  it("the box asks for dictation into its own draft", () => {
    mount();
    expect([mic.opts!.live, mic.opts!.keep]).toEqual([true, KEY]);
  });

  it("the finger coming down readies it; the tap that follows starts it", () => {
    mount();
    const b = screen.getByRole("button", { name: "Speak" });
    fireEvent.pointerDown(b);
    expect(mic.ready).toHaveBeenCalledTimes(1);
    expect(mic.start).not.toHaveBeenCalled();
    fireEvent.click(b);
    expect(mic.start).toHaveBeenCalledTimes(1);
  });

  it("no microphone is opened by a touch in the beat after a send, or before he has been told what the mic does", () => {
    vi.useFakeTimers();
    const m = mount();
    fireEvent.change(box(), { target: { value: "Renew the passport" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Speak" }));
    expect(mic.ready).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SEND_BEAT_MS + 1);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Speak" }));
    expect(mic.ready).toHaveBeenCalledTimes(1);
    localStorage.removeItem("jarvis.mic.explained.v1");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Speak" }));
    expect(mic.ready).toHaveBeenCalledTimes(1);
    expect(m.sent).toHaveLength(1);
  });

  it("says Starting until the microphone is open, and Listening only then", () => {
    const m = mount();
    m.to("listening", null);
    expect(screen.getByRole("status")).toHaveTextContent("Starting");
    expect(screen.getByRole("status")).not.toHaveTextContent("Listening");
    m.to("listening", Date.now());
    expect(screen.getByRole("status")).toHaveTextContent("Listening");
  });
});

describe("words being heard are shown, and are not his draft yet", () => {
  it("they appear as he talks, change as they are heard better, and are replaced by what the recording says", () => {
    const m = mount();
    m.to("listening", Date.now());
    hear("Move practise");
    expect(box().value).toBe("Move practise");
    hear("Move practice to sex");
    expect(box().value).toBe("Move practice to sex");
    hear("Move practice to six.", true);
    expect(box().value).toBe("Move practice to six.");
  });

  // TALK, THEN ONE TAP (Dave, 26 December 2026: "I shouldn't have to hit a lot of buttons. It should just be easy."). Until then a box holding
  // only words still being heard had no arrow, and it took mic, stop, a wait and Send. The arrow is there while he talks now. What has not
  // changed: a preview is never what is sent. The tap ends the recording and the message goes when the recording's own words are in.
  it("the arrow is there while he talks: one tap ends the recording and the message goes when its words are in, never the preview", () => {
    const m = mount();
    m.to("listening", Date.now());
    hear("Tell Marco the field is");
    expect(screen.getByRole("button", { name: "Stop Listening" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(mic.stop).toHaveBeenCalledTimes(1);
    expect(m.sent).toHaveLength(0);
    m.to("transcribing");
    expect(screen.getByText("Writing It Down, Then Sending")).toBeInTheDocument();
    expect(m.sent).toHaveLength(0);
    hear("Tell Marco the field is closed.", true);
    m.to("idle");
    expect(m.sent.map((s) => s.text)).toEqual(["Tell Marco the field is closed."]);
    expect(box().value).toBe("");
  });

  it("a tap on Send whose words never came sends nothing: they wait with Try Again, and nothing goes later by itself", () => {
    const m = mount();
    m.to("listening", Date.now());
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    m.to("transcribing");
    m.to("error", null, { error: "Voice Is Busy · Try Again", canRetry: true });
    expect(m.sent).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Try Again" })).toBeInTheDocument();
    hear("Tell Marco the field is closed.", true);
    m.to("idle");
    expect(m.sent).toHaveLength(0);
    expect(box().value).toBe("Tell Marco the field is closed.");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("Cancel after a tap on Send throws the recording away and sends nothing", () => {
    const m = mount();
    fireEvent.change(box(), { target: { value: "Running late" } });
    m.to("listening", Date.now());
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    m.to("transcribing");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    m.to("idle");
    expect(mic.cancel).toHaveBeenCalledTimes(1);
    expect(m.sent).toHaveLength(0);
    expect(box().value).toBe("Running late");
  });

  // THE MIC IS NEVER DEAD (same day: "there's times where it doesn't get anything at all"). While a stretch was being written down the button
  // was switched off, so a tap did nothing and he talked to nothing, for as long as a slow signal took.
  it("the mic takes a tap while the last stretch is still being written down", () => {
    const m = mount();
    m.to("transcribing");
    const speak = screen.getByRole("button", { name: "Speak" });
    expect(speak).toBeEnabled();
    fireEvent.click(speak);
    expect(mic.start).toHaveBeenCalledTimes(1);
  });

  it("swiping the voice notice away puts it out of view and throws nothing away", () => {
    const m = mount();
    m.to("error", null, { error: "Voice Is Busy · Try Again", canRetry: true });
    expect(screen.getByRole("button", { name: "Try Again" })).toBeInTheDocument();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(mic.aside).toHaveBeenCalledTimes(1);
    expect(mic.cancel).not.toHaveBeenCalled();
  });

  it("the kept draft holds what is settled and never the preview, so a closed app cannot keep words the recording will write again", () => {
    const m = mount();
    fireEvent.change(box(), { target: { value: "Dinner Thursday" } });
    m.to("listening", Date.now());
    hear("with Marko");
    expect(box().value).toBe("Dinner Thursday with Marko");
    expect(readBox(KEY).text).toBe("Dinner Thursday");
    hear("with Marco at seven.", true);
    expect(readBox(KEY).text).toBe("Dinner Thursday with Marco at seven.");
  });

  it("Send while he is talking sends what he typed and what he said together, in order, once the words are in", () => {
    const m = mount();
    fireEvent.change(box(), { target: { value: "Running late" } });
    m.to("listening", Date.now());
    hear("and bring the");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(mic.stop).toHaveBeenCalledTimes(1);
    expect(m.sent).toHaveLength(0);
    hear("And bring the cones.", true);
    m.to("idle");
    expect(m.sent.map((s) => s.text)).toEqual(["Running late And bring the cones."]);
    expect(box().value).toBe("");
  });

  it("a key he types while words are coming in is kept, and only the heard words go on being replaced", () => {
    const m = mount();
    fireEvent.change(box(), { target: { value: "Call" } });
    m.to("listening", Date.now());
    hear("about the bus");
    expect(box().value).toBe("Call about the bus");
    // He fixes what he typed, in front of the words being heard.
    fireEvent.change(box(), { target: { value: "Call Marco about the bus" } });
    hear("about the bus on Friday");
    expect(box().value).toBe("Call Marco about the bus on Friday");
    hear("About the bus on Friday.", true);
    expect(box().value).toBe("Call Marco About the bus on Friday.");
    expect(readBox(KEY).text).toBe("Call Marco About the bus on Friday.");
  });

  it("words he pastes while words are coming in are his at once, and the heard words go on after them", () => {
    const m = mount();
    fireEvent.change(box(), { target: { value: "Agenda:" } });
    m.to("listening", Date.now());
    hear("first the budget");
    const b = box();
    b.setSelectionRange(7, 7);
    fireEvent.paste(b, { clipboardData: { files: [], getData: () => " Friday" } });
    expect(box().value).toBe("Agenda: Friday first the budget");
    expect(readBox(KEY).text).toBe("Agenda: Friday");
    hear("First the budget, then hiring.", true);
    expect(box().value).toBe("Agenda: Friday First the budget, then hiring.");
  });

  it("a draft handed to the box while only a preview is in it is taken, as it was when the box stayed empty until he stopped", () => {
    const sent: Sent[] = [];
    const h: { current: import("./ChatBox").ChatBoxHandle | null } = { current: null };
    const ui = () => <ChatBox ref={h} boxKey={KEY} label="Message" placeholder="Say It" onSend={(s) => { sent.push(s); }} />;
    const r = render(ui());
    mic.state = { ...mic.state, status: "listening", startedAt: Date.now() }; r.rerender(ui());
    hear("half a");
    let took = false;
    act(() => { took = h.current!.give({ text: "Call the school" }); });
    expect(took).toBe(true);
    expect(h.current!.draft().text).toBe("Call the school");
    hear("Half a day Friday.", true);
    expect(box().value).toBe("Call the school Half a day Friday.");
  });

  it("keeps only the handed-in draft through changing previews and cancellation", () => {
    const h: { current: import("./ChatBox").ChatBoxHandle | null } = { current: null };
    mic.state = { ...mic.state, status: "listening", startedAt: Date.now() };
    render(<ChatBox ref={h} boxKey={KEY} label="Message" placeholder="Say It" onSend={vi.fn()} />);
    hear("on Mon");
    act(() => { expect(h.current!.give({ text: "Call", pasted: "Call" })).toBe(true); });
    expect(box()).toHaveValue("Call on Mon");
    hear("on Monday");
    expect(box()).toHaveValue("Call on Monday");
    expect(readBox(KEY)).toMatchObject({ text: "Call", pasted: "Call" });
    expect(h.current!.give({ text: "Second draft" })).toBe(false);
    hear("", true);
    expect(box()).toHaveValue("Call");
  });

  it("never mixes a failed send or a draft arriving after Send into the recording", () => {
    const h: { current: import("./ChatBox").ChatBoxHandle | null } = { current: null };
    const sent = vi.fn();
    mic.state = { ...mic.state, status: "listening", startedAt: Date.now() };
    const ui = () => <ChatBox ref={h} boxKey={KEY} label="Message" placeholder="Say It" onSend={(s) => sent(s)} />;
    const r = render(ui());
    hear("Bring");
    expect(h.current!.give({ text: "Earlier", was: { id: "one", text: "Earlier", files: [], to: null } })).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(h.current!.give({ text: "Later" })).toBe(false);
    expect(readBox(KEY).text).toBe("");
    hear("Bring water", true);
    mic.state = { ...mic.state, status: "idle" };
    r.rerender(ui());
    expect(sent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: "Bring water" }));
  });

  it("thrown away takes the preview out and leaves what he typed", () => {
    const m = mount();
    fireEvent.change(box(), { target: { value: "Note" } });
    m.to("listening", Date.now());
    hear("half a thought");
    hear("", true); // the hook's word for a recording that was cancelled
    expect(box().value).toBe("Note");
    expect(readBox(KEY).text).toBe("Note");
  });
});

describe("the switch is offered where it was needed", () => {
  it("after a recording that began with a voice already there, once the words are in", () => {
    const m = mount();
    m.to("listening", Date.now());
    act(() => mic.opts!.onClipped!());
    expect(toast.shown).toHaveLength(0); // never over him while he is talking
    m.to("transcribing");
    m.to("idle");
    expect(toast.shown.map((t) => t.message)).toEqual(["Keep the Mic Ready to Catch Your First Word"]);
    m.to("listening", Date.now());
    m.to("idle");
    expect(toast.shown).toHaveLength(1);
  });
});
