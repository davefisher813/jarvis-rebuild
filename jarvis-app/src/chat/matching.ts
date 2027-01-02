// WHICH OF HIS THINGS THE WORDS NAME (26 December 2026). "The plumber thing", "the monthly report", "take my vitamins": matched against the names
// he gave them, by the words that carry meaning. Never a guess: more than one fits and the caller asks; none fits and there is none.
//
// `sure` is what a thing told as news needs before anything of his is touched ("I made dinner" is not "Make Dinner Reservation"): his words are
// the whole name, or they stop where the name's own thought stops.
//
// Pure.
import { oneOff } from "./stems";

export interface Named<T> { row: T; sure: boolean; exact: boolean }

const FILLER = new Set("my the that this our a an thing task tasks todo note notes reminder event one ones with w for at on of from about to in into and or by up out off some his her their your please all item list again just also".split(" "));
/** Words after which a name goes on about something else: "Call Mom About the Trip" is still calling mom. */
const TAIL = new Set("about for to with at on by and before after from in of re regarding because so if when until".split(" "));

const plain = (s: string) => s.toLowerCase().replace(/[\u2019']s\b/g, "").replace(/[\u2019']/g, "").replace(/[^a-z0-9$#.]+/g, " ").replace(/\.(?!\d)/g, " ").trim();
/** One word or two, it is the same thing: "the Maddie pickup" is "Pick Up Maddie". */
const AS_TWO = /\b(pick|drop|clean|check|set|sign|follow|line|warm|back|work|cook|tune|make|take)-?(up|off|out)\b/g;
const every = (s: string) => plain(s).replace(AS_TWO, (all, a: string, b: string) => (/^(?:lineup|warmup|backup|workout|cookout|makeup|takeout|takeoff)$/.test(all) ? all : `${a} ${b}`)).split(/\s+/).filter(Boolean);
export const meaning = (s: string): string[] => every(s).filter((w) => (w.length > 1 || /\d/.test(w)) && !FILLER.has(w));
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:ies)$/, "y").replace(/(?:ing|es|s|ed)$/, "") : w);
/** A letter out of place in a long word: "excercises". Looked at only when nothing of his fits as he wrote it. */
const slip = (a: string, b: string) => a.length > 5 && b.length > 5 && oneOff(stem(a), stem(b));
const same_ = (a: string, b: string) => a === b || stem(a) === stem(b) || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));

/** How `query` names `name`, or null when it does not. */
export function namedBy(query: string, name: string, near = false): { sure: boolean; exact: boolean; less?: true } | null {
  const same = near ? (a: string, b: string) => same_(a, b) || slip(a, b) : same_;
  const q = meaning(query), n = every(name), nm = meaning(name);
  if (!q.length || !nm.length) return null;
  const all = (words: string[]) => words.length > 0 && words.every((w) => n.some((x) => same(w, x)));
  if (q.length === nm.length && q.every((w, i) => same(w, nm[i]!))) return { sure: true, exact: true };
  const ends = (words: string[]) => {
    let at = -1;
    for (const w of words) at = Math.max(at, n.findIndex((x) => same(w, x)));
    const next = n[at + 1];
    return !next || TAIL.has(next);
  };
  if (all(q)) return { sure: ends(q), exact: false };
  // Said with a word of his own in front ("take my vitamins" for Vitamins, "send Josh the email about Friday" for Email Josh About Friday).
  const rest = q.slice(1);
  if (rest.length && rest.length === nm.length && rest.every((w, i) => same(w, nm[i]!))) return { sure: true, exact: false, less: true };
  if (rest.length >= 2 && all(rest)) return { sure: ends(rest), exact: false, less: true };
  return null;
}

/** The rows his words name: the ones that are exactly it when there are any, then the ones every word of his fits, else every one that fits. "The spring
 *  practice plan" is Write Spring Practice Plan, and was asked about because Send Practice Plan to Chris has all of it but the spring. */
export function whichNamed<T>(query: string, rows: readonly T[], name: (r: T) => string): Named<T>[] {
  const found = (near: boolean) => rows.flatMap((row) => { const m = namedBy(query, name(row), near); return m ? [{ row, sure: m.sure, exact: m.exact && !near, less: !!m.less }] : []; });
  const hits = found(false), all = hits.length ? hits : found(true), exact = all.filter((h) => h.exact), whole = all.filter((h) => !h.less);
  return (exact.length ? exact : whole.length ? whole : all).map(({ row, sure, exact: e }) => ({ row, sure, exact: e }));
}
