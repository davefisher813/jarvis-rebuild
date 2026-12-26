// @vitest-environment jsdom
// DICTATION (shared/useDictation.ts with `live`), Dave through Alfred, 25 December 2026: "no first-word clipping, near-zero start delay, live text
// as he talks, and the raw audio kept until the text is safely saved so a failed recognition retries from the recording and never eats his words".
// The microphone, the phone's disk and the live session are stand-ins here; each has its own test beside this one.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useRef, useState } from "react";

const mic = vi.hoisted(() => ({ takes: [] as FakeTakeT[], holds: 0, released: 0, preroll: 0, refuse: null as string | null, spare: null as Blob | null }));
interface FakeTakeT { opts: { preroll?: boolean; onBlock?: (b: Int16Array) => void; onAutoStop?: () => void }; blocks: Int16Array[]; stopped: number | null; cancelled: boolean; prerollMs: number }
vi.mock("./mic", () => ({
  PREROLL_MS: 500, TOUCH_HOLD_MS: 1500, BLOCK_MS: 20,
  micSupported: () => true,
  holdMic: () => { mic.holds++; let done = false; return () => { if (!done) { done = true; mic.released++; } }; },
  beginTake: async (opts: FakeTakeT["opts"]) => {
    if (mic.refuse) throw new DOMException("no", mic.refuse);
    const t: FakeTakeT = { opts, blocks: [], stopped: null, cancelled: false, prerollMs: opts.preroll ? mic.preroll : 0 };
    mic.takes.push(t);
    const all = () => { const out = new Int16Array(t.blocks.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of t.blocks) { out.set(b, at); at += b.length; } return out; };
    return {
      stream: {}, prerollMs: t.prerollMs, count: () => all().length, flowing: () => true,
      slice: (from: number, to?: number) => all().subarray(from, to),
      stop: async (from = 0) => { t.stopped = from; const pcm = all().subarray(from); return { pcm: pcm.length ? pcm : null, clip: mic.spare }; },
      cancel: () => { t.cancelled = true; },
    };
  },
}));
const disk = vi.hoisted(() => ({ rows: new Map<string, { id: string; owner: string; where: string; at: number; type: string; bytes: ArrayBuffer }>(), n: 0, wholeRefused: false }));
vi.mock("./kept", () => ({
  keepClip: async (owner: string | null, where: string | null, take: string, part: number | string, clip: Blob) => {
    if (!owner || !where || (disk.wholeRefused && part !== "tail")) return null;
    const id = [owner, where, take, part].join("|");
    disk.rows.set(id, { id, owner, where, at: ++disk.n, type: clip.type, bytes: await clip.arrayBuffer() });
    return id;
  },
  dropClip: (id: string | null | undefined) => { if (id) disk.rows.delete(id); },
  keptClips: async (owner: string, where: string) => [...disk.rows.values()].filter((r) => r.owner === owner && r.where === where).sort((a, b) => a.at - b.at),
}));
const live = vi.hoisted(() => ({ on: null as null | { words: (part: number, text: string, done: boolean) => void; down: () => void }, pushed: 0, commits: 0, finished: 0, closed: 0, asked: 0 }));
vi.mock("./live", () => ({
  liveGrant: async () => { live.asked++; return null; },
  openLive: (_g: unknown, on: NonNullable<typeof live.on>) => { live.on = on; return { push: () => { live.pushed++; }, commit: () => { live.commits++; }, finish: () => { live.finished++; }, close: () => { live.closed++; } }; },
}));
vi.mock("../data/store", () => ({ backendConfigured: true }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => ({ access_token: "tok", user: { id: "u1" } }) }));
vi.mock("../shared/haptics", () => ({ haptics: { confirm: vi.fn(), selection: vi.fn() } }));

import { forgetLiveRest, spokenInto, useDictation, VOICE_WAITS, type Dictation } from "../shared/useDictation";
import { haptics } from "../shared/haptics";
import { forgetReload } from "../shared/reloadWhenSafe";

