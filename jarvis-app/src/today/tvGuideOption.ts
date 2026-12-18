// THE TV GUIDE SCROLL IS AN OPTION (Dave 2026-12-17, his write-in on the P1 wrap-up page: "I want the option to have a tv guide scroll").
//
// One switch, Settings, Appearance, Today. ON is the default and is the guide exactly as Dave froze it (2026-09-27: it MOVES AT ALL
// TIMES): nothing about the card changes. OFF starts the same card still, in its paused view (the one with every control live), and the
// play button on the card's head starts it for the visit, the same Pause the guide already has run the other way round.
//
// It is read ABOVE the frozen region: the card's `paused` state starts from it (YourDay.tsx, before the TV GUIDE, FROZEN marker), so the
// region and its hash in laws/tvGuide.test.ts are untouched. It is per device, like the Notes grouping, and it is written only by the
// switch: a stray touch on the card still pauses for the visit and never writes here (the 2026-09-22 lesson, where one stray touch
// persisted and turned the guide off for good).
export const TV_GUIDE_SCROLL_KEY = "jarvis.today.tvGuideScroll.v1";

/** True when the guide scrolls on its own. Anything but the stored word "off" is on, so a fresh phone, a cleared one and a private
 *  window all get the guide moving. */
export function readTvGuideScroll(): boolean {
  try { return localStorage.getItem(TV_GUIDE_SCROLL_KEY) !== "off"; } catch { return true; }
}

/** Off stores the word; on removes it, so the default is always the absence of a key. */
export function writeTvGuideScroll(on: boolean): void {
  try {
    if (on) localStorage.removeItem(TV_GUIDE_SCROLL_KEY);
    else localStorage.setItem(TV_GUIDE_SCROLL_KEY, "off");
  } catch { /* private mode: the switch still answers for this visit */ }
}
