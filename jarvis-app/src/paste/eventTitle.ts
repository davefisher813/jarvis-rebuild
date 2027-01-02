// WHAT HE CALLS IT (26 December 2026). A person says "Tomorrow I have an elite
// squad workout", "my flight leaves at 6:15", "I'm meeting with Marco". The
// calendar wants Elite Squad Workout, Flight, Meeting with Marco. What is cut
// is how he said that he has it, never a word of what it is, and the line he
// said is kept whole beside it (`raw`).
//
// Pure. It is given the line with its day and time words already out.

import { EVENT_WORD } from "./when";

const I_AM = "(?:i|we)(?:['\\u2019](?:m|re)|\\s+(?:am|are))";
const I_WILL = "(?:i|we)(?:['\\u2019]ll|\\s+will)";
const KEEP_GOING = "(?:\\s+(?:also|still|just|actually))?";

/** Words that join a thing to the one said before it. */
export const JOINED = /^(?:(?:and|then|so|also|plus|oh|ok|okay|um|uh|well|alright|next|finally|first|after that|followed by|later(?: on)?|right after(?: that)?|before that|now(?=[,\s]+(?:i|we)\b))\b[,\s]*)+(?=\S)/i;

const ORDER = new RegExp("^(?:" + [
  // "Block off for film", "hold for the parents meeting": the calendar's own word for time kept free.
  "(?:block|hold|save|reserve)(?:\\s+(?:off|out))?(?:\\s+(?:the\\s+time|time|my\\s+calendar|the\\s+calendar))?(?:\\s+for)?",
  // "Schedule me a lesson", "book a haircut", "pencil in a call", "add a new event called Team Dinner"
  "(?:schedule|book|set\\s+up|pencil(?:\\s+in)?|add|put|throw|create|log|enter|mark)(?:\\s+(?:me|us))?(?:\\s+(?:in|down))?(?:\\s+for)?",
].join("|") + ")\\s+(?=\\S)", "i");
/** "Plan lunch with Marco Thursday" is Lunch with Marco. "Plan the banquet" is the planning. */
const PLAN_A = /^(?:plan|do|grab|get)\s+(?=(?:an?\s+)?(?:lunch|dinner|breakfast|brunch|supper|coffee|drinks|call|meeting|run|walk|jog|hike|ride|swim|lift|workout|session|lesson|class|practice)\b)|^go(?:ing)?\s+(?:for|on)\s+(?=an?\s+\S)/i;
const HAVE = new RegExp("^(?:" + [
  `(?:i|we)${KEEP_GOING}\\s+(?:have|had|got)(?:\\s+got)?`,
  `(?:i|we)['\\u2019]ve${KEEP_GOING}(?:\\s+got)?`,
  // "Got the barn Saturday 1 to 3": it is his then.
  "got(?=\\s+(?:the|my|our|an?)\\s)",
  `${I_WILL}${KEEP_GOING}\\s+(?:have|be\\s+having|be\\s+doing|do)`,
  "there(?:['\\u2019]s|\\s+is|\\s+are|\\s+will\\s+be)(?:\\s+going\\s+to\\s+be)?",
  "my\\s+(?:day|schedule|calendar)\\s+has",
].join("|") + ")\\s+(?=\\S)", "i");
/** "I'm doing a lesson", "I'm running practice": the doing word goes only where the thing itself is named after it. */
const DOING = new RegExp(`^${I_AM}${KEEP_GOING}\\s+(?:having|doing|hosting|holding|running|attending|leading|teaching)\\s+(?=\\S)`, "i");
const MEETING = new RegExp(`^(?:${I_AM}${KEEP_GOING}\\s+)meeting\\s+(?:up\\s+)?(?:with\\s+)?(?!(?:at|in|on|about|to|for)\\b)(?=\\S)`, "i");
const GOING_TO = new RegExp(`^${I_AM}${KEEP_GOING}\\s+(?:going|heading|headed)\\s+to\\s+(?=\\S)`, "i");
const AM = new RegExp(`^(?:${I_AM}|${I_WILL}\\s+be)${KEEP_GOING}\\s+(?=\\S)`, "i");
/** "We leave for Boston": what is on is the leaving. */
const I_DO = /^(?:i|we)\s+(?=(?:leave|fly|drive|head|depart|arrive|land|travel|play|start|meet|open|close|race|compete|teach|coach|train|perform|present)\b)/i;
const NAMED = /^(?:(?:an?|the|new)\s+)*(?:calendar\s+)?(?:event|entry)\s+(?:called|named|titled|for|:)\s*(?=\S)/i;
const ARTICLE = /^(?:an?|my|our|that|some)\s+(?=\S)/i;
/** "The dentist" is Dentist; "The Masters" keeps its name. */
const THE = /^[Tt]he\s+(?=[a-z0-9])/;
/** What was said about it, not what it is: "practice is", "my flight leaves", "the game starts". */
const SAYS = /[\s,]+(?:is|are|was|will be|starts?|begins?|kicks? off|tips? off|runs|goes|leaves?|happens?|(?:is|are|has been|got)\s+(?:set|scheduled|booked|on|going|now))$/i;
/** "The first Friday is the kickoff": with the day out, what is left opens on the "is". */
const IS = /^(?:(?:is|are)\s+(?:gonna|going\s+to)\s+be|(?:gonna|going\s+to)\s+be|is|are|will be|it'?s)\s+(?=\S)/i;
/** "Start practice at 5" is practice, at 5, and "have lunch with Kim" is Lunch with Kim. */
const START = new RegExp(`^(?:start|begin|kick off|have)\\s+(?:(?:the|an?)\\s+)?(?=${EVENT_WORD.source})`, "i");
/** "Put the kids to bed at 8", "set up the projector at 5": the doing is the whole of it. "Set up a call" and "put dinner on Friday" are how one is added. */
const ITS_OWN = new RegExp(`^(?:(?:put|throw|hold|mark)\\s+(?:the|my|our|some|all|his|her|their)\\s+(?:\\S+\\s+){1,4}?(?:out|away|together|back|down|up|to\\s+bed|in\\s+the|on\\s+the)\\b|set\\s+up\\s+(?:the|my|our|his|her|their|some|all)\\s+(?!.*${EVENT_WORD.source}))`, "i");
const HANGING = /[\s,]+(?:for|from|at|on|by|until|till|of|about|around|to|and|then|is|are)$/i;

/** The name a line gives an event, or the line itself when nothing would be left. */
/** "Marco said he'd meet me": what is on is the two of them, not that he said so. */
const WITH_US = /^((?:my\s+|the\s+)?[A-Za-z][\w'\u2019.-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+(?:said|says|told me)\s+(?:that\s+)?(?:he|she|they)(?:['\u2019]?(?:d|ll)|\s+(?:would|will|can|could|wants to|is going to))\s+(meet|see|call|visit|join)\s+(?:up with\s+|with\s+)?(?:me|us)\b/i;

/** "Packed, session": how full the day is stands in front of the first thing on it. */
const FULL = /^(?:(?:is|looks|will\s+be|is\s+going\s+to\s+be)\s+)?(?:(?:pretty|really|super|so|gonna be|going to be|looking)\s+)*(?:busy|packed|crazy|slammed|full|stacked|loaded|nuts|insane|jammed|booked|hectic|wild)\s*[,:;\u2013-\u2015-]\s*(?=\S)/i;
const KIN = "(?:kids?|children|son|daughter|boys?|girls?|grand(?:kids?|sons?|daughters?)|nephews?|nieces?|baby|twins|dogs?)";
/** "I have the kids": what is on is him and them. */
const MINDS = new RegExp(`^(?:i|we)(?:['\\u2019]ve(?:\\s+got)?|\\s+(?:have|got|have\\s+got|will\\s+have))\\s+((?:the|my|our)\\s+${KIN})$`, "i");
/** "The boys have a game", "Kim has a recital": whose it is, and what. */
const THEIRS = /^(?:the\s+|my\s+|our\s+)?([a-z][\w'\u2019-]*(?:\s+[a-z][\w'\u2019-]*)?)(?:\s+(?:have|has|have\s+got|has\s+got|got)|['\u2019](?:ve|s)\s+got)\s+(?:(?:an?|the|another|their|his|her|some)\s+)?(?!(?:to|been|not|no|nothing|gotten|done|had)\b)(?=\S)(.+)$/i;
/** "The kids have to leave at 9": Kids Leave. */
const MUST = /^(?:the\s+|my\s+|our\s+)?([a-z][\w'\u2019-]*(?:\s+[a-z][\w'\u2019-]*)?)\s+(?:have|has|needs?|got)\s+to\s+(be\s+)?([a-z]+)\b(.*)$/i;
/** "Me and Kim are doing dinner", "Kim and I are getting lunch": Dinner with Kim. */
const TWO = /^(?:(?:me|myself)\s+and\s+(.+?)|(.+?)\s+and\s+(?:i|me))\s+(?:are\s+|will\s+be\s+|have\s+)?(?:doing|having|getting|grabbing|going\s+to|going\s+for|meeting\s+for|meeting\s+up\s+for|playing|have)\s+(?:an?\s+|the\s+)?(?=\S)(.+)$/i;
/** "They're delivering the couch": what is on is the couch being delivered. */
const THEY = /^(?:they|he|she|it|somebody|someone)(?:['\u2019](?:re|s|ll\s+be)|\s+(?:are|is|will\s+be))\s+(?=[a-z]+ing\s+\S)/i;

/** "The plumber is coming", "the gym is closed", "Kim's coming over": said of them, and what is on is Plumber Coming, Gym Closed, Kim Coming Over, as Kim Out of Town is. */
const IS_SO = /^(?!(?:it|that|this|he|she|they|we|i|there|who|what|everybody|everyone|nobody|somebody|someone)\b)(\S+(?:\s+(?!(?:is|are|was|were|and|or|that|who)\b)\S+){0,3}?)(?:['\u2019]s|\s+(?:is|are|will\s+be))\s+(?=(?:coming|closed|open|off|out|away|visiting|arriving|leaving|landing|in\s+town)\b)/i;

export function eventTitle(line: string): string {
  const t = line.replace(JOINED, "").replace(FULL, "").replace(THEY, "").replace(/\s+all$/i, "").trim();
  // "We need to be there at 5", "I gotta be at the school by 7": where he has to be is what it is called.
  const be = /^(?:(?:i|we)\s+)?(?:(?:need|have|got)\s+to\s+|gotta\s+|must\s+|should\s+)?be\s+(?=(?:at|in|on|there|here|home|back)\b)(.+)$/i.exec(t);
  if (be) return /^(?:there|here|home|back)$/i.test(be[1]!) ? `Be ${be[1]!}` : be[1]!;
  const kids = MINDS.exec(t);
  if (kids) return `With ${kids[1]!}`;
  const two = TWO.exec(t);
  if (two) return `${two[3]!} with ${two[1] ?? two[2]!}`;
  const must = MUST.exec(t), many = (who: string) => /s$|^(?:team|children|people|crew|staff|family)$/i.test(who);
  if (must && !/^(?:i|we|you|he|she|it|they)$/i.test(must[1]!)) return `${must[1]!} ${must[2] || many(must[1]!) ? must[3]! : must[3]! + "s"}${must[4]!}`.trim();
  const theirs = THEIRS.exec(t);
  if (theirs && !/^(?:i|we|you|he|she|it|they|there|who|this|that|day|schedule|calendar|\w+day)(?:['\u2019]\w+)?$/i.test(theirs[1]!)) return `${theirs[1]!}${many(theirs[1]!) ? "" : "'s"} ${theirs[2]!}`;
  const us = WITH_US.exec(t);
  if (us) return `${/^call$/i.test(us[2]!) ? "Call with" : /^(?:join|visit)$/i.test(us[2]!) ? "Meet" : us[2]![0]!.toUpperCase() + us[2]!.slice(1).toLowerCase()} ${us[1]!}`;
  let out = t;
  const cut = (re: RegExp) => { const next = out.replace(re, "").trim(); if (!next) return false; const was = out; out = next; return was !== next; };
  if (/^(?:block|hold|save|reserve)(?:\s+(?:off|out))?$/i.test(out)) return "Blocked Off";
  if (!ITS_OWN.test(out) && cut(ORDER)) { cut(NAMED); }
  if (MEETING.test(out)) out = "Meeting with " + out.replace(MEETING, "");
  else if (DOING.test(out)) {
    const rest = out.replace(DOING, "");
    out = ARTICLE.test(rest) || THE.test(rest) || EVENT_WORD.test(rest.split(/\s+/).slice(0, 3).join(" ").toLowerCase()) ? rest : out.replace(AM, "");
  } else if (!cut(HAVE) && !cut(GOING_TO) && !cut(AM)) cut(I_DO);
  cut(IS);
  cut(PLAN_A);
  cut(START);
  cut(NAMED);
  cut(ARTICLE);
  cut(THE);
  for (let i = 0; i < 3; i++) if (!cut(SAYS) && !cut(HANGING)) break;
  out = out.replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, "").replace(IS_SO, "$1 ");
  // "He's coming": the coming is all there is to call it.
  return !out || /^(?:he|she|they|it|who|somebody|someone)(?:['\u2019]\w+)?$/i.test(out) ? t : out;
}