const PER = 320;
/** He talks for `ms`: syllables, as a voice has. */
function talk(t: FakeTakeT, ms: number): void {
  for (let at = 0; at < ms; at += 20) {
    const b = new Int16Array(PER).fill(at % 240 < 200 ? 4000 : 150);
    t.blocks.push(b);
    t.opts.onBlock?.(b);
  }
}
function quiet(t: FakeTakeT, ms: number): void {
  for (let at = 0; at < ms; at += 20) { const b = new Int16Array(PER).fill(100); t.blocks.push(b); t.opts.onBlock?.(b); }
}

type Call = [string, boolean, string?];
let calls: Call[] = [];
let api: { d: Dictation } = { d: null as unknown as Dictation };
function Box({ plain, where = "chat:u1", onClipped }: { plain?: boolean; where?: string | null; onClipped?: () => void }) {
  const [text, setText] = useState("");
  const base = useRef<string | null>(null);
  api.d = useDictation({
    ...(plain ? {} : { live: true, keep: where }), onClipped,
    onText: (w, f, raw) => { calls.push(raw === undefined ? [w, f] : [w, f, raw]); setText((cur) => spokenInto(base, cur, w, f)); },
  });
  return <textarea aria-label="Message" value={text} onChange={(e) => { base.current = null; setText(e.target.value); }} />;
}
const box = () => screen.getByLabelText("Message") as HTMLTextAreaElement;
const settle = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
/** The transcriber: what it answers to each recording sent, in order. A function answers by the recording's size in seconds. */
let sent: { seconds: number; type: string }[] = [];
function server(...answers: (string | { status: number; body: unknown } | "offline")[]) {
  let n = 0;
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => {
    const body = init.body as Blob;
    sent.push({ seconds: Math.round((body.size - 44) / 32) / 1000, type: body.type });
    const a = answers[Math.min(n++, answers.length - 1)]!;
    if (a === "offline") throw new TypeError("Failed to fetch");
    if (typeof a === "string") return new Response(JSON.stringify({ text: a }), { status: 200 });
    return new Response(JSON.stringify(a.body), { status: a.status });
  }));
}
const start = async () => { await act(async () => { api.d.start(); }); await settle(); return mic.takes.at(-1)!; };
const stop = async () => { await act(async () => { api.d.stop(); }); await settle(5); await settle(5); };

let waits: number[] = [];
beforeEach(() => {
  mic.takes = []; mic.holds = 0; mic.released = 0; mic.preroll = 0; mic.refuse = null; mic.spare = null;
  disk.rows.clear(); disk.n = 0; disk.wholeRefused = false;
  live.on = null; live.pushed = live.commits = live.finished = live.closed = live.asked = 0;
  calls = [];
  waits = VOICE_WAITS.splice(0, VOICE_WAITS.length, 1, 1);
  vi.mocked(haptics.confirm).mockClear();
  forgetLiveRest();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); VOICE_WAITS.splice(0, VOICE_WAITS.length, ...waits); forgetReload(); });

