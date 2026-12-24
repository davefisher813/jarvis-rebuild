// A NEW BUILD NEVER TAKES WORDS, AN ANSWER OR A WORKOUT WITH IT (Dave, 23 December 2026: "This chat is EXTREMELY glitchy too").
//
// Coming back to the app checks for a new build and reloads if there is one (main.tsx). That reload used to land wherever the person was: measured,
// eleven letters into a sentence. So a reload waits while something would be lost, and happens at the next quiet moment. A cold start always gets the
// newest build whatever this file says, so a wait is never a page stuck on old code for good.

/** Places where a reload would cost the person something, read off the page itself so a new screen needs no wiring. */
const AT_WORK = [
  ".sheet-scrim", // a sheet is open, often half filled in
  ".screen-session", // a workout is on the screen
  ".cond-face", // its clock face
  ".email-compose:not(button)", // a letter being written
].join(",");

const typingIn = (el: Element | null): boolean =>
  el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && !/^(checkbox|radio|button|submit|range)$/.test(el.type))
  || (el instanceof HTMLElement && (el.isContentEditable || el.getAttribute("contenteditable") === "true"));

const holds = new Set<string>();
/** Something the page does not show, such as an answer on the way. */
export function holdReload(key: string, on: boolean): void {
  if (on) holds.add(key); else holds.delete(key);
}

export function safeToReload(doc: Document = document): boolean {
  if (holds.size || typingIn(doc.activeElement) || doc.querySelector(AT_WORK)) return false;
  // Words waiting in any box, the conversation's above all.
  return ![...doc.querySelectorAll("textarea")].some((box) => box.value.trim());
}

const LOOK_MS = 5_000;
let waiting: ReturnType<typeof setInterval> | null = null;

/** Reload now if nothing would be lost, otherwise at the next quiet moment. */
export function reloadWhenSafe(reload: () => void, safe: () => boolean = safeToReload): void {
  if (waiting) return;
  if (safe()) { reload(); return; }
  waiting = setInterval(() => {
    if (!safe()) return;
    if (waiting) clearInterval(waiting);
    waiting = null;
    reload();
  }, LOOK_MS);
}

/** For tests: forget a reload that is waiting. */
export function forgetReload(): void {
  if (waiting) clearInterval(waiting);
  waiting = null;
  holds.clear();
}
