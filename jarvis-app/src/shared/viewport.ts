// THE SHEET LIVES IN WHAT YOU CAN SEE (2026-09-06, Dave from his phone:
// "sometimes when modals render I can't click save or cancel (I think they
// might be too high up on the screen)").
//
// A bottom sheet is position: fixed, which pins it to the LAYOUT viewport. iOS
// does not shrink the layout viewport when the keyboard comes up: it shrinks
// the VISUAL one and slides it down the page far enough to clear the focused
// field. dvh does not track that, and nothing fixed moves, so the top of a
// tall sheet, and the Cancel / title / Save bar sitting on it, ends up above
// the band the person can see, with no way to reach either control.
//
// Measured on the built app: New Event caps at 92 percent, card top 67.5, the
// bar 97.5 to 141.5. Its Location field sits at y 766, which on a phone is
// under the keys, so iOS reports a 508 tall visual viewport offset 310 down
// the page and the bar lands 212.5px above the top of the visible band.
//
// The answer is to state the visible band once, in two custom properties, and
// let the sheet wear them. No ruled value moves: the sheet is still
// content-driven up to 92 percent, still bottom-anchored, still 22pt corners,
// still a 40 percent scrim. 92 percent is now 92 percent of what the person
// can actually see, which is what the ruling meant by viewport.
//
// A browser with no visualViewport (and any render with no window at all)
// leaves both properties unset, and the CSS falls back to 100dvh and 0, which
// is exactly the layout that ships today.

// --vv-bot, ADDED 2026-09-16 (Dave, photographing a live set: the red Log
// button "renders all fucked up. Like it's behind the Apple bar, the clear
// bar. So you can't even see it."). The Log bar is position: fixed, bottom: 0,
// which is the LAYOUT viewport's floor, and that floor is under the keyboard.
// --vv-top and --vv-h already say where the visible band is; --vv-bot is the
// third fact the band implies and the one a bottom-anchored element needs:
// how much of the layout viewport the keyboard has taken. It is what lets a
// bar ride the top of the keys AND drop the home-indicator inset, which the
// keys are already covering, in the same rule.

/** A SHEET OPENING RE-READS THE BAND (Dave's pass-off, 2026-09-26, on the
 *  New Event sheet: a black band of page under the sheet's foot). A sheet's
 *  scrim is sized from --vv-h, so a band left stale by a keyboard that went
 *  away without an event leaves the sheet short of the screen's foot, with
 *  the page showing under it. Nothing is focused when a sheet mounts, so the
 *  read is exact: it asks the tracker to write again, through the same
 *  resize it already listens for. Harmless when the band was right. */
export function nudgeViewport(): void {
  const vv = typeof window === "undefined" ? null : window.visualViewport;
  if (!vv) return;
  try { vv.dispatchEvent(new Event("resize")); } catch { /* an old webview */ }
}

// THE BOX DOES NOT SLIDE WHEN THE KEYS COME AND GO (23 December 2026). iOS says how tall the keyboard is only once it is up, and by then it has slid
// the whole page to bring the box into view. So a chat box takes the band the keyboard left last time the moment it is focused, and iOS finds nothing
// to move. The true reading replaces it as soon as there is one. On the way out the band is held until the keys have really gone.

/** Less than this is a browser bar or a hardware keyboard's strip, not a keyboard. */
const KEYS_MIN = 120;
const KB_KEY = "haigen.kb.v1";
const GUESS_MS = 500;
const HOLD_MS = 350;

const kbSlot = (w: number, h: number) => `${w}${w > h ? "l" : "p"}`;
const kbRead = (): Record<string, unknown> => {
  try { const v: unknown = JSON.parse(localStorage.getItem(KB_KEY) ?? "{}"); return v && typeof v === "object" ? v as Record<string, unknown> : {}; } catch { return {}; }
};
/** The keyboard measured last on a screen this wide, held this way up, or null. */
export function keptKeys(w: number, h: number): number | null {
  const n = kbRead()[kbSlot(w, h)];
  return typeof n === "number" && n > KEYS_MIN && n < h * 0.75 ? n : null;
}
/** Null forgets it: the last guess was wrong (a keyboard on a desk), so the next focus waits for a true reading. */
export function keepKeys(w: number, h: number, keys: number | null): void {
  const all = kbRead(), slot = kbSlot(w, h);
  if ((all[slot] ?? null) === keys) return;
  if (keys === null) delete all[slot]; else all[slot] = keys;
  try { localStorage.setItem(KB_KEY, JSON.stringify(all)); } catch { /* private mode: the page slides, as it always did */ }
}

