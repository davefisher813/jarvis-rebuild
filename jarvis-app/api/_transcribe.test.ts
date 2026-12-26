// THE SPEECH BOX, server half. Audio in, words out, and nothing else: no key means a plain "not set up", AI Off means no voice, a
// vendor refusal is said as what it is, and the audio is never kept.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { liveRequest, transcribeRequest, vendorCode } from "./_transcribe";

const who = { supaUrl: "https://db.test", supaAnon: "anon", token: "tok", userId: "u1" };
const clip = (type = "audio/webm;codecs=opus", bytes = 2000) =>
  new Request("https://jarvis.test/api/ai", { method: "POST", headers: { "content-type": type, "x-jarvis-transcribe": "1" }, body: new Uint8Array(bytes) });
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

interface Calls { urls: string[] }
function stub(opts: { level?: string; vendor?: Response | (() => Response); rate?: { allowed: boolean; reason?: string } }) {
  const calls: Calls = { urls: [] };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    calls.urls.push(String(url));
    if (url.includes("/rest/v1/item")) return reply([{ data: { ai: { level: opts.level ?? "draft" } } }]);
    if (url.includes("/rpc/ai_try_consume")) return reply(opts.rate ?? { allowed: true });
    const v = opts.vendor ?? reply({ text: "  call Marco at 5  " });
    return typeof v === "function" ? v() : v;
  }));
  return calls;
}
const vendorCalls = (c: Calls) => c.urls.filter((u) => u.includes("audio/transcriptions"));