describe("it captures from the first sound", () => {
  it("the first touch opens the microphone, the tap that follows uses it, and the half second in hand is asked for", async () => {
    server("Sunday dinner with Marco");
    render(<Box />);
    act(() => api.d.ready()); // the finger comes down
    expect(mic.holds).toBe(1);
    expect(mic.takes).toHaveLength(0); // a touch records nothing
    mic.preroll = 500;
    const t = await start(); // the tap
    expect(t.opts.preroll).toBe(true);
    expect(mic.released).toBe(1); // the touch's hold is over: the recording has the microphone
    talk(t, 1_500);
    await stop();
    // Everything from the first sample went up: nothing was cut off the front.
    expect(sent).toEqual([{ seconds: 1.5, type: "audio/wav" }]);
    expect(box().value).toBe("Sunday dinner with Marco");
  });

  it("a touch that never becomes a tap lets the microphone go by itself", async () => {
    vi.useFakeTimers();
    try {
      render(<Box />);
      act(() => api.d.ready());
      act(() => api.d.ready()); // a second touch event for the same press opens nothing more
      expect([mic.holds, mic.released]).toEqual([1, 0]);
      await act(async () => { await vi.advanceTimersByTimeAsync(1_600); });
      expect(mic.released).toBe(1);
    } finally { vi.useRealTimers(); }
  });

  it("says it is listening only once the microphone is open, and the phone answers under his finger", async () => {
    server("ok");
    let open: (v: unknown) => void = () => {};
    render(<Box />);
    const gate = new Promise((r) => { open = r; });
    const wasRefuse = mic.refuse;
    // The phone is still opening the microphone.
    const mod = await import("./mic");
    const real = mod.beginTake;
    const spy = vi.spyOn(mod, "beginTake").mockImplementationOnce(async (o) => { await gate; return real(o); });
    await act(async () => { api.d.start(); });
    expect(api.d.status).toBe("listening");
    expect(api.d.startedAt).toBeNull(); // the page says Starting, not Listening (box/BoxNote.tsx)
    expect(haptics.confirm).not.toHaveBeenCalled();
    await act(async () => { open(null); });
    await settle();
    expect(api.d.startedAt).not.toBeNull();
    expect(haptics.confirm).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    mic.refuse = wasRefuse;
    await stop();
  });

  it("a voice already there when a cold microphone opens is told to the page once; a warm one, or a quiet start, is not", async () => {
    server("a", "b", "c");
    const clipped = vi.fn();
    render(<Box onClipped={clipped} />);
    let t = await start();
    talk(t, 200); // talking from the very first sample
    expect(clipped).toHaveBeenCalledTimes(1);
    await stop();
    t = await start();
    quiet(t, 200); talk(t, 400); // he waited for it
    await stop();
    mic.preroll = 500;
    t = await start();
    talk(t, 200); // talking at once, but the half second before the tap was in hand
    await stop();
    expect(clipped).toHaveBeenCalledTimes(1);
  });
});

describe("the words come onto the page while he talks, and the recording has the last word", () => {
  it("live words are shown as they change and are replaced by what the recording says", async () => {
    server("Move practice to six on Thursday.");
    render(<Box />);
    const t = await start();
    expect(live.asked).toBe(1);
    talk(t, 600);
    expect(live.pushed).toBe(30);
    act(() => live.on!.words(0, "Move practice", false));
    expect(box().value).toBe("Move practice");
    act(() => live.on!.words(0, "Move practice to sex", false));
    expect(box().value).toBe("Move practice to sex");
    await stop();
    expect(live.finished).toBe(1);
    expect(box().value).toBe("Move practice to six on Thursday.");
    expect(calls.at(-1)).toEqual(["Move practice to six on Thursday.", true]);
    expect(live.closed).toBeGreaterThan(0);
  });

  it("what was in the box stays in front of what he says", async () => {
    server("at six.");
    render(<Box />);
    await act(async () => { api.d.start(); });
    await settle();
    // He had typed this before he tapped the mic.
    act(() => { calls = []; });
    const t = mic.takes.at(-1)!;
    talk(t, 300);
    act(() => live.on!.words(0, "at sick", false));
    expect(box().value).toBe("at sick");
    await stop();
    expect(box().value).toBe("at six.");
  });

  it("no live session (no secret, a dropped line) costs only the preview: the words still come from the recording", async () => {
    server("Call the dentist tomorrow.");
    render(<Box />);
    const t = await start();
    talk(t, 800);
    act(() => live.on!.down());
    await stop();
    expect(box().value).toBe("Call the dentist tomorrow.");
    expect(api.d.status).toBe("idle");
  });

  it("a preview that went down before it said a word is not asked for again on the next recording, and is once it has rested", async () => {
    server("One.");
    render(<Box />);
    const t = await start();
    talk(t, 400);
    act(() => live.on!.down());
    await stop();
    const asked = live.asked;
    server("Two.");
    const t2 = await start();
    talk(t2, 400);
    await stop();
    expect(live.asked).toBe(asked); // no secret was asked for: no count against his hour
    expect(box().value).toContain("Two.");
    forgetLiveRest();
    server("Three.");
    const t3 = await start();
    talk(t3, 400);
    await stop();
    expect(live.asked).toBe(asked + 1);
  });

  it("the transcriber's words are tidied by rule and the untouched words ride beside them", async () => {
    server("Um, call Marco. New line. Bring the cones.");
    render(<Box />);
    const t = await start();
    talk(t, 800);
    await stop();
    expect(calls.at(-1)).toEqual(["Call Marco.\nBring the cones.", true, "Um, call Marco. New line. Bring the cones."]);
  });

  it("a caller that did not ask for dictation gets none of it: one recording, its words once, as they were said", async () => {
    server("Um, log it");
    render(<Box plain />);
    act(() => api.d.ready());
    expect(mic.holds).toBe(0);
    const t = await start();
    expect(t.opts.preroll).toBe(false);
    expect(t.opts.onBlock).toBeUndefined();
    expect(live.asked).toBe(0);
    t.blocks.push(new Int16Array(PER * 50).fill(3000));
    await stop();
    expect(calls).toEqual([["Um, log it", true]]);
    expect(disk.rows.size).toBe(0);
    expect(haptics.confirm).not.toHaveBeenCalled();
  });
});

