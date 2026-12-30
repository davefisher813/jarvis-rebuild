// IS HE IN THE MIDDLE OF SAYING SOMETHING? (Dave, 26 December 2026: "It was asking me to sign off and approve on adding tasks but I was
// still speaking ... There has to be a way where when I get pop ups it's not disturbing everything.")
//
// A card that asks for a tap was drawn the moment it was ready, under the thread, while he was still dictating the next thing. So the box
// says when he is busy with it, and the conversation holds every card and question until he is not: nothing is drawn, nothing scrolls,
// and what was waiting comes up when he stops.
//
// Busy is: the microphone is open or his words are still being written down, or the box holds words and a key was pressed in the last
// CAPTURE_TYPING_MS. A draft he walked away from does not hold a card for ever, and an empty box holds nothing: the moment he sends,
// what was waiting may come up.
//
// Nothing here is saved and nothing leaves the phone: it is the state of one box on one screen.
import { useEffect, useState } from "react";

export const CAPTURE_TYPING_MS = 12_000;

interface Box { hearing: boolean; words: boolean; at: number }
const boxes = new Map<string, Box>();
const ears = new Set<() => void>();
const tell = () => { for (const f of ears) f(); };

/** The box tells what it is doing: called when the microphone starts or stops and on every change to its words. */
export function noteCapture(key: string | null | undefined, s: { hearing: boolean; words: boolean }): void {
  if (!key) return;
  boxes.set(key, { hearing: s.hearing, words: s.words, at: Date.now() });
  tell();
}

/** The box is gone from the screen. */
export function endCapture(key: string | null | undefined): void {
  if (key && boxes.delete(key)) tell();
}

/** When this box stops being busy, in ms from now; 0 when it is not busy. Infinity while the microphone is open. */
export function captureLeft(key: string | null | undefined, now = Date.now()): number {
  const b = key ? boxes.get(key) : undefined;
  if (!b) return 0;
  if (b.hearing) return Infinity;
  return b.words ? Math.max(0, b.at + CAPTURE_TYPING_MS - now) : 0;
}

export const isCapturing = (key: string | null | undefined, now = Date.now()): boolean => captureLeft(key, now) > 0;

/** True while he is talking or typing in this box. Turns false by itself once he has stopped. A key that changes nothing here redraws
 *  nothing: the screen that asks is drawn again only when the answer flips. */
export function useCapturing(key: string | null | undefined): boolean {
  const [on, setOn] = useState(() => isCapturing(key));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      const left = captureLeft(key);
      if (left > 0 && left !== Infinity) timer = setTimeout(look, left + 20);
      setOn(left > 0);
    };
    ears.add(look);
    look();
    return () => { ears.delete(look); clearTimeout(timer); };
  }, [key]);
  return on;
}

/** For tests. */
export function forgetCapture(): void { boxes.clear(); tell(); }
