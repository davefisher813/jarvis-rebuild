// PASTED WORDS STAY PASTED (22 December 2026). Words he pastes may be somebody else's, so what they would save is shown first. The home
// box hands its words to Chat; this carries the one fact Chat cannot see, that some of them were pasted. Read once, then gone.
let pasted: string | null = null;
export const cleanPaste = (raw: string): string | null => raw.replace(/\r\n?/g, "\n").trim() || null;
export function markPasted(words: string | null): void { pasted = words; }
export function takePasted(): string | null { const p = pasted; pasted = null; return p; }
/** The line-break marks Notes, Word and some pages use, as real new lines: a text box draws the others as nothing. */
export const plainBreaks = (raw: string): string => raw.replace(/\r\n|[\r\v\f\u0085\u2028\u2029]/g, "\n");
