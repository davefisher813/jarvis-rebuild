// A REMINDER, HOWEVER IT IS ASKED FOR (27 December 2026). "Set a reminder for 9pm to call mom" was handed to his team with the AI off, "create a reminder at
// 9pm to call mom" went on his calendar as an event called Reminder to Call Mom, and "set the call mom reminder for 9" made a second thing with that name. Each
// is put here the one way every reader in the app already knows: "remind me at 9pm to call mom", and "move the call mom reminder to 9".
//
// A NEW one ("a reminder", "another reminder") is `remindMe`, read by every front door (deterministic.ts). One he HAS ("the call mom reminder", "my vitamins
// reminder") is `ringThe`, read by the conversation, which is where his things are changed (finalMeaning.ts). What is neither comes back as it was. Pure.
import { normalizeSpoken } from "./spoken";
import { matchRepeat, onlyWhen, readWhen } from "./when";

const POLITE = "(?:(?:hey|ok|okay|so|and|also|please|pls|just|(?:can|could|would|will)\\s+you|(?:can|could|may)\\s+i|go\\s+ahead\\s+and|i\\s+(?:need|want)\\s+you\\s+to|i(?:['\\u2019]d|\\s+would)\\s+like\\s+you\\s+to)[,\\s]+)*";
const DAY0 = "2026-01-05", PART = "(?:morning|afternoon|evening|night|tonight)", COUNT = "(?:\\d{1,3}|an?|one|two|three|four|five|ten|fifteen|twenty|thirty|forty-?\\s?five|half\\s+an?)\\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?)";
/** "A reminder email to the parents" is an email, and no reminder of his. */
const A_KIND = /^\s+(?:e-?mails?|texts?|messages?|notes?|cards?|letters?|flyers?|posts?|calls?|signs?|sheets?|lists?|apps?|systems?|emoji)(?=\s*$|\s+(?:to|for|about|that|from|going|out|on|with)\b)/i;
const SOON = new RegExp(`^in\\s+(?:about\\s+)?${COUNT}(?:\\s+and\\s+a\\s+half)?$`, "i"), AHEAD = new RegExp(`^\\s*(?:for\\s+)?(${COUNT}(?:\\s+and\\s+a\\s+half)?\\s+(?:before|ahead\\s+of))(?:\\s+(\\S.*))?$`, "i");
/** Nothing but when: a day, a clock, a part of the day, how often. */
export function isWhenOnly(words: string): boolean {
  const l = normalizeSpoken(words).toLowerCase().trim().replace(/[.!]+$/, "");
  if (!l || /^(?:at|on|for|in|the|and|a)$/.test(l)) return false;
  if (SOON.test(l)) return true;
  const often = matchRepeat(l), rest = (often ? l.replace(often.text, " ") : l).replace(new RegExp(`\\b(?:(?:in\\s+the|this|every)\\s+)?${PART}s?\\b`, "g"), " ").trim();
  if (!rest || /^(?:at|on|the)$/.test(rest)) return !!often || new RegExp(PART).test(l);
  if (!onlyWhen(/^\d{1,2}(?::\d{2})?$/.test(rest) ? `at ${rest}` : rest, DAY0)) return false;
  const w = readWhen(/^\d{1,2}(?::\d{2})?$/.test(rest) ? `at ${rest}` : rest, DAY0);
  return !!(often || w.time || w.day || /^(?:at\s+|around\s+)?\d{1,2}(?::\d{2})?(?:\s|$)/.test(rest));
}
/** The words of a time as they go after "remind me": a bare clock takes its "at". */
const at = (words: string): string => {
  const w = words.trim().replace(/^(?:for|by)\s+(?=\S)/i, "");
  return /^(?:\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?|noon|midnight)(?=$|\s)/i.test(w) ? `at ${w}` : /^(?:the\s+)?\d{1,2}(?:st|nd|rd|th)\b/i.test(w) ? `on ${w}` : w;
};

