// HOW SPEECH IS WRITTEN DOWN (the speech box, 2026-10-31).
//
// Dave said "Dinner with Marco Thursday 7:00 PM" into the app on 2026-10-28
// and it was filed as a Note. The words arrived from transcription as
// "7 p.m.", and the capture rules only read "7pm" and "7:00 PM", so the line
// lost its time, read as an undated task, and the model filed it as a note.
// The failure was the spelling, not the hearing.
//
// This turns the ways speech-to-text spells things into the ways the rules
// already read them, and nothing else. It never guesses a value: "at seven"
// becomes "at 7", which still says no am or pm, and which seven that is stays
// for the reader to settle from the rest of the line. Typed lines pass through
// it too, so the same words read the same whichever way they came in.
//
// VOICE EQUALS TYPING (Dave, 26 December 2026: "if I can't just speak into the
// app and have it do these things then it's never going to be a real app").
// "Half past ten", "ten thirty", "from ten to eleven", "for an hour" and
// "1030" are all ways to say what a keyboard writes as 10:30 and 1 hour, so
// they are written that way here.

const NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MIN: Record<string, string> = { "o'clock": "00", oclock: "00", fifteen: "15", thirty: "30", "forty five": "45", "forty-five": "45" };
const WORD = Object.keys(NUM).join("|");

// ---- a clock said in words -------------------------------------------------

const HOUR = `\\d{1,2}|${WORD}`;
const hourOf = (w: string): number => NUM[w.toLowerCase()] ?? Number(w);
const isHour = (n: number) => n >= 1 && n <= 12;
/** The minutes people say after an hour. The first three stand by themselves ("ten thirty"); the rest only behind a word that leads to a clock. */
const SAID_MIN: Record<string, string> = {
  fifteen: "15", thirty: "30", "forty five": "45",
  "oh five": "05", ten: "10", twenty: "20", "twenty five": "25", "thirty five": "35", forty: "40", fifty: "50", "fifty five": "55",
};
const minutesOf = (w: string): string => SAID_MIN[w.toLowerCase().replace(/[-\s]+/g, " ")] ?? "00";
const ALONE_MIN = "fifteen|thirty|forty[- ]five";
const LED_MIN = "oh[- ]five|fifteen|twenty[- ]five|twenty|thirty[- ]five|thirty|forty[- ]five|forty|fifty[- ]five|fifty|ten";
const LEADS = "at|from|to|until|till|by|around|@";
/** What is counted is never a clock: "two fifteen minute breaks", "ten thirty pound plates", "one thirty five" (a weight). */
const NOT_COUNTED = `(?!\\s*(?:-|(?:${WORD}|am|pm|minutes?|mins?|seconds?|secs?|pounds?|lbs?|percent|%|dollars?|bucks|people|players|kids|reps?|miles?|yards?|feet|points?|games?|years?|days?|weeks?|hours?|words?|calories)\\b))`;
const DAY_WORD = "today|tonight|tomorrow|this|next|every|sun|mon|tue|wed|thu|fri|sat|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
/** What may stand behind a bare hour said as a word, and nothing else: "at seven tonight", never "at one of the fields". */
const AFTER_HOUR = `(?=\\s*(?:$|[,.;!?]|-\\s*(?:\\d|${WORD})|(?:to|till|until)\\s+(?:\\d|${WORD}|noon|midnight)|(?:on|for|with|and|then|in\\s+the|at|sharp|or|because|so|but|if|unless|before|after|no|wait|actually|sorry)\\b|(?:${DAY_WORD})))`;

