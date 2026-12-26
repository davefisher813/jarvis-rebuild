// THE WORDS WHILE HE TALKS (speech/live.ts). A preview and nothing more: it may be late, fail or drop, and the recording is untouched by any of it.
import { describe, it, expect, vi } from "vitest";
import { LIVE_TAIL_MS, liveGrant, openLive } from "./live";
import { KEPT_RATE } from "./pcm";
import { LIVE_ENGINE, type LiveGrant } from "./wire";

class Sock {
  static made: Sock[] = [];
  readyState = 0;
  sent: { type: string; audio?: string; session?: unknown }[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string, public protocols?: string[]) { Sock.made.push(this); }
  send(s: string) { this.sent.push(JSON.parse(s) as { type: string }); }
  close() { this.closed = true; }
  open() { this.readyState = 1; this.onopen?.(); }
  says(o: unknown) { this.onmessage?.({ data: JSON.stringify(o) }); }
}
const grant: LiveGrant = { engine: LIVE_ENGINE, url: "wss://api.openai.com/v1/realtime?intent=transcription", secret: "ek_short", model: "m", rate: 24_000, expiresAt: 0, session: { type: "transcription" } };
const block = () => new Int16Array(KEPT_RATE / 50).fill(1000);
const tick = () => new Promise((r) => setTimeout(r, 0));
const samplesIn = (s: Sock) => s.sent.filter((m) => m.type === "input_audio_buffer.append").reduce((n, m) => n + atob(m.audio!).length / 2, 0);
function start(g: Promise<LiveGrant | null> = Promise.resolve(grant)) {
  Sock.made = [];
  const words = vi.fn(), down = vi.fn();
  const live = openLive(g, { words, down }, Sock as never);
  return { live, words, down };
}

describe("nothing he says waits on the network", () => {
  it("samples heard before there is a secret or a connection are queued and go up, in order, the moment there is one", async () => {
    let give: (g: LiveGrant) => void = () => {};
    const { live } = start(new Promise((r) => { give = r; }));
    for (let i = 0; i < 25; i++) live.push(block()); // half a second said while the secret is still being fetched
    expect(Sock.made).toHaveLength(0);
    give(grant);
    await tick();
    const s = Sock.made[0]!;
    expect(s.url).toBe(grant.url);
    // The page's only way to carry the secret: the vendor's own protocol name. The real key is never here.
    expect(s.protocols).toEqual(["realtime", "openai-insecure-api-key.ek_short"]);
    for (let i = 0; i < 25; i++) live.push(block()); // and half a second more while the socket opens
    expect(s.sent).toHaveLength(0);
    s.open();
    expect(s.sent[0]).toEqual({ type: "session.update", session: grant.session });
    // A second of his voice at 16 kHz is a second at the session's 24 kHz: all of it, none dropped.
    expect(Math.abs(samplesIn(s) - 24_000)).toBeLessThan(200);
  });

  it("a part ends where the recording says, with everything before it sent first", async () => {
    const { live } = start();
    await tick();
    const s = Sock.made[0]!;
    s.open();
    for (let i = 0; i < 3; i++) live.push(block()); // less than a full piece: still in hand
    live.commit();
    const types = s.sent.map((m) => m.type);
    expect(types.slice(-2)).toEqual(["input_audio_buffer.append", "input_audio_buffer.commit"]);
  });
});

