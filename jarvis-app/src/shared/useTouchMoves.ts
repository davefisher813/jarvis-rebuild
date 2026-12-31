import { useEffect } from "react";
import { LAYER_SELECTOR } from "./useSheetEscape";
import { inBrowserTab } from "./viewport";

// FOUR MOVES EVERY PHONE APP HAS (the standard audit, 22 December 2026; Apple's own sheets, Mail and Messages).
//
//   A sheet is pulled down. The handle was drawn on eighty sheets and did nothing. Pulling it is the tap on the space above the
//   sheet, so a sheet holding unsaved words still refuses it, exactly as it refuses the tap, and settles back. The handle itself is five
//   pixels tall, so the pull starts anywhere across the sheet's first 44, on its title line, or on any part of a sheet that has nothing
//   to scroll under the finger: a menu is pulled down by its rows, as the phone's own is (31 December 2026). A list keeps its scrolling.
//
//   A swipe in from the left edge goes back: the page's own back first, then the way home to the conversation. On the conversation it opens
//   the menu. Only where the app has the screen to itself; in a browser tab that edge is the browser's.
//
//   The menu is pushed back to the left, the way it came.
//
//   Any page pulled down from its very top reads his things again. Email keeps its own, which asks the mail server too.
//
// One listener each, on the document, for the same reason Escape has one: the next sheet somebody writes gets it for free.
const TOP = ".sheet-handle, .sheet-bar, .opt-bar, .msg-sheet-bar, .sheet-scrim > .card > .grp";
/** A thumb's height, from the top edge of the sheet. */
const TOP_PX = 44;
/** How far a finger goes before a pull that began on a row is told from a swipe on it. */
const SLOP = 12;
const PULL = 90;
export const PULLED = "haigen:pulled";
/** A thing with a finger movement of its own, or a list inside the page that is not at its top. */
const HELD = "input, textarea, [contenteditable], canvas, .swipe-shell.open";
/** Where a back swipe may begin, in pixels from the left. A row's own swipe starts inside the page margin, past it. */
export const EDGE = 20;
const TRAVEL = 70;

/** Something of its own is under the finger: a list that scrolls, or a grip that is dragged. */
const moves = (from: Element, card: Element): boolean => {
  for (let n: Element | null = from; n; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.touchAction === "none" || (/auto|scroll/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1)) return true;
    if (n === card) return false;
  }
  return false;
};

const seen = (el: HTMLElement) => el.getClientRects().length > 0;

export function useTouchMoves(edgeBack = !inBrowserTab()): void {
  useEffect(() => {
    let sheet: { cards: HTMLElement[]; scrim: HTMLElement; x: number; y: number; at: number; dy: number; sure: boolean } | null = null;
    let edge: { x: number; y: number } | null = null;
    let menu: { x: number; y: number; scrim: HTMLElement } | null = null;

    let page: { x: number; y: number; mark: HTMLElement | null; far: boolean } | null = null;

    const start = (e: TouchEvent) => {
      page?.mark?.remove();
      sheet = null; edge = null; menu = null; page = null;
      const t = e.touches[0], on = e.target;
      if (!t || e.touches.length > 1 || !(on instanceof Element)) return;
      const side = on.closest<HTMLElement>(".side-scrim");
      if (side) { menu = { x: t.clientX, y: t.clientY, scrim: side }; return; }
      const scrim = on.closest<HTMLElement>(".sheet-scrim");
      const card = scrim && on.closest<HTMLElement>(".sheet-scrim > .card");
      if (scrim && card) {
        // A menu is two cards, its actions and its Cancel: they go down together.
        const top = !!on.closest(TOP), pull = { cards: [...scrim.querySelectorAll<HTMLElement>(":scope > .card")], scrim, x: t.clientX, y: t.clientY, at: Date.now(), dy: 0, sure: top };
        if (top || (!on.closest(HELD) && (t.clientY - card.getBoundingClientRect().top <= TOP_PX || !moves(on, card)))) sheet = pull;
        return;
      }
      // A selection drag or a swipe across the composer belongs to the editor.
      if (on.closest(HELD + ", .chat-bar")) return;
      if (edgeBack && t.clientX <= EDGE && !document.querySelector(LAYER_SELECTOR)) { edge = { x: t.clientX, y: t.clientY }; return; }
      const scroll = on.closest<HTMLElement>(".app-scroll");
      if (!scroll || scroll.scrollTop > 0 || on.closest(HELD) || document.querySelector(".email-pull") || document.querySelector(LAYER_SELECTOR)) return;
      for (let n: Element | null = on; n && n !== scroll; n = n.parentElement) if (n.scrollTop > 0 || getComputedStyle(n).touchAction === "none") return;
      page = { x: t.clientX, y: t.clientY, mark: null, far: false };
    };
    const move = (e: TouchEvent) => {
      const t = e.touches[0];
      if (page && t) {
        const dy = t.clientY - page.y;
        if (!page.mark && (dy < 8 || Math.abs(t.clientX - page.x) > dy)) { if (dy < -4 || Math.abs(t.clientX - page.x) > 12) page = null; return; }
        page.far = dy > PULL;
        if (!page.mark && dy > 24) { page.mark = document.createElement("div"); page.mark.className = "pull-mark"; page.mark.setAttribute("aria-hidden", "true"); document.body.append(page.mark); }
        if (page.mark) page.mark.textContent = page.far ? "Let Go to Refresh" : "Pull to Refresh";
        return;
      }
      if (!sheet || !t) return;
      const down = t.clientY - sheet.y, across = Math.abs(t.clientX - sheet.x);
      if (!sheet.sure) {
        if (Math.max(Math.abs(down), across) < SLOP) return;
        if (down <= across) { sheet = null; return; }
        sheet.sure = true;
      }
      sheet.dy = Math.max(0, down);
      for (const c of sheet.cards) { c.style.transition = "none"; c.style.transform = sheet.dy ? `translateY(${sheet.dy}px)` : ""; }
    };
    const end = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (page) {
        const { mark, far } = page;
        page = null;
        if (!mark || !far || e.type !== "touchend") { mark?.remove(); return; }
        mark.textContent = navigator.onLine ? "Refreshing" : "Offline";
        window.dispatchEvent(new Event(PULLED));
        setTimeout(() => mark.remove(), 900);
        return;
      }
      if (sheet) {
        const { cards, scrim, dy, at } = sheet;
        sheet = null;
        if (dy === 0) return;
        const flick = dy > 40 && dy / Math.max(1, Date.now() - at) > 0.6;
        if (e.type === "touchend" && (dy > PULL || flick)) scrim.click();
        // Still here: it held on to his words, so it goes back where it was.
        requestAnimationFrame(() => {
          for (const c of cards) if (c.isConnected) { c.style.transition = "transform var(--dur-fast, 160ms) var(--ease-out, ease-out)"; c.style.transform = ""; }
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
