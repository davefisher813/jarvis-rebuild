// THE SPEECH BOX, THE SERVER HALF (speech box path b; order of 2026-10-27).
//
// Reached only as a branch of POST /api/ai (header x-jarvis-transcribe), so the function budget law holds: no new route file. The
// caller is already authenticated and past the admin switch when this runs. The body is one recording; the answer is { text }.
//
// What this does and does not do:
//   - it turns audio into words and returns the words. It never writes anything, files anything or sends anything: the app puts the
//     words in an editable draft and the person's own tap is the only way out (Logging Standard rule 10).
//   - the audio is read, sent to the speech provider and dropped. It is not stored and not logged; only a count is kept (the same
//     ai_try_consume counter as every other AI call, kind "speech").
//   - the provider is any OpenAI-compatible transcription endpoint. Nothing is configured until TRANSCRIBE_API_KEY is set, and until
//     then the answer is TRANSCRIBE_NOT_CONFIGURED, which the app says in words, so a missing key is never a dead mic.
import { aiCallAllowed, effectiveLevel, refusalCode, refusalMessage, DEFAULT_AI_LEVEL, type AIControlState } from "../src/ai/aiGate";
import { LIVE_ENGINE, LIVE_RATE, MAX_AUDIO_BYTES, audioExtension, baseType, transcribeLine, transcribeRetryable, type LiveGrant, type TranscribeCode } from "../src/speech/wire";

const DEFAULT_URL = "https://api.openai.com/v1/audio/transcriptions";
// THE MODEL (26 December 2026). The vendor's own deprecations page retires the model production has used since November (BEFORE_MODEL), and
// the two older ones, on 26 February 2027, and names a successor for recordings (DEFAULT_MODEL). The successor is asked first. Nothing here
// could be run against the vendor (no key exists outside production), so a refusal that is about the model or its fields is asked once more
// of the one production has always used, with the fields it has always been sent. Whichever the vendor serves, he gets his words.
// TRANSCRIBE_MODEL names one model and then only that one is asked.
const DEFAULT_MODEL = "gpt-transcribe";
const BEFORE_MODEL = "gpt-4o-mini-transcribe";
/** Models that take `languages[]`; every other one takes the single `language`. */
const takesLanguages = (model: string) => /^gpt-(live-)?transcribe/.test(model);

const CLIENT_SECRETS_URL = "https://api.openai.com/v1/realtime/client_secrets";
const LIVE_URL = "wss://api.openai.com/v1/realtime?intent=transcription";
const LIVE_MODEL = "gpt-live-transcribe";
/** A live secret has to be used within this many seconds of being made. The vendor's least is 10; a slow phone gets a minute. */
const LIVE_SECRET_SECONDS = 60;

export interface TranscribeCaller {
  supaUrl: string;
  supaAnon: string;
  token: string;
  userId: string;
}

const STATUS: Record<TranscribeCode, number> = {
  TRANSCRIBE_NOT_CONFIGURED: 503,
  TRANSCRIBE_TOO_LARGE: 413,
  TRANSCRIBE_BAD_AUDIO: 400,
  TRANSCRIBE_BUSY: 503,
  TRANSCRIBE_REJECTED: 502,
  TRANSCRIBE_RATE: 429,
  TRANSCRIBE_OFF: 403,
  TRANSCRIBE_AUTH: 401,
};

function refuse(code: TranscribeCode): Response {
  return new Response(JSON.stringify({ error: transcribeLine(code), code, retryable: transcribeRetryable(code) }), {
    status: STATUS[code],
    headers: { "content-type": "application/json" },
  });
}

/** A vendor status, as the code the app understands: a busy or rate-limited vendor can be asked again, anything else cannot. */
export function vendorCode(status: number): TranscribeCode {
  if (status === 429 || status >= 500) return "TRANSCRIBE_BUSY";
  return "TRANSCRIBE_REJECTED";
}

/** An edge function must start answering within 25 s, and a five minute clip on a weak signal can take longer than that. */
const START_BY_MS = 15_000;

