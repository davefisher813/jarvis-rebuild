// THE RECORDER (speech box, 2026-10-27). One recording at a time, from the microphone to a Blob. It knows nothing about words: the
// hook (shared/useDictation) sends the Blob to the server and puts what comes back in a draft.
import { AUDIO_BITS_PER_SECOND, clipSeconds } from "./wire";

export interface Recording {
  /** Stops and resolves with the clip (null if nothing was captured). Safe to call twice. */
  stop: () => Promise<Blob | null>;
  /** Stops and throws the clip away. */
  cancel: () => void;
  /** The live microphone, for a level meter beside the recording (the speech box's waveform, 2026-10-31). Ends with the clip. */
  stream: MediaStream;
}

/** What this page can record with, looked up at call time so a test can plant one. */
export function recordingSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const w = window as unknown as { MediaRecorder?: unknown };
  return typeof w.MediaRecorder === "function" && !!navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function";
}

/** The best type this recorder will write: Safari writes MP4/AAC, Chrome writes WebM/Opus. Empty lets the browser choose. */
export function pickMimeType(): string {
  const MR = (window as unknown as { MediaRecorder: { isTypeSupported?: (t: string) => boolean } }).MediaRecorder;
  for (const t of ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]) {
    try { if (MR.isTypeSupported?.(t)) return t; } catch { /* try the next */ }
  }
  return "";
}

/** Asks for the microphone and starts recording. Rejects with the browser's own error name ("NotAllowedError", "NotFoundError"). */
export async function startRecording(opts: { maxSeconds?: number; onAutoStop?: () => void } = {}): Promise<Recording> {
  return recordStream(await navigator.mediaDevices.getUserMedia({ audio: true }), opts);
}

/** Records a microphone that is already open. `keepOpen` leaves the microphone on when the clip ends: it belongs to whoever opened it (speech/mic.ts). */
export function recordStream(stream: MediaStream, opts: { maxSeconds?: number; onAutoStop?: () => void; keepOpen?: boolean } = {}): Recording {
  const mime = pickMimeType();
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: AUDIO_BITS_PER_SECOND });
  } catch (e) {
    if (!opts.keepOpen) stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
  const chunks: Blob[] = [];
  let finished: Promise<Blob | null> | null = null;
  let discarded = false;
  const release = () => { if (!opts.keepOpen) stream.getTracks().forEach((t) => t.stop()); };
  rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
  const done = new Promise<Blob | null>((resolve) => {
    rec.onstop = () => {
      release();
      if (timer) clearTimeout(timer);
      resolve(discarded || chunks.length === 0 ? null : new Blob(chunks, { type: rec.mimeType || mime || chunks[0]?.type || "audio/webm" }));
    };
    // It broke off: what was recorded up to then is still his.
    rec.onerror = () => { try { if (rec.state !== "inactive") { rec.stop(); return; } } catch { /* it is over */ } release(); resolve(chunks.length && !discarded ? new Blob(chunks, { type: rec.mimeType || mime }) : null); };
  });
  const halt = () => { try { if (rec.state !== "inactive") rec.stop(); else release(); } catch { release(); } };
  const timer: ReturnType<typeof setTimeout> | null = setTimeout(() => { halt(); opts.onAutoStop?.(); }, clipSeconds(rec.audioBitsPerSecond, opts.maxSeconds) * 1000);
  rec.start();
  // A phone call or another app took the microphone: the same as his own tap to stop.
  if (!opts.keepOpen) for (const t of stream.getTracks()) t.onended = () => { halt(); opts.onAutoStop?.(); };
  return {
    stop: () => { finished ??= (halt(), done); return finished; },
    cancel: () => { discarded = true; halt(); },
    stream,
  };
}