const GROWS = /\b(?:rais(?:e|ed|ing)|went|gone|goes|jump(?:s|ed)?|drop(?:s|ped)?|increas(?:e|ed|es)|lower(?:s|ed)?|grew|grow(?:s|n)?|cut|climb(?:s|ed)?|score|won|lost|bench(?:ed)?|squat(?:ted)?)\b[^,.;]{0,30}$/i;
/** "Half past ten", "ten thirty", "seven o'clock", "from ten to eleven", "at 1030", "noon to 2": written the way a keyboard writes them. */
export function clocksSaid(line: string): string {
  let t = line;
  t = t.replace(new RegExp(`\\b(?:a\\s+)?(half|quarter)\\s+(past|after|to|till|of)\\s+(${HOUR})(\\s*(?:am|pm))?\\b`, "gi"), (all, part: string, way: string, h: string, ap = "") => {
    const half = part.toLowerCase() === "half", on = /past|after/i.test(way), n = hourOf(h);
    if (!isHour(n) || (half && !on)) return all;
    return (on ? `${n}:${half ? "30" : "15"}` : `${n === 1 ? 12 : n - 1}:45`) + ap.trim();
  });
  t = t.replace(new RegExp(`(\\b(?:${LEADS})\\s+)(five|ten|twenty|twenty[- ]five|5|10|20|25)\\s+(?:past|after)\\s+(${HOUR})\\b`, "gi"), (all, lead: string, m: string, h: string) => {
    const mins = m.toLowerCase() === "five" ? "05" : /^\d/.test(m) ? m.padStart(2, "0") : minutesOf(m);
    return isHour(hourOf(h)) ? `${lead}${hourOf(h)}:${mins}` : all;
  });
  // "Ten thirty" by itself, and any minutes at all behind a word that leads to a clock ("at six twenty").
  const said = (lead: string, h: string, m: string, all: string) => (isHour(hourOf(h)) ? `${lead}${hourOf(h)}:${minutesOf(m)}` : all);
  t = t.replace(new RegExp(`\\b(${HOUR})[\\s-]+(${ALONE_MIN})\\b${NOT_COUNTED}`, "gi"), (all, h: string, m: string) => said("", h, m, all));
  t = t.replace(new RegExp(`(\\b(?:${LEADS})\\s+)(${WORD})[\\s-]+(${LED_MIN})\\b${NOT_COUNTED}`, "gi"), (all, lead: string, h: string, m: string) => said(lead, h, m, all));
  t = t.replace(new RegExp(`\\b(${HOUR})\\s*o['\\u2019]?\\s?clock\\b`, "gi"), (all, h: string) => (isHour(hourOf(h)) ? `${hourOf(h)}:00` : all));
  // "At seven", "from ten". "One by one", "a two by four" and "look at one" are not clocks.
  t = t.replace(new RegExp(`(?<!\\b(?:${HOUR}|look|looks|looking|looked|aim|aimed)\\s)(\\b(?:at|from|until|till|by|around|@)\\s+)(${WORD})\\b${AFTER_HOUR}`, "gi"), (_m, lead: string, h: string) => `${lead}${hourOf(h)}`);
  // "Remind me at nine to call the bank" was a task called "Nine to Call the Bank", with no time on it (27 December 2026). "At one to one" is a meeting.
  t = t.replace(new RegExp(`(?<!\\b(?:${HOUR}|look|looks|looking|looked|aim|aimed)\\s)(\\b(?:at|by|around|@)\\s+)(${WORD})\\b(?=\\s+(?:to\\s+(?!(?:\\d|(?:${WORD}|noon|midnight|the|an?|my|our|his|her|their|its)\\b))[a-z]|(?:now|instead|about|please|not)\\b))`, "gi"), (_m, lead: string, h: string) => `${lead}${hourOf(h)}`);
  // "Move practice to five". "Switch to one of the others" is no time.
  t = t.replace(new RegExp(`(\\b(?:move|push|bump|shift|change|switch|reschedule|resched)\\b[^,.;?\\d]{1,50}?\\s+to\\s+)(${WORD})\\b${AFTER_HOUR}`, "gi"), (_m, lead: string, h: string) => `${lead}${hourOf(h)}`);
  // "At 6, no wait, seven": the hour he changed it to is as much an hour as the one he said first.
  t = t.replace(new RegExp(`(\\b\\d{1,2}(?::[0-5]\\d)?\\s*(?:am|pm)?[,.\\s]+(?:(?:oh|no|nah|wait|actually|sorry|make\\s+(?:it|that)|i\\s+mean|i\\s+meant|scratch\\s+that|my\\s+bad|or\\s+rather)\\b[,.\\s]*)+(?:at\\s+)?)(${WORD})\\b${AFTER_HOUR}`, "gi"), (_m, lead: string, h: string) => `${lead}${hourOf(h)}`);
  // The two ends of a stretch: "ten to 11am", "ten to eleven", "5 to seven". "One to one" is a meeting, not an hour.
  // "Move the second one to 3": one of what he was shown, and no hour.
  t = t.replace(new RegExp(`(?<!\\b(?:first|second|third|fourth|fifth|last|next|that|this|other|which|early|earlier|late|later|same)\\s+(?=one\\b))(?<!\\b(?:move|push|bump|shift|change|switch|make|set|put|reschedule)\\s[^,.;?\\d]{1,50}\\s(?=one\\b))\\b(${WORD})(\\s*(?:-|to|till|until)\\s*)(?=\\d{1,2}(?::[0-5]\\d)?\\s*(?:am|pm)\\b|(?:\\d{1,2}(?!\\d)|(?:${WORD})\\b)${NOT_COUNTED})`, "gi"), (all, h: string, to: string, at: number, whole: string) => {
    const next = new RegExp(`^(\\d{1,2}(?!\\d)|(?:${WORD})\\b)`, "i").exec(whole.slice(at + all.length))?.[1];
    return next && hourOf(next) !== hourOf(h) && isHour(hourOf(next)) ? `${hourOf(h)}${to}` : all;
  });
  t = t.replace(new RegExp(`(\\d(?::[0-5]\\d)?\\s*(?:am|pm)?\\s*(?:-|to|till|until)\\s*)(${WORD})\\b${AFTER_HOUR}`, "gi"), (_m, lead: string, h: string) => `${lead}${hourOf(h)}`);
  // "1030am", "1030 to 1230", "at 1030": the colon a phone or a transcript leaves out. A year, a price and an address are left alone.
  t = t.replace(/\b(0?[1-9]|1[0-2])([0-5]\d)\s*(am|pm)\b/gi, (_m, h: string, m: string, ap: string) => `${Number(h)}:${m}${ap.toLowerCase()}`);
  t = t.replace(/(?<![$\d:/.])\b(0?[1-9]|1[0-2])([0-5]\d)(\s*(?:-|\bto\b|\buntil\b|\btill\b)\s*)(0?[1-9]|1[0-2])([0-5]\d)\b(?![:\d%])/gi, (all, h: string, m: string, to: string, h2: string, m2: string) =>
    (/^(?:15|30|45)$/.test(m) || /^(?:15|30|45)$/.test(m2) ? `${Number(h)}:${m}${to}${Number(h2)}:${m2}` : all));
  // "Practice Friday 4 to 530", "430 to 6": only one end of it has minutes. "Went from 8 to 115" is no stretch of a day.
  t = t.replace(new RegExp(`(?<![$\\d:/.#-])\\b(0?[1-9]|1[0-2])(15|30|45)?(\\s*(?:-|\\bto\\b|\\buntil\\b|\\btill\\b)\\s*)(0?[1-9]|1[0-2])(15|30|45)?\\b(?![:\\d%])${AFTER_HOUR}`, "gi"), (all, h: string, m: string | undefined, to: string, h2: string, m2: string | undefined, at: number, whole: string) =>
    (!m === !m2 || GROWS.test(whole.slice(0, at)) || ((Number(h2) % 12) - (Number(h) % 12) + 12) % 12 > 8 || (h === h2 && !m2) ? all : `${Number(h)}${m ? `:${m}` : ""}${to}${Number(h2)}${m2 ? `:${m2}` : ""}`));
  t = t.replace(new RegExp(`(\\b(?:at|from|until|till|by)\\s+)(0?[1-9]|1[0-2])(15|30|45)\\b(?![:\\d%])${AFTER_HOUR}`, "gi"), (_m, lead: string, h: string, m: string) => `${lead}${Number(h)}:${m}`);
  // "10 30 to 12 30": a transcript that dropped both colons.
  t = t.replace(/(?<![$\d:/.])\b(0?[1-9]|1[0-2])\s([0-5][05])(\s*(?:-|\bto\b|\buntil\b|\btill\b)\s*)(0?[1-9]|1[0-2])\s([0-5][05])\b(?![:\d%])/gi, (_m, h: string, m: string, to: string, h2: string, m2: string) => `${Number(h)}:${m}${to}${Number(h2)}:${m2}`);
  t = t.replace(new RegExp(`(\\b(?:at|from|until|till)\\s+)(0?[1-9]|1[0-2])\\s([0-5][05])\\b(?![:\\d%])${AFTER_HOUR}`, "gi"), (_m, lead: string, h: string, m: string) => `${lead}${Number(h)}:${m}`);
  return t
    .replace(/\bnoon(\s*(?:-|\bto\b|\buntil\b|\btill\b)\s*\d)/gi, "12pm$1")
    .replace(/(\d(?::[0-5]\d)?\s*(?:am|pm)?\s*(?:-|\bto\b|\buntil\b|\btill\b)\s*)noon\b/gi, "$112pm");
}