export interface Band { h: number; top: number; bot: number; up: boolean }
/** The visible band for what is known now, or null to leave the one that stands. `guess` is a remembered keyboard still waiting for its reading;
 *  `held` is how tall the visible part was when the box lost focus, while its keys are still leaving. */
export function bandNow(s: { page: number; seen: number; top: number; typing: boolean; guess: number | null; held: number | null }): Band | null {
  if (!s.typing) return s.held !== null && s.seen <= s.held + 1 ? null : { h: s.page, top: 0, bot: 0, up: false };
  // While the keys are still rising the reading is part way there: the remembered height stands, so the box never dips under the coming keys.
  if (s.guess !== null && s.page - s.seen < s.guess) return { h: s.page - s.guess, top: s.top, bot: Math.max(0, s.guess - s.top), up: true };
  return { h: s.seen, top: s.top, bot: Math.max(0, s.page - s.top - s.seen), up: s.page - s.seen > KEYS_MIN };
}

/** Is the finger on something that scrolls at all? */
export function scrolls(from: Element | null, shell: Element): boolean {
  for (let el = from; el && el !== shell; el = el.parentElement) {
    const css = getComputedStyle(el);
    if ((el.scrollHeight - el.clientHeight > 1 && /auto|scroll/.test(css.overflowY)) || (el.scrollWidth - el.clientWidth > 1 && /auto|scroll/.test(css.overflowX))) return true;
  }
  return false;
}

/** While the keys are up, a drag on something that does not scroll moves nothing. Returns the stopper. */
function holdPage(shell: HTMLElement): () => void {
  let at = 0, words = false, free: boolean | null = null;
  const down = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) { at = e.timeStamp; words = false; free = null; }
  };
  const move = (e: TouchEvent) => {
    const t = e.touches[0], from = e.target instanceof Element ? e.target : null;
    if (!t || e.touches.length > 1 || !e.cancelable || words) return;
    // Only the conversation is fitted to the band. Anywhere else, moving the page is how he reaches what the keys cover.
    if (!shell.querySelector("#chat-dock-host:not([hidden])") || from?.closest(".sheet-scrim, .side-scrim, [role=dialog]")) return;
    // A press held on the words and then dragged is the phone moving the cursor or picking words out.
    if (from?.closest("textarea, input") && at && e.timeStamp - at > 400) { words = true; return; }
    at = 0;
    // Decided once, by what is under the finger and never by which way a first twitch went: stopping one move on a list ends its scroll for the whole
    // drag on iOS. Something that scrolls is left alone. A drag on the bar, the box or a thread too short to scroll moves nothing.
    if (free === null) free = scrolls(from, shell);
    if (!free) e.preventDefault();
  };
  shell.addEventListener("touchstart", down, { passive: true });
  shell.addEventListener("touchmove", move, { passive: false });
  return () => { shell.removeEventListener("touchstart", down); shell.removeEventListener("touchmove", move); };
}

/** Mirror the visual viewport into --vv-h, --vv-top and --vv-bot. Returns the
 *  stopper. */
