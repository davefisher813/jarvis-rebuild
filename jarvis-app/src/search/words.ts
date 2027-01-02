// WORDS, NOT ONE EXACT PHRASE, AND ONE SLIP FORGIVEN (the standard audit of 22 December 2026: every phone's search finds "weekly groceries"
// from "groceries weekly" and "dentist" from "dentsit"; ours found neither). Every word asked must be in the same field, in any order. Only
// when that finds nothing at all is a near miss looked for, and only on words long enough for a near miss to mean something.
export type Reads = (text: string) => boolean;
const WORD = /[^\p{L}\p{N}]+/u;

/** One slip apart (two in a long word): a letter wrong, missing, extra, or two swapped. */
export function nearWord(asked: string, word: string): boolean {
  const most = asked.length >= 8 ? 2 : 1;
  // Keep the initial fixed. A single leading substitution can turn an unrelated record into the only answer.
  if (asked[0] !== word[0]) return false;
  // A near miss is for words, never a different bill amount, address or reference number.
  if (asked.length > 64 || Math.abs(asked.length - word.length) > most || !/^\p{L}+$/u.test(asked) || !/^\p{L}+$/u.test(word)) return false;
  let before: number[] = [], last = Array.from({ length: word.length + 1 }, (_, i) => i);
  for (let i = 1; i <= asked.length; i++) {
    const row = [i];
    for (let j = 1; j <= word.length; j++) {
      const same = asked[i - 1] === word[j - 1] ? 0 : 1;
      let d = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + same);
      if (i > 1 && j > 1 && asked[i - 1] === word[j - 2] && asked[i - 2] === word[j - 1]) d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
    }
    before = last; last = row;
  }
  return last[word.length]! <= most;
}

export function reader(query: string, near: boolean): Reads {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return (text) => {
    const t = text.toLowerCase();
    let own: string[] | null = null;
    return words.every((w) => t.includes(w) || (near && w.length >= 4 && (own ??= t.split(WORD)).some((x) => nearWord(w, x))));
  };
}


/** A list keeps its own scope and order. Only try spelling corrections when the whole list has no literal result. */
export function filterWords<T>(rows: readonly T[], query: string, text: (row: T) => string): T[] {
  const match = (near: boolean) => {
    const reads = reader(query, near);
    return rows.filter((r) => reads(text(r)));
  };
  const exact = match(false);
  return exact.length ? exact : match(true);
}

/** A page's name outranks its aliases, then partial matches and words in another order. */
export function placesFor<T extends { label: string; also?: string }>(lines: T[], query: string): T[] {
  const words = query.trim().toLowerCase();
  const starts = (text?: string) => text && (" " + text.toLowerCase()).includes(" " + words);
  const rank = (l: T) => starts(l.label) ? 0 : starts(l.also) ? 1 : l.label.toLowerCase().includes(words) ? 2 : 3;
  return filterWords(lines, words, (l) => l.label + " " + (l.also ?? "")).sort((a, b) => rank(a) - rank(b));
}