// ---- a length said in words ------------------------------------------------

const LENGTH: Record<string, number> = { a: 1, an: 1, ...NUM, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, fifty: 50, sixty: 60, ninety: 90 };
const lengthOf = (w: string): number => LENGTH[w.toLowerCase().replace(/[-\s]+/g, " ")] ?? Number(w);
const SOME = "one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty[- ]five|forty|fifty|sixty|ninety";

/** "For an hour and a half", "for two hours", "a thirty minute call": the length in numbers. */
function lengthsSaid(line: string): string {
  return line
    .replace(/\bfor\s+(?:about\s+)?(?:a\s+)?half\s+(?:an?\s+)?hour\b/gi, "for 30 minutes")
    .replace(/\bfor\s+(?:about\s+)?(?:an?|one|1)\s+hour\s+and\s+a\s+half\b|\bfor\s+(?:about\s+)?(?:one|1)\s+and\s+a\s+half\s+hours?\b/gi, "for 90 minutes")
    .replace(/\bfor\s+(?:about\s+)?(two|three|four|five|six|[2-6])\s+and\s+a\s+half\s+hours\b/gi, (_m, n: string) => `for ${lengthOf(n) * 60 + 30} minutes`)
    .replace(new RegExp(`\\bfor\\s+(?:about\\s+)?(an?|one|two|three|\\d)\\s+hours?\\s+and\\s+(${SOME}|\\d{1,2})\\s+min(?:ute)?s?\\b`, "gi"), (_m, h: string, m: string) => `for ${lengthOf(h) * 60 + lengthOf(m)} minutes`)
    .replace(/\bfor\s+(?:about\s+)?a\s+couple\s+(?:of\s+)?hours\b/gi, "for 2 hours")
    .replace(/\bfor\s+(?:about\s+)?an?\s+hour\b/gi, "for 1 hour")
    .replace(new RegExp(`\\b(${SOME})[\\s-]+(hours?|minutes?|mins?)\\b`, "gi"), (_m, n: string, unit: string) => `${lengthOf(n)} ${unit.toLowerCase()}`);
}

