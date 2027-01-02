// THE APOSTROPHE A THUMB LEAVES OUT, WHERE WHAT IS LEFT IS ANOTHER WORD (28 December 2026). His own kinds of line were typed again the way people type
// fast, all small letters and no marks, and "were meeting marco at lupa friday at 7" was looked up as a question, "ill be at the gym" was an event called
// Ill Be at the Gym, and "marcos number is 555 201 9999" went to what it knows about him instead of on Marco's card.
//
// "Were", "ill", "its", "id", "well", "hell", "shell", "shed" and "lets" are each two words, and which one he means is said by what stands on either side:
// a sentence cannot start with "were in Boston", and nobody is "ill be at the gym". Where the words around it do not settle it, it stays as he typed it.
// spelled.ts reads the ones that are nothing else ("dont", "im", "thats"). Pure.

/** A word by itself: not part of a name, an address or a hyphened word. */
const B = "(?<![\\w@./'\\u2019#$&-])";
const re = (body: string, flags = "gi") => new RegExp(body, flags);
/** What is said before a line gets going. A sentence starts right after it. */
const LEADS = "(?:hey|yo|hi|hello|ok|okay|alright|all\\s+right|so|oh|yeah|yep|yes|yup|no|nah|man|dude|bro|anyway|also|and|but|plus|then|now|because|honestly|actually|basically|like|haigen|jarvis)";
const START = `(?:(?:^|[,.;:!?\\n]\\s*)(?:${LEADS}[,\\s]+)*)`;
const DAY = "(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)";
const PART = "(?:morning|afternoon|evening|night|week|weekend|month|january|february|march|april|may|june|july|august|september|october|november|december)";
/** A new clause starts after these. */
const SAYS = "(?:said|says|saying|say|told\\s+[\\w'\\u2019-]+|tell\\s+[\\w'\\u2019-]+|think|thinks|thought|know|knows|figure|figured|guess|hope|hoping|bet|promised(?:\\s+[\\w'\\u2019-]+)?|swear|sure|if|when|since|because|cause|until|till|once|after|before|that|and|but|so|then|where|what|how|while|unless|though|yeah|ok|okay)";
const DO = "(?:be|call|text|email|message|do|get|have|take|send|bring|pick|see|let|try|need|come|go|meet|pay|handle|finish|check|drop|make|give|tell|ask|start|stop|leave|stay|wait|keep|put|move|buy|order|grab|work|run|play|watch|read|write|find|figure|show|use|help|set|eat|sleep|drive|fly|walk|miss|skip|cancel|add|remember|know|want|look|swing|stop|book|cover|teach|coach|talk|probably|just|also|definitely|never|always|still|gladly)";
const LINKS = "(?:is|was|am|are|be|been|being|feel|feels|feeling|felt|fell|get|gets|got|getting|gotten|very|really|too|mentally|seriously|critically|terminally|the|an?|his|her|my|their|(?:he|she|i|they|we)['\\u2019](?:s|m|re))";
const NOT_NOUN = "(?!(?:at|from|and|or|i|we|you|he|she|they|the|an?|is|are|was|we['\\u2019]re|i['\\u2019]m|it['\\u2019]s|it|through|to|in|on|for|with|my|our|\\d)\\b)";