export function trackVisualViewport(): () => void {
  const vv = typeof window === "undefined" ? null : window.visualViewport;
  if (!vv) return () => {};
  const root = document.documentElement;
  let queued = false, stopped = false;
  let recheck: ReturnType<typeof setTimeout> | undefined;
  // NOTHING FOCUSED MEANS NO KEYBOARD (2026-09-21, Dave on a live Push Day:
  // "The log another set and next exercise buttons are in the middle of the
  // screen"). They were, and this is why.
  //
  // The band was written from visualViewport alone, on its resize and scroll
  // events. Those are the right events and they are not a guarantee: iOS does
  // not always fire a resize when the keys go away -- a dismiss by scroll, a
  // background and restore, a webview handing focus back -- and there is no
  // event at all for "the keyboard you measured is gone now". So the last
  // write stood, --vv-h stayed at the keyboard-up height, and the Log bar,
  // which is built to sit at the foot of the VISIBLE band, sat at the foot of
  // a band that had not existed for minutes. On his screen that put the two
  // buttons across the middle of the page, over the row behind them.
  //
  // A stale band can only persist while nothing is focused, and while nothing
  // is focused the keyboard cannot be up. That is not a heuristic, it is the
  // one thing about this that is certain, so it is what gets trusted: with no
  // field focused the band IS the layout viewport, whatever visualViewport
  // still remembers. Focused, it is measured exactly as before.
  const typing = (): boolean => {
    const el = document.activeElement;
    if (!el || !(el instanceof HTMLElement)) return false;
    // A read-only field is never given the keys (the workout's own number pad, gym/LiveParts.tsx), so a small band is a stale one there too.
    if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.readOnly) return false;
    return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;
  };
  let guess: number | null = null, held: number | null = null;
  let guessing: ReturnType<typeof setTimeout> | undefined, holding: ReturnType<typeof setTimeout> | undefined, measuring: ReturnType<typeof setTimeout> | undefined;
  let settling: ReturnType<typeof setTimeout> | undefined;
  let loose: (() => void) | null = null;
  const endGuess = () => { guess = null; clearTimeout(guessing); clearTimeout(settling); };
  const endHold = () => { held = null; clearTimeout(holding); };
  const keysUp = (on: boolean) => {
    root.classList.toggle("kb-up", on);
    if (!on) { loose?.(); loose = null; return; }
    if (loose) return;
    const shell = document.querySelector<HTMLElement>(".app-shell");
    if (shell) loose = holdPage(shell);
  };
  const chatBox = (el: EventTarget | null) => el instanceof HTMLElement && el.matches("textarea.chat-box");
  /** The keyboard's height once it has stopped moving, kept for the next focus. A pinched page shrinks the band too, so it is never that. */
  const measure = () => {
    clearTimeout(measuring);
    if (guess !== null || !chatBox(document.activeElement)) return;
    measuring = setTimeout(() => {
      const keys = Math.round(window.innerHeight - vv.height);
      if (keys > KEYS_MIN && (vv.scale ?? 1) <= 1.01 && chatBox(document.activeElement)) keepKeys(window.innerWidth, window.innerHeight, keys);
    }, 300);
  };
  const write = () => {
    if (stopped) return;
    queued = false;
    const on = typing();
    const keys = window.innerHeight - vv.height;
    // The guess ends when the keys have arrived at about that height, or have stopped somewhere else.
    if (!on || (guess !== null && keys >= guess - 8)) endGuess();
    else if (guess !== null && keys > KEYS_MIN) { clearTimeout(settling); settling = setTimeout(() => { endGuess(); sync(); }, 120); }
    const b = bandNow({ page: window.innerHeight, seen: vv.height, top: vv.offsetTop, typing: on, guess, held });
    if (!b) return;
    endHold();
    // THE KEYBOARD IS UP (Dave's recording, 23 December 2026). iOS slides the whole app up behind it, so the top bar left the screen and the
    // messages ran under the clock, where iOS blurs them. The conversation fits itself to the visible band instead (html.kb-up, components.css).
    keysUp(b.up);
    root.style.setProperty("--vv-h", b.h + "px");
    root.style.setProperty("--vv-top", b.top + "px");
    root.style.setProperty("--vv-bot", b.bot + "px");
    if (b.up) measure();
  };
  // The keyboard animates in, so resize and scroll both fire several times a
  // frame. One write per frame is enough and keeps the sheet off the main
  // thread's back while it is sliding.
  const sync = () => {
    if (stopped || queued) return;
    queued = true;
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(write);
    else write();
  };
  vv.addEventListener("resize", sync);
  vv.addEventListener("scroll", sync);
  // THE MOMENTS visualViewport DOES NOT SPEAK FOR. focusout is the blur that
  // dismisses the keys; the keys then animate away over roughly a third of a
  // second, so it is read again after they have gone rather than while they
  // are moving. pageshow covers a bfcache restore and visibilitychange covers
  // the home-screen app being resumed, which is the case that fires no
  // navigation at all (see main.tsx's note on the same problem).
  const settle = () => { sync(); clearTimeout(recheck); recheck = setTimeout(sync, 350); };
  // Coming back, or turning the phone over, is read fresh: a guess or a held band belongs to the screen as it was.
  const fresh = () => { endGuess(); endHold(); settle(); };
  // On focus and never on the press: a box that moves between finger down and finger up is a box the tap misses.
  const onFocus = (e: FocusEvent) => {
    endHold();
    if (chatBox(e.target) && !root.classList.contains("kb-up")) {
      const w = window.innerWidth, h = window.innerHeight;
      guess = keptKeys(w, h);
      if (guess !== null) {
        clearTimeout(guessing);
        guessing = setTimeout(() => { endGuess(); if (h - vv.height <= KEYS_MIN) keepKeys(w, h, null); sync(); }, GUESS_MS);
        write(); // now, not next frame: iOS looks for the box as soon as this returns
        return;
      }
    }
    sync();
  };
  const onBlur = (e: FocusEvent) => {
    endGuess();
    if (chatBox(e.target) && root.classList.contains("kb-up") && window.innerHeight - vv.height > KEYS_MIN) {
      held = vv.height;
      clearTimeout(holding);
      // The end is required: iOS does not always say the keys have gone, and a band that waits for it stands for minutes (21 September).
      holding = setTimeout(() => { endHold(); sync(); }, HOLD_MS);
    }
    settle();
  };
  document.addEventListener("focusout", onBlur);
  document.addEventListener("focusin", onFocus);
  window.addEventListener("resize", sync);
  window.addEventListener("pageshow", fresh);
  window.addEventListener("orientationchange", fresh);
  document.addEventListener("visibilitychange", fresh);
  write();
  return () => {
    stopped = true; clearTimeout(recheck);
    endGuess(); endHold(); clearTimeout(measuring);
    keysUp(false);
    vv.removeEventListener("resize", sync);
    vv.removeEventListener("scroll", sync);
    document.removeEventListener("focusout", onBlur);
    document.removeEventListener("focusin", onFocus);
    window.removeEventListener("resize", sync);
    window.removeEventListener("pageshow", fresh);
    window.removeEventListener("orientationchange", fresh);
    document.removeEventListener("visibilitychange", fresh);
  };
}