// ---- a day of the month said in words --------------------------------------

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const ORDINAL: Record<string, number> = Object.fromEntries([
  ...ORDINALS.map((w, i) => [w, i + 1] as const), ...ORDINALS.slice(0, 9).map((w, i) => [`twenty ${w}`, i + 21] as const), ["thirtieth", 30] as const, ["thirty first", 31] as const,
]);
const ORDINAL_WORD = `(?:twenty|thirty)[- ](?:${ORDINALS.slice(0, 9).join("|")})|${ORDINALS.join("|")}|thirtieth`;
const MONTH_WORD = "january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec";
const nth = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const dayOf = (w: string): number | undefined => ORDINAL[w.toLowerCase().replace(/[-\s]+/g, " ")];

/** From the fourth on, "the fourteenth" by itself is a day; "the first", "the second" and "the third" are as often the first of some things, and need a word in front. */
const LATER_ORDINAL = `(?:twenty|thirty)[- ](?:${ORDINALS.slice(0, 9).join("|")})|${ORDINALS.slice(3).join("|")}|thirtieth`;
const AFTER_DAY = "(?=\\s*(?:$|[,.;!?]|(?:at|from|to|for|with|and|then|or|instead|please|in\\s+the|around|same|(?:be)?cause|cuz|so|but)\\b))";
const MOVES = "(?:moved?|push(?:ed)?|bump(?:ed)?|shift(?:ed)?|changed?|switch(?:ed)?|rescheduled?|slide|slid|scoot|kick(?:ed)?|put|set|make)";
/** "January fifth", "the fifth of January", "on the thirtieth", "move it to the fourteenth". "The first practice", "the second floor" and "in the fourth" are not days. */
export function daysSaid(line: string): string {
  const on = (all: string, lead: string, o: string) => (dayOf(o) ? `${lead}${nth(dayOf(o)!)}` : all);
  return line
    .replace(new RegExp(`\\b(${MONTH_WORD})\\s+(?:the\\s+)?(${ORDINAL_WORD})\\b`, "gi"), (all, mon: string, o: string) => (dayOf(o) ? `${mon} ${nth(dayOf(o)!)}` : all))
    .replace(new RegExp(`\\b(${ORDINAL_WORD})(\\s+of\\s+(?:${MONTH_WORD})\\b)`, "gi"), (all, o: string, of: string) => (dayOf(o) ? `${nth(dayOf(o)!)}${of}` : all))
    .replace(new RegExp(`(\\b(?:on|by|until|till|through|thru|before|since|day|(?:week(?:end)?|night|morning|evening)\\s+of)\\s+the\\s+)(${ORDINAL_WORD})\\b${AFTER_DAY}`, "gi"), on)
    .replace(new RegExp(`(\\b${MOVES}\\b[^,.;?]{1,60}?\\s(?:to|for|from)\\s+the\\s+)(${ORDINAL_WORD})\\b${AFTER_DAY}`, "gi"), on)
    .replace(new RegExp(`(?<!\\b(?:in|of|hit|hits|hitting|bat|bats|batting|hole|round|grade)\\s)(\\bthe\\s+)(${LATER_ORDINAL})\\b${AFTER_DAY}`, "gi"), on);
}

