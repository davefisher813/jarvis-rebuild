// ONE SENTENCE, SEVERAL THINGS (Dave, 26 December 2026, on his phone: "Tomorrow
// I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan
// Lem from 12:30 to 1:30." The app offered to save tasks instead. His words:
// "it's like if I asked you to do it why doesn't it feel like that?").
//
// A sentence is cut only where each side is a thing by itself: it has its own
// clock, or it is something to do. "Dinner with Kim and Marco at 7" is one
// dinner, "buy milk and eggs" is one errand, and "workout at 10:30 and a lesson
// at 12:30" is two. What he says once holds for what follows, the way he means
// it: the day, "remind me to", "lessons with". The next thing starts after the
// one before it, which is also what settles its AM or PM.
//
// Pure, and it decides nothing about what a part IS: the line reader does that
// (paste/deterministic.ts classifyLine, handed in), one part at a time, so a
// part reads exactly as it would said alone.

import { personLine } from "./personLine";
import type { CaptureContext, ParsedEntity } from "./deterministic";
import { EVENT_WORD, daysIn, matchRepeat, onlyWhen, readWhen, type WhenRead } from "./when";
import { normalizeSpoken } from "./spoken";
import { JOINED } from "./eventTitle";
import { readQuestion } from "../capture/intent";
import { addDays, fmtTime } from "../schedule/calendar";

type Classify = (line: string, today: string, ctx?: CaptureContext) => ParsedEntity;
/** One part in his own words, and the words that joined it to the one before. `whole`: a line of his list, which shares no word with its neighbours. */
export interface Said { text: string; seam: string; whole?: true }

/** What he said may not happen, or is one of two things: never cut into sure ones. */
const OPEN = /\b(?:if|unless|except|instead of|rather than|but not|maybe|either|or|whether|do not)\b|\bdon'?t\b(?!\s+(?:let me\s+)?forget\b)/i;
/** "Remind me Friday to see if she paid": what he will look at then, and nothing hangs on it (2 January 2027: the invoice and the reminder were one task, due Friday). */
const FIND_OUT = /(\bremind\s+me\b[^,;]*?\bto\s+(?:see|check|ask|find\s+out))\s+(?:if|whether)\b/gi;
const WHEN_WORD = /^\s+(?:sun|mon|tue|wed|thu|fri|sat|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|today|tonight|tomorrow|eastern|central|pacific|est?\b|edt\b)/i;
/** "p.m." is not the end of a sentence unless a new one starts behind it. */
const plainMeridiem = (line: string): string => line.replace(/\b([ap])\.\s?m\b\.?/gi, (all, a: string, at: number, whole: string) => {
  const rest = whole.slice(at + all.length);
  return a.toLowerCase() + "m" + (/^\s+[A-Z]/.test(rest) && !WHEN_WORD.test(rest) ? "." : "");
});
/** The seams. A full stop ends a thing, but not in "Dr."; "between 5 and 7" is one stretch. */
const SEAM = new RegExp([
  "(?<=\\?)\\s+(?=\\S)",
  "(?<!\\b(?:mr|mrs|ms|dr|st|jr|sr|vs|no|[a-z]))[.!]+\\s+(?=\\S)",
  "\\s*;\\s*",
  "(?:\\s*,)?\\s*\\b(?:and\\s+)?(?:right after(?:\\s+that)?|straight after(?:\\s+that)?|immediately after(?:\\s+that)?|after that|followed by)\\b,?\\s+",
  "(?:\\s*,)?\\s*\\b(?:and\\s+)?before that\\b,?\\s+",
  "(?:\\s*,)?\\s*\\band\\s+(?:then|also|later(?:\\s+on)?|finally)\\b,?\\s+",
  "(?:\\s*,)?\\s*\\b(?:then|also|plus|as well as)\\b,?\\s+",
  "(?:\\s*,)?\\s*(?<!\\bbetween\\s+[\\d:apm ]{1,8})\\band\\b\\s+",
  "\\s*,\\s+",
  "\\s+&\\s+",
].join("|"), "gi");
/** "We're dropping the 9U team for good", "I've decided we're not doing Fridays", "from now on it's 45": something settled, said whole. */
const SETTLED = /^(?:(?:ok|okay|so|alright|yeah|well)[,\s]+)*(?:(?:i|we)(?:['\u2019]ve|\s+have)?\s+(?:just\s+|finally\s+)?decided\s+(?!(?:if|when|what|how|where|who|whether)\b)\S+\s+\S|(?:we|i)(?:['\u2019](?:re|m)|\s+are|\s+am)\s+(?:not\s+\w+ing|no\s+longer\s+\w+ing|dropping|cutting|quitting|ending|scrapping|closing|getting\s+rid\s+of|done\s+with|sticking\s+with|switching|moving\s+to|raising|lowering|capping)\s+\S.*\s(?:for\s+good|from\s+now\s+on|going\s+forward|permanently|any\s?more)\s*[.!]*$|from\s+now\s+on\s+\S+\s+\S)/i;
/** The words that say this one starts when the last one ends. */
const NEXT_UP = /\b(?:right|straight|immediately) after\b|\bafter that\b|\bfollowed by\b/i;

