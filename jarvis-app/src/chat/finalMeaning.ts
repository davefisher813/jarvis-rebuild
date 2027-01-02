// A CHANGE OF MIND IN THE MIDDLE OF A SENTENCE (Dave's order, 26 December 2026, item 6: "a mid-sentence change of mind takes the final meaning").
// "Dinner with Marco tomorrow, actually Friday at 7" is dinner on Friday at 7. "Call Kim, no wait, text Kim I'm late" is a text. His line stays in the
// conversation as he said it; only what it is read as changes, and the receipt shows the final meaning.
//
// It swaps like for like and nothing else: a day for a day, a clock for a clock, an amount for an amount, one of his people for another, one
// instruction for another. Words that only look like a change of mind ("I actually like Friday") are left alone. Pure.
import { readChatter } from "./chatter";
import { normalizeSpoken } from "../paste/spoken";
import { onlyWhen, readWhen } from "../paste/when";
import { OWED_FOR, sureTask } from "../paste/deterministic";
import { remindMe, ringThe } from "../paste/remindWords";
import { whose } from "./apostrophes";

const HM = "(?:(?:oh|um+|uh+|er|ah|hmm+)[,\\s]+)*";
/** Said between two pauses, these take back what stands before them. */
const MARK = new RegExp(`(?:\\s*[,;.\\u2013-\\u2015\\u2026-]+\\s*|\\s+)${HM}(scratch that|strike that|never ?mind(?: that)?|forget (?:that|it)|no[,\\s]+wait|wait[,\\s]+no|no[,\\s]+actually|actually[,\\s]+no|no[,\\s]+sorry|sorry[,\\s]+no|no[,\\s]+my[,\\s]+bad|or rather|i mean|i meant|correction|make (?:that|it)|actually|sorry|my bad|wait|no)\\b(?:[,\\s]+(?:i meant?|make (?:it|that)|let'?s (?:do|say|make it)|change (?:it|that) to|it'?s|that'?s))*[,:.\\s]+(?=\\S)`, "gi");
const DROPS = /^(?:scratch|strike|never|forget)/i, SURE = /^(?:no[,\s]+wait|wait[,\s]+no|no[,\s]+actually|actually[,\s]+no|no[,\s]+sorry|sorry[,\s]+no|no[,\s]+my[,\s]+bad|or rather|i mean|i meant|correction|scratch|strike|never|forget)/i;
const VERB = /^(?:add|call|text|email|message|tell|ping|buy|get|pick up|order|book|schedule|move|push|cancel|delete|remind|set|make|create|send|pay|log|note|mark|finish|do|clean|fix|ask|write|draft|start|put|meet|go|drop|plan|check|return|wash|print|submit|sign|renew|remember)\b/i;
const SPENT = /\b(?:spent|spend|paid|pay|cost|bought|owes?|lent|for \$)\b/i, SUM = /\$?\s?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:dollars|bucks))?/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const low = (s: string) => normalizeSpoken(s).toLowerCase().trim();
/** The last place `words` stand in `t`, replaced. */
const swapLast = (t: string, words: string, to: string): string | null => {
  const all = [...t.matchAll(new RegExp(`(?<![\\w:])${esc(words)}(?!\\w)`, "gi"))], m = all.at(-1);
  return m ? t.slice(0, m.index) + to + t.slice(m.index! + m[0].length) : null;
};

/** "7", "7 tomorrow", "5:30 on Friday": an hour, though no "at" stands before it. It was read for its day alone, and "at 6, no wait, 7 tomorrow" stayed at 6. */
const LONE_CLOCK = /^\d{1,2}(?::\d{2})?(?=$|\s+(?:(?:on|this|next)\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*)\b)/i;
/** The day and the clock he ends on, in the place of the ones before. `head`: how much of `after` says when. */
function when(before: string, after: string, today: string): string | null {
  const toks = after.split(/\s+/);
  for (let n = Math.min(8, toks.length); n > 0; n--) {
    // "Tuesday at 11 in the gym": the "in the" belongs to the gym.
    if (n > 1 && /^(?:at|on|from|for|and|again|too|also|the|in)$/i.test(toks[n - 1]!)) continue;
    const head = toks.slice(0, n).join(" "), said = head.replace(/[,.;!]+$/, ""), spoken = low(said), at = LONE_CLOCK.test(spoken) ? `at ${spoken}` : spoken;
    if (!onlyWhen(at, today)) continue;
    const now = readWhen(at, today), was = readWhen(low(before), today), rest = toks.slice(n).join(" ");
    if (!now.day && !now.time) return null;
    // "Move practice to 4, sorry, 5": an hour after "to" is the one it goes to, and nothing else reads it as a clock.
    const goesTo = now.time && !was.time ? /\bto\s+(\d{1,2}(?::\d{2})?(?:\s*[ap]m)?)$/i.exec(low(before)) : null;
    if (goesTo && !was.day) was.time = { ...now.time!, text: goesTo[1]! };
    // "I need 6, no wait, 7 tomorrow" is how many.
    if (now.day && now.time && !was.time && at !== spoken) return null;
    let out: string | null = before;
    // The words of the old one go, wherever they stand, and the new ones stand in their place. His clock is kept as he said it, both ends of it.
    const day = now.day?.text ?? "", clock = (day ? said.replace(new RegExp(esc(day), "i"), " ") : said).replace(/^\s*(?:at|on|from|and)\s+/i, "").replace(/\s+(?:at|on|from|and)\s*$/i, "").replace(/\s+/g, " ").trim();
    for (const [has, had, words] of [[!!now.day, was.day?.text, day], [!!now.time, was.time?.text, clock]] as const) {
      if (!has || !words) continue;
      const lead = /^(?:at|around|from|by)\s+/i.exec(had ?? "")?.[0] ?? "", ends = words === clock && /\d\s*(?:-|to|till|until)\s*\d/i.test(had ?? "") && !/\d\s*(?:-|to|till|until)\s*\d/i.test(words);
      // "From 4 to 5, no, 5:30": it is the end of it he puts right.
      const put = ends ? had!.replace(/\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?$/i, words) : words === clock && lead ? lead + words : words;
      out = (had && swapLast(out!, had, put)) || (had ? null : `${out} ${/^\d/.test(put) ? `at ${put}` : put}`);
      if (!out) return null;
    }
    return [out, rest].filter(Boolean).join(" ").replace(/\s{2,}/g, " ").replace(/\b(at|on)\s+(at|on)\b/gi, "$2");
  }
  return null;
}
/** One name for another: both are people of his. */
function person(before: string, after: string, names: readonly string[]): string | null {
  const at = (t: string, start: boolean) => names.flatMap((n) => [n, n.split(/\s+/)[0]!]).filter((n) => n.length > 1).sort((a, b) => b.length - a.length).find((n) => new RegExp(start ? `^${esc(n)}(?!\\w)` : `(?<!\\w)${esc(n)}(?!\\w)`, "i").test(t));
  const now = at(after, true), was = now && at(before, false);
  if (!now || !was || was.toLowerCase() === now.toLowerCase()) return null;
  const out = swapLast(before, was, after.slice(0, now.length));
  return out && [out, after.slice(now.length).replace(/^\s*,\s*/, " ")].join("").replace(/\s{2,}/g, " ");
}

