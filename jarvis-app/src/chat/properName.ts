// IS IT THE NAME OF A THING, OR A PIECE OF WHAT HE SAID (28 December 2026).
//
// 220 lines that nobody who worked on this had seen: the app was sure of 92 of them by itself, and about thirty of those came out wrong. Nearly all of the
// thirty have one thing in common. Something was saved under a name nobody would give anything: "Twice", "Just the Number", "Reggie There", "Flip, Arjun",
// "The L Screen's Ordered", "Clinic Runs Til 1 Now Not", "Meds Reminder Weekdays Only". Each has its sign on it: a sentence where a name should be, a word
// that points at something, a time or an amount left standing in it, or an order about something he already has.
//
// So a name is looked at before a line is said to have been read. `half`: it is no name at all, and nothing is made of it, by the app or on its own. `some`:
// it may well be one, and the AI is asked while there is one to ask; with none, it is done as it was read. A name wrongly doubted costs him a second or two.
// A name wrongly trusted is a wrong thing on his list. Pure.

import { stem, wordsIn } from "./stems";

export type Doubt = "half" | "some";
export const worse = (a: Doubt | null, b: Doubt | null): Doubt | null => (a === "half" || b === "half" ? "half" : a ?? b);

const flat = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").trim();
/** An order whose own words may be a whole sentence: "ask Marco if he's coming", "tell Kim I'm running late", "find out what they want for it". */
const SPOKEN_TO = /^(?:ask|tell|text|email|message|call|let|remind|find|see|check|figure|know|learn|look|decide|show|explain|write|say|reply|respond|make\s+sure|confirm|remember|note)\b/;
/** Him, in the middle of the name of something: "Turn Off the Exercises Reminder I'm Done with PT". What comes after "if", "what" or "that" is part of the order. */
const HE_IN_IT = /\s(?:i'm|i am|i've|i'll|i'd|im|ive|we're|we've|we'll|i|we)(?=\s|$)/, LEADS_IN = /\b(?:if|that|what|when|where|how|who|which|whether|because|cause|so|than|whatever|whichever|everything|everyone|anyone|anything|something|someone|things?|stuff|ones?|people|kids|place|places|time|times|way|until|till|before|after|once|while|since|as)\s+(?:(?:i'm|i am|i've|i'll|i'd|im|ive|we're|we've|we'll|i|we)\b)/;
/** Said of a thing: "The L Screen's Ordered", "Hector's Allergic to Shellfish", "Tessa's Sick". A thing of somebody's is "Theo's Cleats". */
const SAID_OF = /[a-z0-9]'s\s+(?:(?:really|so|very|super|kinda|all|still|already|now|finally|not|never|always|just|probably)\s+)*(?:(?!(?:used|red|bed|shed|speed|feed|seed|need|breed|limited|united|advanced|weighted|painted|signed|assorted)\b)[a-z]{2,}ed|allergic|sick|done|gone|sent|paid|out|off|back|broken|ready|late|early|here|there|in|on|at|over|up|down|hurt|full|empty|free|busy|fine|okay|ok|good|bad|mad|sad|due|not|always|never|to|from|with|for)\b/;
const VERBS_IN = /\S\s+(?:is|are|was|were|isn't|aren't|wasn't|weren't|runs|goes|starts|begins|ends|comes|has|have|had|needs|wants|said|says|told|gets|got|went|came|does|doesn't|did|didn't|will|won't|would|can|can't|could|should|moved|called|keeps|owes|takes|took|gave|likes|loves|hates|plays|throws|bats|works|opens|closes|costs)\s+\S/;
/** What the end of a name never is: "Reggie There", "Clinic Runs Til 1 Now Not", "Meds Reminder Weekdays Only". */
const NOT_AN_END = /\s(?:now\s+not|not\s+now|not|only|there|here|again|though|either|instead|too|also|same|anymore|though|else|yet|still|already|anyway|now)$/;
/** "Do the report first" is the order he wants them in, and the report is one he has. */
const DO_FIRST = /^(?:do|tackle|handle|start\s+with)\s+(?:the|my|that|this|our)\s.*\sfirst$/;
/** What he wants the time for, with the time itself left in the name of it: "Set Aside for the Report", "Carve Out an Hour for Lunch". */
const TIME_ASIDE = /^(?:(?:set|put)\s+aside|carve\s+out|block(?:\s+(?:off|out))?)\s+(?:for|to|on|time|some|an?\s+(?:half|hour|day|week|couple|few|little))\b/;
const ONCE_MORE = /^(?:call|text|e-?mail|message|phone|ring|try|ask|check|remind|contact|see|visit|meet|write|talk|speak)\s.*\S\s+again$/;
/** Nothing but how much, how many or how he wants it said: "Twice", "Just the Number", "Short Version". */
const NO_THING = /^(?:(?:just|only|the|a|an|and|but|with|no|short|quick|simple|full|exact|one|word|line|sentence|liner)\s+)*(?:number|numbers|answer|version|gist|summary|basics|details|total|count|twice|once|thrice|again|short|quick|fast|asap|both|all|none|neither|same|words?|sentences?|lines?|yes|no|nope|yep|maybe|okay|alright|sure|times?|reminders?|events?|tasks?|idea|clue|joke|kidding|curious|wondering|checking|asking|saying|sayin)$/;
/** An alarm of his, or the list itself, named inside something new: "Reminder Lock the Shed", "Meds Reminder Weekdays Only". */
const ITS_OWN_WORDS = /\b(?:reminders?|alarms?(?!\s+(?:company|guys?|man|people|system|code|panel|tech\w*|installer|service|monitoring)\b)|calendar|to-?dos?|inbox)\b/, FOR_SOMEBODY = /^(?:send|text|email|make|write|print|post|give|share|draft|set|check|buy|order|get|hang|update|sync|clean|clear|sort)\b/;
/** A number standing by itself is an hour, an amount or a count of something, and "12U", "5K", "Room 4", "Week 3" and "Buy 3 boxes" are not that. */
const LOOSE_NUMBER = /(?:^|\s)(?:\$\s?)?(?:\d+(?:[.:]\d+)?|\d+\s?(?:-|to|til|till)\s?\d+)(?=\s*(?:$|[,.;]|\s(?:at|on|for|to|til|till|until|now|not|and|with|pm|am|today|tonight|tomorrow|is|was|in)\b))/, COUNTED = /\b(?:room|rm|court|field|grade|week|day|game|group|team|age|unit|route|exit|level|phase|part|no|number|section|cage|lane|hole|chapter|round|class|version|highway|gate|door|suite|apt|apartment|step|season|period|set|quarter|q|size|channel|vol|volume|track|page|platform|pool|station|area|zone|bus|flight|top|class\s+of|spring|summer|fall|winter|by)\s+#?\d+|\b(?:table|reservation|reservations|party|group|room|dinner|lunch|brunch|tee\s+time|seats?|spots?|tickets?)\s+(?:for|of)\s+\d+|\b20\d\d\b|\b(?:the|that|his|her|their|my|our)\s+\$\s?\d/;
/** What he pays, lends or puts away is an order with its amount in it: "Pay the Ref $40", "Loan Marco 40", "Put 200 in Savings". */
const SUM_TO = /^(?:pay|repay|tip|loan|lend|venmo|zelle|cash\s?app|paypal|wire|deposit|transfer|withdraw|refund|invoice|bill|charge|quote|raise|split|sell|offer|donate|send|give|bring|take\s+out|put\s+\$?\d[\d,.]*\s+(?:in|into|toward|towards|on)|save|budget|collect|get|need|owe|bench|squat|deadlift|run|do|lift|press)\b/;
/** What he does with a thing he has, and never what a new one is called: "Cancel Dinner", "Give Eli an Extra Half Hour", "Flip Arjun and Jaylen". */
const DONE_TO_IT = /^(?:cancel|call\s+off|move|push|bump|slide|shift|kick|scoot|nudge|flip|swap|switch|extend|shorten|stretch|lengthen|turn\s+(?:off|on)|shut\s+off|take\s+off|knock|skip|scrap|kill|change|rename|undo|clear|remove|delete|erase|stop|pause|mute|snooze|silence|end|mark|check\s+off|cross|bring\s+forward|get\s+rid\s+of|take\s+back|ditch|nix|axe|lose|scratch|drop(?!\s+(?:off|by|in)\b)(?!.*\s(?:at|to|off|with|by)\s))\s|^give\s.*\b(?:extra|more|another|half|hours?|minutes|longer)\b/;
/** Two sentences are no name, and "Dr. Lee" is not two. */
const A_STOP = /(?<!\b(?:dr|mr|mrs|ms|st|jr|sr|ft|mt|vs|no|vol|ave|blvd|co|inc|ltd|[a-z]))[.!;](?=\s+\S)/;
/** What he says to the app about the thing, or a thing pointed at and not named: "... and Call It Practice Plan", "Throw on There Somewhere ...", "That Shoulder One at Night". */
const SAID_TO_IT = /(?:^|\s(?:and|n|&)\s+)(?:call|name|title|label)\s+(?:it|that|this)(?=\s|$)|^(?:throw|stick|put|pop|toss|slap|add|jot|write)\s+(?:(?:it|this|that)\s+)?(?:on|in|down)\s+(?:there|here)(?=\s|$)|^(?:that|this|those|these)\s+(?:\S+\s+){0,3}(?:ones?|things?)(?=\s|$)|\sso\s+(?:like|about|around|at|maybe)(?=\s|$)|\sfor\s+me\s+(?:and|to)\s/;
/** Somebody did something, which is news and never a thing to do: "Boyle Paid the Deposit", "Marcus Dropped Off the Balls". */
const THEY_DID = /^(?:(?:the|my|our)\s+)?[a-z][\w'-]*(?:\s+[\w'-]+)?\s+(?:paid|sent|brought|bought|fixed|finished|ordered|returned|dropped|handed|mailed|shipped|delivered|replied|answered|texted|emailed|quit|broke|agreed|promised|offered|sold|gave|wrote|told|said|forgot|cancell?ed|called)\s+(?:the|an?|my|our|his|her|their|me|us|him|them|off|up|back|out|that|for|on|to|\$?\d\S*)(?=\s|$)/;
/** What he did, with nobody named as the one who did it: "Called the Plumber", "Met Kim", "Took the Van In". With an hour and a day it was put on his calendar for the Friday to come (2 January
 *  2027). A word that is also part of a name needs the thing it was done to: "Left Field Practice" and "Sold Out Show" are names. A word that is the same before and after ("put the kids to bed at 8") is not here. */
