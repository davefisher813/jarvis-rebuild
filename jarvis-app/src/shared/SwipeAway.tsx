import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { useSwipe } from "./useSwipe";
import { useRowMenu } from "./useRowMenu";
import { isAway, putAway, saidAway, useAway } from "./noticeAway";

// EVERY BANNER, NOTICE AND ALERT WEARS THIS (Dave, 22 December 2026; the rule and its edges are in shared/noticeAway.ts). It IS the notice's
// own element, so a notice looks exactly as it did: swipe it either way and it leaves with the finger. Held, or right-clicked, it offers
// Dismiss as a menu; by keyboard or screen reader the same Dismiss is a button that shows when it is reached. However it goes, Undo brings
// it back: the app's own toast, for as long as any Undo stands.
const TRAVEL = 160;
const LEAVE_MS = 160;

export default function SwipeAway({ id, sign = "", label, onAway, onBack, className = "", children, ...rest }: {
  /** The notice, steady between renders ("conn:" and the incident). */
  id: string;
  /** Its condition. A different one is news, and the notice returns. */
  sign?: string;
  /** What it is, in its own words: the held menu's title. The button is Dismiss, inside the notice it dismisses. */
  label: string;
  /** Instead of the session store, for a notice whose own store already knows (a toast). */
  onAway?: () => void;
  /** With `onAway`: sets its own store back as it was. Left out for what is over by itself (a toast, a word about the box), which has no Undo. */
  onBack?: () => void;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "id" | "children">) {
  useAway();
  const [leaving, setLeaving] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = (side: number) => {
    if (leaving) return;
    setLeaving(side);
    timer.current = setTimeout(() => { setLeaving(0); if (!onAway) saidAway(putAway(id, sign)); else { onAway(); if (onBack) saidAway(onBack); } }, LEAVE_MS);
  };
  const menu = useRowMenu({ title: label, actions: [{ label: "Dismiss", onPick: () => go(-1) }] });
  const swipe = useSwipe({ revealW: TRAVEL, onLeftCommit: () => go(-1), rightW: TRAVEL, onRightCommit: () => go(1), onLongPress: menu.onLongPress });
  const { handlers, sheet } = menu.bind(swipe);
  if (!onAway && isAway(id, sign)) return null;
  const style = leaving ? { transform: `translateX(${leaving * 110}%)`, opacity: 0 } : swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined;
  return (
    <>
      <div {...rest} {...handlers} className={(className + " swipe-away" + (swipe.dragging ? " dragging" : "")).trim()} data-notice={id} style={style}>
        {children}
        <button type="button" className="swipe-away-key" onClick={(e) => { e.stopPropagation(); go(-1); }}>Dismiss</button>
      </div>
      {sheet}
    </>
  );
}