const cased = (was: string, now: string) => (/^[A-Z]/.test(was) || /^i['\u2019]/.test(now) ? now.charAt(0).toUpperCase() + now.slice(1) : now);
type Swap = readonly [RegExp, string];
/** Each: the word, where it can only be the other one, and what it is. `$1` is what stands before it. */
const SWAPS: readonly Swap[] = ([
  // "Ill be at the gym", "yeah ill text him". Someone who is ill is ill after "is", "feels" or "fell".
  [`${B}(?<!\\b${LINKS}\\s+)ill(?=\\s+${DO}\\b)`, "i'll"],
  // "I told Kim id call her". "The id card" and "bring my id" are the other one.
  [`${B}(?<!\\b(?:the|an?|my|your|his|her|their|our|photo|new|old|valid|user|tax|team|school|student|fake|player|employee|no|with|need|bring|show)\\s+)(?<!\\bI)id(?=\\s+(?:${DO}|like|love|rather|prefer|say)\\b)`, "i'd"],
  // "Its on Friday", "until its done", "so its $75". "The dog and its bowl" is whose it is.
  [`${B}its(?=\\s+(?:(?:not|just|still|also|already|only|really|so|too|pretty|very|always|never|probably|actually|about|basically|kinda|now)\\s+)*(?:(?:an?|the|my|our|your|his|her|their|on|at|in|for|from|to|by|under|over|gonna|going|been|due|done|elite|time|fine|good|great|bad|okay|ok|cool|ready|here|there|not|cancelled|canceled|moved|sorted|finished|fixed|paid|called|raining|snowing|${DAY})\\b|\\$?\\d))`, "it's"],
] as const).map(([is, to]) => [re(is), to] as const);
/** The ones that need to know what stands in front, and keep it. */
const AFTER: readonly Swap[] = ([
  // "We're" has no other subject. "Were you", "were there" and "were the boys" ask.
  [`(${START}|\\b(?:${SAYS}|${DAY}|${PART})\\s+)were(?=\\s+(?:(?:not|all|still|just|now|also|only|really|probably|both|almost|nearly|basically)\\s+)*(?:\\w{2,}ing\\b|gonna\\b|going\\b|about\\s+to\\b|supposed\\s+to\\b|out\\s+of\\b|low\\s+on\\b|short\\s+on\\b|good\\b|set\\b|done\\b|off\\b|at\\s+\\d|free\\b|busy\\b|late\\b|down\\s+to\\b))`, "we're"],
  [`(${START}|\\bso\\s+)were(?=\\s+(?:(?:not|all|still|just|now|also|only|really|probably|both)\\s+)*(?:in|on|at|back|home|away|here|with|from|up|over|closed|open|ready|full|booked|short|married)\\b)`, "we're"],
  [`(${START})lets(?=\\s+(?!(?:me|him|her|us|them|you|it|the|my)\\b)[a-z])`, "let's"],
  // "Kim said shed send it". "Paint the shed" is a shed.
  [`(${START}|\\b(?:${SAYS})\\s+)shed(?=\\s+${DO}\\b)`, "she'd"],
  [`(${START}|\\b(?:${SAYS})\\s+)hell(?=\\s+(?:be|call|text|email|send|bring|pay|get|have|need|take|come|meet|pick|drop|probably|know|do)\\b)`, "he'll"],
  [`(${START}|\\b(?:${SAYS})\\s+)shell(?=\\s+(?:be|call|text|email|send|bring|pay|get|have|need|take|come|meet|pick|drop|probably|know|do)\\b)`, "she'll"],
  // "Well be at the field from 3". "Well do I have anything" and "well call Kim" are the other one.
  [`(${START}|\\b(?:${SAYS})\\s+)well(?=\\s+(?:be|have|need|probably|meet|start|see|leave|play|finish|practice)\\b(?!\\s+(?:i|we|you|they|he|she)\\b))`, "we'll"],
  [`(${START}|\\b(?:said|told\\s+[\\w'\\u2019-]+|thought|think|if)\\s+)wed(?=\\s+(?:be|like|have|need|love|probably)\\b)`, "we'd"],
  // "Move Mondays lesson", "about Fridays practice", "Mondays gonna be long": that day's, and not every one. "On Thursdays practice is at 6" is every one.
  [`(\\b(?:about|for|before|after|to|of|from|with|is|was|move|push|bump|cancel|reschedule|change|the|what['\\u2019]?s|when['\\u2019]?s|where['\\u2019]?s|skip|miss)\\s+)((?:sun|mon|tues|wednes|thurs|fri|satur)day)s(?=\\s+${NOT_NOUN}[a-z])`, "$2's"],
  [`(${START})((?:sun|mon|tues|wednes|thurs|fri|satur)day)s(?=\\s+(?:(?:gonna|going\\s+to|looking|packed|full|wide\\s+open|open|free|busy)\\b|${NOT_NOUN}[a-z]+(?:\\s+${NOT_NOUN}[a-z]+)?\\s+(?:is|was|got|needs|has|starts|moved)\\b))`, "$2's"],
  // "Milks done", "the oil changes done and I need to call the vet": it is done. "Get the dishes done" is still to do.
  [`(${START}|\\b(?:done|finished|handled|sorted)\\s+)((?:(?:the|my|our)\\s+)?(?!(?:is|was|has|does|this|its|his|hers|yes|all|both|these|those|get|got|have|need|want|make|mark|check|tick|cross|set|put|call|count|consider|keep|leave|show|list|see|log|are|were|i|we|it)\\b)(?:[a-z][\\w'\\u2019-]*\\s+){0,3}?(?!(?:is|was|has|does|this|its|his|always|us|as)\\b)[a-z][\\w-]+[a-rt-z])s(?=\\s+(?:(?:already|finally|now|all)\\s+)*(?:done|finished|handled|sorted|taken\\s+care\\s+of)(?:\\s*$|\\s*[,.;!]|\\s+(?:and|so|but|too|now|already)\\b|\\s+\\S+(?:\\s+\\S+){0,3}\\s+(?:done|finished)\\b))`, "$2's"],
] as const).map(([is, to]) => [re(is), to] as const);

/** "Team fundraiser's on the 28th", "the raffle's Friday": it is. It was kept as "Raffle's". "The kid's Friday lesson" is whose it is. */
const WHAT_IT_IS = "(?!(?:it|that|this|he|she|who|what|where|when|how|there|here|let|today|tomorrow|tonight|everybody|everyone|somebody|someone|nobody)\\b)[a-z][\\w-]*(?:\\s+[a-z][\\w-]*){0,3}";
const IT_IS = [re(`^(\\s*(?:${LEADS}[,\\s]+)*)((?:(?:the|my|our)\\s+)?${WHAT_IT_IS})['\\u2019]s(?=\\s+on\\s+(?:the\\s+\\d|(?:this\\s+|next\\s+)?${DAY}\\b|${PART}\\b|\\d))`),
  re(`^(\\s*(?:${LEADS}[,\\s]+)*)((?:the|my|our)\\s+${WHAT_IT_IS})['\\u2019]s(?=\\s+(?:this\\s+|next\\s+)?${DAY}(?:\\s+(?:morning|afternoon|evening|night))?(?:\\s*$|\\s*[,.;!]|\\s+(?:at|from|and|but|so)\\b))`)];

/** His line with the marks he left out put back, where the word can only be that one. */
export function marked(line: string): string {
  let t = IT_IS.reduce((s, is) => s.replace(is, "$1$2 is"), line);
  for (const [is, to] of SWAPS) t = t.replace(is, (w: string) => (w === "ID" ? w : cased(w, to)));
  for (const [is, to] of AFTER) t = t.replace(is, (all: string, before: string, two: unknown) => (typeof two === "string" ? `${before}${two}'s` : before + cased(all.slice(before.length), to)));
  return t;
}

const WHOSE = "(?:(?:new|current|correct|right|work|home|cell|phone|e-?mail)\\s+)*(?:phone\\s+number|number|phone|cell|e-?mail(?:\\s+address)?|address|birthday|contact|card)";
/** Not somebody's name, though it stands where one would. */
const NO_NAME = "(?:my|the|our|his|her|their|your|an?|this|that|these|those|all|any|some|me|him|them|us|it|its|everyone|everybody|someone|somebody|anyone|people|new|old|back|out|up|off|down|to|for|about|at|on|in|if|when|what|who|where|how|why|and|or|not|no|is|was|please|mom|dad|coach|what['\\u2019]?s|whats|hey|yo|ok|okay|so|oh|um|alright|yeah|also|then|now|just|can|could|you|i|we|get|save|add|put|text|call|email|tell|ask|change|update|set|see|say|saying|check|find|make|know|think|bring|need|want|today|tonight|tomorrow|later|again|asap|really|maybe|still)";
/** Words that end in an "s" of their own. */
const OWN_S = /^(?:his|hers|its|this|yes|is|was|as|us|has|does|always|ours|yours|theirs|whats|whos|address|contacts|phones|numbers|emails|business|boss|class|james|chris|jess|thomas|lucas|marcus|nicholas|carlos|jesus|alexis|dennis|travis|curtis|lewis|davis|harris|morris|ellis|willis|jones|williams|evans|adams|brooks|hughes|rogers|phillips|collins|stevens|edwards|roberts|parents|coaches|kids|guys|clients|players|teams|texas|kansas|dallas|across|unless|less|plus|minus|bus)$/i;
const POSSESSED = re(`${B}([a-z]{2,}[a-rt-z])s(?=\\s+${WHOSE}\\b(?:\\s+(?:is|to|now|as)\\b|\\s*[:(+\\d=]|\\s+\\S+@|\\s*[?.!]*$|\\s+[a-z]+day\\b))`);
const HIS_CARD = re(`(^|\\b(?:save|add|store|put\\s+in|put|note|update|change|set|fix|correct|what['\\u2019]?s|get|give\\s+me|find|need)\\s+)((?!${NO_NAME}\\b)[a-z][\\w-]+(?:\\s+(?!${NO_NAME}\\b)[a-z][\\w-]+)?)(?=['\\u2019]s\\s+${WHOSE}\\b)`, "g");
const TO_THEM = re(`(\\b(?:text|message|dm|ping|tell|ask|let|call|email|and)\\s+)((?!${NO_NAME}\\b)[a-z][\\w-]+(?:\\s+(?!${NO_NAME}\\b)[a-z][\\w-]+)?)(?=\\s+(?:[Ii]['\\u2019](?:m|ll|ve|d)|[Ii]|we['\\u2019]re|we['\\u2019]ll|that|if|it['\\u2019]s|he['\\u2019]s|she['\\u2019]s|they['\\u2019]re)\\b)`, "g");
/** "I owe josh rudd 25 for lunch", "josh rudd still owes me 40". */
const ROUGHLY = "(?:like|about|around|roughly|maybe|another|exactly|only|just|nearly|almost|over|at\\s+least)";
const OWE_THEM = re(`(\\b(?:[Ii]|[Ww]e)\\s+(?:still\\s+)?owe\\s+)((?!(?:${NO_NAME}|${ROUGHLY})\\b)[A-Za-z][\\w-]+(?:\\s+(?!(?:${NO_NAME}|${ROUGHLY})\\b)[a-z][\\w-]+)?)(?=\\s+(?:${ROUGHLY}\\s+)?\\$?\\d)`, "g");
const THEY_OWE = re(`^(\\s*(?:(?:so|ok|okay|also|and)\\s+)?)((?!${NO_NAME}\\b)[A-Za-z][\\w-]+(?:\\s+(?!${NO_NAME}\\b|still\\b)[a-z][\\w-]+)?)(?=\\s+(?:still\\s+)?owes\\s+(?:me|us)\\s+(?:${ROUGHLY}\\s+)?\\$?\\d)`, "g");
const big = (s: string) => s.replace(/(^|\s)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());

/** Whose it is, and who it is for, where the name is typed small and is nobody he has yet: "save ryan lems number 555 201 9988", "text steve im running late". */
export function whose(line: string): string {
  let t = line.replace(POSSESSED, (w: string, name: string) => (OWN_S.test(w) ? w : `${name}'s`));
  for (const is of [HIS_CARD, OWE_THEM, THEY_OWE]) t = t.replace(is, (_m, before: string, name: string) => before + big(name));
  // "And" joins a name only to one that is there already ("text Marco and steve I'm late").
  return t.replace(TO_THEM, (all: string, before: string, name: string, at: number) => (/^and/i.test(before) && !/\b(?:text|message|dm|ping|tell|ask|let|call|email)\s+[A-Z][\w'\u2019-]*(?:,?\s+[A-Z][\w'\u2019-]*)*\s*,?\s*$/.test(t.slice(0, at)) ? all : before + big(name)));
}
