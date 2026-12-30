// @vitest-environment jsdom
// THE SPEECH BOX, app half: Speak records, the clip goes to the server, the words land in the editable draft ONCE, and the hook
// commits nothing. A missing provider, a refused microphone and silence are each said in words.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { StrictMode, useRef, useState } from "react";
import Dictate from "../shared/Dictate";
import { spokenInto, useDictation, type Dictation } from "../shared/useDictation";
import { forgetReload, safeToReload } from "../shared/reloadWhenSafe";
import { transcribeAudio, TranscribeError } from "./transcribeClient";
import { MAX_AUDIO_BYTES, MAX_RECORD_SECONDS, audioExtension, clipSeconds, transcribeLine, transcribeWaitMs } from "./wire";

vi.mock("../data/store", () => ({ backendConfigured: true }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => ({ access_token: "tok" }) }));
vi.mock("../shared/toast", () => ({ showToast: vi.fn() }));

class FakeRecorder {
  static last: FakeRecorder | null = null;
  static isTypeSupported = (t: string) => t === "audio/webm;codecs=opus";
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public stream: unknown, public opts: { audioBitsPerSecond?: number } = {}) { FakeRecorder.last = this; }
  start() { this.state = "recording"; }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array(1200)], { type: this.mimeType }) });
    this.onstop?.();
  }
}
const track = { stop: vi.fn() };

function plant(getUserMedia?: () => Promise<unknown>) {
  (window as unknown as { MediaRecorder: unknown }).MediaRecorder = FakeRecorder;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: getUserMedia ?? (async () => ({ getTracks: () => [track] })) },
  });
}
function unplant() {
  delete (window as unknown as { MediaRecorder?: unknown }).MediaRecorder;
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
}

function Harness({ onSpoken }: { onSpoken?: (t: string, f: boolean) => void }) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState("");
  const base = useRef<string | null>(null);
  return (
    <>
      <textarea ref={ref} aria-label="Message" value={text} onChange={(e) => { base.current = null; setText(e.target.value); }} />
      <Dictate target={ref} onText={(w, f) => { onSpoken?.(w, f); setText((cur) => spokenInto(base, cur, w, f)); }} />
    </>
  );
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
function serverSays(body: unknown, status = 200) {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
}

beforeEach(() => { track.stop.mockReset(); FakeRecorder.last = null; });
afterEach(() => { cleanup(); unplant(); vi.unstubAllGlobals(); });