beforeEach(() => {
  vi.stubEnv("TRANSCRIBE_API_KEY", "k");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the speech door", () => {
  it("says it is not set up when there is no provider key, and touches nothing", async () => {
    vi.stubEnv("TRANSCRIBE_API_KEY", "");
    const calls = stub({});
    const r = await transcribeRequest(clip(), who);
    expect(r.status).toBe(503);
    expect(((await r.json()) as { code: string }).code).toBe("TRANSCRIBE_NOT_CONFIGURED");
    expect(calls.urls).toEqual([]);
  });

  it("turns a recording into trimmed words", async () => {
    const calls = stub({});
    const r = await transcribeRequest(clip(), who);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ text: "call Marco at 5" });
    expect(vendorCalls(calls)).toHaveLength(1);
  });

  it("sends the audio to the provider with its own key and the right file name", async () => {
    stub({});
    const spy = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    await transcribeRequest(clip("audio/mp4"), who);
    const call = spy.mock.calls.find((c) => String(c[0]).includes("audio/transcriptions"))!;
    const init = call[1] as { headers: Record<string, string>; body: FormData };
    expect(init.headers.Authorization).toBe("Bearer k");
    expect((init.body.get("file") as File).name).toBe("speech.m4a");
    // Changed 26 December 2026: the vendor retires the model this was written for on 26 February 2027, and its replacement, asked first now,
    // takes the language as `languages[]`. The old field still goes to the old model (the test after this one).
    expect(init.body.get("model")).toBe("gpt-transcribe");
    expect(init.body.get("languages[]")).toBe("en");
    expect(init.body.get("language")).toBeNull();
  });

  it("a key that has not been given the newer model (403) is answered by the one before it too", async () => {
    let n = 0;
    stub({ vendor: () => (++n === 1 ? reply({ error: { code: "model_not_found" } }, 403) : reply({ text: "his words" })) });
    const r = await transcribeRequest(clip("audio/wav"), who);
    expect(await r.json()).toEqual({ text: "his words" });
  });

  it("asks the model production has always used when the newer one, or a field of its own, is turned down", async () => {
    let n = 0;
    stub({ vendor: () => (++n === 1 ? reply({ error: { code: "model_not_found" } }, 404) : reply({ text: "still his words" })) });
    const spy = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const r = await transcribeRequest(clip("audio/wav"), who);
    expect(await r.json()).toEqual({ text: "still his words" });
    const bodies = spy.mock.calls.filter((c) => String(c[0]).includes("audio/transcriptions")).map((c) => (c[1] as { body: FormData }).body);
    expect(bodies.map((b) => b.get("model"))).toEqual(["gpt-transcribe", "gpt-4o-mini-transcribe"]);
    expect(bodies[1]!.get("language")).toBe("en");
    expect(bodies[1]!.get("languages[]")).toBeNull();
    expect((bodies[1]!.get("file") as File).name).toBe("speech.wav");
  });

  it("a model named by TRANSCRIBE_MODEL is the only one asked, with the field it takes", async () => {
    vi.stubEnv("TRANSCRIBE_MODEL", "whisper-large-v3");
    const calls = stub({ vendor: reply({ error: "no" }, 400) });
    const spy = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const r = await transcribeRequest(clip(), who);
    expect(((await r.json()) as { code: string }).code).toBe("TRANSCRIBE_REJECTED");
    expect(vendorCalls(calls)).toHaveLength(1);
    const body = (spy.mock.calls.find((c) => String(c[0]).includes("audio/transcriptions"))![1] as { body: FormData }).body;
    expect(body.get("language")).toBe("en");
  });

  // An edge function that says nothing for 25 s is cut off, and a five minute clip can take longer.
  it("starts answering a long clip before it has the words, and the words or the refusal end the same answer", async () => {
    vi.useFakeTimers();
    try {
      for (const [vendor, end] of [[reply({ text: "a long story" }), { text: "a long story" }], [reply({}, 500), { code: "TRANSCRIBE_BUSY" }]] as const) {
        stub({});
        const quick = globalThis.fetch;
        vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
          if (!url.includes("audio/transcriptions")) return quick(url, init);
          await new Promise((r) => setTimeout(r, 40_000));
          return vendor;
        }));
        const started = Date.now();
        const asked = transcribeRequest(clip(), who).then((r) => { expect(Date.now() - started).toBeLessThan(25_000); return r; });
        await vi.advanceTimersByTimeAsync(16_000);
        const body = (await asked).json();
        await vi.advanceTimersByTimeAsync(30_000);
        expect(await body).toMatchObject(end);
      }
    } finally { vi.useRealTimers(); }
  });

  it("answers silence with empty words, not a failure", async () => {
    stub({ vendor: reply({ text: "" }) });
    const r = await transcribeRequest(clip(), who);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ text: "" });
  });

  it("refuses a type that is not audio, and an empty or oversized body, before the provider", async () => {
    const calls = stub({});
    expect((await transcribeRequest(clip("text/plain"), who)).status).toBe(400);
    expect((await transcribeRequest(clip("audio/webm", 0), who)).status).toBe(400);
    const big = await transcribeRequest(clip("audio/webm", 3_100_000), who);
    expect(big.status).toBe(413);
    expect(((await big.json()) as { code: string }).code).toBe("TRANSCRIBE_TOO_LARGE");
    expect(vendorCalls(calls)).toHaveLength(0);
  });

  it("is off when AI is off, and never calls the provider", async () => {
    const calls = stub({ level: "off" });
    const r = await transcribeRequest(clip(), who);
    expect(r.status).toBe(403);
    expect(((await r.json()) as { code: string }).code).toBe("AI_OFF");
    expect(vendorCalls(calls)).toHaveLength(0);
  });

  it("holds voice to the same hourly counter, as kind speech", async () => {
    const calls = stub({ rate: { allowed: false, reason: "user" } });
    const r = await transcribeRequest(clip(), who);
    expect(r.status).toBe(429);
    expect(vendorCalls(calls)).toHaveLength(0);
    const spy = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const rpc = spy.mock.calls.find((c) => String(c[0]).includes("ai_try_consume"))!;
    expect(JSON.parse((rpc[1] as { body: string }).body).p_kind).toBe("speech");
  });

  it("does not run without a way to count when limits are required", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const calls = stub({});
    const r = await transcribeRequest(clip(), who);
    expect(r.status).toBe(503);
    expect(vendorCalls(calls)).toHaveLength(0);
  });

  it("says what a provider failure is: busy can be asked again, a refusal cannot", async () => {
    expect(vendorCode(429)).toBe("TRANSCRIBE_BUSY");
    expect(vendorCode(503)).toBe("TRANSCRIBE_BUSY");
    expect(vendorCode(400)).toBe("TRANSCRIBE_REJECTED");
    expect(vendorCode(401)).toBe("TRANSCRIBE_REJECTED");
    stub({ vendor: reply({ error: "no" }, 401) });
    const r = await transcribeRequest(clip(), who);
    const j = (await r.json()) as { code: string; retryable: boolean };
    expect(j.code).toBe("TRANSCRIBE_REJECTED");
    expect(j.retryable).toBe(false);
  });

  it("answers a dropped provider connection as busy", async () => {
    stub({ vendor: () => { throw new Error("socket"); } });
    const r = await transcribeRequest(clip(), who);
    expect(((await r.json()) as { code: string }).code).toBe("TRANSCRIBE_BUSY");
  });
});

