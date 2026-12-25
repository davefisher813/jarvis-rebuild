import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { useOptionalSession } from "../auth/AuthProvider";
import { backendConfigured } from "../data/store";
import { recordingSupported, startRecording, type Recording } from "../speech/recorder";
import { TranscribeError, transcribeAudio } from "../speech/transcribeClient";
import { holdReload } from "./reloadWhenSafe";

// DICTATION INTO THE DRAFT (the Logging Standard, 2026-10-17). Speak used to
// focus the field and point at the keyboard's own mic, and where the field was
// already focused (Smart Paste autofocuses its box) the tap did nothing a
// person could see. This is the web half of the real thing: the browser's
// SpeechRecognition (Chrome, Edge, Safari 14.1+ as webkitSpeechRecognition),
// feature-detected, with interim results so the words appear while they are
// being said.
//
// The rules it lives under:
//   - the words land in the EDITABLE draft, through onText, and nothing is
//     committed by this hook; the person's own Capture or Send tap does that
//   - a tap asks for the microphone (the API itself prompts), shows a
//     Listening state, and a second tap stops
//   - a denied permission or a failed recognition is SAID, in a line the
//     person can read; a silent failure is a dead button
//   - where the API is absent, status is "unsupported" and the caller keeps
//     the keyboard-mic hint, shown every time, so the button never does nothing
//
// THE SPEECH BOX (2026-10-27, Dave's order). Where the page can record audio (MediaRecorder and a microphone) and the app has its
// backend, Speak RECORDS, and the recording goes to the server to be turned into words (speech/, api/_transcribe.ts). The browser's
// SpeechRecognition below is what is left for a page that cannot record, because it is not dependable in the installed iOS app.
// The contract is unchanged for every caller: the words arrive once, `final` true, into the editable draft, and this hook commits
// nothing. A recording has no interim words, so the person sees Listening, then Writing It Down, then the draft.
//
// WHAT HE SAID IS NEVER THE THING THAT IS LOST (Dave, 24 December 2026: "Voice feature is awful."). The server stopped answering for seven minutes and one
// unanswered request was the end of it: "Voice Is Busy", for him to tap. Now:
//   - a clip the server did not answer is sent again by itself (VOICE_WAITS) before he is asked anything, and again when he or the signal comes back
//   - clips stand in a line and leave it only as words, or by his own hand; speaking again does not throw the last one away
//   - one microphone, one owner (`owner`): starting here finishes the recording anywhere else, and leaving the app finishes it too, because iOS takes the
//     microphone away in the background and what was said up to then has to be kept
//
// The native path for the iOS build is @capacitor-community/speech-recognition,
// a pod install and a real build, so it is deferred the way the keyboard
// accessory note in CLAUDE.md is; nothing here depends on it, and the hook is
// the one place that path would be wired in.

export type DictationStatus = "unsupported" | "idle" | "listening" | "transcribing" | "error";

export interface Dictation {
  status: DictationStatus;
  /** What went wrong, in words for the screen, or null. */
  error: string | null;
  supported: boolean;
  start: () => void;
  stop: () => void;
  /** Ends it and throws away what was recorded: nothing is sent and no words come. */
  cancel: () => void;
  /** The server has not answered yet and the clip is being sent again. */
  again: boolean;
  /** The live microphone while recording (null otherwise), for the waveform (2026-10-31). */
  stream: MediaStream | null;
  /** When the recording started (ms), for the timer. */
  startedAt: number | null;
  /** A clip that could not be turned into words is kept for one more try, so a blinked network never costs the sentence. */
  canRetry: boolean;
  retry: () => void;
}

