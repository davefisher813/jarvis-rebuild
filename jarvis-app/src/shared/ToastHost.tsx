import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { subscribeToast, undoUsed, hideToast, type ToastState } from "./toast";
import SwipeAway from "./SwipeAway";
import { bindMeridiem } from "./casing";
import { takeSave, type SaveTry } from "./saveRetry";
import { HAND_OFF, canHandOff, handOff } from "./handOff";

// Renders the current toast docked just above the tab bar. Mounted once by the
// app shell; reacts to showToast/hideToast from anywhere.
export default function ToastHost() {
  const [t, setT] = useState<ToastState | null>(null);
  // Each new message is a new arrival: the key remounts the card so its short
  // rise and fade (components.css, toastIn) plays for every message, not only
  // the first one after a quiet spell (premium feel, 2026-10-10).
  const [arrival, setArrival] = useState(0);
  // An error that answers a form's Save offers that Save again while the form is open (M097, saveRetry).
  const [retry, setRetry] = useState<SaveTry | null>(null);
  useEffect(() => subscribeToast((next) => {
    setT(next);
    if (next) setArrival((n) => n + 1);
    setRetry(next?.error && !next.onAction ? takeSave() : null);
  }), []);
  // Keep one subscription and deadline when the top sheet changes.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!t) return;
    const slot = document.createElement("div");
    slot.className = "sheet-feedback";
    function place() {
      const cards = Array.from(document.querySelectorAll<HTMLElement>(".sheet-scrim > .card, .action-sheet, [role=dialog]"))
        .filter(el => !el.closest("[hidden], [aria-hidden=true]"));
      const card = cards.at(-1);
      if (!card) { slot.remove(); setHost(null); return; }
      const bar = card.querySelector(":scope > :is(.sheet-bar,.opt-bar,.grp,.sheet-handle:last-child)");
      if (slot.parentElement !== card) {
        if (bar) bar.after(slot); else card.prepend(slot);
      }
      setHost(slot);
    }
    place();
    const watch = new MutationObserver(place);
    watch.observe(document.body, {childList:true, subtree:true});
    return () => { watch.disconnect(); slot.remove(); };
  }, [t]);
  // NOTHING OF THE PAGE STANDS OVER A TOAST (27 December 2026). The conversation's Latest pill, and the Room's line that says it is behind,
  // hang just above the box, which is where a toast lands: the pill sat on the toast's words and on its Undo. The dock says how much room it
  // is taking (--toast-clear) and the pill stands that much higher (components.css `.chat-jump`, quietHome.css `.room-fresh`). The dock is
  // never moved and its z-index is not touched. In a sheet the toast is the sheet's own and takes no room from the page.
  const dock = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = dock.current, root = document.documentElement;
    if (!el || host) { root.style.removeProperty("--toast-clear"); return; }
    // The box as it is laid out, to the part of a point: a rounded height left the pill a point off its step.
    const say = () => root.style.setProperty("--toast-clear", `${el.getBoundingClientRect().height}px`);
    say();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(say);
    watch?.observe(el);
    return () => { watch?.disconnect(); root.style.removeProperty("--toast-clear"); };
  }, [t, host, arrival, retry]);
  if (!t) return null;
  const runAction = (run: () => void) => { undoUsed(t); hideToast(); run(); };
  const view = (
    <div className="toast-dock" ref={dock}>
      <SwipeAway id="toast" label={t.message} onAway={hideToast} className="toast" role="status" key={arrival}>
        {/* A TIME IN A TOAST IS NEVER SPLIT FROM ITS AM OR PM (issue 106 V1, Dave 2026-10-13: "8:15 AM must hold one
            line"). .toast-msg breaks anywhere to keep a long word on the card, and a toast that names a clock
            ("Moved to 2:30 PM") has a plain space in it; one written through lineCase has it rebuilt, because lineCase
            rejoins its words with a plain space. Binding the pair here, last, is the one place that covers every raise. */}
        <span className="toast-msg">{bindMeridiem(t.message)}</span>
        {/* Both, never just the label: a capsule with nothing behind it is
            a button that does nothing, which is the one thing this app does
            not ship (audit 2026-09-16). See toast.ts's hasAction. */}
        {(t.error || retry?.open || (t.actionLabel && t.onAction)) && <span className="toast-acts">
          {t.error && <button className="toast-action" onClick={hideToast}>Dismiss</button>}
          {retry?.open && <button className="toast-action" onClick={() => { hideToast(); retry.again(); }}>Retry</button>}
          {t.actionLabel && t.onAction && (
            <>
              <button className="toast-action" onClick={() => runAction(t.onAction!)}>{t.actionLabel}</button>
              {t.secondary && <button className="toast-action" onClick={() => runAction(t.secondary!.onAction)}>{t.secondary.label}</button>}
            </>
          )}
          {/* A PROBLEM NEVER JUST SITS THERE (Dave, 26 December 2026: "Just don't give me problems without solutions all day."). A failure
              that carries no fix of its own, and has no save to retry, can be handed to his agents with its words attached. Not while the
              phone is offline: that would be a second failure, and the first one's words already say what to do. */}
          {t.error && !t.onAction && !retry?.open && canHandOff() && navigator.onLine !== false && (
            <button className="toast-action" onClick={() => { const words = t.message; hideToast(); void handOff(words, "A notice in HAiGEN"); }}>{HAND_OFF}</button>
          )}
        </span>}
      </SwipeAway>
    </div>
  );
  return host ? createPortal(view, host) : view;
}