describe("a long dictation goes up in parts while he is still talking", () => {
  it("the first part is written down at his first real pause past twenty seconds, and he never stops", async () => {
    server("The first part of what he said.", "And the rest.");
    render(<Box />);
    const t = await start();
    talk(t, 22_000);
    expect(sent).toHaveLength(0); // no pause yet: nothing is cut inside his sentence
    quiet(t, 700);
    await settle(5);
    expect(api.d.status).toBe("listening");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.seconds).toBeGreaterThan(22);
    expect(sent[0]!.seconds).toBeLessThan(22.7);
    expect(live.commits).toBe(1);
    expect(box().value).toBe("The first part of what he said.");
    talk(t, 3_000);
    await stop();
    expect(sent).toHaveLength(2);
    // The two parts are the whole recording: not a sample between them is missing or sent twice.
    expect(Math.round((sent[0]!.seconds + sent[1]!.seconds) * 1000)).toBe(25_700);
    expect(box().value).toBe("The first part of what he said. And the rest.");
    expect(disk.rows.size).toBe(0);
  });

  it("a part that will not go while he talks is not mentioned, is kept, and is asked for again when he stops", async () => {
    server("offline", "Part one.", "Part two.");
    render(<Box />);
    const t = await start();
    talk(t, 21_000); quiet(t, 700);
    await settle(5);
    expect(sent).toHaveLength(1);
    expect([api.d.status, api.d.error, api.d.canRetry]).toEqual(["listening", null, false]);
    expect([...disk.rows.keys()].some((k) => k.endsWith("|0"))).toBe(true);
    talk(t, 2_000);
    await stop();
    await settle(20);
    expect(box().value).toBe("Part one. Part two.");
    expect(disk.rows.size).toBe(0);
  });

  it("thirty seconds of nothing finishes it for him and writes down what he said; ten does not", async () => {
    server("What he said before he walked off.");
    render(<Box />);
    const t = await start();
    talk(t, 2_000);
    quiet(t, 10_000);
    expect(api.d.status).toBe("listening");
    await act(async () => { quiet(t, 20_100); });
    await settle(5); await settle(5);
    expect(t.stopped).not.toBeNull();
    expect(box().value).toBe("What he said before he walked off.");
  });
});

