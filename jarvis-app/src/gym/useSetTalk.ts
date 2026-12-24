import { useCallback, useEffect, useRef, useState } from "react";
import { useDictation } from "../shared/useDictation";
import { watchQuiet } from "../speech/quiet";
import { speak, stopSpeaking } from "../messages/readAloud";

// TALKING TO THE WORKOUT (24 December 2026). One tap starts it, he stops talking and it stops, and the words go to `onHeard` with
// the moment he finished: the rest is counted from there, however long the words take to come back.
//
// The other way round is `ask`: it says the set back out loud, and only when the voice has finished does the microphone open for a
// few seconds, so it can never hear itself say "save it". A silent answer is thrown away here, unsent. The caller decides what an
// answer means; this file saves nothing.

export type TalkState = "off" | "listening" | "answering" | "writing";
export interface Talk {
  state: TalkState;
  /** The app is reading a set back. */
  speaking: boolean;
  error: string | null;
  canRetry: boolean;
  retry: () => void;
  supported: boolean;
  start: () => void;
  stop: () => void;
  /** Ends listening and the voice, and throws away what was being said. */
  hush: () => void;
  /** Says a line. */
  say: (line: string) => void;
  /** Says a line, then listens for the answer. */
  ask: (line: string) => void;
  /** Loudness, 0 to 1, for the bars on the button. */
  level: number;
}

export function useSetTalk({ onHeard }: { onHeard: (words: string, at: { endedAt: number; answer: boolean }) => void }): Talk {
  const answer = useRef(false);
  const endedAt = useRef(0);
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const heard = useRef(onHeard);
  heard.current = onHeard;
  const mic = useDictation({
    onText: (words, final) => {
      if (final) heard.current(words, { endedAt: endedAt.current || Date.now(), answer: answer.current });
    },
  });
  const live = useRef(mic);
  live.current = mic;

  // He stops, it stops.
  useEffect(() => {
    if (mic.status !== "listening" || !mic.stream) return;
    const done = watchQuiet(mic.stream, (h) => {
      endedAt.current = h.endedAt;
      if (!h.spoke) live.current.cancel(); else live.current.stop();
    }, (v) => setLevel((was) => (Math.abs(was - v) > 0.015 ? v : was)));
    return () => { done(); setLevel(0); };
  }, [mic.status, mic.stream]);

  const quiet = useRef(0);
  const voice = useCallback((line: string, then?: () => void) => {
    const mine = ++quiet.current;
    const end = () => { if (mine !== quiet.current) return; setSpeaking(false); then?.(); };
    if (speak(line, end)) setSpeaking(true);
    // No voice on this phone: the answer is still listened for, and the words are on the screen either way.
    else then?.();
  }, []);
  const hush = useCallback(() => {
    quiet.current++;
    stopSpeaking();
    setSpeaking(false);
    live.current.cancel();
  }, []);
  const start = useCallback(() => {
    quiet.current++;
    stopSpeaking();
    setSpeaking(false);
    answer.current = false;
    endedAt.current = 0;
    live.current.start();
  }, []);
  const stop = useCallback(() => { endedAt.current = Date.now(); live.current.stop(); }, []);
  const say = useCallback((line: string) => voice(line), [voice]);
  const ask = useCallback((line: string) => voice(line, () => {
    if (!live.current.supported) return;
    answer.current = true;
    endedAt.current = 0;
    live.current.start();
  }), [voice]);

  // Leaving the page is the end of the conversation.
  useEffect(() => () => { quiet.current++; stopSpeaking(); }, []);

  const state: TalkState = mic.status === "listening" ? (answer.current ? "answering" : "listening") : mic.status === "transcribing" ? "writing" : "off";
  return { state, speaking, error: mic.error, canRetry: mic.canRetry, retry: mic.retry, supported: mic.supported, start, stop, hush, say, ask, level };
}
