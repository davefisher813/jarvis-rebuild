// HIS OWN SPELLING, READ AS HE MEANS IT (27 December 2026). He types with his thumbs and he talks to it, so a line holds "tmrw", "fri", "abt", "u", a
// dropped apostrophe and an "uh" in the middle of it. Every reader in the conversation had to know each of those for itself, and the ones that did not
// got it wrong: "tomorrows sched pls" was saved as a task, "pay electric bill fri" lost its Friday, and "uh take that back" was a new thing to do. So
// his line is spelled out once, before anything reads it, and everything after that reads plain words.
//
// It changes how a word is spelled and never what he said. The line in the conversation stays as he typed it, and what is somebody else's (pasted
// words) is never put through it. A word that is also something else ("ill", "were", "sat", "sun") is only read where the words around it say which.
// "w/" stays: a shorthand that is not a day, a time or a word a reader needs is his own spelling, and it stays in what he saves (paste/spoken.ts). Pure.

import { clocksSaid, daysSaid } from "../paste/spoken";
import { marked } from "./apostrophes";
import { shortDays } from "./roughTime";
import { monthFirst } from "../paste/when";
import { meantWord } from "./typos";

/** Each word by itself, and nothing inside an address, a link, a tag or a hyphened name. */
const alone = (words: string, flags = "gi") => new RegExp(`(?<![\\w@./'\\u2019#$&-])(?:${words})(?![\\w@/'\\u2019&-]|\\.\\w)`, flags);

