// READ THROUGH, OR NOT (28 December 2026). 136 lines written by somebody who had never seen this code: the app was sure of 53 of them by itself and wrong on
// half of those. "Quick Ones Gas Was Fifty One Caleb" went on his calendar, "Thx That's Perfect" on his list, and a place for practice ran on for thirty words.
// Every reader looks for what it knows and none of them looked at what was left. So this is asked once, at the very end, of everything the app is about to do
// or say by itself: is each name the name of something, and does what comes of the line use the whole of what he said?
//
// Three answers, and what each is for (wholeLine.ts). `half`: it does not hang together, so nothing is done from it and the whole line is read by the AI, or held.
// `some`: that part may well be right and something he said is not in it, so the AI reads that part, and the app's own reading stands only when there is no AI to
// ask. `lost`: a piece of the line was taken for talk and it was an order, a decision or money, so it is read by itself. It looks at shapes and at words that
// are left, never at one phrase. Pure.
import { normalizeSpoken } from "../paste/spoken";
import { hourSkipped } from "../paste/when";
import { withoutNamedDays } from "../shared/holidays";
import type { Part } from "./wholeLine";
import type { Read } from "./oneThing";
import type { ProposalContent } from "./tools/proposals";
import { aScrap, CAME_BY } from "./alsoHeard";
import { actOf } from "./ask";
import { hisOwnWords } from "./phoneMarks";
import { doneToHis, doubtName, worse, type Doubt } from "./properName";
import { alike, stem, wordsIn } from "./stems";

export type { Doubt } from "./properName";

const flat = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'");
/** Small words, talk, and what he says to the app itself. None of them is what a line is about. */
const LITTLE = new Set(`a an the my our your his her its their this that these those some any all both each every other another same such own
i i'm i've i'll i'd im ive ill id me mine myself we we're we've we'll us you you're you'll he he's she she's him it it's they they're them there there's here who whose whom which what what's that's
is are was were be been being am do does did done have has had having will would can could should shall may might must gonna gotta wanna got get gets getting need needs want wants
to of in on at for from with by about into onto out up down off over under around through as than then and or so if but also too just only even still again yet already now next last after before until till while when where
not no don't dont yes yeah yep ok okay oh hey hi uh um like well right sure really actually basically honestly literally maybe probably anyway please thanks thank go goes going come comes coming let let's lets
put add make made set create new schedule scheduled book booked note notes noted reminder reminders remind remember log logged save write wrote jot track move moved push pushed change changed switch bump shift cancel cancelled canceled
delete remove drop lose take mark check cross tick finish finished complete completed turn stop start starts starting skip pause undo rename call called say says said tell told ask asked show find look read send text email message know
task tasks event events calendar list schedule thing things stuff one ones way time day date today tonight tomorrow yesterday week weeks month months year years morning afternoon evening night noon midnight hour hours minute minutes min mins hr hrs pm am
monday tuesday wednesday thursday friday saturday sunday mon tue tues wed weds thu thur thurs fri sat sun weekday weekdays weekend weekends daily weekly monthly
january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth thirtieth half quarter past oclock o'clock early late earlier later
one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty forty-five fifty sixty seventy eighty ninety hundred
dollar dollars buck bucks cost costs paid pay spent spend bill bills expense due
back priority alarm alarms area areas everything everybody project projects clear repeat repeats repeating snooze shoot rid invite wipe run runs ran end ends ended reopen budget contact contacts sent reschedule rescheduled
grab grabs grabbed grabbing bring brings bringing pin cut keep keeps keeping free bother rest plan plans planned leave leaves doesn't don't isn't can't won't didn't anymore sorted title titled reply respond answer throw think thinking wait sorry meant mean he'd she'd they'd we'd bought packed miss missed ahead w
deadline subscription block urgent alert protect inbox goal goals dos single whole more instead else something anything nothing forget forgot weight drank water weighed slept miles steps low toward towards
extend extended extends long longer extra shorten shorter flip flipped swap swapped w/o without between until biweekly monthly mornings evenings nights times twice once record records entry entries decision decisions decided decide deciding settled rule rules policy idea ideas fyi btw tmrw tonight's today's tomorrow's`.split(/\s+/));
const SMALL = new Set([...LITTLE].map(stem));
/** What he said that carries something: not a small word, not talk, not a day or a number. */
export const loaded = (s: string): string[] => wordsIn(s).filter((w) => !LITTLE.has(w) && !SMALL.has(stem(w)) && !/^[\d$%.:/-]/.test(w));

/** Every word a change carries: what it is called, where it is, who it is with, what is written in it. Never the line it was read from. */
function said(v: unknown, key = ""): string {
  if (typeof v === "string") return /^(?:id|raw|from|kind|act|of|at|email|phone|startedAt|personId|noteId|taskId|billId|v)$/.test(key) ? "" : ` ${v}`;
  if (Array.isArray(v)) return v.map((x) => said(x, key)).join("");
  return v && typeof v === "object" ? Object.entries(v).map(([k, x]) => said(x, k)).join("") : "";
}
export const says = (r: Read): string => r.kind === "do" ? said(r.jobs.map((j) => j.content)) + said(r.refs?.map((x) => x.label)) : r.kind === "answer" ? `${r.text}${said(r.refs?.map((x) => x.label))}${said(r.card)}`
  : r.kind === "choose" || r.kind === "question" ? said({ ...r, options: undefined }) + (r.kind === "choose" ? said(r.options.map((o) => [o.label, o.sub])) : "") : "";

// ---- IS IT THE NAME OF ANYTHING ----

