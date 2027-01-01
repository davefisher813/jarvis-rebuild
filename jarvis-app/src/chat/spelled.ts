// HIS OWN SPELLING, READ AS HE MEANS IT (27 December 2026). He types with his thumbs and he talks to it, so a line holds "tmrw", "fri", "abt", "u", a
// dropped apostrophe and an "uh" in the middle of it. Every reader in the conversation had to know each of those for itself, and the ones that did not
// got it wrong: "tomorrows sched pls" was saved as a task, "pay electric bill fri" lost its Friday, and "uh take that back" was a new thing to do. So
// his line is spelled out once, before anything reads it, and everything after that reads plain words.
//
// It changes how a word is spelled and never what he said. The line in the conversation stays as he typed it, and what is somebody else's (pasted
// words) is never put through it. A word that is also something else ("ill", "were", "sat", "sun") is only read where the words around it say which.
// "w/" stays: a shorthand that is not a day, a time or a word a reader needs is his own spelling, and it stays in what he saves (paste/spoken.ts). Pure.

import { clocksSaid } from "../paste/spoken";
import { monthFirst } from "../paste/when";
import { meantWord } from "./typos";

/** Each word by itself, and nothing inside an address, a link, a tag or a hyphened name. */
const alone = (words: string, flags = "gi") => new RegExp(`(?<![\\w@./'\\u2019#$&-])(?:${words})(?![\\w@/'\\u2019&-]|\\.\\w)`, flags);

