import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { useOptionalSession } from "../auth/AuthProvider";
import { backendConfigured } from "../data/store";
import { haptics } from "./haptics";
import { PREROLL_MS, TOUCH_HOLD_MS, beginTake, holdMic, micSupported, type Take } from "../speech/mic";
import { keepMicReady, micWasUsed } from "../speech/micReady";
import { dropClip, keepClip, keptClips } from "../speech/kept";
import { liveGrant, openLive, type Live } from "../speech/live";
import { afterSplit, hear as hearPause, pauseStart, type PauseState } from "../speech/pause";
import { KEPT_RATE, levelOf, wavOf } from "../speech/pcm";
import { tidySpoken } from "../speech/tidy";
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
  /** The finger is on the mic and has not lifted yet: the microphone is opened now, so the tap that follows loses nothing. Safe to call for a
   *  touch that never becomes a tap. Does nothing for a caller that did not ask for `live`. */
  ready: () => void;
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
  const given = (e as { name?: unknown } | null | undefined)?.name;
  const name = typeof given === "string" ? given : "";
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
/** While he talks, what he has said so far is written to the phone this often (ms), so the app closing costs at most this much. */
const CHECKPOINT_MS = 5_000;
/** A voice already there in every one of the first readings (this many, at this level, 0 to 1) is a word that began before the microphone opened. */
const CLIP_BLOCKS = 5, CLIP_N = KEPT_RATE / 50, CLIP_LEVEL = 0.03;
/** A reading under this (0 to 1, about -44 dB) is the room and not a voice, however quietly he speaks. */
const ROOM_ONLY = 0.006;
/** A part being written down while he talked is given this long (ms) to land once he stops, before it is asked for afresh. */
const QUIET_GRACE_MS = 2_500;
/** No part goes up larger than this many samples: 60 s is a 1.9 MB file, and the server takes 3 MB. */
const PART_MOST = 60 * KEPT_RATE;
/** Who has the microphone, and how to finish it there. */
let owner: { finish: () => void } | null = null;
/** Recordings found on the phone that a box is already writing down: a second box for the same draft leaves them to it. */
const inHand = new Set<string>();

let lateNo = 0;
let takeNo = 0;
/** A preview that went down before it showed one word is not asked for again for this long (ms): every ask is a count against his hour of
 *  AI calls, and a vendor that will not open a session now will not open one a tap later. The recording writes the words all the same. */
const LIVE_REST_MS = 10 * 60_000;
let noLiveUntil = 0;
/** Tests only. */
export function forgetLiveRest(): void { noLiveUntil = 0; }

/** One stretch of what he said that is not words yet. */
interface Part {
  clip: Blob;
  /** Where it is kept on the phone until it is words (speech/kept.ts), once it is there. */
  kept: string | null;
  /** Its place in the live preview, or -1 for a part that has none. */
  live: number;
}

