// Fades out the index.html boot splash once real UI is on screen. Idempotent
// and safe to call from anywhere; the splash also self-dismisses after 10s as
// a safety net (inline script in index.html).
export function dismissSplash(): void {
  const el = document.getElementById("splash");
  if (!el) return;
  el.style.opacity = "0";
  window.setTimeout(() => el.remove(), 250);
}

/** How long the launch screen waits for the first screen's own code before it lifts anyway. With the boot's own limit it is well inside the ten seconds. */
export const FIRST_SCREEN_WAIT_MS = 2_500;

/**
 * THE LAUNCH SCREEN HANDS OVER TO A DRAWN SCREEN (27 December 2026). The shell lifted it the moment its boot ended, and the first screen is
 * code of its own that was only asked for then: so the launch screen went, and what stood behind it was an empty page until that code
 * arrived and drew. Now it lifts when the first screen's code is here and has had two frames to draw, or at the limit, whichever is first:
 * a file that never arrives costs him a moment, never the app. `first` must not reject (the shell's `preload` does not).
 * Returns the undo, for an effect that is torn down first.
 */
export function dismissSplashAfter(first: Promise<unknown>, limitMs: number = FIRST_SCREEN_WAIT_MS): () => void {
  let done = false;
  const lift = () => { if (done) return; done = true; clearTimeout(limit); dismissSplash(); };
  const limit = setTimeout(lift, limitMs);
  const frame = (f: () => void) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(f) : setTimeout(f, 16));
  void first.then(() => { if (!done) frame(() => frame(lift)); }, lift);
  return () => { done = true; clearTimeout(limit); };
}
