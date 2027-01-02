// THE STOP IN FRONT OF WHEN (28 December 2026). He says "remind me to call the vet ... tomorrow at nine", and dictation writes a comma or a period where he
// took his breath. Every reader took that for the end of one thing and the start of another, so one reminder was saved twice and "move dinner to 8. Friday."
// moved it and made a second event as well. Of 431 lines the app knew with a time in them, 216 came out another way for one comma.
//
// What stands behind a stop and says only when belongs to what stands in front of it, and the stop goes. It stays where it says something: where he leads with
// the times ("7 pm, dinner. 8 pm, the movie"), where a day follows a day or an hour an hour ("Monday, Wednesday and Friday"), where nothing stands in front of
// it but a word of talk ("no, Friday"), and in what he wants kept or said to somebody. It takes out marks and puts in an "at"; it changes no word. Pure.
import { isWhenOnly } from "../paste/remindWords";
import { listed } from "./otherWay";
import { hisOwnWords } from "./phoneMarks";

const DAY = "(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)days?|(?:january|february|march|april|may|june|july|august|september|october|november|december)\\s+\\d{1,2}(?:st|nd|rd|th)?|the\\s+\\d{1,2}(?:st|nd|rd|th))";
const HAS_DAY = new RegExp(`\\b${DAY}\\b|\\b(?:week|month|weekend)\\b`, "i"), ENDS_DAY = new RegExp(`\\b${DAY}(?:\\s+(?:morning|afternoon|evening|night))?$`, "i");
const HAS_HOUR = /\b(?:at|from|around|by|to|until|till)\s+\d{1,2}(?::\d{2})?(?![\w/])|\b\d{1,2}(?::\d{2})?\s?[ap]\.?m\b|\b\d{1,2}:\d{2}\b|\b(?:noon|midnight)\b/i;
/** What leans on the words in front of it whatever they already hold: "to Friday", "until 7". */
const LEANS = /^(?:(?:by|to|until|till|through|thru|starting|beginning|before|as\s+of|from)\s+)/i;
const LONG = /^(?:next|this)\s+(?:week|month|year|weekend)$|^all\s+day(?:\s+long)?$|^(?:for\s+)?(?:about\s+)?(?:an?|one|two|three|\d{1,3}|half\s+an?|an?\s+hour\s+and\s+a\s+half)(?:\s*(?:hours?|hrs?|minutes?|mins?|days?|weeks?))?$|^first\s+thing(?:\s+in\s+the\s+morning)?$|^(?:right\s+)?(?:after|before)\s+(?:work|school|practice|lunch|dinner|breakfast|church)$|^(?:the\s+)?end\s+of\s+(?:the\s+)?(?:day|week|month)$/i;
const A_LENGTH = /^(?:for\s+)?(?:about\s+)?(?:an?|one|two|three|\d{1,3}|half\s+an?)\s*(?:hours?|hrs?|minutes?|mins?|days?|weeks?)$/i;
/** Does it say when and nothing else: "tomorrow at 9", "by Friday", "to Monday", "for an hour", "next week"? */
function saysWhen(words: string): boolean {
  // "Around 7" is an hour like "at 7" is.
  const s = words.trim().replace(/[.,]+$/, "").replace(/\b(?:around|about)\s+(?=(?:\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?|noon|midnight)$)/i, "at "), t = s.replace(LEANS, "").replace(/^for\s+/i, "");
  if (!t) return false;
  if (isWhenOnly(s) || isWhenOnly(t) || A_LENGTH.test(t) || (LONG.test(t) && !/^(?:an?|one|two|three|\d{1,3}|half\s+an?)$/i.test(t))) return true;
  // "Tomorrow after work", "Friday first thing": a day with a loose hour on it.
  const loose = /^(\S+(?:\s+\S+)?)\s+((?:right\s+)?(?:after|before)\s+\S+|first\s+thing|all\s+day)$/i.exec(t);
  return !!loose && isWhenOnly(loose[1]!) && LONG.test(loose[2]!);
}
/** What may come behind the time and still go on with the same thing. Anything else begins the next one: "call the vet, Friday practice is at 5". */
const GOES_ON = /^(?:$|[,.;!?]|(?:and|then|but|so|plus|also|or|because|cause|cuz|since|though|if|instead|too|again|sharp|please|thanks|with|for|at|in|on|by|until|till|through|thru|from|every|each|weekly|daily|monthly|off|back|of|not|done|as|now|to\s+(?:my|the)\s+(?:calendar|list|schedule))\b)/i;
const RINGS = /\b(?:remind|reminder|alarm|ping|nudge|buzz|wake|alert|heads\s*-?\s*up)\b/i, WHAT_FOR = /^(?:to\s+[a-z]|that\s|about\s)/i;
/** Talk, and a change of mind: "no, Friday", "actually, at 6", "ok, tomorrow". */
const TALK = /^(?:(?:no|nope|nah|yes|yeah|yep|yup|ok|okay|sure|cool|great|good|perfect|right|got\s+it|sounds\s+good|actually|wait|hold\s+on|sorry|oh|hmm|um|uh|so|well|also|and|then|but|thanks|thank\s+you|i\s+mean|i\s+meant|my\s+bad|oops|scratch\s+that|never\s*mind|let's\s+see|how\s+about|what\s+about|maybe|or|like|hey|hi|hello|please|jarvis|haigen|make\s+it|make\s+that|not|instead|better|fine|do\s+it|it's|that's)[,.!\s]*)+$/i;
const STOP = /(?<=[\w)'\u2019$%])(?<!\b(?:mr|mrs|ms|dr|st|mt|jr|sr|vs|no|approx|dept))\s*([,.])\s+(?=\S)/gi;
/** Where one thing ends and the next begins, for looking back at what the last one already says. "Mondays and Wednesdays" is one time, and no two things. */
const LAST_STOP = /^.*[,.;!?]\s+/s, LAST_AND = /^.*\s(?:and|then|but|plus|also)\s+/is;
const lastThing = (s: string): string => { const p = s.replace(LAST_STOP, ""), a = p.replace(LAST_AND, ""); return a && !saysWhen(a) ? a : p; };
/** Nothing ends on one of these, so a stop behind it is no stop: "remind me. Tomorrow at 9", "starting, January 11", "every other, Tuesday". */
const UNFINISHED = /(?:^|\s)(?:remind\s+me|starting|beginning|until|till|through|from|every(?:\s+other)?|each|next|by|on|at|for|to|around)$/i;
/** How often, which is no day of its own: "pay rent every month. On the 1st." */
const OFTEN = /\b(?:every|each)\s+(?:other\s+|single\s+|\d+\s+)?(?:week|month|year|day)s?\b/gi;
/** "Remind me tomorrow at 9, to call the vet": what it is for, after the time. */
const RING_WHEN = /^(?:(?:can|could|will|would)\s+you\s+|please\s+|and\s+|also\s+|then\s+)*(?:remind|ping|nudge|wake)\s+me\s+(\S.*)$/i;

// A NEW LINE IS A STOP (2 January 2027). "Move dinner with Marco to 8pm", return, "buy cones" was read as one sentence, and a new event called "Move Dinner with
// Marco to Buy Cones" went on his calendar. Where he began a new line he stopped, and it is read as the period he did not type. Where the line he began only
// goes on with the one above it ("Send the jerseys to", return, "12 Main Street") it is the space it would have been. What he wants kept or said to somebody,
// and a heading with its lines under it, stay in their lines: those are read by their lines.
const HANGS = /(?:[,;&+\u2013-\u2015-]|\b(?:and|or|but|to|at|on|in|for|with|from|by|of|the|an?|my|our|his|her|their|is|are|was|were|i|we|that|about|until|till|then))$/i;
const GOES = /^(?:and|or|but|at|on|in|for|with|from|to|by|of|until|till|because|cause|cuz|so|then|also|plus|which|who|that)\b/i, MARK = /^(?:[-*\u2022\u25CF\u25AA\u2023\u2013]|\(?\d{1,2}[.)])\s+/;
export function stopsAtLines(line: string): string {
  if (!/[\r\n]/.test(line) || line.length > 1500 || hisOwnWords(line)) return line;
  const lines = line.split(/[ \t]*[\r\n]+[ \t]*/).map((l) => l.replace(MARK, "").trim()).filter(Boolean);
  if (lines.length < 2 || lines.length > 20 || lines.slice(0, -1).some((l) => /:$/.test(l))) return line;
  return lines.reduce((a, b) => `${a}${HANGS.test(a) || GOES.test(b) || /[.!?\u2026]$/.test(a) ? " " : ". "}${b}`);
}

/** His line with those stops taken out. A line with none of them comes back as it was. */
export function noStops(line: string): string {
  if (line.length > 4000 || /["\u201c\u201d\n]/.test(line) || hisOwnWords(line) || listed(line)) return line;
  let t = line;
  for (let from = 0, n = 0; n < 40; n++) {
    STOP.lastIndex = from;
    const m = STOP.exec(t);
    if (!m) break;
    const end = m.index + m[0].length, before = t.slice(0, m.index), after = t.slice(end), it = lastThing(before);
    from = end;
    const ring = RING_WHEN.exec(it.trim());
    if (ring && saysWhen(ring[1]!) && WHAT_FOR.test(after)) { t = `${before} ${after}`; from = before.length + 1; continue; }
    if (UNFINISHED.test(it.trimEnd()) && !/^(?:and|then|but|so|no|wait|actually|sorry|i\s+mean)\b/i.test(after)) { t = `${before} ${after}`; from = before.length + 1; continue; }
    if (!it.trim() || TALK.test(it.trim()) || saysWhen(it) && !ENDS_DAY.test(it)) continue;
    // The longest run of words behind the stop that says only when, with something behind it that goes on.
    const words = [...after.matchAll(/\S+/g)].slice(0, 9);
    let w = "", rest = "";
    for (let k = words.length; k > 0 && !w; k--) {
      const cut = words[k - 1]!.index + words[k - 1]![0].length, mark = /[,.;!?]+$/.exec(after.slice(0, cut))?.[0] ?? "", said = after.slice(0, cut - mark.length), left = mark + after.slice(cut);
      if (/[,;!?]|\.\s/.test(said) || !saysWhen(said)) continue;
      const on = left.trimStart();
      if (GOES_ON.test(on) || (RINGS.test(it) && WHAT_FOR.test(on))) { w = said; rest = left; }
    }
    if (!w) continue;
    // "Call the vet. Tomorrow, get milk.": he stopped harder in front of the day than behind it.
    if (m[1] === "." && !LEANS.test(w) && !(RINGS.test(it) && WHAT_FOR.test(rest.replace(/^,\s+/, ""))) && /^,\s+(?!(?:wait|no|nope|actually|sorry|i\s+mean|make\s+that|or)\b)\S/i.test(rest) && !saysWhen(rest.slice(1).split(/[,.;!?](?:\s|$)|\s(?:and|then|but)\s/)[0]!)) continue;
    const lean = LEANS.test(w), bare = /^\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?$/i.test(w), led = saysWhen(before.slice(0, before.length - it.length).replace(/[,.;!?]\s+$/, "").replace(LAST_STOP, ""));
    const day = HAS_DAY.test(w), hour = HAS_HOUR.test(w) || bare;
    if (led || (!lean && ((day && HAS_DAY.test(it.replace(OFTEN, " "))) || (hour && HAS_HOUR.test(it))))) continue;
    // A number alone is an hour only right behind its day: "practice Friday, 5".
    if (/^\d{1,2}$/.test(w) && !ENDS_DAY.test(it)) continue;
    const join = bare ? " at " : /^the\s+\d/i.test(w) ? " on " : " ";
    t = before + join + w + rest;
    from = (before + join).length + w.length;
  }
  return t;
}