describe("Speak records, and the words land in the draft", () => {
  it("records on a tap, sends the clip with the speech header, and writes the words once", async () => {
    plant();
    const f = serverSays({ text: "Call Marco about Thursday" });
    const spoken = vi.fn();
    render(<Harness onSpoken={spoken} />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    expect(screen.getByRole("button", { name: "Listening" })).toHaveAttribute("aria-pressed", "true");
    expect(FakeRecorder.last!.state).toBe("recording");
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    await settle();
    expect(f).toHaveBeenCalledTimes(1);
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)["x-jarvis-transcribe"]).toBe("1");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("audio/webm");
    expect(screen.getByLabelText("Message")).toHaveValue("Call Marco about Thursday");
    expect(spoken).toHaveBeenCalledTimes(1);
    expect(spoken).toHaveBeenCalledWith("Call Marco about Thursday", true);
    expect(track.stop).toHaveBeenCalled(); // the microphone is released
    expect(screen.getByRole("button", { name: "Speak" })).toBeInTheDocument();
  });

  it("appends to what is already typed rather than replacing it", async () => {
    plant();
    serverSays({ text: "and bring the charger" });
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Packing list" } });
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    await settle();
    expect(screen.getByLabelText("Message")).toHaveValue("Packing list and bring the charger");
  });

  it("says Writing It Down while the server works, and ignores a tap meanwhile", async () => {
    plant();
    let release: (r: Response) => void = () => {};
    const f = vi.fn(() => new Promise<Response>((r) => { release = r; }));
    vi.stubGlobal("fetch", f);
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    await settle();
    const busy = screen.getByRole("button", { name: "Writing It Down" });
    fireEvent.click(busy);
    await settle();
    expect(f).toHaveBeenCalledTimes(1);
    expect(FakeRecorder.last!.state).toBe("inactive");
    await act(async () => { release(new Response(JSON.stringify({ text: "ok" }))); });
    await settle();
    expect(screen.getByLabelText("Message")).toHaveValue("ok");
  });

  it("says when voice is not set up on the server, in words, and writes nothing", async () => {
    plant();
    serverSays({ error: "x", code: "TRANSCRIBE_NOT_CONFIGURED" }, 503);
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Voice Isn't Set Up Yet · Use the Keyboard Mic");
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("says Nothing Heard when the server hears nothing", async () => {
    plant();
    serverSays({ text: "" });
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing Heard, Try Again");
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("says so when the microphone is refused, and records nothing", async () => {
    plant(async () => { throw Object.assign(new Error("denied"), { name: "NotAllowedError" }); });
    const f = serverSays({ text: "never" });
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Allow the Microphone in Settings to Speak");
    expect(f).not.toHaveBeenCalled();
  });

  it("a second tap while the phone is still asking gives up at once, and a grant that comes later records nothing", async () => {
    let grant: (s: unknown) => void = () => {};
    plant(() => new Promise((r) => { grant = r; }));
    const f = serverSays({ text: "never" });
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    expect(screen.getByRole("button", { name: "Speak" })).toBeInTheDocument();
    await act(async () => { grant({ getTracks: () => [track] }); });
    await settle();
    expect(track.stop).toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Speak" })).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  // Changed 26 December 2026 (speech/mic.ts, the one microphone): a second tap while the phone is still asking used to ask the phone a second
  // time and throw the first answer away. There is one microphone now, so the second tap waits on the same question, and the answer opens
  // exactly one recording: the one he is waiting for.
  it("speaks again after giving up, and the one grant opens one recording", async () => {
    const grants: ((s: unknown) => void)[] = [];
    plant(() => new Promise((r) => { grants.push(r); }));
    serverSays({ text: "second time" });
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    expect(grants).toHaveLength(1);
    const made: unknown[] = [];
    const Was = FakeRecorder;
    (window as unknown as { MediaRecorder: unknown }).MediaRecorder = class extends Was { constructor(s: unknown, o?: { audioBitsPerSecond?: number }) { super(s, o); made.push(this); } };
    await act(async () => { grants[0]!({ getTracks: () => [track] }); });
    expect(made).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Listening" }));
    await settle();
    expect(screen.getByLabelText("Message")).toHaveValue("second time");
    expect(track.stop).toHaveBeenCalled();
  });

  it("drops the words and releases the microphone when the screen is left mid-recording", async () => {
    plant();
    const f = serverSays({ text: "late" });
    const { unmount } = render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    unmount();
    expect(track.stop).toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });
});

// Dave taps another page while he is talking: his words are finished and handed on, not thrown away.
describe("words that arrive after the screen was left", () => {
  let d: Dictation;
  const Box = ({ onText, onLate }: { onText: (w: string) => void; onLate?: (w: string) => void }) => { d = useDictation({ onText, onLate }); return null; };
  const words = vi.fn(), late = vi.fn();
  beforeEach(() => { words.mockReset(); late.mockReset(); forgetReload(); });

  it("stops a recording in hand and hands its words on, and a new build waits for them", async () => {
    plant();
    let release: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => { release = r; })));
    const { unmount } = render(<StrictMode><Box onText={words} onLate={late} /></StrictMode>);
    expect(safeToReload()).toBe(true);
    act(() => d.start());
    await settle();
    expect(safeToReload()).toBe(false);
    unmount();
    await settle();
    expect(track.stop).toHaveBeenCalled();
    expect(safeToReload()).toBe(false);
    release(new Response(JSON.stringify({ text: "said on the way out" })));
    await settle();
    expect(late.mock.calls).toEqual([["said on the way out"]]);
    expect(words).not.toHaveBeenCalled();
    expect(safeToReload()).toBe(true);
  });

  it("lets a request already on its way finish", async () => {
    plant();
    let release: (r: Response) => void = () => {}, signal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn((_u: string, i: RequestInit) => { signal = i.signal ?? undefined; return new Promise<Response>((r) => { release = r; }); }));
    const { unmount } = render(<Box onText={words} onLate={late} />);
    act(() => d.start());
    await settle();
    act(() => d.stop());
    await settle();
    unmount();
    expect(signal!.aborted).toBe(false);
    release(new Response(JSON.stringify({ text: "late" })));
    await settle();
    expect(late.mock.calls).toEqual([["late"]]);
  });

  it("without onLate the request is dropped, as before, and the reload is let go", async () => {
    plant();
    let signal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn((_u: string, i: RequestInit) => { signal = i.signal ?? undefined; return new Promise<Response>(() => {}); }));
    const { unmount } = render(<Box onText={words} />);
    act(() => d.start());
    await settle();
    act(() => d.stop());
    await settle();
    unmount();
    expect(signal!.aborted).toBe(true);
    expect(safeToReload()).toBe(true);
  });

  it("a microphone granted after the screen was left records nothing", async () => {
    let grant: (s: unknown) => void = () => {};
    plant(() => new Promise((r) => { grant = r; }));
    const f = serverSays({ text: "never" });
    const { unmount } = render(<Box onText={words} onLate={late} />);
    act(() => d.start());
    unmount();
    grant({ getTracks: () => [track] });
    await settle();
    expect(track.stop).toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
    expect(safeToReload()).toBe(true);
  });

  it("a request that never answers ends in Try Again, and the kept clip works", async () => {
    plant();
    vi.useFakeTimers();
    try {
      vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
      render(<Box onText={words} />);
      await act(async () => { d.start(); await vi.advanceTimersByTimeAsync(0); });
      await act(async () => { d.stop(); await vi.advanceTimersByTimeAsync(0); });
      expect(d.status).toBe("transcribing");
      await act(async () => { await vi.advanceTimersByTimeAsync(46_000); });
      expect([d.status, d.error, d.canRetry]).toEqual(["error", "Voice Is Busy · Try Again", true]);
      serverSays({ text: "second try" });
      await act(async () => { d.retry(); await vi.advanceTimersByTimeAsync(0); });
      expect(words.mock.calls).toEqual([["second try", true]]);
    } finally { vi.useRealTimers(); }
  });
});

