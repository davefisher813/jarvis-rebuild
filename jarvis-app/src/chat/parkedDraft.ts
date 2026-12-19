// THE UNSENT DRAFT, PARKED (f · Returning to drafts, C, Draft preview; Dave's final picks, 2026-12-18). The chat box's unsent words are
// kept on this device for the signed-in person, so leaving Chat does not lose them. Coming back shows two lines and Resume; nothing
// here sends. One draft per person, and it expires after a day so a stale thought does not greet them a week later.
const KEY = "jarvis.chat.parked.v1";
const MAX_AGE_MS = 24 * 3600e3;

export function parkedDraft(owner: string | null | undefined, now = Date.now()): string | null {
  if (!owner) return null;
  try {
    const v = JSON.parse(localStorage.getItem(KEY + ":" + owner) ?? "null") as { text?: string; ts?: number } | null;
    return v?.text?.trim() && typeof v.ts === "number" && now - v.ts < MAX_AGE_MS ? v.text : null;
  } catch { return null; }
}

export function parkDraft(owner: string | null | undefined, text: string | null, now = Date.now()): void {
  if (!owner) return;
  try {
    if (text && text.trim()) localStorage.setItem(KEY + ":" + owner, JSON.stringify({ text, ts: now }));
    else localStorage.removeItem(KEY + ":" + owner);
  } catch { /* private mode: the box still holds the words while it is open */ }
}