// THE SCREEN'S REAL HEIGHT IN A HOME-SCREEN APP (tab bar rebuild, 2026-10-13; issue 110).
//
// iOS 26 has a WebKit regression in home-screen apps that use
// viewport-fit=cover with the black-translucent status bar, as this one does:
// 100%, 100svh, 100dvh, innerHeight and the layout viewport all come up short
// by the top safe-area inset (about 59pt), and fixed elements are laid out and
// PAINTED only inside that short box. Rounds 1 to 4 all measured the wrong box:
// the bar sat 82pt above the foot because the shell ended 59pt short, and round
// 4's stretch (the shell set to the physical screen's height) pushed the bar past the painted
// edge, which clipped it to slivers over an empty band.
//
// The fix other apps verified on the device is CSS, not a measurement: in a
// home-screen launch on iOS the document and the shell are sized to
// --app-h = min(100lvh, 100dvh + the top inset), the large viewport, which iOS
// reports correctly. The min() keeps a release that does NOT have the bug (and
// one that starts the page below an opaque status bar) from running a status
// bar past the foot. The rule lives in components.css; this only marks the
// launch, because some iOS versions do not answer the display-mode query.

/** An iPhone or iPad, in the installed app or in a tab. */
export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** True in a home-screen launch on iOS (or the native shell), never in a browser tab. */
export function isIosStandalone(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  const win = window as Window & { Capacitor?: unknown };
  if (nav.standalone === true || typeof win.Capacitor !== "undefined") return true;
  try {
    return isIos() && typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  } catch { return false; }
}

/** True in an ordinary browser tab, which has a Back of its own. Not the opposite of the above: window.Capacitor is on the web page too, so that
 *  one answers true in every tab. The native shell says so itself. */
export function inBrowserTab(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.() || (navigator as Navigator & { standalone?: boolean }).standalone === true) return false;
  try { return !(typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches); } catch { return true; }
}

/** Mark <html> with ios-standalone in a home-screen launch, so the full-height rule applies. */
export function markStandalone(): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("ios-standalone", isIosStandalone());
  // The band iOS blurs at the top of the page is kept clear (--top-clear), the same mark index.html sets before the first paint.
  document.documentElement.classList.toggle("ios-top", isIos());
}