const WORDS: readonly (readonly [RegExp, string])[] = ([
  // The apostrophe a thumb leaves out.
  ["whats|wats|wuts|whts", "what's"], ["wheres", "where's"], ["whens|wens", "when's"], ["whos", "who's"], ["hows", "how's"], ["thats", "that's"], ["theres", "there's"], ["heres", "here's"],
  ["im", "i'm"], ["ive", "i've"], ["youre", "you're"], ["youve", "you've"], ["youll", "you'll"], ["theyre", "they're"], ["theyve", "they've"], ["theyll", "they'll"], ["weve", "we've"], ["hes", "he's"], ["shes", "she's"], ["itll", "it'll"], ["thatll", "that'll"], ["hed", "he'd"], ["theyd", "they'd"], ["youd", "you'd"], ["itd", "it'd"], ["couldve", "could've"], ["shouldve", "should've"], ["wouldve", "would've"], ["everyones", "everyone's"], ["everybodys", "everybody's"], ["someones", "someone's"], ["somebodys", "somebody's"],
  ["dont|dnt", "don't"], ["doesnt", "doesn't"], ["didnt", "didn't"], ["cant", "can't"], ["couldnt", "couldn't"], ["shouldnt", "shouldn't"], ["wouldnt", "wouldn't"], ["wont", "won't"], ["isnt", "isn't"], ["arent", "aren't"], ["wasnt", "wasn't"], ["werent", "weren't"],
  ["hasnt", "hasn't"], ["havent", "haven't"], ["hadnt", "hadn't"], ["aint", "ain't"], ["whatd", "what did"], ["howd", "how did"], ["whered", "where did"],
  // Days, however short.
  ["tmrw|tmw|tmr|tomm?or+ow|tomorow|2morrow|2moro", "tomorrow"], ["tmrws|tmws|tomorrows", "tomorrow's"], ["todays|2days", "today's"], ["tonights", "tonight's"], ["yesterdays", "yesterday's"], ["2day|tdy|2dy", "today"], ["2nite|tonite", "tonight"], ["yest|yday|ystrday", "yesterday"],
  ["fri", "Friday"], ["thurs|thur|thu", "Thursday"], ["tues|tue", "Tuesday"], ["weds", "Wednesday"], ["wknd|wkend", "weekend"], ["wk", "week"], ["wks", "weeks"], ["nxt", "next"], ["nite", "night"],
  // Words.
  ["pls|plz|plss+|plse", "please"], ["wat|wut|wht", "what"], ["wen|whn", "when"], ["abt", "about"], ["bc|cuz|cus|coz|becuz", "because"], ["b4", "before"], ["thru", "through"], ["ppl", "people"], ["bday|b-day", "birthday"], ["prolly|prob", "probably"],
  ["txt", "text"], ["txted|txtd", "texted"], ["txting", "texting"], ["txts", "texts"], ["msg|msgd?e", "message"], ["msgs", "messages"], ["sched|skedule|scedule", "schedule"], ["scheds", "schedules"], ["resched", "reschedule"], ["mins", "minutes"], ["appt", "appointment"], ["appts", "appointments"],
  ["teh|hte", "the"], ["adn", "and"], ["yuo", "you"], ["tsk", "task"], ["tsks", "tasks"], ["chng|chnge", "change"], ["soom", "soon"], ["payed", "paid"], ["any1", "anyone"], ["some1", "someone"], ["every1", "everyone"], ["mnth", "month"], ["(?<=\\b(?:this|last|next|per|each|every)\\s)mo", "month"], ["(?<=\\b(?:this|last|next|per|each|every)\\s)yr", "year"], ["(?<=\\bhow many\\s)min", "minutes"], ["rember|rembr|remeber|remebr", "remember"], ["remembr", "remember"], ["prev", "previous"], ["wheneva", "whenever"],
  ["goin", "going"], ["doin", "doing"], ["comin", "coming"], ["havin", "having"], ["makin", "making"], ["takin", "taking"], ["sayin", "saying"], ["tryin", "trying"], ["seein", "seeing"], ["leavin", "leaving"], ["playin", "playing"], ["movin", "moving"], ["meetin", "meeting"], ["needin", "needing"],
  ["wanna", "want to"], ["(?<!\\b(?:the|an|one|this|that|long|a)\\s)'?em", "them"], ["lemme", "let me"], ["gimme", "give me"], ["tryna", "trying to"], ["imma|ima", "i'm going to"], ["idk", "i don't know"], ["cud", "could"], ["shud", "should"], ["wud", "would"], ["evry", "every"], ["evrything", "everything"], ["fone", "phone"], ["alot", "a lot"], ["w/o", "without"], ["['\u2019]?(?<!\\b(?:the|an?|one|two|each|every)\\s)em(?!\\s+(?:dash|space|square))", "them"], ["(?<=\\b(?:my|the|our|an|his|her|their|that|this|any|next|other|cancel|move|push|change)\\s(?:\\w+\\s)?)appt", "appointment"], ["(?<=\\b(?:my|the|our|all|any|these|those)\\s(?:\\w+\\s)?)appts", "appointments"],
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
/** "What do you call it, the parent meeting", "batteries and, what was the other one, oh, sign Theo up": he is looking for the word, and asks nothing. */
const WORD_FOR_IT = "what\\s+(?:do|did)\\s+(?:you|ya|they|we|i)\\s+call\\s+(?:it|that|them|him|her|this)";
const REACHES_FIRST = new RegExp(`^((?:(?:so|and|ok|okay|also|hey|oh)[,\\s]+)*)${WORD_FOR_IT}[,\\s]+(?!(?:when|if|in|for|with|where|that|a|an|again|now|at|on|then|because)\\b)(?=\\S+\\s+\\S+\\s+\\S)`, "i");
const REACHES = new RegExp(`(?<=\\S)(?:[\\s,.;]+(?:and|but|so|also|plus))?[\\s,.;]+(?:${WORD_FOR_IT}|what(?:['\\u2019]s|\\s+is|\\s+was)\\s+(?:it|that|(?:the|my)\\s+(?:other|last|next)\\s+(?:one|thing)|(?:his|her|the|their)\\s+(?:name|word))|what\\s+else(?:\\s+(?:was\\s+there|do\\s+i\\s+(?:have|need|got)))?|let\\s+me\\s+(?:think|see)|where\\s+was\\s+i)\\s*[,.?]\\s*(?:(?:oh|ah|right|yeah|ok|okay|wait)(?:\\s+(?:yeah|right))?[,\\s]+)*(?=\\S+\\s+\\S)`, "gi");
/** His line without the words he said while he was looking for one. */
export const unreached = (line: string): string => line.replace(REACHES_FIRST, "$1").replace(REACHES, ", ");
/** "The the", "at, um, at the barn": one small word said twice. */
const TWICE_SMALL = /\b(at|the|to|a|an|on|in|for|my|our|i|of|with|we|from|by)[,\s]+\1\b(?=\s+\S)/gi;
/** An hour that sounds like another word, with what only an hour has after it: "at for thirty", "move it to to fifteen", "ate o'clock". */
const SOUNDS_LIKE: Record<string, string> = { for: "four", fore: "four", to: "two", too: "two", ate: "eight", won: "one" };
const HOUR_HEARD = /\b(at|to|by|till|until|from|around|about)\s+(for|fore|to|too|ate|won)\s+(thirty|fifteen|forty[-\s]?five|o['\u2019]?clock)\b(?!\s+(?:minutes?|mins?|people|days?|bucks|dollars|percent|guys|kids|seconds?|hours?|more|of)\b)/gi;

const DAY = "(?:sun|mon|tues|wednes|thurs|fri|satur)day|tomorrow|today|tonight";
/** "Remind me like eight at night", "ping me around nine": at that hour. "Remind me like two days before" is how far ahead. */
const LIKE_AT = new RegExp(`\\b((?:remind|ping|nudge|buzz|alert|wake|bug)\\s+me(?:\\s+up)?(?:\\s+(?:${DAY}))?)\\s+(?:like|around|say|maybe)\\s+(?=(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|\\d{1,2}(?::\\d{2})?)(?:\\s+(?:thirty|fifteen|forty[\\s-]?five|o['\\u2019]?clock))?\\s*(?:[ap]\\.?m\\b|$|[,.;!?]|(?:at\\s+night|in\\s+the|on|to|about|that|every|${DAY})\\b))`, "gi");
/** "Since like December", "in like an hour", "on like Friday": "like" says about, and nothing more. */
const LIKE_WHEN = new RegExp(`\\b(since|on|in|by|for|around|about|till|until|before|after)\\s+like\\s+(?=(?:\\d|${DAY}|yesterday|noon|midnight|half|(?:january|february|march|april|may|june|july|august|september|october|november|december)|(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty)\\s+(?:couple|few|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|half)|(?:last|next|this)\\s+(?:week|month|year|(?:sun|mon|tues|wednes|thurs|fri|satur)day)|the\\s+(?:\\d|first|end|beginning|middle|start))\\b)`, "gi");
// ---- an amount said in words ("forty two dollars", "a hundred and fifty bucks") ----
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const NUMBER = `(?:${[...ONES.slice(1), ...TENS, "hundred", "thousand"].join("|")})`;
const AMOUNT = new RegExp(`(?<![\\w-])((?:an?\\s+(?=hundred|thousand))?${NUMBER}(?:(?:\\s+and)?[\\s-]+${NUMBER})*)\\s+(dollars?|bucks)\\b`, "gi");
/** What people buy, said by its own name: "gas was 42". */
export const BOUGHT = "(?:gas|groceries|lunch|dinner|breakfast|coffee|food|parking|tolls?|uber|lyft|cab|taxi|snacks?|drinks?|pizza|takeout|tickets?|haircut|baseballs|gear|equipment|cleats|uniforms?|supplies|laundry|dry\\s+cleaning|car\\s+wash|oil\\s+change|medicine|the\\s+(?:gas|groceries|lunch|dinner|breakfast|coffee|food|parking|haircut|tickets?|tab|check|uber))";
/** "Gas was fifty one", "lunch ran me twelve": an amount all the same, where what he bought comes in front of it. */
const CAME_TO = new RegExp(`\\b(${BOUGHT}\\s+(?:was|were|ran(?:\\s+me)?|cost(?:\\s+me)?|came\\s+(?:out\\s+)?to)\\s+(?:about\\s+|like\\s+)?)((?:an?\\s+(?=hundred|thousand))?${NUMBER}(?:(?:\\s+and)?[\\s-]+${NUMBER})*)(?=\\s*(?:$|[,.;!?]|(?:and|so|today|tonight|yesterday|this|last|log|put)\\b))`, "gi");
/** "Twelve ninety nine a month", "it's fifteen a month": what it costs, where a month or a year comes right after it. "I do three a month" is how many. */
const A_MONTH = "(?:(?:a|per|each|every)\\s+(?:month|week|year|mo|yr)|monthly|yearly|weekly|annually)";
const PER_MONTH = new RegExp(`(?<![\\w$-])(${NUMBER}(?:[\\s-]+${NUMBER}){0,3})(?=\\s+${A_MONTH}\\b)`, "gi"), IT_COSTS = /\b(?:it(?:['\u2019]s|\s+is|\s+was)|costs?(?:\s+(?:me|us))?|runs?\s+(?:me|us)|pay(?:ing)?|charg(?:es?|ing)(?:\s+(?:me|us))?)\s+(?:only\s+|just\s+|like\s+|about\s+)?$/i;
/** "Twelve ninety nine": dollars and cents. */
function priceSaid(words: string): string | null {
  const w = words.split(/[\s-]+/);
  for (let n = w.length - 1; n > 0; n--) { const whole = numberSaid(w.slice(0, n).join(" ")), cents = numberSaid(w.slice(n).join(" ")); if (whole && cents && cents > 9 && cents < 100) return `$${whole}.${cents}`; }
  return null;
}
/** "Lifting Monday Wednesday Friday six to seven every week", with nothing between them: the days of one thing, and every week where he says it comes back.
 *  It was saved for the Monday alone. Two of them side by side are as often two things, unless he says it repeats. */
const WEEKDAY = "(?:sun|mon|tues|wednes|thurs|fri|satur)days?", DAY_RUN = new RegExp(`\\b((?:every|each)\\s+)?(${WEEKDAY}(?:(?:\\s*,\\s*|\\s+)(?:(?:and|&)\\s+)?${WEEKDAY}){1,6})\\b`, "gi"), EACH_WEEK = /[\s,]*\b(?:every|each)\s+(?:single\s+)?week\b|[\s,]*\bweekly\b/i;
function dayRuns(line: string): string {
  const weekly = EACH_WEEK.test(line);
  let put = false;
  const t = line.replace(DAY_RUN, (all: string, each: string | undefined, run: string) => {
    const days = run.match(new RegExp(WEEKDAY, "gi"))!, close = !/,|&|\band\b/i.test(run);
    if ((days.length < 3 && !weekly && !each) || (!close && !(weekly && !each))) return all;
    if (weekly && !each) put = true;
    return `${each ?? (weekly ? "every " : "")}${days.slice(0, -1).join(", ")} and ${days.at(-1)}`;
  });
  return put ? t.replace(EACH_WEEK, "") : t;
}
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

/** "Remind me to check the oven in 20", "ping me in 15", "timer 20": minutes, and nothing else (2 January 2027). It was a reminder called Check the Oven in 20, with no hour. */
const MINUTES = "(5|10|12|15|18|20|25|30|35|40|45|50|55|60|75|90)", IN_SO_MANY = new RegExp(`(\\b(?:remind|ping|nudge|buzz|alert|wake|tell|text|call)\\s+me\\b(?:\\s+(?:(?!in\\s+\\d)\\S+\\s+){0,10}?|\\s+)in\\s+)${MINUTES}(?=\\s*(?:[.!]*$|,?\\s*(?:to|that|about)\\s+[a-z]))`, "i");
const TIMER = new RegExp(`^(\\s*(?:(?:please|can\\s+you|could\\s+you)\\s+)?(?:set\\s+|start\\s+)?(?:me\\s+)?(?:an?\\s+)?timer\\s+(?:for\\s+)?)${MINUTES}(?=\\s*(?:[.!?]*$|for\\s+(?:the\\s+)?[a-z]))`, "i");
const inMinutes = (line: string): string => line.replace(IN_SO_MANY, "$1$2 minutes").replace(TIMER, (_all, lead: string, n: string) => `${/\bfor\s+$/i.test(lead) ? lead : `${lead}for `}${n} minutes`);

/** His line, spelled out. A line with nothing to spell comes back as it was. */
export function spelled(line: string): string {
  if (line.length > 4000) return line;
  let t = unreached(line.replace(SOUNDS, "").replace(PAUSED, " "));
  if (!t.trim()) return line;
  // "Jot this down.. summer camp": a pause, typed.
  t = t.replace(/(?<=[\w'\u2019])\s*(?:\.{2,}|\u2026)\s*(?=[A-Za-z$\d])/g, ", ");
  t = inMinutes(slips(t));
  // "Mon", "fri.", "sat at 9": the day, where it is one (roughTime.ts).
  t = shortDays(t);
  for (const [re, to] of WORDS) t = t.replace(re, (was: string) => cased(was, to));
  // A capital in the middle of a line is a name, and stays as he wrote it.
  t = t.replace(/(?<![\w@./'\u2019#$&-])[A-Za-z][a-z]{3,}(?![\w@/'\u2019&-]|\.\w)/g, (w, at: number) => { const to = /^[A-Z]/.test(w) && at > 0 ? null : meantWord(w); return to ? (/day$|ary$|ber$/.test(to) && !/^(?:reminder|remember|yesterday)$/.test(to) ? to.charAt(0).toUpperCase() + to.slice(1) : cased(w, to)) : w; });
  t = t
    // "U", "ur" and "r", and "n" between two words. A capital of these is a name or an initial.
    .replace(/(?<![\w@./'\u2019&-])u(?![\w@/'\u2019&.-]|\s+of\b)/g, "you").replace(/(?<![\w@./'\u2019&-])ur(?![\w@/'\u2019&-])/g, "your")
    .replace(/(?<![\w@./'\u2019&-])r(?=\s+(?:you|we|they|the|my|there|these|those|any)\b)/g, "are").replace(/([\w,])\s+n\s+(?=[A-Za-z][a-z])/g, "$1 and ").replace(/\b1st(?=\s+(?:\d|two|three|four|few|one|ones|thing|task)\b)/gi, "first").replace(/\b2nd(?=\s+(?:one|thing|task)\b)/gi, "second").replace(/\b3rd(?=\s+(?:one|thing|task)\b)/gi, "third").replace(/(?<=\babout\s)(jan|feb|aug|sept?|oct|nov|dec)(?![\w'\u2019-])/g, (m) => ({ jan: "January", feb: "February", aug: "August", sep: "September", sept: "September", oct: "October", nov: "November", dec: "December" })[m]!).replace(/(?<=[A-Za-z]{2}\s|:\d{2}\s|\bat\s\d{1,2}\s|day\s\d{3,4}\s)w(?=\s+[A-Za-z][a-z])(?!\s+(?:is|was|are|has|and|or)\b)/g, "with")
    .replace(/(?<![\w'\u2019-])(?<!\b(?:an?|the|my|our|her|his|an|as)\s)rn(?=\s*$|\s*[?.!,]|\s+(?:and|or|but|so)\b)/g, "right now")
    .replace(/(?<![\w'\u2019-])(last|this|next)\s+(week|month|year)s(?=\s+[a-z])/gi, "$1 $2's")
    .replace(new RegExp(`\\b(${DAY})\\s+pm\\b`, "gi"), "$1 afternoon").replace(new RegExp(`\\b(${DAY})\\s+am\\b(?!\\s+i\\b)`, "gi"), "$1 morning")
    // "5p", "at 9a": a "p" stands for nothing else after an hour, and an "a" only where a time was coming.
    .replace(/(?<![\w$.:/-])((?:1[0-2]|[1-9])(?::[0-5]\d)?)p(?![\w'\u2019/-])/g, "$1pm").replace(new RegExp(`(\\b(?:at|by|from|to|till|until|around|${DAY})\\s+)((?:1[0-2]|[1-9])(?::[0-5]\\d)?)a(?![\\w'\\u2019/-])`, "gi"), "$1$2am")
    .replace(/(?<![\w-])1st\s+thing\b/gi, "first thing").replace(/(?<![\w-])(?:#\s?1|no\.?\s?1|number\s+(?:one|1)|1st)\s+(?=priority\b)/gi, "top ")
    .replace(AMOUNT, (all, words: string) => { const n = numberSaid(words); return n ? `$${n}` : all; })
    .replace(CAME_TO, (all, what: string, words: string) => { const n = numberSaid(words); return n ? `${what}${n}` : all; })
    .replace(PER_MONTH, (all, words: string, at: number, line_: string) => { const n = numberSaid(words); return n ? (IT_COSTS.test(line_.slice(0, at)) ? `$${n}` : all) : priceSaid(words) ?? all; })
    // "Walt's phone #", "the confirmation #": the word for it. "#4" is a number.
    .replace(/\b(phone|cell|mobile|telephone|fax|account|acct|routing|confirmation|order|tracking|policy|member|membership|license|model|serial|locker|jersey)\s+#(?=\s*(?:$|[?.!,;]|(?:is|for|of|again|please)\b))/gi, "$1 number");
  // "Ill call", "were moving practice", "its on Friday": a mark left out, where what is left is another word (apostrophes.ts).
  t = marked(t);
  // "i" by itself is him.
  t = t.replace(/(?<![\w@./'\u2019&-])i(?=$|[\s,;:!?]|\.(?!\w)|['\u2019](?:m|ll|d|ve)\b)/g, "I");
  // An hour said as a word is an hour ("remind me at nine", "practice at like four, no, five thirty"), and so is a day of the month ("move it to the
  // fourteenth"), in the one place that knows which of them are (paste/spoken.ts).
  t = dayRuns(daysSaid(clocksSaid(t.replace(LIKE_AT, "$1 at ").replace(/\b(at|around|by|from|to|till|until)\s+like\s+(?=(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|half|\d)\b)/gi, "$1 ").replace(LIKE_WHEN, "$1 ").replace(HOUR_HEARD, (_all, before: string, w: string, after: string) => `${before} ${SOUNDS_LIKE[w.toLowerCase()]} ${after}`))).replace(TWICE_SMALL, "$1").replace(/[^\S\n]{2,}/g, " ").replace(/\s+([,.;!?])/g, "$1").trim());
  return monthFirst(t) || line;
}
