// WHAT A QUESTION ASKS, AND NOT HOW IT IS PUT (Dave, 26 December 2026: "answered from his real records for any day he names, in any wording,
// meanings tested not phrases"). "Hey can you tell me what I've got tomorrow", "whats tomorrow look like" and "tomorrow?" are one question.
// This takes the greeting, the politeness and the shape of the sentence off, and leaves the words that carry it. What those words are about
// is read by the answers themselves (days.ts, work.ts, money.ts, people.ts, found.ts).
//
// A line that tells him something is never a question: "do laundry", "read chapter 5", "when I get home, remind me", "Will called".
//
// Pure.
import { doThis } from "../../paste/doThis";
import { normalizeSpoken } from "../../paste/spoken";
import { SINCE_A_HOLIDAY } from "../../shared/holidays";
import type { AnswerCard } from "../types";
import type { Refs } from "../oneThing";

export interface Question {
  raw: string;
  /** The question in plain words, lower case: contractions opened, the lead-in gone, the verb where a question has it. */
  q: string;
  /** It is put as a question, or asks to be shown something. */
  asks: boolean;
}

const OPEN: [RegExp, string][] = [
  [/\b(what|who|where|when|how|why|that|there|here|it|he|she)[']?s\b/g, "$1 is"], [/\b(what|who|where|when|how|why)[']?re\b/g, "$1 are"], [/\b(what|who|where|when|how|why)'?d\b/g, "$1 did"],
  [/\bcan[']?t\b/g, "can not"], [/\bwon[']?t\b/g, "will not"], [/\b(did|do|does|is|are|was|were|have|has|had|should|would|could)n[']?t\b/g, "$1 not"],
  [/\bi[']m\b|\bim\b/g, "i am"], [/\b(i|we|you|they)[']ve\b/g, "$1 have"], [/\bive\b/g, "i have"], [/\b(i|we|you|they|he|she|it)[']ll\b/g, "$1 will"], [/\b(i|we|you|they|he|she)[']d\b/g, "$1 would"], [/\b(we|you|they)[']re\b/g, "$1 are"],
  [/\bgotta\b/g, "have to"], [/\bgonna\b/g, "going to"], [/\bwanna\b/g, "want to"], [/\bive got\b|\bhave got\b/g, "have"], [/\bto-dos?\b|\btodos?\b/g, "to dos"], [/\be-mails?\b/g, "email"], [/\bu\b/g, "you"], [/\btil\b|'til\b/g, "till"],
];
const HI = /^(?:hey|hi|hello|yo|ok|okay|alright|so|um+|uh+|hmm+|well|and|also|but|now|then|actually|wait|oh|please|real quick|quick question|question|haigen|jarvis|bro|man|dude|good (?:morning|afternoon|evening))\b[\s,.:!-]+(?=\S)/;
const Q = "(?:what|when|where|who|whom|whose|which|why|how|if|whether)";
/** HIS OWN THINGS, NAMED AND NOTHING ELSE SAID ("notes about camp", "emails from Kim", "reminders for tomorrow", "everything about Marco"): he wants to see
 *  them. Each of these was saved as a task by that name. */
const THEIR = "(?:(?:all|all of|just|any|the|my|our|his|her|latest|newest|last|recent|new|unread|late|overdue|open|old|upcoming|other|important|starred|unpaid|paid) )*";
const THINGS = "(?:notes|tasks|to dos|reminders|events|appointments|meetings|practices|games|workouts|emails?|mail|messages|texts|receipts|bills|decisions|projects|goals|expenses|contacts|facts|subscriptions|payments|files|photos|pictures)";
const TELL = new RegExp(`^(?:(?:(?:can|could|would|will|do) you (?:please |just |quickly )*)?(?:tell|remind|let) (?:me|us)(?: know)?(?: again)?(?= ${Q}\\b| my\\b| the\\b| about\\b)|(?:do|did|would) you (?:happen to )?(?:know|remember|recall)|any idea|i (?:need|want|would like) to (?:know|see)|i am (?:wondering|trying to (?:remember|figure out|find out))|i (?:forget|forgot|can not remember|do not remember|do not know)(?= ${Q}\\b)|(?:(?:can|could|would|will) you (?:please |just |quickly )*)?(?:show|give|get|read|list|check|see|find out|figure out|look up|pull up)(?: me| us)?(?= (?:${Q}|my|the|all|a list|everything|today|tonight|tomorrow|yesterday|this|next|last|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\\b)|(?:(?:can|could|would|will) you (?:please |just |quickly )*)?(?:(?:show|list|pull up|look up|find)(?: me| us)?|(?:give|get|read|send) (?:me|us))(?= ${THEIR}(?:${THINGS}|anything|stuff|info|information|details) (?:about|from|on|for|with|regarding|due|since)\\b)|what about|how about)\\b[\\s,:]*(?:if |whether )?`);
const PRO = "(?:i|we|you|they|he|she|it|there|this|that|these|those|the|my|our|his|her|their|any|anyone|anybody|anything|everyone|someone|somebody|people|all)";
const ASKS = new RegExp(`^(?:what\\b(?! an? )(?! (?:i|we) (?:need|want|have|like)\\b)|(?:when|where|how) (?:is|are|was|were|do|does|did|will|would|should|can|could|am|have|has|much|many|long|old|far|late|early|soon|often|come|about)\\b|who\\b|whom\\b|whose\\b|which\\b|why\\b|am i\\b|(?:is|are|was|were|does) \\w|(?:do|did|have|has|had|can|could|should|would|will|may|might) ${PRO}\\b|(?:did|has) [a-z]+ \\w|any(?:thing|one|body|where)?\\b|anything\\b|list (?:my|the|all|everything)\\b|show\\b)`);
/** "What the gate code is" asks what the gate code is: the verb goes where a question has it. */
const TURNED = new RegExp(`^(what|when|where|who|which \\w+|how (?:much|many|long|old|far)(?: \\w+)?)\\s+(?!is\\b|are\\b|was\\b|were\\b|do\\b|does\\b|did\\b|am\\b)(.{2,70}?)\\s+(is|are|was|were)((?: (?:due|open|over|free|done|on|at|happening|supposed to be))?)$`);
const FRONT = /^((?:(?:on|for|this|next|last|past) )*(?:today|tonight|tomorrow|yesterday|week|weekend|month|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?: (?:morning|afternoon|evening|night))?)(,?) ((?:what|when|where|who|how|which|do|does|did|am|is|are|was|were|have|any|anything|can|will)\b.+)$/;
/** "Tomorrow is elite squad at 10:30" asks nothing: it says what is on that day. The verb asks when he put a mark on it, when he stopped after the day
 *  ("tomorrow, is dinner still on"), or when who or what it asks about comes right after it ("tomorrow am I free", "Friday is there practice"). */
const HOW_FULL = /^((?:(?:this|next) )?(?:today|tonight|tomorrow|week|weekend|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?: (?:morning|afternoon|evening|night))?) (?:is|looks|will be|is going to be)(?: looking)?(?: (?:pretty|really|so|very|kind of|kinda|super|completely|totally|wide))* (busy|packed|full|booked|slammed|jammed|open|free|clear|light|empty)$/;
const TELLS_DAY = /^(?:am|is|are|was|were|have|can|will) (?!(?:i|we|you|he|she|they|it|there|any|anyone|anybody|anything|everyone|everybody|someone|somebody)\b)(?!.*\b(?:still (?:on|happening|a go)|on or off|or not)$)/;
/** "What I decided about the logo", said after "tell me": his own question, turned round. */
const MINE = /^(what|when|where|who|how (?:much|many|long))\s+(i|we)\s+(?=(?:have|am|need|owe|spent|decided|said|told|talked|spoke|saw|put|paid|wrote|did|had)\b)/;

/** "Have the van washed Friday" is a thing to get done. "Have the parents paid" asks. */
const GET_DONE = /^have (?:the|my|our) (?:\S+ ){1,3}?(?:washed|cleaned|fixed|repaired|serviced|inspected|detailed|painted|changed|replaced|installed|delivered|towed|waxed|tuned|sharpened|cut|trimmed|mowed|printed|framed|altered|hemmed|tailored|pressed|checked|tested|looked at|done|redone|removed|hauled|notarized|translated|picked up|dropped off)\b/;

export const NAMED = new RegExp(`^${THEIR}(?:${THINGS} (?:about|from|regarding|mentioning|related to|due|since|between|with|(?:i|we) (?:made|have|took|wrote|saved|added|got|made)\\b|(?:for |on |in )?(?:today|tomorrow|tonight|yesterday|this|next|last|(?:sun|mon|tues|wednes|thurs|fri|satur)day|january|february|march|april|june|july|august|september|october|november|december)\\b)|(?:tasks|to dos|reminders|events|bills|emails|mail|decisions|goals|projects) (?:for|on|in|under) \\S|notes on \\S)(?!.*\\b(?:to|and) (?:print|send|bring|make|do|get|write|finish|sort|clean)\\b)`);
export const ALL_OF = /^(?:everything|all|anything|whatever|what|stuff|all the (?:info|information|details))(?: (?:i|we|you) (?:have|know|got|saved|said))? (?:about|on|regarding|from|with) (?!the way\b|my way\b)\S/;

/** "Games Friday at 6 at Eastside": a day's thing with an hour of its own is being told, and nothing in it asks for a list (2 January 2027: "No Events About Eastside"). */
export const TOLD_WHEN = /^(?:(?:the|our|my|two|three|both)\s+)*(?:practices|games|meetings|lessons|sessions|classes|workouts|scrimmages)\s+(?!(?:about|from|regarding|mentioning|with|for)\b)[^?]*\b(?:at|from)\s+\d{1,2}(?::\d\d)?\b[^?]*$/i;
export const namesHisOwn = (raw: string): boolean => { const t = raw.toLowerCase().replace(/\u2019/g, "'").replace(/\be-mails?\b/g, "email").replace(/\bto-?dos?\b/g, "to dos").replace(/[?!.]+\s*$/, "").trim(); return (NAMED.test(t) && !(TOLD_WHEN.test(t) && !/\?\s*$/.test(raw))) || ALL_OF.test(t); };

export function readQuestion(raw: string): Question {
  let q = normalizeSpoken(raw).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d"]/g, "").replace(/\s+/g, " ").trim();
  const marked = /\?\s*$/.test(raw.trim());
  q = q.replace(/[?!.]+$/, "").trim();
  for (const [re, to] of OPEN) q = q.replace(re, to);
  let led = false;
  for (let i = 0; i < 4; i++) {
    const was = q;
    q = q.replace(HI, "");
    const lead = TELL.exec(q)?.[0];
    if (lead) { led = true; q = q.slice(lead.length); if (/\b(?:know|remember|recall|tell)\b/.test(lead) && /^(?:the|my|our|his|her|their) /.test(q)) q = "what is " + q; }
    if (q === was) break;
  }
  // "Tomorrow is looking busy", "Friday is wide open": how full the day is, and his calendar says.
  q = q.replace(HOW_FULL, (_m, day: string, how: string) => `is ${day} ${/^(?:open|free|clear|light|empty)$/.test(how) ? "free" : "busy"}`);
  // "What needs to get done today" is what he has to do today.
  q = q.replace(/^what (?:still |all |else )?(?:needs|has) (?:to (?:get|be) (?:done|finished|handled|taken care of)|doing|to happen)\b/, "what do i need to do");
  // "Last Tuesday, what did I have": the day said first.
  q = q.replace(FRONT, (all: string, day: string, stop: string, rest: string) => (!marked && !led && !stop && TELLS_DAY.test(rest) ? all : `${rest} ${day}`));
  q = q.replace(TURNED, "$1 $3 $2$4").replace(/^i am (?=(?:free|busy|available|booked|open|late|behind|forgetting|missing|waiting|sleeping)\b)/, "am i ").replace(/\s+(?:please|thanks|thank you|again|real quick|for me|haigen|jarvis|bro|man|dude)$/g, "").replace(/\s+/g, " ").trim();
  if (led) q = q.replace(MINE, (_m, w: string, who: string) => `${w} ${who} `).replace(/^(what|when|where|who) (i|we) (?=(?:told|said|asked|decided|saved|wrote|mentioned|put|added)\b)/, "$1 have $2 ");
  return { raw, q, asks: NAMED.test(q) || ALL_OF.test(q) || (marked && !/^(?:right|ok|okay|yes|no|really|huh)$/.test(q)) || led || (ASKS.test(q) && !/^do (?:it|that|this|them|those|these)\b/.test(q) && !GET_DONE.test(q) && !doThis(q)) };
}

const GLUE = new Set("a an the my our your his her their its mine i we you me us he him she they them it is are was were am be been being do does did done have has had having got get getting can could should would will shall may might must to of for on in at by with from about around and or but if any some all every each that this these those there here what when where who whom whose which why how much many long far just still also so please right now again ever even really actually currently already yet up out off over there's then not no yes one ones else thing things stuff anything something everything nothing someone anyone anybody somebody everyone us exactly supposed want need like know going go went come coming".split(" "));
const DAYS = /\b(?:the )?(?:day (?:after|before) (?:tomorrow|yesterday)|today|tonight|tomorrow|yesterday|(?:sun|mon|tues|wednes|thurs|fri|satur)days?|(?:this|next|last|past|coming|upcoming|rest of the|rest of) (?:week|weekend|month|year|day|night|morning|afternoon|evening|few|couple)s?|(?:rest|remainder|(?:very )?end|start|beginning|middle) of|so far|now and|from now|week(?:end)?s?|months?|years?|days?|hours?|minutes?|mornings?|afternoons?|evenings?|nights?|noon|midnight|january|february|april|june|july|august|september|october|november|december|(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b(?= \d)|(?:march|may)(?= \d)|since|until|till|through|thru|between|after|before|ago|later|earlier|this|next|last|past)\b|\b\d{1,2}(?::\d{2})?\s?(?:am|pm)\b|\b\d{1,2}(?:st|nd|rd|th)\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b\d+(?::\d{2})?\b/g;
/** The words left when the shape of the question, its days and its clocks, and the topic's own words are taken out: the thing it names. */
export function subjectOf(q: string, topic?: RegExp): string[] {
  const t = topic ? q.replace(new RegExp(topic.source, "g"), " ") : q;
  return t.replace(SINCE_A_HOLIDAY, " ").replace(DAYS, " ").replace(/'s\b/g, "").split(/[^a-z0-9$&'-]+/).filter((w) => w.length > 1 && !GLUE.has(w));
}

/** A TOPIC AN ANSWER MAY SAY BACK TO HIM (27 December 2026). "Nothing Recorded on End" and "No Answer About Asking" each named a piece of his sentence as
 *  though he had asked about it. Where what is left over is no thing's name, the answer that says it was not found is not given: whoever can read the
 *  whole line has it. What was found under those words is found either way. */
const NO_TOPIC = /\b(?:ask(?:s|ed|ing)?|end(?:s|ed|ing)?|put(?:s|ting)?|together|lately|try|tr(?:ies|ied|ying)|figur(?:e|ed|ing)|wanna|gonna|gotta|kinda|sorta|knew|think(?:s|ing)?|thought|guess(?:ing)?|mean(?:s|t)?|sa(?:y|ys|id|ying)|tell(?:s|ing)?|told|feel(?:s|ing)?|felt|goes|gone|sitting|standing|honestly|literally|basically|whatever|altogether|wise|okay|alright|yeah|hey|very|keep(?:s|ing)?|kept|wonder(?:ing)?|hear(?:d|ing)?|bunch|maybe|probably|remember(?:ing)?|forg[eo]t(?:ting|ten)?|happen(?:s|ed|ing)?|matter(?:s)?|actual|seem(?:s|ed)?|suppose|gives?|gave|makes?|making|lets?|because|cause|cuz|while|until|though|whether|else's|open(?:ed|ing)?|moved?|moving|hit(?:s|ting)?|tak(?:es?|ing|en)|start(?:s|ed|ing)|stop(?:s|ped|ping)?|turn(?:s|ed|ing)?|stuck|look(?:s|ed|ing)?|check(?:s|ed|ing)?|parents? is|suddenly|instead|except|unless|since|so that)\b/;
export const aTopic = (words: string): boolean => { const t = words.trim().toLowerCase(); return !!t && t.split(/\s+/).length < 5 && !NO_TOPIC.test(t); };

/** An answer: its lines, what it drew (a few), and everything it showed in order, so "the third one" means the third one. */
export interface Answered { text: string; refs?: Refs; shown?: Refs; card?: AnswerCard }
const DRAWN = 4;
export function answered(lines: readonly (string | null | undefined | false)[], shown: Refs = [], card?: AnswerCard): { kind: "answer" } & Answered {
  const uniq = [...new Map(shown.map((r) => [r.kind + ":" + r.id, r])).values()];
  return { kind: "answer", text: lines.filter((l): l is string => !!l).join("\n"), ...(uniq.length ? { refs: card ? uniq : uniq.slice(0, DRAWN), ...(uniq.length > DRAWN ? { shown: uniq } : {}) } : {}), ...(card ? { card } : {}) };
}
export const several = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