describe("the words come back by part", () => {
  it("each part's words grow as they are heard and are replaced by the finished ones", async () => {
    const { live, words } = start();
    await tick();
    const s = Sock.made[0]!;
    s.open();
    live.push(block());
    s.says({ type: "conversation.item.input_audio_transcription.delta", item_id: "a", delta: "Move " });
    s.says({ type: "conversation.item.input_audio_transcription.delta", item_id: "a", delta: "practice" });
    expect(words.mock.calls).toEqual([[0, "Move", false], [0, "Move practice", false]]);
    live.commit();
    s.says({ type: "input_audio_buffer.committed", item_id: "a" });
    s.says({ type: "conversation.item.input_audio_transcription.delta", item_id: "b", delta: "to six" });
    s.says({ type: "conversation.item.input_audio_transcription.completed", item_id: "a", transcript: "Move practice to Thursday." });
    expect(words.mock.calls.slice(2)).toEqual([[1, "to six", false], [0, "Move practice to Thursday.", true]]);
    // A late piece for a part that is finished changes nothing.
    s.says({ type: "conversation.item.input_audio_transcription.delta", item_id: "a", delta: " more" });
    expect(words).toHaveBeenCalledTimes(4);
  });

  it("when he stops the last part is ended, and the session closes once its words are in", async () => {
    const { live, words, down } = start();
    await tick();
    const s = Sock.made[0]!;
    s.open();
    live.push(block());
    live.finish();
    expect(s.sent.at(-1)!.type).toBe("input_audio_buffer.commit");
    expect(s.closed).toBe(false);
    s.says({ type: "conversation.item.input_audio_transcription.completed", item_id: "a", transcript: "Done." });
    expect(words).toHaveBeenLastCalledWith(0, "Done.", true);
    expect(s.closed).toBe(true);
    expect(down).not.toHaveBeenCalled();
    live.push(block()); // nothing after the end goes anywhere
    expect(s.sent.at(-1)!.type).toBe("input_audio_buffer.commit");
  });

  it("a session that never says the last words is closed anyway, after a few seconds", async () => {
    vi.useFakeTimers();
    try {
      const { live } = start();
      await vi.advanceTimersByTimeAsync(0);
      const s = Sock.made[0]!;
      s.open();
      live.finish();
      await vi.advanceTimersByTimeAsync(LIVE_TAIL_MS - 10);
      expect(s.closed).toBe(false);
      await vi.advanceTimersByTimeAsync(20);
      expect(s.closed).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});

describe("it fails without costing him anything", () => {
  it("no secret: no socket, and it says so once", async () => {
    const { live, down } = start(Promise.resolve(null));
    await tick();
    expect(Sock.made).toHaveLength(0);
    expect(down).toHaveBeenCalledTimes(1);
    expect(() => { live.push(block()); live.commit(); live.finish(); live.close(); }).not.toThrow();
  });

  it("a connection that drops in the middle of a sentence says so once and is silent after", async () => {
    const { live, words, down } = start();
    await tick();
    const s = Sock.made[0]!;
    s.open();
    live.push(block());
    s.onclose?.();
    s.onclose?.();
    expect(down).toHaveBeenCalledTimes(1);
    s.says({ type: "conversation.item.input_audio_transcription.delta", item_id: "a", delta: "late" });
    expect(words).not.toHaveBeenCalled();
  });

  it("a socket that will not open says so; closed on purpose says nothing", async () => {
    const a = start();
    await tick();
    Sock.made[0]!.onerror?.();
    expect(a.down).toHaveBeenCalledTimes(1);
    const b = start();
    await tick();
    b.live.close();
    Sock.made[0]!.onclose?.();
    expect(b.down).not.toHaveBeenCalled();
  });
});

describe("the secret is asked for at the app's own door", () => {
  const ask = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
  it("with his sign-in and the live header, and nothing of what he said", async () => {
    const f = ask({ live: grant });
    expect(await liveGrant("tok", { fetchImpl: f as never, endpoint: "/api/ai" })).toEqual(grant);
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).toEqual({ Authorization: "Bearer tok", "x-jarvis-transcribe": "live" });
    expect(init.body).toBeUndefined();
  });

  it("nobody signed in, a refusal, no live session, or an answer that is not one: no preview, and no error either", async () => {
    const f = ask({ live: grant });
    expect(await liveGrant(undefined, { fetchImpl: f as never })).toBeNull();
    expect(f).not.toHaveBeenCalled();
    expect(await liveGrant("t", { fetchImpl: ask({ error: "x" }, 403) as never })).toBeNull();
    expect(await liveGrant("t", { fetchImpl: ask({ live: null }) as never })).toBeNull();
    expect(await liveGrant("t", { fetchImpl: ask({ live: { ...grant, url: "https://elsewhere.test" } }) as never })).toBeNull();
    expect(await liveGrant("t", { fetchImpl: ask({ live: { ...grant, engine: "other" } }) as never })).toBeNull();
    expect(await liveGrant("t", { fetchImpl: (async () => { throw new TypeError("offline"); }) as never })).toBeNull();
  });
});
