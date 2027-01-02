// A DAY IN THREE LETTERS, AND AN HOUR THAT IS ONLY ROUGH (28 December 2026). "Practice mon through fri 3 to 6", "camp runs 9 to 3 mon", "is mon a holiday":
// "fri" and "tues" were read wherever they stood, and "mon" only behind a word that leads to a day, so seventeen of his own kinds of line came out wrong for
// it. And "remind me tomorrow around 7 pm" had no hour in it at all, because every reader goes by "at".
//
// "Mon" is nothing else. "Wed", "sat" and "sun" are words of their own, and are the day unless what stands around them says they are not: somebody sat down,
// she'd like to, it is out in the sun. An hour said roughly is that hour; how many, how far and how much ("around 7 people", "about 20 bucks") are not hours.
// Pure.

/** A word by itself: not part of a name, an address or a hyphened word. */
const B = "(?<![\\w@./'\\u2019#$&-])", E = "(?![\\w@/'\\u2019&-]|\\.\\w)";
const SHORT = new RegExp(`${B}(mon|tues?|wed|thur?s?|fri|sat|sun)(\\.(?=\\s+[a-z\\d])|${E})`, "gi");
const FULL: Record<string, string> = { mon: "Monday", tue: "Tuesday", tues: "Tuesday", wed: "Wednesday", thu: "Thursday", thur: "Thursday", thurs: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const A_DAY = "(?:(?:sun|mon|tues|wednes|thurs|fri|satur)day|mon|tues?|wed|thur?s?|fri|sat|sun|today|tonight|tomorrow)";
const AFTER_A_DAY = new RegExp(`\\b${A_DAY}(?:\\s*[,&/-]\\s*|\\s+(?:and|or|to|through|thru|then|until|till)\\s+|\\s+)$`, "i");
/** Is it the day here? `before` and `after` are his words on either side of it. */
function isDay(word: string, before: string, after: string): boolean {
  // "Sat, Dec 26" is a date that is written out already.
  if (word === "SAT" || /^,?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d/i.test(after)) return false;
  if (AFTER_A_DAY.test(before)) return true;
  switch (word.toLowerCase()) {
    case "mon": return !/^\s+(?:ami|amie|cher|dieu|petit)\b/i.test(after);
    // "Wed like to", "she wed him", "to wed Dana".
    case "wed": return !/^\s+(?:be|like|have|need|love|probably|rather|better|prefer|him|her|them|each\s+other|(?:the|a|this|that)\s+(?:happy\s+)?(?:couple|bride|groom|man|woman))\b/i.test(after) && !(/\bto\s+$/i.test(before) && /^\s+(?![A-Z][a-z]*day\b)[A-Z]/.test(after));
    // "We sat with Marco", "the kids sat". "Game sat" and "the game sat at 5" are the day.
    case "sat": return !/\b(?:i|we|he|she|they|who|you|it|just|never|always|had|have|has|been|i['\u2019]ve|we['\u2019]ve)\s+$/i.test(before) && !/^\s+(?:down|up|there|still|back|together|idle|empty|through|around|quietly)\b/i.test(after) && !(/^\s*(?:the|my|our)\s+\w+s\s+$/i.test(before) && !after.trim());
    // "In the sun", "sunscreen, more sun", "the sun sets at 5".
    case "sun": return !/\b(?:the|in|full|hot|more|some|enough|much|get|getting|got|under|direct|bright)\s+$/i.test(before) && !/^\s+(?:block|screen|set|sets|rise|rises|burn|burned|shine|glasses|tan|room|hat|devils?|comes|goes|exposure|damaged?|light|lotion|dress|visor|shade|valley|city|life|country|chips|spots?|roof|porch|deck|is\s+(?:out|up|down|hot|shining|setting|so|too|really|bright))\b/i.test(after);
    default: return true;
  }
}
/** Every day he wrote short, in full. One with a period on it ("mon. at 5") does not end the sentence there. */
export const shortDays = (line: string): string => line.replace(SHORT, (all: string, word: string, _dot: string, at: number, whole: string) => (isDay(word, whole.slice(0, at), whole.slice(at + all.length)) ? FULL[word.toLowerCase()]! : all));

const HOUR = "(?:1[0-2]|[1-9])(?::[0-5]\\d)?", SURE = `(?:${HOUR}\\s*[ap]\\.?m\\b\\.?|(?:1[0-2]|[1-9]):[0-5]\\d\\b|noon\\b|midnight\\b)`, ROUGH = "(?:right\\s+)?(?:around|about|roughly|approximately|like|say|maybe|probably)";
const DAY = "(?:today|tonight|tomorrow|this\\s+(?:morning|afternoon|evening)|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\\s+(?:morning|afternoon|evening|night))?";
/** What stands behind an hour and never behind a number of things. */
const THEN = `(?=\\s*(?:$|[,.;!?]|(?:on\\s+)?${DAY}\\b|in\\s+the\\s+(?:morning|afternoon|evening)\\b|to\\s+(?!\\d)[a-z]|for\\s+(?:dinner|lunch|breakfast|brunch|drinks|coffee|practice|an?\\s+(?:lesson|call|meeting|session|workout))\\b))`;
const re = (body: string) => new RegExp(body, "gi");
const HOURS: readonly (readonly [RegExp, string])[] = [
  // "Wyatt Saturday 1230", "tomorrow 430, then lunch": an hour with no colon, straight after its day.
  [re(`(\\b${DAY},?\\s+)(1[0-2]|[1-9])([0-5]\\d)(?=\\s*(?:$|[,;!?]|\\.(?!\\d)|(?:with|w|for|and|n|then|at\\s+(?:the|my)|in\\s+the)\\b))`), "$1at $2:$3"],
  // "Dinner with Nora next Saturday 7 Gianni's": a meal, its day, its hour and where. "Dinner Saturday 7 people" is how many.
  [re(`^((?:(?:add|put|got|have)\\s+)?(?:dinner|lunch|brunch|breakfast|coffee|drinks)\\b.{0,40}?\\b${DAY}\\s+)(1[0-2]|[1-9])((?::[0-5]\\d)?)\\s+(?!(?:people|person|kids?|guests?|of|to|adults?|guys|girls|boys|min(?:ute)?s?|hours?|hrs?|am|pm|with|for|and|or|at|in|on|by|till|until|then|instead|not|sharp)\\b)(?=[a-z][\\w'\\u2019-]*(?:\\s+[a-z][\\w'\\u2019-]*){0,2}\\s*[.!]*$)`), "$1at $2$3 at "],
  // "At around 7", "from around 7 to about 9", "by like noon".
  // "Change it to say 4 new tires" is what it says.
  [re(`\\b(at|from|by|until|till|til|to|between)\\s+(?!(?<=\\bto\\s+)say\\s+(?!${SURE}))${ROUGH}\\s+(?=${SURE}|${HOUR}(?![\\w:$%.]))`), "$1 "],
  // "At 7ish", "tomorrow 7ish", "7-ish".
  [re(`\\b(at|from|by|until|till|to|around|about)\\s+(${HOUR})\\s*-?ish\\b`), "$1 $2"],
  [re(`(?<![\\w$:.])(${HOUR})\\s*-?ish\\b`), "at $1"],
  // "Tomorrow around 7", "around 7 pm", "around 7 tomorrow".
  [re(`(\\b${DAY},?\\s+)(?:around|about|roughly|like|maybe|say)\\s+(?=${SURE}|${HOUR}${THEN})`), "$1at "],
  [re(`(?<!\\b(?:it['\\u2019]?s|is|was|are|were|took|takes|cost|costs|only|just)\\s)\\b(?:around|about|roughly)\\s+(?=${SURE})`), "at "],
  [re(`\\baround\\s+(?=${HOUR}${THEN})`), "at "],
];
/** "Around 7 pm" is 7 PM. What he is telling somebody else keeps it as he said it, and is not put through this. */
export const roughHours = (line: string): string => HOURS.reduce((t, [is, to]) => t.replace(is, to), line);
