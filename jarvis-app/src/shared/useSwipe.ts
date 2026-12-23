import { useEffect, useRef, useState } from "react";
import { noteSwiped } from "./swipeTeach";

// THE swipe controller (editing coverage map, universal mechanics). One
// implementation of the gesture math; every swipeable row configures it and
// renders its own actions. A second implementation of this logic anywhere is
// a review-blocking violation, enforced by law test: no other file may read
// raw touch coordinates.
//
// The gesture contract, identical on every list in the app:
// - 8px direction lock: horizontal claims the gesture (page must not
//   scroll); vertical is left alone so the list scrolls normally.
// - The row tracks the finger, clamped to [-revealW, 0].
// - Release past half the reveal opens; anything less snaps shut.
//
// SHARED-F-21 (2026-09-05): HOW THE FIRST LINE IS ACTUALLY KEPT. "Horizontal
// claims the gesture" is enforced by CSS, not by the preventDefault below.
// React 18 registers touchmove on the root as a PASSIVE listener
// (react-dom.development.js:9172-9173), so preventDefault on a synthetic
// touchmove is ignored and Chrome logs the intervention warning. The rows
// that behave behave because their CSS says `touch-action: pan-y`, which
// tells the browser to keep vertical panning and hand horizontal movement to
// the page. That was true of most of them by luck rather than by rule:
// .notice-card and the bare .swipe-shell had no pan-y, so a diagonal swipe on
// a Today notice or a notification revealed the actions AND scrolled.
//
// So it is a rule now: EVERY element that spreads these handlers must carry
// touch-action: pan-y, and laws.test.ts holds the roster of swipe surfaces
// and the class each one leans on. The preventDefault below stays because it
// costs nothing and is correct the day these are bound natively; it is not
// what makes the gesture work today, and nothing should assume it is.
//
// TODAY-F-23 (2026-09-05): AND A WAY IN WITHOUT A TOUCHSCREEN.
//
// Every secondary action in this app lives behind this gesture: Dismiss,
// Delete, the alt verb on a notice, Set a Start and Not Now on the Now card.
// The handlers were onTouchStart/Move/End and nothing else, so on the web, on
// a laptop, or with a keyboard or switch control, none of those actions could
// be reached at all: no mouse drag, no menu, and `toggle` (which has existed
// on this controller since it was written) was wired to nothing.
//
// Three doors to the same reveal, none of them a new gesture to learn:
// - a LONG PRESS, finger or mouse, which is the iOS idiom for "show me the
//   rest" and cannot be confused with a tap or a scroll (movement cancels it);
// - the CONTEXT MENU (right-click, or the iOS callout), which is the same
//   intent stated by a different input;
// - FOCUS on one of the revealed buttons, so a keyboard user who tabs into
//   Dismiss sees the rail slide open around it instead of pressing a control
//   hidden under the card. Rows mark those buttons with data-reveal and spread
//   revealFocus on the wrapper.
const LONG_PRESS_MS = 500;

// SWIPE RIGHT COMPLETES (UP-CORE-15, 2026-09-05, option A: tasks, bills and
// reminders; an event has no "done" and a note has nothing to complete, so
// both opt out).
//
// The clamp below was [-revealW, 0] since this file was written, so no right
// swipe existed anywhere in the app: a whole-row gesture that beats a
// 24-point checkbox for a thumb on a moving bus was unreachable on every
// list. The right half is deliberately NOT a second reveal: there is nothing
// to choose, so the row follows the finger, and releasing past half fires the
// one action and snaps straight back.
export interface SwipeOptions {
  // Total width of the revealed action area (88 per action).
  revealW: number;
  // How far right the row may travel before the action is certain. Zero (the
  // default) means this row has no right action and cannot move right at all.
  rightW?: number;
  // Fired on release past half of rightW. The row snaps back either way: the
  // action is the feedback, not a revealed button.
  onRightCommit?: () => void;
  // The same on the left, for a notice (shared/SwipeAway): there is no tray, so past half of revealW it fires and nothing stays open.
  onLeftCommit?: () => void;
  // A row that is not swipeable right now (e.g. schedule rows on other days)
  // keeps its markup and ignores the gesture.
  enabled?: boolean;
  // A held row opens THIS (the row's context menu, shared/RowActionSheet) instead of toggling the tray (Dave
  // 2026-10-05: "Long-press: context menu"). The context-menu event (right click, the iOS callout) says the same thing.
  onLongPress?: () => void;
}