export function normalizeSpoken(line: string): string {
  let t = line;
  // HOW A PHONE IS TYPED ON (10/10 item 07): "tmrw", "2nite". Read as the day they stand for; `raw` keeps what he wrote, and a
  // shorthand that is not a day or a time ("w/") is his spelling and stays in the title.
  t = t.replace(/\b(?:tmrw|tmw|tmr|tomm?or+ow|tomorow|2morrow|2moro)\b/gi, "tomorrow").replace(/\b(?:2nite|tonite)\b/gi, "tonight");
  // "7 p.m.", "7 p. m.", "7 P.M" -> "7 pm". Only after a digit or a number
  // word, so "a.m." elsewhere in a sentence is left alone.
  t = t.replace(/(\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|o'?clock|fifteen|thirty|forty[- ]five))\s*([ap])\.\s?m\b\.?/gi, (_m, a: string, b: string) => `${a} ${b.toLowerCase()}m`);
  // "seven pm", "seven thirty pm", "seven o'clock pm" -> "7pm", "7:30pm".
  t = t.replace(new RegExp(`\\b(${WORD})(?:[\\s-]+(o'?clock|fifteen|thirty|forty[- ]five))?\\s*(am|pm)\\b`, "gi"), (_m, h: string, mm: string | undefined, ap: string) => {
    const hour = NUM[h.toLowerCase()]!;
    const minutes = mm ? MIN[mm.toLowerCase().replace(/^oclock$/, "o'clock")] ?? "00" : "00";
    return minutes === "00" ? `${hour}${ap.toLowerCase()}` : `${hour}:${minutes}${ap.toLowerCase()}`;
  });
  // "7 30 pm" (a transcript that dropped the colon) -> "7:30 pm".
  // "Saturday Jan 9 10am scrimmage" is the ninth at ten, never ten past nine (2 January 2027).
  t = t.replace(/(?<!\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s(?:the\s)?)(?<![\d/.:-])\b(\d{1,2})\s(\d{2})\s*(am|pm)\b/gi, (_m, h: string, mm: string, ap: string) => (Number(mm) < 60 ? `${h}:${mm} ${ap.toLowerCase()}` : _m));
  // "42 dollars", "42 bucks", "42.50 dollars" -> "$42". Money said aloud.
  t = t.replace(/\b(\d+(?:\.\d{1,2})?)\s*(?:dollars?|bucks)\b/gi, (_m, n: string) => `$${n}`);
  return daysSaid(lengthsSaid(clocksSaid(t)));
}

// THE PART OF THE DAY A REMINDER NAMES ("remind me tomorrow morning"). Read
// only on the reminder lane, where a time is required and "morning" can only
// mean one clock. Morning is the person's own setting (tasks/quickReminder),
// passed in so this file stays pure; the others are fixed and said on the
// receipt, so a wrong one is seen and changed.
export function partOfDayTime(lower: string, morning = "08:00"): { hhmm: string; text: string } | null {
  const m = lower.match(/\b(?:(?:this|tomorrow|in the)\s+)?(morning|afternoon|evening|tonight|night)s?\b/);
  if (!m) return null;
  const word = m[1]!;
  const hhmm = word === "morning" ? morning : word === "afternoon" ? "14:00" : word === "evening" ? "18:00" : "20:00";
  // "tomorrow" stays in the line so the day read still finds it; only the
  // part-of-day word is the time's own text.
  const text = m[0].replace(/^(?:tomorrow)\s+/, "");
  return { hhmm, text };
}