const OFTEN: Record<string, string> = { daily: "every day", nightly: "every night", weekly: "every week", monthly: "every month", yearly: "every year", hourly: "every hour" };
const ASKS = "(?:i(?:['\\u2019]?d|\\s+would)\\s+like|i(?:['\\u2019]ll)?\\s+(?:also\\s+)?(?:need|want)|we\\s+need|send(?=\\s+me\\b)|set(?:\\s+me)?(?:\\s+up)?|create|make|add|put(?:\\s+(?:in|on|up))?|schedule|start|give|get|have|leave|throw(?:\\s+in)?|drop(?:\\s+in)?|new)";
const LEAD = new RegExp(`^${POLITE}(?:(${ASKS})\\s+)?(?:me\\s+|us\\s+)?(?:(an?|another|one\\s+more|one)\\s+)?((?:(?:new|quick|little|small|recurring|repeating|repeat|daily|nightly|weekly|monthly|yearly|hourly|phone)\\s+)*)`, "i");
/** Where it is kept, which is nothing it says: "add a reminder to my phone for 9". */
const WHERE = /^\s+(?:to|on|in)\s+(?:my|the)\s+(?:phone|calendar|list|schedule|reminders?|app)\b/i, SAYS = /^(to|about|that|of|for|saying|that\s+says|which\s+says|called|named)\s+(\S.*)$/i;