describe("the live door: a short secret for the words while he talks", () => {
  const ask = () => new Request("https://jarvis.test/api/ai", { method: "POST", headers: { "x-jarvis-transcribe": "live" } });
  const secret = () => reply({ value: "ek_short", expires_at: 1_900_000_000, session: { type: "transcription" } });
  const minted = (c: Calls) => c.urls.filter((u) => u.includes("realtime/client_secrets"));

  it("mints one with the real key, for transcription only, good for a minute, and the key never leaves", async () => {
    const calls = stub({ vendor: secret() });
    const spy = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const r = await liveRequest(ask(), who);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const { live } = (await r.json()) as { live: { engine: string; url: string; secret: string; rate: number; session: { type: string; audio: { input: { turn_detection: unknown; transcription: { model: string } } } } } };
    expect(live.engine).toBe("openai-realtime");
    expect(live.url).toBe("wss://api.openai.com/v1/realtime?intent=transcription");
    expect(live.secret).toBe("ek_short");
    expect(live.rate).toBe(24000);
    expect(JSON.stringify(live)).not.toContain("\"k\"");
    expect(minted(calls)).toHaveLength(1);
    const init = spy.mock.calls.find((c) => String(c[0]).includes("client_secrets"))![1] as { headers: Record<string, string>; body: string };
    expect(init.headers.Authorization).toBe("Bearer k");
    // Nothing of who he is goes to the vendor with it.
    expect(Object.keys(init.headers).sort()).toEqual(["Authorization", "content-type"]);
    expect(init.body).not.toContain("u1");
    const sent = JSON.parse(init.body) as { expires_after: { seconds: number }; session: typeof live.session };
    expect(sent.expires_after.seconds).toBe(60);
    expect(sent.session.type).toBe("transcription");
    expect(sent.session.audio.input.transcription.model).toBe("gpt-live-transcribe");
    // He ends a part, never the vendor: a pause to think is not the end.
    expect(sent.session.audio.input.turn_detection).toBeNull();
  });

  it("is behind the same gates as a recording: AI Off, the hourly counter as kind speech, and a way to count", async () => {
    let calls = stub({ level: "off", vendor: secret() });
    expect((await liveRequest(ask(), who)).status).toBe(403);
    expect(minted(calls)).toHaveLength(0);
    calls = stub({ rate: { allowed: false, reason: "user" }, vendor: secret() });
    expect(((await (await liveRequest(ask(), who)).json()) as { code: string }).code).toBe("TRANSCRIBE_RATE");
    expect(minted(calls)).toHaveLength(0);
    calls = stub({ vendor: secret() });
    const spy = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    await liveRequest(ask(), who);
    const counted = spy.mock.calls.find((c) => String(c[0]).includes("ai_try_consume"))![1] as { body: string };
    expect((JSON.parse(counted.body) as { p_kind: string }).p_kind).toBe("speech");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    calls = stub({ vendor: secret() });
    expect((await liveRequest(ask(), who)).status).toBe(503);
    expect(minted(calls)).toHaveLength(0);
  });

  it("answers no live session, never an error, when it is switched off, the provider is another one, or the vendor will not mint", async () => {
    vi.stubEnv("TRANSCRIBE_LIVE", "0");
    let calls = stub({ vendor: secret() });
    expect(await (await liveRequest(ask(), who)).json()).toEqual({ live: null });
    expect(calls.urls).toEqual([]);
    vi.stubEnv("TRANSCRIBE_LIVE", "");
    vi.stubEnv("TRANSCRIBE_URL", "https://api.groq.com/openai/v1/audio/transcriptions");
    calls = stub({ vendor: secret() });
    expect(await (await liveRequest(ask(), who)).json()).toEqual({ live: null });
    expect(calls.urls).toEqual([]);
    vi.stubEnv("TRANSCRIBE_URL", "");
    stub({ vendor: reply({ error: "no" }, 400) });
    expect(await (await liveRequest(ask(), who)).json()).toEqual({ live: null });
    stub({ vendor: () => { throw new Error("socket"); } });
    expect(await (await liveRequest(ask(), who)).json()).toEqual({ live: null });
  });

  it("says it is not set up with no key", async () => {
    vi.stubEnv("TRANSCRIBE_API_KEY", "");
    const calls = stub({});
    expect(((await (await liveRequest(ask(), who)).json()) as { code: string }).code).toBe("TRANSCRIBE_NOT_CONFIGURED");
    expect(calls.urls).toEqual([]);
  });
});