const WORDS: readonly (readonly [RegExp, string])[] = ([
  // The apostrophe a thumb leaves out.
  ["whats|wats|wuts|whts", "what's"], ["wheres", "where's"], ["whens|wens", "when's"], ["whos", "who's"], ["hows", "how's"], ["thats", "that's"], ["theres", "there's"], ["heres", "here's"],
  ["im", "i'm"], ["ive", "i've"], ["youre", "you're"], ["youve", "you've"], ["youll", "you'll"], ["theyre", "they're"], ["theyve", "they've"], ["theyll", "they'll"], ["weve", "we've"], ["hes", "he's"], ["shes", "she's"], ["itll", "it'll"],
  ["dont|dnt", "don't"], ["doesnt", "doesn't"], ["didnt", "didn't"], ["cant", "can't"], ["couldnt", "couldn't"], ["shouldnt", "shouldn't"], ["wouldnt", "wouldn't"], ["wont", "won't"], ["isnt", "isn't"], ["arent", "aren't"], ["wasnt", "wasn't"], ["werent", "weren't"],
  ["hasnt", "hasn't"], ["havent", "haven't"], ["hadnt", "hadn't"], ["aint", "ain't"], ["whatd", "what did"], ["howd", "how did"], ["whered", "where did"],
  // Days, however short.
  ["tmrw|tmw|tmr|tomm?or+ow|tomorow|2morrow|2moro", "tomorrow"], ["tmrws|tmws|tomorrows", "tomorrow's"], ["todays|2days", "today's"], ["tonights", "tonight's"], ["yesterdays", "yesterday's"], ["2day|tdy|2dy", "today"], ["2nite|tonite", "tonight"], ["yest|yday|ystrday", "yesterday"],
  ["fri", "Friday"], ["thurs|thur|thu", "Thursday"], ["tues|tue", "Tuesday"], ["weds", "Wednesday"], ["wknd|wkend", "weekend"], ["wk", "week"], ["wks", "weeks"], ["nxt", "next"], ["nite", "night"],
  // Words.
  ["pls|plz|plss+|plse", "please"], ["wat|wut|wht", "what"], ["wen|whn", "when"], ["abt", "about"], ["bc|cuz|cus|coz|becuz", "because"], ["b4", "before"], ["thru", "through"], ["ppl", "people"], ["bday|b-day", "birthday"], ["prolly|prob", "probably"],
  ["txt", "text"], ["txted|txtd", "texted"], ["txting", "texting"], ["txts", "texts"], ["msg|msgd?e", "message"], ["msgs", "messages"], ["sched|skedule|scedule", "schedule"], ["scheds", "schedules"], ["resched", "reschedule"], ["mins", "minutes"],
  ["teh|hte", "the"], ["adn", "and"], ["yuo", "you"], ["tsk", "task"], ["tsks", "tasks"], ["chng|chnge", "change"], ["soom", "soon"], ["payed", "paid"], ["any1", "anyone"], ["some1", "someone"], ["every1", "everyone"], ["mnth", "month"], ["(?<=\\b(?:this|last|next|per|each|every)\\s)mo", "month"], ["(?<=\\b(?:this|last|next|per|each|every)\\s)yr", "year"], ["(?<=\\bhow many\\s)min", "minutes"], ["rember|rembr|remeber|remebr", "remember"], ["remembr", "remember"], ["prev", "previous"], ["wheneva", "whenever"],
  ["goin", "going"], ["doin", "doing"], ["comin", "coming"], ["havin", "having"], ["makin", "making"], ["takin", "taking"], ["sayin", "saying"], ["tryin", "trying"], ["seein", "seeing"], ["leavin", "leaving"], ["playin", "playing"], ["movin", "moving"], ["meetin", "meeting"], ["needin", "needing"],
  ["wanna", "want to"], ["lemme", "let me"], ["gimme", "give me"], ["tryna", "trying to"], ["imma|ima", "i'm going to"], ["idk", "i don't know"], ["cud", "could"], ["shud", "should"], ["wud", "would"], ["evry", "every"], ["evrything", "everything"], ["fone", "phone"], ["alot", "a lot"], ["w/o", "without"], ["['\u2019]?(?<!\\b(?:the|an?|one|two|each|every)\\s)em(?!\\s+(?:dash|space|square))", "them"], ["(?<=\\b(?:my|the|our|an|his|her|their|that|this|any|next|other|cancel|move|push|change)\\s(?:\\w+\\s)?)appt", "appointment"], ["(?<=\\b(?:my|the|our|all|any|these|those)\\s(?:\\w+\\s)?)appts", "appointments"],
  ["(?<=\\b(?:my|our|these|those|all|any|some|few|many|\\d)\\s)taks", "tasks"], ["(?<=\\b(?:in|by|since|until|till|this|next|last|for)\\s)jan", "January"], ["(?<=\\b(?:in|by|since|until|till|this|next|last)\\s)feb", "February"], ["(?<=\\b(?:in|by|since|until|till|this|next|last)\\s)aug", "August"], ["(?<=\\b(?:in|by|since|until|till|this|next|last)\\s)sept?", "September"], ["(?<=\\b(?:in|by|since|until|till|this|next|last)\\s)oct", "October"], ["(?<=\\b(?:in|by|since|until|till|this|next|last)\\s)nov", "November"], ["(?<=\\b(?:in|by|since|until|till|this|next|last)\\s)dec", "December"], ["acct", "account"], ["accts", "accounts"], ["w(?=\\s+(?:the|my|our|a|an|his|her|their|this|that|it|him|them)\\b)", "with"],
] as const).map(([from, to]) => [alone(from), to] as const);

/** As he had it: a capital where he put one, and a shout where he was shouting. */
const cased = (was: string, now: string): string => {
  const letters = was.replace(/[^A-Za-z]/g, "");
  if (letters.length > 2 && letters === letters.toUpperCase()) return now.toUpperCase();
  if (/^i\b/.test(now)) return `I${now.slice(1)}`;
  return /^[A-Z]/.test(was) ? now.charAt(0).toUpperCase() + now.slice(1) : now;
};

/** Said while he thinks, wherever it falls. */
const SOUNDS = /(?<![\w'\u2019-])(?:u+h+m*|u+m+|erm+)(?![\w'\u2019-])[,.\u2026]*\s*/gi;
/** Between two pauses, these say nothing. "I like, need three" and "you know the one" are left alone. */
const PAUSED = /,\s*(?:like|you know|i guess|or whatever|basically)\s*,\s*/gi;

