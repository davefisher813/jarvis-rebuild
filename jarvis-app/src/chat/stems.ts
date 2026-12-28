// ONE WORD, HOWEVER IT ENDS (28 December 2026). "Taking" and "take", "lessons" and "lesson", "ordered" and "order" are one word to anybody. Used wherever two
// wordings of a thing are put beside each other: whose words a change is made of (tools/own.ts) and what a reading left out (accounted.ts). Pure.

const flat = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
/** The words of a line. A clock, a price and a date stay whole. */
export const wordsIn = (s: string): string[] => flat(s).match(/[a-z0-9][a-z0-9'$%.:/-]*[a-z0-9%]|[a-z0-9]/g) ?? [];
export const stem = (w: string): string => {
  let t = w.replace(/'s$|s'$|'$/, "").replace(/[^a-z0-9]/g, "");
  // "1099s" is more than one 1099, and "1100" is not 110.
  if (/\d/.test(t)) return t.replace(/(?<=\d)s$/, "");
  if (t.length > 4) t = t.replace(/(?:ies|ied)$/, "y").replace(/(?:ing|ed|es)$/, "").replace(/(?<!s)s$/, "").replace(/([^aeiou])\1$/, "$1").replace(/e$/, "");
  else if (t.length > 3) t = t.replace(/(?<!s)s$/, "").replace(/e$/, "");
  return t;
};
/** One letter apart, which is how a phone writes down a name it does not know ("the hanger" for The Hangar). */
export function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0, j = 0, off = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++off > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return off + (a.length - i) + (b.length - j) <= 1;
}
/** The same word, near enough: the one begins with the other ("photo", "photographer"), or they are a letter apart. */
export const alike = (a: string, b: string): boolean => a === b || (a.length >= 4 && b.startsWith(a)) || (b.length >= 4 && a.startsWith(b)) || (a.length >= 5 && b.length >= 5 && oneOff(a, b));