const SPEAKS = /(?:^|\s)(?:i|i'm|i've|i'll|i'd|we|we're|we've|we'll|they|they're|they've|they'll|he|he's|he'll|she|she's|she'll|you|you're|you'll|it's|that's|that'll|there's|this\s+is|it\s+(?:is|was|has))(?=\s|$)/;
/** Something he is to do. What follows is what it is done to, and may be a whole sentence of its own ("ask Marco if he's coming"). */
export const TO_DO = /^(?:ask|tell|text|email|message|call|phone|ring|fax|let|remind|find|see|check|figure|know|learn|look|decide|show|explain|write|note|remember|make|send|talk|research|read|watch|google|confirm|work|get|grab|buy|bring|pick|pay|help|give|print|order|return|use|go|take|think|plan|try|keep|set|review|update|follow|do|book|clean|fix|finish|don't|stop|start|put|invite|thank|have|wash|pack|load|order|renew|drop|meet|run|finish|schedule|cancel|sign|submit|prep|prepare|register|apply|clear|charge|fill|hang|hold|look|cook|bake|mow|wrap|mail|ship|visit|text|reply|respond|reschedule|return|sell|donate|trade|teach|coach|train|stretch|ice|eat|drink|lock|unlock|open|close|turn|test|try|move|carry|haul|unload|build|paint|install|replace|change|swap|measure|count|collect|gather|post|share|upload|download|scan|copy|save|add|log)\b/;
const TALK_IN = /(?:^|\s)(?:so|but|scratch|wait|sorry|actually|yeah|yep|ok|okay|please|thanks|thx|anyway|anyways|honestly|basically|literally|gotta|gonna|wanna|kinda|sorta|probably|idk|lol|hey|hello|oh|uh|um|hmm|dude|bro|instead|btw|fyi)(?=[\s,.!?]|$)/;
const BECAUSE = /(?:^|\s)(?:because|cause|cuz)(?=\s|$)/;
/** Said to the app about the thing, and so no part of what it is called: "put it on my list", "move that", "remind me". "And put it in the fridge" is his to do. */
const TO_APP = /(?:^|\s)(?:(?:put|add|get|write|throw|stick|jot|log|save)\s+(?:it|that|this|them|those|these|both)(?:\s+(?:down|in|on|to|into|onto)(?:\s+(?:there|here|(?:my|the|our)\s+(?:list|calendar|schedule|notes?|reminders?|agenda|tasks?|board)))?)?\s*$|(?:move|change|mark|cross|push|bump|cancel|delete|remove|leave)\s+(?:it|that|this|them|those|these)(?=\s|$)|(?:put|add|get|stick|throw|write)\s+(?:it|that|this|them|those|these|both)\s+(?:down|on|to|in|into|onto)\s+(?:my|the|our)\s+(?:list|calendar|schedule|notes?|reminders?|agenda|tasks?|board)|(?:remind|let)\s+me|both\s+of\s+(?:them|those))(?=\s|$)/;
const ENDS_OPEN = /\s(?:is|are|was|were|and|or|the|a|an|to|of|for|with|at|by|so|but|if|i|my|our|his|her|that|this|from|about|around|like|just|also|be|will|would|can|has|have|had|does|do|did|it's|that's|n)$/;
const STARTS_OPEN = /^(?:is|are|was|were|and|or|of|for|by|so|but|that|from|about|around|like|also|will|would|has|had|does|did|if|n|to|then|because|cause|starting|until|till|'s|at(?!\s+(?:the|my|our|a|home|work|school|church)\b)|with(?!\s+(?:the|my|our|[a-z'-]+$)\b)|have(?!\s+(?:the|my|our|a|an|[a-z'-]+)\s))\s/;
/** Where he wants it kept, left on the end of what it is called: "Sign Theo Up for Spring Soccer to My List". */
const ON_MY_LIST = /\s(?:to|on|onto|in|into)\s+(?:my|the)\s+(?:list|to-?do(?:s|\s+list)?|tasks?|calendar|schedule|reminders?)$/;
/** Said OF the thing: "Get a Haircut's Gotta Be", "The Insurance One's Gotta Be Top Priority". */
const SAID_OF_IT = /(?:'s|\sis|\sare|\swas|\swere|\sneeds?\s+to|\shas\s+to|\shave\s+to)\s+(?:gotta|gonna|going\s+to|got\s+to|supposed|the\s+same|top|due|done|over|off|on\s+(?:the|my)|now|not|at|in|like|been|a|an|perfect|great|fine|good)(?=\s|$)|'s\s+gotta(?=\s|$)/;
const DAY_LEFT = /(?:^|\s)(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|today|tonight|tomorrow|tmrw|(?:on|by|starting|until|till|this|next|every)\s+(?:the\s+)?(?:\d+(?:st|nd|rd|th)|first|second|third|week|month|morning|afternoon|evening|night|day)|\d+(?::\d\d)?\s?(?:am|pm)|noon)(?=\s|$)/;
/** "Call Kim About Friday", at 3: the day is what it is about. */
const ABOUT_A_DAY = /(?<=\S)\s+(?:about|re|regarding)\s+(?:(?:this|that|next|last)\s+)?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight)(?:\s+(?:morning|afternoon|evening|night))?$/;
/** An order about something he has is what to do with it, and never what something new is called: "Slide the Lesson with Owen to Same Time". */
const IS_AN_ORDER = /^(?:scrap|cancel|delete|remove|erase|slide|move|push|bump|shift|reschedule|switch|change|swap|kill|undo|rename|mark|forget|skip|snooze|pause|silence|mute)\s+(?:the|my|our|that|this|it|those|these|all|both|every)(?=\s|$)/;
/** What it was, or what it cost, said inside the name: "Gas Was Fifty One". */
const WAS_SO_MUCH = /(?:'s|\s(?:is|are|was|were|cost|came\s+(?:out\s+)?to|ran\s+me))\s+(?:like\s+|about\s+)?(?:\$?\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a\s+hundred)(?=\s|$))/;
const ASKS_WHAT = /\b(?:what|where|who|how|when|which|if|whether)\b/;
type Kind = "event" | "task" | "ring" | "note" | "money" | "place" | "who" | "thing";
/** A name, and what is wrong with it. `ring`: what a reminder says, which may be a sentence ("the rent is due"). */
export function odd(name: string, kind: Kind, own: readonly string[] | null = []): Doubt | null {
  const t = flat(name).trim(), n = t.split(/\s+/).length, verb = TO_DO.test(t), act = (kind === "task" || kind === "ring") && verb;
  if (!t || /,\s*,|^[,.;:]|[,;:]$/.test(t) || (/\?/.test(t) && kind !== "note")) return "half";
  if (STARTS_OPEN.test(t)) return "half";
  // What a note is called is only its label: every word of it is inside.
  if (kind === "note") return null;
  if ((kind === "event" || kind === "task") && aScrap(name, kind)) return "half";
  if (ENDS_OPEN.test(t) && !(verb && ASKS_WHAT.test(t)) && !/\s(?:see|saw|meet|call|text|ask|tell|thank|help|remind|email|hear\s+from|talk\s+to|speak\s+to)\s+her$/.test(t) && !/\b(?:check|sign|log|drop|move|turn|set|try|follow|put)(?:\s\S+)?\s(?:in|on|up|out|off)$/.test(t)) return "half";
  if (TO_APP.test(t.replace(/^\S+/, "x")) || ON_MY_LIST.test(t)) return "half";
  const not = kind === "event" || kind === "task" || kind === "ring" ? doubtName(name, kind, { own, verb }) : null;
  if (not === "half") return not;
  if (kind === "ring") return /'s\s+gotta(?=\s|$)|^(?:skip|snooze|pause|silence|mute)\s+(?:the|my|our)\s/.test(t) ? "half" : not;
  if ((SAID_OF_IT.test(t) || WAS_SO_MUCH.test(t)) && !act) return "half";
  if (TALK_IN.test(t) || (BECAUSE.test(t) && !(act && n <= 10))) return "half";
  if (SPEAKS.test(t) && !act) return "half";
  if ((kind === "event" || kind === "thing" || kind === "place" || kind === "who") && (n > 8 || /,\s*\S+\s/.test(t))) return "some";
  if ((kind === "event" || kind === "thing") && (DAY_LEFT.test(t.replace(ABOUT_A_DAY, "")) || IS_AN_ORDER.test(t))) return "some";
  if (kind === "task" && /^(?:skip|snooze|pause|silence|mute)\s+(?:the|my|our)\s/.test(t)) return "half";
  if (kind === "place" && n > 5) return "half";
  return not;
}
/** An amount or an order inside something he is taken to have only told: "The clinic is 45 a kid and also buy cones" is more than a fact. */
const PRICE = /\$\s?\d|\b\d+(?:\.\d{1,2})?\s*(?:dollars|bucks)\b|\b\d+\.\d{2}\b(?!\s*(?:%|miles?|lbs?|pounds?|kg|seconds?|secs?))|\b(?:cost|costs|paid|spent|ran\s+me|came\s+(?:out\s+)?to|(?:gas|groceries|lunch|dinner|breakfast|coffee|food|parking|tolls?|pizza|takeout|drinks|haircut|tickets?|supplies)\s+(?:was|were))\s+(?:me\s+)?(?:about\s+|like\s+)?\$?\d(?!\S*\s*(?:am|pm|minutes?|mins?|hours?|people|o'clock))/;
const ASKED_OF_IT = /(?:^|\s)(?:(?:i|we)\s+(?:need|want)\s+you\s+to|remind\s+me|make\s+sure\s+(?:you|to)|don't\s+(?:let\s+me|forget)|put\s+(?:it|that|this)|write\s+(?:it|that|this)|keep\s+(?:it|this)\s+(?:short|quick|simple|brief|nice|casual|light)|(?:and|then|also)\s+(?:(?:please|just)\s+)*(?:add|put|remind|move|cancel|delete|order|buy|pick\s+up|call|text|email|tell|log|save|mark|write\s+down|write|jot|note)\s)/;
/** The names a change gives to things, and the words it keeps. */
function inContent(c: ProposalContent, own: readonly string[] | null): Doubt | null {
  switch (c.kind) {
    case "save": return c.plan.reduce<Doubt | null>((d, p) => worse(d, p.result?.expense ? odd(p.result.expense.merchant, "money") : p.kind === "event" || p.kind === "note" ? worse(odd(p.title, p.kind, own), p.result?.place ? odd(p.result.place, "place") : null)
      : p.kind === "task" ? odd(p.title, p.result?.reminder ? "ring" : "task", own) : p.kind === "fact" ? toldMore(p.title) : null), null);
    case "create_task": return odd(c.text, "task", own);
    case "capture_decision": return toldMore(c.decision);
    case "remember": return toldMore(c.text);
    case "track": return worse(odd(c.title, "thing"), odd(c.who || "x", "who"));
    case "edit": return c.set.act === "place" ? odd(c.set.to, "place") : c.set.act === "rename" ? (/,/.test(c.set.to) ? "some" : odd(c.set.to, c.of === "event" ? "event" : "task")) : null;
    case "create_record": return odd(c.title, "thing");
    case "draft_message": return meant(c.body);
    default: return null;
  }
}
/** What he wants said to somebody holds how he wants it said, or something that was never for them: "when is the bracket coming out. keep it short". */
const meant = (body: string): Doubt | null => { const t = flat(body), [first = "", ...more] = t.split(/\s*[,.;!?]+\s*/); return ASKED_OF_IT.test(t) || (!PRICE.test(first) && more.some((s) => PRICE.test(s))) ? "some" : null; };
const toldMore = (s: string): Doubt | null => { const t = flat(s); return ASKED_OF_IT.test(t) || (PRICE.test(t) && /\b(?:and|also|plus|then)\b/.test(t)) ? "some" : null; };
function named(r: Read, own: readonly string[] | null): Doubt | null {
  if (r.kind === "do") return r.jobs.reduce<Doubt | null>((d, j) => worse(d, inContent(j.content, own)), null);
  // What he would be picking between is what would be saved.
  if (r.kind === "choose") return r.options.some((o) => { const c = o.act ? actOf(o.act) : null; return c && inContent(c, own); }) ? "some" : null;
  if (r.kind === "draft") return meant(r.about);
  // "How Much Is That Swing Video App So It's Twelve Ninety Nine a Month Starting Today?": a sentence where the name should be.
  if (r.kind === "question") return wordsIn(r.title).length > 10 || /\sso\s+(?:it's|i|we|he|she|they|that's)(?=\s)/.test(flat(r.title)) ? "half" : null;
  return null;
}
/** A day, an hour and something else, kept whole as one thing to know: "new kid Mateo Saturday 9-10, shirt size med, mom's name is Gloria". What he tells it to
 *  remember is his, whatever is in it. */
const HAS_A_DAY = /\b(?:mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?|sun)(?:day)?s?\b|\b(?:today|tonight|tomorrow)\b/, HAS_AN_HOUR = /\b\d{1,2}(?::\d\d)?\s*(?:am|pm)\b|\b\d{1,2}(?::\d\d)?\s*(?:-|to)\s*\d{1,2}(?::\d\d)?\b|\bat\s+\d/, HE_HAS_TO = /,\s*(?:(?:and|but|so|then)\s+)?(?:i|we)(?:'ve)?\s+(?:still\s+)?(?:gotta|have\s+to|got\s+to|need\s+to|should|must|better)\s+\S/, KNOW_IT = /\b(?:remember|fyi|know|note|keep|always|every|usually)\b/;
const moreThanAFact = (p: Part): boolean => { const t = flat(p.text); return p.read.kind === "do" && p.read.jobs.length === 1 && p.read.jobs[0]!.content.kind === "remember" && ((/,\s*\S/.test(t) && HAS_A_DAY.test(t) && HAS_AN_HOUR.test(t)) || HE_HAS_TO.test(t) || ordersToo(p.text)) && !KNOW_IT.test(t); };
/** "No calls before 10 tomorrow", "nothing after 3 Friday": an hour it is NOT to be at, and it was put on his calendar at that hour, called No Calls (2 January 2027). */
const NOT_AT_ALL = /^(?:(?:and|so|but|please|ok|okay)[,\s]+)*(?:no|nothing|don't|do\s+not|not|never)\b[^,;.]*?\b(?:before|after|until|till|til|past|(?:earlier|later)\s+than)\s+(?:noon|midnight|\d)/;
const ruledOut = (p: Part): boolean => p.read.kind === "do" && p.read.jobs.some((j) => j.content.kind === "save" && j.content.plan.some((x) => x.kind === "event")) && NOT_AT_ALL.test(flat(p.text));
/** "Kim likes oat milk. Buy cones": one thing to know and one thing to do, with a full stop between them. */
function ordersToo(text: string): boolean { const s = text.split(/(?<=[.!?])(?<!\b(?:dr|mr|mrs|ms|st|vs|no)\.)\s+/i).filter((x) => /[a-z]/i.test(x)); return s.length > 1 && s.some((x) => asksOf(x) && !/\b(?:if|when|unless|in\s+case)\b/i.test(x)); }

// ---- IS ANYTHING LEFT OVER ----

/** What he did, and what there was to do: "bought the milk" is the milk he was to buy. */
const DID: Record<string, string> = { bought: "buy", paid: "pay", sent: "send", took: "take", got: "get", made: "make", went: "go", did: "do", wrote: "write", brought: "bring", left: "leave", found: "find", gave: "give", told: "tell", met: "meet", ran: "run", saw: "see", spoke: "speak", sold: "sell", built: "build", threw: "throw", kept: "keep", held: "hold", lost: "lose", won: "win", drove: "drive", ate: "eat", hung: "hang", swept: "sweep", fed: "feed", grabbed: "get", picked: "get", mailed: "send", handed: "give", hung_up: "hang", dropped: "drop" };
const base = (w: string): string => stem(DID[w] ?? w);
/** Who told him, and how he comes to be saying it: "Kim called and said", "note to self", "on second thought". */
const ON_THE_WAY = /\bsame\s+(?:time|place|spot|hour|slot|everything)(?:[,\s]+(?:and\s+)?(?:the\s+)?(?:same\s+)?(?:time|place|spot))?\b|\b(?:note\s+to\s+self|on\s+second\s+thought|for\s+(?:the\s+)?record|heads\s+up|good\s+news|bad\s+news|change\s+of\s+plans?|new\s+plan|for\s+good|from\s+now\s+on|going\s+forward|permanently|(?:keep|make)\s+(?:it|that|this)\s+(?:short|brief|quick|simple)|(?:(?:that|which)\s+)?(?:they|he|she)\s+gave\s+(?:me|us)|works?\s+(?:for\s+(?:me|us)|better|best|fine)|though)\b/g;
const WHO_SAID = /^(?:(?:so|and|ok|okay|oh|hey|also|just|apparently)[,\s]+)*(?:(?:the|my|our)\s+)?[\w'-]+(?:\s+[\w'-]+)?\s+(?:(?:just|finally|already|also)\s+)*(?:said|says|told\s+(?:me|us)|called|texted|emailed|messaged|wrote|sent|moved|changed|switched|pushed|bumped|cancel+ed|postponed|rescheduled|booked|scheduled|wants|needs|asked|confirmed|is|are|has|got)\b/;
/** Told from another thing, which gives the hour and is no part of this one: "after practice", "the night before the tournament". */
const ANCHOR = /\b(?:before|after|until|till|by|during|when|once|while)\s+(?:(?:the|my|our|i|we|he|she|they|kim's)\s+)*([\w'-]+(?:\s+[\w'-]+){0,2})/g;

/** How he asks for a thing he deleted or finished to be as it was. It is all in the thing being there again. */
const WANTED_BACK = /\b(?:un-?(?:delete|trash|erase|finish|check|tick|complete|mark)(?:e?d)?|re-?open|restore|recover|retrieve|(?:from|out\s+of|in)\s+(?:the\s+|my\s+)?(?:trash|bin|recently\s+deleted)|(?:delet|trash|eras|remov)ed)\b/g;
/** What is open again is exactly what was not done: "I never bought the milk", "turns out I haven't finished it". */
const NOT_DONE = /\b(?:(?:did|do|have|has|is|are|was)(?:n't|nt|\s+not)|never|not|yet)\b/g;
/** "Never mind the second one", "don't call the plumber": it is off his list, and that is what he said. */
const LEFT_OFF = /^(?:(?:and|so|oh|ok|okay|actually)[,\s]+)*(?:never\s?mind(?:\s+about)?|don't|do\s+not|no\s+need\s+to|forget(?:\s+about)?|scratch|skip|(?:but\s+)?(?:not|except(?:\s+for)?|minus|besides|excluding))[,\s]+/;
const isGone = (r: Read): boolean => r.kind === "do" && r.jobs.length > 0 && r.jobs.every(({ content: c }) => c.kind === "delete_tasks" || c.kind === "cancel_events" || c.kind === "delete_record");
const isBack = (r: Read): boolean => r.kind === "do" && r.jobs.length > 0 && r.jobs.every(({ content: c }) => c.kind === "restore" || (c.kind === "edit" && c.set.act === "reopen"));
/** Every date in what came of a line. */
const datesIn = (r: Read): string[] => (r.kind === "do" ? [...JSON.stringify(r.jobs).matchAll(/\b20\d\d-\d\d-\d\d\b/g)].map((m) => m[0]) : []);
/** How many of his things a change is made to. */
export const howMany = (jobs: readonly ProposalContent[]): number => jobs.reduce((n, c) => n + (c.kind === "edit" ? c.items.length : c.kind === "delete_tasks" ? c.tasks.length : c.kind === "cancel_events" ? c.events.length : 1), 0);
/** "Numbers 1 and 3": places in the list he was just shown (pointing.ts). They are in it when as many things are changed. */
export const PLACES = /\bnumbers?\s+\d{1,2}(?:\s+and\s+\d{1,2})*\b/g;
const asPlaces = (text: string, r: Read): string => { const n = r.kind === "do" ? howMany(r.jobs.map((j) => j.content)) : 0; return n ? text.replace(PLACES, (m) => (m.match(/\d+/g)!.length === n ? " " : m)) : text; };
/** What he said in this piece of his line that nothing coming of it holds. `own`: what his own things and people are called. */
export function leftOver(p: Part, own: readonly string[] = []): string[] {
  // A day he named is there as its date: "on Mother's Day" is May 9.
  const text = withoutNamedDays(asPlaces(isBack(p.read) ? flat(p.text).replace(WANTED_BACK, " ").replace(NOT_DONE, " ") : isGone(p.read) ? flat(p.text).replace(LEFT_OFF, "") : flat(p.text), p.read).replace(ON_THE_WAY, " "), datesIn(p.read)), has = [...new Set(wordsIn(says(p.read)).flatMap((w) => (w.includes("-") ? [w, ...w.split("-").filter(Boolean)] : [w])).map(base))];
  const who = WHO_SAID.exec(text)?.[0] ?? "", let_go = new Set(wordsIn(who).map(base)), his = own.map((n) => wordsIn(n).map(base));
  for (const m of text.matchAll(ANCHOR)) for (const w of wordsIn(m[1]!)) if (his.some((n) => n.includes(base(w)))) let_go.add(base(w));
  return [...new Set(loaded(text).filter((w) => { const b = base(w); return !let_go.has(b) && !SMALL.has(b) && !has.some((h) => alike(h, b)); }))];
}

const HE_IS_TO = /^(?:(?:(?:i|we)\s+)?(?:(?:need|have|got|want|ought)\s+to|gotta|gonna)\s+|(?:please|just|can\s+you|could\s+you|don't\s+forget\s+to|remember\s+to)\s+)+/;
/** Said of what has just been said, and so nothing more to do: "log that for me", "get those on there", "give me a heads up". */
const ABOUT_IT = /^(?:go\s+ahead|\S+\s+(?:him|her|them)\s+(?:to|on|about)\s+(?:it|that|this)|\S+(?:\s+(?:up|down|in|on|off|out|on\s+to|onto|rid\s+of))?\s+(?:it|that|this|them|those|these|both|me|all\s+of\s+(?:it|that|them|those)|the\s+(?:last|first|other|most\s+recent)))(?=\s|$)/;
/** Money he spent: what it was and where. What he had it for is more than its line holds. */
const spent = (r: Extract<Read, { kind: "do" }>) => r.jobs.every((j) => j.content.kind === "save" && j.content.plan.every((p) => !!p.result?.expense));
/** He has settled something: "we're dropping the 9U team for good", "from now on it's 45". */
const SETTLES = /^(?:(?:ok|okay|so|alright|well)[,\s]+)*(?:i|we)(?:'ve|\s+have)?\s+(?:(?:just|finally)\s+)*decided\s+(?!(?:if|when|what|how|where|who|whether|it)\b)|^(?:(?:we|i)(?:'re|'m|\s+are|\s+am)\s+(?:not\s+)?(?:dropping|cutting|quitting|ending|scrapping|switching|changing|raising|lowering|capping|going\s+with|sticking\s+with|done\s+with|closing|starting|moving\s+to|skipping)\s)|\b(?:from\s+now\s+on|for\s+good|going\s+forward|no\s+more\s+\S+s)\b/;

/** It orders something, decides something, or says what something cost. */
const asksOf = (s: string): boolean => { const t = flat(s), to = t.replace(HE_IS_TO, ""); return !CAME_BY.test(t) && (PRICE.test(t) || SETTLES.test(t) || (TO_DO.test(to) && !ABOUT_IT.test(to))); };

// ---- IS EVERY TIME, DAY AND "NOT" HE SAID STILL IN IT ----

/** Every day and hour a change holds, wherever in it they stand. */
function whensIn(v: unknown, key = "", out: { hours: Set<string>; days: Set<number>; dates: Set<number> } = { hours: new Set(), days: new Set(), dates: new Set() }): typeof out {
  if (typeof v === "string") {
    if (/^(?:raw|said|at|startedAt|from)$/.test(key)) return out;
    for (const m of v.matchAll(/\b(\d{4})-(\d\d)-(\d\d)\b/g)) { out.days.add(new Date(`${m[0]}T12:00:00`).getDay()); out.dates.add(Number(m[3])); }
    if (/^\d\d:\d\d$/.test(v)) out.hours.add(`${Number(v.slice(0, 2)) % 12}:${v.slice(3)}`);
  } else if (Array.isArray(v)) { if (/^(?:days|on|weekdays)$/i.test(key)) v.forEach((d) => typeof d === "number" && out.days.add(d)); v.forEach((x) => whensIn(x, key, out)); }
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) whensIn(x, k, out);
  return out;
}
const A_CLOCK = /(?<![\d$/:.-])(\d{1,2})(?::([0-5]\d))?\s*(?:am|pm)\b|\b(?:at|@)\s+(?:like\s+|about\s+|around\s+)?(\d{1,2})(?::([0-5]\d))?(?![\d/:%.]|\s*(?:am|pm|percent|bucks|dollars|people|kids|miles|percent|each|a\s))/g, WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** Said against, and not for: "move it from Tuesday", "not Friday", "the day before Friday". */
const NOT_THAT_DAY = /\b(?:from|before|after|not|no|no\s+more|minus|besides|excluding|drop|dropping|cut|cutting|lose|losing|skip|skipping|take|taking|without|instead\s+of|than|until|til|till|through|thru|since|except|last|every\s+other)\s+(?:(?:the|on|this|next|like)\s+)*$/;
const NEVER = /\b(?:not|never|without|don't|doesn't|won't|can't|isn't|aren't|wasn't|weren't|shouldn't|nothing|nobody|none|no)\b/;
export const NO_MATTER = /\b(?:don't\s+(?:let\s+me\s+)?(?:forget|miss|worry|care)|not\s+sure|can't\s+wait|no\s+(?:rush|problem|worries|big\s+deal|need|idea|wait|hurry|more|make\s+(?:it|that))|why\s+(?:don't|not)|if\s+not|or\s+not|(?:i|we)\s+(?:don't|can't)\s+(?:know|remember|think)|not\s+(?:yet|now|bad|too)|no$|^no[,\s]|(?:no|without(?:\s+(?:an?|any))?|don't\s+(?:need|want|set|put|give\s+me)(?:\s+(?:an?|any))?)\s+(?:reminders?|alerts?|alarms?|notifications?|pings?|buzz(?:es)?)|don't\s+(?:remind|alert|ping|buzz|notify|bug)\s+me(?:\s+(?:about|of|for)\s+(?:it|that|this))?|(?<=(?:day|today|tomorrow|tonight|am|pm|noon|\d)[,\s]+)not\s+(?:at\s+|on\s+)?(?:\d[\d:]*(?:\s*[ap]m)?|today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)/g;
/** Told, and he never asked for a note of it: "Hector told me he'd have the counts to me by Saturday so hold him to that" was put away as one. */
const NOTE_ASKED = /\b(?:notes?|write|writing|wrote|jot|journal|log|keep\s+(?:track|that|this)|idea|thoughts?|save|remember|down|add|put|list|ha?ng\s+on\s*to|hold\s+on\s*to|don't\s+lose)\b/i;
/** News that has a day, an hour, a change or something owed in it is for his calendar or his list. "Coach said practice is moving indoors for January" is only news, and
 *  a note of it is all there is to make. */
const MORE_THAN_NEWS = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|today|tonight|tomorrow|noon|next\s+(?:week|month)|this\s+(?:week|weekend)|\d+(?::\d\d)?\s*(?:am|pm)|(?:at|by|on|till|until|to)\s+(?:the\s+)?\d+(?::\d\d|st|nd|rd|th)?|cancel+ed|called\s+off|postponed|rescheduled|(?:moved|pushed|bumped|switched|changed)|closed|owes?|(?:wants?|needs?|asked|told|said)\s+(?:me|us)\s+to|(?:he|she|they)(?:'d|'ll|\s+(?:would|will))|so\s+(?:hold|remind|add|put|tell|text|call|get|make|let|i|we))\b/;
/** What he said about when, and what must not be, that nothing which came of it holds. Null: all of it is there. `line`: the whole of what he said. */
export function unmet(p: Part, line: string = p.text): string | null {
  if (p.read.kind !== "do") return null;
  const jobs = p.read.jobs.map((j) => j.content), text = flat(p.text), made = flat(says(p.read)), kinds = new Set(jobs.map((c) => c.kind));
  const dated = jobs.filter((c) => c.kind === "save" || c.kind === "move_event" || c.kind === "create_task" || (c.kind === "edit" && ["due", "remind", "repeat", "until", "snooze"].includes(c.set.act)));
  if (dated.length === jobs.length && !jobs.some((c) => c.kind === "save" && c.plan.some((x) => x.kind === "note" || x.kind === "fact" || x.result?.expense))) {
    const is = whensIn(dated), there = wordsIn(made);
    if (is.hours.size) for (const m of text.matchAll(A_CLOCK)) { const h = Number(m[1] ?? m[3]), min = m[2] ?? m[4] ?? "00"; if (h < 1 || h > 12 || hourSkipped(datesIn(p.read), String(h), min)) continue; if (!is.hours.has(`${h % 12}:${min}`) && !there.includes(String(h)) && !there.includes(`${h}:${min}`)) return `the hour: ${m[0].trim()}`; }
    if (is.days.size) for (const m of text.matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)(?:s|nes|rs|ur)?days?\b/g)) if (!is.days.has(WEEK.indexOf(m[1]!)) && !NOT_THAT_DAY.test(text.slice(0, m.index)) && !made.includes(m[0].replace(/s$/, ""))) return `the day: ${m[0]}`;
  }
  // "Practice is at the barn, not the rec center" went out as "practice is at the barn rec center".
  if (["save", "create_task", "draft_message", "track", "remember", "capture_decision"].some((k) => kinds.has(k as never)) && NEVER.test(text.replace(NO_MATTER, " ")) && !NEVER.test(made)) return "a not";
  if (jobs.length === 1 && jobs[0]!.kind === "save" && jobs[0]!.plan.length === 1 && jobs[0]!.plan[0]!.kind === "note" && !hisOwnWords(p.text) && !NOTE_ASKED.test(p.text) && !NOTE_ASKED.test(line) && MORE_THAN_NEWS.test(text)) return "a note he never asked for";
  return null;
}

// ---- WAS WHAT HE ASKED ABOUT FOUND ----

/** An answer that something he named is nowhere to be found. By that name, in those words, it is not; the AI looks again by what he meant. "No Practice
 *  Tomorrow · Next Is Monday" found it, and is an answer. */
const NOT_FOUND = /\bnothing (?:recorded(?: on)?|called|saved|in force|on your list to)\b|\bno (?:decisions?|notes?|records?|receipts?|facts?|purchases?|past contact|e?mails?|phone number|birthday|name|money in|address)\b[^\n]{0,40}\b(?:about|on|for|from|with|called|saved|recorded)\b|\bcan['\u2019]t find\b|\bno \S+(?: \S+){0,3} saved\b|^which (?:one|decision|task)\b/i;
const NOT_A_QUESTION = /^(?:(?:ok|okay|so|and|also|oh|hey|then)[,\s]+)*(?:please\s+)?remind\s+me\b(?!\s+(?:what|when|who|where|how|why|which|if|whether|again|about\s+(?:what|when|how))\b)/;
/** "I told you this already", with nothing before it that it could be: there is no name in it to look again by. */
const NOTHING_NAMED = /^i can['\u2019]t find it\b/i;
export const notFound = (p: Part): boolean => p.read.kind === "answer" && !p.read.talk && ((NOT_FOUND.test(p.read.text.split("\n")[0]!) && !NOTHING_NAMED.test(p.read.text)) || NOT_A_QUESTION.test(flat(p.text)));
/** "Stuff I gotta do, ice melt for the driveway, batteries for the radar gun": what is on a list of his is never talk. */
const HIS_LIST = /\b(?:stuff|things?|errands|list|chores)\b[^.!?]*\b(?:do|need|needs|get|grab|buy|pick|handle|remember)\b[^,]*,\s*\S/;

/** What is wrong with what a line was read as. `half`: something in it is not the name of anything, so it was cut in the wrong place and none of it is done.
 *  `some`: the parts of it that leave something he said out. `never`: the ones of those that are no new thing at all but an order about one he has ("flip Kim and
 *  Marco"), so they are not made even with nobody to ask. `lost`: what he said that no part of it holds, each piece as he said it. */
export interface Short { half: boolean; /** It is one thing he asks for, so it is never cut up either. */ one?: true; some: ReadonlySet<number>; never: ReadonlySet<number>; lost: string[]; why: string[] }

/** Several sentences kept as one note, when one of them was for the app to do or to answer: "we're dropping the 9U for good. also buy stamps. when do I talk to
 *  Tess" was put away whole, and nothing in it was done. What he says to write down is his, orders and all. */
const putAway = (p: Part): boolean => p.read.kind === "do" && p.read.jobs.length === 1 && p.read.jobs[0]!.content.kind === "save" && p.read.jobs[0]!.content.plan.every((x) => x.kind === "note") && !hisOwnWords(p.text) && !/\b(?:note|write|jot|journal|log|keep\s+track|idea|save|remember)\b/i.test(p.text)
  && p.text.split(/(?<=[.!?])\s+|\n+/).some((s, _i, all) => { const t = flat(s).replace(/^(?:(?:and|also|then|so|but|ok|okay|oh|plus)[,\s]+)+/, ""); return all.length > 1 && (/\?\s*$/.test(t) || new RegExp(`^(?:what|when|where|who|how\\s+(?:much|many|long))\\b(?!\\s+(?:i|we)\\b)`).test(t) || (TO_DO.test(t.replace(HE_IS_TO, "")) && !ABOUT_IT.test(t.replace(HE_IS_TO, "")))); });

/** "The quote came back and it was $300 for uniforms": what somebody wants for it, and no money that went out. It was saved as $300 spent. */
const QUOTED = /\b(?:quotes?|quoted|quoting|estimates?|estimated|bids?|asking\s+(?:price|for)|price\s+tag|(?:would|will|could|gonna|going\s+to)\s+(?:be|cost|run)|wants?\s+\$?\d)\b/, PAID_IT = /\b(?:paid|pay|spent|bought|dropped|put|gave|charged|swiped|handed|cost\s+me)\b/;
const priced = (p: Part, line: string): boolean => p.read.kind === "do" && p.read.jobs.some((j) => j.content.kind === "save" && j.content.plan.some((x) => !!x.result?.expense)) && QUOTED.test(flat(line)) && !PAID_IT.test(flat(line));

/** "Flights to Tampa Feb 18-21 for 2, what's cheapest": he wants it looked up, and nothing in it is on his calendar yet. */
const ASKS_FOR_IT = /^(?:(?:and|so|also)\s+)*(?:what(?:'s|\s+is|\s+are)\s+(?:the\s+)?(?:cheapest|best|fastest|closest|nearest|earliest|going\s+rate|cheapest\s+\S+|best\s+\S+)|how\s+much(?:\s+(?:is|are|would|does|do|will)\s+(?:it|that|they|those)(?:\s+(?:be|cost|run))?)?|any\s+(?:deals|openings|availability))(?:\s+(?:right\s+now|now))?\s*\??$/;
const wantsFound = (parts: readonly Part[]): boolean => parts.some((p, i) => i > 0 && ASKS_FOR_IT.test(flat(p.text).trim()) && parts[i - 1]!.read.kind === "do" && (parts[i - 1]!.read as Extract<Read, { kind: "do" }>).jobs.every((j) => j.content.kind === "save" && j.content.plan.every((x) => x.kind === "event" || x.kind === "task")));

const ONLY_A_TIME = /^(?:at\s+)?(?:\d{1,2}(?::[0-5]\d)?\s*(?:am|pm)?|noon|midnight)[.!]*$/;
/** What stands between a reading and being sure of it. `line` is his line as he said it, spelled out, and `parts` what came of it; `own` is what his own
 *  things and people are called, and `kept` the line with what he took back gone ("add milk, scratch that, add eggs"): nothing of that was let go of here. */
export function short(line: string, parts: readonly Part[], own: readonly string[] | null = [], kept: string = line): Short {
  const some = new Set<number>(), never = new Set<number>(), why: string[] = [], is = (p: Part) => p.read.kind !== "unsure" && p.read.kind !== "talk" && p.read.kind !== "unread";
  if (!parts.some(is)) return { half: false, some, never, lost: [], why };
  // "I told Wyatt I'd give him half an hour Saturday right after the clinic, 12:15": an hour by itself belongs to what stands beside it.
  if (parts.length > 1 && parts.some((p) => is(p) && ONLY_A_TIME.test(flat(p.text).trim()))) return { half: true, some, never, lost: [], why: ["a time by itself"] };
  if (wantsFound(parts)) return { half: true, one: true, some, never, lost: [], why: ["he wants it looked up"] };
  for (const [i, p] of parts.entries()) {
    if (!is(p) || p.chain) continue;
    const d = putAway(p) || priced(p, line) || moreThanAFact(p) || ruledOut(p) ? "half" : named(p.read, own), left = !d && p.read.kind === "do" && !p.read.whole ? leftOver(p, own ?? []) : [];
    if (d === "half") return { half: true, some, never, lost: [], why: [`the name of it: ${p.text}`] };
    if (d && own && p.read.kind === "do" && p.read.jobs.some((j) => j.content.kind === "save" && j.content.plan.some((x) => x.kind === "task" && doneToHis(x.title, own)))) never.add(i);
    const not = d ? null : p.read.kind === "answer" ? (notFound(p) ? "not found" : null) : unmet(p, line);
    if (not) { some.add(i); why.push(`${not}: ${p.text}`); } else if (d) { some.add(i); why.push(`more in it: ${p.text}`); } else if (left.length > (p.read.kind === "do" && spent(p.read) ? 2 : 0)) { some.add(i); why.push(`left over: ${left.join(" ")}`); }
  }
  // WHAT WAS LET GO OF ON THE WAY. Talk around a thing is taken off before anything reads it. A piece that orders something, decides something or costs
  // something was no talk, whatever took it for that.
  const there = new Set(parts.flatMap((p) => wordsIn(p.text)).map(base)), all = kept.split(/\s*(?:(?<!\d)[,.](?!\d)|(?<=\d)[,.](?!\d)|[;!?\n]+|\b(?:and|but|also|then|so)\b)\s*/i).filter((s) => loaded(s).length > 0);
  const gone = all.filter((s) => { const l = loaded(s); return l.filter((w) => !there.has(base(w))).length > l.length / 2; });
  // Where nothing of it is left it was put another way, and that is how it was read.
  const lost = gone.length === all.length ? [] : gone.filter((s) => asksOf(s) && (!PRICE.test(flat(s)) || SETTLES.test(flat(s)) || TO_DO.test(flat(s).replace(HE_IS_TO, "")) || wordsIn(flat(s)).some((w) => /^\$?\d/.test(w) && !there.has(base(w)))));
  // Taken for talk with an order, a decision or money in it: it is read by itself, and what is still only talk then is held and not let go of.
  for (const p of parts) if (p.read.kind === "talk" && parts.length > 1 && (asksOf(p.text) || HIS_LIST.test(flat(p.text)))) lost.push(p.text);
  for (const s of lost) why.push(`let go of: ${s}`);
  return { half: false, some, never, lost, why };
}

// ---- WHAT STANDS WHEN NOBODY CAN BE ASKED ----

/** What an answer that found nothing says it looked for. */
const LOOKED_FOR = [/^i can['\u2019]t find (.+?) (?:in your|on your|anywhere)\b/i, /\bnothing called (.+?) (?:is|was|are|were|on|in|this|next|today|tomorrow)\b/i, /\bnothing recorded (?:on|for|at|about) (.+)$/i, /^i can['\u2019]t find a payment (?:for|to|from) (.+)$/i, /^no (?:notes?|decisions?|records?|receipts?|facts?|purchases?|e?mails?)(?: saved| recorded)? (?:about|on|for|from|with) (.+)$/i];
export const lookedFor = (answer: string): string | undefined => LOOKED_FOR.map((re) => re.exec(answer.split("\n")[0]!)?.[1]).find(Boolean);
/** How much of something, which one in a row, or how it is: nothing is called that. */
const NO_TOPIC = /^(?:(?:absolutely|really|exactly|actually|totally|completely|entirely|literally|basically|honestly|probably|definitely|certainly|currently|already|finally|usually|mostly|nearly|likely|lately|recently|only|just|best|worst|cheapest|latest|earliest|soonest|closest|nearest|fastest|biggest|smallest|highest|lowest|most|least|(?:twenty|thirty)[ -]?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|(?:thir|four|fif|six|seven|eigh|nine)teenth|twentieth|thirtieth|next|last|else|more|less|any(?:thing|one|body|more|where)?|some(?:thing|one|body|where)?|every(?:thing|one|body|where)?|nothing|twenty|thirty|\d+(?:st|nd|rd|th)?|going|run|rate|what|which|still|yet|even)\s*)+$/;
const LINKS = new Set("a an the my our your his her their of for on in at to with from about and".split(" ")), POINTS_AT = /^(?:that|it|this|them|those|these)$/i, HAS = /^(?:have|has|had|having|got|do|does|did)$/;
/** "Practice Call" is nowhere in "is practice still on Thursday or did I already call that off": two words of his that never stood together, and no name of
 *  anything. Neither is "Absolutely". To say that is nowhere in his records tells him something untrue about them. */
export function wrongTopic(answer: string, text: string): boolean {
  const topic = lookedFor(answer);
  // "I can't find that": nothing is claimed to be called anything.
  if (!topic || POINTS_AT.test(topic)) return false;
  const t = wordsIn(topic).filter((w) => !LINKS.has(w)), all = wordsIn(text).filter((w) => !LINKS.has(w) && !HAS.test(w)).map(stem), said = t.map(stem).filter((x) => all.some((y) => alike(y, x))), want = said.length ? said : t.map(stem);
  return !t.length || NO_TOPIC.test(t.join(" ")) || !all.some((_w, i) => want.every((x, n) => alike(all[i + n] ?? "", x)));
}
/** What changes a thing he has, said of it: "the board meeting got bumped a week", "clear my afternoon". A lesson that went well changes nothing. */
const CHANGES_IT = /\b(?:bumped|moved|pushed|switched|changed|cancel+ed|postponed|rescheduled|called\s+off|clear|off(?!\s+(?:(?:the|a)\s+(?:phone|call|field|bus|plane|train|couch|top)|work|to)\b)|instead|later|earlier|same\s+time|not|leave|shorter|longer|back\s+on)\b/;
/** What settles a thing he has to do or is waiting for: "new wipers are on", "Boyle paid the deposit", "the plumber came". That camp was great settles nothing,
 *  and neither does being busy with it. */
const SETTLES_IT = /\bdid\s+(?:the|my|that|those|these|both|all|it|them|our)\b|\b(?:knocked\s+(?:it|them|that|those)?\s*out|took\s+care\s+of|got\s+.{1,40}\s+done|paid|sent|came(?!\s+(?:out|up|across))|arrived|delivered|shipped|dropped\s+(?:it|them|that)?\s*off|signed|mailed|e-?mailed|texted|fixed|repaired|replaced|installed|cleaned|washed|got\s+(?:back|it|them|the|my|a|new)|gave|handed|returned|answered|replied|responded|called|wrote|approved|confirmed|finished|completed|submitted|turned\s+in|bought|ordered|booked|picked\s+up|renewed|filed|printed|hung|done|handled|sorted|settled|taken\s+care\s+of|over\s+with|went\s+(?:to|back|out|in|through|over)|up\s+and\s+running)\b|\b(?:is|are|'s|'re|was|were)\s+(?:\w+\s+)?(?:on|in|up|ready|here|back|there|set|good\s+to\s+go|in\s+place)\s*[.!]*$/;
/** What puts right a thing the app has: "the groceries were yesterday not today", "that's supposed to be 14". */
const PUTS_RIGHT = /\b(?:was|were|is|are|'s|'re)\b.{1,40}\bnot\s+\S|\bnot\s+\S+(?:\s+\S+)?,?\s+(?:it|they|that)(?:'s|'re|\s+(?:was|were|is|are))\b|\bsupposed\s+to\s+(?:be|say)\b|\bwrong\b/;
const NOT_YET = /\b(?:didn'?t|hasn'?t|haven'?t|won'?t|can'?t|couldn'?t|never|not|no\s+(?:answer|reply|luck))\b/;
/** Is it news of something of his? `things`: his open tasks, what he waits on, his bills, his notes, what he spent. `dated`: what is on his calendar. */
const ofHis = (text: string, own: Owned): boolean => { const t = flat(text), w = loaded(t).map(base), in_ = (names: readonly string[]) => names.some((n) => loaded(n).some((x) => x.length > 2 && w.some((y) => alike(base(x), y)))); return (((SETTLES_IT.test(t) && !NOT_YET.test(t)) || PUTS_RIGHT.test(t)) && in_(own.things)) || (CHANGES_IT.test(t) && in_(own.dated)); };
/** Piece by piece as well: "the waivers are dropped off but the machine I haven't even touched" settles one of them. "I called the plumber but he didn't pick
 *  up" settles nothing: what did not happen there is about the same one. */
const SAME_ONE = /^(?:he|she|they|it|nobody|no)\b|\b(?:it|them|him|her|through)\b/;
const someOfHis = (text: string, own: Owned): boolean => { const parts = flat(text).split(/\s*(?:[,;]|\.\s|\b(?:and|but|so)\b)\s*/); return ofHis(text, own) || (parts.every((s) => !NOT_YET.test(s) || !SAME_ONE.test(s) || isNamed(s, own.all)) && parts.some((s) => ofHis(s, own))); };
/** Somebody's mother, with nobody's name on her. */
const WHOSE_MOM = /^(?:and\s+)?(?:the\s+)?(?:mom|mum|dad|mother|father|parent|brother|sister|wife|husband|son|daughter|grandma|grandpa)(?:'?s)?\b/;
/** One of his, by what kind of thing it is: "the 4pm reminder", "my dentist appointment task". */
const ONE_HE_HAS = /^(?:(?:oh|and|so|also|ok|hey)[,\s]+)*(?:the|my|that|this)\s+(?:(?:\d{1,2}(?::\d\d)?\s*(?:am|pm)?|noon|[\w'-]+)\s+){0,3}(?:reminder|alarm|task|event|note)(?=\s*(?:$|[,:;.]|(?:is|was|needs?|should|has|have|had|for|to|at|on|about|that|i|you|can|could|goes|went|gets?|got|moves?|rings?|says?|didn'?t|never|and)\b))/;
/** "Got it \u00b7 Nothing was saved" with something in it to save: what he paid or what one costs, a size, an order, what he has settled on, or news of the thing
 *  he was just talking about. */
const SUM = String.raw`(?:\$?\d[\d,.]*|(?:an?|one|two|three|four|five)\s+hundred\b|(?:eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b)`;
const WORTH_KEEPING = new RegExp(String.raw`\$\s?\d|\b(?:bucks|dollars)\b|\bsize\s+\d|${SUM}\s+(?:a|per|each)\s+(?:kid|head|person|month|week|year|lesson|session|player|team|day|pop|game)\b|\b(?:dropped|paid|blew|spent)\s+(?:like\s+|about\s+)?${SUM}(?![\d,.]|\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|pounds|lbs)\b)|\b(?:receipt|bill|total|charge|invoice)\b.*\bwas\s+${SUM}|\b(?:every|each)\s+\w+day\b.*\b(?:at|around)\s+(?:like\s+|about\s+)?\d`);
const HAS_SETTLED = /\bget\s+rid\s+of\b|(?:^|[,.;]\s*|\b(?:and|so|just|then)\s+)(?:add|put|keep|mark|change|move|take)\s+(?:that|it|this)\b|\b(?:we|i)(?:'re|'m|\s+are|\s+am)\s+going\s+with\b|\bfrom\s+now\s+on\b|\bmade\s+up\s+my\s+mind\b|\bgoing\s+(?!(?:home|back|out|over|up|down|there|to|away|in|on|off|through|well|good|great|bad)\b)\w+\s+(?:on|for)\s+the\b/;
/** "Final answer": that is settled, whatever it was. */
const A_LAST_WORD = /\bfinal\s+answer\b|\bthat's\s+final\b|\bit's\s+(?:settled|decided)\b|\bend\s+of\s+(?:story|discussion)\b/;
/** "No that was yesterday, and it was for scorebooks" puts right what was just kept, and "I told his dad we'd do another one Monday" is a day he has given somebody. */
const PUT_RIGHT = /^(?:(?:uh|um|oh|no|wait|actually)[,\s]+)+(?:that|it|those|they)\s+(?:was|were)\b.*\b(?:yesterday|today|tonight|tomorrow|for|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/;
const GAVE_A_DAY = /\b(?:we|i)(?:'d|'ll|\s+would|\s+will)\s+(?!(?:be|like|love|say|bet|think)\b)\w+.*\b(?:tomorrow|tonight|next\s+week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/;
const somethingInIt = (t: string): boolean => WORTH_KEEPING.test(normalizeSpoken(t)) || HAS_SETTLED.test(t) || PUT_RIGHT.test(t) || GAVE_A_DAY.test(t) || (SETTLES_IT.test(t) && !NOT_YET.test(t) && /\b(?:it|them)\b/.test(t));
/** The app looked for nothing in particular, and says it is nowhere. True only of something it could have found: a person of his is in it, and what he spent or
 *  what is next is read, never looked up. */
const COULD_NOT_FIND = /^i can['\u2019]t find (?:that|it) in your records\b/i;
const ABOUT_WHEN = /\b(?:when|what\s+time|how\s+(?:much|many|long|often)|next|latest|earliest|today|tonight|tomorrow|tmrw|(?:this|last)\s+(?:week|month|year)|january|february|march|april|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|spend|spent|costs?|run\s+me|pay|paid|owes?)\b/;
const isNamed = (t: string, names: readonly string[]): boolean => { const w = loaded(t).map(base); return names.some((n) => loaded(n).some((x) => x.length > 2 && w.some((y) => alike(base(x), y)))); };
export interface Owned { all: readonly string[]; things: readonly string[]; dated: readonly string[]; people: readonly string[] }

/** What the app would do by itself, with no AI to ask, is looked at the same way as what it is sure of (28 December 2026: with the AI off, "Get Rid of That
 *  Batting Tunnel Thing Hank's Guys Are Handling It" went on his list, and "new wipers are on" was waved off with the wipers on it). False: it is held, and
 *  goes by itself when there is one to ask. */
export function stands(p: Part, line: string, own: Owned, alone: boolean): boolean {
  const r = p.read.kind === "unsure" ? p.read.otherwise : undefined;
  if (!r) return true;
  const q: Part = { text: p.text, read: r }, d = named(r, own.all);
  // "New kid Mateo Saturday 9 to 10, mom's name is Gloria": it is Mateo's mom, and by itself it would be his own.
  if (r.kind === "do" && !alone && WHOSE_MOM.test(flat(p.text)) && r.jobs.some((j) => j.content.kind === "remember" || (j.content.kind === "save" && j.content.plan.some((x) => x.kind === "fact")))) return false;
  // "The 4pm reminder needs to be 5pm" is about one he has, and never a new thing.
  if (r.kind === "do" && ONE_HE_HAS.test(flat(p.text)) && r.jobs.every((j) => j.content.kind === "create_task" || (j.content.kind === "save" && j.content.plan.every((x) => x.kind === "event" || x.kind === "task")))) return false;
  // A day or an hour he said that is not in it, or a "not": what is left of it would be a different thing.
  if (r.kind === "do" && /^(?:the (?:hour|day):|a not$)/.test(unmet(q, line) ?? "")) return false;
  if (r.kind === "do") return d !== "half" && !putAway(q) && !priced(q, line) && !moreThanAFact(q) && !r.jobs.some((j) => j.content.kind === "save" && j.content.plan.some((x) => x.kind === "task" && doneToHis(x.title, own.all)));
  // "No, Josh Rudd", and nobody is called that: it asks what his words were for, just as he said them, and says nothing of what anything is called.
  if (r.kind === "choose" && r.quiet && r.title === "What Did You Mean?" && !/^i can['\u2019]t find\b/i.test(r.lines?.[0] ?? "")) return true;
  // A card about a thing that is not called that is worse than none.
  if (r.kind === "choose" || r.kind === "question") return !d;
  if (r.kind === "answer" && r.talk && /^got it\b/i.test(r.text)) return !someOfHis(p.text, own) && !somethingInIt(flat(p.text)) && !(alone && A_LAST_WORD.test(flat(line)));
  if (r.kind === "answer" && COULD_NOT_FIND.test(r.text) && (isNamed(flat(p.text), own.people) || ABOUT_WHEN.test(flat(p.text)))) return false;
  if (r.kind === "answer") return r.talk ? !ofHis(p.text, own) : !wrongTopic(r.text, flat(p.text)) && !((!alone || loaded(flat(line)).length > loaded(flat(p.text)).length + 1) && !loaded(flat(p.text)).length && /\b(?:it|that|they|them|those|these)\b/.test(flat(p.text)));
  return true;
}
