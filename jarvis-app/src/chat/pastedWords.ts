// PASTED WORDS STAY PASTED (22 December 2026). Words he pastes may be somebody else's, so what they would save is shown first. The home
// box hands its words to Chat; this carries the one fact Chat cannot see, that some of them were pasted. Read once, then gone.
let pasted: string | null = null;
export const cleanPaste = (raw: string): string | null => raw.replace(/\r\n?/g, "\n").trim() || null;
export function markPasted(words: string | null): void { pasted = words; }
export function takePasted(): string | null { const p = pasted; pasted = null; return p; }