export interface SwipeState {
  dx: number;
  open: boolean;
  dragging: boolean;
  handlers: {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: () => void;
    onMouseDown: () => void;
    onMouseUp: () => void;
    onMouseLeave: () => void;
    onContextMenu: (e: React.MouseEvent) => void;
  };
  // Spread on the wrapper that holds the revealed buttons: focus landing on
  // one of them (marked data-reveal) opens the rail so it can be seen.
  revealFocus: (e: React.FocusEvent) => void;
  // Close the reveal, then run the action (the standard post-action snap).
  closeThen: (fn?: () => void) => void;
  toggle: () => void;
  // THE ONE-TIME PEEK (Dave 2026-10-05): slide open by the first action's full width (88px), hold a beat, slide shut. The caller
  // decides whether it runs (shared/swipeTeach.ts shouldPeek); this only moves the row.
  peek: () => void;
}

export function useSwipe({ revealW, rightW = 0, onRightCommit, onLeftCommit, enabled = true, onLongPress }: SwipeOptions): SwipeState {
  const [dx, setDx] = useState(0);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dxRef = useRef(0);
  const startX = useRef(0);
  const startY = useRef(0);
  const decided = useRef(false);
  const horizontal = useRef(false);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const moveTo = (v: number) => { dxRef.current = v; setDx(v); };

  const openTo = (next: boolean) => { setOpen(next); moveTo(next ? -revealW : 0); };
  const toggle = () => openTo(!open);

  const endPress = () => { if (press.current) clearTimeout(press.current); press.current = undefined; };
  const beginPress = () => {
    if (!enabled) return;
    endPress();
    press.current = setTimeout(() => { press.current = undefined; if (!decided.current) (onLongPress ?? toggle)(); }, LONG_PRESS_MS);
  };
  // A row can unmount mid-press (a notice dismissed elsewhere, a tab change).
  useEffect(() => endPress, []);

  const onTouchStart = (e: React.TouchEvent) => {
    if (!enabled) return;
    startX.current = e.touches[0]!.clientX;
    startY.current = e.touches[0]!.clientY;
    decided.current = false;
    horizontal.current = false;
    setDragging(true);
    beginPress();
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!enabled) return;
    const mx = e.touches[0]!.clientX - startX.current;
    const my = e.touches[0]!.clientY - startY.current;
    if (!decided.current) {
      if (Math.abs(mx) <= 8 && Math.abs(my) <= 8) return;
      decided.current = true;
      horizontal.current = Math.abs(mx) > Math.abs(my);
      // Moving means this is a swipe or a scroll, not a press-and-hold.
      endPress();
    }
    if (!horizontal.current) return;
    if (e.cancelable) e.preventDefault();
    const base = open ? -revealW : 0;
    // UP-CORE-15: the right half only exists for a row that declared one, so
    // every other row clamps at 0 exactly as it always has. An open row
    // still closes rightwards to 0 and no further, because the gesture that
    // closes a reveal must not also tick the task.
    const rightLimit = open || !onRightCommit ? 0 : rightW;
    moveTo(Math.max(-revealW, Math.min(rightLimit, base + mx)));
  };

  const onTouchEnd = () => {
    if (!enabled) return;
    endPress();
    setDragging(false);
    if (!horizontal.current) return;
    // Past half the right travel: the action fires and the row snaps back.
    if (onRightCommit && rightW > 0 && dxRef.current > rightW / 2) {
      moveTo(0);
      setOpen(false);
      noteSwiped();
      onRightCommit();
      return;
    }
    if (onLeftCommit && dxRef.current < -revealW / 2) {
      moveTo(0);
      noteSwiped();
      onLeftCommit();
      return;
    }
    if (onLeftCommit) { moveTo(0); return; }
    const nowOpen = dxRef.current < -revealW / 2;
    if (nowOpen || Math.abs(dxRef.current) > 24) noteSwiped();
    openTo(nowOpen);
  };

  const closeThen = (fn?: () => void) => { setOpen(false); moveTo(0); fn?.(); };

  const revealFocus = (e: React.FocusEvent) => {
    if (!enabled || open) return;
    const el = e.target as HTMLElement | null;
    if (el && typeof el.closest === "function" && el.closest("[data-reveal]")) openTo(true);
  };

  const peek = () => {
    if (!enabled || open) return;
    // THE FIRST ACTION, WHOLE (round 3, 2026-10-05: a 40% peek of a two-action tray showed "tart Now", the label clipped by the
    // well's own edge, and read as a rendering bug). Each action is 88px wide, so the peek travels exactly one of them: the
    // quickest verb is fully legible and nothing is cut mid-word.
    moveTo(-Math.min(revealW, 88));
    setTimeout(() => { if (!decided.current) moveTo(0); }, 900);
  };

  return {
    dx,
    open,
    dragging,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onMouseDown: beginPress,
      onMouseUp: endPress,
      onMouseLeave: endPress,
      onContextMenu: (e: React.MouseEvent) => { if (!enabled) return; e.preventDefault(); (onLongPress ?? toggle)(); },
    },
    revealFocus,
    closeThen,
    toggle,
    peek,
  };
}