describe("the recording is kept until its words are in", () => {
  it("is on the phone while the server is asked, and gone only when the words are in the draft", async () => {
    let answer: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => { answer = r; })));
    render(<Box />);
    const t = await start();
    talk(t, 1_000);
    await act(async () => { api.d.stop(); });
    await settle(5);
    expect(api.d.status).toBe("transcribing");
    expect([...disk.rows.values()].map((r) => [r.owner, r.where, r.type, r.bytes.byteLength])).toEqual([["u1", "chat:u1", "audio/wav", 44 + 32_000]]);
    await act(async () => { answer(new Response(JSON.stringify({ text: "Kept." }), { status: 200 })); });
    await settle(5);
    expect(box().value).toBe("Kept.");
    expect(disk.rows.size).toBe(0);
  });

  it("what he has said so far is written to the phone every few seconds while he talks, so a closed app costs seconds, not the message", async () => {
    server("x");
    const now = vi.spyOn(Date, "now");
    let clock = 1_000_000;
    now.mockImplementation(() => clock);
    try {
      render(<Box />);
      const t = await start();
      talk(t, 2_000);
      expect(disk.rows.size).toBe(0);
      clock += 5_100;
      talk(t, 40);
      await settle(5);
      const tail = [...disk.rows.values()];
      expect(tail).toHaveLength(1);
      expect(tail[0]!.id.endsWith("|tail")).toBe(true);
      expect(tail[0]!.bytes.byteLength).toBeGreaterThanOrEqual(44 + 2_000 * 32);
      await stop();
      await settle(10);
      expect(disk.rows.size).toBe(0); // the whole recording went up, and what was saved of it on the way went with it
    } finally { now.mockRestore(); }
  });

  it("a server that is down keeps it for Try Again, and it is still on the phone", async () => {
    server({ status: 503, body: { error: "x", code: "TRANSCRIBE_BUSY", retryable: true } });
    VOICE_WAITS.splice(0, VOICE_WAITS.length);
    render(<Box />);
    const t = await start();
    talk(t, 1_000);
    await stop();
    await settle(10);
    expect([api.d.status, api.d.canRetry]).toEqual(["error", true]);
    expect(disk.rows.size).toBe(1);
    server("Back again.");
    await act(async () => { api.d.retry(); });
    await settle(10);
    expect(box().value).toBe("Back again.");
    expect(disk.rows.size).toBe(0);
  });

  it("a recording found on the phone when the draft is opened again is written down quietly and then deleted", async () => {
    const wav = new Blob([new Uint8Array(44 + 32_000)], { type: "audio/wav" });
    disk.rows.set("u1|chat:u1|old|0", { id: "u1|chat:u1|old|0", owner: "u1", where: "chat:u1", at: 1, type: "audio/wav", bytes: await wav.arrayBuffer() });
    disk.rows.set("u2|chat:u2|old|0", { id: "u2|chat:u2|old|0", owner: "u2", where: "chat:u2", at: 2, type: "audio/wav", bytes: await wav.arrayBuffer() });
    server("What he said before the app closed.");
    render(<Box />);
    await settle(10); await settle(10);
    expect(box().value).toBe("What he said before the app closed.");
    expect(api.d.status).toBe("idle");
    expect(sent).toEqual([{ seconds: 1, type: "audio/wav" }]);
    // His is gone; another account's on this phone was never read and is still there.
    expect([...disk.rows.keys()]).toEqual(["u2|chat:u2|old|0"]);
  });

  it("one found on the phone that still will not go says nothing and stays there for the next look", async () => {
    const wav = new Blob([new Uint8Array(44 + 3_200)], { type: "audio/wav" });
    disk.rows.set("u1|chat:u1|old|0", { id: "u1|chat:u1|old|0", owner: "u1", where: "chat:u1", at: 1, type: "audio/wav", bytes: await wav.arrayBuffer() });
    server("offline");
    render(<Box />);
    await settle(10);
    expect([api.d.status, api.d.error, box().value]).toEqual(["idle", null, ""]);
    expect(disk.rows.size).toBe(1);
    // The signal comes back.
    server("Here it is.");
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await settle(10); await settle(10);
    expect(box().value).toBe("Here it is.");
    expect(disk.rows.size).toBe(0);
  });

  it("a recording the server turns down for good is not lost if the live session heard all of it", async () => {
    server({ status: 400, body: { error: "x", code: "TRANSCRIBE_REJECTED", retryable: false } });
    render(<Box />);
    const t = await start();
    talk(t, 1_000);
    act(() => live.on!.words(0, "Pick up the cones.", true));
    await stop();
    expect(box().value).toBe("Pick up the cones.");
    expect([api.d.status, api.d.error]).toEqual(["idle", null]);
  });

  it("thrown away is thrown away: Cancel takes the live words out of the box and the recording off the phone", async () => {
    server("offline");
    render(<Box />);
    const t = await start();
    talk(t, 21_000); quiet(t, 700);
    await settle(5);
    act(() => live.on!.words(1, "half a thought", false));
    expect(box().value).toBe("half a thought");
    expect(disk.rows.size).toBe(1);
    await act(async () => { api.d.cancel(); });
    await settle(5);
    expect(box().value).toBe("");
    expect(disk.rows.size).toBe(0);
    expect(t.cancelled).toBe(true);
  });

  it("a refused microphone is said in words and nothing is asked of the server", async () => {
    server("never");
    mic.refuse = "NotAllowedError";
    render(<Box />);
    await act(async () => { api.d.start(); });
    await settle();
    expect(api.d.status).toBe("error");
    expect(api.d.error).toMatch(/Microphone/);
    expect(sent).toHaveLength(0);
  });
});