interface ResultAlt { transcript: string }
interface ResultItem { isFinal: boolean; length: number; [i: number]: ResultAlt; 0: ResultAlt }
interface ResultEvent { resultIndex: number; results: { length: number; [i: number]: ResultItem } }
interface ErrorEvent { error: string }
export interface Recognizer {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognizerCtor = new () => Recognizer;

/** The constructor the page offers, or null. Looked up at call time so a test can plant one. */
export function recognizerCtor(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  // NEVER ON AN IPHONE OR IN THE INSTALLED APP (Alfred's order, 2026-10-31: "in-page iOS speech recognition is unreliable and is
  // a settled mistake, do not use it"; the 2026-10-28 research: inside an installed web app it silently stops working). There
  // the voice is recorded and transcribed on the server, or the keyboard's own mic is pointed at; a desktop browser keeps it.
  if (recognizerBarred()) return null;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** An iPhone or iPad, or the app opened from the home screen: the places the page's own recognizer cannot be trusted. */
export function recognizerBarred(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
  const standalone = (navigator as unknown as { standalone?: boolean }).standalone === true
    || (typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
  return ios || standalone;
}

const onAPhone = () => recognizerBarred() || (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches);

/** The error, as the line a person reads: one short Title Case line, as every line the app writes (shortCopy law). */
export function dictationErrorLine(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Allow the Microphone in Settings to Speak";
    case "no-speech":
      return "Nothing Heard, Try Again";
    case "audio-capture":
      return "No Microphone Found";
    case "in-use":
      return "Another App Has the Microphone · Try Again";
    case "network":
      return "Dictation Needs a Connection";
    default:
      return "Dictation Stopped, Try Again";
  }
}

/** The browser's own error name for a refused microphone, as the recognizer's code, so one set of lines serves both paths. */
function micErrorCode(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "not-allowed";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "audio-capture";
  if (name === "NotReadableError" || name === "AbortError" || name === "InvalidStateError") return "in-use";
  return "";
}

/** The waits before a clip the server did not answer is sent again. After the last one he is told, with Try Again; the clip is kept either way. */
export const VOICE_WAITS = [1_500, 4_000, 8_000];
/** How long that may go on with somebody watching. The chat box, where he can go on typing meanwhile, waits longer (`patience`). */
const PATIENCE_MS = 40_000;
const LOOK_AGAIN_MS = 30_000;
/** Words he spoke before he left the page have nobody to ask, so they go on being tried this long. */
const LATE_MS = 10 * 60_000;
/** Who has the microphone, and how to finish it there. */
let owner: { finish: () => void } | null = null;

let lateNo = 0;

export function useDictation({ onText, onLate, lang = "en-US", patience }: {
  /** The words so far: `final` false is the phrase still being said and will be
   *  replaced by the next call; `final` true is a phrase that is done and stays. */
  onText: (text: string, final: boolean) => void;
  /** Words that arrive after the screen was left. Given, leaving stops the recording and lets it be written down, and the words come here (nothing
   *  heard or a failure says nothing). Absent, leaving throws the clip away. */
  onLate?: ((words: string) => void) | undefined;
  lang?: string;
  /** A page he can go on using while his words are written down: it keeps asking a slow server this long, and goes on trying after it has said so. */
  patience?: number;
}): Dictation {
  const session = useOptionalSession();
  const tokenRef = useRef<string | undefined>(session?.access_token);
  tokenRef.current = session?.access_token;
  const [canRecord] = useState(() => backendConfigured && recordingSupported());
  const [supported] = useState(() => canRecord || recognizerCtor() !== null);
  const [status, setStatus] = useState<DictationStatus>(supported ? "idle" : "unsupported");
  const [error, setError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  /** What he said that is not words yet, oldest first. */
  const line = useRef<Blob[]>([]);
  const [again, setAgain] = useState(false);
  const mic = useRef({ finish: () => {} });
  const [canRetry, setCanRetry] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const clip = useRef<Recording | null>(null);
  const starting = useRef(false);
  const attempt = useRef(0); // moved on when he gives up on the microphone prompt, so a grant that comes later opens nothing
  const work = useRef<Promise<void> | null>(null); // the clip is being turned into words: a new recording waits
  const gone = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const onLateRef = useRef(onLate);
  onLateRef.current = onLate;
  const land = useCallback((words: string, final: boolean) => {
    if (!gone.current) onTextRef.current(words, final);
    else if (final) onLateRef.current?.(words);
  }, []);
  const begin = useCallback((job: Promise<void>) => {
    work.current = job;
    void job.finally(() => { if (work.current === job) work.current = null; });
  }, []);

  const fail = useCallback((line: string) => { if (!gone.current) { setError(line); setStatus("error"); } }, []);

  // One clip into words. A server that did not answer is asked again by itself; only then does the failure go up.
  const hear = useCallback(async (clip: Blob, signal: AbortSignal): Promise<string> => {
    const began = Date.now();
    for (let n = 0; ; n++) {
      try { return await transcribeAudio(clip, { token: tokenRef.current, signal }); }
      catch (e) {
        const code = e instanceof TranscribeError ? e.code : "";
        const wait = Date.now() - began < (gone.current ? LATE_MS : patience ?? PATIENCE_MS) ? VOICE_WAITS[n] ?? (gone.current || patience ? VOICE_WAITS.at(-1) : undefined) : undefined;
        if (signal.aborted || wait === undefined || (code !== "TRANSCRIBE_BUSY" && code !== "TRANSCRIBE_AUTH")) throw e;
        if (!gone.current && n > 0) setAgain(true); // one blink is not worth a word
        await new Promise((go) => setTimeout(go, wait));
        if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      }
    }
  }, [patience]);

  // The recording path: every clip in the line, oldest first, its words into the draft. Leaving the screen drops them, unless onLate takes them.
  const send = useCallback(async () => {
    setStatus("transcribing");
    setError(null);
    setCanRetry(false);
    const ctl = new AbortController();
    abort.current = ctl;
    let heard = false;
    try {
      while (line.current.length) {
        const words = await hear(line.current[0]!, ctl.signal);
        if (ctl.signal.aborted) return;
        line.current.shift();
        if (words) { heard = true; land(words, true); }
      }
      if (!heard) { fail(dictationErrorLine("no-speech")); return; }
      setStatus("idle");
    } catch (e) {
      if (gone.current || ctl.signal.aborted) return;
      // The clip stays: a network that blinked or a server that was busy is not a reason to say the sentence again. A
      // missing key or a refused level is, so those are not offered again.
      const more = e instanceof TranscribeError ? e.retryable : true;
      // Turned down for good is that clip alone. One behind it has not been heard yet.
      if (!more) line.current.shift();
      setCanRetry(line.current.length > 0);
      fail(e instanceof TranscribeError ? e.message : dictationErrorLine(""));
    } finally {
      if (abort.current === ctl) abort.current = null;
      if (!gone.current) setAgain(false);
    }
  }, [fail, hear, land]);

  const finishRecording = useCallback(() => {
    const r = clip.current;
    if (!r) return;
    clip.current = null;
    if (owner === mic.current) owner = null;
    setStream(null);
    setStartedAt(null);
    setStatus("transcribing");
    const mine = attempt.current;
    begin((async () => {
      const blob = await r.stop();
      if (gone.current ? !onLateRef.current : mine !== attempt.current) return; // left with nowhere for it to go, or taken back
      if (blob) line.current.push(blob);
      if (!line.current.length) { fail(dictationErrorLine("no-speech")); return; }
      await send();
    })());
  }, [begin, fail, send]);
  mic.current.finish = finishRecording;

  const retry = useCallback(() => {
    // Never over a live recording: it would take the page's state from under it. The clips waiting go with that one when it ends.
    if (!line.current.length || work.current || clip.current || starting.current) return;
    begin(send());
  }, [begin, send]);

  const stop = useCallback(() => {
    if (clip.current) { finishRecording(); return; }
    // The phone is still asking for the microphone: nothing was said yet, so there is nothing to keep, and the prompt may never answer.
    if (starting.current) { attempt.current++; starting.current = false; setStatus("idle"); return; }
    rec.current?.stop();
  }, [finishRecording]);

  const cancel = useCallback(() => {
    attempt.current++;
    starting.current = false;
    clip.current?.cancel();
    clip.current = null;
    if (owner === mic.current) owner = null;
    rec.current?.abort();
    line.current = [];
    abort.current?.abort();
    work.current = null; // what was being asked is let go of: the microphone is his again at once
    setCanRetry(false);
    setAgain(false);
    setStream(null);
    setStartedAt(null);
    setError(null);
    setStatus((s) => (s === "unsupported" ? s : "idle"));
  }, []);

  const startRecorded = useCallback(() => {
    if (clip.current || starting.current || work.current) return;
    if (owner && owner !== mic.current) owner.finish();
    starting.current = true;
    const mine = ++attempt.current;
    setError(null);
    setStatus("listening");
    startRecording({ onAutoStop: finishRecording }).then(
      (r) => {
        if (mine !== attempt.current) { r.cancel(); return; }
        starting.current = false;
        clip.current = r;
        owner = mic.current;
        setStream(r.stream ?? null);
        setStartedAt(Date.now());
      },
      (e: unknown) => { if (mine !== attempt.current) return; starting.current = false; fail(dictationErrorLine(micErrorCode(e))); },
    );
  }, [fail, finishRecording]);

  const start = useCallback(() => {
    if (canRecord) { startRecorded(); return; }
    const Ctor = recognizerCtor();
    if (!Ctor) { setStatus("unsupported"); return; }
    if (rec.current) return;
    let r: Recognizer;
    try { r = new Ctor(); } catch { setError(dictationErrorLine("")); setStatus("error"); return; }
    r.lang = lang;
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const item = e.results[i];
        if (!item) continue;
        const words = (item[0]?.transcript ?? "").trim();
        if (!words) continue;
        if (item.isFinal) land(words, true);
        else interim = interim ? interim + " " + words : words;
      }
      if (interim) land(interim, false);
    };
    r.onerror = (e) => {
      // "aborted" is our own stop, not a failure to report.
      if (e.error === "aborted") return;
      setError(dictationErrorLine(e.error));
      setStatus("error");
    };
    r.onend = () => {
      rec.current = null;
      setStatus((s) => (s === "error" ? s : "idle"));
    };
    rec.current = r;
    setError(null);
    setStatus("listening");
    try { r.start(); } catch { rec.current = null; setError(dictationErrorLine("")); setStatus("error"); }
  }, [lang, canRecord, startRecorded, land]);

  // A new build waits while he is talking or his words are being written down.
  // And while a clip that failed is still waiting on Try Again: it is the only copy of what he said.
  const hearing = status === "listening" || status === "transcribing" || canRetry;
  useEffect(() => {
    if (!hearing) return;
    holdReload("dictation", true);
    return () => holdReload("dictation", false);
  }, [hearing]);

  // He goes to another app while he is talking: what he said so far is finished and kept, and the microphone is let go. On a computer another window is not
  // leaving. And when he is back, or the signal is, a clip still waiting on Try Again goes by itself.
  useEffect(() => {
    if (status !== "listening") return;
    const away = () => { if (document.visibilityState === "hidden" && onAPhone()) finishRecording(); };
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, [status, finishRecording]);
  useEffect(() => {
    if (!canRetry) return;
    const back = () => { if (document.visibilityState !== "hidden") retry(); };
    window.addEventListener("online", back);
    document.addEventListener("visibilitychange", back);
    const look = patience ? setTimeout(back, LOOK_AGAIN_MS) : undefined;
    return () => { clearTimeout(look); window.removeEventListener("online", back); document.removeEventListener("visibilitychange", back); };
  }, [canRetry, retry, patience]);

  // Leaving the screen ends the session; words that have nowhere to land are dropped.
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      attempt.current++;
      starting.current = false;
      if (onLateRef.current) {
        rec.current?.stop();
        finishRecording();
        // One that failed and was waiting on Try Again is the only copy of what he said: it goes on being asked for behind the next page.
        if (!work.current && line.current.length) begin(send());
        const job = work.current, key = `dictation-late-${++lateNo}`;
        if (job) { holdReload(key, true); void job.finally(() => holdReload(key, false)); }
        return;
      }
      rec.current?.abort();
      rec.current = null;
      clip.current?.cancel();
      clip.current = null;
      if (owner === mic.current) owner = null;
      abort.current?.abort();
    };
  }, [begin, finishRecording, send]);

  return { status, error, supported, start, stop, cancel, again, stream, startedAt, canRetry, retry };
}

/** Appends spoken words to a draft held in React state. `held` remembers the
 *  draft as it was before the phrase being said, so each interim replaces the
 *  last rather than piling up; a final phrase lets it go, and the caller
 *  clears it (`held.current = null`) whenever the person types, so a phrase
 *  never lands on a stale base. */
export function spokenInto(held: MutableRefObject<string | null>, cur: string, words: string, final: boolean): string {
  const base = held.current ?? cur;
  held.current = final ? null : base;
  return joinSpoken(base, words);
}

/** "Call Marco" after "Dinner Thursday" reads "Dinner Thursday Call Marco": one space between, none at the start. */
export function joinSpoken(base: string, words: string): string {
  if (!base) return words;
  return /\s$/.test(base) ? base + words : base + " " + words;
}