/** "The dentist is cancelled", "practice moved to 6": a sentence of its own, and no name for a thing. */
const SAYS_SO = /^(?:[\w'\u2019&-]+\s+){1,6}?(?:is|are|was|were|isn['\u2019]?t|aren['\u2019]?t|will|won['\u2019]?t|has|have|had|got|gets|moved|starts?|started|ends?|needs?|goes|comes|cancell?ed|closes?|closed|opens?|expires?)\b|^(?:[\w-]+\s+){0,5}[\w-]+['\u2019]s\s+(?:cancell?ed|moved|off|out|closed|late|due|at|on|in|not|now|been|going|coming|\d)/i;
/** "Remind me to call mom", "remind me about the dentist", from the word that joins them. */
function thing(join: string, words: string, does: (t: string) => boolean): string {
  const t = words.trim(), j = join.toLowerCase();
  // "A reminder to the dentist appointment" is about it: what is done is never led by "the".
  if (j === "to") return `${/^(?:the|my|our|his|her|their|this|that)\b/i.test(t) ? "about" : "to"} ${t}`;
  return does(t) ? `to ${t}` : j === "that" || (/^[:s]/.test(j) && SAYS_SO.test(t)) ? `that ${t}` : `about ${t}`;
}
/** When first, and then what: a list of things keeps its hour, and the hour is never taken for the thing's own ("about the dentist tomorrow at 9" is the dentist's). */
const asked = (when: string, what: string): string => `remind me ${when ? `${when} ` : ""}${what}`;

/** Where another one is asked for in the same breath: "... and a reminder for 10 to take out the trash", "... and the pay the ref one for 8". */
const A_NEW = /\s*,?\s+(?:and|then|plus|also)\s+(?=(?:(?:set|add|make|create|put|give\s+me)\s+(?:me\s+)?)?(?:an?|another|one\s+more)\s+(?:[\w'\u2019-]+\s+){0,5}?reminder\b)/i;
const HIS_NEXT = /\s*,?\s+(?:and|then|plus|also)\s+(?=(?:(?:set|put|move|change|make)\s+)?(?:the|my)\s+(?:[\w'\u2019-]+\s+){0,6}?(?:reminder|one)\b)/i;
/** Each of them put plainly, with the one word between them; null when any is about none. */
function each(line: string, cut: RegExp, read: (clause: string) => string | null): string | null {
  const all = line.split(cut);
  if (all.length < 2 || all.length > 6) return null;
  const said = all.map((c) => read(c));
  return said.every((s) => !!s) ? said.join(" and ") : null;
}

/** Asking for a new one, as "remind me ...". `does`: words that open with something to do. Null: it asks for none, or says only when. */
export function remindMe(line: string, does: (t: string) => boolean): string | null {
  return each(line, A_NEW, (c) => aNew(c, does) ?? (/^(?:please\s+)?remind\s+me\b/i.test(c) ? c : null)) ?? aNew(line, does);
}
function aNew(line: string, does: (t: string) => boolean): string | null {
  if (line.length > 400 || !/\b(?:reminder|alarm)\b/i.test(line) || /\?\s*$/.test(line.replace(/^\s*(?:can|could|would|will|may)\b.*$/i, ""))) return null;
  const t = line.trim().replace(/[.!?]+$/, ""), lead = LEAD.exec(t)!, asks = !!lead[1], one = !!lead[2], sorts = lead[3]!.toLowerCase().split(/\s+/).filter(Boolean), body = t.slice(lead[0].length);
  const often = sorts.map((s) => OFTEN[s]).find(Boolean), again = sorts.some((s) => /^(?:recurring|repeat)/.test(s));
  /** How often it was said to be, in front of the hour, unless the hour says it itself. */
  const when = (words: string): string => {
    const w = at(words), had = matchRepeat(normalizeSpoken(w).toLowerCase()), day = /^(?:on\s+)?((?:sun|mon|tues|wednes|thurs|fri|satur)day)s?\b\s*(.*)$/i.exec(w);
    if (had || (!often && !again)) return w;
    if (day && (often === "every week" || again)) return `every ${day[1]}${day[2] ? ` ${at(day[2]).replace(/^at\s+at\b/i, "at")}` : ""}`;
    return `${often ?? "every day"} ${w}`.trim();
  };
  const m = /^(?:reminder|alarm)\b(.*)$/i.exec(body);
  if (m && A_KIND.test(m[1]!)) return null;
  if (m) {
    if (!asks && !one && !sorts.length && !/^\s*(?:[:\u2013-]|to\b|about\b|at\b|for\b|on\b|in\b)/i.test(m[1]!) && !does(m[1]!.trim())) return null;
    const alarm = /^alarm/i.test(body), rest = m[1]!.replace(WHERE, "").replace(/^\s+(?:in|on|up|set)(?=\s+(?:for|at)\b)/i, ""), ahead = AHEAD.exec(rest);
    if (ahead && !alarm) return `remind me ${ahead[1]} ${ahead[2] ?? "it"}`;
    const said = /^\s*[:\u2013-]\s*(\S.*)$/.exec(rest);
    // "Reminder: practice is at 5" may be somebody's notice he copied. "Reminder: call mom" is his.
    if (said) return does(said[1]!) ? `remind me to ${said[1]}` : null;
    const words = rest.trim();
    if (!words) return null;
    // "... for 9pm to call mom": the first place where what stands before the joining word is only when.
    const w = words.replace(/^(?:for|at|on|by)\s+/i, (x) => (/^at/i.test(x) ? "at " : /^on/i.test(x) ? "on " : ""));
    for (const cut of w.matchAll(/\s*(?:,\s*)?\s(?=(?:to|about|that|of|for|saying|called|named)\s+\S)|\s*:(?!\d{2}(?!\d))\s*(?=\S)/gi)) {
      const before = w.slice(0, cut.index), after = w.slice(cut.index! + cut[0].length), says = SAYS.exec(after);
      if (isWhenOnly(before)) return asked(when(before), says ? thing(says[1]!, says[2]!, does) : thing(":", after, does));
    }
    if (isWhenOnly(w) || alarm) return null;
    const says = SAYS.exec(words);
    // "A reminder of what I said about Kim" is to be told it.
    if (says && /^(?:of|about)$/i.test(says[1]!) && /^(?:what|who|when|where|which|why|how)\b(?!\s+to\b)/i.test(says[2]!)) return `remind me ${says[2]}`;
    if (says) return asked(often || again ? often ?? "every day" : "", thing(says[1]!, says[2]!, does));
    return does(words) ? `remind me to ${words}` : null;
  }
  // "Add a call mom reminder for 9pm", "a dentist reminder tomorrow at 9". "The" and "my" are one he has.
  if (!asks && !one) return null;
  // "A 30 minute reminder for dinner" is told that long before it.
  const early = new RegExp(`^(${COUNT.replace("\\s*(?:", "[\\s-]*(?:")})\\s+reminder\\s+(?:for|on|about|before|to|of)\\s+(\\S.*)$`, "i").exec(`${lead[2] && /^(?:hour|half)\b/i.test(body) ? `${lead[2]} ` : ""}${body}`);
  if (early) return `remind me ${early[1]!.replace(/-/g, " ").replace(/^(\d+|\w+)\s+(minute|min|hour|hr|day|week)$/i, (w, n: string, u: string) => (/^(?:1|an?|one)$/i.test(n) ? w : `${n} ${u}s`))} before ${early[2]}`;
  const named = /^((?!(?:the|my|our|that|this|his|her)\b)[\w'\u2019&-]+(?:\s+[\w'\u2019&-]+){0,5}?)\s+reminder\b\s*(.*)$/i.exec(body);
  if (!named || /\b(?:reminder|and|or|then)\b/i.test(named[1]!) || (!one && !/^(?:set|create|make|add|new|schedule|put)/i.test(lead[1] ?? ""))) return null;
  const rest = ` ${named[2]!}`.replace(WHERE, "").trim().replace(/^(?:for|by)\s+|^[,:]\s*/i, "");
  if (rest && !isWhenOnly(rest)) return null;
  return asked(rest || often || again ? when(rest).trim() : "", `${does(named[1]!) ? "to" : "about"} ${named[1]}`);
}

const OWN = "(?:my|the|that|our|this)\\s+", ITS = `${OWN}((?!reminder\\b)[\\w'\\u2019&-]+(?:\\s+[\\w'\\u2019&-]+){0,6}?)\\s+reminder`, ABOUT = `${OWN}reminder\\s+(?:to|about|for|of|on)\\s+(.+?)`;
const RINGS = "(?:(?:to\\s+)?(?:go\\s+off|ring|fire|come(?:\\s+up)?|be|happen|remind\\s+me|ping\\s+me|alert\\s+me)\\s+)", TO = "(?:(?:for|to|at|on|by)\\s+)?";
const PUT = "(?:set|reset|re-set|put|schedule|reschedule|start|restart|redo|re-do|fix|get|have|use|keep|make|update|adjust|edit|turn|switch|bring)", MOVE = "(?:move|change|push|shift|bump)";
const RING: RegExp[] = [
  new RegExp(`^${POLITE}${MOVE}\\s+(?!(?:the\\s+)?(?:time|hour|day|date)\\s+(?:on|of|for)\\b)${ITS}\\s+${TO}(.+)$`, "i"),
  // "Set the call mom reminder for 9", "have the umpires reminder go off at 8", "turn the plants reminder back on at 9am".
  new RegExp(`^${POLITE}${PUT}\\s+${ITS}(?:\\s+back)?(?:\\s+on)?(?:\\s+again)?\\s+${RINGS}?${TO}(.+)$`, "i"),
  new RegExp(`^${POLITE}(?:${PUT}|${MOVE})\\s+${ABOUT}\\s+${RINGS}?(?:for|to|at|on)\\s+(.+)$`, "i"),
  new RegExp(`^${POLITE}${MOVE}\\s+(?:the\\s+)?(?:time|hour|day|date)\\s+(?:on|of|for)\\s+${ITS}\\s+(?:to|for)\\s+(.+)$`, "i"),
  // "Give the umpires reminder a time, 8pm".
  new RegExp(`^${POLITE}give\\s+${ITS}(?:\\s+(?:a|an))?(?:\\s+new)?(?:\\s+(?:time|hour|day))?\\s*(?:,|:|\\s(?:of|for|at))?\\s+(.+)$`, "i"),
  new RegExp(`^${POLITE}${ITS}\\s+(?:should|must|can|needs?\\s+to|has\\s+to|ought\\s+to|(?:is|was)\\s+supposed\\s+to)\\s+${RINGS}${TO}(.+)$`, "i"),
  new RegExp(`^${POLITE}(?:i|we)(?:['\\u2019]d\\s+like|\\s+would\\s+like|\\s+want(?:ed)?|\\s+need|\\s+meant)\\s+${ITS}\\s+${RINGS}?${TO}(.+)$`, "i"),
];
/** "Remind me to call mom at 9pm instead": the one he has, and not another. */
const INSTEAD = new RegExp(`^${POLITE}remind\\s+me\\s+(?:to|about)\\s+(.+)\\s+instead$`, "i");
/** "Set the reminder for 9pm", with no name: the one that was just said or shown (keepThat.ts). */
const BARE = new RegExp(`^(?!set\\s+that\\s+reminder\\s+for\\b)${POLITE}(?:${PUT}|${MOVE}|give)\\s+(?:the|that|my|this)\\s+reminder(?:\\s+(?:back|again))?(?:\\s+on)?(?:\\s+(?:an?\\s+)?(?:new\\s+)?(?:time|hour))?\\s*[,:]?\\s+${RINGS}?(?:(?:for|to|at|on|of|by)\\s+)?(.+)$`, "i");
const SWITCH = new RegExp(`^${POLITE}(?:turn|switch)\\s+${ITS}(s?)\\s+(?:back\\s+)?(on|off)(?:\\s+again)?$`, "i"), RESET = new RegExp(`^${POLITE}(?:reset|re-set|redo|re-do|reschedule|fix)\\s+${ITS}$`, "i");

/** Changing one he has, said of the reminder itself, as the change it is. Null: it is about none. */
export function ringThe(line: string): string | null {
  // "Set the call mom reminder for 9 and the pay the ref one for 8": the order was said once.
  return each(line, HIS_NEXT, (c) => { const one = c.replace(/\bone(?=\s+(?:for|to|at|on|by|back|off)\b)/i, "reminder"); return ringIt(one) ?? ringIt(`set ${one}`); }) ?? ringIt(line);
}
function ringIt(line: string): string | null {
  if (line.length > 240 || !/\bremind(?:er|\s+me)\b/i.test(line)) return null;
  const t = line.trim().replace(/[.!?]+$/, "").replace(/[,\s]+(?:please|thanks|thank you|now)$/i, "");
  const flip = SWITCH.exec(t), again = RESET.exec(t);
  if (flip) return `turn ${flip[3]!.toLowerCase()} the ${flip[1]} reminder`;
  if (again) return `move the ${again[1]} reminder`;
  const move = (what: string, when: string) => `move the ${what.replace(/^(?:the|my|our)\s+/i, "")} reminder to ${when.trim()}`;
  for (const re of RING) { const m = re.exec(t); if (m && isWhenOnly(m[2]!) && !isWhenOnly(m[1]!)) return move(m[1]!, m[2]!); }
  const bare = BARE.exec(t)?.[1];
  if (bare && AHEAD.test(bare)) return aNew(`set a reminder for ${bare}`, () => false);
  if (bare && isWhenOnly(bare)) return `set that reminder for ${bare.trim()}`;
  const other = INSTEAD.exec(t)?.[1];
  if (other) for (const cut of other.matchAll(/\s+(?:(?:at|on|for|to)\s+)?/gi)) { const when = other.slice(cut.index! + cut[0].length); if (cut.index && isWhenOnly(when)) return move(other.slice(0, cut.index), when); }
  return null;
}
