// THE SPEECH BOX, THE SHARED HALF (the Logging Standard, speech box path b; Dave, 2026-10-16 and the order of 2026-10-27).
//
// The app records audio and the server turns it into words. Browser speech recognition inside the installed iOS app is not
// dependable, so it is not the build: a recording is. One header on POST /api/ai (no new route file, the function budget law) marks
// the call, and the body is the audio itself. What comes back is TEXT, and text is all it ever is: the words land in an editable
// draft and the person's own tap files them. Nothing on this path saves, sends or logs anything.
//
// This file is read by both sides (api/_transcribe.ts and the app), so it holds only constants and words.

export const TRANSCRIBE_HEADER = "x-jarvis-transcribe";
/** The header's value that asks for a live session instead of sending a recording (api/_transcribe.ts, liveRequest). */
export const TRANSCRIBE_LIVE = "live";
/** The one live protocol the app speaks. A server that names another is not spoken to, and the recording alone writes the words. */
export const LIVE_ENGINE = "openai-realtime";
/** Samples a second the live engine is sent. */
export const LIVE_RATE = 24_000;
/** What the server hands the phone for one live session. The secret is good for a minute and for transcription only. */
export interface LiveGrant { engine: string; url: string; secret: string; model: string; rate: number; expiresAt: number; session: unknown }

/** Longest recording, in seconds. The recorder stops itself here; the server's byte cap is the second fence. */
export const MAX_RECORD_SECONDS = 300;
/** The server refuses more audio than this (bytes). The longest clip at 64 kbps is 2.4 MB, twice what the recorder asks for. */
export const MAX_AUDIO_BYTES = 3_000_000;
/** What the recorder asks for: plenty for a voice, and small enough that a long clip goes up on a weak signal. */
export const AUDIO_BITS_PER_SECOND = 32_000;

/** How long a clip may run at the rate the phone actually records, so one that ignores the rate asked for still fits under the byte cap. */
export function clipSeconds(bitsPerSecond: number | undefined, most = MAX_RECORD_SECONDS): number {
  return bitsPerSecond && bitsPerSecond > 0 ? Math.min(most, Math.floor((MAX_AUDIO_BYTES * 8 * 0.95) / bitsPerSecond)) : most;
}

/** How long the words may take, by the size of the clip: 45 s, and a second more for every 20 KB (a weak signal's pace). */
export function transcribeWaitMs(bytes: number): number {
  return 45_000 + Math.ceil(Math.max(0, bytes) / 20);
}

export type TranscribeCode =
  | "TRANSCRIBE_NOT_CONFIGURED"
  | "TRANSCRIBE_TOO_LARGE"
  | "TRANSCRIBE_BAD_AUDIO"
  | "TRANSCRIBE_BUSY"
  | "TRANSCRIBE_REJECTED"
  | "TRANSCRIBE_RATE"
  | "TRANSCRIBE_OFF"
  | "TRANSCRIBE_AUTH";

/** The audio types the server will take, by the type the recorder reports (parameters such as codecs are ignored). */
export const AUDIO_TYPES: Readonly<Record<string, string>> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "m4a",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

/** "audio/webm;codecs=opus" -> "audio/webm". */
export function baseType(contentType: string | null | undefined): string {
  return (contentType ?? "").split(";")[0]!.trim().toLowerCase();
}

/** The file extension for a type the server accepts, or null. */
export function audioExtension(contentType: string | null | undefined): string | null {
  return AUDIO_TYPES[baseType(contentType)] ?? null;
}

// The line a person reads when the recording path fails: cause, then what to do, two short Title Case fragments (shortCopy law).
const LINES: Record<TranscribeCode, string> = {
  TRANSCRIBE_NOT_CONFIGURED: "Voice Isn't Set Up Yet · Use the Keyboard Mic",
  TRANSCRIBE_TOO_LARGE: "That Was Too Long · Try a Shorter Clip",
  TRANSCRIBE_BAD_AUDIO: "That Didn't Record · Try Again",
  TRANSCRIBE_BUSY: "Voice Is Busy · Try Again",
  TRANSCRIBE_REJECTED: "Voice Couldn't Read That · Use the Keyboard Mic",
  TRANSCRIBE_RATE: "Too Many Recordings · Try Again Shortly",
  TRANSCRIBE_OFF: "AI Is Off · Use the Keyboard Mic",
  TRANSCRIBE_AUTH: "Sign In Again · Then Try Voice",
};

export function transcribeLine(code: string): string {
  return (LINES as Record<string, string>)[code] ?? "Voice Stopped · Try Again";
}

/** Would a second try, a moment later, plausibly work? Only then is a retry offered. */
export function transcribeRetryable(code: string): boolean {
  // A sign-in the server could not check (it was not answering, or the sign-in was being renewed) reads as AUTH, and the clip must not go with it.
  // A code this build does not know reads "Voice Stopped · Try Again": the line promises a second try, so the recording is kept for one
  // (26 December 2026). Only the four that a second try cannot change give the recording up.
  return code !== "TRANSCRIBE_NOT_CONFIGURED" && code !== "TRANSCRIBE_TOO_LARGE" && code !== "TRANSCRIBE_REJECTED" && code !== "TRANSCRIBE_OFF";
}