/** The answer as it is when it is quick. Past START_BY_MS the reply starts, spaces hold it open, and the same JSON (words or a refusal's code) ends it. */
export async function transcribeRequest(req: Request, who: TranscribeCaller): Promise<Response> {
  const work = transcribe(req, who);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const quick = await Promise.race([work, new Promise<null>((r) => { timer = setTimeout(() => r(null), START_BY_MS); })]);
  clearTimeout(timer);
  if (quick) return quick;
  let beat: ReturnType<typeof setInterval> | undefined;
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      let open = true;
      const put = (t: string) => { try { if (open) c.enqueue(enc.encode(t)); } catch { open = false; } };
      put(" ");
      beat = setInterval(() => put(" "), 5_000);
      const last = await work.catch(() => refuse("TRANSCRIBE_BUSY"));
      put(await last.text());
      clearInterval(beat);
      try { if (open) c.close(); } catch { /* he left */ }
    },
    cancel() { clearInterval(beat); },
  });
  return new Response(body, { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

/** AI Control and the hourly counter, the same for a recording and for a live session. Null: go on. */
async function refusedAtTheGate(who: TranscribeCaller): Promise<Response | null> {
  // AI Control still rules: AI turned Off turns the server-side voice off with it (the keyboard's own mic is the phone's, not ours).
  let level = DEFAULT_AI_LEVEL;
  try {
    const pr = await fetch(`${who.supaUrl}/rest/v1/item?entity_type=eq.profile&select=data&order=updated_at.desc&limit=1`, {
      headers: { apikey: who.supaAnon, Authorization: `Bearer ${who.token}` },
    });
    if (pr.ok) {
      const rows = (await pr.json()) as { data?: { ai?: AIControlState } }[];
      level = effectiveLevel(rows[0]?.data?.ai);
    }
  } catch { /* the default level applies, as in the AI proxy */ }
  if (!aiCallAllowed(level, false)) {
    return new Response(JSON.stringify({ error: refusalMessage(level, false), code: refusalCode(level, false) }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  }

  // The same counter every AI call is held to. Voice that cannot be counted does not run, like the AI proxy itself.
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    if (process.env.AI_REQUIRE_LIMITS !== "0") return refuse("TRANSCRIBE_BUSY");
  } else {
    const rpc = await fetch(`${who.supaUrl}/rest/v1/rpc/ai_try_consume`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        p_user: who.userId,
        p_user_cap: parseInt(process.env.AI_RATE_PER_HOUR || "120", 10),
        p_global_cap: parseInt(process.env.AI_GLOBAL_PER_DAY || "2000", 10),
        p_kind: "speech",
      }),
    });
    if (rpc.ok) {
      const verdict = (await rpc.json()) as { allowed?: boolean; reason?: string };
      if (!verdict.allowed) return refuse(verdict.reason === "user" ? "TRANSCRIBE_RATE" : "TRANSCRIBE_BUSY");
    }
  }
  return null;
}

