// WHEN A LINE SAYS (26 December 2026). The day, the clock, the stretch and the
// repeat inside one sentence, read in code so the date is never a guess.
//
// Dave told the chat "Tomorrow I have an elite squad workout from 10:30 to
// 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30" and it could not
// put either on his calendar. His words: "Things like this are just
// unacceptable these are basic functions of the app". So every ordinary way
// of saying when is read here, once, for the chat, the capture box and a
// paste: "January 5th", "the 30th", "two weeks from Saturday", "Thursday
// through Sunday", "Monday, Wednesday and Friday", "5 to 7", "9 tomorrow",
// "every other Saturday", "until March 3rd".
//
// Three rules hold all of it:
//   - A number that counts something is never a clock and never a day ("5 to
//     7 players", "email Jan 4 times").
//   - Every hit carries the exact text it matched, so the title loses those
//     words and no others (PLUMB-F-05, 2026-09-05).
//   - AM or PM that was not said is settled from the rest of the sentence,
//     his day and his own calendar (`settle`), and what is still open says so.
//
// Pure. The text given to every read here is lower case and has been through
// normalizeSpoken, so "half past ten" is already "10:30".

import type { Recurrence, RepeatRule } from "../notes/types";
import { addDays, addMinutes } from "../schedule/calendar";
import { firstNth } from "../shared/rhythm";
import { holidaysIn, nthWeekday } from "../shared/holidays";

// ---- days ------------------------------------------------------------------

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const FULL = WEEKDAYS.join("|");
/** The short names that are no other word of English, so they are a day with or without a clock. */
const SAFE = `${FULL}|tues|weds|thurs?|fri`;
/** "sat", "sun", "mon" and "wed" are ordinary English words, so the short names are a day only beside a clock. */
const ABBREV = ["sun", "mon", "tues?", "weds?", "thu(?:rs?)?", "fri", "sat"];
const SHORT = `${FULL}|${ABBREV.join("|")}`;
const MONTHS: string[][] = [
  ["january", "jan"], ["february", "feb"], ["march", "mar"], ["april", "apr"], ["may"], ["june", "jun"], ["july", "jul"], ["august", "aug"],
  ["september", "sept", "sep"], ["october", "oct"], ["november", "nov"], ["december", "dec"],
];
export const MONTH = MONTHS.flat().join("|");
/** The month a name or its short form is, 0 to 11. */
export const monthOf = (word: string) => MONTHS.findIndex((n) => n.includes(word));
const PART = "(?:\\s+(?:morning|afternoon|evening|night)(?:['\\u2019]s)?)?";

const dow = (day: string) => new Date(day + "T00:00:00").getDay();
const weekdayOf = (word: string) => WEEKDAYS.findIndex((d) => d.startsWith(word.slice(0, 3)));
const pad = (n: number) => String(n).padStart(2, "0");
/** A real date or nothing: February the 30th is refused, never rolled into March. */
export function dateOf(y: number, month: number, day: number): string | null {
  const d = new Date(y, month, day);
  return month >= 0 && month < 12 && d.getMonth() === month && d.getDate() === day ? `${y}-${pad(month + 1)}-${pad(day)}` : null;
}

// PLUMB-F-05: "email Jan 4 times" is a count, not January the 4th, and Jan is
// a person. A number that is doing the work of a quantity cannot also be a
// day of the month.
export const COUNTED = /^\s*(?:times?|more|people|others|items?|things?|weeks?|days?|hours?|minutes?|months?|years?|miles?|laps?|reps?|sets?|am|pm)\b/;
/** "On the 2nd floor", "the 5th grade": an ordinal that is part of a thing's name. */
const ORDINAL_THING = /^\s*(?:floor|grade|graders?|street|st\b|ave|avenue|inning|half|quarter|period|hole|round|set|rep|time|try|place|game|practice|session|lesson|meeting|week|day|one|team|court|field|row|seat|birthday|anniversary|person|kid|group|line|page|chapter)\b/;

const SMALL: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, "forty-five": 45, fifty: 50, "a couple": 2, "a couple of": 2 };
const HOW_MANY = "\\d{1,3}(?:\\.\\d)?|" + Object.keys(SMALL).sort((a, b) => b.length - a.length).join("|");
const countOf = (word: string) => SMALL[word] ?? parseFloat(word);

/** One day a line names, or a stretch or a list of them, with the exact words. */
export interface DayHit {
  iso: string;
  text: string;
  at: number;
  end: number;
  /** The last day of a stretch ("Thursday through Sunday", "this weekend"). */
  through?: string;
  /** The other days of a list ("Monday, Wednesday and Friday"). */
  more?: string[];
  /** "Last Friday": a day gone by. Money reads it; nothing is ever planned on it. */
  past?: true;
  /** The weekday and the date he said do not agree ("Friday the 3rd", a Saturday). Both, for him to pick. */
  clash?: readonly [string, string];
}

interface Raw { iso: string; at: number; end: number; kind: "near" | "weekday" | "date"; wd?: number; how?: string; past?: true; through?: string; /** The other day the same words are said of. */ or?: string }

function weekdayDate(today: string, i: number, how: string): string {
  // "Next Friday" is the Friday of next week everywhere in the app (messages/meetingRead.ts reads it the same way); a bare Friday is
  // the coming one, and "this Friday" said on a Friday is today.
  const now = dow(today), ahead = (i - now + 7) % 7;
  if (how === "last") return addDays(today, -(((now - i + 7) % 7) || 7));
  if (how === "next") return addDays(today, (((8 - now) % 7) || 7) + ((i + 6) % 7));
  return addDays(today, how === "this" ? ahead : ahead || 7);
}
/** The first such weekday after a day already named: "next Monday and Wednesday", "Thursday through Sunday". */
const weekdayAfter = (from: string, i: number) => addDays(from, ((i - dow(from) + 7) % 7) || 7);

/** A date with no year is the next time it comes round; yesterday's is still yesterday's. */
function comingDate(today: string, month: number, day: number, year?: number): string | null {
  const y = Number(today.slice(0, 4));
  const d = dateOf(year ?? y, month, day);
  // February 29, once this February has gone, is next year's when next year has one.
  if (!d && !year && month < Number(today.slice(5, 7)) - 1) return dateOf(y + 1, month, day);
  return !d || year || d >= addDays(today, -1) ? d : dateOf(y + 1, month, day);
}
/** "Dentist December 20 at 3", said on the 26th: the one just gone, or a year from now. Not worth a guess either way. */
const justGone = (today: string, on: string, year?: string): { or?: string } => { const was = `${Number(on.slice(0, 4)) - 1}${on.slice(4)}`; return !year && was < today && was >= addDays(today, -45) ? { or: was } : {}; };
function comingMonthDay(today: string, day: number, ahead = 0): string | null {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
  const at = (k: number) => dateOf(y + Math.floor((m + k) / 12), (m + k) % 12, day);
  const first = at(ahead);
  return ahead || (first && first >= today) ? first : at(1);
}

/** "5 January", the way much of the world writes it. Never a clock before a month that is also a word or a name ("at 5 may be late"). */
const DAY_FIRST = `(?<!(?:\\b(?:at|from|to|till|until|for|around|by)\\s|[:$#/.\\d-]))\\b(\\d{1,2})\\s+(${MONTH})\\b\\.?(?:,?\\s+(20\\d{2})\\b)?(?=\\s*(?:$|[,.;!?)]|(?:at|from|with|to|for|and|then|around|by)\\b|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)\\b|\\d{1,2}:\\d{2}\\b))`;
/** The same said month first, for the readers that split a line on its clock before its day is read: "remind me 5 January at 11" was read as 5 o'clock. */
export const monthFirst = (line: string): string => line.replace(new RegExp(DAY_FIRST, "gi"), (all, d: string, m: string, y?: string) => (Number(d) >= 1 && Number(d) <= 31 ? `${m} ${d}${y ? `, ${y}` : ""}` : all));

/** A named day standing as when: led to by a word that leads to a day, or with nothing after it but a clock, a person or the end. */
const isDay = (before: string, after: string): boolean => {
  // "Gifts for Christmas" says what they are for; "dinner for Christmas at 5" says when.
  if (/\bfor\s+$/.test(before) && !/^\s*(?:at\s+)?\d/.test(after)) return false;
  if (/\b(?:happy|merry|about|regarding|after|since|of|like|than|the)\s+$/.test(before) && !/\bday\s+(?:after|before)\s+$|(?:day|weeks?)\s+after\s+$/.test(before)) return false;
  if (/^\s*(?:$|[,.;!?)]|\d|(?:at|from|around|noon|midnight|until|till)\b)/.test(after)) return true;
  return /\b(?:on|by|before|until|till|through|this|next|coming)\s+$/.test(before) ? !/^['\u2019]s\b/.test(after) && !/^\s*(?:break|week|weekend|party|parties|shopping|presents?|gifts?|cards?|tree|lights|cookies)\b/.test(after) : /^\s*(?:with|and|then|in\s+the)\b/.test(after) && /\S\s+$/.test(before);
};

// "Ran 40 miles in 3 days" says how long, "call Kim back in 3 days" says when.
const WAS = /\b(?:ran|lost|gained|did|took|made|finished|won|played|drove|read|wrote|walked|was|were|had|been|spent|paid)\b/;