const DAY = "(?:sun|mon|tues|wednes|thurs|fri|satur)day|tomorrow|today|tonight";
/** "Mon", "wed", "sat" and "sun" are a day where only a day can stand. */
const DAY_AFTER = /\b((?:on|by|this|next|last|every|until|till|before|after|for|since|from|through|all)\s+)(mon|wed|sat|sun)(?=\s*$|\s*[,.;!?]|\s+(?:morning|afternoon|evening|night|at|and|or|to|through|i|we|what|do|am)\b|\s*(?:-|\u2013)\s*(?:mon|tue|wed|thu|fri|sat|sun))/gi;
const DAY_PART = /(?<![\w'\u2019-])(mon|wed|sat|sun)(?=\s+(?:morning|afternoon|evening|night|am|pm)\b)/gi;
/** The last word of a line that asks or tells somebody to do something: "pay rent mon", "whats on sat". "The kids sat" is not a day. */
const DAY_LAST = /^((?:(?:please|can you|could you|also|and|i|we|gotta|need to|have to|got to)\s+)*(?:pay|call|text|email|book|order|buy|get|pick up|drop off|send|finish|move|cancel|push|remind|schedule|order|return|submit|sign|renew|clean|mow|meet|see|what|what's|whats|anything|am|do|is|free|busy|open|show)\b.*?\s)(mon|wed|sat|sun)(?=[.!?]*$)/i;
const FULL: Record<string, string> = { mon: "Monday", wed: "Wednesday", sat: "Saturday", sun: "Sunday" };
const full = (d: string) => FULL[d.toLowerCase()]!;

// ---- an amount said in words ("forty two dollars", "a hundred and fifty bucks") ----
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const NUMBER = `(?:${[...ONES.slice(1), ...TENS, "hundred", "thousand"].join("|")})`;
const AMOUNT = new RegExp(`(?<![\\w-])((?:an?\\s+(?=hundred|thousand))?${NUMBER}(?:(?:\\s+and)?[\\s-]+${NUMBER})*)\\s+(dollars?|bucks)\\b`, "gi");
/** "Two hundred and fifty" is 250, "twelve hundred" is 1200. Null: it is not one number ("five ten"). */
export function numberSaid(words: string): number | null {
  let whole = 0, part = 0, last = Infinity;
  for (const w of words.toLowerCase().split(/[\s-]+/)) {
    if (w === "a" || w === "an") { part = 1; continue; }
    if (w === "and") continue;
    if (w === "hundred") { part = (part || 1) * 100; last = 100; continue; }
    if (w === "thousand") { whole += (part || 1) * 1000; part = 0; last = Infinity; continue; }
    const ten = TENS.indexOf(w), one = ONES.indexOf(w), n = ten >= 0 ? (ten + 2) * 10 : one;
    if (n < 0 || (last < 100 && !(last >= 20 && last % 10 === 0 && n < 10))) return null;
    part += n;
    last = n;
  }
  return whole + part;
}

// ---- slips of the thumb, and what a phone writes down in words (the stress bench, 31 December 2026) ----
const DATE_SAID = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth", "twenty first", "twenty second", "twenty third", "twenty fourth", "twenty fifth", "twenty sixth", "twenty seventh", "twenty eighth", "twenty ninth", "thirtieth", "thirty first"];
const DATE_WORDS = new RegExp(`(\\b(?:sun|mon|tues|wednes|thurs|fri|satur)day,?\\s+(?:the\\s+))(${[...DATE_SAID].reverse().map((d) => d.replace(" ", "[\\s-]+")).join("|")})\\b`, "gi");
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
/** "I spent twelve fifty on lunch", "paid a hundred and twenty for cones": an amount, with no word for money. "Twelve fifty" is 12.50. */
const SPENT_SAID = new RegExp(`(\\b(?:spent|paid|cost(?:\\s+(?:me|us))?)\\s+)((?:an?\\s+(?=hundred|thousand))?${NUMBER}(?:(?:\\s+and)?[\\s-]+${NUMBER})*)(?=\\s+(?:on|for|at)\\b|\\s*[.!]*$)`, "gi");
function slips(line: string): string {
  return line
    // "3;30pm", "3pmm", "@ 3": the clock that was meant.
    .replace(/(?<![\d;])((?:1[0-2]|0?[1-9]));([0-5]\d)(?=\s*(?:[ap]\.?m\b|$|[\s,.]))/gi, "$1:$2").replace(/(\d\s?)(?:pmm|ppm|pn|mp)\b/gi, "$1pm").replace(/(\d\s?)(?:amm|aam)\b/gi, "$1am").replace(/\s@\s*(?=\d{1,2}(?::?[0-5]\d)?\s*(?:[ap]\.?m?\b|$|[\s,.]))/gi, " at ")
    // "Ad buy cones to my list": a card for the paper is "an ad".
    .replace(/^(\s*)ad(?=\s+(?!(?:for|in|on|about|campaign|copy|agency|is|was)\b)[a-z]\S*\s+\S)/i, (_w, sp: string) => `${sp}add`)
    .replace(DATE_WORDS, (_m, lead: string, d: string) => lead + nth(DATE_SAID.indexOf(d.toLowerCase().replace(/[\s-]+/g, " ")) + 1))
    .replace(SPENT_SAID, (all, lead: string, words: string) => {
      const n = numberSaid(words);
      if (n !== null) return `${lead}$${n}`;
      const w = words.toLowerCase().split(/[\s-]+/), at = w.findIndex((_, i) => i > 0 && (numberSaid(w.slice(i).join(" ")) ?? 0) >= 10 && numberSaid(w.slice(0, i).join(" ")) !== null), big = at > 0 ? numberSaid(w.slice(0, at).join(" "))! : 0, small = at > 0 ? numberSaid(w.slice(at).join(" "))! : 0;
      return at > 0 && big < 100 && small < 100 ? `${lead}$${big}.${small}` : all;
    });
}

/** His line, spelled out. A line with nothing to spell comes back as it was. */
export function spelled(line: string): string {
  if (line.length > 4000) return line;
  let t = line.replace(SOUNDS, "").replace(PAUSED, " ");
  if (!t.trim()) return line;
  // "Jot this down.. summer camp": a pause, typed.
  t = t.replace(/(?<=[\w'\u2019])\s*(?:\.{2,}|\u2026)\s*(?=[A-Za-z$\d])/g, ", ");
  t = slips(t);
  for (const [re, to] of WORDS) t = t.replace(re, (was: string) => cased(was, to));
  // A capital in the middle of a line is a name, and stays as he wrote it.
  t = t.replace(/(?<![\w@./'\u2019#$&-])[A-Za-z][a-z]{3,}(?![\w@/'\u2019&-]|\.\w)/g, (w, at: number) => { const to = /^[A-Z]/.test(w) && at > 0 ? null : meantWord(w); return to ? (/day$|ary$|ber$/.test(to) && !/^(?:reminder|remember|yesterday)$/.test(to) ? to.charAt(0).toUpperCase() + to.slice(1) : cased(w, to)) : w; });
  t = t
    // "U", "ur" and "r", and "n" between two words. A capital of these is a name or an initial.
    .replace(/(?<![\w@./'\u2019&-])u(?![\w@/'\u2019&.-]|\s+of\b)/g, "you").replace(/(?<![\w@./'\u2019&-])ur(?![\w@/'\u2019&-])/g, "your")
    .replace(/(?<![\w@./'\u2019&-])r(?=\s+(?:you|we|they|the|my|there|these|those|any)\b)/g, "are").replace(/([\w,])\s+n\s+(?=[a-z]{2})/g, "$1 and ").replace(/\b1st(?=\s+(?:\d|two|three|four|few|one|ones|thing|task)\b)/gi, "first").replace(/\b2nd(?=\s+(?:one|thing|task)\b)/gi, "second").replace(/\b3rd(?=\s+(?:one|thing|task)\b)/gi, "third").replace(/(?<=\babout\s)(jan|feb|aug|sept?|oct|nov|dec)(?![\w'\u2019-])/g, (m) => ({ jan: "January", feb: "February", aug: "August", sep: "September", sept: "September", oct: "October", nov: "November", dec: "December" })[m]!).replace(/(?<=[A-Za-z]{2}\s)w(?=\s+[A-Za-z][a-z])(?!\s+(?:is|was|are|has|and|or)\b)/g, "with")
    .replace(/(?<![\w'\u2019-])(?<!\b(?:an?|the|my|our|her|his|an|as)\s)rn(?=\s*$|\s*[?.!,]|\s+(?:and|or|but|so)\b)/g, "right now")
    // "Id like", "ill call", "were moving practice", "its on friday": the word that is meant is the one that fits what comes after it.
    .replace(/(?<![\w'\u2019-])id(?=\s+(like|love|rather|want|need|prefer|say)\b)/gi, (w, next: string) => (w === "ID" && next !== next.toUpperCase() ? w : cased(w, "i'd")))
    .replace(/(^|[,.;!?]\s*|\b(?:and|but|so|then|that|ok|okay|yes|yeah|no|if|says?|said)\s+)ill(?=\s+(?:be|call|text|email|do|get|have|take|send|bring|pick|see|let|try|need|come|go|meet|pay|handle|finish|check|drop|just|probably)\b)/gi, (_m, lead: string) => `${lead}I'll`)
    .replace(/(^|[,.;!?]\s*|\b(?:said|says|saying|that|and|but|so|then|think|know|because|if|when|since|hey|ok|yeah)\s+)were(?=\s+(?:not\s+|all\s+|still\s+|just\s+|now\s+|about\s+to\s+)*(?:\w{2,}ing|gonna|going|out\s+of|low\s+on|good|set|done\s+with|off|at\s+\d|free|busy|late|down\s+to)\b)/gi, "$1we're")
    .replace(new RegExp(`(^|\\b(?:${DAY}|think|know|said|says|because|when|if|now|and|but|so|that)\\s+)its(?=\\s+(?:not\\s+|just\\s+|still\\s+|also\\s+)*(?:an?|the|my|our|on|at|in|for|from|gonna|going|been|due|done|only|elite|\\d|[A-Z][a-z]|${DAY})\\b)`, "gi"), "$1it's")
    .replace(/^lets(?=\s+[a-z])/i, (w) => cased(w, "let's")).replace(/(\b(?:actually|ok|okay|so|no|wait|and|then|yeah),?\s+)lets(?=\s+[a-z])/gi, "$1let's")
    .replace(/(?<![\w'\u2019-])(last|this|next)\s+(week|month|year)s(?=\s+[a-z])/gi, "$1 $2's")
    .replace(DAY_AFTER, (_m, lead: string, d: string) => lead + full(d)).replace(DAY_PART, (d) => full(d)).replace(DAY_LAST, (_m, lead: string, d: string) => lead + full(d))
    .replace(new RegExp(`\\b(${DAY})\\s+pm\\b`, "gi"), "$1 afternoon").replace(new RegExp(`\\b(${DAY})\\s+am\\b(?!\\s+i\\b)`, "gi"), "$1 morning")
    // "5p", "at 9a": a "p" stands for nothing else after an hour, and an "a" only where a time was coming.
    .replace(/(?<![\w$.:/-])((?:1[0-2]|[1-9])(?::[0-5]\d)?)p(?![\w'\u2019/-])/g, "$1pm").replace(new RegExp(`(\\b(?:at|by|from|to|till|until|around|${DAY})\\s+)((?:1[0-2]|[1-9])(?::[0-5]\\d)?)a(?![\\w'\\u2019/-])`, "gi"), "$1$2am")
    .replace(/(?<![\w-])1st\s+thing\b/gi, "first thing").replace(/(?<![\w-])(?:#\s?1|no\.?\s?1|number\s+(?:one|1)|1st)\s+(?=priority\b)/gi, "top ")
    .replace(AMOUNT, (all, words: string) => { const n = numberSaid(words); return n ? `$${n}` : all; });
  // An hour said as a word is an hour ("remind me at nine", "practice at like four, no, five thirty"), in the one place that knows which of them are (paste/spoken.ts).
  t = clocksSaid(t.replace(/\b(at|around|by|from|to|till|until)\s+like\s+(?=(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|half|\d)\b)/gi, "$1 ")).replace(/[^\S\n]{2,}/g, " ").replace(/\s+([,.;!?])/g, "$1").trim();
  return monthFirst(t) || line;
}