async function transcribe(req: Request, who: TranscribeCaller): Promise<Response> {
  const key = process.env.TRANSCRIBE_API_KEY;
  if (!key) return refuse("TRANSCRIBE_NOT_CONFIGURED");

  const type = baseType(req.headers.get("content-type"));
  const ext = audioExtension(type);
  if (!ext) return refuse("TRANSCRIBE_BAD_AUDIO");
  const maxBytes = Math.min(MAX_AUDIO_BYTES, parseInt(process.env.TRANSCRIBE_MAX_BYTES || String(MAX_AUDIO_BYTES), 10) || MAX_AUDIO_BYTES);
  const declared = parseInt(req.headers.get("content-length") || "0", 10);
  if (declared > maxBytes) return refuse("TRANSCRIBE_TOO_LARGE");

  const no = await refusedAtTheGate(who);
  if (no) return no;

  const audio = await req.arrayBuffer();
  if (audio.byteLength === 0) return refuse("TRANSCRIBE_BAD_AUDIO");
  if (audio.byteLength > maxBytes) return refuse("TRANSCRIBE_TOO_LARGE");

  const lang = process.env.TRANSCRIBE_LANGUAGE || "en";
  const ask = (model: string) => {
    const form = new FormData();
    form.append("file", new Blob([audio], { type }), `speech.${ext}`);
    form.append("model", model);
    form.append("response_format", "json");
    if (lang !== "auto") form.append(takesLanguages(model) ? "languages[]" : "language", lang);
    return fetch(process.env.TRANSCRIBE_URL || DEFAULT_URL, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
  };

  let up: Response;
  try {
    const named = process.env.TRANSCRIBE_MODEL;
    up = await ask(named || DEFAULT_MODEL);
    // The newer model, or a field of its own, turned down: the one that has always answered is asked, once.
    // 403 too: a key that has not been given the newer model is turned down that way.
    if (!named && (up.status === 400 || up.status === 403 || up.status === 404)) up = await ask(BEFORE_MODEL);
  } catch {
    return refuse("TRANSCRIBE_BUSY");
  }
  if (!up.ok) return refuse(vendorCode(up.status));
  let text = "";
  try {
    const j = (await up.json()) as { text?: unknown };
    text = typeof j.text === "string" ? j.text.trim() : "";
  } catch {
    return refuse("TRANSCRIBE_BUSY");
  }
  // Silence comes back as an empty string, which is an answer ("Nothing Heard"), not a failure. The audio is not kept.
  return new Response(JSON.stringify({ text }), { status: 200, headers: { "content-type": "application/json" } });
}

// THE LIVE WORDS (26 December 2026). While he talks, the words come onto the screen from a live session the phone holds with the vendor
// itself; an edge function cannot hold one open for it. So this door hands the phone a secret that is good for one minute and one kind of
// session (transcription, nothing else), made with the real key, which never leaves the server. It is behind every gate a recording is
// behind: the sign-in and the admin switch (api/ai.ts), AI Control, and the hourly counter, one count a session, kind "speech". The answer
// is never cached and never logged. The live words are only ever a preview: what is kept is always written from the recording, by the door
// above, so a live session that will not start, or drops, costs him nothing but the preview.
//
// It answers only when the provider is the vendor's own (no TRANSCRIBE_URL, or one on its host): a live session is the vendor's protocol,
// and another provider behind TRANSCRIBE_URL does not speak it. TRANSCRIBE_LIVE=0 turns it off.
export async function liveRequest(_req: Request, who: TranscribeCaller): Promise<Response> {
  const none = () => new Response(JSON.stringify({ live: null }), { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  const key = process.env.TRANSCRIBE_API_KEY;
  if (!key) return refuse("TRANSCRIBE_NOT_CONFIGURED");
  const at = process.env.TRANSCRIBE_URL;
  if (process.env.TRANSCRIBE_LIVE === "0" || (at && !/^https:\/\/api\.openai\.com\//.test(at))) return none();

  const no = await refusedAtTheGate(who);
  if (no) return no;

  const model = process.env.TRANSCRIBE_LIVE_MODEL || LIVE_MODEL;
  const lang = process.env.TRANSCRIBE_LANGUAGE || "en";
  const session = {
    type: "transcription",
    audio: { input: {
      format: { type: "audio/pcm", rate: LIVE_RATE },
      transcription: { model, delay: process.env.TRANSCRIBE_LIVE_DELAY || "low", ...(lang !== "auto" ? { languages: [lang] } : {}) },
      // He ends a part, never the vendor: a pause to think is not the end (speech/pause.ts).
      turn_detection: null,
    } },
  };
  let up: Response;
  try {
    up = await fetch(CLIENT_SECRETS_URL, {
      method: "POST",
      // Nothing of who he is goes with it: no id, no hash of one. The recording door sends none either.
      headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ expires_after: { anchor: "created_at", seconds: LIVE_SECRET_SECONDS }, session }),
    });
  } catch { return none(); }
  if (!up.ok) return none();
  let grant: LiveGrant;
  try {
    const j = (await up.json()) as { value?: unknown; expires_at?: unknown };
    if (typeof j.value !== "string" || !j.value) return none();
    grant = { engine: LIVE_ENGINE, url: LIVE_URL, secret: j.value, model, rate: LIVE_RATE, session, expiresAt: typeof j.expires_at === "number" ? j.expires_at * 1000 : Date.now() + LIVE_SECRET_SECONDS * 1000 };
  } catch { return none(); }
  return new Response(JSON.stringify({ live: grant }), { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