function rawDays(lower: string, today: string, hasTime: boolean): Raw[] {
  const raw: Raw[] = [];
  const names = hasTime ? SHORT : SAFE;
  const each = (src: string, read: (m: RegExpMatchArray) => Omit<Raw, "at" | "end"> | null) => {
    for (const m of lower.matchAll(new RegExp(src, "g"))) {
      const hit = read(m);
      if (hit) raw.push({ ...hit, at: m.index!, end: m.index! + m[0].trimEnd().length });
    }
  };
  each(`\\b(?:the\\s+)?day after tomorrow\\b${PART}`, () => ({ iso: addDays(today, 2), kind: "near" }));
  each(`\\b(${HOW_MANY})\\s+(days?|weeks?)\\s+from\\s+(?:(this|next)\\s+)?(today|now|tomorrow|${FULL})\\b${PART}`, (m) => {
    const from = m[4] === "today" || m[4] === "now" ? today : m[4] === "tomorrow" ? addDays(today, 1) : weekdayDate(today, weekdayOf(m[4]!), m[3] ?? "");
    return { iso: addDays(from, Math.round(countOf(m[1]!) * (m[2]!.startsWith("w") ? 7 : 1))), kind: "near" };
  });
  each(`\\bin\\s+(${HOW_MANY})\\s+(days?|weeks?|months?)\\b(?!\\s+(?:of|from))`, (m) => {
    if (WAS.test(lower.slice(0, m.index))) return null;
    const n = Math.round(countOf(m[1]!));
    if (!m[2]!.startsWith("m")) return { iso: addDays(today, n * (m[2]!.startsWith("w") ? 7 : 1)), kind: "near" };
    const on = comingMonthDay(today, Number(today.slice(8)), n);
    return on ? { iso: on, kind: "near" } : null;
  });
  each(`\\btomorrow(?:['\\u2019]s)?\\b${PART}`, () => ({ iso: addDays(today, 1), kind: "near" }));
  each(`\\b(?:today|tonight)(?:['\\u2019]s)?\\b|\\bthis (?:morning|afternoon|evening)(?:['\\u2019]s)?\\b`, () => ({ iso: today, kind: "near" }));
  // "The tournament weekend" is what it is called, and no day anybody said.
  each(`(?:\\b(this|next|the)\\s+|(?<=^|\\b(?:by|on|over|for|until|till|before|after|all|each|and|or|coming)\\s))weekend\\b(?!\\s+(?:bag|trip))`, (m) => {
    const now = dow(today), sat = m[1] === "next" ? weekdayDate(today, 6, "next") : now === 0 ? today : addDays(today, 6 - now);
    return { iso: sat, kind: "near", through: now === 0 && m[1] !== "next" ? today : addDays(sat, 1) };
  });
  each(`\\bnext week(?:\\s+on)?\\s+(${names})\\b${PART}`, (m) => ({ iso: weekdayDate(today, weekdayOf(m[1]!), "next"), kind: "weekday", wd: weekdayOf(m[1]!), how: "next" }));
  // "He's coming Thursday": the coming is what he does, not which Thursday.
  each(`\\b(?:(this coming|this upcoming|the coming|(?<!(?:['\\u2019](?:s|re|m)|\\b(?:is|are|am|was|were|be|not|keeps?))\\s)coming|upcoming|this|next|last|this past)\\s+)?(${names})(?:['\\u2019]s)?${PART}(?:\\s+(?:of\\s+)?(next week))?\\b`, (m) => {
    const wd = weekdayOf(m[2]!), how = m[3] ? "next" : /^last$|past$/.test(m[1] ?? "") ? "last" : /coming$/.test(m[1] ?? "") ? "" : m[1] ?? "";
    return { iso: weekdayDate(today, wd, how), kind: "weekday", wd, how, ...(how === "last" ? { past: true as const } : {}) };
  });
  // "aug 20", "august 20th, 2027", "the 5th of january", "5th january"
  each(`\\b(${MONTH})\\.?\\s+(?:the\\s+)?(\\d{1,2})(st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b(?!:)`, (m) => {
    if (!m[3] && !m[4] && COUNTED.test(lower.slice(m.index! + m[0].length))) return null;
    const on = comingDate(today, MONTHS.findIndex((n) => n.includes(m[1]!)), Number(m[2]), m[4] ? Number(m[4]) : undefined);
    return on ? { iso: on, kind: "date", ...justGone(today, on, m[4]) } : null;
  });
  each(`\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\s+(?:of\\s+)?(${MONTH})\\b(?:,?\\s+(20\\d{2})\\b)?`, (m) => {
    const on = comingDate(today, MONTHS.findIndex((n) => n.includes(m[2]!)), Number(m[1]), m[3] ? Number(m[3]) : undefined);
    return on ? { iso: on, kind: "date", ...justGone(today, on, m[3]) } : null;
  });
  each(DAY_FIRST, (m) => {
    const on = comingDate(today, monthOf(m[2]!), Number(m[1]), m[3] ? Number(m[3]) : undefined);
    return on ? { iso: on, kind: "date", ...justGone(today, on, m[3]) } : null;
  });
  // "The first Monday in February", "the last Friday of next month", "the last day of June".
  each(`\\b(?:the\\s+)?(${NTHS}|fifth|5th)\\s+(${FULL}|day)\\s+(?:of|in)\\s+(${MONTH}|(?:this|next)\\s+month)\\b(?:,?\\s+(20\\d{2})\\b)?`, (m) => {
    if (m[2] === "day" && m[1] !== "last" && nthOf(m[1]!) !== 1) return null;
    const n = /^(?:fifth|5th)$/.test(m[1]!) ? 5 : nthOf(m[1]!), y = Number(today.slice(0, 4)), rel = /month$/.test(m[3]!), month = rel ? Number(today.slice(5, 7)) - 1 + (m[3]!.startsWith("next") ? 1 : 0) : monthOf(m[3]!);
    const at = (year: number) => { const yy = year + Math.floor(month / 12), mm = month % 12; return m[2] === "day" ? (n < 0 ? dateOf(yy, mm, new Date(yy, mm + 1, 0).getDate()) : dateOf(yy, mm, 1)) : nthWeekday(yy, mm, weekdayOf(m[2]!), n); };
    const here = at(m[4] ? Number(m[4]) : y), on = here && (m[4] || rel || here >= today) ? here : m[4] || rel ? null : at(y + 1);
    return on ? { iso: on, kind: "date" } : null;
  });
  // "Dinner with Kim New Year's Day at 6pm": a day with a name (shared/holidays.ts). "Buy Christmas presents" and "Halloween party" are what a thing is.
  for (const h of holidaysIn(lower, today)) {
    const after = lower.slice(h.end), part = /^\s+(?:morning|afternoon|evening|night)\b/.exec(after)?.[0] ?? "", before = lower.slice(0, h.at);
    if (!isDay(before, after.slice(part.length))) continue;
    // "New Year's" by itself is said of the night and of the day, and which one is his to say.
    const both = h.name === "New Year\u2019s Day" && !/day$/.test(lower.slice(h.at, h.end));
    raw.push({ iso: h.iso, at: h.at, end: h.end + part.length, kind: "date", ...(both && !part ? { or: addDays(h.iso, -1) } : {}) });
  }
  // "8/20" and "8/20/27". "24/7" and "1/2 an hour" are not days.
  each("(?<![\\d/])(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{4}|\\d{2}))?(?![\\d/])(?!\\s*(?:an?\\s+)?(?:hours?|hrs?|minutes?|mins?|miles?|cups?|off|of|price)\\b)", (m) => {
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined;
    const on = comingDate(today, Number(m[1]) - 1, Number(m[2]), year);
    return on ? { iso: on, kind: "date", ...justGone(today, on, m[3]) } : null;
  });
  each("\\b(20\\d{2})-(\\d{2})-(\\d{2})\\b", (m) => { const on = dateOf(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return on ? { iso: on, kind: "date" } : null; });
  // "On the 1st", "the 30th at 2": a day of the month, the next time it comes round. Rent is written this way.
  each("\\bthe\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?:\\s+of\\s+(this|next|the)\\s+month)?", (m) => {
    const before = lower.slice(0, m.index), after = lower.slice(m.index! + m[0].length);
    const led = /\b(?:on|by|until|till|through|thru|before|due|is|it['\u2019]?s|day)\s+$/.test(before) && !ORDINAL_THING.test(after);
    if (!led && !/^\s*(?:$|[,.;!?)\-\u2013]|\d|(?:at|from|to|through|thru|until|till|and|with|for|around|by|of)\b)/.test(after)) return null;
    const on = comingMonthDay(today, Number(m[1]), m[2] === "next" ? 1 : 0);
    return on ? { iso: on, kind: "date" } : null;
  });
  // "The day after Christmas", "the Friday before the 5th", "two weeks before January 30": counted from the day beside it, and not that day.
  for (const h of raw) {
    const m = new RegExp(`(?:\\b(?:the\\s+)?(day|${FULL})|\\b(${HOW_MANY})\\s+(days?|weeks?))\\s+(after|before)\\s+(?:the\\s+)?$`).exec(lower.slice(0, h.at));
    if (!m || h.kind === "near" || /^['\u2019]s\s+[a-z]/.test(lower.slice(h.end))) continue;
    const way = m[4] === "after" ? 1 : -1, wd = m[1] && m[1] !== "day" ? weekdayOf(m[1]) : null;
    const by = wd !== null ? way * ((((wd - dow(h.iso)) * way + 7) % 7) || 7) : way * (m[1] ? 1 : Math.round(countOf(m[2]!) * (m[3]!.startsWith("w") ? 7 : 1)));
    h.iso = addDays(h.iso, by); h.at = m.index; h.kind = "date"; delete h.or; delete h.wd;
  }
  raw.sort((a, b) => a.at - b.at || b.end - a.end);
  const out: Raw[] = [];
  for (const h of raw) if (!out.length || h.at >= out[out.length - 1]!.end) out.push(h);
  return out;
}

/** JUST AFTER MIDNIGHT THE DAY HE NAMES IS THE ONE THAT HAS BEGUN (26 December 2026): "am I free Thursday afternoon", asked at two minutes past
 *  twelve on a Thursday, is asked on Wednesday night. A bare weekday is otherwise the next one. His own words are kept as he said them; only
 *  the reading of the day changes. */
// "Email Josh about Friday" is what it is about, and not when: at ten past midnight on a Friday it was saved as Email Josh About Today (1 January 2027).
export function sameNight(text: string, today: string, now?: string, swapped?: (his: string, ours: string) => void): string {
  if (!now || now >= "05:00") return text;
  const i = dow(today), full = WEEKDAYS[i]!;
  // A short day can sit on either side of its clock. A time elsewhere in the sentence must not turn "sat" or "sun" into a day.
  const clock = String.raw`(?:\d{1,2}(?::\d{2})?\s*[ap]\.?m?\b|\d{1,2}:\d{2}\b|noon\b|midnight\b|at\s+\d{1,2}\b)`;
  const name = String.raw`(?:${full}|${ABBREV[i]}(?=,?\s+(?:at\s+)?${clock})|(?<=\b${clock},?\s+(?:on\s+)?(?:this\s+)?)${ABBREV[i]})`;
  return text.replace(new RegExp(`(?<!\\b(?:next|last|every|each|other|past|coming|until|through|to|and)\\s+)(?<!(?<!\\b(?:what|how)\\s+)\\babout\\s+)\\b(?:on\\s+)?(?:this\\s+)?${name}(?:\\s+(morning|afternoon|evening|night))?\\b(?!s\\b|['\u2019]s\\s*$|\\s+(?:and|through|to|next)\\b)`, "gi"),
    (his: string, part?: string) => { const ours = !part ? "today" : /night/i.test(part) ? "tonight" : `this ${part.toLowerCase()}`; swapped?.(his, ours); return ours; });
}

/** THE DAY IS READ OUR WAY AND KEPT HIS (1 January 2027). "Today" is only how the line is read after midnight: what is saved says the day he said, so "email
 *  Josh re Friday" is never Email Josh Re Today. Where he said "today" himself it is left alone, for there is no telling the two apart. */
export function hisDayBack(title: string, said: string, today: string, now?: string): string {
  const swaps: [string, string][] = [];
  sameNight(said, today, now, (his, ours) => swaps.push([his, ours]));
  return swaps.reduce((out, [his, ours]) => {
    const re = new RegExp(`\\b${ours}\\b`, "i");
    return re.test(said) ? out : out.replace(re, (is) => (/^[A-Z]/.test(is) ? his.replace(/(^|\s)([a-z])/g, (_m, gap: string, c: string) => gap + c.toUpperCase()) : his));
  }, title);
}

const THROUGH = /^\s*(?:-|\u2013|to|through|thru|until|till|and through)\s*(?:the\s+)?$/;
const LISTED = /^\s*(?:,\s*(?:and\s+)?|and\s+|&\s*|\/\s*|or\s+)(?:on\s+|the\s+)?$/;
const REST_OF_RANGE = /^\s*(?:-|\u2013|to|through|thru|until)\s*(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?::|\/|am\b|pm\b|\d))/;
const REST_OF_LIST = /^\s*(?:,\s*(?:and\s+)?|and\s+|&\s*)(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/;

/** "January 5, 7 and 9", "Jan 5th, 7th, 9th": the rest of the days, the month said once. A number with a clock's word behind it is an hour. */
const DAYS_OF_IT = /^(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?)+\b(?!\s*(?::|\/|am\b|pm\b|\d|o['\u2019]?clock))/;
/** What the first of them looks like, and what says the last of them is a day and no hour: a clock further on, the end of the line, or a word that goes with a day. */
const A_DATE = new RegExp(`\\b(?:${MONTH})\\b|\\d(?:st|nd|rd|th)$`), DAYS_DONE = new RegExp(`\\b(?:at|from)\\s+\\d|@\\s*\\d|\\d\\s*(?:am|pm)\\b|\\bnoon\\b|^\\s*(?:$|[.!?]|(?:off|free|open|closed|out|away)\\b)`);
const NEXT_MONTH = new RegExp(`^\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*)(?:${MONTH})\\b`);
/** The days that follow the one he named: every one of them later in the same month. Null: what follows is an hour, a count or nothing. */
function restOfIt(first: string, text: string, after: string): { isos: string[]; end: number } | null {
  const m = A_DATE.test(text) ? DAYS_OF_IT.exec(after) : null, each = m ? [...m[0].matchAll(/\d{1,2}/g)].map((x) => Number(x[0])) : [];
  if (!m || !each.every((x, i) => x > (i ? each[i - 1]! : Number(first.slice(8))))) return null;
  const rest = after.slice(m[0].length), ordinal = (m[0].match(/\d(?:st|nd|rd|th)\b/g) ?? []).length === each.length;
  if (!(ordinal || NEXT_MONTH.test(rest) || (new RegExp(`\\b(?:${MONTH})\\b`).test(text) && (each.length > 1 ? /\band\b|&/.test(m[0]) || DAYS_DONE.test(rest) : /\band\b|&/.test(m[0]) && DAYS_DONE.test(rest))))) return null;
  const isos = each.map((x) => dateOf(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1, x));
  return isos.every((x): x is string => !!x) ? { isos, end: m[0].length } : null;
}

/** Every day the line names, in the order he said them. `hasTime` licenses the three-letter names. */
export function daysIn(lower: string, today: string, hasTime = false): DayHit[] {
  const out: (DayHit & { wd?: number; how?: string; or?: string; kind: Raw["kind"] })[] = [];
  for (const h of rawDays(lower, today, hasTime)) {
    const prev = out[out.length - 1];
    const gap = prev ? lower.slice(prev.end, h.at) : "";
    const grow = (end: number) => { prev!.end = end; prev!.text = lower.slice(prev!.at, end); };
    // "Wednesday the 30th", "Saturday, January 3rd", "tomorrow, Sunday": one day said twice. The date is the one that counts.
    if (prev && !prev.through && !prev.more && prev.kind !== h.kind && /^\s*[,(]?\s*(?:on\s+)?$/.test(gap)) {
      const [named, dated] = h.kind === "weekday" ? [h, prev] : [prev, h];
      const agree = named.kind === "weekday" ? dow(dated.iso) === named.wd : dated.iso === named.iso;
      if (!agree) prev.clash = [named.iso, dated.iso];
      prev.iso = dated.iso; prev.kind = "date"; prev.wd = dow(dated.iso);
      grow(h.end);
    } else if (prev && THROUGH.test(gap) && !prev.more && !h.past) {
      const to = h.kind === "weekday" ? weekdayAfter(prev.iso, h.wd!) : h.iso;
      if (to > prev.iso) { prev.through = to; grow(h.end); } else out.push({ ...h, text: lower.slice(h.at, h.end) });
    } else if (prev && !prev.through && !h.past && !prev.past && (LISTED.test(gap) || (/^\s+$/.test(gap) && prev.kind === "weekday" && h.kind === "weekday"))) {
      // "Monday, Tuesday and Wednesday", said on a Tuesday, are three days in a row: the Wednesday is the one after that Monday, and never tomorrow.
      const was = prev.more?.at(-1) ?? prev.iso, week = (d: number) => (d + 6) % 7, later = h.kind === "weekday" && !h.how && prev.kind === "weekday" && h.iso < was && week(h.wd!) > week(dow(was));
      (prev.more ??= []).push(later ? weekdayAfter(was, h.wd!) : h.kind === "weekday" && !h.how && prev.how === "next" ? weekdayAfter(prev.iso, h.wd!) : h.iso);
      grow(h.end);
    } else out.push({ ...h, text: lower.slice(h.at, h.end) });
    // "January 3rd to 5th", "Dec 28-30", "the 3rd and 4th": the month said once.
    const last = out[out.length - 1]!;
    if (h.kind !== "date" || last.through) continue;
    // "January 5, 7 and 9": three days of one month. "January 5, 7pm" is a day and a clock, and "January 9, 10 and 2" is no list of days.
    const also = restOfIt(last.iso, last.text, lower.slice(last.end));
    if (also) { (last.more ??= []).push(...also.isos); last.end += also.end; last.text = lower.slice(last.at, last.end); continue; }
    const rest = lower.slice(last.end), r = REST_OF_RANGE.exec(rest), l = r ? null : REST_OF_LIST.exec(rest);
    const n = Number((r ?? l)?.[1] ?? 0);
    if (n <= Number(last.iso.slice(8))) continue;
    const on = dateOf(Number(last.iso.slice(0, 4)), Number(last.iso.slice(5, 7)) - 1, n);
    if (!on) continue;
    if (r) last.through = on; else (last.more ??= []).push(on);
    last.end += (r ?? l)![0].length; last.text = lower.slice(last.at, last.end);
  }
  return out.map(({ wd: _w, how: _h, kind: _k, or, ...day }) => (or && !day.clash ? { ...day, clash: [or, day.iso] as const } : day));
}

/** The day a line is on: the first it names that is not gone by. */
export function matchDay(lower: string, today: string, hasTime: boolean): DayHit | null {
  return daysIn(lower, today, hasTime).find((d) => !d.past) ?? null;
}

/** His words from another day with "tomorrow", "tonight" and "Friday" as the dates they were when he said them. "Lunch with Kim tomorrow", asked at
 *  11:58 PM what time, and "1pm" said at 12:03: the lunch is still on the day he meant. */
export function datedFrom(words: string, said: string): string {
  const long = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return daysIn(words.toLowerCase(), said, true).filter((d) => !d.through && !d.more && !new RegExp(`\\b(?:${MONTH})\\b|\\d/\\d|\\b\\d{4}-`).test(d.text))
    .reduceRight((s, d) => s.slice(0, d.at) + s.slice(d.at, d.end).replace(/^((?:on\s+)?)[\s\S]*?((?:\s+(?:morning|afternoon|evening|night))?)$/i, (_a, _on, part: string) => long(d.iso) + part) + s.slice(d.end), words);
}

/** Resolve a day mention against today. Named weekdays mean the NEXT such day. */
export function resolveDay(lower: string, today: string, hasTime = false): string | null {
  return matchDay(lower, today, hasTime)?.iso ?? null;
}

// ---- repeats ---------------------------------------------------------------

export interface RepeatHit {
  recurrence: Recurrence;
  /** The weekdays it lands on, 0 = Sunday. With `nth`, the one weekday that is counted. */
  days?: number[];
  /** Every so many of its own unit: 2 on a weekly one is every other week, 12 on a monthly one is every year. */
  interval?: number;
  /** "The first Monday of the month": 1 to 4, -1 for the last. */
  nth?: number[];
  /** "The 1st and 15th of every month". 31 is the last day of it. */
  dates?: number[];
  /** More than once in the same day: "twice a day", "every 4 hours", "every morning and night". */
  daily?: { times: number } | { hours: number } | { parts: DayPartWord[] };
  text: string;
  /** A repeat nothing here has a shape for ("every few days", "three times a week"). It is never quietly made into something else. */
  odd?: true;
}
type DayPartWord = "morning" | "afternoon" | "evening" | "night";

// Each way between two days is written once: with two ways to read ", " a long list of days took twice as long for every day in it.
const JOIN = "(?:\\s*,\\s*(?:and\\s+)?|\\s*and\\s+|\\s*&\\s*|\\s*\\/\\s*|\\s+)";
// "Tues", "weds" and "thurs" are the short way to write one day, never more than one of it ("Tues 1/5 6pm practice", 2 January 2027).
const PLURAL = `(?:${FULL})s|(?:mon|fri|sat|sun)s`;
const TAIL = "(?:\\s+(?:morning|afternoon|evening|night)s?\\b)?";
const EVERY_LIST = new RegExp(`\\b(?:(?:on|every|each)\\s+)?(?:every|each)\\s+((?:${SHORT})(?:s)?(?:${JOIN}(?:every\\s+)?(?:${SHORT})s?)*)\\b${TAIL}`);
// Beside one that is ("mons and weds"), the short ones are every one of them too.
const PLURAL_LIST = new RegExp(`\\b(?:on\\s+)?((?:${PLURAL})(?:${JOIN}(?:${PLURAL}|tues|weds|thurs))*)\\b${TAIL}`);
// "Yoga Monday mornings", "Sunday nights": it is the part of the day that says there is more than one.
const PART_PLURAL = new RegExp(`\\b(?:on\\s+)?((?:${SHORT})(?:${JOIN}(?:${SHORT}))*)\\s+(?:mornings|afternoons|evenings|nights)\\b`);
// "Payroll on the 1st and 15th" is twice a month, every month, to anybody who has been paid that way. Two dates with a month beside them, or
// something people come to, are those two days.
const PAY_DATES = new RegExp(`(?<!\\b(?:${MONTH})\\.?\\s)\\b(?:on\\s+)?(?:the\\s+)?(?:(?:1st|first)\\s*(?:and|&)\\s*(?:the\\s+)?(?:15th|fifteenth)|(?:15th|fifteenth)\\s*(?:and|&)\\s*(?:the\\s+)?(?:30th|31st|last(?:\\s+day)?))\\b(?:\\s+(?:of\\s+)?(?:the|each|every)\\s+month\\b|(?!\\s+(?:of|day)\\b))`);
const EVERY_UNIT = new RegExp(`\\b(?:every|each)\\s+(?:single\\s+)?(day|morning|afternoon|evening|night|weekday|weekdays|weekend|weekends|week|month|quarter|year)\\b|\\b(daily|nightly|weekly|monthly|quarterly|yearly|annually|bi-?weekly|fortnightly)\\b|\\b(?:once|1x|one time)\\s+(?:an?|per|each|every)\\s+(day|week|month|quarter|year)\\b`);

// EVERY SO MANY, AND WHICH OF THE MONTH (26 December 2026). "Every 3 days", "every 6 weeks on Friday", "every other month", "the second and fourth
// Tuesday of the month", "the 1st and 15th of every month", "twice a day" and "every 4 hours" were each saved as every week, and said so to him
// as if they were right.
const STEPS: Record<string, number> = { other: 2, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const STEP = `(?:a\\s+)?couple(?:\\s+of)?|\\d{1,3}(?:st|nd|rd|th)?|${Object.keys(STEPS).join("|")}`;
const stepOf = (w: string): number => (/couple/.test(w) ? 2 : STEPS[w] ?? parseInt(w, 10));
const EVERY_STEP = new RegExp(`\\b(?:every|each)\\s+(${STEP})\\s+(days?|mornings?|afternoons?|evenings?|nights?|weekends?|months?|quarters?|years?|(?:${FULL})s?(?:${JOIN}(?:${FULL})s?)*)\\b${TAIL}`);
const EVERY_WEEKS = new RegExp(`\\b(?:every|each)\\s+(${STEP})\\s+weeks?\\b(?:\\s+(?:on\\s+)?((?:${FULL})s?(?:${JOIN}(?:${FULL})s?)*)\\b${TAIL})?`);
const NTHS = "first|1st|second|2nd|third|3rd|fourth|4th|last";
const nthOf = (w: string): number => (w === "last" ? -1 : /^\d/.test(w) ? parseInt(w, 10) : ["first", "second", "third", "fourth"].indexOf(w) + 1);
const NTH_LIST = `(?:${NTHS})(?:\\s*(?:,|and|&)\\s*(?:the\\s+)?(?:${NTHS}))*`;
const EVERY_MONTHS = `(?:every|each)\\s+(?:(${STEP})\\s+)?(?:months?|quarters?|years?)`;
const NTH_OF = new RegExp(`\\b(?:on\\s+)?(?:(?:the|every|each)\\s+)?(${NTH_LIST})\\s+(${FULL})s?\\s+(?:of|in)\\s+(?:the\\s+month\\b|${EVERY_MONTHS}\\b)`);
const NTH_AFTER = new RegExp(`\\b(?:monthly|${EVERY_MONTHS})\\s*,?\\s+on\\s+the\\s+(${NTH_LIST})\\s+(${FULL})s?\\b`);
const DATE_LIST = "\\d{1,2}(?:st|nd|rd|th)(?:\\s*(?:,|and|&)\\s*(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th))*|first(?:\\s+day)?|last\\s+day";
const DATES_OF = new RegExp(`\\b(?:(?:on|by|due)\\s+)?(?:the\\s+)?(${DATE_LIST})\\s+of\\s+${EVERY_MONTHS}\\b`);
const DATES_AFTER = new RegExp(`\\b(?:monthly|${EVERY_MONTHS})\\s*,?\\s+(?:on|by)\\s+(?:the\\s+)?(\\d{1,2}(?:st|nd|rd|th)(?:\\s*(?:,|and|&)\\s*(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th))+|last\\s+day)\\b`);
const datesOf = (w: string): number[] => (/^last/.test(w) ? [31] : /^first/.test(w) ? [1] : [...w.matchAll(/\d+/g)].map((m) => Number(m[0])).filter((n) => n >= 1 && n <= 31));
const HOW_OFTEN = "once|twice|(?:two|three|four|five|six|\\d)\\s*(?:x|times)";
const oftenOf = (w: string): number => (/^once/.test(w) ? 1 : /^twice/.test(w) ? 2 : STEPS[w.split(/[\sx]/)[0]!] ?? parseInt(w, 10));
const A_DAY = new RegExp(`\\b(${HOW_OFTEN})\\s+(?:(?:a|per|each|every)\\s+day|daily)\\b`);
const HOURLY = new RegExp(`\\b(?:every|each)\\s+(?:(${STEP})\\s+)?(?:hours?|hrs?)\\b|\\bhourly\\b`);
const PART_WORD = "morning|afternoon|evening|night";
const PARTS_OF = new RegExp(`\\b(?:(?:every|each)\\s+day,?\\s+(?:(?:in the|at)\\s+)?|(?:every|each)\\s+)(${PART_WORD})s?((?:\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*)(?:(?:every|each|in the|at)\\s+)?(?:${PART_WORD})s?)+)\\b|\\b(${PART_WORD})s((?:\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*)(?:${PART_WORD})s)+)\\b`);
const ODD = new RegExp(`\\b(?:(?:every|each)\\s+(?:few\\s+\\w+|(?:third|3rd|fourth|4th|fifth|5th)\\s+(?:${FULL})|half\\s+hour|\\d{1,2}\\s+min(?:ute)?s?)|(?:${HOW_OFTEN})\\s+(?:a|per|each|every)\\s+(?:week|month|year)|semi-?(?:annually|monthly|weekly)|bi-?(?:monthly|annually))\\b`);

// "Weekdays at 7", "weekday mornings": said without an "every", and every one of them all the same.
const WEEKDAYS_AT = /\b(?:on\s+)?(weekdays?|weekends?)\s+(?:mornings|afternoons|evenings|nights)\b|\b(?:on\s+)?(weekdays|weekends)\b/;

// "MONTHLY REPORT" NAMES THE REPORT (10/10 item 07, Astra's own case: "Finish the monthly report" was filed as "Finish the Report",
// repeating every month). A bare weekly, monthly, daily or nightly is a repeat only where it stands as one: at the end of the line,
// or before a day, a time or a word that leads to one. In front of the thing it describes it is part of that thing's name.
const REPEAT_STANDS = /^\s*(?:$|[,.;!)]|(?:on|at|by|from|starting|until|till|for|in|each|every|before|after|and|to|\d|mon|tue|wed|thu|fri|sat|sun|morning|night|evening|afternoon|today|tomorrow|tonight)\b)/;
const listOf = (words: string): number[] => [...new Set([...words.matchAll(new RegExp(`(?:${SHORT})`, "g"))].map((m) => weekdayOf(m[0])))].sort((a, b) => a - b);
const step = (w: string | undefined, unit = 1): { interval?: number } => { const n = (w ? stepOf(w) : 1) * unit; return n > 1 ? { interval: n } : {}; };

export function matchRepeat(lower: string): RepeatHit | null {
  const nth = NTH_OF.exec(lower), after = nth ? null : NTH_AFTER.exec(lower);
  if (nth) return { recurrence: "monthly", nth: nthsIn(nth[1]!), days: [weekdayOf(nth[2]!)], ...step(nth[3], monthsIn(nth[0])), text: nth[0] };
  if (after) return { recurrence: "monthly", nth: nthsIn(after[2]!), days: [weekdayOf(after[3]!)], ...step(after[1], monthsIn(after[0])), text: after[0] };
  const of = DATES_OF.exec(lower), on = of ? null : DATES_AFTER.exec(lower);
  if (of) return { recurrence: "monthly", dates: datesOf(of[1]!), ...step(of[2], monthsIn(of[0])), text: of[0] };
  if (on) return { recurrence: "monthly", dates: datesOf(on[2]!), ...step(on[1], monthsIn(on[0])), text: on[0] };
  const pay = EVENT_WORD.test(lower) ? null : PAY_DATES.exec(lower);
  if (pay) return { recurrence: "monthly", dates: /\b(?:1st|first)\b/.test(pay[0]) ? [1, 15] : [15, 31], text: pay[0] };
  const odd = ODD.exec(lower);
  if (odd) return { recurrence: "weekly", text: odd[0], odd: true };
  const often = A_DAY.exec(lower);
  if (often) { const times = oftenOf(often[1]!); return { recurrence: "daily", ...(times > 1 ? { daily: { times } } : {}), text: often[0] }; }
  const hourly = HOURLY.exec(lower);
  if (hourly) return { recurrence: "daily", daily: { hours: hourly[1] ? stepOf(hourly[1]) : 1 }, text: hourly[0] };
  const weeks = EVERY_WEEKS.exec(lower);
  if (weeks) return { recurrence: "weekly", ...step(weeks[1]), ...(weeks[2] ? { days: listOf(weeks[2]) } : {}), text: weeks[0] };
  const every = EVERY_STEP.exec(lower);
  if (every) {
    const unit = every[2]!, n = every[1]!;
    if (/^(?:day|morning|afternoon|evening|night)/.test(unit)) return { recurrence: "daily", ...step(n), text: every[0] };
    if (/^(?:month|quarter|year)/.test(unit)) return { recurrence: "monthly", ...step(n, unit[0] === "q" ? 3 : unit[0] === "y" ? 12 : 1), text: every[0] };
    return { recurrence: "weekly", days: unit.startsWith("weekend") ? [0, 6] : listOf(unit), ...step(n), text: every[0] };
  }
  const parts = PARTS_OF.exec(lower);
  if (parts) return { recurrence: "daily", daily: { parts: [...new Set([...parts[0].matchAll(new RegExp(PART_WORD, "g"))].map((m) => m[0] as DayPartWord))] }, text: parts[0] };
  const named = EVERY_LIST.exec(lower) ?? PLURAL_LIST.exec(lower) ?? PART_PLURAL.exec(lower);
  if (named) return { recurrence: "weekly", days: listOf(named[1]!), text: named[0] };
  const m = EVERY_UNIT.exec(lower) ?? WEEKDAYS_AT.exec(lower);
  if (!m) return null;
  if (m[0].startsWith("weekend") && !m[0].includes(" ") && !REPEAT_STANDS.test(lower.slice(m.index + m[0].length))) return null;
  if (m[2] && !REPEAT_STANDS.test(lower.slice(m.index + m[0].length))) return null;
  const word = m[1] ?? m[2] ?? m[3]!;
  if (/^weekday/.test(word)) return { recurrence: "weekdays", text: m[0] };
  if (/^weekend/.test(word)) return { recurrence: "weekly", days: [0, 6], text: m[0] };
  if (/^(?:bi-?weekly|fortnightly)$/.test(word)) return { recurrence: "weekly", interval: 2, text: m[0] };
  if (word === "week" || word === "weekly") return { recurrence: "weekly", text: m[0] };
  if (/^quarter/.test(word)) return { recurrence: "monthly", interval: 3, text: m[0] };
  if (/^(?:year|annual)/.test(word)) return { recurrence: "monthly", interval: 12, text: m[0] };
  if (word === "month" || word === "monthly") return { recurrence: "monthly", text: m[0] };
  return { recurrence: "daily", text: m[0] };
}
const monthsIn = (text: string): number => (/\bquarters?$/.test(text) ? 3 : /\byears?$/.test(text) ? 12 : 1);
const nthsIn = (words: string): number[] => [...new Set([...words.matchAll(new RegExp(NTHS, "g"))].map((m) => nthOf(m[0])))];

/** A repeat as the rule one reminder runs by (tasks/reminders.ts). */
export function reminderRule(r: Pick<RepeatHit, "recurrence" | "days" | "interval" | "nth">): RepeatRule {
  const n = r.interval ?? 1;
  if (r.recurrence === "monthly") return { kind: "monthly", ...(n > 1 ? { n } : {}), ...(r.nth?.length ? { nth: r.nth, ...(r.days?.length ? { day: r.days[0]! } : {}) } : {}) };
  if (n > 1) return { kind: "everyNDays", n: r.recurrence === "daily" ? n : 7 * n };
  if (r.recurrence === "weekdays") return { kind: "weekdays", days: [1, 2, 3, 4, 5] };
  return r.recurrence === "daily" ? { kind: "daily" } : r.days?.length ? { kind: "weekdays", days: r.days } : { kind: "weekly" };
}
/** The first day it falls on, from `from` on. Null: it says no day of its own, and starts when it is started. */
export function firstDay(r: RepeatHit, from: string): string | null {
  // "The first Monday of every quarter" is January's, April's, July's and October's, whenever it was said.
  const unit = monthsIn(r.text);
  if (unit > 1 && (r.nth || r.dates)) {
    const [y, m] = from.split("-").map(Number) as [number, number], off = (m - 1) % unit, one = { ...r, text: "" };
    if (!off) { const now = firstDay(one, from); if (now && now.slice(0, 7) === from.slice(0, 7)) return now; }
    const next = new Date(y, m - 1 - off + unit, 1);
    return firstDay(one, `${next.getFullYear()}-${pad(next.getMonth() + 1)}-01`);
  }
  if (r.nth) return firstNth(r.nth, r.days![0]!, from);
  if (r.dates) return r.dates.map((n) => nextDate(n, from)).sort()[0] ?? null;
  // Every other weekend starts on its Saturday.
  return r.days ? firstOf(r.interval && r.days.includes(0) && r.days.includes(6) ? [6] : r.days, from) : null;
}
/** The next time that day of the month comes round; the last day of a month that has no such day. */
export function nextDate(n: number, from: string): string {
  const [y, m] = from.split("-").map(Number) as [number, number];
  const on = (k: number) => { const d = new Date(y, m - 1 + k, 1), last = new Date(y, m + k, 0).getDate(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(Math.min(n, last))}`; };
  return on(0) >= from ? on(0) : on(1);
}
/** The clocks of a thing that comes round more than once a day, from his own morning on. Every hour or two is his waking day; four and up go
 *  right round the clock, because a dose every eight hours is three of them. */
export function clocksOf(d: NonNullable<RepeatHit["daily"]>, morning = "08:00"): string[] {
  const start = minsOf(morning);
  if ("parts" in d) return d.parts.map((p) => ({ morning, afternoon: "14:00", evening: "18:00", night: "20:00" })[p]).sort();
  if ("hours" in d) {
    const every = Math.max(1, d.hours) * 60, last = d.hours >= 4 ? start + 1439 : Math.max(start, 1200);
    return Array.from({ length: Math.floor((last - start) / every) + 1 }, (_, i) => hm((start + i * every) % 1440)).sort();
  }
  const end = Math.max(start + 60, 1200), n = Math.min(8, d.times);
  return Array.from({ length: n }, (_, i) => hm(Math.round((start + ((end - start) * i) / Math.max(1, n - 1)) / 30) * 30));
}

/** The repeat a line names, for the reminder sheet's quick read. One a single reminder has no shape for is left in the words. */
export function resolveRepeat(lower: string): RepeatHit | null {
  const r = matchRepeat(lower);
  return r && !r.odd && !r.dates && !r.daily && !(r.interval && (r.days?.length ?? 0) > 1) ? r : null;
}

/** `days`: how many he gave it, counted from the day it starts, whichever day that turns out to be. */
export interface UntilHit { iso: string; text: string; days?: number }
/** The last day a repeat runs: "until March 3rd", "through the end of January", "for the next 6 weeks", "for 10 days". */
export function matchUntil(lower: string, today: string): UntilHit | null {
  for (const m of lower.matchAll(/\b(?:until|till|through|thru|ending(?:\s+on)?|up to)\s+(?=\S)/g)) {
    const from = m.index! + m[0].length, rest = lower.slice(from);
    const whole = new RegExp(`^(?:the\\s+)?(?:end\\s+of\\s+)?(?:(${MONTH})\\b(?!\\s*\\d)|the\\s+(month|year)\\b)`).exec(rest);
    if (whole) {
      const y = Number(today.slice(0, 4)), now = Number(today.slice(5, 7)) - 1;
      const month = whole[2] === "year" ? 11 : whole[2] ? now : MONTHS.findIndex((n) => n.includes(whole[1]!));
      const last = new Date(month < now ? y + 1 : y, month + 1, 0);
      return { iso: `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}`, text: m[0] + whole[0] };
    }
    const day = daysIn(rest, today)[0];
    if (day && day.at <= 4 && !day.past) return { iso: day.iso, text: lower.slice(m.index!, from + day.end) };
  }
  const span = new RegExp(`\\bfor\\s+(?:the\\s+)?(?:next\\s+)?(${HOW_MANY})\\s+(days?|weeks?|months?)\\b`).exec(lower);
  if (!span) return null;
  const n = Math.round(countOf(span[1]!));
  // "Every Sunday for 6 weeks" is six of them, so the last day is the one before the seventh would come.
  const days = span[2]!.startsWith("d") ? n : span[2]!.startsWith("w") ? n * 7 : 0;
  if (days) return n > 0 ? { iso: addDays(today, days - 1), text: span[0], days } : null;
  const to = comingMonthDay(today, Math.min(28, Number(today.slice(8))), n);
  return to ? { iso: to, text: span[0] } : null;
}

/** The first day a repeat lands on: today while its time is still to come, otherwise the next. */
export function firstOf(days: readonly number[] | undefined, today: string, start?: string, now?: string): string {
  const from = start && now && start <= now ? 1 : 0;
  for (let i = from; i < from + 7; i++) if (!days?.length || days.includes(dow(addDays(today, i)))) return addDays(today, i);
  return today;
}

// ---- clocks ----------------------------------------------------------------

export interface TimeHit {
  hhmm: string;
  text: string;
  end?: string;
  /** "10pm to 1am": when it ends the next morning. An event has one day here, so it is no `end`, and it is not let go of either. */
  late?: string;
  /** The other half of the clock, when nothing in the words says which. */
  other?: { hhmm: string; end?: string };
  /** "At 8am and 8pm": the rest of them, in the order he said them. */
  more?: string[];
}

const hm = (mins: number) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
const minsOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const at = (h: number, m: number, ap: "am" | "pm") => ((h % 12) + (ap === "pm" ? 12 : 0)) * 60 + m;

/** Words that name a thing people go to. Beside one, "5 to 7" is a stretch of the day. */
export const EVENT_WORD = /\b(?:practices?|practise|games?|scrimmages?|try-?outs?|tournaments?|tourney|match|meets?|meeting|lessons?|sessions?|training|work-?outs?|work out|lift(?:ing)?|camps?|clinics?|class(?:es)?|course|appointments?|appt|dentist|doctor|orthodontist|haircut|calls?|interviews?|lunch|dinner|breakfast|brunch|supper|drinks|coffee|party|birthday|wedding|concert|show|movie|date|flight|shift|work|hearing|conference|webinar|events?|fundraiser|banquet|ceremony|service|church|mass|recital|rehearsal|open gym|film|walk-?through|shoot-?around|bus|tee time|golf|tennis|yoga|therapy|physical|check-?up|massage|showing|inspection|closing|zoom|podcast|shoot|vacation|trip|holiday|retreat|reunion|graduation|funeral|appointment)\b/;

// AM OR PM, WHEN NOBODY SAID (22 December 2026). The words settle it where they can: dinner is evening, breakfast is morning, and 12:30 is
// lunchtime. One to six with nothing else said is the afternoon, because nobody books a haircut for 3:45 in the morning.
const AM_WORDS = /^up (?:by|at|before) |\b(?:breakfast|mornings?|sunrise|wake ?up|(?:be|get|getting) up(?= (?:by|at|before|around)\b)|out of bed|alarm(?! (?:company|guys?|system|tech|people|panel|code|install|inspection|repair|sales))|church|mass|sunday school|before (?:work|school))\b/;
const PM_WORDS = /\b(?:to bed|lock(?:ing)? (?:up|the)|reservations?|tables? (?:for|at (?!\d))|dinner|supper|evenings?|tonight|nights?|afternoons?|happy hour|drinks|bedtime|after (?:work|school|practice)|lunch|party|concerts?|movies?|banquet|theat(?:er|re)|poker|karaoke|beers|cocktails|fireworks)\b/;
/** "Weekday mornings at 7 to pack lunch": the part of the day he said comes before what the thing puts anybody in mind of. */
const SAID_AM = /\bmornings?\b/, SAID_PM = /\b(?:afternoons?|evenings?|nights?|tonight)\b/;
/** What starts at seven or eight starts in the evening: "the recital is the 22nd at 7" was put on his calendar at 7 in the morning (2 January 2027). At ten it may well be a morning. */
const SEVEN_OR_EIGHT = /\b(?:recitals?|(?:school|spring|winter|fall|christmas|holiday|class)\s+(?:play|musical|concert|program|dance)|talent\s+show|open\s+house|graduation|ceremony|vigil|rehearsals?|prom|homecoming|gala|trivia|bingo|trick[ -]or[ -]treat(?:ing)?)\b/;
function halves(h: number, lower: string): { likely: "am" | "pm"; sure: boolean } {
  if (h === 12) return { likely: "pm", sure: true };
  const a = SAID_AM.test(lower), p = SAID_PM.test(lower);
  if (a !== p) return { likely: a ? "am" : "pm", sure: true };
  if (/\b(?:lunch|brunch)\b/.test(lower)) return { likely: h >= 9 ? "am" : "pm", sure: true };
  const am = AM_WORDS.test(lower), pm = PM_WORDS.test(lower);
  if (am !== pm) return { likely: am ? "am" : "pm", sure: true };
  if ((h === 7 || h === 8) && SEVEN_OR_EIGHT.test(lower)) return { likely: "pm", sure: false };
  return h < 6 ? { likely: "pm", sure: true } : { likely: h === 6 ? "pm" : "am", sure: false };
}

const CLOCK = "(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm)?";
const RANGE = new RegExp(`(?<![\\d/$.:-])(?:(?:\\bfrom|\\bat|\\bbetween)\\s+)?\\b${CLOCK}\\s*(?:-|\\u2013|\\bto\\b|\\buntil\\b|\\btill\\b)\\s*${CLOCK}\\b(?![/\\d%:])|\\bbetween\\s+${CLOCK}\\s+and\\s+${CLOCK}\\b(?![/\\d%:])`, "g");
/** Before a bare "5 to 7", or after it, that makes it a count, a score or a page. */
const COUNT_BEFORE = /(?:\b(?:chapters?|pages?|ages?|aged|grades?|steps?|levels?|weeks?|rows?|rounds?|numbers?|items?|lines?|sections?|parts?|lost|won|beat|score[ds]?|up|down|room|route|exit|gate|years?|sets?|reps?|version|lanes?|courts?|fields?|picks?|seeds?|or|about|roughly|only|need|needs|want|buy|order|bring|get|invite)|#)\s*$/;
/** What may stand behind a bare "5 to 7", and nothing else: the end, a day, a joining word or the thing itself. "5 to 7 players" is a count. */
const MAY_FOLLOW = new RegExp(`^\\s*(?:$|[,.;!?)]|(?:with|for|at|on|in|and|then|but|so|because|every|each|today|tonight|tomorrow|this|next|${FULL}|${MONTH})\\b)`);
const clockFollows = (after: string) => MAY_FOLLOW.test(after) || EVENT_WORD.test(after.trim().split(/\s+/).slice(0, 2).join(" "));

function rangeHit(m: RegExpMatchArray, lower: string): TimeHit | null {
  const g = m[7] ? m.slice(7, 13) : m.slice(1, 7);
  const h1 = +g[0]!, h2 = +g[3]!, m1 = +(g[1] ?? 0), m2 = +(g[4] ?? 0);
  const a1 = g[2] as "am" | "pm" | undefined, a2 = g[5] as "am" | "pm" | undefined;
  if (h1 < 1 || h1 > 12 || h2 < 1 || h2 > 12) return null;
  /** The end is the first time the clock reads it after the start, where nobody said. */
  const endFrom = (start: number) => { const e = at(h2, m2, a2 ?? "am"); return a2 ? e : [e, e + 720].find((x) => x > start) ?? e + 1440; };
  const hit = (start: number) => { const end = endFrom(start); const next = a2 === "am" && start >= 720 ? at(h2, m2, "am") : end >= 1440 && a1 ? end - 1440 : null; return { hhmm: hm(start), ...(end > start && end < 1440 ? { end: hm(end) } : next !== null ? { late: hm(next) } : {}) }; };
  const text = m[0].trim();
  if (a1) return { ...hit(at(h1, m1, a1)), text };
  if (a2) {
    // "6-8pm" is evening on both sides; "11-1pm" starts in the morning.
    const same = at(h1, m1, a2);
    return { ...hit(same < at(h2, m2, a2) ? same : at(h1, m1, a2 === "pm" ? "am" : "pm")), text };
  }
  // NOBODY SAID, AND ONE HALF RUNS PAST MIDNIGHT: "10:30 to 12:30" is the morning, "8 to 3" is a school day, "11 to 1" is lunch
  // (Dave's own sentence, 26 December 2026). A stretch that stays inside the waking day is the one he means.
  const morning = at(h1, m1, "am"), evening = at(h1, m1, "pm");
  if (h1 !== 12 && endFrom(evening) >= 1440) return { ...hit(morning), text };
  const { likely, sure } = halves(h1, lower);
  return { ...hit(likely === "pm" ? evening : morning), text, ...(sure ? {} : { other: hit(likely === "pm" ? morning : evening) }) };
}

/** "6-8pm", "4:30-6", "from 9 to 11am": a start and an end. One side says AM, PM or a colon, or, with `loose`, a day or an event stands beside it. */
/** "January 8 - 7:00 PM": a day, a dash and a clock, and no stretch from eight. */
const MONTH_BEFORE = new RegExp(`\\b(?:${MONTH})\\.?\\s+(?:the\\s+)?$`);
function matchRange(lower: string, loose: boolean): TimeHit | null {
  for (const m of lower.matchAll(RANGE)) {
    if (!m[2] && !m[3] && MONTH_BEFORE.test(lower.slice(0, m.index))) continue;
    const said = m.slice(1).some((g, i) => g !== undefined && i % 3 !== 0);
    if (!said) {
      const before = lower.slice(0, m.index), after = lower.slice(m.index! + m[0].length);
      // "At 6 to 8" says it is a clock as plainly as "at 6" does.
      const led = /^(?:from|between|at)\b/.test(m[0]), sure = loose || /^at\b/.test(m[0]);
      if (!sure || !clockFollows(after) || (!led && COUNT_BEFORE.test(before)) || /\d\s*(?:am|pm)\b|\d:[0-5]\d/.test(before + " " + after)) continue;
    }
    const hit = rangeHit(m, lower);
    if (hit) return hit;
  }
  return null;
}

const COUNTED_AT = "(?!\\s*(?:%|:|\\/|-|\\d|st\\b|nd\\b|rd\\b|th\\b|people|players|kids|fields|spots|places|locations|games|of\\b|per\\b|items|miles?|percent|reps?|sets?|pounds?|lbs?|dollars?|bucks|x\\b|mph|weeks?|months?|days?|years?|hours?|minutes?|mins?|(?:[a-z]+\\s+)?(?:street|avenue|road|blvd|drive|lane)\\b))";
const AT_HOUR = new RegExp(`(?:\\bat|@)\\s*(\\d{1,2})(?:ish)?\\b${COUNTED_AT}`);
const NEAR_HOUR = new RegExp(`\\b(?:around|about|by|before|for)\\s+(\\d{1,2})(?:ish)?\\b${COUNTED_AT}(?=\\s*(?:$|[,.;!?]|(?:on|with|and|then|today|tonight|tomorrow|this|next|every|${FULL}|${MONTH})\\b))`);
/** "Turn in the timesheet by 5": the hour a thing to do is due by. "We won by 5" and "cut it by 5" are not one. */
const BY_HOUR = /(?<!\b(?:won|win|lost|lose|beat|raise[ds]?|lower(?:ed)?|reduced?|increased?|divided?|multipl(?:y|ied)|grew|(?:cut|drop(?:ped)?)\s+(?:the\s+|my\s+|our\s+)?(?:budget|cost|costs|price|prices|spending|rent|rate|limit|hours|time))\b.{0,40})(?<!\b(?:up|down|ahead|behind|short|off)\s)\b(?:by|before)\s+\d{1,2}\s*(?:$|[,.;!?])/;
/** "In the morning", "at night": the half of the day said after the clock. Those words are part of the time. */
const SAID_AFTER = /^\s+(?:in the (?:morning|afternoon|evening)|at night|sharp)\b/;

// "TAKE MY MEDS AT 8AM AND 8PM" is two clocks of one thing (26 December 2026: it was saved as a reminder called "Remind Me at 8am" and another).
// A half nobody said is the first one after the clock before it, so "at 8 and 8" is morning and night.
const ONE_CLOCK = "(?:noon|midnight|\\d{1,2}(?::[0-5]\\d)?\\s*(?:am|pm)?)";
// The day of a month is no clock: "dentist January 5, 2:15 PM" was two of them, one at five (2 January 2027).
const CLOCKS = new RegExp(`(?:\\b(at)\\s+|@\\s*)?(?<![\\d/$.:-])(?<!\\b(?:${MONTH})\\.?\\s+(?:the\\s+)?)\\b(${ONE_CLOCK}(?:\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*)(?:at\\s+)?${ONE_CLOCK})+)(?=\\s*(?:$|[.,;!?]|(?:to|on|for|with|every|each|daily|today|tonight|tomorrow|this|next|and|then|so|${FULL}|${MONTH})\\b))`, "g");
function matchClocks(lower: string): TimeHit | null {
  for (const m of lower.matchAll(CLOCKS)) {
    if ((!m[1] && !/am|pm|:|noon|midnight/.test(m[2]!)) || COUNT_BEFORE.test(lower.slice(0, m.index))) continue;
    const out: number[] = [];
    for (const t of m[2]!.matchAll(/noon|midnight|(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?/g)) {
      const h = +(t[1] ?? 0), mins = +(t[2] ?? 0), prev = out[out.length - 1];
      if (!t[1]) out.push(t[0] === "noon" ? 720 : 0);
      else if (h < 1 || h > 12) { out.length = 0; break; }
      else out.push(t[3] ? at(h, mins, t[3] as "am" | "pm") : prev === undefined ? at(h, mins, halves(h, lower).likely) : [at(h, mins, "am"), at(h, mins, "pm")].find((x) => x > prev) ?? at(h, mins, "am"));
    }
    const each = [...new Set(out)];
    if (each.length > 1) return { hhmm: hm(each[0]!), more: each.slice(1).map(hm), text: m[0].trim() };
  }
  return null;
}
function matchClock(lower: string, loose: boolean, days: readonly { at: number; end: number }[]): TimeHit | null {
  const range = matchRange(lower, loose) ?? matchClocks(lower);
  if (range) return range;
  const ap = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (ap && +ap[1]! >= 1 && +ap[1]! <= 12) return { hhmm: hm(at(+ap[1]!, +(ap[2] ?? 0), ap[3] as "am" | "pm")), text: ap[0] };
  const noon = lower.match(/\b(?:at\s+|around\s+)?(noon|midnight)\b/);
  if (noon) return { hhmm: noon[1] === "noon" ? "12:00" : "00:00", text: noon[0] };
  const colon = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  // 15:00 and 08:30 are a 24-hour clock and read themselves; 3:45 does not.
  if (colon && (+colon[1]! > 12 || colon[1]![0] === "0")) return { hhmm: `${colon[1]!.padStart(2, "0")}:${colon[2]}`, text: colon[0] };
  // "at 9": an hour and nothing else. "At 3 players" and "at 10%" are not clocks.
  const bare = colon ?? lower.match(AT_HOUR) ?? (loose ? besideDay(lower, days) : null);
  if (!bare) return null;
  const h = +bare[1]!, m = +(colon?.[2] ?? 0);
  if (h < 1 || h > 12) return null;
  const { likely, sure } = halves(h, lower);
  return { hhmm: hm(at(h, m, likely)), text: bare[0], ...(sure ? {} : { other: { hhmm: hm(at(h, m, likely === "pm" ? "am" : "pm")) } }) };
}

/** "Dentist 9 tomorrow", "practice Friday 5", "on my schedule for 4 tomorrow": an hour with no "at", only right beside the day and an event. */
function besideDay(lower: string, days: readonly { at: number; end: number }[]): RegExpMatchArray | null {
  const near = lower.match(NEAR_HOUR);
  if (near && !/\b(?:reservations?|table|party|tickets?|seats?|room|dinner|lunch|group|enough)\s+(?:for|of)\s+\d/.test(lower)) return near;
  if (!EVENT_WORD.test(lower)) return null;
  for (const d of days) {
    const before = /(?:^|\s)(\d{1,2})\s*,?\s*(?:on\s+)?$/.exec(lower.slice(0, d.at));
    if (before && !COUNT_BEFORE.test(lower.slice(0, before.index))) return Object.assign([before[0].trim().replace(/,?\s*(?:on)?$/, ""), before[1]!], { index: before.index }) as unknown as RegExpMatchArray;
    const after = new RegExp(`^\\s*,?\\s+(\\d{1,2})\\b${COUNTED_AT}`).exec(lower.slice(d.end));
    if (after && clockFollows(lower.slice(d.end + after[0].length))) return Object.assign([after[1]!, after[1]!], { index: d.end + after.index }) as unknown as RegExpMatchArray;
  }
  return null;
}

/** The clock a line says. `loose` lets a bare "5 to 7" or "9 tomorrow" in, for a line that has a day or an event beside it. */
export function matchTime(lower: string, loose = false, days: readonly { at: number; end: number }[] = []): TimeHit | null {
  const hit = matchClock(lower, loose, days);
  if (!hit) return null;
  const from = lower.indexOf(hit.text) + hit.text.length, tail = SAID_AFTER.exec(lower.slice(from));
  return tail ? { ...hit, text: hit.text + tail[0] } : hit;
}
export function resolveTime(lower: string): string | null {
  return matchTime(lower)?.hhmm ?? null;
}

// ---- which half of the day -------------------------------------------------

/** What is known beside the words themselves, for an hour that was said with no AM or PM. */
export interface ClockHints {
  today: string;
  /** The day it lands on; none said is today's. */
  date?: string | null;
  /** The day was said, in the line or by the part before it. A said day is his: the clock now may not move its hour to the other half. */
  namedDay?: boolean;
  /** The clock now, HH:MM. */
  now?: string;
  /** The thing said just before it on the same day ended then; the next one starts then. */
  after?: string;
  before?: string;
  /** What he already has on his calendar, by name and start: practice at 5 PM every week settles "practice at 6". */
  habit?: readonly { title: string; start: string }[];
}
const SPORT = /\b(?:practices?|games?|scrimmages?|try-?outs?|open gym|match|film|shoot-?around)\b/;
const COMMON = /^(?:with|from|this|that|have|meeting|session|lesson|call|event|appointment|tomorrow|today|tonight|next|every|morning|evening|afternoon|night|noon|sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/;
const words = (s: string) => [...new Set(s.toLowerCase().match(/[a-z][a-z']{3,}/g) ?? [])].filter((w) => !COMMON.test(w)).map((w) => w.replace(/s$/, ""));

/** The half of the day his own calendar says, by the things it already has under the same words. */
function habitHalf(lower: string, hour: number, habit: ClockHints["habit"]): "am" | "pm" | null {
  const mine = words(lower);
  if (!habit?.length || !mine.length) return null;
  const scored = habit.filter((e) => e.start !== "00:00").map((e) => ({ e, n: words(e.title).filter((w) => mine.includes(w)).length }));
  const best = Math.max(0, ...scored.map((s) => s.n));
  if (!best) return null;
  // Only what stands near that hour: a 10:30 AM workout says nothing about "workout at 6".
  const near = scored.filter((s) => s.n === best && Math.min(Math.abs((Number(s.e.start.slice(0, 2)) % 12) - (hour % 12)), 12 - Math.abs((Number(s.e.start.slice(0, 2)) % 12) - (hour % 12))) <= 2);
  const am = near.filter((s) => s.e.start < "12:00").length;
  return !near.length || (am && am !== near.length) ? null : am ? "am" : "pm";
}

/**
 * AM or PM nobody said, settled in this order: what came before it in the sentence, the clock now, his own calendar, and what kind of
 * thing it is. What is still open keeps `other`, with the likelier half standing.
 */
export function settle(hit: TimeHit, lower: string, h: ClockHints): TimeHit {
  if (!hit.other) return hit;
  const two = [{ hhmm: hit.hhmm, end: hit.end }, hit.other].sort((a, b) => a.hhmm.localeCompare(b.hhmm)) as [{ hhmm: string; end?: string }, { hhmm: string; end?: string }];
  const is = (half: "am" | "pm"): TimeHit => { const p = two[half === "am" ? 0 : 1]; return { hhmm: p.hhmm, text: hit.text, ...(p.end ? { end: p.end } : {}) }; };
  const one = (ok: (s: string) => boolean): TimeHit | null => { const [a, p] = [ok(two[0].hhmm), ok(two[1].hhmm)]; return a === p ? null : is(a ? "am" : "pm"); };
  const ordered = (h.after && one((s) => s >= h.after!)) || (h.before && one((s) => s < h.before!));
  if (ordered) return ordered;
  const date = h.date ?? h.today;
  // THE CLOCK NOW SETTLES ONLY A DAY NOBODY NAMED (30 December 2026: "dentist appt 12/30 at 9", said in the small hours, was saved at
  // 9 PM because 9 AM had just gone). With no day said the reading stands on today by default, so the half still ahead is the one he
  // means. A day he named is his: its bare hour stays open, the likelier half standing and the other riding along, never flipped in silence.
  const ahead = h.now && date === h.today && !h.namedDay ? one((s) => s > h.now!) : null;
  if (ahead) return ahead;
  const hour = Number(hit.hhmm.slice(0, 2)) % 12;
  const habit = habitHalf(lower, hour, h.habit);
  if (habit) return is(habit);
  if (SPORT.test(lower)) {
    const weekend = [0, 6].includes(dow(date));
    if (hour <= 7 || (!weekend && hour <= 9)) return is("pm");
    return { ...is("am"), other: two[1] };
  }
  return hit;
}

// A TIME COUNTED FROM NOW (the standard audit, 23 December 2026: "call mom in 30 minutes" was saved as "Call Mom In", half an hour long, with
// no time on it). Read only where it leads the line or ends it, and never where it says how long a thing took ("ran 5 miles in 40 minutes",
// "finish the report in 2 hours"). It needs the clock the line was said at; a line read on another day has none and is left alone.
const SOON_RE = new RegExp(`\\b(?:in\\s+(?:about\\s+|like\\s+)?(?:(half an hour|half hour)|(${HOW_MANY})\\s*(hours?|hrs?|hr|h|minutes?|mins?|min|m)(\\s+and\\s+a\\s+half)?(?:\\s+(?:and\\s+)?(\\d{1,2})\\s*(?:minutes?|mins?|min|m))?)(?:\\s+from\\s+now)?|(${HOW_MANY})\\s*(hours?|hrs?|hr|minutes?|mins?|min)\\s+from\\s+now)\\b`);
const TOOK = /\b(?:miles?|mi|km|k|laps?|reps?|sets?|pages?|ran|did|took|done|ready|finish(?:ed|ing)?|complet(?:e|ed|ing)|wrap(?:ped)? up)\b/;
const MORE_SOON = new RegExp(`^\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*)(?:(?:then|again)\\s+)*(?:in\\s+)?(${HOW_MANY})\\s*(hours?|hrs?|minutes?|mins?)\\b`);
const localOf = (d: Date) => ({ date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hhmm: `${pad(d.getHours())}:${pad(d.getMinutes())}` });
const clockIn = (day: string, hhmm: string, mins: number) => localOf(new Date(new Date(`${day}T${hhmm}:00`).getTime() + mins * 60_000));
/** The night the clocks go forward has no 2:30. What was asked for then is an hour on, where it would ring anyway, and it is said so. */
export const hourThere = (day: string, hhmm: string): string => { const d = localOf(new Date(`${day}T${hhmm}:00`)); return d.date === day ? d.hhmm : hhmm; };
/** An hour he said that none of these nights has, as the hour it comes to there ("2:30" the night the clocks go forward). Null: they all have it. */
export const hourSkipped = (days: readonly string[], h: string, min = "00"): string | null => { const at = `${h.padStart(2, "0")}:${min}`; return days.map((d) => hourThere(d, at)).find((t) => t !== at) ?? null; };
export function matchSoon(lower: string, today: string, now: string | undefined): (TimeHit & { date: string }) | null {
  const m = now ? SOON_RE.exec(lower) : null;
  if (!m) return null;
  // "In 20 minutes and in 40 minutes": twice, both counted from now.
  const more: number[] = [];
  let end = m.index + m[0].length;
  for (let x = MORE_SOON.exec(lower.slice(end)); x; x = MORE_SOON.exec(lower.slice(end))) { more.push(Math.round(countOf(x[1]!) * (/^h/.test(x[2]!) ? 60 : 1))); end += x[0].length; }
  const before = lower.slice(0, m.index), after = lower.slice(end);
  if (TOOK.test(before) || (before.trim() && !/^\s*(?:remind me|ping me|nudge me|alert me)\s*$/.test(before) && !/^\s*(?:$|[,.;!?]|please\b|pls\b|to\b)/.test(after))) return null;
  const said = m[2] ?? m[6], unit = m[3] ?? m[7];
  const n = said ? countOf(said) : 0;
  const mins = m[1] ? 30 : /^h/.test(unit!) ? Math.round(n * 60) + (m[4] ? 30 : 0) + +(m[5] ?? 0) : Math.round(n);
  if (!mins || mins >= 1440) return null;
  // Counted as time goes by and not on the face of the clock: three hours from 11:30 PM is 3:30 the night the clocks go forward, and 1:30 the night they go back.
  const then = clockIn(today, now!, mins), rest = more.filter((x) => x > mins).map((x) => clockIn(today, now!, x)).filter((x) => x.date === then.date);
  return { hhmm: then.hhmm, ...(rest.length ? { more: rest.map((x) => x.hhmm) } : {}), text: lower.slice(m.index, end), date: then.date };
}

/** Everything one line says about when. The settling of AM and PM is the caller's, who knows the day and the calendar. */
export interface WhenRead { time: TimeHit | null; day: DayHit | null; repeat: RepeatHit | null; until: UntilHit | null }
export function readWhen(lower: string, today: string): WhenRead {
  const repeat = matchRepeat(lower), until = repeat ? matchUntil(lower, today) : null;
  // The days a repeat runs on, and the day it ends, are not the day it starts. Blanked, so every other position stands.
  const without = (s: string, text?: string) => (text ? s.replace(text, " ".repeat(text.length)) : s);
  // The part of the day in it stays, because it is what settles the clock: "yoga Monday mornings at 6".
  const said = repeat?.days || repeat?.dates || repeat?.daily || repeat?.odd || repeat?.interval ? repeat.text : undefined, blanked = without(lower, until?.text);
  const open = said ? blanked.replace(said, said.replace(/\S+/g, (w) => (/^(?:morning|afternoon|evening|night)s?$/.test(w) ? w : " ".repeat(w.length)))) : blanked;
  // "January 3 to 6" is four days. It was read as 3:00 to 6:00.
  const timed = daysIn(open, today, true).filter((d) => d.through && !/^\s*(?:am|pm|a\.m|p\.m|o'?clock|:)/.test(open.slice(d.end))).reduce((s, d) => s.slice(0, d.at) + " ".repeat(d.end - d.at) + s.slice(d.end), open), strict = matchTime(timed);
  let days = daysIn(open, today, !!strict);
  const time = strict ?? (days.length || repeat || EVENT_WORD.test(lower) || BY_HOUR.test(lower) ? matchTime(timed, true, days) : null);
  if (!strict && time && !days.length) days = daysIn(open, today, true);
  return { time, day: days.find((d) => !d.past) ?? days[0] ?? null, repeat, until };
}

// NEXT WEEK, BY THE END OF THE DAY, THIS MONTH (26 December 2026). No one day, and still when it is to be done by: "call the plumber next week" had
// no date at all and those words in its name. Next week is its Monday, as the app's own Next Week chip has it (shared/dayChips.ts); this week is
// its Friday, or Sunday once Friday has gone; next month is its first and this month its last. Only for a thing to do: a meeting next week has no
// day yet, and is asked which.
const monthEnd = (today: string, ahead: number) => { const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) + ahead, 0, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const nextMonday = (today: string) => addDays(today, ((8 - dow(today)) % 7) || 7);
const DUE_BY: readonly [RegExp, (today: string, m?: RegExpExecArray) => string][] = [
  [/\b(?:by|before)\s+(?:the\s+)?end\s+of\s+(?:the\s+|my\s+)?day\b|\bby\s+(?:eod|cob|close\s+of\s+business)\b/, (t) => t],
  [/\b(?:(?:by|before)\s+)?(?:the\s+)?end\s+of\s+next\s+week\b|\blater?\s+next\s+week\b/, (t) => addDays(nextMonday(t), 4)],
  [/\b(?:(?:some\s?time|at\s+some\s+point|early|by|before|during|in)\s+)*next\s+week\b/, nextMonday],
  [/\b(?:(?:by|before|at)\s+)?(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?week\b|\bby\s+eow\b|\b(?:(?:some\s?time|at\s+some\s+point|later|by|before|during)\s+)*this\s+week\b/, (t) => addDays(t, dow(t) === 6 ? 1 : 5 - dow(t))],
  [/\b(?:(?:by|before)\s+)?(?:the\s+)?end\s+of\s+next\s+month\b/, (t) => monthEnd(t, 1)],
  [/\b(?:(?:some\s?time|at\s+some\s+point|early|by|before|during|in)\s+)*next\s+month\b/, (t) => addDays(monthEnd(t, 0), 1)],
  [/\b(?:(?:by|before|at)\s+)?(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?month\b|\bby\s+eom\b|\b(?:(?:some\s?time|at\s+some\s+point|later|by|before|during)\s+)*this\s+month\b/, (t) => monthEnd(t, 0)],
  [new RegExp(`\\b(?:(?:by|before)\\s+)?(?:the\\s+)?end\\s+of\\s+(${MONTH})\\b(?!\\s*\\d)`), (t, m) => { const first = comingDate(t, monthOf(m![1]!), 1)!, now = monthEnd(first, 0); return m![1]!.slice(0, 3) === MONTHS[Number(t.slice(5, 7)) - 1]![0]!.slice(0, 3) ? monthEnd(t, 0) : now; }],
  [/\b(?:by|before)\s+(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?year\b|\bby\s+(?:year[\s-]end|eoy)\b/, (t) => `${t.slice(0, 4)}-12-31`],
];
/** When something that comes round begins, said as a stretch: "every Saturday at 11 starting next week", "starting in March". */
export function matchBegins(lower: string, today: string): { iso: string; text: string } | null {
  const m = new RegExp(`\\b(?:starting|beginning|effective|as\\s+of|from)\\s+(?:(?:in|with|the|on)\\s+)*(next\\s+(?:week|month|year)|this\\s+(?:week|month)|new\\s+year(?:'?s)?|${MONTH})\\b(?!\\s*\\d)(?:\\s+on(?=\\s*$))?`).exec(lower);
  if (!m) return null;
  const w = m[1]!, y = Number(today.slice(0, 4)), month = MONTHS.findIndex((n) => n.includes(w));
  const iso = /^this/.test(w) ? today : /week$/.test(w) ? nextMonday(today) : /month$/.test(w) ? addDays(monthEnd(today, 0), 1) : /year/.test(w) ? `${y + 1}-01-01` : comingDate(today, month, 1);
  return iso ? { iso, text: m[0] } : null;
}

/** The day a stretch of time means for a thing to do, with the words that said it. "Next week's roster" and "the plan for next week" are what it is about. */
export function matchDue(lower: string, today: string): { iso: string; text: string; at: number } | null {
  for (const [re, day] of DUE_BY) {
    const m = re.exec(lower);
    if (m && !/^['\u2019]s\b/.test(lower.slice(m.index + m[0].length)) && !/\b(?:for|about|of|from|on|regarding|is|are)\s+(?:the\s+)?$/.test(lower.slice(0, m.index))) return { iso: day(today, m), text: m[0], at: m.index };
  }
  return null;
}

/** Every day of it: "next week", "the rest of the week", "the first week of March". A week off work is its five days. */
export function matchStretch(lower: string, today: string): { from: string; through: string; text: string } | null {
  const mon = nextMonday(today), work = /\b(?:off|pto|school|work|class|classes|daycare|office|on leave)\b/.test(lower);
  const of = new RegExp(`\\b(?:the\\s+)?(first|1st|second|2nd|third|3rd|fourth|4th|last)\\s+week\\s+(?:of|in)\\s+(${MONTH})\\b`).exec(lower);
  if (of) {
    const month = MONTHS.findIndex((n) => n.includes(of[2]!)), n = { f: 0, "1": 0, s: 1, "2": 1, t: 2, "3": 2 }[of[1]![0]!] ?? 3, first = comingDate(today, month, 1);
    if (!first) return null;
    const last = monthEnd(first, 0), from = of[1] === "last" ? addDays(last, -6) : of[1]![0] === "f" && of[1] !== "first" ? addDays(first, 21) : addDays(first, n * 7);
    return { from, through: addDays(from, 6), text: of[0] };
  }
  const m = /\b(?:(?:for|all(?:\s+of)?)\s+)?next\s+week\b(?!['\u2019]s)/.exec(lower);
  if (m) return { from: mon, through: addDays(mon, work ? 4 : 6), text: m[0] };
  const rest = /\b(?:for\s+)?(?:the\s+rest\s+of\s+(?:the|this)\s+week|all\s+(?:this\s+)?week|this\s+(?:whole\s+)?week)\b(?!['\u2019]s)/.exec(lower);
  if (rest) { const sun = addDays(today, (7 - dow(today)) % 7 || 7), end = dow(today) === 0 ? addDays(today, work ? 5 : 6) : addDays(sun, work && dow(today) < 6 ? -2 : 0); return { from: today, through: end < today ? today : end, text: rest[0] }; }
  const month = /\b(?:for\s+)?(?:all\s+(?:of\s+)?)?next\s+month\b(?!['\u2019]s)/.exec(lower);
  return month ? { from: addDays(monthEnd(today, 0), 1), through: monthEnd(today, 1), text: month[0] } : null;
}

/** Nothing in it but when: "tomorrow", "at 5 on friday", "8", "6 to 8". */
export function onlyWhen(lower: string, today: string): boolean {
  let left = lower;
  const time = matchTime(left, true), clock = /^(?:at\s+|around\s+)?\d{1,2}(?::[0-5]\d)?\s*(?:am|pm)?\b(?!\/\d)/.exec(left);
  if (time) left = left.replace(time.text, " "); else if (clock) left = left.replace(clock[0], " ");
  for (const d of daysIn(left, today, true)) left = left.replace(d.text, " ");
  return !/[a-z0-9]/.test(left.replace(/\b(?:at|on|from|for|and|again|too|also|the|in)\b/g, " "));
}

/** An end that a length gives, or none when it would run past midnight. */
export const endAfter = (start: string, mins: number): string | undefined => (minsOf(start) + mins < 1440 ? addMinutes(start, mins) : undefined);
