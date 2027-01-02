// ONE MORE OF SOMETHING HE HAS (2 January 2027). "Do team practice again on Thursday", "dinner with Marco again next Sunday at 7", "session with Kim, same time next week",
// "copy team practice to Wednesday", "same thing next Friday". Each was kept as a task with those words for a name: Same Thing, Do Team Practice Again, Same Time with Kim.
// What he means is the one he has, once more, on the day he says, and at its own hour unless he says another.
//
// "Another session with Kim on Wednesday" says the day and not that the hour stays, so the hour is asked as it always was, and the name of it is Session with Kim.
//
// Pure: the words only. Which one it is, and what is made of it, is the caller's to settle against his calendar (oneThing.ts, onceMore).
import { normalizeSpoken } from "../paste/spoken";
import { onlyWhen, readWhen } from "../paste/when";

export interface OnceMore {
  /** Which one he names. Null: the one just made, or the one just shown. */
  name: string | null;
  /** When, in his words. */
  when: string;
  /** Another of them: its hour is his to say. */
  another?: true;
}

const ANY = "2026-01-05", re = (body: string) => new RegExp(body, "i");
/** "Next week" and "the week after" keep the day it is on. */
export const WEEK_ON = /^(?:the\s+)?(?:(?:next|following)\s+week|week\s+after(?:\s+(?:that|next))?)$/i;
const isWhen = (said: string): boolean => { const l = normalizeSpoken(said).toLowerCase().trim(); return /[a-z0-9]/.test(l) && (WEEK_ON.test(l) || (onlyWhen(l, ANY) && !readWhen(l, ANY).repeat)); };

const LEAD = /^(?:(?:and|also|ok(?:ay)?|so|then|oh|hey|now|please|yeah|yes|actually|(?:can|could)\s+(?:you|we)|let['\u2019]?s|we\s+(?:should|need\s+to|can|could)|i\s+(?:want|need)\s+to)[,\s]+)+/i;
const TAIL = /(?:[,\s]+(?:too|also|as\s+well|please|for\s+me))+$/i;
const DO = "(?:(?:do|have|run|book|schedule|add|put(?:\\s+(?:on|down|in))?|make|set\\s+up|plan|repeat)\\s+)?", ON = "(?:(?:on|for)\\s+)?";
const IT = "(?:it|that|this|that\\s+one|this\\s+one|the\\s+(?:last\\s+)?one)";
const SAME_THING = re(`^${DO}(?:(?:the|that|this)\\s+)?(?:exact\\s+)?same\\s+(?:exact\\s+)?(?:thing|one|deal|event)(?:\\s+again)?[,\\s]+${ON}(\\S.*)$`);
const IT_AGAIN = re(`^${DO}${IT}\\s+again[,\\s]+${ON}(\\S.*)$`), IT_COPIED = re(`^(?:repeat|copy|duplicate)\\s+${IT}\\s+(?:(?:to|on|for)\\s+)?(\\S.*)$`), SAME_TIME = re(`^(?:at\\s+)?(?:the\\s+)?same\\s+time\\s+${ON}(\\S.*)$`);
const NAMED_AGAIN = re(`^${DO}(\\S.*?)\\s+again[,\\s]+${ON}(\\S.*)$`), NAMED_SAME = re(`^${DO}(?:the\\s+)?(?:exact\\s+)?same\\s+(?!(?:time|day|place|as|thing|one|deal|spot|way|for|old)\\b)(\\S.*)$`);
const PLACE_TOO = "(?:[,\\s]+(?:and\\s+)?(?:the\\s+)?same\\s+place)?";
const AT_ITS_TIME = re(`^${DO}(\\S.*?)[,\\s]+(?:at\\s+)?(?:the\\s+)?same\\s+time${PLACE_TOO}[,\\s]+${ON}(\\S.*)$`), ITS_TIME_LAST = re(`^${DO}(\\S.*?)[,\\s]+(?:at\\s+)?(?:the\\s+)?same\\s+time${PLACE_TOO}$`);
const TIME_WITH = re(`^(?:the\\s+)?same\\s+time\\s+${ON}(\\S.*?)\\s+(?:with|for)\\s+(?:the\\s+|my\\s+|our\\s+)?(\\S.*)$`);
const COPIED = re("^(?:copy|duplicate|clone)\\s+(\\S.*?)\\s+(?:over\\s+)?(?:to|on|onto|for)\\s+(\\S.*)$"), REPEATED = re("^repeat\\s+(\\S.*)$"), ANOTHER = re(`^${DO}(?:another|one\\s+more|a\\s+second)\\s+(?!(?:one|thing|day|time|week|hour)\\b)(\\S.*)$`);

/** Words that point, and somebody asked or told. None of them is what something on his calendar is called. */
const NO_NAME = /^(?:it|that|this|them|those|these|one|all|everything|i|we|he|she|they|you|who|what|when|where|how|why|if|don['\u2019]?t|never|not|tell|ask|remind|try|say)\b/i;
/** "Practice every | Monday" is how often, and not one more of it. */
const CUT_SHORT = /(?:^|\s)(?:every|each|other|on|at|for|in|to|from|until|till|by|and|or|the|a|an|this|next|last)$/i;
const tidy = (s: string) => s.trim().replace(/^(?:the|my|our|that|this)\s+(?=\S)/i, "").replace(/[\s,]+$/, "");
/** Where the name stops and the day begins: "session with Kim | on Wednesday". */
function cut(said: string): { name: string; when: string } | null {
  const w = said.trim().split(/\s+/);
  for (let i = 1; i < w.length; i++) { const when = w.slice(i).join(" "); if (isWhen(when)) return { name: w.slice(0, i).join(" "), when }; }
  return null;
}
const named = (name: string, when: string, another?: true): OnceMore | null => { const n = tidy(name); return n && !NO_NAME.test(n) && !CUT_SHORT.test(n) && !isWhen(n) && isWhen(when) ? { name: n, when: when.trim(), ...(another ? { another } : {}) } : null; };

/** Null: it is not one more of anything. */
export function readOnceMore(line: string): OnceMore | null {
  const whole = line.trim().replace(/[.!\s]+$/, "");
  if (!whole || whole.length > 120 || /[\n?]/.test(whole)) return null;
  const t = whole.replace(LEAD, "").replace(TAIL, "").trim();
  for (const r of [SAME_THING, IT_AGAIN, IT_COPIED, SAME_TIME]) { const m = r.exec(t); if (m && isWhen(m[1]!)) return { name: null, when: m[1]!.trim() }; }
  const by = TIME_WITH.exec(t);
  if (by) { const got = named(by[2]!, by[1]!); if (got) return got; }
  for (const r of [NAMED_AGAIN, AT_ITS_TIME, COPIED]) { const m = r.exec(t), got = m && named(m[1]!, m[2]!); if (got) return got; }
  for (const r of [NAMED_SAME, ITS_TIME_LAST, REPEATED]) { const m = r.exec(t), at = m && cut(m[1]!), got = at && named(at.name.replace(/\s+again$/i, ""), at.when); if (got) return got; }
  const more = ANOTHER.exec(t), at = more && cut(more[1]!);
  return at ? named(at.name, at.when, true) : null;
}
