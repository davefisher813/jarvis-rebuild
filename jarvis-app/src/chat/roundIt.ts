// WHAT HE SAYS ROUND THE THING THAT MATTERS (31 December 2026, from the stress bench). "Man what a day, anyway the thing I can't forget is to send the
// insurance form Monday" is one task for Monday, and nothing came of it. "Marco is buying the cones, I need to call the printer" is his call to make, and
// the cones are Marco's. "Film at 11, and the day after send the clips": the day after is a day, and it was saved as part of the film's name.
//
// It takes off what is not the thing, and puts the day he counted to where he said it. It adds no thing he did not say. A line with none of it comes back
// as it was. Pure.
import { daysIn, onlyWhen } from "../paste/when";
import { addDays } from "../schedule/calendar";
import { readQuestion } from "../capture/intent";

const DOES = "(?:call|email|text|send|pay|buy|book|schedule|renew|cancel|fix|finish|check|review|pick\\s+up|drop\\s+off|order|sign|submit|follow\\s+up|confirm|complete|return|clean|wash|mow|water|feed|walk|pack|print|mail|ship|replace|install|grab|get|bring|take|cook|register|ask|tell|forward|write|make|move|find|talk\\s+to|meet|go\\s+to|stop\\s+by|give|update|post|build|plan|prep|prepare|draft|reply|respond|turn\\s+in|hand\\s+in|set\\s+up|put|file|upload|download|refill|deposit|transfer|study)";
const DAY = "(?:(?:this|next)\\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|week|weekend)(?:\\s+(?:morning|afternoon|evening|night))?";
const HARD = "(?:(?:really|absolutely|just|still|also|actually|definitely)\\s+)*";
const re = (s: string) => new RegExp(s, "i");
/** "The one thing I need to do tomorrow is", "what I can't forget is to", "the main thing for Monday is". What follows has to be something to do. */
const THE_THING = re(`(?:^|[,.;!?]\\s+|\\b(?:anyway|so|but|and)\\s+)(?:(?:anyway|anyways|so|but|and|ok|okay)[,\\s]+)*(?:the\\s+|my\\s+)?(?:(?:one|main|only|big|biggest|first|most\\s+important|real|number\\s+one)\\s+)*(?:(?:thing|what)\\s+(?:that\\s+)?i\\s+${HARD}(?:(?:can['\\u2019]?t|cannot|can\\s+not|mustn['\\u2019]?t|shouldn['\\u2019]?t)\\s+forget(?:\\s+to\\s+do)?|(?:need|have|got|gotta|must|should|want|ought)\\s+(?:to\\s+)?(?:do|remember|get\\s+done|take\\s+care\\s+of|not\\s+forget)|(?:keep|always)\\s+forget(?:ting)?)|(?:one|main|only|big|biggest|first|most\\s+important|number\\s+one)\\s+(?:thing|job|task))(?:\\s+(?:for|on|by)?\\s*(${DAY}))?\\s*(?:\\s(?:is|was)(?:\\s+(?:that\\s+)?i\\s+(?:need|have|got)\\s+to|\\s+to)?|\\s*[,:])\\s+(?=${DOES}\\b)`);
/** "The only thing I have tomorrow is dentist at 3", "all I've got Monday is film at 9": tomorrow he has the dentist at 3. */
const ALL_I_HAVE = re(`^(?:(?:and|so|but|anyway)[,\\s]+)*(?:(?:the|my)\\s+(?:(?:only|one|main|big|biggest|first|last|next|other)\\s+)*(?:thing|event|appointment|meeting|stop)|all|what)\\s+(?:that\\s+)?i(?:['\\u2019]ve\\s+got|\\s+(?:have|got))(?:\\s+(?:on\\s+)?(${DAY}))?(?:\\s+on\\s+(?:my|the)\\s+(?:calendar|schedule))?\\s+(?:is|are)\\s+(?=\\S)`);
/** How he is, said before what he has to do. "I'm meeting Kim but I need to call" says something, and stays. */
const HOW_I_AM = re(`^(?:(?:i['\\u2019]?m|i\\s+am|i\\s+feel|feeling)\\s+|(?=running\\s))(?:(?:so|really|totally|completely|just|a\\s+bit|kinda|pretty|super|too|way)\\s+)*(?:wiped(?:\\s+out)?|tired|exhausted|beat|dead|fried|sick|busy|slammed|swamped|stressed(?:\\s+out)?|behind|running\\s+(?:late|behind)|late|good|fine|ok|okay|spent|drained|half\\s+asleep|losing\\s+it|all\\s+over\\s+the\\s+place|overwhelmed|not\\s+feeling\\s+(?:great|well|good))(?:\\s+(?:today|right\\s+now|tonight))?\\s*(?:,|\\s(?:but|and|so)\\b)+\\s*(?=(?:i\\s+${HARD}(?:need|have|got|gotta|must|should)\\b|remind\\s+me|don['\\u2019]?t\\s+let\\s+me))`);
const CANT_FORGET = re(`^i\\s+(?:can['\\u2019]?t|cannot|must\\s+not)\\s+forget\\s*[,:]?\\s*(?:to\\s+)?(?=${DOES}\\b)`);
/** "Tuesday call the printer" is his call to make. "Tuesday call with Kim" is a call on his calendar, and so is one with an hour. */
const DAY_CALL = re(`(^|\\s(?:and|then)\\s+)(?:on\\s+)?(today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)[,\\s]+((?:email|text|ask|message|send|pay|buy|call)\\s+(?!with\\b|at\\b|about\\b|from\\b|to\\b|for\\b|is\\b|was\\b|and\\b|on\\b|in\\b)[^\\d,.;]*?)(?=\\s*(?:[,.;!]|\\s(?:and|then)\\s|$))`);
/** "What a night. Anyways", and then what he has to do. */
const WHAT_A = /^(?:(?:man|ugh|wow|god|jeez|geez|whew|phew)[,\s]+)?what\s+an?\s+(?:[a-z]+\s+){0,3}(?:day|night|week|weekend|morning|afternoon|month|year|game|mess)\s*[,.!]+\s*(?:(?:anyways?|so|but|ok|okay)[,\s]+)*(?=\S+\s+\S)/i;
/** What somebody else does. With an hour or a day in it it is a thing on a calendar, and it stays. */
const NAME = "(?:[A-Z][\\w'\\u2019.-]*?(?:\\s+[A-Z][\\w'\\u2019.-]*?)?|(?:[Mm]y|[Tt]he|[Oo]ur)\\s+[a-z][\\w-]*|[Hh]e|[Ss]he|[Tt]hey)";
const DOING = "(?:(?:already|still|just|also|gonna|going\\s+to)\\s+)*(?:buying|getting|bringing|handling|doing|making|picking\\s+up|dropping\\s+off|taking(?:\\s+care\\s+of)?|sending|paying|printing|ordering|setting\\s+up|running|covering|working\\s+on|cooking|driving|grabbing|booking|calling|fixing|cleaning|packing|dealing\\s+with|in\\s+charge\\s+of|on)";
const DO = "(?:buy|get|bring|handle|do|make|pick\\s+up|drop\\s+off|take(?:\\s+care\\s+of)?|send|pay|print|order|set\\s+up|run|cover|work\\s+on|cook|drive|grab|book|call|fix|clean|pack|deal\\s+with)";
const THEIR_JOB = `${NAME}(?:['\\u2019]s|\\s+is|\\s+are|['\\u2019]re)\\s+(?:${DOING}|(?:gonna|going\\s+to)\\s+${DO})\\s+[^,.;?!:]{2,40}?|${NAME}(?:\\s+will|['\\u2019]ll)\\s+${DO}\\s+[^,.;?!:]{2,40}?|${NAME}(?:\\s+has|\\s+have|['\\u2019]s\\s+got|\\s+got)\\s+the\\s+[^,.;?!:]{2,30}?`;
const MINE = `(?:i\\s+${HARD}(?:need|have|got|gotta|must|should)\\s+(?:to\\s+)?|i['\\u2019]ll\\s+|i\\s+will\\s+|remind\\s+me\\s)`;
const THEN_MINE = new RegExp(`^(${THEIR_JOB})\\s*(?:[,.;]\\s*(?:(?:and|so|but)\\s+)?|\\s+(?:and|so|but)\\s+)(?=(${MINE.replace(/^\(\?:i/, "(?:[Ii]").replace("|i[", "|[Ii][").replace("|i\\", "|[Ii]\\").replace("|remind", "|[Rr]emind")})\\S)`);
const THEN_THEIRS = new RegExp(`^([^]*\\S)\\s*(?:[,.;]\\s*(?:(?:and|so|but|since|because)\\s+)?)(${NAME}(?:['\\u2019]s|\\s+is|\\s+are|['\\u2019]re)\\s+${DOING}\\s+[^,.;?!:]{2,40}?)[.!]*$`);
const MESSAGE = /^(?:please\s+)?(?:text|tell|email|message|msg|let|ask|write|say|ping|remind|note|remember)\b(?!\s+me\b)/i;
/** "The day after", "the next day", "the day before": counted from the day said before it in the same line. "The day after practice" is not. */
const COUNTED = re(`(?:\\b(?:on\\s+)?the\\s+|(?<=,\\s*))(?:(next|following)\\s+day|day\\s+(after|before)(?:\\s+(?:that|it))?)(?=\\s*(?:$|[.,;!]|(?:at|from|around|by|in)\\s|\\d|(?:i\\s|we\\s|remind\\s+me|${DOES})\\b)|(?<=(?:next|following)\\s+day)\\s)`);
const JOB_ON = re(`^[,\\s]*(${DOES}\\b[^,.;]*?)(?=\\s*(?:[,.;!]|\\s(?:and|then)\\s|$))`);
const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const says = (iso: string, today: string): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  if (iso === today) return "today";
  if (iso === addDays(today, 1)) return "tomorrow";
  return iso > today && iso < addDays(today, 7) ? WEEK[d.getUTCDay()]! : `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

/** "Dentist Tuesday at 3 pm haircut Thursday at 11 am": two things with their own day and hour, and nothing said between them. */
const RUN_ON = re(`(\\d\\s*[ap]\\.?m\\.?)\\s+(?=(?!(?:and|then|to|until|till|for|with|at|on|in|every|each|or|so|because|if|but|not|instead|sharp|eastern|central|pacific|est|edt|today|tonight|tomorrow|this|next|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\\b)(?:[a-z][\\w'\\u2019]*\\s+){1,5}?(?:on\\s+)?(?:today|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\\s+(?:at\\s+)?\\d{1,2}(?::\\d{2})?\\s*[ap]\\.?m)`);
/** "Buy cones call the printer": two things to do, run together. The second says what it is about with "the" or "my", and the first is only a word or two long. */
const RUN_JOBS = /^((?:buy|order|pay|wash|print|fix|clean|sign|mail|return|pack|renew|book|pick\s+up|drop\s+off)\s+(?:(?:the|my|some)\s+)?[a-z]+)\s+(?=(?:call|email|text|pay|order|buy|wash|print|fix|clean|sign|mail|return|renew|book|pick\s+up|drop\s+off)\s+(?:the|my)\s+[a-z])/i;
/** "Tomorrow I need to buy cones and call the printer": the day is for all of it. */
const DAY_I = re(`^(?:(?:on|for)\\s+)?(${DAY})[,\\s]+(i\\s+${HARD}(?:need|have|got|gotta|must|should)\\s+(?:to\\s+)?)(?=${DOES}\\b)`);
/** "I need to call the printer before that": before what he has just said, so on its day. */
const BEFORE_THAT = re(`(\\b${DOES}\\b[^,.;\\d]{2,50}?)\\s+(?:before|after)\\s+(?:that|then)(?=[.!]*$)`);

export function roundIt(line: string, today: string): string {
  const own = line.trim();
  if (!own || own.length > 600 || /\n/.test(own)) return line;
  let t = own;
  const thing = THE_THING.exec(t);
  // What is let go of in front of it holds no day, no number and nothing to do.
  if (thing && !/\d|\b(?:need|have|has|got|gotta|remind|call|text|email|buy|pay|send)\b/i.test(t.slice(0, thing.index)) && !daysIn(t.slice(0, thing.index).toLowerCase(), today).length) {
    const rest = t.slice(thing.index + thing[0].length);
    t = thing[1] && !daysIn(rest.toLowerCase(), today).length ? `${rest.replace(/[.!]+$/, "")} ${thing[1]}` : rest;
  }
  const have = thing ? null : ALL_I_HAVE.exec(t), has = have && t.slice(have[0].length);
  if (have && has && (have[1] || /\d/.test(has))) t = `${have[1] && !daysIn(has.toLowerCase(), today).length ? `${have[1]} ` : ""}I have ${has}`;
  // "Add milk too": as well as what is there, and no part of its name.
  t = t.replace(/^((?:please\s+)?(?:add|put)\s+(?!.*\b(?:sun|mon|tues|wednes|thurs|fri|satur)days?\b)\S.*?)\s+(?:too|also|as\s+well)(?=[.!]*$)/i, "$1");
  t = t.replace(WHAT_A, "").replace(HOW_I_AM, "").replace(CANT_FORGET, "").replace(DAY_CALL, "$1$3 $2");
  if (!MESSAGE.test(t) && !readQuestion(t)) {
    const bare = (s: string) => !/\d/.test(s) && !daysIn(s.toLowerCase(), today).length && !onlyWhen(s.toLowerCase(), today);
    const first = THEN_MINE.exec(t), last = first ? null : THEN_THEIRS.exec(t);
    if (first && bare(first[1]!)) t = t.slice(first[0].length).replace(/^i['\u2019]ll\s+|^i\s+will\s+/i, "I need to ");
    // "School pickup at 3, Kim's doing it": that one is this very thing, and who does it is part of what he said.
    else if (last && bare(last[2]!) && !/\s(?:it|that|this|them|those|these)(?:\s+one)?$/i.test(last[2]!.trim())) t = last[1]!;
  }
  if (!readQuestion(t) && !MESSAGE.test(t)) {
    for (let i = 0; i < 4 && RUN_ON.test(t); i++) t = t.replace(RUN_ON, "$1, ");
    t = t.replace(RUN_JOBS, "$1, ").replace(DAY_I, "$1: ");
    const that = BEFORE_THAT.exec(t), on = that && daysIn(t.slice(0, that.index).toLowerCase(), today, true).at(-1);
    if (that && on) t = `${t.slice(0, that.index)}${that[1]!} ${says(on.iso, today)}`;
  }
  if (!readQuestion(t)) for (let i = 0; i < 3; i++) {
    const m = COUNTED.exec(t), from = m && daysIn(t.slice(0, m.index).toLowerCase(), today, true).at(-1);
    if (!m || !from || /\b(?:every|each)\b/i.test(t)) break;
    const day = says(addDays(from.iso, m[2]?.toLowerCase() === "before" ? -1 : 1), today), rest = t.slice(m.index + m[0].length), job = JOB_ON.exec(rest);
    // "Tuesday send the clips": what he has to do is said first, and then its day, the way a task reads.
    t = `${t.slice(0, m.index)}${job ? `${job[1]!.trim()} ${day}${rest.slice(job[0].length)}` : `${day}${rest}`}`;
  }
  // "9pm to midnight", "10 to noon", "noon to 2": the end of it was read as part of the name. A day here ends at 11:59 (schedule/eventClock.ts).
  t = t.replace(/(\d\s*(?:[ap]\.?m\.?)?)\s*(?:-|\u2013|\bto\b|\buntil\b|\btill\b)\s*(noon|midnight)\b/gi, (_a, from: string, end: string) => `${from.trimEnd()} to ${end.toLowerCase() === "noon" ? "12pm" : "11:59pm"}`)
    .replace(/\bnoon\s*(?:-|\u2013|\bto\b|\buntil\b|\btill\b)\s*(?=\d)/gi, "12pm to ");
  return t.trim() && t !== own ? t.trim() : line;
}
