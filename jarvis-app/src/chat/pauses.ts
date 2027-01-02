// THE PAUSES HE DID NOT TYPE (28 December 2026). "Buy milk call the plumber and email josh", "practice monday at 5 lesson tuesday at 4", "bought the milk
// cross it off": said out loud every one of those has a pause in it, and typed fast none of them does. Every reader after this one goes by the pause, so
// two things came out as one thing with both of them for a name.
//
// It puts a comma where the words themselves say one thing has ended and another has begun: a time that is finished and a thing with a time of its own
// after it, an order right behind what the last order was for, a word for the thing just said ("cross it off", "remind me at 6"). It changes no word. What he
// says to somebody ("text Kim ..."), what he wants kept as he said it (a note, a quote) and what he asks are left alone. Pure.
import { readQuestion } from "../capture/intent";

const re = (body: string, flags = "i") => new RegExp(body, flags);
const DAY = "(?:(?:this|next)\\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\\s+(?:morning|afternoon|evening|night))?";
const HOUR = "(?:(?:1[0-2]|[1-9])(?::[0-5]\\d)?(?:\\s*[ap]\\.?m\\b\\.?)?|noon|midnight)(?![\\w:$%])";
const SPAN = `${HOUR}\\s*(?:-|\\u2013|to|til|till|until)\\s*${HOUR}`;
/** A time that is whole: a clock with its "at", both ends of one, or a day and a clock. */
const TIMED = `(?:(?:on\\s+)?${DAY}\\s+(?:at\\s+|from\\s+|@\\s*)?(?:${SPAN}|${HOUR})|(?:(?:at|from|@)\\s*)?${SPAN}(?:\\s+(?:on\\s+)?${DAY})?|(?:at|@)\\s*${HOUR}(?:\\s+(?:on\\s+)?${DAY})?)`;
const ENDS_TIMED = re(`${TIMED}\\s*$`), REMIND_AT = re(`\\b(?:remind|ping|alert|nudge|buzz|bug|poke|notify)\\s+me\\s+(?:for\\s+|at\\s+|around\\s+|by\\s+)?(?:${TIMED}|(?:on\\s+)?${DAY}|${HOUR}(?:\\s+(?:on\\s+)?${DAY})?)\\s*$`);
/** What goes on with the thing before it, so no new one has begun. */
const GOES_ON = "(?:and|then|with|at|on|for|in|to|til|till|until|through|thru|but|because|cause|so|about|every|if|or|is|are|was|were|not|no|nope|wait|actually|sorry|make|each|from|after|before|plus|also|when|where|who|that|that's|which|it|it's|its|instead|i|we|he|she|they|you|as|by|of|the\\s+same|same|right|sharp|ish|or\\s+so|est|central|eastern|pacific|please|thanks|thank|ok|okay|starting|start|again|too|only|just|this|next|last|weekly|daily|monthly|per|around|like|maybe|now|later|instead|today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)days?|morning|afternoon|evening|night|am|pm|people|kids|guys|players|times|minutes|hours|dollars|bucks|remind|reminder|alert)\\b";
/** "Practice Monday at 5 | lesson Tuesday at 4 | dentist Wednesday at 3", "film at 9 | lunch at 12". */
const NEXT_TIMED = re(`(\\b${TIMED})\\s+(?!${GOES_ON})(?=[a-z][\\w'\\u2019-]*(?:\\s+(?!(?:and|then|but|so)\\b)[a-z][\\w'\\u2019-]*){0,5}?\\s+${TIMED})`, "gi");
/** "Monday practice at 5 | Tuesday lesson at 4": the day is said first, each time. */
const DAY_LED = re(`^(?:[a-z]+\\s+){0,2}${DAY}\\s+(?!(?:at|from|@)\\b|\\d)[a-z][\\w'\\u2019 -]*?\\s+(?:at\\s+)?(?:${SPAN}|${HOUR})\\s+${DAY}\\s+(?!(?:at|from|and|or)\\b|\\d)[a-z]`);
const DAY_AGAIN = re(`((?:at\\s+)?(?:${SPAN}|\\bat\\s+${HOUR}))\\s+(?=${DAY}\\s+(?!(?:at|from|and|or)\\b|\\d)[a-z][\\w'\\u2019-]*(?:\\s+[a-z][\\w'\\u2019-]*){0,4}?\\s+(?:at\\s+)?(?:${SPAN}|${HOUR}))`, "gi");
/** "Milk's done | plumber's done": each of them said to be finished. */
const IT_IS_DONE = "(?:['\\u2019]s|\\s+(?:is|are))\\s+(?:(?:already|finally|all|now)\\s+)*(?:done|finished|handled|sorted|taken\\s+care\\s+of)";
const ALL_DONE = re(`(${IT_IS_DONE})\\s+(?=(?:and\\s+)?(?:(?:the|my|our)\\s+)?[a-z][\\w-]*(?:\\s+[a-z][\\w-]*){0,3}?${IT_IS_DONE})`, "gi");
/** "The gate code is 4471 | and the door code is 1212": two things to know. */
const CODE_AND = /(\s(?:is|are)\s+(?=\S*\d)[\w#*!@$-]+)\s+and\s+(?=(?:(?:the|my|our|his|her|their)\s+)?(?:[a-z][\w'\u2019-]*\s+){1,4}(?:is|are)\s+\S*\d)/gi;
/** "Call the vet tomorrow | dinner Friday at 7": a day that closes one thing, and the next with its own. */
const DAY_DONE = re(`(\\S+\\s+\\S+\\s+${DAY})\\s+(?!${GOES_ON}|at\\b|\\d)(?=[a-z][\\w'\\u2019-]*(?:\\s+(?!(?:and|then|but|so)\\b)[a-z][\\w'\\u2019-]*){0,4}?\\s+(?:on\\s+)?${DAY}\\s+(?:at\\s+)?${HOUR})`, "gi");
/** "Move dinner to 8 | session with Kim to 11 and practice to Wednesday". */
const MOVES = /^(?:(?:please|can\s+you|could\s+you|i\s+need\s+to|go\s+ahead\s+and)\s+)*(?:move|push|bump|shift|switch|change|reschedule)\s/i;
const TO_NEXT = re(`(\\bto\\s+(?:${DAY}(?:\\s+at\\s+${HOUR})?|${HOUR}))\\s+(?!${GOES_ON})(?=[a-z][\\w'\\u2019-]*(?:\\s+(?!(?:and|then)\\b)[a-z][\\w'\\u2019-]*){0,5}?\\s+to\\s+(?:${DAY}|${HOUR}))`, "gi");

/** Orders he gives one after another. The second lot are as often the name of a thing ("the check", "a team review"), and need what they are done to right behind them. */
const ORDERS = new Set("buy get grab send pay finish find write bring take schedule cancel renew submit add clean fix wash mow replace install cook call text email order book make fold vacuum sweep text pick drop turn fill hand set sign draft confirm reschedule".split(" "));
const NAMES_TOO = new Set("check review print mail pack paint return plan water feed walk update post ship copy file register research".split(" "));
const DID = new Set("bought called texted emailed paid sent finished ordered booked picked dropped returned cleaned fixed washed mowed got grabbed did signed submitted mailed printed packed scheduled confirmed filled folded".split(" "));
/** After one of these an order is part of what is being said: "to call", "have Kim call", "the call". */
const TAKES = new Set(`to and or then not don't dont never please can could will would should must might may i you we they he she it let let's lets help make have had has having go come gonna wanna gotta me him her them us just also the a an my our his their your this that these those phone video conference zoom
  group quick next last first new old another any some no of for by from with in on at about up out off down over who what when where why how if because so but remind need want try start stop push move cancel delete remove finish deleted removed erased finished completed marked said says say told tell ask asked asking reminder task called named titled add put is are was were be been do does did
  than as like via per every each both all more less only even still already almost really very too kids' team's re-`.trim().split(/\s+/));
const SAID_OF = new Set("have had has let make made get got help tell told ask asked remind want wants wanted need needs see saw hear heard watch watched".split(" "));
const LEFT = /^(?:is|are|was|were|be|at|on|for|from|with|about|to|and|or|of|in|by|if|so|but|that|because|it's|its|it|yesterday|today|tonight|tomorrow|now|later|soon|again|(?:sun|mon|tues|wednes|thurs|fri|satur)day|next|this|last|\d{1,2}(?::\d{2})?(?:am|pm)?|am|pm|noon|every|each|list|lists|back|time|times|box|bag|number|report|address|chain|thread|form|sheet|note|notes|signed|done|ready)$/i;
/** An order that is half the name of a thing: a pay phone, a call sheet, an order form. "Pay phone bill" is a bill to pay. */
const HALF_A_NAME = /^(?:pay\s+(?:phone|stub|check|slip|day)|call\s+(?:sheet|center|log|time)|order\s+(?:form|sheet)|print\s+(?:shop|out)|wash\s+(?:bag|cloth|rag|bay)|mail\s+(?:room|slot|bag)|cook\s+(?:book|top|out)|text\s+(?:book|alert)|clean\s+(?:up|room))(?=\s*(?:$|[,.;!?]|\s(?:and|then|for|at|on|to|from|with|in|by|before|after|tomorrow|today|tonight)\b))/i;
const THE = /^(?:the|my|a|an|our|his|her|their|some|more|these|those|that|this|\d+|[A-Z][\w'\u2019-]*)$/;
const STARTS_ORDER = /^(?:(?:hey|ok|okay|so|and|also|please|then|now|alright|yo|oh|um)[,\s]+)*(?:(?:can|could|would)\s+you\s+(?:please\s+)?|(?:i|we)(?:['\u2019]ve)?\s+(?:(?:really|also|still|just)\s+)*(?:need|have|got|want|gotta)\s*(?:to\s+)?|need\s+to\s+|gotta\s+|remind\s+me(?:\s+(?:today|tomorrow|tonight|at\s+\S+|on\s+\S+))*\s+to\s+|(?:add|put|make|create|new)\s+(?:(?:a|some|these|the|my|\w+)\s+)*(?:tasks?|to-?dos?|things)\b[^:]{0,40}:?\s*|tasks?\s*:\s*|to-?dos?\s*:\s*)?/i;
const TOLD_IT = /\b(?:\w{2,}ed|met|went|came|saw|had|was|were|left|took|got|ran|won|lost|did|is|are|bought|sent|paid|gave|brought|made|said|spoke|heard|found|sold|did)\b/i;
/** Said to somebody else, or to be kept in his own words. */
const NOT_OURS = /^(?:(?:hey|ok|okay|so|and|also|please|then|now|alright|yo|oh|um|can\s+you|could\s+you|i\s+need\s+to|need\s+to|remind\s+me\s+to)[,\s]+)*(?:text|tell|email|message|let|ask|note|write|jot|remember|idea|draft|reply|say|dm|ping|journal|log)\b(?!\s+(?:me\b|that\s+i\b))|["\u201c\u201d]/i;

/** "Buy milk | call the plumber and email Josh", "I bought milk | called the plumber". Null: no order stands behind another. */
function betweenOrders(line: string): string {
  const toks = [...line.matchAll(/\S+/g)].map((m) => ({ at: m.index, w: m[0], low: m[0].toLowerCase().replace(/\u2019/g, "'") }));
  if (toks.length < 4) return line;
  const lead = STARTS_ORDER.exec(line)?.[0].length ?? 0, first = toks.findIndex((t) => t.at >= lead), head = first < 0 ? "" : toks[first]!.low;
  const past = DID.has(head) || (/^(?:i|we)$/.test(head) && DID.has(toks[first + 1]?.low === "just" ? toks[first + 2]?.low ?? "" : toks[first + 1]?.low ?? ""));
  const list = /:\s*$/.test(line.slice(0, lead)), orders = ORDERS.has(head) || NAMES_TOO.has(head) || list || /^(?:push|move|cancel|delete|remove|do)$/.test(head);
  const cuts: number[] = [];
  for (let i = Math.max(first + 2, 2); i < toks.length - 1; i++) {
    const t = toks[i]!, p = toks[i - 1]!, n = toks[i + 1]!, two = /^(?:up|off|out|in)$/.test(n.low) && /^(?:pick|drop|turn|fill|hand|set|sign|picked|dropped|filled|signed)$/.test(t.low), then = two ? toks[i + 2] : n;
    if (!then || /[,.;:!?]$/.test(p.w) || TAKES.has(p.low.replace(/[^\w']/g, "")) || /'(?:s|d|ll|m|re|ve)$/.test(p.low) || ORDERS.has(p.low) || LEFT.test(then.w.replace(/[,.;:!?]+$/, "")) || /(?:ed|ing)$/i.test(then.low)) continue;
    const plain = ORDERS.has(t.low), named = NAMES_TOO.has(t.low) || /^(?:pick|drop|turn|fill|hand|set|sign|make)$/.test(t.low);
    // "Have Kim call the vet", "tell Marco bring the bats": it is what somebody else does.
    if (i > 1 && SAID_OF.has(toks[i - 2]!.low) && /^[A-Z]/.test(p.w)) continue;
    if (HALF_A_NAME.test(line.slice(t.at))) continue;
    const before = line.slice(cuts.at(-1) ?? 0, t.at);
    // "Remind me Friday 7:30am | bring extra tees" is one thing: what comes after the time is what he is to be reminded of.
    if (REMIND_AT.test(before)) continue;
    if (past && DID.has(t.low) && (two || THE.test(then.w))) { cuts.push(t.at); continue; }
    if ((plain || named) && (two || THE.test(then.w) || (!named && !past) || (list && i > first + 1)) && (orders || past || TOLD_IT.test(before) || ENDS_TIMED.test(before))) cuts.push(t.at);
  }
  return cuts.reduceRight((s, at) => `${s.slice(0, at).trimEnd()}, ${s.slice(at)}`, line);
}

/** What stands before it takes it in: "to remind me", "and make it", "can you put that". */
const NOT_AFTER = "(?<![,.;:!?])(?<!\\b(?:to|and|or|can|could|you|please|will|would|don['\\u2019]?t|(?:can|won|couldn|didn|wouldn|shouldn|isn|doesn)['\\u2019]?t|cannot|that|also|then|hey|just|so|but|if|when|not|i|we|should|let|gotta|ok|okay|yeah|now|ahead|need|want|have|help|because|cause|go|must|never|as|than|do|did|who|what|how|which|where|why|yo|oh|um|alright|well|actually|no|wait|yes|sorry|in|there))";
/** A word for the thing just said, or an order that starts itself: "| cross it off", "| make it high priority", "| remind me at 6", "| I did it already". */
const ABOUT_IT = [
  "(?:(?:you\\s+can|can\\s+you|please|just|so)\\s+)*(?:check|cross|tick|mark|take|make|set|scratch|get|put|add|move|push|call|tag)\\s+(?:it|that|this|them|those|both)\\b(?!\\s*$)",
  "remind\\s+me\\b(?!\\s*$)",
  "i(?:['\\u2019]ve)?\\s+(?:already\\s+)?(?:did|done|finished|handled|took\\s+care\\s+of)\\s+(?:it|that|this|them|those)\\b",
  "no\\s+(?:reminders?|alerts?|alarm|due\\s+date|deadline|time|rush|hurry)\\s*[.!]*$",
  // "The truck's making that noise again | find me a shop that can take it Monday | I don't care which".
  "(?:find|get)\\s+me\\s+(?:an?|some|the\\s+(?:best|cheapest|closest|nearest))\\s",
  "i\\s+don['\\u2019]?t\\s+care\\s+(?:which|what|who|where|how|when)(?:\\s+(?:one|it\\s+is))?\\s*[.!]*$",
].map((next) => re(`(?<=\\S\\s+\\S+)${NOT_AFTER}\\s+(?=${next})`, "gi"));
/** "The vet called | need to pick up the dog", "kim called | i need to text her", "dinner was great | i owe him $30", "bought milk | now i need to call the vet". */
const THEN_NEED = re(`^((?:(?!\\b(?:and|that|if|when|because|what|who|how|which|where|why|do|does|did\\s+i|should|things?|stuff|everything|anything|tasks?)\\b).){4,60}?)(?<!\\b(?:i|we|you|they|me|him|her|them|us|still|really|also|just|said|says|think|know|people|kids|guys|boys|girls|parents|not|don['\\u2019]?t|so|but|now|and|then|gonna|wanna|gotta|to|will|would|might|may|could|should|can|whatever|whichever|whoever|all|any|anyone|each|every|one|ones)|[,.;:])\\s+(?=(?:now\\s+)?(?:(?:i|we)\\s+(?:(?:really|also|still|just)\\s+)*(?:need|have|got|gotta)\\s*(?:to\\b|(?=\\s))|(?:i|we)\\s+owe\\b|(?:he|she|they)\\s+owes?\\b|(?:need|gotta|have)\\s+to\\b))`);
/** "Talked to kim | session is moved to 11", "coach called | game moved to Saturday". */
const NEWS_THEN = re(`^((?:(?:i|we)\\s+)?(?:just\\s+)?(?:talked|spoke)\\s+(?:to|with)\\s+(?:(?:the|my|our)\\s+)?[\\w'\\u2019-]+|(?:(?:the|my|our)\\s+)?[\\w'\\u2019-]+\\s+(?:just\\s+)?(?:called|texted|emailed|messaged))\\s+(?!(?:and|about|that|to|for|at|on|yesterday|today|earlier|me|us|him|her|them|back|again|this|last|in|with|from|after|he|she|they|it|i|we|saying|if|because|so|but)\\b)(?=[\\w'\\u2019-]+(?:\\s+[\\w'\\u2019-]+){0,3}?\\s+(?:is|got|was|moved|gets|needs|starts|cancelled|canceled)\\b)`);

/** "I spent 30 on lunch | 45 on gas and 12 on parking". */
const SPENT_ON = re("(\\$?\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s+(?:dollars|bucks))?\\s+(?:on|for|at)\\s+[a-z][\\w'\\u2019-]*(?:\\s+(?!and\\b)[a-z][\\w'\\u2019-]*)?)\\s+(?=\\$?\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s+(?:dollars|bucks))?\\s+(?:on|for|at)\\s)", "gi");
/** "Tomorrow is packed | film at 9 | lunch at 12": how the day is, and then what is on it. */
const DAY_IS = re(`^((?:my\\s+)?${DAY}(?:\\s+is|['\\u2019]s|\\s+looks?|\\s+is\\s+gonna\\s+be)\\s+(?:(?:so|really|super|pretty|kind\\s+of|kinda|totally|gonna\\s+be|looking)\\s+)*(?:packed|crazy|busy|slammed|nuts|full|wild|stacked|loaded|insane|jammed|brutal|booked|a\\s+lot|a\\s+mess))\\s+(?=[a-z][\\w'\\u2019-]*(?:\\s+[a-z][\\w'\\u2019-]*){0,4}?\\s+${TIMED})`);
/** "Delete the milk task | the plumber one and the one about Josh", "cancel dinner with Marco | session with Kim and practice": one order, and each thing it is for. */
const ORDER_OVER = /^(?:(?:please|can\s+you|could\s+you|i\s+need\s+to|go\s+ahead\s+and)\s+)*(?:delete|remove|cancel|erase|clear|finish|complete|mark|check\s+off|cross\s+off|move|push|call\s+off)\s/i;
const THE_ONE = /(\b(?:the|my)\s+(?:[\w'\u2019-]+\s+){1,4}?(?:task|one|event|reminder|note|meeting|appointment|thing))\s+(?=(?:the|my)\s+(?:one\s+(?:about|with|for|to|on|at)|(?:[\w'\u2019-]+\s+){1,4}?(?:task|one|event|reminder|note|meeting|appointment|thing)\b))/gi;
const WITH_ONE = /(\bwith\s+[A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+(?=[a-z][\w'\u2019-]*\s+with\s+[A-Z])/g;
/** "Tuesday wait Wednesday", "at 5 no 6", "45 no 54": a change of mind between two of a kind. */
const KINDS = [DAY, `${HOUR}`, "\\$?\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s*(?:dollars|bucks))?(?![\\w:])", "(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\\s+\\d{1,2}(?:st|nd|rd|th)?)?"];
const CHANGED = KINDS.map((k) => re(`(\\b|(?<=\\s)\\$)(${k})\\s+(no\\s+wait|wait\\s+no|no\\s+sorry|sorry\\s+no|no\\s+actually|actually\\s+no|i\\s+mean|make\\s+that|no|nah|nope|wait|sorry|actually)\\s+(?=(?:(?:at|on|its|it['\\u2019]s|for|by)\\s+)?${k})`, "gi"));
const FRONT = /^(?:(?:hey|yo|hi|ok|okay|alright|all\s+right|so|oh|um+|uh+|also|and|plus|then|now|yeah|well|man|dude|anyway)[,\s]+)+(?=\S+\s+\S)/i;
/** "Scratch that make it Wednesday": what he takes back, and then what he says instead. */
const TAKES_BACK = /^(scratch\s+that|strike\s+that|never\s?mind(?:\s+that)?|no\s+wait|wait\s+no|my\s+bad|oops|whoops|sorry|wait|nah)\s+(?=(?:make|move|change|it['\u2019]?s|i\s+me(?:ant|an)|let['\u2019]?s|put|do|the|at|on|add|call|text|email|cancel|delete|\d|today|tonight|tomorrow|next|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b)/i;

/** "Bring back buy milk", "restore call the plumber": the order is for a thing that is called that, and nothing new begins with its name (getBack.ts). */
const WANTS_BACK = /^(?:(?:can\s+you|could\s+you|please|go\s+ahead\s+and|i\s+(?:want|need)\s+(?:you\s+)?to)\s+)*(?:(?:bring|get|put|give\s+me)\s+back|restore|recover|un-?delete|un-?trash|un-?erase|re-?open)\s+(?!(?:to|from|at|on|in|into|with|for|by|up|home|here|there)\b)/i;
/** "And also order jerseys oh and wash the van": he has thought of one more. */
const ONE_MORE = /\s*,?\s+(?:oh|um+|uh+)\s*,?\s+(?=(?:and|also|plus)\s)/gi;

/** Asked, with or without its mark: "did anybody check my schedule today" is one question, and "check" in the middle of it starts nothing. */
const ASKED = /^(?:(?:did|has|is|are|was|were|does|who|what|when|where|why|which|how)\b|(?:do|have)\s+(?:i|we|you|they|any)\b|do\s+(?:the|my|our)\s+\S+\s+(?:have|need|want|know|like|go|play|get|still|even|ever)\b|(?:can|could|will|would|should)\s+(?!you\b))/i;

/** His line with the pauses in it. A line that has them, or needs none, comes back as it was. */
export function paused(line: string): string {
  if (line.length > 400 || /\n/.test(line) || NOT_OURS.test(line.trim())) return line;
  const lead = FRONT.exec(line)?.[0] ?? "";
  let t = line.slice(lead.length).replace(TAKES_BACK, "$1, ");
  for (const is of CHANGED) t = t.replace(is, "$1$2, $3, ");
  if (/\?\s*$/.test(t) || ASKED.test(t.trim()) || readQuestion(t.trim())) return lead + t;
  t = t.replace(DAY_IS, "$1, ");
  if (ORDER_OVER.test(t)) t = t.replace(THE_ONE, "$1, ").replace(WITH_ONE, "$1, ");
  if (DAY_LED.test(t)) t = t.replace(DAY_AGAIN, "$1, ");
  for (let i = 0; i < 6; i++) { const next = t.replace(NEXT_TIMED, "$1, "); if (next === t) break; t = next; }
  t = t.replace(DAY_DONE, "$1, ").replace(ALL_DONE, "$1, ").replace(CODE_AND, "$1, ");
  if (MOVES.test(t)) t = t.replace(TO_NEXT, "$1, ");
  if (/^(?:(?:i|we)\s+)?(?:just\s+)?(?:spent|paid)\b/i.test(t)) t = t.replace(SPENT_ON, "$1, ");
  t = t.replace(NEWS_THEN, "$1, ");
  const need = THEN_NEED.exec(t);
  if (need && TOLD_IT.test(need[1]!)) t = `${need[1]}, ${t.slice(need[0].length)}`;
  for (const is of ABOUT_IT) t = t.replace(is, ", ");
  if (!/\?/.test(t)) t = t.replace(ONE_MORE, ", ");
  return lead + (WANTS_BACK.test(t) ? t : betweenOrders(t));
}