// Dave, 24 December 2026: "Voice feature is awful." His phone said "Voice Is Busy": the server was not answering, and one try was all it got.
describe("a server that is not answering", () => {
  let d: Dictation;
  const words = vi.fn();
  const Box = ({ patience }: { patience?: number }) => { d = useDictation({ onText: words, ...(patience ? { patience } : {}) }); return null; };
  const go = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const down = () => vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 504 })));
  beforeEach(() => { words.mockReset(); plant(); vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("the clip is sent again by itself, says so, and the words land with nothing asked of him", async () => {
    down();
    render(<Box />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(100);
    expect([d.status, d.again, d.error], "one blink says nothing").toEqual(["transcribing", false, null]);
    await go(1_600);
    expect([d.status, d.again, d.error]).toEqual(["transcribing", true, null]);
    serverSays({ text: "Move practice to six" });
    await go(4_000);
    expect(words.mock.calls).toEqual([["Move practice to six", true]]);
    expect([d.status, d.again]).toEqual(["idle", false]);
  });

  it("a sign-in the server could not check does not cost him the clip", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 })));
    render(<Box />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(100);
    serverSays({ text: "still here" });
    await go(2_000);
    expect(words.mock.calls).toEqual([["still here", true]]);
  });

  it("it gives up in time and keeps the clip; speaking again loses neither, and they land in the order he said them", async () => {
    down();
    render(<Box />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(20_000);
    expect([d.status, d.error, d.canRetry]).toEqual(["error", "Voice Is Busy \u00b7 Try Again", true]);
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ text: ["first", "second"][n++] }))));
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(100);
    expect(words.mock.calls.map((c) => c[0])).toEqual(["first", "second"]);
  });

  it("where he can go on typing it keeps trying after it has said so", async () => {
    down();
    render(<Box patience={60_000} />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(75_000);
    expect(d.status).toBe("error");
    serverSays({ text: "by itself" });
    await go(31_000);
    expect(words.mock.calls).toEqual([["by itself", true]]);
  });

  it("the try it makes by itself never runs over a recording he has just started: both land, once each, in order", async () => {
    down();
    render(<Box patience={60_000} />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(75_000);
    expect(d.canRetry).toBe(true);
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ text: ["first", "second"][n++] }))));
    act(() => d.start()); await go(0);
    await go(40_000);
    act(() => { window.dispatchEvent(new Event("online")); }); await go(100);
    expect([d.status, words.mock.calls.length]).toEqual(["listening", 0]);
    act(() => d.stop()); await go(100);
    expect(words.mock.calls.map((c) => c[0])).toEqual(["first", "second"]);
    expect(d.status).toBe("idle");
  });

  it("he leaves the page with a clip still waiting on Try Again: it is asked for behind him, and the words reach the box", async () => {
    down();
    const late = vi.fn(), Page = () => { d = useDictation({ onText: words, onLate: late }); return null; };
    const page = render(<Page />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(60_000);
    expect(d.canRetry).toBe(true);
    page.unmount();
    serverSays({ text: "not lost" });
    await go(10_000);
    expect(late.mock.calls).toEqual([["not lost"]]);
  });

  it("the microphone is his again the moment he cancels, not when the try under way gives up", async () => {
    down();
    render(<Box />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(2_000);
    act(() => d.cancel());
    act(() => d.start()); await go(0);
    expect(d.status).toBe("listening");
    serverSays({ text: "new one" });
    act(() => d.stop()); await go(12_000);
    expect(words.mock.calls.map((c) => c[0])).toEqual(["new one"]);
  });

  it("Cancel while it is being written down ends it and drops the clip", async () => {
    down();
    render(<Box />);
    act(() => d.start()); await go(0);
    act(() => d.stop()); await go(100);
    act(() => d.cancel()); await go(0);
    expect([d.status, d.canRetry]).toEqual(["idle", false]);
    serverSays({ text: "never" });
    await go(20_000);
    expect(words).not.toHaveBeenCalled();
  });
});

