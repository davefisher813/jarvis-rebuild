import { useEffect } from "react";
import { LAYER_SELECTOR } from "./useSheetEscape";
import { inBrowserTab } from "./viewport";

// THE BROWSER'S OWN BACK STAYS INSIDE THE APP (the standard audit, 23 December 2026; every web app he uses). It left HAiGEN from any page.
//
// One step is kept under the page while he is using it. Back takes that step, and it means what the app's own back means: close the sheet on
// top, else the page's back, else the way home. On the conversation with nothing open there is nothing to go back from, so Back leaves.
// The installed iPhone app is left out: it has no Back button, and its edge swipe is useTouchMoves'.
const seen = (el: HTMLElement) => el.getClientRects().length > 0;

/** The app's own back, wherever he is. False when there is nowhere to go back to. */
export function goBackInApp(): boolean {
  const layers = document.querySelectorAll<HTMLElement>(LAYER_SELECTOR + ", .side-scrim");
  const top = layers[layers.length - 1];
  if (top) {
    if (top.matches(".side-scrim, .hmenu-scrim, .block-menu-scrim")) top.click();
    else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    return true;
  }
  // Before he signs in there is no shell round the page: Terms, Privacy and the email form carry their own back, and Back left HAiGEN from all three.
  const inside = document.querySelector(".app-scroll") ? ".app-scroll .nav-back:not(:disabled), .shell-back .nav-back:not(:disabled)" : ".nav-back:not(:disabled)";
  const page = [...document.querySelectorAll<HTMLElement>(inside)].filter(seen).at(-1);
  const home = page ?? document.querySelector<HTMLElement>(".shell-back button");
  home?.click();
  return !!home;
}

const STEP = { haigen: "step" };
const onStep = () => (window.history.state as { haigen?: string } | null)?.haigen === "step";

export function useBrowserBack(on = inBrowserTab()): void {
  useEffect(() => {
    if (!on) return;
    // Laid down at a tap, because a browser skips a step the person never touched the page for.
    const lay = () => { if (!onStep()) try { window.history.pushState(STEP, ""); } catch { /* a sandboxed frame */ } };
    const back = () => {
      if (onStep()) return; // forward, onto the step
      if (goBackInApp()) lay(); else window.history.back();
    };
    document.addEventListener("pointerdown", lay, { passive: true });
    window.addEventListener("popstate", back);
    return () => { document.removeEventListener("pointerdown", lay); window.removeEventListener("popstate", back); };
  }, [on]);
}
