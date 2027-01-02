// WHAT HE SAYS ABOUT WHAT WAS JUST DONE (31 December 2026). "Take off the printer one", "undo the dentist", "I meant Marco", "it's spelled Kim", "make that a note",
// "put it back", "not that one, the other one". Each was read as something new: a task called Undo the Dentist, one called Make That a Note, and the whole of
// Lunch with Kim renamed Marco. Said right after a change they are about that change, and none of them is ever the name of a thing.
//
// Pure: the words only. Which record it is, and what is done to it, is settled by the caller (oneThing.ts, aboutJustDone).
import { titleCase } from "../shared/casing";
import { meaning } from "./matching";

export type Kind = "task" | "note" | "event" | "reminder" | "fact";
export type JustDone =
  /** Take back one of them, by name. */
  | { do: "undo"; name: string; /** Said of something he added, and never of a change to one that was there. */ added?: true }
  /** It should be the other kind of thing. */
  | { do: "kind"; to: Kind }
  /** Part of its name is wrong. `from`: the words he says are wrong. `spelled`: the letters are, and it is the same word. */
  | { do: "name"; to: string; from?: string; spelled?: true; /** Only a name and a word that says something was wrong: it may be the other one he means. */ loose?: true; /** "It's Marco": only for somebody he knows. */ known?: true }
  | { do: "redo" }
  /** It is not done after all. */
  | { do: "untick" }
  /** The change was meant for the other of the two. `name`: he said which. */
  | { do: "other"; name?: string }
  | { do: "place"; to: string }
  /** The same once more, this many days on. */
  | { do: "again"; days: number };

