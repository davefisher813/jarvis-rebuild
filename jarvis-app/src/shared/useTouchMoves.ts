import { useEffect } from "react";
import { LAYER_SELECTOR } from "./useSheetEscape";
import { isIosStandalone } from "./viewport";

// THREE MOVES EVERY PHONE APP HAS (the standard audit, 22 December 2026; Apple's own sheets, Mail and Messages).
//
//   A sheet is pulled down by its top. The handle was drawn on eighty sheets and did nothing. Pulling it is the tap on the space above the
//   sheet, so a sheet holding unsaved words still refuses it, exactly as it refuses the tap, and settles back.
//
//   A swipe in from the left edge goes back: the page's own back first, then the way home to the conversation. On the conversation it opens
//   the menu. Only where the app has the screen to itself; in a browser tab that edge is the browser's.
//
//   The menu is pushed back to the left, the way it came.
//
// One listener each, on the document, for the same reason Escape has one: the next sheet somebody writes gets it for free.
const TOP = ".sheet-handle, .sheet-bar, .opt-bar";
const PULL = 90;
/** Where a back swipe may begin, in pixels from the left. A row's own swipe starts inside the page margin, past it. */
export const EDGE = 20;
const TRAVEL = 70;

const seen = (el: HTMLElement) => el.getClientRects().length > 0;

export function useTouchMoves(edgeBack = isIosStandalone()): void {
  useEffect(() => {
    let sheet: { card: HTMLElement; scrim: HTMLElement; y: number; at: number; dy: number } | null = null;
    let edge: { x: number; y: number } | null = null;
    let menu: { x: number; y: number; scrim: HTMLElement } | null = null;

    const start = (e: TouchEvent) => {
      sheet = null; edge = null; menu = null;
      const t = e.touches[0], on = e.target;
      if (!t || e.touches.length > 1 || !(on instanceof Element)) return;
      const side = on.closest<HTMLElement>(".side-scrim");
      if (side) { menu = { x: t.clientX, y: t.clientY, scrim: side }; return; }
      const scrim = on.closest<HTMLElement>(".sheet-scrim");
      const card = scrim && on.closest<HTMLElement>(".sheet-scrim > .card");
      if (scrim && card) {
        if (on.closest(TOP)) sheet = { card, scrim, y: t.clientY, at: Date.now(), dy: 0 };
        return;
      }
      if (edgeBack && t.clientX <= EDGE && !document.querySelector(LAYER_SELECTOR)) edge = { x: t.clientX, y: t.clientY };
    };
    const move = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!sheet || !t) return;
      sheet.dy = Math.max(0, t.clientY - sheet.y);
      sheet.card.style.transition = "none";
      sheet.card.style.transform = sheet.dy ? `translateY(${sheet.dy}px)` : "";
    };
    const end = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (sheet) {
        const { card, scrim, dy, at } = sheet;
        sheet = null;
        if (dy === 0) return;
        const flick = dy > 40 && dy / Math.max(1, Date.now() - at) > 0.6;
        if (e.type === "touchend" && (dy > PULL || flick)) scrim.click();
        // Still here: it held on to his words, so it goes back where it was.
        requestAnimationFrame(() => {
          if (!card.isConnected) return;
          card.style.transition = "transform var(--dur-fast, 160ms) var(--ease-out, ease-out)";
          card.style.transform = "";
        });
        return;
      }
      if (menu && t && e.type === "touchend") {
        const dx = menu.x - t.clientX, dy = Math.abs(t.clientY - menu.y), { scrim } = menu;
        menu = null;
        if (dx >= TRAVEL && dy <= dx / 2) scrim.click();
        return;
      }
      if (edge && t && e.type === "touchend") {
        const dx = t.clientX - edge.x, dy = Math.abs(t.clientY - edge.y);
        edge = null;
        if (dx < TRAVEL || dy > dx / 2) return;
        const page = [...document.querySelectorAll<HTMLElement>(".app-scroll .nav-back:not(:disabled)")].filter(seen).at(-1);
        (page ?? document.querySelector<HTMLElement>(".shell-back button") ?? document.querySelector<HTMLElement>(".shell-bar .shell-btn[aria-haspopup]"))?.click();
      }
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
    };
  }, [edgeBack]);
}
