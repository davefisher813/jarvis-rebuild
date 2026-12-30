// THE WORDS WHILE HE TALKS (speech, 26 December 2026). A live session the phone holds with the speech vendor: samples go up as they are heard and
// words come back a moment later. It is ONLY a preview. What lands in his draft for good is always written from the recording (the hook), so
// everything here may fail, start late or stop in the middle of a sentence and cost him nothing but the preview:
//   - the samples are queued from the first one, before there is a secret or a connection, and go up in a burst when there is: nothing waits on the
//     network before it is captured, and the words catch up
//   - a part of the recording ends where the hook says (`commit`), never where the vendor guesses
//   - a session that will not open, or drops, calls `down` once and is silent after that
// The key never reaches the phone: the server mints a secret good for one minute and for transcription only (api/_transcribe.ts, liveRequest).
import { KEPT_RATE, Resampler, base64Of, joined } from "./pcm";
import type { LiveGrant } from "./wire";

/** Samples go up in pieces this long (ms). */
const SEND_MS = 100;
/** After he stops, the session is given this long to say the last words before it is closed (ms). */
export const LIVE_TAIL_MS = 6_000;

// The secret is asked for by the one file in speech that talks to the app's server (speech/transcribeClient.ts).
export { liveGrant } from "./transcribeClient";

export interface LiveHandlers {
  /** The words so far for one part of the recording (0 is the first). Replaces what was said for that part before. */
  words: (part: number, text: string, done: boolean) => void;
  /** There is no preview from here on. */
  down: () => void;
}
export interface Live {
  /** Samples at 16 kHz, in order. */
  push: (block: Int16Array) => void;
  /** The part ends here; what follows is the next. */
  commit: () => void;
  /** He has stopped: the last part is ended, and the session is closed once its words are in or LIVE_TAIL_MS has passed. */
  finish: () => void;
  close: () => void;
}

interface Sock { readyState: number; send: (s: string) => void; close: () => void; onopen: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: (() => void) | null; onerror: (() => void) | null }
type SockCtor = new (url: string, protocols?: string[]) => Sock;

export function openLive(grant: Promise<LiveGrant | null>, on: LiveHandlers, Sock: SockCtor | null = typeof WebSocket === "undefined" ? null : WebSocket as unknown as SockCtor): Live {
  let ws: Sock | null = null, ready = false, over = false, finishing = false, told = false;
  let up: Resampler | null = null;
  /** Samples not sent yet, and commits in their places among them. */
  const waiting: (Int16Array | "commit")[] = [];
  let held: Int16Array[] = [], heldN = 0;
  const ids: string[] = [], text: string[] = [], done: boolean[] = [];
  let tail: ReturnType<typeof setTimeout> | undefined;
  const down = () => { if (!told) { told = true; on.down(); } };
  const end = () => { if (over) return; over = true; clearTimeout(tail); try { ws?.close(); } catch { /* already closed */ } ws = null; waiting.length = 0; held = []; };
  const say = (o: unknown) => { try { ws?.send(JSON.stringify(o)); } catch { end(); down(); } };
  const flush = () => {
    if (!heldN || !up) return;
    say({ type: "input_audio_buffer.append", audio: base64Of(up.push(toFloat(joined(held)))) });
    held = []; heldN = 0;
  };
  const take = (b: Int16Array | "commit") => {
    if (b === "commit") { flush(); say({ type: "input_audio_buffer.commit" }); return; }
    held.push(b); heldN += b.length;
    if (heldN >= KEPT_RATE * SEND_MS / 1000) flush();
  };
  const part = (id: string): number => { let i = ids.indexOf(id); if (i < 0) { i = ids.length; ids.push(id); text.push(""); done.push(false); } return i; };

  void grant.then((g) => {
    if (over) return;
    if (!g || !Sock) { end(); down(); return; }
    up = new Resampler(KEPT_RATE, g.rate);
    try {
      // The vendor's own way in for a page: the short secret rides as a protocol name, because a page cannot set a header on a socket.
      ws = new Sock(g.url, ["realtime", "openai-insecure-api-key." + g.secret]);
    } catch { end(); down(); return; }
    ws.onopen = () => {
      if (over) return;
      ready = true;
      say({ type: "session.update", session: g.session });
      for (const b of waiting.splice(0)) take(b);
      if (finishing) flush();
    };
    ws.onmessage = (e) => {
      if (over || typeof e.data !== "string") return;
      let m: { type?: string; item_id?: string; delta?: string; transcript?: string };
      try { m = JSON.parse(e.data) as typeof m; } catch { return; }
      if (!m.item_id) return;
      if (m.type === "conversation.item.input_audio_transcription.delta" && typeof m.delta === "string") {
        const i = part(m.item_id);
        if (done[i]) return;
        text[i] += m.delta;
        on.words(i, text[i]!.trim(), false);
      } else if (m.type === "conversation.item.input_audio_transcription.completed" && typeof m.transcript === "string") {
        const i = part(m.item_id);
        text[i] = m.transcript; done[i] = true;
        on.words(i, m.transcript.trim(), true);
        if (finishing && done.every(Boolean)) end();
      } else if (m.type === "input_audio_buffer.committed") part(m.item_id);
    };
    ws.onclose = () => { if (!over) { end(); if (!finishing) down(); } };
    ws.onerror = () => { if (!over && !ready) { end(); down(); } };
  });

  return {
    push: (b) => { if (over || finishing) return; if (ready) take(b); else waiting.push(b); },
    commit: () => { if (over || finishing) return; if (ready) take("commit"); else waiting.push("commit"); },
    finish: () => {
      if (over || finishing) return;
      if (ready) take("commit"); else waiting.push("commit");
      finishing = true;
      tail = setTimeout(end, LIVE_TAIL_MS);
    },
    close: end,
  };
}

function toFloat(s: Int16Array): Float32Array {
  const f = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) f[i] = s[i]! / 32768;
  return f;
}
