// @vitest-environment jsdom
// THE ONE MICROPHONE (speech/mic.ts). The first word was lost because nothing was kept until after the tap. Held here: a microphone that is open
// has the last half second in hand, a recording takes exactly that along, and a microphone nobody is using is let go.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BLOCK_MS, PREROLL_MS, beginTake, forgetMic, holdMic, micState } from "./mic";
import { KEPT_RATE } from "./pcm";

interface Proc { onaudioprocess: ((e: { inputBuffer: { getChannelData: (n: number) => Float32Array } }) => void) | null }
let procs: Proc[] = [];
let asked = 0;
const track = { stop: vi.fn(), onended: null as (() => void) | null };
let said = 0;

class FakeCtx {
  state = "running";
  sampleRate = KEPT_RATE;
  destination = {};
  createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
  createScriptProcessor() { const p = { onaudioprocess: null, connect() {}, disconnect() {} }; procs.push(p); return p; }
  resume() { this.state = "running"; return Promise.resolve(); }
  suspend() { this.state = "suspended"; return Promise.resolve(); }
}

/** The room says `ms` of sound. Each sample's value is its own place in time (in units of 1/32768), so what was kept can be read back exactly. */
function say(ms: number): void {
  const n = Math.round(KEPT_RATE * ms / 1000), buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = -((said + i) % 30000) / 32768; // below zero, where a sample and its number are the same thing
  said += n;
  for (const p of procs) p.onaudioprocess?.({ inputBuffer: { getChannelData: () => buf } });
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const PER = KEPT_RATE * BLOCK_MS / 1000;

beforeEach(() => {
  procs = []; asked = 0; said = 0; track.stop.mockReset();
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx;
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => { asked++; return { getTracks: () => [track] }; } } });
});
afterEach(() => {
  forgetMic();
  delete (window as unknown as { AudioContext?: unknown }).AudioContext;
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
  vi.unstubAllGlobals();
});

describe("a microphone that is open has the last half second in hand", () => {
  it("a recording takes the half second before it began, whole, and nothing older", async () => {
    const release = holdMic();
    await tick(); await tick();
    say(1_500); // a second and a half of the room before he taps
    const t = await beginTake({ preroll: true });
    expect(t.prerollMs).toBe(PREROLL_MS);
    say(300); // and what he says after
    const { pcm } = await t.stop();
    expect(pcm!.length).toBe(KEPT_RATE * (PREROLL_MS + 300) / 1000);
    // Its first sample is the one from exactly half a second before the tap, and it runs on without a gap.
    expect(-pcm![0]!).toBe(KEPT_RATE * 1.5 - KEPT_RATE * PREROLL_MS / 1000);
    for (let i = 1; i < pcm!.length; i++) if (pcm![i] !== pcm![i - 1]! - 1) throw new Error("a gap at sample " + i);
    release();
  });

  it("a slow press costs none of it: the half second is counted back from the touch, and the press itself comes along", async () => {
    const release = holdMic();
    await tick(); await tick();
    say(1_000);
    const touched = performance.now() - 300; // his finger came down 300 ms ago and has only now lifted
    const t = await beginTake({ preroll: true, since: touched });
    expect(t.prerollMs).toBeGreaterThanOrEqual(PREROLL_MS + 280);
    expect(t.prerollMs).toBeLessThanOrEqual(PREROLL_MS + 340);
    t.cancel(); release();
  });

  it("a microphone open for less than that gives what it has", async () => {
    const release = holdMic();
    await tick(); await tick();
    say(120);
    const t = await beginTake({ preroll: true });
    expect(t.prerollMs).toBe(120);
    t.cancel(); release();
  });

  it("a caller that did not ask for it gets nothing from before its tap (a command is not dictation)", async () => {
    const release = holdMic();
    await tick(); await tick();
    say(1_000);
    const t = await beginTake();
    expect(t.prerollMs).toBe(0);
    say(100);
    const { pcm } = await t.stop();
    expect(-pcm![0]!).toBe(KEPT_RATE);
    release();
  });

  it("what the app itself was saying is never taken as his words", async () => {
    vi.stubGlobal("speechSynthesis", { speaking: true });
    const release = holdMic();
    await tick(); await tick();
    say(1_000);
    const t = await beginTake({ preroll: true });
    expect(t.prerollMs).toBe(0);
    t.cancel(); release();
  });

  it("what is in hand is used once: the next recording does not get the same half second again", async () => {
    const release = holdMic();
    await tick(); await tick();
    say(1_000);
    const a = await beginTake({ preroll: true });
    say(200);
    await a.stop();
    const b = await beginTake({ preroll: true });
    expect(b.prerollMs).toBe(0);
    b.cancel(); release();
  });

  it("the blocks in hand are handed to the listener first, then the live ones, in order", async () => {
    const release = holdMic();
    await tick(); await tick();
    say(1_000);
    const got: number[] = [];
    const t = await beginTake({ preroll: true, onBlock: (b) => got.push(b[0]!) });
    expect(got).toHaveLength(PREROLL_MS / BLOCK_MS);
    say(BLOCK_MS * 2);
    expect(got).toHaveLength(PREROLL_MS / BLOCK_MS + 2);
    for (let i = 1; i < got.length; i++) expect(got[i - 1]! - got[i]!).toBe(PER);
    t.cancel(); release();
  });
});

describe("the microphone is asked for once and let go when nobody needs it", () => {
  it("the touch and the tap that follows are one microphone", async () => {
    const release = holdMic(); // the finger comes down
    const t = await beginTake({ preroll: true }); // the tap
    expect(asked).toBe(1);
    release(); // the touch is over; the recording still has it
    expect(track.stop).not.toHaveBeenCalled();
    expect(micState().open).toBe(true);
    await t.stop();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(micState().open).toBe(false);
  });

  it("a touch that never became a tap lets it go, and nothing it heard is kept", async () => {
    const release = holdMic();
    await tick(); await tick();
    say(400);
    release();
    expect(track.stop).toHaveBeenCalledTimes(1);
    const t = await beginTake({ preroll: true });
    expect(asked).toBe(2);
    expect(t.prerollMs).toBe(0);
    t.cancel();
  });

  it("a recording that is ended while somebody still holds the microphone leaves it open for them", async () => {
    const release = holdMic();
    const t = await beginTake();
    await t.stop();
    expect(track.stop).not.toHaveBeenCalled();
    release();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it("a recording nobody wants by the time the phone answers opens nothing", async () => {
    await expect(beginTake({ wanted: () => false })).rejects.toMatchObject({ name: "AbortError" });
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(micState().open).toBe(false);
  });

  it("a refused microphone is the browser's own error, for the page to put into words", async () => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => { throw new DOMException("no", "NotAllowedError"); } } });
    await expect(beginTake()).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(() => holdMic()()).not.toThrow();
  });

  it("the phone taking the microphone away (a call) ends the recording and tells its owner", async () => {
    const lost = vi.fn();
    const t = await beginTake({ onAutoStop: lost });
    say(200);
    track.onended?.();
    expect(lost).toHaveBeenCalledTimes(1);
    expect(micState().open).toBe(false);
    const { pcm } = await t.stop();
    expect(pcm!.length).toBe(KEPT_RATE * 0.2);
  });
});