describe("one microphone", () => {
  let a: Dictation, b: Dictation;
  const said: string[] = [];
  const A = () => { a = useDictation({ onText: (w) => said.push("A " + w) }); return null; };
  const B = () => { b = useDictation({ onText: (w) => said.push("B " + w) }); return null; };
  it("starting in one place finishes it in the other, and keeps what was said there", async () => {
    plant(); serverSays({ text: "words" }); said.length = 0;
    render(<><A /><B /></>);
    act(() => a.start()); await settle();
    expect(a.status).toBe("listening");
    act(() => b.start()); await settle();
    expect([a.status, b.status]).toEqual(["idle", "listening"]);
    expect(said).toEqual(["A words"]);
  });
  it("on a phone, leaving the app finishes the recording and lets the microphone go", async () => {
    plant(); serverSays({ text: "said before the call" }); said.length = 0;
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("coarse") }));
    render(<A />);
    act(() => a.start()); await settle();
    const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); }); await settle();
    state.mockRestore();
    expect(track.stop).toHaveBeenCalled();
    expect(said).toEqual(["A said before the call"]);
  });
});

describe("a long clip", () => {
  it("fits under the server's cap at 64 kbps, and is cut short on a phone that ignores the rate asked for", () => {
    expect((MAX_RECORD_SECONDS * 64_000) / 8).toBeLessThan(MAX_AUDIO_BYTES);
    expect(clipSeconds(undefined)).toBe(300);
    expect(clipSeconds(64_000)).toBe(300);
    expect((clipSeconds(192_000) * 192_000) / 8).toBeLessThan(MAX_AUDIO_BYTES);
  });
  it("records at 32 kbps", async () => {
    plant();
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    await settle();
    expect((FakeRecorder.last as unknown as { opts: { audioBitsPerSecond: number } }).opts.audioBitsPerSecond).toBe(32_000);
  });
  it("is given longer to be written down", () => {
    expect(transcribeWaitMs(0)).toBe(45_000);
    expect(transcribeWaitMs(1_200_000)).toBe(105_000);
  });
});

