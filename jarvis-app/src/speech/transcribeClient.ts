// The app's half of the speech call: POST the recording to /api/ai with the speech header, get the words back. Typed failures, so
// the hook can say what is actually wrong (the same rule as the chat's AI failures).
import { apiUrl } from "../shared/apiBase";
import { LIVE_ENGINE, TRANSCRIBE_HEADER, TRANSCRIBE_LIVE, baseType, transcribeLine, transcribeRetryable, transcribeWaitMs, type LiveGrant } from "./wire";

export class TranscribeError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  constructor(code: string) {
    super(transcribeLine(code));
    this.name = "TranscribeError";
    this.code = code;
    this.retryable = transcribeRetryable(code);
  }
}

export interface TranscribeOpts {
  token: string | undefined;
  fetchImpl?: typeof fetch;
  endpoint?: string;
  signal?: AbortSignal;
}

/** The words in one recording, trimmed; "" when nothing was heard. Throws TranscribeError, or an AbortError only when the caller itself aborted.
 *  The wait has an end that covers the answer's body too: a request nobody answers used to leave Writing It Down up for good. */
export async function transcribeAudio(clip: Blob, opts: TranscribeOpts): Promise<string> {
  if (!opts.token) throw new TranscribeError("TRANSCRIBE_AUTH");
  const ctl = new AbortController();
  const quit = () => ctl.abort();
  if (opts.signal?.aborted) quit();
  opts.signal?.addEventListener("abort", quit);
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Raced, not only aborted: a stalled body does not always hear the abort.
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => { no(new TranscribeError("TRANSCRIBE_BUSY")); quit(); }, transcribeWaitMs(clip.size));
  });
  try {
    return await Promise.race([ask(clip, opts, ctl.signal), late]);
  } catch (e) {
    if (opts.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    throw e instanceof TranscribeError ? e : new TranscribeError("TRANSCRIBE_BUSY");
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", quit);
  }
}

async function ask(clip: Blob, opts: TranscribeOpts, signal: AbortSignal): Promise<string> {
  const res = await (opts.fetchImpl ?? fetch)(opts.endpoint ?? apiUrl("/api/ai"), {
    method: "POST",
    headers: { Authorization: `Bearer ${opts.token}`, "content-type": baseType(clip.type) || "audio/webm", [TRANSCRIBE_HEADER]: "1" },
    body: clip,
    signal,
  });
  // An answer that breaks off halfway is a dropped connection, never "Nothing Heard", which would throw the clip away.
  const j = res.ok ? await res.json() as { text?: unknown; code?: unknown } : await res.json().catch(() => ({})) as { code?: unknown };
  // A long clip's refusal can arrive inside a 200: the server had to start answering before it knew (api/_transcribe.ts).
  if (res.ok && !j.code) { const { text } = j as { text?: unknown }; return typeof text === "string" ? text.trim() : ""; }
  let code = typeof j.code === "string" ? j.code : "";
  if (!code) code = res.status === 401 ? "TRANSCRIBE_AUTH" : res.status === 413 ? "TRANSCRIBE_TOO_LARGE" : res.status === 429 ? "TRANSCRIBE_RATE" : "TRANSCRIBE_BUSY";
  // An AI Control refusal arrives with the gate's own code; voice reads it as Off.
  if (code.startsWith("AI_")) code = "TRANSCRIBE_OFF";
  throw new TranscribeError(code);
}

/** How long the secret may take to come (ms). Past it there is no preview for this recording. */
const GRANT_MS = 8_000;

/**
 * THE WORDS WHILE HE TALKS ARE ASKED FOR HERE (26 December 2026): the same door, the same sign-in, the speech header saying "live". The answer is
 * a short secret for one preview session (speech/live.ts) or nothing, and nothing is never an error: the recording writes the words either way.
 * It carries none of his words and nothing about him.
 */
export async function liveGrant(token: string | undefined, opts: { fetchImpl?: typeof fetch; endpoint?: string; signal?: AbortSignal } = {}): Promise<LiveGrant | null> {
  if (!token) return null;
  const ctl = new AbortController();
  const quit = () => ctl.abort();
  opts.signal?.addEventListener("abort", quit);
  const timer = setTimeout(quit, GRANT_MS);
  try {
    const res = await (opts.fetchImpl ?? fetch)(opts.endpoint ?? apiUrl("/api/ai"), {
      method: "POST", headers: { Authorization: `Bearer ${token}`, [TRANSCRIBE_HEADER]: TRANSCRIBE_LIVE }, signal: ctl.signal,
    });
    if (!res.ok) return null;
    const g = ((await res.json()) as { live?: Partial<LiveGrant> | null }).live;
    if (!g || g.engine !== LIVE_ENGINE || typeof g.url !== "string" || !/^wss:\/\//.test(g.url) || typeof g.secret !== "string" || !g.secret || typeof g.rate !== "number") return null;
    return g as LiveGrant;
  } catch { return null; } finally { clearTimeout(timer); opts.signal?.removeEventListener("abort", quit); }
}
