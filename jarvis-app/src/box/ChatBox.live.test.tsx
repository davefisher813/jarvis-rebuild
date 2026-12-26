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
  start: vi.fn(), stop: vi.fn(), ready: vi.fn(), cancel: vi.fn(), retry: vi.fn(),
}));
vi.mock("../shared/useDictation", async (orig) => ({
  ...(await orig<typeof import("../shared/useDictation")>()),
  useDictation: (o: Opts) => { mic.opts = o; return { ...mic.state, start: mic.start, stop: mic.stop, ready: mic.ready, cancel: mic.cancel, retry: mic.retry }; },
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
  return { sent, to: (status: string, startedAt: number | null = null) => { mic.state = { ...mic.state, status, startedAt }; r.rerender(ui()); } };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("jarvis.mic.explained.v1", "1");
  mic.state = { supported: true, status: "idle", error: null, startedAt: null, again: false, canRetry: false, stream: null };
  for (const f of [mic.start, mic.stop, mic.ready, mic.cancel, mic.retry]) f.mockClear();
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

  it("a box holding only words still being heard has no arrow: nothing unsettled can be sent", () => {
    const m = mount();
    m.to("listening", Date.now());
    hear("Tell Marco the field is");
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(screen.getByRole("button", { name: "Stop Listening" })).toBeInTheDocument();
    hear("Tell Marco the field is closed.", true);
    m.to("idle");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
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

  it("Send while he is talking sends what he typed, never the preview, and the recording's words land in the box after", () => {
    const m = mount();
    fireEvent.change(box(), { target: { value: "Running late" } });
    m.to("listening", Date.now());
    hear("and bring the");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(m.sent.map((s) => s.text)).toEqual(["Running late"]);
    expect(mic.stop).toHaveBeenCalledTimes(1);
    expect(box().value).toBe("");
    hear("And bring the cones.", true);
    expect(box().value).toBe("And bring the cones.");
    expect(m.sent).toHaveLength(1);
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