const TO_DO = /^(?:call|email|text|send|pay|buy|book|schedule|renew|cancel|fix|finish|check|review|pick up|drop off|order|sign|submit|follow up|confirm|complete|return|clean|wash|mow|water|feed|walk|pack|print|mail|ship|replace|install|grab|get|bring|take|cook|register|ask|tell|forward|message|set|write|make|move|find|look|talk|meet|go|stop by|give|update|post|read|watch|build|plan|prep|prepare|draft|remind|reply|respond|invite|charge|refill|cut|paint|organize|sort|file|scan|upload|download|swap|tidy|vacuum|fold|put|start|open|close|lock|shovel|rake|wrap|bake|study|stretch)\b/i;
const WANTS = /^(?:i|we)\s+(?:need|have|got|want|should|must|gotta|ought)\s+(?:to\s+)?(?=\S)|^(?:need|have|got|want)\s+to\s+(?=\S)|^don'?t\s+(?:let\s+me\s+)?forget\s+(?:to\s+)?(?=\S)|^remember\s+to\s+(?=\S)|^to-?do\s*[:-]\s*/i;
const REMIND = /^(?:please\s+)?remind me\b/i;
/** "Call Josh and ask about the field", "pick up the form and sign it": the second half needs the first to mean anything. */
const LEANS = /^(?:ask|tell|say|see|let|find out|make sure|check (?:if|whether|on)|confirm)\b|\b(?:him|her|them|it|there)\b/i;
/** What he tells the app to do about something he has, or to keep: as much a thing by itself as something to do. */
const CHANGES = /^(?:please\s+|can you\s+|could you\s+)*(?:add|put|mark|delete|remove|erase|clear|reschedule|push|bump|change|rename|note|log|remember|snooze|pause|resume|skip|track|save|jot|undo|create)\b\s*:?\s+\S/i;
/** "Tomorrow morning, call Kim": the day said first is not what he is doing. */
const DAY_FIRST = /^(?:(?:on|this|next|by)\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\s+(?:morning|afternoon|evening|night))?\s*,?\s+/i;
/** "Tell her practice is at 5": what the call before it is for, clock and all. */
const LEANS_ON = /^(?:ask|tell|text|email|message|let|give|send|bring|take|show|remind)\s+(?:him|her|them|it)\b/i;
/** A message holds what is said after it, unless what is said is plainly another order of his. */
const MESSAGE = /^(?:please\s+)?(?:text|tell|email|message|let|ask|write|say|ping)\b/i, ORDER = /^(?:please\s+)?(?:remind me|add|put|cancel|delete|move|reschedule|mark|text|email|call|tell|schedule|book|note|log|pay|buy|remember)\b/i;
const LET_KNOW = /^(?:please\s+)?let\s+\S+(?:\s+\S+)?\s+know\s+(?!(?:when|if|what|how|who)\b)\S/i;
/** "Text Kim the game is at 7 and add it to my calendar": what goes on the calendar is what the message says. */
const PUT_IT = /^(?:add|put|save|stick)\s+(?:it|that|this)\s+(?:to|on|in|into)\s+(?:my|the)\s+(?:calendar|schedule)$/i;
const TOLD_TO = /^(?:please\s+)?(?:text|tell|email|message|msg|let|write|ping)\s+(?:(?:my|the)\s+\S+|[A-Z][\w'\u2019.-]*(?:\s+[A-Z][\w'\u2019.-]*)?|\S+)\s+(?:know\s+)?(?:that\s+)?(?=\S)/;
/** "Add milk to my list and the dentist Friday at 9 to my calendar": the add was said once, and each says where it goes. */
const ADDS = /^(?:(?:please|can you|could you|and|also)\s+)*(?:add|put|stick|throw)\b/i, LANDS = /\s(?:to|on|onto|in|into)\s+(?:my|the|our)\s+(?:(?:[a-z][\w'\u2019-]*\s+){0,3}list|calendar|schedule|tasks|inbox)[.!]*$/i;
/** The end of a sentence, or a word that starts another. */
const FRESH = /[.!?;]|^\s+$|\b(?:then|also|plus|after that|finally|later)\b/i;
/** News about how something went. In a line that holds something to do, it is why he is saying it. */
export const NEWS = /\b(?:went|was|were|ran|got|ended|started|is over|finished|took|came|ate|lost|won|tied|beat)\b/i;
/** "Practice is moved to 6", "dinner got cancelled": what he tells about his calendar changes it, clock or no clock. */
const IS_MOVED = /^(?:the\s+|my\s+|our\s+)?\S.*?(?:\s(?:is|are|was|were|got|has\s+been|have\s+been)|['\u2019]s)\s+(?:(?:now|just|been)\s+)*(?:moved|pushed|bumped|cancell?ed|called\s+off|rescheduled|delayed|postponed|rained\s+out)\b/i;
/** "I bought the milk", "sent the invoice", "the report's done": what he did is said, and what follows it is a thing by itself. With nobody named as the
 *  one who did it, the word has to be one that is only ever said of something done: "baked ziti" and "fixed gear bike" are things to buy. */
const SURELY_DID = "bought|grabbed|deposited|forwarded|transferred|applied|attended|joined|voted|donated|withdrew|sent|paid|called|texted|emailed|e-mailed|messaged|mailed|shipped|ordered|booked|got|took|did|brought|wrote|gave|sold|met|went|finished|completed|submitted|returned|renewed|cancell?ed|scheduled|talked|spoke|told|asked|replied|answered|visited|confirmed|dropped\\s+off|picked\\s+up|turned\\s+in|signed\\s+up|followed\\s+up|filled\\s+out|mowed|walked";
const DID_TO = "signed|filed|printed|scanned|uploaded|downloaded|posted|cleaned|fixed|repaired|replaced|installed|washed|watered|folded|packed|unpacked|charged|refilled|filled|updated|reviewed|checked|invited|dropped|picked|wrapped|cooked|baked|painted|organized|sorted|moved|trimmed|vacuumed|swept|dusted|made|built|found|fed|ran|left|hung|taught|coached|trained|registered|paid\\s+off";
/** "Skipped my meds", "missed the bus": any such word, with the thing it was done to. "Feed the dog", "shred the papers" and "weed the garden" are to do (2 January 2027). */
const ANY_DID = "(?!(?:shred|embed|imbed|shed|wed|sled|bed|red|hundred|sacred|wicked|naked|hatred|fred|jared|alfred|wilfred|winifred|manfred|ahmed|mohamm?ed|muhammed|khaled)\\b)[a-z]+[^e\\W\\d_]ed|forgot|broke|lost|tore|burnt|spilt";
export const HE_DID = new RegExp(`^(?:(?:i|we)(?:['\\u2019]ve|\\s+have)?\\s+(?:(?:just|already|finally|also)\\s+)*(?:\\w+[^e\\W]ed|${SURELY_DID}|${DID_TO}|saw|had|ate|won|lost|cut|put|set|read)\\b|(?:(?:just|already|finally|also)\\s+)*(?:${SURELY_DID})\\s+\\S|(?:(?:just|already|finally|also)\\s+)*(?:had\\s+(?:an?\\s+|some\\s+)?(?:\\w+\\s+)?(?:breakfast|brunch|lunch|dinner|coffee|drinks|meeting|call|practice|game|session|lesson|appointment|talk|chat)|(?:saw|ate\\s+with|played|watched)\\s+(?:[a-z]\\S*\\s+)?\\S+)\\b|(?:(?:just|already|finally|also)\\s+)*(?:${DID_TO}|${ANY_DID})\\s+(?:(?:up|off|out|in|over|down)\\s+)?(?:the|my|our|his|her|their|all|both|it|them|him|a|an)\\b)|(?:\\s(?:is|are)|['\\u2019]s)\\s+(?:(?:all|now|already|finally)\\s+)*(?:done|finished|completed?)[.!]*$`, "i");
/** "Kim called, I need to text her the address": what somebody else did is said, and what he makes of it is a thing by itself. */
const THEY_DID = /^(?:[A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?|(?:my|the|our|his|her)\s+[\w'\u2019-]+(?:\s+[\w'\u2019-]+)?)\s+(?:(?:just|already|finally|also)\s+)*(?:called|texted|emailed|e-mailed|messaged|said|asked|told\s+(?:me|us)|replied|answered|wrote\s+back|(?:got|called)\s+back|(?:came|stopped|dropped|swung)\s+(?:by|in|over)|dropped\s+off|paid|sent|agreed|confirmed|quit|left|is\s+(?:here|back|sick|in\s+town))\b/, THEY_SAID = /^(?:said|says|asked|asks|wants|wanted|told|needs|needed|is|was|has|had|will|can)\b/i;
/** Exactly that, with nothing he could want kept: "Kim called", "the plumber came by". */
export const THEIR_NEWS = (text: string): boolean => { const m = THEY_DID.exec(text.trim()); return !!m && /^(?:\s+(?:me|us|him|her|them|back|today|earlier|just\s+now|this\s+(?:morning|afternoon)|yesterday|again))*[.!]*$/i.test(text.trim().slice(m[0].length)); };
/** "Kim called and wants the roster": who wants it was said first. */
const WANTS_THAT = /^(?:wants|needs|owes)\s+(?:the|an?|his|her|their|my|our|me|us|some|more|new|\$?\d)\b/i;
/** "He needs the roster by Friday": what somebody wants of him, and when. */
const THEY_NEED = /^(?:he|she|they|(?:my|the|our)\s+\S+|[A-Z][\w'\u2019-]*)\s+(?:(?:still|also|really)\s+)*(?:needs?|wants?|owes?)\s+\S/i;
/** "Show me tomorrow": asked, with no question in it. */
const SHOW_ME = /^(?:please\s+)?(?:show|read)\s+me\s+(?!how\b)\S/i;
/** "Whats Thursday look like" is a question by itself, wherever in the sentence it stands. */
const asksIt = (raw: string): boolean => SHOW_ME.test(bare(raw)) || readQuestion(bare(raw).replace(/\?+$/, "").replace(/^(what|when|where|who|how)s\b/i, "$1's"));
const NAME = /^[A-Za-z][\w'\u2019.-]*(?:\s+[A-Za-z][\w'\u2019.-]*){0,2}$/;
/** The part of a first thing that its neighbours share: "lessons with", "remind me to call". */
const SHARED = /^(.*?\b(?:with|for|call|text|email|message|see|train|pick up|drop off)\s+)([A-Za-z][\w'\u2019.-]*(?:\s+[A-Z][\w'\u2019.-]*)*)$/i;
const PLURAL_HEAD = /\b(lesson|session|meeting|call|workout|practice|game|class|appointment|training)e?s\b/i;
/** "Add a note to the plumber task: ask about the leak" is one thing done to one record, not a list with a heading. */
const ON_RECORD = /^(?:(?:please|can you|could you)\s+)*(?:add|put|leave|make|write)\s+(?:a\s+|another\s+)?(?:quick\s+)?(?:note|step|comment|detail|line)s?\s+(?:to|on|for|in|about)\b/i;
const LIST_HEAD = /\b(?:to-?dos?|tasks?|things?|list|reminders?|errands|schedule|plan|calendar)\b/i;

const bare = (s: string) => s.replace(JOINED, "").trim();
const lowerOf = (s: string) => normalizeSpoken(bare(s)).toLowerCase();
const clockWords = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };

/** A line that comes round again, or that he wants to be reminded of. */
const AGAIN = /\b(?:remind me|every|each|daily|nightly|twice|\d\s*(?:x|times)\s+a\s+day)\b/i;
const CLOCK_END = /(?:\b(?:at|@)\s*\d{1,2}(?::[0-5]\d)?|\d\s*(?:am|pm)|\d:[0-5]\d|\b(?:noon|midnight)|\b(?:mornings?|afternoons?|evenings?|nights?)|\b\d{1,2}(?:st|nd|rd|th))\s*$/i;
/** "Every Monday and Thursday": the days of one thing. It was cut there, and saved as one on Mondays and another on both. */
const A_DAY = "(?:mon|tues|wednes|thurs|fri|satur|sun)days?";
const DAY_END = new RegExp(`\\b${A_DAY}\\s*$`, "i");
const DAY_NEXT = new RegExp(`^(?:every\\s+|on\\s+)?${A_DAY}\\b(?!\\s+(?:at\\s+)?\\d)`, "i");
const CLOCK_NEXT = /^(?:at\s+|the\s+|every\s+|each\s+|in the\s+)?(?:\d{1,2}(?::[0-5]\d)?\s*(?:am|pm)?|noon|midnight|(?:morning|afternoon|evening|night)s?|\d{1,2}(?:st|nd|rd|th))\s*(?:$|[,.;!?&]|(?:and|to|of|every|each|for|on|daily|today|tonight|tomorrow|this|next|starting|until)\b)/i;

function cutAtSeams(line: string): Said[] {
  const out: Said[] = [];
  let from = 0, seam = "";
  for (const m of line.matchAll(SEAM)) {
    const before = line.slice(from, m.index), after = line.slice(m.index! + m[0].length);
    if (!before.trim() || !after.trim()) continue;
    // "5 and 6 year olds", "2 and a half": two numbers that count one thing.
    // "Take my meds at 8am and 8pm every day", "twice, every morning and every night": one thing, and the clocks or the days it comes round on.
    if (AGAIN.test(line) && ((CLOCK_END.test(before) && CLOCK_NEXT.test(after)) || (DAY_END.test(before) && DAY_NEXT.test(after)))) continue;
    if (/\d\s*$/.test(before) && /^(?:\d+\s+(?!am\b|pm\b|today\b|tonight\b|tomorrow\b|on\b|(?:sun|mon|tue|wed|thu|fri|sat))[a-z]|a\s+(?:half|quarter)\b)/i.test(after)) continue;
    out.push({ text: before, seam });
    seam = m[0]; from = m.index! + m[0].length;
  }
  out.push({ text: line.slice(from), seam });
  return out;
}

/** "$45 on groceries" right after "spent $20 on gas". */
const PAID = /\b(?:paid|spent)\b/i, AMOUNT_FIRST = /^\$?\s?\d[\d,]*(?:\.\d{1,2})?\s+(?:on|for|at|to)\s+\S/;
/** "Kim 60", right after "paid Marco 40", and "tape for 12", right after "bought cones for 30": another of the same (2 January 2027). "Paid Marco 40 and Kim 60" was "Got it", and
 *  the cones and the tape were one purchase called Cones for 30 and Tape, for $12. */
const PAID_THEM = /\b(paid|venmoed|zelled|tipped|cashapped|paypaled)\s+(?!(?:for|off|on|in|up|back|it|that|this|them)\b)[A-Za-z][\w'\u2019-]*(?:\s+[A-Za-z][\w'\u2019-]*){0,2}\s+\$?\s?\d[\d,]*(?:\.\d{1,2})?\b/i, THEM_TOO = /^(?!(?:for|on|at|to|in|by|from)\b)[A-Za-z][\w'\u2019-]*(?:\s+[A-Za-z][\w'\u2019-]*){0,2}\s+\$?\s?\d[\d,]*(?:\.\d{1,2})?(?:\s+(?:dollars|bucks))?(?:\s+(?:for|on|yesterday|today|last|this|the|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b.*)?$/i;
const BOUGHT_FOR = /\b(bought|purchased|grabbed|got|picked\s+up|ordered)\s+\S.*?\s+for\s+\$?\s?\d[\d,]*(?:\.\d{1,2})?\b/i, FOR_TOO = /^(?!(?:for|on|at|to)\b)[A-Za-z][\w'\u2019-]*(?:\s+[A-Za-z][\w'\u2019-]*){0,3}\s+for\s+\$?\s?\d[\d,]*(?:\.\d{1,2})?(?:\s+(?:dollars|bucks))?(?:\s+(?:at|from|on|yesterday|today|last|this|the|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b.*)?$/i;
/** What he did with the money, said once for all of them. Null: this piece is not one more of them. */
const spentToo = (first: string, text: string): string | null => { const t = text.trim(), p = PAID_THEM.exec(first), b = p ? null : BOUGHT_FOR.exec(first); return p && THEM_TOO.test(t) ? p[1]! : b && FOR_TOO.test(t) ? b[1]! : null; };
/** "Gas was 41, lunch was 12": what he bought and what it came to, each a purchase of its own. */
const CAME_TO_SO_MUCH = /^(?:my\s+|the\s+)?(?:gas|groceries|lunch|dinner|breakfast|coffee|food|parking|tolls?|uber|lyft|cab|taxi|snacks?|drinks?|pizza|takeout|tickets?|haircut|baseballs|gear|equipment|cleats|uniforms?|supplies|dry\s+cleaning|car\s+wash|oil\s+change|medicine)\s+(?:was|were|ran(?:\s+me)?|cost(?:\s+me)?|came\s+(?:out\s+)?to)\s+(?:about\s+|like\s+)?\$?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:dollars|bucks))?(?:\s+(?:today|yesterday|tonight))?[.!]*$/;
/** Whether these words are a thing by themselves, with `before` the thing said ahead of them and `seam` what joined the two. */
/** "Note: the printer closes at 6 on weekdays and noon on Saturdays" is one note, and half of it was kept with "Noon on Saturdays" on his calendar (2 January 2027). What
 *  he orders after it is its own: "note: the code is 4417 and remind me to change it Friday". */
const A_NOTE = /^(?:(?:please|ok|okay|also|and|oh)[,\s]+)*(?:(?:quick\s+|new\s+)?(?:note|idea|memo|thought|fyi)\s*:|(?:make\s+a\s+|take\s+a\s+)?note\s+(?:that|to\s+self)\b|(?:write|jot)\s+(?:this|that)\s+down\b)/i;
const HE_ORDERS = /^(?:i|we)\s+(?:(?:really|also|still|just)\s+)*(?:need|have|want|gotta|got|should|must)\b/i;
/** "Noon on Saturdays", "9 on weekends": the other hours of what was said before it. Nothing is called that. */
const OTHER_DAYS = /\b((?:sun|mon|tues|wednes|thurs|fri|satur)day)s\b|\bweek(?:days|ends)\b/gi;
function stands(raw: string, today: string, before: string | undefined, seam = "", sums = false): boolean {
  const text = bare(raw), lower = lowerOf(raw);
  if (!text) return false;
  if (before !== undefined && asksIt(raw)) return true;
  if (onlyWhen(lower, today)) return before !== undefined;
  if (before !== undefined && lower.replace(OTHER_DAYS, "$1") !== lower && onlyWhen(lower.replace(OTHER_DAYS, (_all, d?: string) => d ?? "saturday"), today)) return false;
  const w = readWhen(lower, today), lead = lower.replace(DAY_FIRST, "").replace(WANTS, "").replace(/^(pick|drop|turn|send|give|take|bring|hand)\s+(it|them|him|her|that|those|these)\s+(up|off|in|back|out|over)\b/, "$1 $3 $2");
  // "Spent 62 at the hardware store and Tony's paying me back half": the other half is Tony's, and it was all one name (2 January 2027).
  if (REMIND.test(text) || LET_KNOW.test(text) || SETTLED.test(text) || /^[a-z][\w'\u2019-]*(?:\s+is)?\s+paying\s+(?:me|us)\b/i.test(text)) return true;
  // "Kim's number is 555-201-9999": a detail for somebody's card is a whole thing said.
  if (personLine(raw.trim())) return true;
  const does = (TO_DO.test(lead) || CHANGES.test(lead)) && /^\S+(?:\s+(?:up|off|out|by|to))?\s+\S/.test(lead) && !/^\S+\s+(?:it|that|this|them)$/.test(lead);
  if (before !== undefined && does && ((!w.time && LEANS.test(lead)) || LEANS_ON.test(lead))) return false;
  if (w.time || does || (IS_MOVED.test(text) && !/^(?:i|we|he|she|they|it|that|this)\b/i.test(text))) return true;
  if (/\$\s?\d|\b(?:paid|spent)\s+\d/.test(lower) || (before !== undefined && (PAID.test(before) || AMOUNT_FIRST.test(lowerOf(before))) && AMOUNT_FIRST.test(lower))) return true;
  if (CAME_TO_SO_MUCH.test(lower) || (sums && before !== undefined && (!!spentToo(before, text) || (THEM_TOO.test(before.trim()) && THEM_TOO.test(text)) || (FOR_TOO.test(before.trim()) && FOR_TOO.test(text))))) return true;
  // "I'm waiting on Marco for the forms and I'm waiting on Kim for a key".
  if (/^(?:i|we)(?:'m|'re|\s+am|\s+are)\s+(?:still\s+|also\s+)?waiting\s+(?:on|for)\s+\S/.test(lower)) return true;
  if (NEXT_UP.test(seam) && EVENT_WORD.test(lower)) return true;
  // "Picture day is Friday", "the kids' practice is Tuesday": a thing and its day, said whole.
  const isOn = /^(?!(?:i|we|he|she|they|it|that|this|there|what|who|today|tomorrow)\b)(.{3,50}?)(?:['\u2019]s|\s+(?:is|are|starts|begins|ends|falls))\s+(?:on\s+)?(\S.*)$/.exec(lower);
  if (isOn && w.day && onlyWhen(isOn[2]!, today) && (EVENT_WORD.test(isOn[1]!) || /\b(?:day|night|birthday|deadline|exam|test|recital|wedding|show|trip|tryouts?)$/.test(isOn[1]!))) return true;
  if (before !== undefined && WANTS_THAT.test(text) && THEY_DID.test(before)) return true;
  if (before !== undefined && THEY_NEED.test(text) && (HE_DID.test(before) || THEY_DID.test(before))) return true;
  if (before !== undefined && ADDS.test(before) && LANDS.test(before) && LANDS.test(text)) return true;
  // "I have practice", "a game tomorrow": a thing he goes to, said as one. No clock on it is the reader's question, not this one's.
  return EVENT_WORD.test(lower) && (/^(?:i|we)\b|^there\b/.test(lower) || (/^(?:an?|the|my|our)\s/.test(lower) && !!(w.day || w.repeat)));
}

/** "And add buy cones", behind a question about his own things: only ever said to the app. "What do I need to add and put away" asks one thing. */
const ORDERS = /^(?:please\s+)?(?:add|put|save|log|note|jot|mark|cancel|delete|schedule)\b(?!\s+(?:it|that|this|them|those|her|him)\b)\s*:?\s+\S/i, CAN_I = /^(?:how|why|should|can|could|would|did|have\s+i|may)\b|\b(?:(?:do|should|can|could|must|did)\s+i\s+(?:need|have|want|got)?\s*to|(?:should|can|could|must|did)\s+i)\b/i;
/** A question and something else in one breath: "what's tomorrow look like? Remind me to call Kim", "who am I waiting on and what's due today".
 *  A verb that only follows a question is the question's ("what do I need to buy and pick up"), so an order has to say it is one. */
function withQuestions(line: string, today: string): Said[] | null {
  const parts: Said[] = [];
  for (const p of cutAtSeams(plainMeridiem(line.trim()))) {
    const last = parts[parts.length - 1], order = REMIND.test(bare(p.text)) || (FRESH.test(p.seam) && stands(p.text, today, undefined)) || (!!last && ORDERS.test(bare(p.text)) && !CAN_I.test(bare(parts[0]!.text)) && asksIt(last.text));
    if (!last || asksIt(p.text) || order) parts.push({ ...p }); else last.text += p.seam + p.text;
  }
  return parts.length > 1 && parts.length <= 8 && parts.some((p) => asksIt(p.text)) ? parts.map((p) => ({ ...p, text: p.text.trim() })) : null;
}

/** "Email Kim about the camp" says who and what about, and no words to send: it is an errand, and what follows it is the next one. */
/** "Email Kim" with nothing said yet, and what can follow it as part of the message. "Email Kim, and pick up the uniforms" is two jobs. */
const BARE_MESSAGE = /^(?:(?:i|we)\s+(?:need|have|want)\s+to\s+)?(?:please\s+)?(?:text|email|e-mail|message|msg|ping|write)\s+\S+(?:\s+[A-Z]\S*)?$/i, IN_MESSAGE = /^(?:tell|ask|say|let|see|find\s+out|give|check|confirm|remind|send|wish|thank|invite|make\s+sure|have\s+(?:him|her|them))\b/i;
/** "Let Marco know I got his message and I'll call him tomorrow": the second half is said to Marco as well. */
const TO_THEM = /^(?:i|we)(?:['\u2019]ll|['\u2019]m|\s+will|\s+can|\s+am)\b.*\b(?:him|her|them)\b/i;
const ABOUT_ONLY = /^(?:text|email|e-mail|message|msg|ping|write)\s+\S+(?:\s+[A-Z]\S*)?\s+(?:about|re|regarding)\b/i;
/** "All due Friday", "everything by tomorrow", "for Monday": the day of a whole list, said once at its end. */
const ALL_BY = /^(?:(?:they|these|those|it)(?:'re|'s| are| is| all)?\s+)?(?:(?:all|both|each|everything)(?:\s+of\s+(?:them|it|those|these|that))?\s+)?(?:(?:is|are)\s+)?(?:(?:needs?|has|have)\s+to\s+be\s+done\s+)?(?:due\s+)?(?:by|for|on|before)?\s*(?=\S)/i;
/** What only makes sense hanging on the words before it, so it is never a line of his list. */
const HANGS = /^(?:who|which|that|because|since|so|but|if|when|while|though|with|for|to|from|at|in|on|or|not|including|like|such|as|then|where|he|she|they|it|we|you|is|are|was|were)\b/i;
/**
 * A LIST HE SAID OUT LOUD: "I need to finish modules, meet with all the trainers, create a game plan for pickleball, the front desk process,
 * the workout app, and a closing leads game plan, all due this Friday" is a line for each (Dave, 26 December 2026: he said seven tasks and
 * three cards came up). Two or more things to do say it is a list, and what follows them with no verb is on it too. With one verb it is one
 * errand ("buy milk, eggs and bread"), and what a thing to do is about stays with it ("text Josh about the bus, the hotel and the food").
 */
function toldList(text: string, today: string): Said[] | null {
  const pieces = text.split(/\s*,\s+(?:and\s+)?/).map((t) => t.trim()).filter(Boolean);
  if (pieces.length < 4) return null;
  const end = pieces[pieces.length - 1]!.replace(ALL_BY, ""), day = daysIn(lowerOf(end), today, true)[0];
  const tail = day && onlyWhen(lowerOf(end), today) ? pieces.pop()! && end : "";
  const does = pieces.map((p) => TO_DO.test(lowerOf(p).replace(DAY_FIRST, "").replace(WANTS, "").replace(/^remind me to\s+/, "")));
  const first = does.indexOf(false), names = pieces.filter((_, i) => !does[i]);
  if (first < 2 || names.length < 2) return null;
  const before = pieces[first - 1]!, article = /^(?:the|my|our)\s/i;
  if (/\babout\s+\S[^,]*$/i.test(before)) return null;
  if (names.length < 3 && article.test(names[0]!) && /^\S+(?:\s+(?:up|off|out))?\s+(?:the|my|our)\s/i.test(before.replace(WANTS, ""))) return null;
  const fits = (p: string) => /^\S+\s+\S/.test(p) && p.split(/\s+/).length <= 8 && !HANGS.test(p) && !NEWS.test(p) && !/[.!?;:]\s/.test(p) && !asksIt(p);
  if (!names.every(fits)) return null;
  return pieces.map((p, i) => ({ text: does[i] ? p : p.replace(/^(?:the|an?)\s+(?=\S)/i, ""), seam: i ? ", " : `${tail || "to do"}: `, whole: true }));
}

/** "Did her recital make it on here? What time?": the second asks about the first, and is no question by itself. */
const ASKS_MORE = /^[^?]*\?\s*(?:(?:and|so|also|like)[,\s]+)?(?:(?:at\s+)?what\s+(?:time|day|date)|when|where|how\s+(?:long|much|many|far)|who(?:\s+with)?|which\s+(?:day|one))(?:\s+(?:is|was)\s+(?:it|that)(?:\s+(?:at|again))?)?\s*[?.!]*$/i;
/** Where one line is cut, each part in his own words. Null when it is one thing, one question, or something that may not happen. */
/** "Practice Mondays at 6 and Wednesdays at 7", "yoga at 9 on weekends and 6 on weekdays", "remind me to stretch Mondays at 7 and Fridays at 8": one name, and every day
 *  of it has an hour of its own. It was one event called "Practice Wednesdays at 7" (2 January 2027). What moves or calls off one he has is not that. */
const ITS_DAY = "(?:(?:every|each|on)\\s+)*(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days?|weekdays|weekends)", ITS_DAYS = `${ITS_DAY}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+(?:and|&)\\s+|\\s+)${ITS_DAY})*`;
const ITS_TIME = "(?:(?:at|from|around)\\s+)?(?:noon|midnight|\\d{1,2}(?::\\d{2})?(?:\\s*[ap]\\.?m\\b\\.?)?(?:\\s*(?:-|\u2013|to|until|till)\\s*(?:noon|midnight|\\d{1,2}(?::\\d{2})?(?:\\s*[ap]\\.?m\\b\\.?)?))?)";
const DAY_AND_TIME = `(?:${ITS_DAYS}\\s+${ITS_TIME}(?![\\w:])|${ITS_TIME}\\s+${ITS_DAYS}\\b)`, AND_ANOTHER = "(?:\\s*[,;]\\s*(?:and\\s+)?|\\s+(?:and|&|then)\\s+)";
const BY_ITS_DAY = new RegExp(`^(\\S.*?)[\\s,:]+(${DAY_AND_TIME}(?:${AND_ANOTHER}${DAY_AND_TIME})+)(?:\\s+((?:every|each)\\s+week|weekly|(?:until|till|through|starting|beginning)\\s+\\S.*?|(?:at|in)\\s+(?:the\\s+)?[a-z][\\w'\u2019 ]*?))?[.!]*$`, "i");
const AGAIN_AND_AGAIN = /\b(?:sun|mon|tues|wednes|thurs|fri|satur)days\b|\bweek(?:days|ends)\b|\b(?:every|each|weekly)\b/i, MOVES_ONE = /^(?:(?:please|can\s+you|could\s+you|just|ok|okay|so|and|also)[,\s]+)*(?:move|push|bump|change|switch|shift|reschedule|cancel|delete|remove|skip|swap|rename|drop|text|tell|e-?mail|message|msg|let|ask|write|say|ping|send|draft|reply|post|invite|remember|know|note|idea|memo|fyi)\b|^\S+(?:\s+\S+)?\s+(?:told|said|says|asked|thinks?|thought|heard|wondered)\b/i;
const WEEKDAY = /\b(?:sun|mon|tues|wednes|thurs|fri|satur)day\b/gi;
/** The days it is on, each with its hour, and what is said of all of them. Null: nothing in the line is that. */
function ownHours(line: string): { name: string; whens: string[]; tail: string; weekly: (w: string) => boolean } | null {
  const m = BY_ITS_DAY.exec(line.trim());
  if (!m || !/[a-z]{3}/i.test(m[1]!) || AGAIN_AND_AGAIN.test(m[1]!)) return null;
  const whens = [...m[2]!.matchAll(new RegExp(DAY_AND_TIME, "gi"))].map((w) => w[0].trim()), tail = m[3] ? ` ${m[3]}` : "";
  // Every one of them comes round again, or it is two days he is at the same thing, which has a reader of its own. "Monday Wednesday Friday at 6 and
  // Saturdays at 9": several days at one hour, beside one that says it is every week.
  const weekly = (w: string) => AGAIN_AND_AGAIN.test(w) || AGAIN_AND_AGAIN.test(tail), spread = (w: string) => (w.match(WEEKDAY) ?? []).length > 1;
  return whens.length > 1 && whens.some(weekly) && whens.every((w) => weekly(w) || spread(w)) ? { name: m[1]!.replace(/[,:\s]+$/, ""), whens, tail, weekly } : null;
}
/** His words about it, in a message or a note too: nothing takes the "and" out of them. */
export const hasOwnHours = (line: string): boolean => !!ownHours(line);
function byItsDay(line: string): Said[] | null {
  const it = ownHours(line);
  if (!it || MOVES_ONE.test(it.name)) return null;
  const every = (w: string) => { const days = w.match(WEEKDAY)!, at = w.replace(/^.*(?:sun|mon|tues|wednes|thurs|fri|satur)day\s*/i, "") || w.replace(/\s+(?:on\s+)?(?:sun|mon|tues|wednes|thurs|fri|satur)day.*$/i, ""); return `every ${days.slice(0, -1).join(", ")} and ${days.at(-1)!} ${at}`; };
  return it.whens.map((w, i) => ({ text: `${it.name} ${(it.weekly(w) ? w : every(w)).replace(/^(?=\d|noon|midnight)/i, "at ")}${it.tail}`, seam: i ? " and " : "" }));
}

export function splitParts(line: string, today: string): Said[] | null {
  if (OPEN.test(line.replace(FIND_OUT, "$1")) || ON_RECORD.test(line.trim()) || ASKS_MORE.test(line.trim())) return null;
  if (readQuestion(line)) return withQuestions(line, today);
  const own = byItsDay(line);
  if (own) return own;
  if (SHOW_ME.test(line.trim())) { const both = withQuestions(line, today); if (both) return both; }
  const text = plainMeridiem(line.trim()).replace(/\?+$/, "");
  // "Tomorrow: call Kim, buy milk, pay rent" names the list first. Everything after the colon is its own line on it.
  const list = /^([^:]{2,60}[^:\d]):\s+(\S.*)$/.exec(text);
  const listed = !!list && (LIST_HEAD.test(list[1]!) || onlyWhen(lowerOf(list[1]!), today));
  const told = listed ? null : toldList(text.replace(/[.!]+$/, ""), today);
  if (told) return told;
  const pieces = cutAtSeams(listed ? list![2]! : text);
  if (listed) return pieces.map((p, i) => ({ text: p.text.trim(), seam: i ? p.seam : list![1]! + ": " })).filter((p) => p.text);
  if (pieces.length < 2) return null;
  // "Dinner is at 7, not 6" and "dentist Tuesday at 9. Room 4." have a number apiece too, and nobody was paid.
  const parts: Said[] = [], sums = PAID_THEM.test(text) || BOUGHT_FOR.test(text);
  let open: Said | null = null; // what has been said so far that is not a thing by itself yet
  for (const [i, p] of pieces.entries()) {
    const before = parts[parts.length - 1];
    // "Practice went late, remind me to text coach": the news is said, and what follows is a thing by itself.
    if (open && NEWS.test(open.text) && !(MESSAGE.test(bare(open.text)) && !FRESH.test(p.seam) && (!ORDER.test(bare(p.text)) || TO_THEM.test(p.text.trim()))) && !readWhen(lowerOf(open.text), today).time && stands(p.text, today, before?.text, p.seam, sums)) { parts.push(open, p); open = null; continue; }
    if (open && (HE_DID.test(bare(open.text)) || (THEY_DID.test(bare(open.text)) && (!THEY_SAID.test(bare(p.text)) || WANTS_THAT.test(bare(p.text))))) && !MESSAGE.test(bare(open.text)) && !readWhen(lowerOf(open.text), today).time && stands(p.text, today, WANTS.test(bare(p.text)) ? undefined : open.text, p.seam, sums)) { parts.push(open, p); open = null; continue; }
    if (before && !open && !FRESH.test(p.seam) && A_NOTE.test(before.text) && (TO_DO.test(before.text.replace(A_NOTE, "").trim()) ? !REMIND.test(bare(p.text)) : !ORDER.test(bare(p.text)) && !HE_ORDERS.test(bare(p.text))) && !asksIt(p.text)) { before.text += p.seam + p.text; continue; }
    // "Text Marco practice is at 5 and bring the jerseys" is one message; "what do I need to buy and pick up" is one question.
    if (before && !open && !FRESH.test(p.seam) && ((MESSAGE.test(bare(before.text)) && !ABOUT_ONLY.test(bare(before.text)) && TO_THEM.test(p.text.trim())) || (MESSAGE.test(bare(before.text)) && !ORDER.test(bare(p.text)) && !asksIt(p.text) && !(ABOUT_ONLY.test(bare(before.text)) && stands(p.text, today, before.text, p.seam, sums)) && !(BARE_MESSAGE.test(bare(before.text)) && TO_DO.test(bare(p.text)) && !IN_MESSAGE.test(bare(p.text)))) || (asksIt(before.text) && !REMIND.test(bare(p.text)) && !asksIt(p.text)))) { before.text += p.seam + p.text; continue; }
    if (before && !open && PUT_IT.test(bare(p.text)) && TOLD_TO.test(before.text) && readWhen(lowerOf(before.text), today).time) { parts.push({ text: before.text.replace(TOLD_TO, ""), seam: p.seam }); continue; }
    const joined: Said = open ? { text: open.text + p.seam + p.text, seam: open.seam } : p;
    const last = parts[parts.length - 1];
    if (stands(joined.text, today, last?.text, joined.seam, sums)) { parts.push(joined); open = null; continue; }
    // What does not stand belongs to what was said before it ("lunch with Kim at noon and Marco"), unless the words after it finish it.
    const whole = [joined, ...pieces.slice(i + 1)].reduce((t, x, k) => t + (k ? x.seam : "") + x.text, "");
    if (last && !stands(whole, today, last.text, joined.seam, sums)) { last.text += joined.seam + joined.text; open = null; continue; }
    open = joined;
  }
  if (open) { const last = parts[parts.length - 1]; if (!last) return null; last.text += open.seam + open.text; }
  return parts.length > 1 && parts.length <= 12 ? parts.map((p) => ({ ...p, text: p.text.trim() })) : null;
}

/**
 * The things one line says, each read on its own, or null when it says one. A part that is not sure comes back as it read, so a caller can
 * do the sure ones and say which was not; the line reader takes the split only when every part is sure.
 */
export function readParts(line: string, today: string, ctx: CaptureContext, classify: Classify): ParsedEntity[] | null {
  const parts = splitParts(line, today);
  if (!parts) return null;
  const heads = parts[0]!.seam.endsWith(": ") ? parts[0]!.seam.slice(0, -2) : "";
  const lowers = parts.map((p) => lowerOf(p.text));
  // The day in a question is the question's own: "remind me to text coach, and what do I have Thursday" asks about Thursday, and the reminder is not for it.
  const own = lowers.map((l, i) => (i && asksIt(parts[i]!.text) ? null : daysIn(l, today, true).find((d) => !d.past) ?? null));
  const repeats = lowers.map((l) => !!matchRepeat(l));
  // A day that has been is a day too: "spent 42 on gas yesterday and 18 on lunch today" filed the gas under today.
  const been = lowers.map((l, i): { text?: string } | null => (i && asksIt(parts[i]!.text) ? null : daysIn(l, today, true).find((d) => d.past) ?? (/\byesterday\b/.test(l) ? { text: "yesterday" } : null)));
  const timed = lowers.map((l) => !!readWhen(l, today).time);
  // THE DAY SAID ONCE. First in the sentence it holds for everything after it; last in the sentence it holds for everything before.
  // Said in the middle of a thing it is that thing's, and only the next thing with a clock still means it.
  const headDay = heads ? daysIn(lowerOf(heads), today, true)[0]?.iso : undefined;
  const lead = headDay ?? (own[0] && own[0].at <= 4 ? own[0].iso : undefined);
  const n = parts.length, tail = own[n - 1];
  const trail = !lead && tail && /^[\s.!]*$/.test(lowers[n - 1]!.slice(tail.end)) && !own.slice(0, -1).some(Boolean) ? tail.iso : undefined;
  const dayFor = (i: number): string | undefined => {
    if (own[i] || been[i] || repeats[i]) return undefined;
    // "Paid Marco 40 and need to pay Kim 60 Friday": what is paid is not paid on a day to come.
    if (trail && i < n - 1) return trail > today && /^(?:i\s+|we\s+)?(?:just\s+|already\s+)?(?:paid|spent|venmoed|zelled|tipped|bought|purchased)\b/.test(lowers[i]!) ? undefined : trail;
    for (let k = i - 1; k >= 0; k--) if (own[k]) return timed[i] ? own[k]!.iso : lead;
    return lead;
  };
  const texts: string[] = [], out: ParsedEntity[] = [];
  for (const p of parts) texts.push(texts.length && !p.whole ? withHead(bare(p.text), texts[0]!, texts[texts.length - 1]!, today) : bare(p.text));
  // WHAT HE SPENT, ON THE DAY HE SAID ONCE (2 January 2027). "Yesterday I spent 42 on gas and 18 on lunch" filed the lunch under today. First or last, the day is for all of it.
  const money = texts.every((t) => PAID.test(t) || BOUGHT_FOR.test(t) || PAID_THEM.test(t)), said = lowers.map((_l, i) => been[i] ?? own[i] ?? null), one = said.findIndex(Boolean);
  if (money && !heads && said.filter(Boolean).length === 1 && (one === 0 || one === n - 1)) {
    const day = said[one]!.text!;
    for (const i of texts.keys()) if (i !== one && !repeats[i]) texts[i] = `${texts[i]!} ${/^(?:yesterday|today|last|this)\b|^(?:on|the)\s/.test(day) ? "" : "on "}${day}`;
  }
  // "Lessons with Josh at 3, Marco at 4": the word they share was said once, for all of them. Each is a lesson.
  if (texts.some((t, i) => i && PLURAL_HEAD.test(texts[0]!) && t !== bare(parts[i]!.text) && t.endsWith(bare(parts[i]!.text)))) for (const i of texts.keys()) if (!i || texts[i] !== bare(parts[i]!.text)) texts[i] = texts[i]!.replace(PLURAL_HEAD, (_m, one: string) => one);
  const read = (i: number, more: Partial<CaptureContext> = {}, text = texts[i]!): ParsedEntity => {
    const day = dayFor(i);
    return { ...classify(text, today, { ...ctx, ...(day ? { day } : {}), ...more }), raw: parts[i]!.text, ...(text !== parts[i]!.text ? { words: text } : {}) };
  };
  for (const i of parts.keys()) {
    const prev = out[i - 1], day = own[i]?.iso ?? dayFor(i) ?? prev?.date;
    const ends = prev?.kind === "event" && !prev.allDay && prev.date === day ? prev.end ?? prev.start : undefined;
    const asked = out[0]?.reminder;
    if (ends && !timed[i] && NEXT_UP.test(parts[i]!.seam) && EVENT_WORD.test(lowers[i]!)) out.push(read(i, { day: prev!.date! }, `${texts[i]!} at ${clockWords(ends)}`));
    // "Remind me at 9 to call Kim and buy milk": both at 9.
    else if (asked && !timed[i] && !own[i] && REMIND.test(texts[i]!)) out.push(read(i, asked.startDate ? { day: asked.startDate } : {}, `${texts[i]!} at ${clockWords(asked.time)}`));
    else out.push(read(i, ends ? { after: ends } : {}));
  }
  // "Remind me to call Kim and buy milk tomorrow at 9": said once, at the end, and it is when both are wanted.
  const end = n > 1 && !REMIND.test(bare(parts[n - 1]!.text)) ? out[n - 1]!.reminder : undefined;
  if (end?.time) for (let i = 0; i < n - 1; i++) if (REMIND.test(texts[i]!) && !timed[i] && !own[i] && !repeats[i] && !out[i]!.reminder?.time) out[i] = read(i, end.startDate ? { day: end.startDate } : {}, `${texts[i]!} at ${clockWords(end.time)}`);
  // What comes after settles what is still open: "practice at 9, then lunch at noon" is the morning.
  for (let i = out.length - 2; i >= 0; i--) {
    const e = out[i]!, next = out[i + 1]!;
    if (e.clocks && e.kind === "event" && next.kind === "event" && !next.clocks && next.date === e.date && next.start) out[i] = read(i, { before: next.start });
  }
  // A line on a list is a thing to do, whatever it opens with: "to do tomorrow: milk, eggs". "I need to finish modules and meet with all the
  // trainers" says it once for both.
  const his = WANTS.test(bare(parts[0]!.text)), todo = (i: number) => !!heads || (his && TO_DO.test(lowers[i]!.replace(DAY_FIRST, "").replace(WANTS, "")));
  const on = weekInOrder(own, parts.map((p, i) => i > 0 && onlyItsTime(p.text, today)));
  return out.map((e, i): ParsedEntity => (e.kind === "task" && !e.confident && todo(i) ? { ...e, confident: true } : e)).map((e, i): ParsedEntity => {
    const day = repeats[i] ? undefined : on[i], was = own[i]?.iso;
    if (!day || e.date !== was) return e;
    return { ...e, date: day, ...(e.reminder && e.reminder.startDate === was ? { reminder: { ...e.reminder, startDate: day } } : {}) };
  });
}

const BARE_DAY = /^(?:on\s+)?(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?$/i;
/** A WEEK SAID IN ORDER. "Practice Monday, lesson Tuesday, game Saturday, church Sunday", said on a Saturday, ends on the Sunday after that Saturday, not on
 *  tomorrow. Two days in order before it make it a run; after one alone it could be either, and it stays the nearest. The same thing again needs only the one: "practice
 *  Friday at 6 and Sunday at 2" put the Sunday before the Friday (2 January 2027). The day it moves to, where it moves. */
function weekInOrder(own: readonly ({ iso: string; text: string } | null)[], again: readonly boolean[]): (string | undefined)[] {
  let run: string[] = [];
  return own.map((d, i) => {
    if (!d || !BARE_DAY.test(d.text.trim())) return undefined;
    const last = run.at(-1), iso = last && d.iso < last && run.length > (again[i] ? 0 : 1) ? addDays(d.iso, 7) : d.iso;
    if (last && iso < last) run = [];
    if (iso !== run.at(-1)) run.push(iso);
    return iso === d.iso ? undefined : iso;
  });
}

const spanned = (text: string, w: WhenRead): string =>
  [w.time?.text, w.day?.text].reduce<string>((t, span) => (span ? t.replace(new RegExp(`(?:\\b(?:at|on|from)\\s+)?${span.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), " ") : t), text).replace(/\s{2,}/g, " ").trim();

/** "Games Friday at 6 and Sunday at 2 at Eastside": where the second one is. It was an event called Eastside (2 January 2027). */
const A_TIME = /\b(?:sun|mon|tues|wednes|thurs|fri|satur)days?\b|\b(?:today|tomorrow|tonight|noon|midnight)\b|^(?:at\s+)?(?:1[0-2]|[1-9])(?::\d\d)?\s*(?:[ap]\.?m\.?)?$/i;
const ITS_PLACE = /\s+(?:at|in)\s+(?:the\s+)?(?!(?:noon|midnight|\d|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b)[a-z][\w'\u2019-]*(?:\s+[a-z][\w'\u2019-]*){0,3}[.!]*$/i;
/** A day, an hour, and at most where: what it is was said of the one before it. */
export function onlyItsTime(text: string, today: string): boolean {
  const spot = ITS_PLACE.exec(text);
  const only = spot ? text.slice(0, spot.index).trim() : "";
  return onlyWhen(lowerOf(text), today) || (!!spot && A_TIME.test(only) && onlyWhen(lowerOf(only), today));
}
/** What a part leaves out because the first one said it: "Marco at 4", "stretch at 10", "7 on Friday". */
function withHead(text: string, first: string, before: string, today: string): string {
  const spot = ITS_PLACE.exec(text), only = spot ? text.slice(0, spot.index).trim() : "";
  if (spot && !PAID.test(first) && A_TIME.test(only) && EVENT_WORD.test(lowerOf(before)) && onlyWhen(lowerOf(only), today)) return `${withHead(only, first, before.replace(ITS_PLACE, ""), today)}${spot[0]}`;
  const plain = normalizeSpoken(text), lower = plain.toLowerCase(), w = readWhen(lower, today);
  if (onlyWhen(lower, today)) {
    // "Game at 5 and 7", "practice Monday at 5 and Wednesday": the same thing again, with whatever this part does not say kept.
    const was = normalizeSpoken(before), r = readWhen(was.toLowerCase(), today);
    const clocked = /\d|\b(?:noon|midnight)\b/.test(lower.replace(/\b\d{1,2}(?:st|nd|rd|th)\b|\d+\/\d+/g, "")), dayed = daysIn(lower, today, true).length > 0;
    // "Practice every Monday at 5 and Thursday at 6": every Thursday, and Monday is the other one's.
    const every = dayed && r.repeat?.days && !r.day ? r.repeat.text : null;
    const head = spanned(every ? was.replace(new RegExp(every.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), every.replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b.*$/, "").trim() || "every") : was, { ...r, time: clocked ? r.time : null, day: dayed ? r.day : null });
    if (every) return `${head} ${plain}`;
    return `${head} ${/^\d/.test(plain) && clocked ? "at " : ""}${plain}`;
  }
  if (REMIND.test(first) && !REMIND.test(text) && !EVENT_WORD.test(lower) && !/^(?:i|we)\b/i.test(text)) return `remind me ${/^(?:please\s+)?remind me (about|of)\b/i.exec(first)?.[1]?.toLowerCase() ?? "to"} ${text.replace(WANTS, "")}`;
  if (ADDS.test(before) && LANDS.test(text) && !TO_DO.test(lower) && !CHANGES.test(lower)) return `add ${text}`;
  if (PAID.test(first) && !PAID.test(text) && AMOUNT_FIRST.test(lower)) return `spent ${text}`;
  const as = spentToo(first, text);
  if (as) return `${as} ${text}`;
  if (TO_DO.test(lower) || CHANGES.test(lower) || EVENT_WORD.test(lower)) return text;
  if (!NAME.test(spanned(plain, w))) return text;
  const said = normalizeSpoken(first), head = SHARED.exec(spanned(said, readWhen(said.toLowerCase(), today)));
  return head ? `${head[1]!.replace(PLURAL_HEAD, (_m, one: string) => one)}${text}` : text;
}