// DAVE, 26 DECEMBER 2026: "it is kind of glitchy like it doesn't save everything sometimes, like if I speak there's times where it doesn't get
// anything at all. Or gets everything, it's weird." Each test here is one way a stretch he spoke came to nothing with nothing said about it.
describe("no stretch he speaks is lost without a word", () => {
  /** A transcriber that answers when the test says so. */
  function slowServer() {
    const waiting: ((text: string) => void)[] = [];
    sent = [];
    vi.stubGlobal("fetch", vi.fn((_u: string, init: RequestInit) => {
      const body = init.body as Blob;
      sent.push({ seconds: Math.round((body.size - 44) / 32) / 1000, type: body.type });
      return new Promise<Response>((yes) => waiting.push((text) => yes(new Response(JSON.stringify({ text }), { status: 200 }))));
    }));
    return { answer: async (text: string) => { await act(async () => { waiting.shift()!(text); }); await settle(5); await settle(5); }, waiting };
  }

  it("the mic is his while the last stretch is still being written down: the next one is recorded, and both land in the order he said them", async () => {
    const srv = slowServer();
    render(<Box />);
    talk(await start(), 1_500);
    await stop();
    expect(api.d.status).toBe("transcribing");
    // The server has not answered. He taps the mic and talks again: before this day the tap did nothing.
    const second = await start();
    expect(mic.takes).toHaveLength(2);
    expect(api.d.status).toBe("listening");
    talk(second, 2_000);
    await srv.answer("Finish the modules.");
    expect(box().value).toBe("Finish the modules.");
    expect(api.d.status).toBe("listening"); // nothing took the recording from under him
    await stop();
    expect(sent.map((x) => x.seconds)).toEqual([1.5, 2]);
    await srv.answer("Meet with all the trainers.");
    expect(box().value).toBe("Finish the modules. Meet with all the trainers.");
    expect([api.d.status, api.d.error, disk.rows.size]).toEqual(["idle", null, 0]);
  });

  it("the second stretch ends first and still lands second: one job writes the line down, in order, each part asked once", async () => {
    const srv = slowServer();
    render(<Box />);
    talk(await start(), 1_500);
    await stop();
    talk(await start(), 1_000);
    await stop();
    expect(sent).toHaveLength(1); // the second waits its turn behind the first
    await srv.answer("One.");
    expect(sent).toHaveLength(2);
    await srv.answer("Two.");
    expect(box().value).toBe("One. Two.");
    expect(api.d.status).toBe("idle");
  });

  it("samples that come back with no words are asked of the phone's own recording of the same stretch", async () => {
    server("", "Create a game plan for pickleball.");
    mic.spare = new Blob([new Uint8Array(4_000).fill(3)], { type: "audio/mp4" });
    render(<Box />);
    talk(await start(), 1_500);
    await stop();
    expect(sent.map((x) => x.type)).toEqual(["audio/wav", "audio/mp4"]);
    expect(box().value).toBe("Create a game plan for pickleball.");
    expect([api.d.status, disk.rows.size]).toEqual(["idle", 0]);
  });

  it("samples with nothing in them at all are never sent in place of a recording that has his voice", async () => {
    server("Front desk process.");
    mic.spare = new Blob([new Uint8Array(4_000).fill(3)], { type: "audio/mp4" });
    render(<Box />);
    const t = await start();
    for (let at = 0; at < 1_500; at += 20) { const b = new Int16Array(PER); t.blocks.push(b); t.opts.onBlock?.(b); }
    await stop();
    expect(sent.map((x) => x.type)).toEqual(["audio/mp4"]);
    expect(box().value).toBe("Front desk process.");
  });

  it("no words back for a stretch the live preview heard: the words he watched come in stay in the box", async () => {
    server("");
    render(<Box />);
    const t = await start();
    talk(t, 1_500);
    act(() => live.on!.words(0, "Closing leads game plan", false));
    await stop();
    expect(box().value).toBe("Closing leads game plan");
    expect([api.d.status, api.d.error]).toEqual(["idle", null]);
  });

  it("a voice and no words is a failure, said plainly, and the recording stays for Try Again", async () => {
    server("", "Screening and intro.");
    render(<Box />);
    talk(await start(), 1_500);
    await stop();
    expect([api.d.status, api.d.error, api.d.canRetry]).toEqual(["error", "Couldn’t Write That Down · Try Again", true]);
    expect(disk.rows.size).toBe(1); // still on the phone
    await act(async () => { api.d.retry(); }); await settle(5); await settle(5);
    expect(box().value).toBe("Screening and intro.");
    expect([api.d.status, disk.rows.size]).toEqual(["idle", 0]);
  });

  it("a voice and no words twice says so and asks him to say it again; it is never passed over in silence", async () => {
    server("");
    render(<Box />);
    talk(await start(), 1_500);
    await stop();
    await act(async () => { api.d.retry(); }); await settle(5); await settle(5);
    expect([api.d.status, api.d.error, api.d.canRetry]).toEqual(["error", "Couldn’t Write That Down · Say It Again", false]);
  });

  it("a quiet room is still Nothing Heard", async () => {
    server("");
    render(<Box />);
    quiet(await start(), 1_500);
    await stop();
    expect([api.d.status, api.d.error, api.d.canRetry]).toEqual(["error", "Nothing Heard, Try Again", false]);
  });

  it("putting the notice out of view throws nothing away: the recording stays on the phone and is written down with the next one, first", async () => {
    server("offline");
    render(<Box />);
    talk(await start(), 1_500);
    await stop(); await settle(20);
    expect([api.d.status, api.d.canRetry]).toEqual(["error", true]);
    act(() => api.d.aside());
    expect([api.d.status, api.d.error, api.d.canRetry]).toEqual(["idle", null, false]);
    expect(disk.rows.size).toBe(1);
    server("Workout app.", "Meet the trainers.");
    talk(await start(), 1_000);
    await stop();
    expect(box().value).toBe("Workout app. Meet the trainers.");
    expect(disk.rows.size).toBe(0);
  });

  it("a part the phone would not keep whole leaves what was saved of it while he talked on the phone, until its words are in", async () => {
    // Dot's reading of main 60931a8: the piece saved while he talked was deleted whatever became of the whole part.
    const srv = slowServer();
    const now = vi.spyOn(Date, "now");
    let clock = 1_000_000;
    now.mockImplementation(() => clock);
    try {
      render(<Box />);
      const t = await start();
      talk(t, 2_000);
      clock += 5_100;
      talk(t, 40);
      await settle(5);
      expect([...disk.rows.keys()].map((k) => k.endsWith("|tail"))).toEqual([true]);
      disk.wholeRefused = true; // no room for the whole part
      await stop();
      expect([...disk.rows.keys()].map((k) => k.endsWith("|tail"))).toEqual([true]); // the only copy on the phone is still there
      await srv.answer("Kept.");
      expect(box().value).toBe("Kept.");
      expect(disk.rows.size).toBe(0);
    } finally { now.mockRestore(); }
  });
});
