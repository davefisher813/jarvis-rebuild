// A NAME SPELLED THE WAY HE PUT IT RIGHT (W8, Dave's ruling relayed 1 January 2027: "corrections stick. A fix Dave makes to a translation, a label, or a name's spelling is
// remembered as his standing rule, shown and editable, never silently generalised beyond its scope").
//
// "It's spelled Kerrigan", said of a task his phone had written down as Carrigan, put that one task right, and the next line he dictated said Carrigan again. Now it is a rule
// of his: one name for one name, whole words only. It is kept with everything else he corrected (rules/), listed under What It Remembers in his own two words, and changed or
// forgotten there.
//
// It is never used where that spelling is somebody's own: one of his people, or a first name with another surname behind it. What he typed stays in the conversation as he typed
// it. This is only how it is read.
//
// Pure.
import { soundsLike } from "../chat/stems";
import { titleCase } from "../shared/casing";

export const SPELLING_SCOPE = "name.spelling";
export interface Spelling { from: string; to: string }

const PART = "\\p{L}[\\p{L}'\\u2019-]*", A_NAME = new RegExp(`^${PART}(?:\\s+${PART}){0,2}$`, "u");
/** Names that are also words he uses every day. Written small they are the word, and nobody's name. */
const ALSO_A_WORD = new Set(("will mark bill may june april august art grace hope joy faith rose drew frank rich chase grant pat rob gene ray jack jean dean lane dale glen cliff penny ruby amber dawn eve summer autumn holly ivy lily daisy violet olive "
  + "sunny chance hunter mason cooper carter parker porter taylor tyler baker cook miller king prince major guy buddy angel christian max sue barb gay dick peg bud stew wade ford lance skip chip trip van doc coach mom dad love page brook sandy misty "
  + "stormy bob don ken kit josh john matt miles reed reid cash").split(" "));
/** Words that are nobody's name however they are written. A rule about one of these would change what he says every day. */
const NEVER = new Set(("the and for with from about this that these those them they there here have has had not you your mine ours his her hers its our out off over under into onto before after today tomorrow tonight yesterday morning afternoon evening night noon "
  + "midnight week weekend month year day days hour hours minute minutes monday tuesday wednesday thursday friday saturday sunday january february march october november december september july task tasks note notes event events reminder reminders list lists call "
  + "text email buy pay send get pick drop move cancel delete remove finish make put add take bring check book order print sign meet meeting practice game lesson session dinner lunch breakfast milk bread eggs").split(" "));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const low = (s: string) => s.trim().toLowerCase().replace(/\u2019/g, "'");
/** One of his people is called that: by the whole of it, or by one part of their name. */
const theirs = (people: readonly string[], name: string) => people.some((p) => low(p) === low(name) || (!/\s/.test(name.trim()) && low(p).split(/\s+/).includes(low(name))));

/** A short name, as it is heard: "John" and Jon, "Kym" and Kim, "Sarah" and Sara, "Eric" and Erik. Every vowel has to be there: "Tim" and Tom are two people. */
const shortly = (w: string) => w.replace(/[^a-z]/g, "").replace(/^ch(?=r)/, "k").replace(/ph/g, "f").replace(/ck/g, "k").replace(/c(?=[eiy])/g, "s").replace(/c(?!h)/g, "k").replace(/(?<=[a-z])h(?=[^aeiouy]|$)/g, "").replace(/([a-z])\1+/g, "$1").replace(/y/g, "i");
const sameToTheEar = (a: string, b: string) => soundsLike(a, b) || (a[0] !== undefined && shortly(a) === shortly(b) && shortly(a).length >= 3);

/** What is worth keeping of a name he put right, or null. `said`: he said outright that it was how it is spelled. Without that it has to be the same name to the ear: "Kerrigan, not
 *  Carrigan" is, and "I meant Marco" under Lunch with Mario is somebody else. */
export function spellingFix(wrong: string, right: string, o: { said?: boolean; people?: readonly string[] } = {}): Spelling | null {
  const from = titleCase(wrong.trim().replace(/['\u2019]s$/i, "")), to = titleCase(right.trim().replace(/['\u2019]s$/i, ""));
  if (!A_NAME.test(from) || !A_NAME.test(to) || from.length < 3 || to.length < 3 || low(from) === low(to)) return null;
  const words = (s: string) => low(s).split(/\s+/);
  if (words(from).length !== words(to).length || [...words(from), ...words(to)].some((w) => NEVER.has(w))) return null;
  // That spelling is right for somebody he has, so it cannot be wrong everywhere.
  if (theirs(o.people ?? [], from)) return null;
  return o.said || words(from).every((w, i) => w === words(to)[i] || sameToTheEar(w, words(to)[i]!)) ? { from, to } : null;
}

/** Where each of them ends up: put right twice, the last one is how it is spelled. Two that answer each other leave both alone. */
function settled(rules: readonly Spelling[]): Spelling[] {
  const next = new Map(rules.map((r) => [low(r.from), r.to] as const));
  return rules.flatMap((r) => {
    const seen = new Set([low(r.from)]);
    let to = r.to;
    while (next.has(low(to))) { if (seen.has(low(to))) return []; seen.add(low(to)); to = next.get(low(to))!; }
    return [{ from: r.from, to }];
  });
}

/** He is talking about the letters themselves, and what he says stays as he says it. */
const ABOUT_LETTERS = /\bspel(?:l|t|ling)/i;
const A_DAY = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;

/** His words with every name spelled the way he put it right. `people`: the names he has now. */
export function respelled(text: string, rules: readonly Spelling[], people: readonly string[] = []): string {
  if (!rules.length || ABOUT_LETTERS.test(text)) return text;
  let t = text;
  for (const r of settled(rules)) {
    if (theirs(people, r.from)) continue;
    t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}@._/'\\u2019-])${esc(r.from)}(?![\\p{L}\\p{N}@_/-]|\\.\\p{L}|['\\u2019](?!s\\b)\\p{L})`, "giu"), (was: string, at: number, whole: string) => {
      // "Mark it done" is no Marc. Written as a name in the middle of a line, it is.
      if (ALSO_A_WORD.has(low(was)) && (!/^\p{Lu}/u.test(was) || !whole.slice(0, at).trim() || /[.!?\n]\s*$/.test(whole.slice(0, at)))) return was;
      // "Brian Smith", with the rule about a Brian who is a Bryan: somebody with a name of their own.
      const then = /^(?:['\u2019]s)?\s+(\p{Lu}\p{Ll}[\p{L}'\u2019-]*)/u.exec(whole.slice(at + was.length));
      if (!/\s/.test(r.from) && then && !/^['\u2019]s/.test(whole.slice(at + was.length)) && !A_DAY.test(then[1]!)) return was;
      return r.to;
    });
  }
  return t;
}
