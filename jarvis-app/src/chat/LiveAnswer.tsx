// THE ANSWER AS IT IS WRITTEN (line 19 of his list of 26 December 2026: answers appear word by word).
//
// The proxy sends the model's words as they are written (api/_aiStream.ts) and the turn hands them on (chat/tools/turn.ts `writing`).
// What reaches THIS file has already been judged: ChatFlow passes every telling through turnWords.wordsSoFar, so the text held here is
// only whole sentences that the claim filter let through. Nothing in this file decides what may be shown; it only holds it and draws it.
//
// It is not a message. Nothing here is saved, sent to the model or given a menu: when the turn ends, ChatFlow takes the text away in
// the same breath as it draws the saved message, which is exactly what a turn that did not stream would have saved. It is drawn with
// the saved message's own classes and its own text component, so the swap moves nothing.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import MessageText from "./MessageText";
import { motionReduced } from "../shared/screenEntrance";
import { livePaced } from "./livePace";

/** The judged words of the answer being written. `hear` replaces them (they only grow, except when a step's words are taken back);
 *  `take` hands them over and clears them, for the moment the saved message is drawn or the turn is stopped. */
export function useLiveAnswer() {
  const [text, setText] = useState("");
  const now = useRef("");
  const hear = useCallback((t: string) => {
    if (t === now.current) return;
    now.current = t;
    setText(t);
  }, []);
  const take = useCallback(() => {
    const t = now.current;
    if (t) { now.current = ""; setText(""); }
    return t;
  }, []);
  return useMemo(() => ({ text, hear, take }), [text, hear, take]);
}

// WORD BY WORD. A sentence is released whole (it could not be judged before it was whole), and then its words are let onto the page one
// after another, a frame apart, faster when more are waiting: never more than about a third of a second behind what was released. This
// only ever paces words that are already allowed on the screen. Under Reduce Motion, his phone's or the app's own, there is no pacing:
// each sentence is simply there.
function usePaced(text: string): string {
  const [shown, setShown] = useState("");
  const still = !livePaced() || typeof requestAnimationFrame === "undefined" || motionReduced();
  // Words taken back (a step that went on to look something up, a try that died) go at once. The first word is there at once too,
  // so the working line it replaces never leaves an empty frame behind it.
  const from = text.startsWith(shown) ? shown : "";
  const at = still ? text : from || text.slice(0, wholeMark(text, /^\s*\S+/.exec(text)?.[0].length ?? text.length));
  useEffect(() => {
    if (at === text) { if (shown !== at) setShown(at); return; }
    const frame = requestAnimationFrame(() => {
      const left = text.slice(at.length);
      const words = left.match(/\s*\S+/g) ?? [left];
      const more = words.slice(0, Math.max(1, Math.ceil(words.length / 20))).join("");
      setShown(text.slice(0, wholeMark(text, at.length + more.length)));
    });
    return () => cancelAnimationFrame(frame);
  }, [text, at, shown]);
  return at;
}

/** A cut that never lands inside a pair of bold marks: he would read the stars for a frame, and then not. */
function wholeMark(text: string, n: number): number {
  if ((text.slice(0, n).match(/\*\*/g)?.length ?? 0) % 2 === 0) return n;
  const close = text.indexOf("**", n);
  return close < 0 ? text.length : close + 2;
}

/**
 * The line itself. `foot` is the conversation's own "he is at the foot of the page" (ChatFlow `atFoot`): while it is true the page
 * follows the words down, as it follows anything that grows under him, and a thread he has scrolled up in is never moved. An answer
 * that outgrows most of the page stops being followed, so its first line stays where he is reading (the rule a saved long answer
 * already keeps: it starts at its first line, not its last).
 */
export function LiveAnswer({ text, foot }: { text: string; foot?: MutableRefObject<boolean> }) {
  const shown = usePaced(text);
  const row = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = row.current;
    const page = el?.closest<HTMLElement>(".app-scroll");
    if (foot?.current && el && page && page.clientHeight > 0 && el.offsetHeight > page.clientHeight * 0.7) foot.current = false;
  }, [shown, foot]);
  if (!shown) return null;
  return (
    <div ref={row} className="chat-row chat-row-jarvis" aria-busy="true">
      <div className="chat-bubble chat-jarvis"><div className="chat-text"><MessageText text={shown} marks /></div></div>
    </div>
  );
}
