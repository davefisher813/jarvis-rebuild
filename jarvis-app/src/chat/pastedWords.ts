// PASTED WORDS STAY PASTED (22 December 2026). Words he pastes may be somebody else's, so what they would save is shown first. The home
// box hands its words to Chat; this carries the one fact Chat cannot see, that some of them were pasted. Read once, then gone.
let pasted: string | null = null;
export const cleanPaste = (raw: string): string | null => raw.replace(/\r\n?/g, "\n").trim() || null;
export function markPasted(words: string | null): void { pasted = words; }
export function takePasted(): string | null { const p = pasted; pasted = null; return p; }
/** Pasted words he put right in a place or two are pasted words still: at least half of what he sends stood in them. */
export function mostlyPasted(text: string, was: string): boolean {
  const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const had = new Set(words(was)), now = words(text);
  return now.length > 0 && now.filter((w) => had.has(w)).length * 2 >= now.length;
}
/** The line-break marks Notes, Word and some pages use, as real new lines: a text box draws the others as nothing. */
export const plainBreaks = (raw: string): string => raw.replace(/\r\n|[\r\v\f\u0085\u2028\u2029]/g, "\n");