/** One thing for another, said with the same small word before it: "call the plumber, I mean the electrician Tuesday" (2 January 2027). */
const LAST_THING = /\b(?:the|my|our|an?)\s+[a-z][\w'\u2019-]*(?:\s+(?!(?:on|at|by|for|to|from|about|with|in|and|or)\b)[a-z][\w'\u2019-]*)?$/i, NEW_THING = /^(?:the|my|our|an?)\s+(?!(?:next|other|same|first|last|one|day|week|month|morning|afternoon|evening|night|end|whole|rest)\b)[a-z][\w'\u2019-]*/i;
function thing(before: string, after: string, mark: string): string | null {
  const was = /^(?:i\s+mean|i\s+meant|or\s+rather|correction|no[,\s]+wait|wait[,\s]+no|no[,\s]+actually|no[,\s]+sorry|sorry[,\s]+no)/i.test(mark) && NEW_THING.test(after) ? LAST_THING.exec(before) : null;
  return was && was.index > 0 ? before.slice(0, was.index) + after : null;
}
/** "Buy two no three cases", "get 2, wait, 3 bags": how many, put right in the same breath. */
const COUNT_WORD = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a\\s+couple|a\\s+few|\\d{1,3})", TURNED = "(?:no|wait|i\\s+mean|i\\s+meant|make\\s+(?:that|it)|actually|sorry)";
const COUNT_AGAIN = new RegExp(`(?<![\\w:$.]|\\b(?:at|to|from|by|until|till|around)\\s)${COUNT_WORD}[,\\s]+${TURNED}(?:[,\\s]+${TURNED})*[,\\s]+(?=${COUNT_WORD}\\s+(?!(?:am|pm|a\\.m|p\\.m|o'?clock|today|tonight|tomorrow|on|at|this|next|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*)\\b)[a-z])`, "i");
/** What he means by the end of the line. The line itself when he never changed his mind. */
const PLAINER: [RegExp, string][] = [
  // "Remind me who Kim is", "remind me what my balance is": he wants to be told now. With an hour on it, it is something to be told then.
  [/^(?:(?:please|can you|could you|hey)[,\s]+)*remind\s+me(?:\s+again)?\s+(?=(?:who|what(?:['\u2019]s)?|where|which|why|how)\b)(?!.*\b(?:at|by)\s+(?:noon|midnight|\d))/i, "tell me "],
  // "Remind me that I need to call Kim at 4", "remind me I owe Marco 40": what comes after is the thing itself.
  [/^((?:(?:please|can you|could you|hey)[,\s]+)*remind\s+me)\s+(?:that\s+)?(?:i|we)(?:['\u2019]ve)?\s+(?:(?:really|still|also)\s+)*(?:(?:need|have|got|ought|want|have\s+got)\s+to|gotta|should|must)\s+(?=[a-z])/i, "$1 to "],
  [/^(?:(?:please|can you|could you|hey)[,\s]+)*remind\s+me\s+(?:that\s+)?(?=(?:i\s+(?:still\s+)?owe|(?:my\s+|the\s+)?[A-Za-z][\w'\u2019-]*(?:\s+[\w'\u2019-]+){0,2}\s+(?:still\s+)?owes?\s+(?:me|us))\b)(?!.*\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|at\s+\d))/i, ""],
  // "Remind me the night before dinner with Marco", "two days before the report is due": what it is about, then how far ahead of it.
  [/^((?:(?:please|can you|could you|hey)[,\s]+)*remind\s+me)\s+(?:on\s+)?((?:the\s+)?(?:night|evening|day|morning)\s+(?:before|of)|(?:an?|one|two|three|four|five|six|ten|\d{1,2})\s+(?:days?|weeks?)\s+before)\s+(?!(?:to|i|we|it|that|this|they|he|she)\b)((?:(?!\sto\s).)+?)(?:\s+(?:is|are|comes)\s+(?:due|up))?[.!]*$/i, "$1 about $3 $2"],
  // "Need bases", "need more chalk": to get.
  [/^(?:(?:now|so|and|then|also|oh)[,\s]+)*(?:still\s+|also\s+)?need\s+(?!(?:to|you|help|it|that|this|him|her|them|someone|somebody|a\s+(?:break|minute|sec|second|nap|hand|favor|ride|reminder|lesson|session|meeting|time|slot)|time|sleep|more\s+time|an?\s+(?:answer|idea|appointment|hour))\b)(?=[a-z\d])/i, "get "],
  // "Need to call Kim", "now I need to call the vet": what he has to do, and none of it is its name.
  [/^(?:(?:now|so|and|then|also)[,\s]+)*(?:(?:really|still|also|just)\s+)*(?:need|have|got)\s+to\s+(?=[a-z])|^(?:(?:now|so|and|then|also)[,\s]+)*gotta\s+(?=[a-z])|^now[,\s]+(?:i|we)\s+(?:need|have|got)\s+to\s+(?=[a-z])/i, "I need to "],
  // "Record the $200 deposit from Kim", "log $200 from the club": it came in. "Note the $40 I owe Marco" is what he owes.
  [/^(?:please\s+)?(?:log|record|enter|track|note|jot\s+down|put\s+down|write\s+down|mark\s+down|add)\s+(?:an?\s+|the\s+|my\s+)?(\$\s?\d[\d,]*(?:\.\d{1,2})?)\s+(?:(?:deposit|payment|check|cheque|refund|income|cash)\s+)?from\s+(?=\S)/i, "got $1 from "],
  [/^(?:please\s+)?(?:log|record|track|note|remember|write\s+down)\s+(?:that\s+|the\s+)?(\$\s?\d[\d,]*(?:\.\d{1,2})?)\s+(?:that\s+)?(i\s+owe\s+.{2,40}|.{2,40}?\s+owes?\s+me)$/i, "$2 $1"],
  // "It cost me 40 to park", "it's $75 for the field": what it was for is said last.
  [/^it\s+cost\s+(?:me|us)\s+(?:about\s+|like\s+)?\$?(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?\s+(?:to|for)\s+(?=[a-z])/i, "paid $$$1 for "],
  [/^it(?:['\u2019]s|\s+is|\s+costs?)\s+(\$\s?\d[\d,]*(?:\.\d{1,2})?(?:\s+(?:an?|per)\s+\w+)?)\s+for\s+((?:the\s+|my\s+|our\s+)?[a-z][\w'\u2019 -]{2,40})$/i, "$2 is $1"],
  [/^(?:new\s+)?expense\s*[:,-]?\s+\$?(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?\s+(?:for\s+|on\s+|at\s+)?(?=[a-z])/i, "paid $$$1 for "],
  [/^(?:please\s+)?(?:log|record|enter|track|jot\s+down|put\s+down|write\s+down|mark\s+down)\s+(?:the\s+|my\s+|an?\s+)?([a-z][\w'\u2019&-]*(?:\s+[\w'\u2019&-]+){0,3}?)\s+(?:for\s+|at\s+|of\s+)?(\$\s?\d[\d,]*(?:\.\d{1,2})?)$/i, "paid $2 for $1"],
  // "Log $40 for gas", "put down $12 for lunch", "add a $25 parking expense": it is spent, and he wants it written down.
  [/^(?:please\s+)?(?:log|record|enter|track|note|jot\s+down|put\s+down|write\s+down|mark\s+down|add|put\s+in)\s+(?:an?\s+)?(?:expense|purchase|charge)\s*(?:of|for|:)?\s+(?=\$?\s?\d)(\$?\s?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:dollars|bucks))?)\s+(?:for|on|at)\s+(?=\S)/i, "paid $1 for "],
  [/^(?:please\s+)?(?:log|record|enter|track|note|jot\s+down|put\s+down|write\s+down|mark\s+down)\s+(\$\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s*(?:dollars|bucks))\s+(?:for|on|at)\s+(?=\S)/i, "paid $1 for "],
  [/^(?:please\s+)?(?:log|record|enter|track|note|jot\s+down|put\s+down|write\s+down|mark\s+down|add|put\s+in)\s+(?:an?\s+|the\s+|my\s+)?(\$\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s*(?:dollars?|bucks))\s+((?:[\w'\u2019&-]+\s+){0,3}[\w'\u2019&-]+?)\s+(?:expense|purchase|charge|receipt)\b/i, "paid $1 for $2"],
  [/^(?:please\s+)?(?:log|record|jot\s+down|put\s+down|write\s+down)\s+(?:an?\s+|the\s+|my\s+)?(\$\s?\d[\d,]*(?:\.\d{1,2})?)\s+(?!(?:from|to|budget|limit|for|on|at|in|off|bill)\b)(?=[a-z])/i, "paid $1 for "],
  // "There's no milk", "we have no paper towels left": it ran out. "There's no practice Friday" is his calendar's to say, and a day is no thing to buy.
  [/^(?:there(?:['\u2019]s|\s+is|\s+are)\s+no|there\s+isn['\u2019]?t\s+any|(?:i|we)(?:['\u2019]ve)?\s+(?:have|got)\s+no|(?:i|we)\s+don['\u2019]?t\s+have\s+any)\s+(?:more\s+)?(?!(?:\S+\s+){0,3}(?:practice|games?|session|lesson|school|work|class|classes|camp|meetings?|time|way|room|rush|reason|problem|need|doubt|point|chance|idea|ideas|news|one|hurry|traffic|power|internet|signal|wi-?fi|service|parking|excuse|answer|money|cash|place|plan|plans|choice|energy|help|words|cure|limit|event|events|tasks?|notes?|today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b)([\w'\u2019-]+(?:\s+[\w'\u2019-]+){0,3}?)(?:\s+(?:left|at home|in the (?:house|fridge|pantry|kitchen|cabinet|closet|garage)|any\s?more))?[.!]*$/i, "we're out of $1"],
  // "Mom said to call her": the thing to do is the call, and "her" is Mom.
  [/^((?:my\s+)?[A-Za-z][\w'\u2019-]*)\s+(?:said|asked\s+me|told\s+me|wants\s+me|needs\s+me|reminded\s+me|texted\s+me|says)\s+to\s+(call|text|email|phone|ring|see|meet|pay|visit)\s+(?:her|him|them)(?:\s+back)?(?=\s|$|[.!])/i, "$2 $1"],
  [/^((?:my\s+)?[A-Za-z][\w'\u2019-]*)\s+(?:asked\s+me|told\s+me|wants\s+me|needs\s+me|reminded\s+me)\s+to\s+(send|give|bring|get|show|mail|buy|make|write|tell)\s+(?:her|him|them)\s+(?=\S)/i, "$2 $1 "],
  [/^(?:my\s+)?[A-Za-z][\w'\u2019-]*\s+(?:asked\s+me|wants\s+me|needs\s+me|reminded\s+me)\s+to\s+(?=[a-z])/i, "i need to "],
  // "Add a task to call the bank", "new event: dinner Friday at 7": what it is comes after the word for it.
  [/^(?:(?:please|can you|could you)\s+)*(?:add|make|create|put\s+in|new|start)\s+(?:an?\s+|another\s+|the\s+)?(?:new\s+)?(?:task|to-?do|to-?do\s+item)\s*(?:\s+(?:to|for|called|named|that\s+says)\s+(?!(?:my|the|our)\s+(?:[\w'\u2019-]+\s+){0,4}(?:inbox|list|tasks|to-?dos?|project|area)\b)|\s*[:\u2013-]\s*)(?=\S)/i, ""],
  [/^(?:(?:please|can you|could you)\s+)*(?:add|make|create|put\s+in|new|schedule|set\s+up)\s+(?:an?\s+|another\s+|the\s+)?(?:new\s+)?(?:event|calendar\s+event|appointment)\s*(?:\s+(?:for|called|named)\s+(?!(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next|this|\d)\b)|\s*[:\u2013-]\s*)(?=\S)/i, ""],
  [/^(?:(?:please|can you|could you)\s+)*(?:i(?:['\u2019]d|\s+would)?\s+(?:need|want|like)\s+to\s+be|i\s+need\s+(?:you\s+)?to\s+be|get\s+me)\s+reminded\s+(?=(?:to|about|of|that)\b)/i, "remind me "],
  [/^(?:(?:please|can you|could you|can i|could i)\s+)*(?:i\s+(?:need|want)|give\s+me|get|set(?:\s+me)?(?:\s+up)?|add|make(?:\s+me)?|create|put(?:\s+in)?)\s+a(?:nother)?\s+(?:new\s+)?reminder\s+(?=(?:to|about|that)\b)/i, "remind me "],
  [/^(?:(?:please|can you|could you|hey)\s+)*don['\u2019]?t\s+let\s+me\s+forget\s+(?!(?:to|that|i|about\s+(?:it|that|this))\b)(?=\S)/i, "don't forget "],
  [/^(?:(?:please|can you|could you)\s+)*(?:make\s+sure|don['\u2019]?t\s+let\s+me\s+forget|help\s+me\s+remember)\s+(?:that\s+)?(?:i\s+(?:remember\s+to\s+|don['\u2019]?t\s+forget\s+to\s+)?|to\s+)(?=[a-z])/i, "i need to "],
  // "Dinner with Marco has to be moved to 8", "practice needs to be cancelled": it is said as what has to happen, and it is the change itself.
  [/^(?:so\s+|and\s+)?((?!(?:i|we|you|it|this|that|he|she|they|somebody|someone)\b)[A-Za-z][\w'\u2019 -]{1,50}?)\s+(?:(?:really|also|just)\s+)*(?:has|have|needs?|got|gotta)\s*(?:to)?\s+(?:be|get)\s+(mov|push|bump)ed\b/i, "$2e $1"],
  [/^(?:so\s+|and\s+)?((?!(?:i|we|you|it|this|that|he|she|they|somebody|someone)\b)[A-Za-z][\w'\u2019 -]{1,50}?)\s+(?:(?:really|also|just)\s+)*(?:has|have|needs?|got|gotta)\s*(?:to)?\s+(?:be|get)\s+(resched|cancel|postpon)(?:uled|led|ed)\b/i, "$2~ $1"],
  // A bill said the same way: "the electric bill has to be paid by the 15th" is when it is due.
  [/^(?:the\s+|my\s+|our\s+)?((?:[\w'\u2019&.-]+\s+){1,3}bill|rent|mortgage|car payment|insurance|tuition)\s+(?:has|needs|got)\s+to\s+(?:be|get)\s+paid\s+(?:by|on|before)\s+(?=\S)/i, "$1 due "],
  [/^(?:please\s+)?(?:get|have)\s+((?:the\s+|my\s+|our\s+)?(?:[\w'\u2019&.-]+\s+){0,3}(?:bill|rent|mortgage|payment|insurance|tuition))\s+paid\b/i, "pay $1"],
  // "I need the roster done by Friday": his to see to.
  [/^(?:i|we)\s+(?:(?:really|also|just)\s+)*(?:need|want|gotta have|have to have)\s+((?:the|my|our|this|that|those|these)\s+[\w'\u2019 -]{2,50}?)\s+(done|finished|completed|ready|fixed|cleaned|signed|submitted|sent|turned\s+in|printed|ordered)\b(?=\s+(?:by|before|today|tomorrow|tonight|on|this|next)\b|[.!]*$)/i, "get $1 $2"],
  // What he looks after, and what it needs: "the car needs an oil change", "my daughter needs new shoes".
  [/^((?:the|my|our)\s+(?:[a-z]+\s+)?(?:car|truck|van|suv|jeep|bike|boat|house|apartment|roof|lawn|yard|garage|kitchen|bathroom|basement|sink|toilet|washer|dryer|dishwasher|fridge|furnace|ac|pool|fence|driveway|deck|porch|dog|puppy|cat|team|kids?|boys?|girls?|son|daughter|baby|office|gym|studio|website|site|phone|laptop|computer|printer|tv))\s+(?:(?:really|also|still)\s+)*needs?\s+((?:an?|some|new|more|another)\s+(?!(?:break|rest|minute|second|hug|moment|day off|nap)\b)\S.*)$/i, "get $1 $2"],
  // "The lawn needs to be mowed", "the roster has to be done by Friday": somebody has to see to it, and it is his list it goes on.
  [/^(?:so\s+|and\s+)?((?:the|my|our|his|her|their)\s+[\w'\u2019 -]{2,50}?)\s+(?:(?:still|really|also|just)\s+)*(?:has|have|needs?|got|gotta)\s*(?:to)?\s+(?:be|get)\s+(done|finished|fixed|cleaned|washed|mowed|painted|replaced|submitted|signed|sent|mailed|paid|ordered|printed|picked\s+up|dropped\s+off|turned\s+in|handed\s+in|filled\s+out|set\s+up|sorted(?:\s+out)?|taken\s+(?:care\s+of|out)|updated|booked|scheduled|renewed|returned|watered|fed|walked|checked|shipped|delivered|packed|changed|repaired|serviced|inspected|registered|filed)\b/i, "get $1 $2"],
  // "I have tomorrow off", "I'm taking Friday off": the day is what he has.
  [/^(?:(?:i|we)(?:['\u2019](?:ve|m|re|ll))?\s+(?:(?:have|got|am|are|will|just|also)\s+)*(?:take|taking|took|get|getting|have|got|having)?|take|taking)\s*((?:this\s+|next\s+)?(?:today|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\s+(?:and|through|to)\s+(?:tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day))?)\s+off[.!]*$/i, "day off $1"],
  [/^(i|we)\s+(?:(?:still|also|really|just|definitely|probably|kinda|kind of)\s+)+(?=(?:need|have|got|gotta|should|must|want)\b)/i, "$1 "],
  // "My mom has a birthday Friday": her birthday is Friday.
  [/^((?:my\s+|our\s+|the\s+)?[A-Za-z][\w-]*)\s+(?:has|is\s+having)\s+(?:an?|her|his)\s+birthday\s+(?!party\b)(?=\S)/i, "$1's birthday is "],
  // "We're playing Friday" is a game.
  [/^(?:we|the\s+(?:boys|girls|team|kids|guys))(?:['\u2019]re|\s+are)?\s+play(?:ing)?\s+(?=(?:(?:on|this|next)\s+)?(?:(?:sun|mon|tues|wednes|thurs|fri|satur)day|tomorrow|tonight|today)\b)/i, "game "],
  // "The plumber wants $200": it is his to pay.
  [/^((?:the|my|our)\s+[a-z][\w'\u2019-]*|[A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+(?:wants|needs|is\s+asking\s+for)\s+(\$\s?\d[\d,]*(?:\.\d{1,2})?)(?=$|[.!]|\s+(?:for|by|before|today|tomorrow|tonight|on|this|next)\b)/, "pay $1 $2"],
  // "I should really call my mom" is said as plainly as "I should call my mom".
  [/^(i|we)\s+(should|must|need|have|ought|gotta)\s+(?:(?:really|probably|definitely|just|also|still|actually|seriously)\s+)+(?=\S)/i, "$1 $2 "],
  [/^i\s+should\s+(?=(?:work\s+out|sleep|read|run|walk|stretch|save|train|exercise|eat)\s+(?:more|better|healthier|less)\b|(?:lose\s+(?:some\s+)?weight|get\s+(?:in\s+shape|stronger|fit)|quit\s+\w+ing|drink\s+(?:more\s+water|less))\b)/i, "i want to "],
  // "I need someone to cover practice", "I need help with camp": somebody has to be found, by him or by his team. "I want Kim to run practice" is said to Kim.
  [/^(?:i|we)\s+need\s+(?:to\s+find\s+)?(someone|somebody)\s+to\s+(?=\S)/i, "find someone to "],
  [/^(?:i|we)\s+need\s+(?:some\s+|more\s+|a\s+little\s+)*help\s+(with|on|for)\s+(?!this\b|that\b|it\b)(?=\S)/i, "find someone to help $1 "],
  [/^(?:[Ii]|[Ww]e)\s+want\s+([A-Z][\w'\u2019-]+)\s+to\s+(?=\S)/, "ask $1 to "],
];
/** "Friday at the latest", "no later than the 5th", "Friday latest": all of them are "by Friday", and none of those words is part of what is due. */
const A_DAY_THEN = "(?:the\\s+)?(?:end\\s+of\\s+(?:the\\s+|this\\s+|next\\s+)?(?:day|week|month)|(?:this\\s+|next\\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|week|month)|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}/\\d{1,2}|\\d{1,2}(?:st|nd|rd|th))(?:\\s+(?:morning|afternoon|evening|night))?(?:\\s+(?:at\\s+)?(?:noon|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a\\.m\\.?|p\\.m\\.?)))?";
const LATEST_AFTER = new RegExp(`(?:\\s*,)?\\s+(?:by\\s+|on\\s+|before\\s+)?(${A_DAY_THEN})\\s*,?\\s+(?:at\\s+(?:the\\s+)?(?:very\\s+)?)?latest\\b`, "i");
const LATEST_FIRST = new RegExp(`(?:\\s*,)?\\s+(?:at\\s+the\\s+(?:very\\s+)?latest|latest)\\s*,?\\s+(?:by\\s+|on\\s+)?(${A_DAY_THEN})(?=\\s*(?:[.,!]|$|and\\b))`, "i");
const LATEST_IS = new RegExp(`^(?:the\\s+)?(?:very\\s+)?(?:latest|last\\s+day)\\s+(?:that\\s+)?(?:i|we)\\s+can\\s+(\\S.*?)\\s+is\\s+(${A_DAY_THEN})[.!]*$`, "i");
function byThen(line: string): string {
  if (!/\b(?:latest|later\s+than|last\s+day)\b/i.test(line) || /\?\s*$/.test(line)) return line;
  return line.replace(LATEST_IS, "$1 by $2").replace(LATEST_AFTER, " by $1").replace(LATEST_FIRST, " by $1").replace(new RegExp(`(?:\\s*,)?\\s+no\\s+later\\s+than\\s+(?=${A_DAY_THEN})`, "i"), " by ");
}
/** "Venmo'd Marco 20" is what he paid, whatever he paid it with. */
const SENT = /^((?:i|we)\s+)?(?:just\s+)?(?:venmo(?:['\u2019]?d|ed)|zelle(?:['\u2019]?d|d)|cash\s?app(?:['\u2019]?e?d|ped)|paypal(?:['\u2019]?e?d|led))\s+(?=\S)/i;
/** "I paid Marco 20 for pizza". */
const PAID_THEM = /^((?:[Ii]|[Ww]e)\s+)?(?:[Jj]ust\s+)?(?:[Pp]aid|[Gg]ave|[Ss]ent)\s+((?!(?:the|for|on|at|my|off|out|in)\b)[A-Za-z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+\$?(\d[\d,]*(?:\.\d{1,2})?)(?:\s+(?:dollars|bucks))?(\s+(?:for|on|at|yesterday|today|last|this)\b.*|)[.!]*$/;
/** "The rent is due on the 1st": the thing is the rent, not "The Rent Is". */
const IS_DUE = /^(?!remind\b)(?!(?:the\s+)?(?:first|second|third|fourth|fifth|last|next|other|rest)\b|(?:it|that|this|these|those|they|everything|what|when|which|nothing)\b)(?:the\s+|my\s+|our\s+)?([a-z][\w'\u2019 -]{1,50}?)(?<!\b(?:that|which|what))\s+(?:is|are)\s+due\s+((?!to\b)\S.*)$/i;
const REFUND = /^(?:(?:i|we)\s+)?(?:just\s+)?(?:got\s+|received\s+)?(?:an?\s+|my\s+|the\s+)?(?:\$\s?(\d[\d,]*(?:\.\d{1,2})?)\s+)?refund(?:ed)?\s*(?:of\s+|for\s+)?(?:\$?\s?(\d[\d,]*(?:\.\d{1,2})?)\s*(?:dollars\s+|bucks\s+)?)?(?:back\s+)?(?:from|by|at)\s+(.+)$/i;
const BILL_LEAD = /^(?:(?:can|could)\s+you\s+|please\s+)*(?:add|new|save|track|put\s+in|log|enter|create|make|set\s+up|record)\s+(?:(?:an?|the|my|another)\s+)?(?:new\s+)?bill\b\s*(?:for\s+|from\s+|called\s+|[:,\u2013-]\s*)?(?:my\s+|the\s+)?/i;
/** "Add an electric bill for 95", "I have a water bill of 40": the words that say to keep it are not what it is called. */
const BILL_KEEP = /^(?:(?:can|could)\s+you\s+|please\s+)*(?:(?:add|new|save|track|put(?:\s+in)?|log|enter|create|make|set\s+up|record)\s+|(?:i|we)(?:['\u2019]ve)?\s+(?:just\s+)?(?:have|got|have\s+got)\s+|there(?:['\u2019]s|\s+is)\s+)(?:(?:an?|the|my|our|another)\s+)?(?:new\s+)?(?=(?:[\w'\u2019&.-]+\s+){1,4}bill\b)/i;
/** "Add a $95 electric bill due January 20", "I have a $60 gym bill": the amount is said before what it is for. */
const AMOUNT_BILL = /^(?:(?:(?:can|could)\s+you\s+|please\s+)*(?:add|new|save|track|put(?:\s+in)?|log|enter|create|make|set\s+up|record)\s+|(?:i|we)(?:['\u2019]ve)?\s+(?:just\s+)?(?:have|got|have\s+got)\s+|(?:just\s+)?got\s+|there(?:['\u2019]s|\s+is)\s+)?(?:(?:an?|the|my|our|another)\s+)?(?:new\s+)?\$\s?(\d[\d,]*(?:\.\d{1,2})?)\s+([a-z][\w'\u2019&. -]{1,38}?)\s+bill\b\s*(?:(?:that['\u2019]?s|which\s+is|is|down|coming|comes)\s+)?(due\s+.+|(?:for|on|by)\s+.+)?$/i;
/** "Add a bill for $95 electric due January 20", "new bill of $95 for electric". */
const AMOUNT_LED = /^(?:of\s+)?\$\s?(\d[\d,]*(?:\.\d{1,2})?)\s*,?\s+(?:(?:for|from|to)\s+(?:the\s+|my\s+)?)?([a-z][\w'\u2019&. -]{1,38}?)(?:\s+bill)?(?:\s*,?\s+(due\s+.+))?$/i;
const ON_THERE = /\s+(?:on|in)\s+(?:there|here|(?:my|the)\s+(?:list|bills?|money|finances|calendar))\b/i;
const BILL_SAYS = new RegExp(`^(?:the\\s+|my\\s+|our\\s+)?(.{2,40}?)\\s*(?:,|:)?\\s*(?:(?:and\\s+)?(?:it['\u2019]?s|it\\s+is|it\\s+was|it\\s+comes\\s+to|it\\s+came\\s+to|that['\u2019]?s|which\\s+is)|is|was|came\\s+to|comes\\s+to|will\\s+be|of|for|at|costs?)?\\s*\\$?\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)(?:\\s*(?:dollars|bucks))?\\s*(?:,\\s*)?(?:(?:and|which|that)\\s+)?(?:(?:it['\u2019]?s|it\\s+is|is|that['\u2019]?s)\\s+)?(due\\s+(?:on\\s+|by\\s+)?.+|(?:on\\s+)?the\\s+\\d{1,2}(?:st|nd|rd|th)\\b.*|every\\s+month.*)?$`, "i");
/** "The electric bill is 120 due the 15th" and "add a bill: internet 80 due January 5" are a bill, an amount and a day, written the one way the reader knows. */
const BY_THE = /\s*(?:\b(?:an?|per|each|every)\s+|\/\s*)(month|mo|year|yr|quarter)\b|\s+(monthly|yearly|annually|quarterly)\b/i;
function asBill(said: string): string | null {
  // "Internet $80 per month due the 5th": how often it comes is said at the end, where the reader looks for it.
  const by = BY_THE.exec(said), often = by ? (/^m/i.test(by[1] ?? by[2]!) ? "every month" : /^q/i.test(by[1] ?? by[2]!) ? "every 3 months" : "every year") : "", line = by ? said.replace(by[0], " ").replace(/\s{2,}/g, " ") : said;
  const as = billOf(line);
  return as && often ? `${as} ${often}` : as;
}
function billOf(line: string): string | null {
  const said_ = line.trim().replace(/[.!]+$/, ""), lead = BILL_LEAD.exec(said_), first = lead ? AMOUNT_LED.exec(said_.slice(lead[0].length)) : AMOUNT_BILL.exec(said_);
  if (first) return `${first[2]} bill $${first[1]}${first[3] ? ` due ${first[3].replace(/^(?:due\s+)?(?:(?:for|on|by)\s+)?/i, "")}` : ""}`;
  const t = lead ? said_ : said_.replace(BILL_KEEP, "").replace(ON_THERE, ""), m = BILL_SAYS.exec(lead ? t.slice(lead[0].length) : t);
  if (!m || /\b(?:paid|spent|pay|i|we|budget|balance)\b/i.test(lead ? "" : t.slice(0, t.indexOf(m[2]!)))) return null;
  const said = m[1]!.replace(/\s+(?:is|was|of|for|at)$/i, "").trim(), named = /\bbill$/i.test(said), known = new RegExp(`^(?:${OWED_FOR})$`, "i").test(said.replace(/\s+bill$/i, ""));
  if (!lead && !named && !(known && m[3])) return null;
  return `${named || known ? said : `${said} bill`} $${m[2]}${m[3] ? ` ${/^due/i.test(m[3]) ? m[3] : `due ${m[3].replace(/^on\s+/i, "")}`}` : named || !known ? "" : " bill"}`;
}
/** "Tomorrow is elite squad at 10:30", "Friday is picture day", "Monday looks like practice at 5 then dinner": what is on that day, said from the day's end.
 *  A clock, or a thing people keep a day for, says so. "Tomorrow is going to be crazy" and "tomorrow is Monday" are about the day itself. */
const DAY_HOLDS = /^(?:(?:so|and|ok|okay|well|looks\s+like)[,\s]+)?((?:this\s+|next\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\s+(?:morning|afternoon|evening|night))?)(?:['\u2019]s\s+(?:looking\s+like|(?:going\s+to|gonna)\s+be)|['\u2019]s|\s+(?:looks\s+like|(?:is\s+)?looking\s+like|is\s+(?:going\s+to|gonna)\s+be|will\s+be|is|are))\s+(?!(?:what|when|where|who|how|if|not|gonna|going\s+to|the\s+(?:day|big\s+day|deadline|last\s+day)|good|great|fine|better|best|bad|busy|crazy|packed|full|open|free|clear|light|slow|out|off)\b)(.{3,200})$/i;
const KEPT_DAY = /^(?:an?\s+|the\s+|my\s+|our\s+)?(?:[\w'\u2019-]+\s+){1,4}(?:day|birthday|b-?day|anniversary|wedding|graduation|party|tournament|game|recital|concert)\b|^(?:an?\s+|the\s+|my\s+|our\s+)?(?:birthday|holiday|graduation|tournament|wedding|recital|concert|funeral)\b/i;
function dayHolds(line: string): string | null {
  const m = DAY_HOLDS.exec(line.trim().replace(/[.!]+$/, ""));
  if (!m || /\?/.test(line)) return null;
  const day = m[1]!, what = m[2]!, born = /^((?:.+?['\u2019]s?|my|our)\s+(?:birthday|b-?day|anniversary))$/i.exec(what);
  if (born) return `${born[1]} is ${day}`;
  return CLOCKED.test(normalizeSpoken(what)) ? `${day} i have ${what}` : KEPT_DAY.test(what) && !/^(?:an?\s+)?(?:long|big|good|bad|great|busy|hard|rough|tough|fun|slow|crazy|nice|full|special)\b/i.test(what) ? `${what} ${day}` : null;
}
const CLOCKED = /\b(?:at|from|by)\s+(?:noon|midnight|\d{1,2}(?::\d{2})?)\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}\s*(?:am|pm|a\.m|p\.m)\b|\b\d{1,2}(?::\d{2})?\s*(?:to|till?|until|-|\u2013)\s*\d{1,2}(?::\d{2})?\b/i;
const COMMON = new Set("will mark bill may june april august art grace hope joy faith rose drew frank rich chase grant pat rob gene ray jack jean dean lane dale glen cliff penny ruby amber dawn eve summer autumn holly ivy lily daisy violet olive sunny chance hunter mason cooper carter parker porter taylor tyler baker cook miller king prince major guy buddy angel christian max sue barb gay dick peg bud stew wade ford lance skip chip trip van doc coach mom dad love page brook sandy misty stormy star sky west north mercy melody harmony serenity destiny diamond crystal gold silver green brown black white gray young long short small little strong sharp swift hardy wise good best early wright field park hill wood woods stone rock banks rivers waters bridges church temple bishop pope".split(" "));
/** A contact's name typed small is still that contact. A name that is also a word ("will", "mark") is left as he typed it. */
export function namesBig(line: string, names: readonly string[]): string {
  let t = line;
  const all = names.flatMap((full) => [full, full.split(/\s+/)[0]!]), known = new Set(all.map((n) => n.toLowerCase()));
  for (const n of all) {
    if (n.length < 3 || COMMON.has(n.toLowerCase()) || !/^[A-Z][a-z]+(?:\s+[A-Z][\w'\u2019-]+)*$/.test(n)) continue;
    const name = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`(?<![\\w@.'\u2019-])${name.toLowerCase()}(?![\\w@]|\\.\\w)`, "g"), n);
    // "Kims lesson", "marcos coming Friday": the mark left out of it.
    if (!/s$/i.test(n) && !known.has(`${n.toLowerCase()}s`)) t = t.replace(new RegExp(`(?<![\\w@.'\u2019-])(?:${name}|${name.toLowerCase()})s(?=\\s+(?!(?:and|or|is|are|was|were|at|on|to|in|for|with|from)\\b)[\\w$])`, "g"), `${n}'s`);
  }
  // "Text Marco Kim and Josh": three of his people, with no pause between them.
  const firsts = names.map((n) => n.split(/\s+/)[0]!).filter((n) => n.length > 2 && !COMMON.has(n.toLowerCase())), wholes = new Set(names.map((n) => n.split(/\s+/).slice(0, 2).join(" ")));
  if (firsts.length > 1) { const one = `(?:${firsts.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`; t = t.replace(new RegExp(`(?<![\\w'\u2019-])(${one})\\s+(?=(${one})(?![\\w'\u2019-])(?:\\s*,|\\s+and\\b))`, "g"), (both: string, a: string, b: string) => (wholes.has(`${a} ${b}`) || a === b ? both : `${a}, `)); }
  return whose(t);
}
const ADD_IT = /^(?:(?:please|can you|could you)\s+)*add\s+(?!["\u201c])(.+?)[.!]*$/i;
/** "Save Kim's email: kim@x.com", "change Kim's number to 555 0134", "Kim's new number is ...": what her card says now. */
const CARD_SAYS = /^(?:(?:save|add|put\s+in|put|note|store|update|change|set|fix|correct)\s+)?([A-Z][\w.'\u2019-]*(?:\s+[A-Z][\w.'\u2019-]*)?['\u2019]s)\s+(?:(?:new|current|correct|right|cell|work|home)\s+)*(phone(?:\s+number)?|number|cell|mobile|e-?mail(?:\s+address)?|address|birthday)\s*(?:\s+(?:is\s+now|is|to|as|=)\s+|\s*[:,\u2013-]\s*|\s+(?=\+?[\d(][\d\s().-]{5,}\d$|\S+@\S+$))(\S.*)$/;
/** The plain way of saying the same thing: "I need a reminder to call the vet" is "remind me to call the vet". */
/** HOW A LINE STARTS WHEN IT GOES ON FROM THE ONE BEFORE ("and order the trophies by Friday", "oh and buy tape", "one more thing, call the vet"). He is
 *  listing, a line at a time, and the word is no part of the thing: it was saved as "And Order the Trophies". */
const FORGOT = /^(?:and |but |also )?i(?: (?:totally|completely|just|still|almost|kinda|also))* (?:forgot|keep forgetting|never got around|didn'?t get around|haven'?t gotten around|still need|still have|need to remember|gotta remember|have to remember) to (?!(?:tell you|mention|say|add|let you know)\b)(?=[a-z])/i;
export const GOES_ON = /^(?:(?:oh(?! (?:no|my|well|yes|yeah|man|wow|god|shit|fuck|hell|really|nice|good|great)\b)|oh yeah|and|also|plus|then|so(?! (?:far|so|that|much|many|long|good)\b)|ok(?:ay)?|alright|um+|uh+|next(?=\s*[,:])|next up|(?:one (?:more|other|last)|another|last) thing(?! i\b)|(?:another|last) one(?=\s*[,:])|(?:i )?almost forgot|before i forget|i forgot(?=\s*[,:.])|(?:i )?(?:also )?(?:forgot|meant|wanted|needed) to (?:tell you|mention|say|add|let you know)(?: that| about)?|while (?:i['\u2019]?m|we['\u2019]?re|you['\u2019]?re) at it|on top of that|(?:oh )?(?:shit|crap|damn(?: it)?|dang(?: it)?|fuck|ugh+|omg|oh my god|yikes|wow|haha+|lol|hmm+|well(?! (?:checks?|check-?ups?|visits?|child|baby|woman|water|pump|exams?|appointments?|done)\b)|yo|hey|alrighty)|(?:man|dude|bro|bruh|yeah|yes|yep|sure|sorry|please|haigen|jarvis|alfred)(?=\s*,|\s+(?:i|i'?m|i'?ll|i'?ve|we|we'?re|you|it|it'?s|that|that'?s|my|can|could|just|don'?t|remind|also)\b))\b[\s,.:;!\u2013-\u2015-]*)+(?=[a-z\d"'\u201c$])/i;
/** Said to put the last thing right: what follows belongs to it, so it stays on the line. */
const PUTS_RIGHT = /^(?:no|nope|nah|wait|actually|sorry|oops|whoops|my (?:bad|mistake)|not\b|that'?s (?:not|wrong)|wrong|never ?mind|nvm|forget|scratch|stop|cancel|hold (?:on|up))\b/i;
/** Words for somebody else, or words to keep: "thanks" at the end of them is one of them. */
const HIS_TEXT = /^(?:(?:please|can you|could you)\s+)*(?:text|tell|email|message|let|ask|note|write|jot|remember|idea|draft|reply|say)\b|["\u201c:]/i;
/** "Thanks man, add milk", "nice, now add bread", "add milk, thanks": what he asks for, without what was only said around it. */
function withoutTalk(line: string): string {
  if (readChatter(line)) return line;
  const talk = (s: string) => { const c = readChatter(s); return !!c && c.kind !== "request"; };
  const front = /^([^,.;!?\n]{1,60})[,.;!?]+\s+(?=\S)([\s\S]+)$/.exec(line);
  if (front && !PUTS_RIGHT.test(front[1]!.trim()) && talk(front[1]!)) return front[2]!.replace(/^(?:and|but|so|now|then)\s+/i, "");
  // "Add milk thanks man" has no pause in it. "Send Kim a thank you" ends on the thing itself.
  const polite = HIS_TEXT.test(line.trim()) ? null : /^([\s\S]+?)\s+(?:please (?:and|&) (?:thank you|thanks|ty)|thanks|thank you|thx|tysm|ty|pls|plz)(?:\s+(?:man|bro|dude|buddy|boss|so much|a lot|again|haigen|jarvis|alfred))*[.!]*$/i.exec(line);
  if (polite && !/\b(?:an?|the|my|our|his|her|their|your|big|quick|nice|short|say|says|saying|said|for|with|of|and|write|him|them|us)$|^(?:send|say|tell|text|email|write|give)\s/i.test(polite[1]!)) return polite[1]!.replace(/[,;\s]+$/, "");
  const back = HIS_TEXT.test(line.trim()) ? null : /^([\s\S]+?)[,.;!]+\s+([^,.;!?\n]{1,60})[.!]*$/.exec(line);
  return back && talk(back[2]!) && !talk(back[1]!) && !/^(?:no|not)\b/i.test(back[2]!.trim()) ? back[1]! : line;
}
/** "It's at 3 on Tuesday, not 2": the end of it is what it is not. */
const IS_NOT = /^(.*?\S)[,\s]+(?:and\s+)?not\s+((?:(?:at|on)\s+)?(?:(?:this|next)\s+)?[^\s,.!?]+(?:\s?[ap]\.?m\b\.?)?)(?=$|[\s,.!])[.!]*(.*)$/i;
/** "Dinner is at 8, not 7" is about the dinner that is there, so it is read with his calendar in hand (oneThing.ts). */
export const NOT_THEN = /^(.+?)\s+(?:is|are|starts?|begins?)\s+(?:actually\s+)?((?:at|on)\s+.+?)[,\s]+(?:and\s+)?not\s+((?:(?:at|on)\s+)?[^\s,.!?]+(?:\s?[ap]\.?m\b\.?)?)[.!]*$/i;
export function plainly(line: string): string {
  if (line.length > 400) return line;
  const isNot = IS_NOT.exec(line), day0 = "2026-01-01";
  // What it is not is an hour or a day too. "At the barn tomorrow, not the rec center" lost its "not", and a text went out with both places in it.
  if (isNot && !NOT_THEN.test(line) && onlyWhen(low(isNot[2]!), day0) && (/\d/.test(isNot[2]!) || ((w) => !!w.time || !!w.day)(readWhen(low(isNot[2]!), day0))) && ((w) => !!w.time || !!w.day)(readWhen(low(isNot[1]!), day0))) return plainly(isNot[1]! + isNot[3]!);
  // What he goes on from is taken off first: "also text Marco thanks" is a text that says thanks. "Ok great" and "so tired" are said to it, whole.
  if (GOES_ON.test(line) && !readChatter(line)) { const rest = line.replace(GOES_ON, ""); if (rest && rest !== line) return plainly(rest); }
  const bare = withoutTalk(line);
  if (bare !== line) return plainly(bare);
  // "I forgot to call the bank" is still to be done.
  if (FORGOT.test(line.replace(/[\u2018\u2019]/g, "'")) && !/\?\s*$/.test(line)) return plainly(line.replace(/[\u2018\u2019]/g, "'").replace(FORGOT, "").replace(/\s+(?:yesterday|last (?:night|week)|earlier|this morning)(?=[.!]*$)/i, ""));
  // One he has, by its name, and a new one, each in the one way the rest of the app reads it.
  const ring = ringThe(line) ?? remindMe(line, sureTask);
  if (ring && ring !== line) return plainly(ring);
  line = byThen(line);
  for (const [re, to] of PLAINER) if (re.test(line)) return line.replace(re, to).replace(/^push(?:e)\b|^bumpe\b/i, (v) => v.slice(0, -1)).replace(/^(resched|cancel|postpon)~/i, (v) => ({ r: "reschedule", c: "cancel", p: "postpone" } as Record<string, string>)[v[0]!.toLowerCase()]!);
  // An amount said with no dollar sign is dollars, and what it was for is what it is called.
  if (SENT.test(line)) return line.replace(SENT, "$1paid ").replace(/(\s)(\d[\d,]*(?:\.\d{1,2})?)(?=\s|$)(?!\s*(?:%|am|pm|people|of us))/i, "$1$$$2");
  const paid = PAID_THEM.exec(line);
  if (paid) return `${paid[1] ?? ""}paid ${paid[2]} $${paid[3]}${paid[4] ?? ""}`;
  const due = IS_DUE.exec(line.trim().replace(/[.!]+$/, ""));
  if (due && !/\d/.test(due[1]!)) return `${due[1]} due ${due[2]}`;
  const back = REFUND.exec(line.trim().replace(/[.!]+$/, "")), much = back?.[1] ?? back?.[2];
  if (back && much) return `got paid $${much} from ${back[3]}`;
  // "Add milk" is milk. "Add photos to the website" is a thing to do.
  const card = CARD_SAYS.exec(line.trim().replace(/[.!]+$/, ""));
  if (card) return `${card[1]} ${card[2]!.replace(/\s+(?:number|address)$/i, (x) => (/^e-?mail/i.test(card[2]!) ? "" : x))} is ${card[3]}`;
  // The amount said first is a bill before it is anything else to add.
  const first = /\bbill\b/i.test(line) && /\$\s?\d[\d,.]*(?:\s*(?:\/|an?|per|each|every)\s*(?:month|mo|year|yr|quarter))?\s+[a-z]/i.test(line) ? asBill(line) : null;
  if (first) return first;
  const added = ADD_IT.exec(line.trim());
  // "Add milk and gas was 41", "Add milk. Add eggs.": two things, and only the first of them is what is added here.
  if (added && !/(?<!\b(?:dr|mr|mrs|ms|st|mt|jr|sr|no|vs|lbs?|oz|pkgs?|doz|qts?|gals?|tbsp|tsp|pt|ct|approx))[.;!?]\s+[a-z]|\badd\s+\S/i.test(added[1]!) && !/(?:,|\band\b)\s+(?:(?:the|my|and)\s+)*\S+(?:\s\S+)?\s+(?:was|were|cost|ran(?:\s+me)?|came\s+(?:out\s+)?to)\s+(?:me\s+)?\$?\d/i.test(added[1]!) && !/\s(?:to|on|in|into|onto|for|as|under|with)\s/i.test(added[1]!) && added[1]!.split(/\s+/).length <= 6 && !/\bsubscription\b/i.test(added[1]!) && !/^(?:up|an?\s+(?:new\s+)?(?:task|event|note|reminder|bill|contact|person|goal|project|list|decision|area)|(?:task|event|note|reminder|bill|contact|goal|project|decision|area)s?)\b/i.test(added[1]!)) return added[1]!;
  return asBill(line) ?? dayHolds(line) ?? line;
}

const HOUR_BEFORE = /\b(?:at|to|from|by|around|until|till)\s+\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?$/i, HOUR_AFTER = /^(?:at\s+)?\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\b\.?)?(?=$|[,.;!?]|\s+(?:on|with|in\s+the|today|tonight|tomorrow|this|next|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*)\b)/i;
export function finalMeaning(line: string, today: string, names: readonly string[] = []): string {
  if (line.length > 600) return line;
  let t = line.replace(COUNT_AGAIN, "");
  for (let i = 0; i < 4; i++) {
    // "No, actually 5:30": nothing stands before it in this line to change. It is about the last thing, which is read elsewhere.
    const all = [...t.matchAll(MARK)].filter((m) => m.index! > 0 && !/^(?:(?:no|nope|oh|ok|okay|yes|yeah|yep|hey|hmm+|um+|uh+|wait|sorry|actually|well|so|and|but)\b[,.\s]*)*$/i.test(t.slice(0, m.index)));
    let next: string | null = null;
    for (const m of all) {
      const before = t.slice(0, m.index).trimEnd(), after = t.slice(m.index! + m[0].length).trim(), mark = m[1]!, pause = /[,;.\u2013-\u2015\u2026-]/.test(m[0].slice(0, m[0].toLowerCase().indexOf(mark.toLowerCase())));
      if (!after) continue;
      // "I better not forget it this year", "don't forget it": nothing is taken back.
      if (/^(?:forget|never)/i.test(mark) && /(?:\b(?:not|never|to|always|gonna|will|might|would|could|cannot|you)|n['\u2019]?t|['\u2019]ll)$/i.test(before)) continue;
      if (DROPS.test(mark)) {
        // "Milk and bread, scratch that, milk and eggs": the one thing before it goes, not the whole line.
        const keep = /^(.*(?:,|;|\.|\band\b)\s*)\S.*$/is.exec(before)?.[1] ?? "";
        next = VERB.test(after) || !keep ? (keep && !VERB.test(before.slice(keep.length)) ? null : keep + after) : keep + after;
        next ??= after;
        break;
      }
      // "No" and "sorry" are only words until a pause makes them a change of mind.
      // Between two hours they need none: "move practice to 4 sorry 5".
      if (/^(?:no|sorry|wait|make (?:it|that))$/i.test(mark) && !pause && !(HOUR_BEFORE.test(before) && HOUR_AFTER.test(after))) continue;
      next = SPENT.test(before) && SUM.test(before) && new RegExp(`^${SUM.source}(?![\\d:]|\\s*(?:am|pm)\\b)`, "i").test(after) && !/^\d{1,2}(?::\d{2})?\s*(?:am|pm|o'?clock)/i.test(after)
        ? (() => { const amount = new RegExp(`^${SUM.source}`).exec(after)![0], was = [...before.matchAll(new RegExp(SUM.source, "g"))].at(-1)!; return before.slice(0, was.index) + (was[0].startsWith(" ") ? " " : "") + amount.trim() + before.slice(was.index! + was[0].length) + after.slice(amount.length).replace(/^\s*,\s*/, " "); })()
        : when(before, after, today) ?? person(before, after, names) ?? thing(before, after, mark);
      // A whole new instruction, said over the old one: "remind me to call Kim, no wait, email Kim".
      if (!next && SURE.test(mark) && VERB.test(after)) {
        const words = [...before.matchAll(/\S+/g)].filter((w) => VERB.test(before.slice(w.index)) && (w.index === 0 || /(?:^|\s)$/.test(before.slice(0, w.index)))), last = words.at(-1);
        next = last ? before.slice(0, last.index) + after : after;
      }
      if (next) break;
    }
    if (!next || next === t) return t;
    t = next.trim();
  }
  return t;
}