const LEAD = /^(?:(?:no|nope|nah|actually|sorry|wait|oh|oops|whoops|hey|ok|okay|and|so|but|um+|uh+|my\s+bad|hold\s+on|please|can\s+you|could\s+you|you\s+can|you\s+could|just|now)\b[,.!;:\s]*(?:-+\s*)?)+/i;
const POINTS = /^(?:it|that|this|them|those|these|all|everything|both|one|(?:that|this|the)\s+(?:one|last\s+one|last|change)|(?:the\s+)?(?:last|first|second|third|other)(?:\s+(?:one|change|thing))?|all\s+(?:of\s+)?(?:it|that|them|those|\d+)|changes?)$/i;
const KINDS: [RegExp, Kind][] = [[/^(?:task|to[- ]?do)$/i, "task"], [/^note$/i, "note"], [/^(?:event|calendar\s+event|appointment)$/i, "event"], [/^reminder$/i, "reminder"], [/^(?:fact|memory)$/i, "fact"]];
const KIND = "(?:an?\\s+)?(?:(?:regular|normal|plain|calendar)\\s+)?(task|to[- ]?do|note|event|appointment|reminder)";
const THAT = "(?:it|that|this|that\\s+one|this\\s+one|that\\s+last\\s+one|the\\s+last\\s+one)";
const kindOf = (w: string): Kind | null => KINDS.find(([r]) => r.test(w.trim()))?.[1] ?? null;
const AS_KIND = [
  new RegExp(`^(?:make|turn|change|switch|convert|save|keep|put|log|file|store)\\s+${THAT}\\s+(?:(?:in)?to\\s+|as\\s+|down\\s+as\\s+|be\\s+)?${KIND}(?:\\s+instead)?$`, "i"),
  new RegExp(`^${THAT}(?:['\\u2019]s|\\s+(?:is|was|should(?:\\s+have)?(?:\\s+be(?:en)?)?|should['\\u2019]?ve\\s+been|needs\\s+to\\s+be|was\\s+(?:supposed|meant)\\s+to\\s+be))\\s+(?:(?:supposed|meant)\\s+to\\s+be\\s+)?(?:actually\\s+|really\\s+)?${KIND}(?:\\s+instead|\\s*,?\\s+not\\s+an?\\s+[a-z -]+)?$`, "i"),
  new RegExp(`^i\\s+(?:meant|wanted|want)\\s+${THAT}\\s+(?:as|to\\s+be)\\s+${KIND}$`, "i"),
  new RegExp(`^(?:i\\s+(?:meant|wanted|want)\\s+(?:${THAT}\\s+(?:as|to\\s+be)\\s+)?)?${KIND}\\s*,?\\s+not\\s+an?\\s+(?:task|to-?do|note|event|appointment|reminder|fact|memory)$`, "i"),
];
/** "Put that on my list", "that's something I need to do": a thing to do, said of a note. */
const IN_NOTES = new RegExp(`^(?:put|add|keep|save|stick)\\s+${THAT}\\s+(?:in|into|with|to)\\s+(?:my|the)\\s+notes$`, "i");
const TO_DO = new RegExp(`^(?:(?:put|add|get|stick)\\s+${THAT}\\s+(?:on|to|onto|in)\\s+(?:my|the)\\s+(?:to[- ]?do\\s+)?(?:list|tasks|to[- ]?dos?)|(?:i|we)\\s+(?:need|have|got)\\s+to\\s+do\\s+${THAT}|${THAT}(?:['\\u2019]s|\\s+is)\\s+(?:something|a\\s+thing)\\s+(?:i|we)\\s+(?:need|have)\\s+to\\s+do)$`, "i");
/** One of those he just added, and does not want. */
const NOT_THAT = /^(?:the\s+|that\s+)?(\S.*?)\s+one\s+can\s+go$|^(?:forget|skip|kill|drop|cancel|delete|remove|leave\s+out|leave|never\s*mind|not)\s+(?:about\s+)?(?:the\s+|my\s+)?(.+?)(?:\s+(one|out|off))?$|^(?:i|we)\s+(?:don['\u2019]?t|do\s+not|won['\u2019]?t)\s+(?:need|want)\s+(?:the\s+|my\s+|to\s+)?(.+?)(?:\s+one)?(?:\s+any\s?more)?$|^(?:get|take)\s+(?:the\s+|my\s+)?(.+?)(?:\s+one)?\s+off\s+(?:there|it|of\s+there|(?:my|the)\s+list)$|^(?:everything|all(?:\s+of\s+(?:it|them|those))?)\s+(?:but|except|besides)\s+(?:for\s+)?(?:the\s+)?(.+?)(?:\s+one)?$/i;
const AWAY = /^(?:undo|scrap|nix|scratch|ditch|lose)\s+(.+)$|^take\s+(?:off|out|back|away)\s+(.+)$|^take\s+(.+?)\s+(?:off|out|back|away)$|^(?:delete|remove|drop|cancel|get\s+rid\s+of)\s+(.+?\s+one)$/i;
const WORD = "(?!(?:and|or|but)\\b)[\\p{L}][\\p{L}'\\u2019-]*", NAME = `${WORD}(?:\\s+${WORD}){0,3}`;
const LETTERS = /^(?:(?:it|that)(?:['\u2019]s|\s+is)\s+)?((?:\p{L}[-.\s]){2,}\p{L})$/u, WITH_LETTER = /\s+with\s+(?:an?\s+)?(?:double\s+)?["'\u2018]?[a-z]["'\u2019]?(?:\s+(?:and|not)\s+.{1,12})?$/i;
const SPELLED = new RegExp(`^(?:(?:it|that|his|her|their|the)(?:['\\u2019]s|\\s+(?:is|name\\s+is|name))?\\s+)?(?:actually\\s+)?(?:spelled|spelt)\\s+(?:like\\s+)?(${NAME})$`, "iu");
const IS_NOT = [
  new RegExp(`^(?:it(?:['\\u2019]s|\\s+is|\\s+was)\\s+|that(?:['\\u2019]s|\\s+is)\\s+|i\\s+(?:meant|said)\\s+|with\\s+)?(${NAME})\\s*,?\\s+not\\s+(?:with\\s+)?(${NAME})$`, "iu"),
  new RegExp(`^(?:it(?:['\\u2019]s|\\s+is|\\s+was)\\s+)?not\\s+(?:with\\s+)?(${NAME})\\s*[,;.]\\s*(?:it(?:['\\u2019]s|\\s+is)\\s+|but\\s+|with\\s+|i\\s+meant\\s+)?(${NAME})$`, "iu"),
  new RegExp(`^(?:change|switch|swap|fix|replace)\\s+(${NAME})\\s+(?:to|for|with)\\s+(${NAME})$`, "iu"),
];
const SHOULD = new RegExp(`^(?:you\\s+(?:put|wrote|said|have|had|got|heard)\\s+)?(${NAME})(?:\\s+(?:should\\s+(?:be|say|have\\s+been)|(?:is|was)\\s+(?:supposed\\s+to\\s+be|really|actually))|\\s*[,;.]?\\s+(?:but\\s+)?it(?:['\\u2019]s|\\s+(?:is|was))(?:\\s+(?:really|actually|supposed\\s+to\\s+be))?)\\s+(${NAME})$`, "iu");
/** "Just the cones and jerseys, not the printer": the one he leaves out. */
const JUST = /^(?:just|only)\s+.+?[,\s]+(?:not|and\s+not|without)\s+(?:the\s+)?(.+?)(?:\s+one)?$/i;
const MEANT = new RegExp(`^(?:i\\s+(?:meant|mean)|(?:it\\s+)?(?:should\\s+(?:be|say|have\\s+(?:been|said))|was\\s+supposed\\s+to\\s+be))\\s+(?:with\\s+|for\\s+)?(${NAME})$`, "iu");
const REDO = /^(?:i\s+did(?:n['\u2019]?t|\s+not)\s+mean\s+to\s+(?:undo|do|delete|cancel|remove)\s+(?:it|that|this)|redo(?:\s+(?:it|that))?|(?:put|bring|add)\s+(?:it|that|them|those)\s+(?:back|again)(?:\s+(?:on|in))?(?:\s+(?:my|the)\s+(?:list|calendar))?|(?:undo|reverse|cancel)\s+(?:the|that)\s+undo|i\s+(?:do\s+|did\s+)?(?:still\s+)?want(?:ed)?\s+(?:it|that|them|those)(?:\s+(?:back|after\s+all))?|(?:never\s*mind[,\s]+)?(?:keep|leave)\s+(?:it|that|them|those)(?:\s+after\s+all)?)$/i;
/** "Wait, not yet", "no, I didn't", "it's not done yet", "I haven't actually". */
const NOT_YET = /^(?:not\s+(?:done\s+)?yet|not\s+(?:actually\s+)?done(?:\s+(?:yet|actually))?|(?:it|that|this|they|those)(?:['\u2019]s|['\u2019]re|\s+is|\s+are|\s+was|\s+were)?\s*(?:n['\u2019]?t|\s+not)\s+(?:actually\s+|really\s+|all\s+)?(?:done|finished|complete)(?:\s+yet)?|(?:i|we)\s+(?:(?:actually|really|still)\s+)*(?:did\s*n['\u2019]?t|did\s+not|have\s*n['\u2019]?t|have\s+not|never\s+did)(?:\s+(?:actually\s+)?(?:do|done|finish(?:ed)?|get\s+to|gotten\s+to)\s+(?:it|that|them|those))?(?:\s+(?:yet|actually|though))*)$/i;
const OTHER = /^(?:(?:that(?:['\u2019]s|\s+(?:is|was))\s+)?(?:the\s+)?wrong\s+one|(?:not\s+(?:that|this)(?:\s+one)?|wrong\s+one)[,.;:\s-]*(?:(?:i\s+meant|but|it['\u2019]?s|do|move|change)\s+)?(?:the\s+)?(?:other(?:\s+one)?|(.+?)(?:\s+one)?)|(?:i\s+meant\s+|move\s+|change\s+|do\s+)?the\s+other\s+one(?:\s+(?:instead|not\s+(?:that|this)(?:\s+one)?))?)$/i;
const PLACE = /^(?:(?:it|that|this)(?:['\u2019]s|\s+is|['\u2019]ll\s+be|\s+will\s+be)\s+(?:over\s+)?(?:at|in)|(?:at|the\s+(?:place|location|address)\s+is|(?:location|place|address|where)\s*(?:is|:)))\s+(\S.{1,70})$/i;
/** "And the week after too", "one more the week after": nothing in it but that, and small words. */
const AFTER = /\b(?:the\s+|a\s+)?(?:(week|day)\s+(?:after(?:\s+that)?|later)|(?:following|next)\s+(week|day))\b/i, ONCE_MORE = /\b(?:same|again|too|also|as\s+well|one\s+more|another(?:\s+one)?)\b/i;
const AGAIN = /^(?:do\s+)?(?:the\s+)?same(?:\s+(?:thing|one|again|deal|time|exact\s+thing))*(?:\s+(?:for|on))?\s+(?:the\s+)?(week\s+after(?:\s+that)?|(?:next|following)\s+week|week\s+later|a\s+week\s+later|day\s+after(?:\s+that)?|(?:next|following)\s+day)(?:\s+(?:too|as\s+well|also))?$/i;
const WRONGED = /^\W*(?:i\s+said|no|nope|nah|sorry|oops|whoops|wait|actually|wrong|typo|fix|make\s+(?:it|that)|my\s+bad)\b|\b(?:sorry|i\s+mean|i\s+meant|my\s+bad|typo)\W*$|\bi\s+mean(?:t)?\b|\bspell(?:ing|ed)\b|\bshould\s+(?:be|say)\b|\bsupposed\s+to\s+be\b|^\W*it(?:['\u2019]s|\s+(?:is|was))\s+with\b/i;
const MARKS = /\b(?:i\s+said|supposed\s+to\s+be|no|nope|nah|sorry|oops|whoops|wait|actually|my\s+(?:bad|mistake)|wrong(?:\s+(?:person|name|one|guy|kid|spelling))?|typo|fix(?:\s+(?:the|that|its))?(?:\s+(?:spelling|name|typo))?|spelling|spelled|make\s+(?:it|that)|i\s+mean(?:t)?|(?:it|that)(?:['\u2019]s|\s+(?:is|was|should\s+(?:be|say)))|should\s+(?:be|say)|with|the|a|an|my|to|say|be|one|please|not\s+(?:him|her|them|that|that\s+one))\b/gi;
/** Talk that has a place's shape. */
const NO_PLACE = /^(?:risk|trouble|progress|time|stake|least|most|first|last|once|all|the\s+(?:moment|way|works|end|beginning|top|bottom|same\s+time)|my\s+(?:head|opinion|way)|it|that|this|there|here|process)\b/i;

export function readJustDone(raw: string): JustDone | null {
  const whole = raw.trim().replace(/[.!\s]+$/, "");
  if (!whole || whole.length > 110 || /[\n?]/.test(whole)) return null;
  let t = whole.replace(LEAD, "").replace(/[,\s]+(?:please|thanks|thank\s+you|instead|sorry|my\s+bad|oops)$/i, (m) => (/instead/i.test(m) ? m : "")).trim();
  // "No, the other one" keeps the word that says something is wrong.
  if (!t) return null;
  if (REDO.test(t)) return { do: "redo" };
  if (NOT_YET.test(t)) return { do: "untick" };
  const other = OTHER.exec(t);
  if (other && !/^(?:it|that|this|him|her|them|now|today|yet|again|bad|good|what\b.*)$/i.test(other[1] ?? "x")) return { do: "other", ...(other[1] && !/^other$/i.test(other[1]) ? { name: other[1] } : {}) };
  t = t.replace(/\s+instead$/i, "");
  for (const r of AS_KIND) { const m = r.exec(whole.replace(LEAD, "")), to = m && kindOf(m[1]!); if (to) return { do: "kind", to }; }
  if (TO_DO.test(t)) return { do: "kind", to: "task" };
  if (IN_NOTES.test(t)) return { do: "kind", to: "note" };
  const letters = LETTERS.exec(t), one = t.replace(WITH_LETTER, "");
  if (letters) return { do: "name", to: titleCase(letters[1]!.replace(/[^\p{L}]/gu, "").toLowerCase()), spelled: true };
  const spelled = SPELLED.exec(t) ?? (one !== t ? new RegExp(`^(?:(?:it|that)(?:['\u2019]s|\\s+is)\\s+)?(${NAME})$`, "iu").exec(one) : null);
  if (spelled) return { do: "name", to: spelled[1]!, spelled: true };
  const just = JUST.exec(whole);
  if (just) return { do: "undo", name: just[1]!, added: true };
  const [is, not, swap] = IS_NOT.map((r) => r.exec(t));
  if (is) return { do: "name", to: is[1]!, from: is[2]! };
  if (not) return { do: "name", to: not[2]!, from: not[1]! };
  if (swap) return { do: "name", to: swap[2]!, from: swap[1]! };
  const should = SHOULD.exec(t);
  if (should && !/^(?:(?:the\s+)?wrong\b.*|it|that|this|there|here|i|he|she|they|we|you)$/i.test(should[1]!)) return { do: "name", to: should[2]!, from: should[1]! };
  const meant = MEANT.exec(t);
  if (meant) return { do: "name", to: meant[1]!, loose: true };
  const again = AGAIN.exec(t), then = again ? null : AFTER.exec(whole);
  if (again) return { do: "again", days: /day/i.test(again[1]!) ? 1 : 7 };
  if (then && ONCE_MORE.test(whole) && !whole.replace(then[0], " ").replace(/\b(?:and|the|do|it|that|this|thing|time|one|more|another|same|again|too|also|as|well|for|on|please|then|ok|okay|yeah|in|put|add|exact)\b/gi, " ").replace(/[^\p{L}\p{N}]+/gu, "")) return { do: "again", days: /day/i.test(then[1] ?? then[2]!) ? 1 : 7 };
  const away = AWAY.exec(t), name = (away?.[1] ?? away?.[2] ?? away?.[3] ?? away?.[4])?.trim();
  if (name && !POINTS.test(name) && meaning(name).length) return { do: "undo", name: name.replace(/\s+one$/i, "") };
  const drop = NOT_THAT.exec(t), dropped = (drop?.[1] ?? drop?.[2] ?? drop?.[4] ?? drop?.[5] ?? drop?.[6])?.trim();
  // "Cancel the dentist" is a cancel like any other, and is asked about. "Cancel the dentist one" is about the ones he just said.
  if (dropped && !POINTS.test(dropped) && meaning(dropped).length && !(/^(?:cancel|delete|remove|drop|skip|kill|leave)\b/i.test(t) && !/\b(?:one|out)$/i.test(t) && !/^leave\s+out\b/i.test(t))) return { do: "undo", name: dropped.replace(/^(?:the|that)\s+/i, ""), added: true };
  // THE NET UNDER THE SHAPES: a name, and a word that says something was wrong. "Oops, Marco", "Marco I mean", "typo, Marco", "sorry, the haircut".
  const left = WRONGED.test(whole) ? whole.replace(MARKS, " ").replace(/[^\p{L}\p{N}'\u2019\s-]+/gu, " ").replace(/\s+/g, " ").trim() : "";
  if (left && new RegExp(`^${NAME}$`, "u").test(left)) return { do: "name", to: left, loose: true };
  const place = PLACE.exec(t);
  if (place && !NO_PLACE.test(place[1]!) && /[a-z]{2}/i.test(place[1]!)) return { do: "place", to: place[1]!.trim() };
  const its = new RegExp(`^(?:it|that)(?:['\u2019]s|\\s+is)\\s+(?:for\\s+)?(${NAME})$`, "iu").exec(t);
  if (its) return { do: "name", to: its[1]!, loose: true, known: true };
  return null;
}

/** How many letters apart two words are. */
export function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length]!;
}
const words = (s: string) => [...s.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu)].map((m) => ({ w: m[0], at: m.index!, end: m.index! + m[0].length }));
const bare = (w: string) => w.toLowerCase().replace(/['\u2019]s$/, "");

const NO_NAME = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|christmas|easter|thanksgiving|ok|okay|yes|no|i|god|jesus|damn|shit|really|seriously|thanks|great|good|fine|sure|true|right|wrong)\b/i;
/** Its name with the part he says is wrong put right, or null when nothing in it is that part. `people`: the names he knows. `wrong`: what was there. */
export function putName(title: string, r: { to: string; from?: string; spelled?: true; loose?: true; known?: true }, people: readonly string[]): { title: string; wrong: string } | null {
  const all = words(title), to = titleCase(r.to.trim()), n = words(r.to).length;
  const swap = (i: number, len: number) => { const a = all[i]!, z = all[i + len - 1]!, was = title.slice(a.at, z.end), own = /['\u2019]s$/i.exec(was)?.[0] ?? ""; return { title: titleCase(`${title.slice(0, a.at)}${to}${own && !/['\u2019]s$/i.test(to) ? own : ""}${title.slice(z.end)}`), wrong: was.replace(/['\u2019]s$/i, "") }; };
  if (r.from) {
    const f = words(r.from).map((x) => bare(x.w));
    for (let i = 0; i + f.length <= all.length; i++) if (f.every((w, j) => bare(all[i + j]!.w) === w)) return swap(i, f.length);
    return null;
  }
  if (r.spelled) {
    // The word closest to how he spells it, and never one that is only a little like it.
    const said = r.to.toLowerCase(), near = all.flatMap((x, i) => { const w = all.slice(i, i + n).map((y) => bare(y.w)).join(" "), d = i + n <= all.length ? apart(w, said) : 99; return d > 0 && d <= Math.max(1, Math.floor(said.length / 3)) ? [{ i, d }] : []; }).sort((a, b) => a.d - b.d);
    return near.length && (near.length === 1 || near[0]!.d < near[1]!.d) ? swap(near[0]!.i, n) : null;
  }
  // What is in it already is not what is wrong with it.
  if (r.loose && words(r.to).some((x) => all.some((y) => bare(y.w) === bare(x.w)))) return null;
  // "I meant Marco": one person's name for another's, when there is one in it.
  const known = people.flatMap((p) => [p.toLowerCase(), p.split(/\s+/)[0]!.toLowerCase()]);
  if (!known.includes(r.to.toLowerCase()) && !((!r.known || all.some((x) => /^with$/i.test(x.w))) && !NO_NAME.test(r.to) && n <= 2 && words(r.to).every((x) => /^\p{Lu}/u.test(x.w)))) return null;
  for (const len of [2, 1]) for (let i = 0; i + len <= all.length; i++) if (known.includes(all.slice(i, i + len).map((x) => bare(x.w)).join(" "))) return swap(i, len);
  // Nobody he knows is in it, and what comes last is who it is with.
  const at = all.findIndex((x) => /^with$/i.test(x.w)), rest = at < 0 ? 0 : all.length - at - 1;
  return at >= 0 && rest > 0 && rest <= 2 ? swap(at + 1, rest) : null;
}

/** "Add buy cones, actually never mind": all of it is taken back before it was ever done. "Tell Kim never mind" and "I'll never forget it" are not that. */
const TOOK = /^(\S.*?\S)(?:\s*[,;.\u2026\p{Pd}]+\s*((?:(?:actually|no|oh|wait|ugh|eh|nah|well|ok|okay|you\s+know\s+what|on\s+second\s+thoughts?)[,.\s]+)*)|\s+((?:(?:actually|no|oh|wait|ugh|nah|you\s+know\s+what)[,.\s]+)+)|\s+(?=never\s*mind|nvm))(?:never\s*mind(?:\s+(?:that|it))?|nvm|(?:scratch|strike|cancel)\s+that|forget\s+(?:it|that|i\s+(?:said|asked)(?:\s+(?:that|anything|it))?)|don['\u2019]?t\s+(?:do\s+(?:that|it)|bother|worry\s+about\s+(?:it|that)))((?:[,.;!\s]+(?:(?:just|i['\u2019]?ll)\s+)?(?:leave\s+it(?:\s+(?:alone|as\s+is|how\s+it\s+is))?|forget\s+(?:it|that)|it['\u2019]?s\s+(?:all\s+)?(?:fine|ok|okay|good)|all\s+good|(?:i['\u2019]?m|we['\u2019]?re)\s+good|don['\u2019]?t\s+bother))*)[.!\s]*$/iu;
export function tookItBack(raw: string): boolean {
  const m = raw.length < 200 && !/[\n?]/.test(raw.trim()) ? TOOK.exec(raw.trim()) : null;
  // "Text Kim I'm late, nah never mind", "tell Marco 8 is better. Never mind, leave it": what he turned round on is his own asking. "Tell Kim never mind" is for Kim.
  const turned = !!m && m[1]!.split(/\s+/).length > 3 && (/\b(?:nah|wait|ugh|actually|you\s+know\s+what|on\s+second\s+thoughts?)\b/i.test(`${m[2] ?? ""}${m[3] ?? ""}`) || !!m[4]);
  return !!m && /\s/.test(m[1]!) && (turned || !/^(?:please\s+)?(?:tell|text|email|message|say|ask|note|write|reply|send|remember|remind(?!\s+me\b))\b/i.test(m[1]!)) && !/\b(?:don['\u2019]?t|never|can['\u2019]?t|won['\u2019]?t|to|not|let['\u2019]?s|i['\u2019]?ll)$/i.test(m[1]!);
}