const HE_DID_IT = /^(?:(?:just|already|finally|also)\s+)*(?:(?:bought|purchased|grabbed|ordered|called(?!\s+(?:meeting|strike)\b)|texted|e-?mailed|messaged|phoned|mailed|shipped|sent|told|asked|visited|brought|gave|dropped|returned|invited|hired|wrote|drove|flew|cooked|ate|slept|got|went|had|took|taught|coached|trained|watched|played|built(?!\s+to\b)|sold(?!\s+out\b)|met(?!\s+(?:gala|opera|museum|game)\b)|saw(?!\s+(?:mill|blades?|horses?|dust|palmetto)\b)|paid(?!\s+(?:time|leave|parking|internship|holiday)\b))(?=\s|$)|(?:picked\s+up|worked\s+out|woke\s+up|signed\s+up|talked\s+(?:to|with)|spoke\s+(?:to|with)|chatted\s+with|practiced|lifted|worked|woke|rested|swam|golfed|biked|hiked|ran|lost|won)(?=\s*$)|(?:picked\s+up|talked\s+(?:to|with)|spoke\s+(?:to|with)|chatted\s+with)\s+\S|(?:fixed|finished|cleaned|washed|signed|filed|printed|made|left|lost|won|found|ran|walked|painted|moved|packed|submitted|(?:turned|handed|filled)\s+(?:in|out))\s+(?:(?:up|off|out|in|over|down)\s+)?(?:the|my|our|his|her|their|all|both|it|them|him|me|us|an?|some|with|to|home|work|for|breakfast|lunch|dinner|coffee|\d+)(?=\s|$))/;
/** Where he will be or what he will be doing, which is no thing to tick off: "Working from Home", "Flying to Boston", "Staying with My Brother". "Bring the bats" and "ring the office" are orders. */
const WILL_BE_DOING = /^(?!(?:bring|ring|ping|string|sling|swing|sing|wring|fling|cling|sting|spring|wing|king|ding|zing|thing|nothing|anything|something|everything|morning|evening|training|meeting|wedding|parking|building|plumbing|painting|cleaning|batting|pitching|shipping|wiring|bedding|seating|heating|booking|billing|lighting|drawing|recording|mailing|stuffing|frosting|pudding|ceiling|railing|siding|flooring|roofing|fencing|netting|matting|packing|clothing|landing|filing|warning|briefing|listing|offering|dressing|housing|coating|lining|backing|casting|tubing|framing|paving|sewing|knitting|catering|hearing|outing|scouting|planning|budgeting|scheduling|editing|testing|writing|reading|spelling)\b)[a-z]{2,}ing\s+(?:from|to|at|in|on|with|for|the|my|our|his|her|a|an|about|off|out|over|home|late|early|up|down|around|by|near)\b/;
/** A sentence of somebody's inside what he is to do, with nothing leading into it: "Get Snacks and Dana Needs a Heads Up", "Pay Paula Rental Tent Goes Back Friday". "The shoes Theo wants" is what to buy. */
const RUNS_ON = /\S\s+(?:(?:is|are|was|were|isn't|aren't|wasn't)\s+\S|(?:needs|wants|has|gets|takes)\s+(?:an?|the|my|our|his|her|their|some|more|to\s+know|\d\S*)(?=\s|$)|(?:goes|comes|went|came)\s+(?:back|to|in|on|out|home|up|down|off|from|by)(?=\s|$))/;
const LED = /\b(?:if|that|what|when|where|how|who|whose|which|whether|why|because|cause|than|whatever|whichever|whoever|everything|everyone|anyone|anything|something|someone|before|after|until|till|while|once|since|as|so|unless)\b/;
const runsOn = (t: string): boolean => { const m = RUNS_ON.exec(t); return !!m && !LED.test(t.slice(0, m.index + 1)); };
const THE_THING = /\b(?:the|that|this|my)\s+(?:\S+\s+){0,4}thing(?=\s*(?:$|,))/, HIS_REASON = /,\s*(?:they|he|she|it|we)(?:'\w+)?\s+\S/;
/** The hours of it, left in what it is called: "Get a Cage Somewhere Else from 1 to 3". */
const ITS_HOURS = /\sfrom\s+\d{1,2}(?::\d\d)?\s*(?:to|til|till|until|-)\s*\d{1,2}(?::\d\d)?(?=\s|$)/;
/** Something he points at, inside a name: "Take It Off", "Reggie There at 4". In what he is to do, "it" may be the thing just named. */
const POINTS = /(?:^|\s)(?:it|that|them|those|these|there|this|him|her|he|she|they)(?=\s|$)/;

export interface NameOf { /** What his own things and people are called. Null: not looked up yet, so anything that turns on it is doubted for now. */ own?: readonly string[] | null; /** What kind of order it opens with, where it is one. */ verb: boolean }
const has = (own: readonly string[], words: readonly string[]): boolean => { const w = words.map(stem); return own.some((n) => { const is = wordsIn(n).map(stem); return w.length > 0 && w.every((x) => is.includes(x)); }); };
const touches = (own: readonly string[], words: readonly string[]): boolean => { const w = new Set(words.map(stem)); return own.some((n) => wordsIn(n).some((x) => x.length > 2 && w.has(stem(x)))); };
const SMALL = new Set("a an the my our your his her their this that and or of to in on at for with by from up off out it all some more about into".split(" "));

/** "Flip Kim and Marco", "cancel dinner with Tessa": what he wants done to something he has, whatever it could not be read as. */
export const doneToHis = (name: string, own: readonly string[]): boolean => { const t = flat(name); return DONE_TO_IT.test(t) && touches(own, wordsIn(t).filter((w) => !SMALL.has(w)).slice(1)); };

/** One trip, or one thing to do, with what is on it: "Buy Milk, Eggs and Bread", "Bring Cones, Water and a Rake". One verb, plain things, and an "and" before the last. */
const ONE_ERRAND = /^(?:buy|get|grab|pick\s+up|bring|pack|order|return|drop\s+off|need|find|print|wash|clean|load|unload)\s+\S[^,]*(?:,\s+[^,]+)+(?:,\s+|\s+)(?:and|&)\s+\S[^,]*$/;
/** Somebody needs something of him: "Marco Needs the Roster", "The Bank Needs a Call". What it is stands right after, and it is no order about anything ("Kim wants to move it"). */
const THEY_NEED = /^(?:(?:the|my|our)\s+)?(?!(?:it|that|this|he|she|they|who|what)\b)[a-z][\w'-]*(?:\s+[\w'-]+)?\s+(?:needs|wants)\s+(?!(?:to|me|us|you|it|that|this|him|her|them|help)\b)\S+(?:\s+\S+){0,4}$/;

/** What is wrong with the name of an event, a task or a reminder. `ring`: what a reminder says, which may be a sentence ("the rent is due"). */
/** "Remind me about it later" says when, and not what. It was kept with no hour, called It Later (2 January 2027). Where the thing is known he is asked for the hour (alsoDoes.ts). */
const LATER_ON = /\s(?:later(?:\s+(?:on|today|tonight))?|at\s+some\s+point|in\s+a\s+(?:bit|while))$/;
export function doubtName(name: string, kind: "event" | "task" | "ring", o: NameOf): Doubt | null {
  const t = flat(name), act = o.verb && kind !== "event", words = wordsIn(t).filter((w) => !SMALL.has(w));
  if (!t || NO_THING.test(t) || A_STOP.test(t) || SAID_TO_IT.test(t)) return "half";
  if (kind !== "ring" && !act && THEY_DID.test(t)) return "half";
  if (kind === "event" && HE_DID_IT.test(t)) return "half";
  if (kind === "ring" && LATER_ON.test(t)) return "half";
  if (kind === "task" && DO_FIRST.test(t)) return "half";
  // "Flying out the 15th, back the 18th": when he is home again, and "Back" was a task (2 January 2027).
  if (kind !== "ring" && /^(?:back|gone|away|leaving|returning)$/.test(t)) return "half";
  if (kind !== "ring" && TIME_ASIDE.test(t)) return "some";
  if (kind === "task" && act && ((!SPOKEN_TO.test(t) && runsOn(t)) || ITS_HOURS.test(t))) return "half";
  // "Take Back the Mountain View Thing, They Apologized": what is done to one he has, which he calls "the thing", or with the reason still on it.
  if (kind === "task" && DONE_TO_IT.test(t) && (THE_THING.test(t) || HIS_REASON.test(t))) return "half";
  if (HE_IN_IT.test(t) && !(act && (SPOKEN_TO.test(t) || LEADS_IN.test(t))) && !(kind === "ring" && !act)) return LEADS_IN.test(t) ? "some" : "half";
  if (!act && kind !== "ring" && SAID_OF.test(t)) return "half";
  // "Call the dentist again": once more is what there is to do.
  if (NOT_AN_END.test(t) && !(act && ONCE_MORE.test(t))) return act || kind === "ring" || /^be there$/.test(t) ? "some" : "half";
  // Several things in one name, each cut off by a comma, where one of them is said rather than named.
  const cut = t.split(/\s*[,;]\s*/).filter(Boolean);
  if (kind === "task" && ONE_ERRAND.test(t) && cut.every((c) => c.split(/\s+/).length < 8 && !LOOSE_NUMBER.test(c) && !SAID_OF.test(c) && !VERBS_IN.test(c) && !POINTS.test(c))) return null;
  if (cut.length > 1) { if (cut.length > 2 && cut.some((c) => LOOSE_NUMBER.test(c) || SAID_OF.test(c) || VERBS_IN.test(c) || /^(?:and\s+)?to\s/.test(c) || POINTS.test(c))) return "half"; if (kind === "event" && (wordsIn(cut[0]!).length < 2 || cut.some((c) => (LOOSE_NUMBER.test(c) && !COUNTED.test(c)) || VERBS_IN.test(c)))) return "half"; return "some"; }
  if (ITS_OWN_WORDS.test(t) && !(act && FOR_SOMEBODY.test(t)) && !/^(?:my\s+)?alarm$/.test(t)) return "some";
  // "My knee guy wants me doing these exercises": who said so, and what it is.
  if (kind === "ring" && /\s(?:wants|needs|told|has|had|got)\s+me\s/.test(t)) return "some";
  if (kind === "ring") return HE_IN_IT.test(t) || !act ? null : DONE_TO_IT.test(t) && (!o.own || touches(o.own, words)) && /^(?:cancel|move|push|bump|turn|stop|flip|swap|switch|change)/.test(t) ? "some" : null;
  if (LOOSE_NUMBER.test(t) && !COUNTED.test(t) && !(kind !== "event" && SUM_TO.test(t))) return "some";
  if (!act && VERBS_IN.test(t) && !(kind === "task" && THEY_NEED.test(t))) return "some";
  if (kind === "event" && (POINTS.test(t) || /^back\s+to\s/.test(t))) return "some";
  if (kind === "task" && wordsIn(t).length > 12) return "some";
  if (kind === "task" && !act && WILL_BE_DOING.test(t)) return "some";
  if (kind === "task" && DONE_TO_IT.test(t) && (!o.own || touches(o.own, words.slice(1)))) return "some";
  // "The Clinic", said on the way to something else, is the one he has.
  if (kind === "task" && !o.verb && /^(?:the|my|our)\s/.test(t) && words.length < 4 && (!o.own || has(o.own, words))) return "some";
  return null;
}