export function useDictation({ onText, onLate, lang = "en-US", patience, live = false, keep = null, warm = false, onClipped }: {
  /** The words so far: `final` false is the phrase still being said and will be
   *  replaced by the next call; `final` true is a phrase that is done and stays. `raw` is a final phrase as the transcriber wrote it, before
   *  the tidy rules (speech/tidy.ts); it is given only where they changed something. */
  onText: (text: string, final: boolean, raw?: string) => void;
  /** Words that arrive after the screen was left. Given, leaving stops the recording and lets it be written down, and the words come here (nothing
   *  heard or a failure says nothing). Absent, leaving throws the clip away. */
  onLate?: ((words: string) => void) | undefined;
  lang?: string;
  /** A page he can go on using while his words are written down: it keeps asking a slow server this long, and goes on trying after it has said so. */
  patience?: number;
  /** DICTATION, not a command (26 December 2026). The half second before the tap is taken along, the words come onto the screen while he talks, a
   *  long recording is written down in parts as he goes, the words are tidied by rule, and only a long quiet ends it without him. Off, a caller
   *  gets exactly one clip and its words once, as before: the workout's voice is that, and is not changed here. */
  live?: boolean;
  /** The draft the words are for (a chat box's key). Given, every recording is written to the phone until its words are in that draft, and one
   *  found there on opening is written down. */
  keep?: string | null;
  /** This box is on the screen now. Where the person has turned Keep the Mic Ready on (speech/micReady.ts), the microphone is open while it is. */
  warm?: boolean;
  /** A recording began on a microphone that was only just opened, and a voice was already there: the start of a word was very likely missed. */
  onClipped?: (() => void) | undefined;
}): Dictation {
  const session = useOptionalSession();
  const tokenRef = useRef<string | undefined>(session?.access_token);
  tokenRef.current = session?.access_token;
  const who = (session as { user?: { id?: string } } | null | undefined)?.user?.id ?? null;
  const whoRef = useRef(who);
  whoRef.current = who;
  const keepRef = useRef(keep);
  keepRef.current = keep;
  const [canRecord] = useState(() => backendConfigured && micSupported());
  const [supported] = useState(() => canRecord || recognizerCtor() !== null);
  const [status, setStatus] = useState<DictationStatus>(supported ? "idle" : "unsupported");
  const [error, setError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  /** What he said that is not words yet, oldest first. */
  const line = useRef<Part[]>([]);
  const [again, setAgain] = useState(false);
  const mic = useRef({ finish: () => {} });
  const [canRetry, setCanRetry] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const take = useRef<Take | null>(null);
  const starting = useRef(false);
  const attempt = useRef(0); // moved on when he gives up on the microphone prompt, so a grant that comes later opens nothing
  const work = useRef<Promise<void> | null>(null); // the clip is being turned into words: a new recording waits
  const quiet = useRef<Promise<void> | null>(null); // a part is being written down while he talks, or one found on the phone is
  const gone = useRef(false);
  const abort = useRef<AbortController | null>(null);
  /** The touch that came before the tap, holding the microphone open (see `ready`). */
  const touch = useRef<{ release: () => void; timer: ReturnType<typeof setTimeout>; at: number } | null>(null);
  /** The recording under way: where its next part begins, the room's level, the live preview. */
  const run = useRef<{ id: string; from: number; part: number; pause: PauseState; /** Where each reading of this part began, in samples. */ marks: number[]; n: number; live: Live | null; tail: string | null; savedAt: number; /** Began on a microphone opened for it, with nothing in hand. */ cold: boolean } | null>(null);
  /** Words have come from this recording (a part written down while he talked counts). */
  const heardAny = useRef(false);
  const quietStop = useRef<AbortController | null>(null);
  /** The live preview's words by part, and the parts whose real words are in. */
  const preview = useRef<{ words: Map<number, string>; done: Set<number>; landed: Set<number>; shown: boolean }>({ words: new Map(), done: new Set(), landed: new Set(), shown: false });
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const onLateRef = useRef(onLate);
  onLateRef.current = onLate;
  const onClippedRef = useRef(onClipped);
  onClippedRef.current = onClipped;
  const land = useCallback((words: string, final: boolean, raw?: string) => {
    if (!gone.current) { if (raw === undefined) onTextRef.current(words, final); else onTextRef.current(words, final, raw); }
    else if (final) onLateRef.current?.(words);
  }, []);
  const begin = useCallback((job: Promise<void>) => {
    work.current = job;
    void job.finally(() => { if (work.current === job) work.current = null; });
  }, []);

  const fail = useCallback((line: string) => { if (!gone.current) { setError(line); setStatus("error"); } }, []);

  /** The preview as it stands: every part whose real words are not in yet, in order. */
  const previewNow = useCallback((): string => {
    const p = preview.current;
    return [...p.words.keys()].sort((a, b) => a - b).filter((k) => !p.landed.has(k)).map((k) => p.words.get(k) ?? "").filter(Boolean).join(" ");
  }, []);
  const showPreview = useCallback(() => {
    if (gone.current) return;
    const words = tidySpoken(previewNow());
    if (!words && !preview.current.shown) return;
    preview.current.shown = words !== "";
    onTextRef.current(words, false);
  }, [previewNow]);
  /** A part's real words are in (or it is given up): they stay, and what is still only heard live follows them. */
  const settle = useCallback((part: Part, words: string) => {
    preview.current.landed.add(part.live);
    const said = live ? tidySpoken(words) : words;
    if (said) land(said, true, said === words ? undefined : words);
    else if (preview.current.shown) { preview.current.shown = false; if (!gone.current) onTextRef.current("", true); }
    dropClip(part.kept);
    if (part.kept) inHand.delete(part.kept);
    if (said) preview.current.shown = false;
    if (previewNow()) showPreview();
  }, [land, live, previewNow, showPreview]);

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

  /** A recording the server turned down for good. If the live preview heard all of it, those words are his words: they stay. */
  const givenUp = useCallback((part: Part): boolean => {
    const p = preview.current;
    const heardLive = part.live >= 0 && p.done.has(part.live) ? p.words.get(part.live) ?? "" : "";
    settle(part, heardLive);
    return heardLive !== "";
  }, [settle]);

  // WHILE HE TALKS, and for a recording found on the phone: the parts in the line are written down one at a time, asked once each, and nothing is
  // said if one does not go. It stays in the line (and on the phone) for the end of the recording, or the next look, to ask again.
  const trickle = useCallback((): Promise<void> => {
    if (quiet.current) return quiet.current;
    const ctl = new AbortController();
    quietStop.current = ctl;
    const job = (async () => {
      try {
        while (line.current.length && !work.current && !ctl.signal.aborted) {
          const part = line.current[0]!;
          const words = await transcribeAudio(part.clip, { token: tokenRef.current, signal: ctl.signal });
          if (ctl.signal.aborted || line.current[0] !== part) return;
          line.current.shift();
          if (words) heardAny.current = true;
          settle(part, words);
        }
      } catch (e) {
        const part = line.current[0];
        if (part && e instanceof TranscribeError && !e.retryable && !ctl.signal.aborted) { line.current.shift(); givenUp(part); }
      }
    })();
    quiet.current = job;
    void job.finally(() => { if (quiet.current === job) { quiet.current = null; quietStop.current = null; } });
    return job;
  }, [givenUp, settle]);

  // The recording path: every clip in the line, oldest first, its words into the draft. Leaving the screen drops them, unless onLate takes them.
  const send = useCallback(async () => {
    setStatus("transcribing");
    setError(null);
    setCanRetry(false);
    // A part already on its way is given a moment to land, so it is not asked for twice; one that hangs is let go of and asked for here.
    if (quiet.current) { await Promise.race([quiet.current, new Promise((go) => setTimeout(go, QUIET_GRACE_MS))]); quietStop.current?.abort(); await quiet.current; }
    const ctl = new AbortController();
    abort.current = ctl;
    let heard = heardAny.current;
    try {
      while (line.current.length) {
        const part = line.current[0]!;
        const words = await hear(part.clip, ctl.signal);
        if (ctl.signal.aborted) return;
        line.current.shift();
        if (words) heard = true;
        settle(part, words);
      }
      if (!heard) { fail(dictationErrorLine("no-speech")); return; }
      setStatus("idle");
    } catch (e) {
      if (gone.current || ctl.signal.aborted) return;
      // The clip stays: a network that blinked or a server that was busy is not a reason to say the sentence again. A
      // missing key or a refused level is, so those are not offered again.
      const more = e instanceof TranscribeError ? e.retryable : true;
      // Turned down for good is that clip alone. One behind it has not been heard yet. Words the live preview heard whole are kept.
      if (!more) { const part = line.current.shift(); if (part && givenUp(part) && !line.current.length) { setStatus("idle"); return; } }
      setCanRetry(line.current.length > 0);
      fail(e instanceof TranscribeError ? e.message : dictationErrorLine(""));
    } finally {
      if (abort.current === ctl) abort.current = null;
      if (!gone.current) setAgain(false);
    }
  }, [fail, givenUp, hear, settle]);

  /** A stretch of the recording becomes a part: in the line, and on the phone until it is words. */
  const queue = useCallback((clip: Blob, r: NonNullable<typeof run.current>, livePart: number): Part => {
    const part: Part = { clip, kept: null, live: livePart };
    line.current.push(part);
    const tail = r.tail;
    r.tail = null;
    void keepClip(whoRef.current, keepRef.current, r.id, r.part++, clip).then((id) => {
      // The words may already be in: then it is not kept a moment longer.
      if (!id) return;
      if (line.current.includes(part)) { part.kept = id; inHand.add(id); } else dropClip(id);
    }).finally(() => dropClip(tail)); // what was saved of it while he talked is the same sound: it goes once the whole part is down
    return part;
  }, []);

  const finishRecording = useCallback(() => {
    const t = take.current, r = run.current;
    if (!t || !r) return;
    take.current = null;
    run.current = null;
    if (owner === mic.current) owner = null;
    setStream(null);
    setStartedAt(null);
    setStatus("transcribing");
    const mine = attempt.current;
    begin((async () => {
      r.live?.finish();
      const { pcm, clip } = await t.stop(r.from);
      if (gone.current ? !onLateRef.current : mine !== attempt.current) { r.live?.close(); dropClip(r.tail); return; } // left with nowhere for it to go, or taken back
      // A caller that wants one clip and its words once (the workout's voice) is sent the phone's own recording, as it always was. Dictation is
      // sent the samples, because only they hold the half second before the tap; the phone's recording is its second copy.
      // The end of a long recording that is nothing but the room (he stopped talking, then tapped, or walked off) is not sent: a transcriber
      // handed silence can answer with words nobody said. Only ever a part AFTER one that went up, and only when no reading in it rose above
      // the faintest level: a first or only recording always goes, whatever is in it.
      const onlyRoom = r.part > 0 && r.pause.levels.length > 0 && r.pause.levels.every((l) => l < ROOM_ONLY);
      if (onlyRoom) dropClip(r.tail);
      else if (clip && (!live || !pcm)) queue(clip, r, live && r.part === 0 ? 0 : -1);
      else if (pcm) for (let at = 0; at < pcm.length; at += PART_MOST) queue(wavOf(pcm.subarray(at, at + PART_MOST)), r, at === 0 ? r.part : -1);
      else dropClip(r.tail);
      if (!line.current.length) { r.live?.close(); if (!heardAny.current) { fail(dictationErrorLine("no-speech")); return; } setStatus("idle"); return; }
      await send();
      r.live?.close();
    })());
  }, [begin, fail, queue, send]);
  mic.current.finish = finishRecording;

  const retry = useCallback(() => {
    // Never over a live recording: it would take the page's state from under it. The clips waiting go with that one when it ends.
    if (!line.current.length || work.current || take.current || starting.current) return;
    begin(send());
  }, [begin, send]);

  const untouch = useCallback(() => {
    const t = touch.current;
    if (!t) return;
    touch.current = null;
    clearTimeout(t.timer);
    t.release();
  }, []);

  const stop = useCallback(() => {
    if (take.current) { finishRecording(); return; }
    // The phone is still asking for the microphone: nothing was said yet, so there is nothing to keep, and the prompt may never answer.
    if (starting.current) { attempt.current++; starting.current = false; untouch(); setStatus("idle"); return; }
    rec.current?.stop();
  }, [finishRecording, untouch]);

  const cancel = useCallback(() => {
    attempt.current++;
    starting.current = false;
    untouch();
    take.current?.cancel();
    take.current = null;
    run.current?.live?.close();
    dropClip(run.current?.tail);
    run.current = null;
    if (owner === mic.current) owner = null;
    rec.current?.abort();
    // Thrown away is thrown away: what was kept of it on the phone goes too, and what was only heard live leaves the draft.
    for (const part of line.current) { dropClip(part.kept); if (part.kept) inHand.delete(part.kept); }
    line.current = [];
    if (preview.current.shown && !gone.current) onTextRef.current("", true);
    preview.current = { words: new Map(), done: new Set(), landed: new Set(), shown: false };
    abort.current?.abort();
    quietStop.current?.abort();
    work.current = null; // what was being asked is let go of: the microphone is his again at once
    setCanRetry(false);
    setAgain(false);
    setStream(null);
    setStartedAt(null);
    setError(null);
    setStatus((s) => (s === "unsupported" ? s : "idle"));
  }, [untouch]);

  // Every block of samples as it is heard: up to the live preview, into the measure of the room, and, now and then, onto the phone.
  const onBlock = useCallback((block: Int16Array) => {
    const r = run.current;
    if (!r) return;
    r.live?.push(block);
    r.marks.push(r.n);
    r.n += block.length;

    const heardNow = hearPause(r.pause, levelOf(block));
    const t = take.current;
    if (!t) return; // the half second in hand, handed over before the recording is in place
    // The first tenth of a second on a microphone that had not been open long: a voice already at full strength in all of it began before it
    // could be heard.
    if (r.cold && t.count() >= CLIP_BLOCKS * CLIP_N) {
      r.cold = false;
      const first = t.slice(0, CLIP_BLOCKS * CLIP_N);
      let loud = true;
      for (let i = 0; i < CLIP_BLOCKS; i++) if (levelOf(first, i * CLIP_N, (i + 1) * CLIP_N) < CLIP_LEVEL) loud = false;
      if (loud) onClippedRef.current?.();
    }
    if (heardNow.splitAt !== null) {
      const to = r.marks[heardNow.splitAt] ?? r.n;
      const pcm = t.slice(r.from, to);
      afterSplit(r.pause, heardNow.splitAt);
      r.savedAt = Date.now(); // the part is on the phone whole: the next look at what is unsaved is a while off
      r.marks = r.marks.slice(heardNow.splitAt);
      r.from = to;
      if (pcm.length) { queue(wavOf(pcm), r, r.part); r.live?.commit(); void trickle(); }
    } else if (keepRef.current && whoRef.current && Date.now() - r.savedAt >= CHECKPOINT_MS) {
      r.savedAt = Date.now();
      void keepClip(whoRef.current, keepRef.current, r.id, "tail", wavOf(t.slice(r.from))).then((id) => { if (run.current === r) r.tail = id; else if (id && id !== r.tail) dropClip(id); });
    }
    if (heardNow.ended) finishRecording();
  }, [finishRecording, queue, trickle]);

  const startRecorded = useCallback(() => {
    if (take.current || starting.current || work.current) return;
    if (owner && owner !== mic.current) owner.finish();
    starting.current = true;
    const mine = ++attempt.current;
    setError(null);
    setStatus("listening");
    preview.current = { words: new Map(), done: new Set(), landed: new Set(), shown: false };
    heardAny.current = false;
    const r: NonNullable<typeof run.current> = { id: `${Date.now().toString(36)}-${++takeNo}`, from: 0, part: 0, pause: pauseStart(), marks: [], n: 0, live: null, tail: null, savedAt: Date.now(), cold: false };
    if (live) {
      // The preview is asked for at once and waited for by nothing: the samples queue from the first one and go up when it is there.
      if (Date.now() >= noLiveUntil) r.live = openLive(liveGrant(tokenRef.current), {
        words: (part, text, done) => { const p = preview.current; if (p.landed.has(part)) return; p.words.set(part, text); if (done) p.done.add(part); showPreview(); },
        // The recording writes the words by itself. A preview that never said a word is left alone for a while.
        down: () => { if (preview.current.words.size === 0) noLiveUntil = Date.now() + LIVE_REST_MS; },
      });
      run.current = r;
    }
    const since = touch.current?.at;
    beginTake({ preroll: live, ...(live ? { onBlock } : {}), ...(since === undefined ? {} : { since }), onAutoStop: () => mic.current.finish(), wanted: () => mine === attempt.current }).then(
      (t) => {
        untouch();
        if (mine !== attempt.current) { t.cancel(); r.live?.close(); if (run.current === r) run.current = null; return; }
        starting.current = false;
        take.current = t;
        r.cold = live && t.prerollMs < PREROLL_MS;
        run.current = r;
        // The microphone is open and his words are being kept: the phone says so under his finger, where it can (shared/haptics.ts).
        if (live) haptics.confirm();
        owner = mic.current;
        micWasUsed();
        setStream(t.stream ?? null);
        setStartedAt(Date.now());
      },
      (e: unknown) => { untouch(); r.live?.close(); if (run.current === r) run.current = null; if (mine !== attempt.current) return; starting.current = false; fail(dictationErrorLine(micErrorCode(e))); },
    );
  }, [fail, live, onBlock, showPreview, untouch]);

  // THE FIRST TOUCH (26 December 2026). The finger coming down on the mic is the earliest the app can know he is about to talk, and it is about a
  // tenth of a second before the tap is a tap. The microphone is opened then, and what it hears is in hand when the tap comes. A touch that slides
  // off and is never a tap lets it go again, and nothing it heard was kept.
  const ready = useCallback(() => {
    if (!canRecord || !live || take.current || starting.current || work.current || touch.current) return;
    const release = holdMic();
    touch.current = { release, at: performance.now(), timer: setTimeout(() => { const t = touch.current; touch.current = null; t?.release(); }, TOUCH_HOLD_MS) };
  }, [canRecord, live]);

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
      setStartedAt(null);
      setStatus((s) => (s === "error" ? s : "idle"));
    };
    rec.current = r;
    setError(null);
    setStatus("listening");
    try { r.start(); setStartedAt(Date.now()); } catch { rec.current = null; setError(dictationErrorLine("")); setStatus("error"); }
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

  // Their own switch, and only theirs: off, this does nothing at all.
  useEffect(() => (warm && live && canRecord && who ? keepMicReady(who) : undefined), [warm, live, canRecord, who]);

  // WHAT WAS STILL ON THE PHONE (26 December 2026). A recording whose words never came (the app was closed, a new build loaded, the server was
  // down) is found when its draft is opened again and written down quietly: no state on the screen, no notice if it does not go, and it stays on
  // the phone for the next look. The signal coming back, and the app coming back to the front, are the next looks.
  useEffect(() => {
    if (!canRecord || !keep || !who) return;
    let over = false;
    const look = () => {
      if (over || take.current || work.current || document.visibilityState === "hidden") return;
      void keptClips(who, keep).then((rows) => {
        if (over || take.current || work.current) return;
        for (const row of rows) {
          if (inHand.has(row.id)) continue;
          inHand.add(row.id);
          line.current.push({ clip: new Blob([row.bytes], { type: row.type }), kept: row.id, live: -1 });
        }
        if (line.current.length) void trickle();
      });
    };
    look();
    window.addEventListener("online", look);
    document.addEventListener("visibilitychange", look);
    return () => { over = true; window.removeEventListener("online", look); document.removeEventListener("visibilitychange", look); };
  }, [canRecord, keep, who, trickle]);

  // Leaving the screen ends the session; words that have nowhere to land are dropped.
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      attempt.current++;
      starting.current = false;
      untouch();
      if (onLateRef.current) {
        rec.current?.stop();
        finishRecording();
        // One that failed and was waiting on Try Again is the only copy of what he said: it goes on being asked for behind the next page.
        if (!work.current && line.current.length) begin(send());
        const job = work.current, key = `dictation-late-${++lateNo}`;
        if (job) { holdReload(key, true); void job.finally(() => { holdReload(key, false); for (const part of line.current) if (part.kept) inHand.delete(part.kept); }); }
        else for (const part of line.current) if (part.kept) inHand.delete(part.kept);
        return;
      }
      rec.current?.abort();
      rec.current = null;
      take.current?.cancel();
      take.current = null;
      run.current?.live?.close();
      dropClip(run.current?.tail);
      run.current = null;
      if (owner === mic.current) owner = null;
      abort.current?.abort();
      quietStop.current?.abort();
      for (const part of line.current) if (part.kept) inHand.delete(part.kept);
    };
  }, [begin, finishRecording, send, untouch]);

  return { status, error, supported, start, stop, cancel, again, stream, startedAt, canRetry, retry, ready };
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
  if (!words) return base;
  return /\s$/.test(base) ? base + words : base + " " + words;
}
