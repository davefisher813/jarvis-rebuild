// THE TV GUIDE SCROLL IS AN OPTION (Dave 2026-12-17, his write-in on the P1 wrap-up page: "I want the option to have a tv guide scroll").
//
// One switch, Settings, Appearance, Today. OFF is the default since Dave's order of 23 December 2026, 12:41 AM: "Your Day is plain lines in time
// order, no white card, no auto-scroll, nothing moving on its own." Off draws exactly that (YourDay.tsx, before the frozen region). ON brings back
// the moving guide exactly as he froze it (2026-09-27): the region and its hash in laws/tvGuide.test.ts are untouched, and nothing was deleted.
//
// It is per device and written only by the switch: a stray touch on the moving card still pauses for the visit and never writes here (the
// 2026-09-22 lesson, where one stray touch persisted and turned the guide off for good).
export const TV_GUIDE_SCROLL_KEY = "jarvis.today.tvGuideScroll.v1";

/** True only when he has turned the moving guide on. */
export function readTvGuideScroll(): boolean {
  try { return localStorage.getItem(TV_GUIDE_SCROLL_KEY) === "on"; } catch { return false; }
}

/** On stores the word; off removes it, so the default is always the absence of a key. */
export function writeTvGuideScroll(on: boolean): void {
  try {
    if (on) localStorage.setItem(TV_GUIDE_SCROLL_KEY, "on");
    else localStorage.removeItem(TV_GUIDE_SCROLL_KEY);
  } catch { /* private mode: the switch still answers for this visit */ }
}