describe("the client call", () => {
  const blob = new Blob([new Uint8Array(10)], { type: "audio/mp4" });
  it("needs a signed-in session", async () => {
    await expect(transcribeAudio(blob, { token: undefined, fetchImpl: vi.fn() })).rejects.toMatchObject({ code: "TRANSCRIBE_AUTH" });
  });
  it("reads the server's code, and reads an AI Control refusal as Off", async () => {
    const off = vi.fn(async () => new Response(JSON.stringify({ error: "AI is off", code: "AI_OFF" }), { status: 403 }));
    await expect(transcribeAudio(blob, { token: "t", fetchImpl: off as unknown as typeof fetch })).rejects.toMatchObject({ code: "TRANSCRIBE_OFF", retryable: false });
    const busy = vi.fn(async () => new Response("", { status: 502 }));
    await expect(transcribeAudio(blob, { token: "t", fetchImpl: busy as unknown as typeof fetch })).rejects.toMatchObject({ code: "TRANSCRIBE_BUSY", retryable: true });
    // A code this build does not know reads "Voice Stopped · Try Again": the recording is kept for the try its words promise (26 December 2026).
    const odd = vi.fn(async () => new Response(JSON.stringify({ code: "SOMETHING_NEW" }), { status: 503 }));
    await expect(transcribeAudio(blob, { token: "t", fetchImpl: odd as unknown as typeof fetch })).rejects.toMatchObject({ code: "SOMETHING_NEW", retryable: true });
    const down = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    await expect(transcribeAudio(blob, { token: "t", fetchImpl: down as unknown as typeof fetch })).rejects.toBeInstanceOf(TranscribeError);
  });
  const answers = (r: Response) => transcribeAudio(blob, { token: "t", fetchImpl: (async () => r) as unknown as typeof fetch });
  it("an answer that breaks off is busy, never nothing heard, and a refusal inside a long answer is still a refusal", async () => {
    await expect(answers(new Response('  {"te'))).rejects.toMatchObject({ code: "TRANSCRIBE_BUSY" });
    await expect(answers(new Response('   {"error":"x","code":"TRANSCRIBE_RATE"}'))).rejects.toMatchObject({ code: "TRANSCRIBE_RATE" });
    await expect(answers(new Response('   {"text":" hi "}'))).resolves.toBe("hi");
  });
  it("times out a body that never ends, as busy and not as an abort; only the caller's own abort is one", async () => {
    vi.useFakeTimers();
    try {
      const stuck = new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(" ")); } }));
      const said = expect(answers(stuck)).rejects.toMatchObject({ name: "TranscribeError", code: "TRANSCRIBE_BUSY" });
      await vi.advanceTimersByTimeAsync(45_100);
      await said;
    } finally { vi.useRealTimers(); }
    const ctl = new AbortController();
    const hears = ((_u: string, i: RequestInit) => new Promise((_, no) => i.signal!.addEventListener("abort", () => no(new DOMException("x", "AbortError"))))) as unknown as typeof fetch;
    const p = transcribeAudio(blob, { token: "t", fetchImpl: hears, signal: ctl.signal });
    ctl.abort();
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("the shared words", () => {
  it("knows the audio types phones write", () => {
    expect(audioExtension("audio/mp4")).toBe("m4a");
    expect(audioExtension("audio/webm;codecs=opus")).toBe("webm");
    expect(audioExtension("image/png")).toBeNull();
  });
  it("every line is Title Case fragments with the fix second, and an unknown code still says something", () => {
    expect(transcribeLine("TRANSCRIBE_TOO_LARGE")).toBe("That Was Too Long · Try a Shorter Clip");
    expect(transcribeLine("NOPE")).toBe("Voice Stopped · Try Again");
  });
});
