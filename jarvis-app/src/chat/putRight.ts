// A DATE PUT RIGHT, HOWEVER HE SAYS IT (31 December 2026). "The due date is Friday, not tomorrow" was read only right after a save and only in a few shapes.
// Said one line later it asked "What Time?" about something called The Due Date, and "wrong day, it's Friday" put Wrong Day on his calendar. The day he
// says is wrong is the useful half: it says which one he means, and nothing on another day is touched (oneThing.ts, puttingRight).
//
// Pure: the words only. What it means against his records is settled by the caller.
import { normalizeSpoken } from "../paste/spoken";
import { onlyWhen, readWhen } from "../paste/when";
import { looksLikeQuestion } from "./answers";
import { hourSaid } from "./eventChange";

export interface PutRight {
  /** His words for the day or clock that is right. Null: he only said what it is not. */
  right: string | null;
  /** And for the one that is not. */
  wrong: string | null;
  /** "The due date" is a task's, "the time" is a clock's, and "it" is either. */
  of: "due" | "time" | "any";
  /** The thing, where he named it. */
  name?: string;
  /** He said "the due date" or the like, or that something is wrong: it can be nothing but a date put right. */
  sure: boolean;
}

const LEAD = /^(?:no|nope|nah|actually|sorry|wait|oh|oops|whoops|hey|hmm+|ok|okay|my\s+(?:bad|mistake)|well|so|but|um+|uh+|u+gh+|a+rgh+|dang|damn|shoot|crap|man|wrong(?=\s*[,.!;:]))\b[,.!;:\s]*(?:-+\s*)?/i;
/** Said after it: "it's Friday, my bad". */
const SORRY = /[,.;\s]+(?:my\s+(?:bad|mistake)|sorry(?:\s+about\s+that)?|oops|whoops|i\s+meant|i\s+mean)$/i;
const DATE = "(?:due\\s+dates?|due\\s+days?|deadlines?|dates?|days?)", OWNED = "(?:(?:the|its|their|my|that)\\s+)?";
const IT = "(?:(?:that|this)\\s+(?:one|task)|both(?:\\s+of\\s+(?:them|those|these))?|all(?:\\s+of\\s+(?:them|those|these))?|it|that|this|they|those|these|them)";
const ASKS = /^(?:(?:can|could|would|will)\s+you\s+(?:(?:please|just)\s+)*|please\s+(?:just\s+)?)/i;
const WHOLE_GRIPE = [
  /^(?:that['\u2019]?s|that\s+(?:is|was)|it['\u2019]?s|this\s+is)\s+(?:on\s+)?(?:the\s+)?wrong(?:\s+(?:due\s+date|day|date|time|one))?\b/i,
  /^(?:the\s+)?wrong\s+(?:due\s+date|day|date|time)\b/i,
  /^(?:you|i|we)(?:['\u2019]ve)?\s+(?:got|have|had|put|wrote|said|gave)\s+(?:(?:it|that|you|them)\s+)?(?:on\s+)?(?:the\s+)?(?:wrong\s+(?:due\s+date|day|date|time)|(?:due\s+date|day|date|time)\s+wrong)\b/i,
  /^(?:(?:the|that|this|your)\s+)?(?:due\s+date|deadline|day|date|time)(?:\s+(?:on|for|of)\s+(?:it|that|this|those|them|these)(?:\s+one)?)?(?:['\u2019]s|\s+(?:is|was))\s+(?:wrong|off|not\s+right)\b/i,
  /^(?:fix|change|correct|check)\s+(?:(?:the|that|this|its)\s+)?(?:due\s+date|deadline|day|date|time)(?=\s*[,.;:])/i,
  /^that(?:['\u2019]s|\s+is)\s+not\s+(?:right|the\s+right\s+(?:day|date|due\s+date|time))\b/i,
];
const BE = "(?:['\u2019](?:s|re)(?:\\s+(?:supposed|meant)\\s+to\\s+be)?|\\s+(?:(?:is|are|was|were)\\s+(?:supposed|meant)\\s+to\\s+be|is|are|was|were|should(?:\\s+(?:all\\s+)?(?:be|say)|(?:['\u2019]ve|\\s+have)\\s+been)|(?:needs?|has|have|ought)\\s+to\\s+be|must\\s+be))";
const ISNT = "(?:\\s+(?:isn|aren|wasn|weren|shouldn)['\u2019]?t(?:\\s+(?:supposed\\s+to\\s+)?be)?|\\s+should\\s+not\\s+(?:be|say)|" + BE + "\\s+not)";
const ON = "(?:(?:all\\s+)?due\\s+)?(?:(?:on|by|for|at|to|until|till)\\s+)?";
const MOVED = "(?:(?:\\s+(?:has|have)\\s+been|\\s+(?:just\\s+)?got|\\s+was|\\s+is(?:\\s+being)?|['\u2019]s(?:\\s+been)?)?(?:\\s+just)?\\s+(?:moved|pushed|changed|bumped|shifted|extended|switched)(?:\\s+(?:back|up|out))?\\s+(?:to|until|till))";
const PUT = "(?:change|make|move|push|set|switch|swap|put|update|fix|bump|correct|shift)";
const TAIL = /[,\s]+(?:instead|please|now|actually|thanks|thank\s+you|though|then|ok|okay)$/i;

/** His words for a day or a clock and nothing else, or null. */
function whenOnly(s: string | undefined, today: string): string | null {
  let t = (s ?? "").trim().replace(/^[,.;:\s-]+|[,.;:!\s-]+$/g, "");
  for (let i = 0; i < 2; i++) t = t.replace(TAIL, "");
  if (!t || t.length > 50) return null;
  const l = normalizeSpoken(hourSaid(t)).toLowerCase().trim();
  if (/^(?:(?:again|too|also|and|the|at|on|for|from|in|by)\b\s*)*$/.test(l)) return null;
  return onlyWhen(/^\d{1,2}(?::\d{2})?$/.test(l) ? `at ${l}` : l, today) ? t : null;
}

/** The day it is not can be one that has gone: "Friday, not yesterday". */
const wrongOnly = (s: string | undefined, today: string): string | null => whenOnly(s, today) ?? (/^\s*yesterday[.,!\s]*$/i.test(s ?? "") ? "yesterday" : null);

type Who = Pick<PutRight, "of" | "name" | "sure">;
/** What he is putting right: "it", "the due date", "the due date for the report", "the report's deadline". Any other name is only a name. */
function who(s: string): Who | null {
  const t = s.trim();
  if (new RegExp(`^${IT}$`, "i").test(t)) return { of: "any", sure: false };
  if (/^(?:(?:the|its|their|my|that)\s+)?(?:start\s+)?(?:times?|hour)$/i.test(t)) return { of: "time", sure: true };
  const due = (w: string): Who["of"] => (/due|dead/i.test(w) ? "due" : "any");
  const bare = new RegExp(`^${OWNED}(${DATE})(?:\\s+(?:for|of|on)\\s+${IT})?$`, "i").exec(t);
  if (bare) return { of: due(bare[1]!), sure: true };
  const of = new RegExp(`^${OWNED}(${DATE})\\s+(?:for|of|on)\\s+(\\S.*)$`, "i").exec(t) ?? new RegExp(`^()(\\S.*?)['\u2019]s?\\s+(${DATE})$`, "i").exec(t);
  if (of) return { of: due(of[1] || of[3]!), sure: true, name: of[2]!.trim() };
  if (/^(?:i|we|he|she|you|who|what|which|there|here|today|everything|nothing|someone|anyone)$/i.test(t)) return null;
  return /^[\p{L}\d]/u.test(t) && t.length <= 80 ? { of: "any", sure: false, name: t } : null;
}

/** What is left once the wrong half is taken away: who, and the day that is right. `alone`: a bare day is enough. */
function says(s: string, today: string, alone: boolean): (Who & { right: string }) | null {
  let t = s.trim().replace(/^[,.;:\s]+|[,.;:!\s]+$/g, "").replace(LEAD, "").replace(ASKS, "");
  if (!t) return null;
  // "Wrong date, should be Friday."
  if (/^(?:should|needs?\s+to|has\s+to|must|was|is)\s/i.test(t)) t = `it ${t}`;
  // "Let's do Friday."
  const lets = alone ? whenOnly(/^let['\u2019]?s\s+(?:do|say|go\s+with|make\s+it)\s+(.+)$/i.exec(t)?.[1], today) : null;
  if (lets) return { of: "any", sure: false, right: lets };
  // "The deadline got moved to Friday", "they pushed the deadline to Friday".
  const told = new RegExp(`^(\\S.*?)${MOVED}\\s+(.+)$`, "i").exec(t), tw = told && who(told[1]!), td = tw?.sure ? whenOnly(told![2], today) : null;
  if (tw && td) return { ...tw, right: td };
  const they = /^(?:they|we|i|he|she|coach|[a-z]+)\s+(?:just\s+)?(?:moved|pushed|changed|bumped|shifted|extended|switched)\s+(?:(?:back|up|out)\s+)?(\S.*?)\s+(?:(?:back|up|out)\s+)?(?:to|until|till)\s+(.+)$/i.exec(t), yw = they && who(they[1]!), yd = yw?.sure ? whenOnly(they![2], today) : null;
  if (yw && yd) return { ...yw, right: yd };
  // "Leave the due date as tomorrow."
  const kept = /^(?:leave|keep)\s+(\S.*?)\s+(?:as|at|on|for)\s+(.+)$/i.exec(t), kw = kept && who(kept[1]!), kd = kw?.sure ? whenOnly(kept![2], today) : null;
  if (kw && kd) return { ...kw, right: kd };
  const bare = alone ? whenOnly(t.replace(/^due\s+(?:(?:on|by|for)\s+)?/i, "").replace(/^(?:on|by|for)\s+/i, ""), today) : null;
  if (bare) return { of: /^due\b/i.test(t) ? "due" : "any", sure: /^due\b/i.test(t), right: bare };
  // "Friday is the due date."
  const turned = new RegExp(`^(\\S.*?)${BE}\\s+${OWNED}(${DATE})$`, "i").exec(t), day = turned && whenOnly(turned[1], today);
  if (turned && day) return { of: /due|dead/i.test(turned[2]!) ? "due" : "any", sure: true, right: day };
  // "I meant Friday", "I said due Friday", "I need it Friday".
  const meant = new RegExp(`^i\\s+(?:meant|said|mean|(?:need|want|wanted|needed)\\s+(?:${IT}|to\\s+do\\s+${IT}))(?:\\s+to\\s+(?:say|be))?\\s+${ON}(.+)$`, "i").exec(t), m = meant && whenOnly(meant[1], today);
  if (m) return { of: /\bdue\b/i.test(t) ? "due" : "any", sure: true, right: m };
  // "Change the due date to Friday", "make it due Friday". From which day is looked at by the caller.
  const put = new RegExp(`^${PUT}\\s+(\\S.*?)\\s+(?:to\\s+be\\s+|back\\s+to\\s+|over\\s+to\\s+)?${ON}((?:\\S+\\s+){0,5}\\S+)$`, "i");
  const cuts = [...t.matchAll(/\s+/g)].map((x) => x.index!);
  if (put.test(t)) for (const at of cuts) {
    const head = t.slice(0, at), tail = t.slice(at).trim().replace(new RegExp(`^(?:to\\s+be\\s+|back\\s+to\\s+|over\\s+to\\s+)?${ON}`, "i"), ""), right = whenOnly(tail, today), w = right ? who(head.replace(new RegExp(`^${PUT}\\s+`, "i"), "")) : null;
    if (w && right) return { ...w, ...(/\bdue\b/i.test(t) ? { of: "due" as const } : {}), right };
  }
  // "The due date is Friday", "it should be due Friday", "the report is due Friday", "due date Friday".
  for (const is of t.matchAll(new RegExp(`${BE}\\s+(?:actually\\s+|really\\s+|now\\s+)?(?:all\\s+)?(due\\s+)?(?:(?:on|by|for|at)\\s+)?`, "gi"))) {
    const right = is.index ? whenOnly(t.slice(is.index + is[0].length), today) : null, w = right ? who(t.slice(0, is.index)) : null;
    if (w && right) return { ...w, ...(is[1] ? { of: "due" as const } : {}), right };
  }
  // "All of those by Monday", "both by Friday".
  const by = new RegExp(`^(${IT})\\s+(?:due\\s+)?(?:by|on|for|before)\\s+(.+)$`, "i").exec(t), bd = by && alone ? whenOnly(by[2], today) : null;
  if (bd) return { of: "any", sure: false, right: bd };
  const noted = new RegExp(`^${OWNED}(${DATE})\\s+(.+)$`, "i").exec(t), n = noted && whenOnly(noted[2], today);
  return n ? { of: /due|dead/i.test(noted![1]!) ? "due" : "any", sure: true, right: n } : null;
}

// THE NET UNDER THE SHAPES. A line about a date with nothing else in it, however it is put together: with the small words gone there is a day left, or a day and the
// one it is not. "I meant for it to be due Friday" renamed the task For It to Be Due Friday. One with no plain day in it is asked, and is never a name.
const ABOUT_DATE = /\b(?:due|deadlines?|(?:the|that|right|wrong|its|this)\s+dates?|dates?\s+(?:is|was|on|for|of|should)|wrong|corrections?|corrected|meant|instead)\b/i;
const SMALL = new RegExp(`\\b(?:${"i me my we us our you your he she they it its that this those these them one ones the a an is are was were be been being am s re m ve d ll t should would could can will must need needs needed want wanted have has had got get do does did don didn isn wasn aren weren no yes yeah yep ok okay for to of on by at until till before from with as so and but or then what when actually really just only instead rather than still now please sorry oops whoops bad mistake meant mean say said says correction corrected correct change changed make made set put fix fixed wrong right date dates day days due deadline deadlines time supposed let think thought item task thing new actual real true proper swap give gave given wrote write written moved move too soon late early bro dude now there here rather sooner later".split(" ").join("|")})\\b`, "gi");
const smallGone = (s: string) => s.replace(/['\u2019]/g, " ").replace(SMALL, " ").replace(/[^\p{L}\d/:\s]/gu, " ").replace(/\s+/g, " ").trim();
/** One day, however long he took to say it. "Friday tomorrow" is two, and "Friday January 1st" is one. */
function oneDay(s: string, today: string): string | null {
  const t = whenOnly(s, today), words = (t ?? "").split(" "), iso = (x: string) => readWhen(normalizeSpoken(x).toLowerCase(), today).day?.iso;
  if (!t) return null;
  for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(" "), b = words.slice(i).join(" "); if (whenOnly(a, today) && whenOnly(b, today) && iso(a) && iso(b) && iso(a) !== iso(b)) return null; }
  return t;
}
function gist(t: string, today: string, after: boolean): PutRight | null {
  if (t.length > 120 || (!ABOUT_DATE.test(t) && !(after && /\b(?:too\s+(?:soon|late|early)|(?:give|gave)\s+me|you\s+(?:wrote|put|said))\b/i.test(t)))) return null;
  const of = /\b(?:due|deadlines?)\b/i.test(t) ? "due" as const : "any" as const, sure = after || /\b(?:due\s+dates?|deadlines?)\b/i.test(t), nots = [...t.matchAll(/\bnot\b|n['\u2019]t\b/gi)];
  // "Friday is right, tomorrow is wrong", "it says tomorrow but it's due Friday".
  const soon = /^(.*?)\b(?:is|was)\s+too\s+(?:soon|late|early)\b(.*)$/i.exec(t), both = /^(.*?)\bis\s+right\b(.*?)\bis\s+wrong\b.*$/i.exec(t), says_ = /^(?:it|you|that)\s+(?:says?|said|put|wrote|have\s+it)\b(.*?)(?:\b(?:but|and)\b|,)(.*)$/i.exec(t), pair = soon ? [soon[2]!, soon[1]!] : both ? [both[1]!, both[2]!] : says_ ? [says_[2]!, says_[1]!] : null;
  if (pair) { const right = oneDay(smallGone(pair[0]!), today), wrong = oneDay(smallGone(pair[1]!), today); if (right && wrong) return { right, wrong, of, sure }; }
  if (!nots.length) { const day = oneDay(smallGone(t), today); if (day) return { right: day, wrong: null, of, sure }; }
  else if (nots.length === 1) {
    const right = oneDay(smallGone(t.slice(0, nots[0]!.index)), today), wrong = oneDay(smallGone(t.slice(nots[0]!.index! + nots[0]![0].length)), today);
    if (right && wrong) return { right, wrong, of, sure };
  }
  // Only small words, days and "not": it is about the day, and which day is not plain.
  const left = smallGone(t).replace(/\bnot\b/gi, " ").trim(), days = left.split(" ");
  if (after && left && days.every((w) => whenOnly(w, today))) return { right: null, wrong: null, of, sure: true };
  // "The due date" and a day, in words that are not followed: he is asked when, and it is never put down as a thing called that. For something he names, it is about that.
  return after && of === "due" && /\b(?:due\s+dates?|deadlines?)\b/i.test(t) && !/\b(?:dates?|deadlines?)\s+(?:for|of|on)\s|['\u2019]s\s+(?:due|deadline)/i.test(t) && days.some((w) => whenOnly(w, today)) ? { right: null, wrong: null, of, sure: true } : null;
}

/** `after`: something was put there or moved in the turn before, so a bare "it's Friday" can only be about that. */
export function readPutRight(raw: string, today: string, after: boolean): PutRight | null {
  let t = raw.trim().replace(/[.!\s]+$/, "");
  let sure = false, led = false;
  for (let i = 0; i < 4; i++) { const n = t.replace(LEAD, ""); if (n !== t) led = true; t = n; }
  const late = /\bwhat\s+i\s+(?:meant|mean)$/i.test(t) ? t : t.replace(SORRY, "");
  if (late !== t) { led = true; t = late; }
  // "I meant it's due Friday": what he meant is the rest of it.
  const meant = /^i\s+(?:meant|mean|said)\s+(?:that\s+)?(?=(?:it|its|that|the|they|those|these)\b)/i.exec(t);
  if (meant) { sure = true; t = t.slice(meant[0].length); }
  t = t.replace(/\b(?:actually|really|supposedly)\s+/gi, "");
  if (/^should(?:['\u2019]ve\s+been|\s+(?:be|say|have\s+been))\b/i.test(t) && !/\?/.test(t)) t = `it ${t}`;
  // "Can you change the due date to Friday?" is an order.
  if (ASKS.test(t)) t = t.replace(ASKS, "").replace(/[?\s]+$/, "");
  if (!t || t.length > 180 || /[\n?]/.test(t) || looksLikeQuestion(t)) return null;
  t = t.replace(/(^|[.,;]\s*)(it|that)s\s+(?!(?:due\s+)?(?:date|day)|deadline)/gi, "$1$2's ");
  const gripe = WHOLE_GRIPE.map((r) => r.exec(t)).find(Boolean);
  if (gripe) { sure = true; t = t.slice(gripe[0].length).replace(/^[,.;:\s-]+/, "").replace(/^(?:and|but|because)\s+/i, ""); if (!t) return { right: null, wrong: null, of: "any", sure }; }
  const out = (s: Who & { right: string } | null, wrong: string | null): PutRight | null => (s ? { ...s, sure: s.sure || sure, wrong } : null);
  // "Tomorrow is wrong, it's Friday."
  const off = /^(\S.*?)(?:['\u2019]s|\s+is|\s+was)\s+(?:wrong|not\s+right)\b[,.;\s]*(.*)$/i.exec(t), bad = off && whenOnly(off[1], today);
  if (off && bad) return off[2] ? out(says(off[2], today, true), bad) ?? gist(t, today, after) : { right: null, wrong: bad, of: "any", sure: true };
  // "The due date on the report is wrong, it should be Friday."
  const its = off && !bad ? who(off[1]!) : null, now = its?.sure && its.name && off![2] ? says(off![2]!, today, true) : null;
  if (its && now) return { ...now, of: its.of, name: its.name!, sure: true, wrong: null };
  // "We have until Friday on that."
  const have = after ? /^(?:we|i|you)(?:['\u2019]ve)?\s+(?:have|got|have\s+got|need)\s+(?:until|till)\s+(.+?)(?:\s+(?:on|for|with)\s+(?:it|that|this|those|them)(?:\s+one)?)?$/i.exec(t) : null, till = have && whenOnly(have[1], today);
  if (till) return { right: till, wrong: null, of: "due", sure: false };
  // "From tomorrow to Friday."
  const from = new RegExp(`^${PUT}\\s+(\\S.*?)\\s+from\\s+(\\S.*?)\\s+to\\s+(\\S.*)$`, "i").exec(t);
  if (from) { const w = who(from[1]!), a = wrongOnly(from[2], today), b = whenOnly(from[3], today); if (w && a && b) return { ...w, sure: w.sure || sure, right: b, wrong: a }; }
  // "Friday, not tomorrow", with the wrong one last.
  const last = /^(\S.*?)[,;.\s-]+(?:and\s+|but\s+)?(?:not|instead\s+of|rather\s+than)\s+(?:due\s+)?(?:(?:on|by|for|at)\s+)?(\S.*)$/i.exec(t);
  const cut = last && wrongOnly(last[2], today);
  if (last && cut) { const s = says(last[1]!, today, true); if (s) return out(s, cut); }
  // "Not tomorrow, Friday", "it's not due tomorrow, it's due Friday", "I don't need it tomorrow, I need it Friday".
  const first = new RegExp(`^(?:(\\S.*?)${ISNT}|()(?:not)|()i\\s+(?:don|didn)['\u2019]?t\\s+(?:need|want|mean)(?:\\s+${IT})?)\\s+(due\\s+)?(?:(?:on|by|for|at|until|till|before)\\s+)?(\\S.*)$`, "i").exec(t);
  if (first) {
    const w: Who | null = first[1] ? who(first[1]) : { of: "any", sure: false }, words = first[5]!.split(/(\s+)/);
    if (!w) return gist(t, today, after);
    const mine: Who = { ...w, ...(first[4] ? { of: "due" as const } : {}), sure: w.sure || sure };
    for (let n = words.length; n > 0; n -= 2) {
      const wrong = wrongOnly(words.slice(0, n).join(""), today);
      // "It's not till Friday" is the day it is.
      if (wrong && n === words.length && /\b(?:until|till|before)\s+$/i.test(first[0].slice(0, first[0].length - first[5]!.length))) return { ...mine, right: wrong, wrong: null };
      // Two days with a mark between them are two: "not tomorrow, Friday".
      if (!wrong || /[,.;]\s/.test(wrong)) continue;
      const rest = words.slice(n).join("").trim().replace(/^[,.;:-]+\s*/, "").replace(/^(?:but|and|rather|so)\s+/i, "");
      if (!rest) return { ...mine, right: null, wrong };
      const s = says(rest, today, true);
      if (!s) return gist(t, today, after);
      return { ...(s.name && !w.name ? s : { ...mine, of: s.of === "any" ? mine.of : s.of }), sure: s.sure || mine.sure, right: s.right, wrong, ...(w.name ? { name: w.name } : {}) };
    }
    return gist(t, today, after);
  }
  const s = says(t, today, sure || (led && after) || (after && /^(?:both|all|those|these|them)\b/i.test(t)));
  // "The due date you have" is no name of anything of his, and the small words say it is about the date.
  return s && !(s.name && (!smallGone(s.name) || whenOnly(smallGone(s.name), today))) ? out(s, null) : gist(t, today, after) ?? (gripe ? { right: null, wrong: null, of: "any", sure: true } : null);
}
