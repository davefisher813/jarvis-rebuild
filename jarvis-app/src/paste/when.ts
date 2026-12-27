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

import type { Recurrence } from "../notes/types";
import { addDays, addMinutes } from "../schedule/calendar";

// ---- days ------------------------------------------------------------------

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const FULL = WEEKDAYS.join("|");
/** "sat", "sun", "mon" and "wed" are ordinary English words, so the short names are a day only beside a clock. */
const SHORT = `${FULL}|sun|mon|tues?|weds?|thu(?:rs?)?|fri|sat`;
const MONTHS: string[][] = [
  ["january", "jan"], ["february", "feb"], ["march", "mar"], ["april", "apr"], ["may"], ["june", "jun"], ["july", "jul"], ["august", "aug"],
  ["september", "sept", "sep"], ["october", "oct"], ["november", "nov"], ["december", "dec"],
];
const MONTH = MONTHS.flat().join("|");
const PART = "(?:\\s+(?:morning|afternoon|evening|night)(?:['\\u2019]s)?)?";

const dow = (day: string) => new Date(day + "T00:00:00").getDay();
const weekdayOf = (word: string) => WEEKDAYS.findIndex((d) => d.startsWith(word.slice(0, 3)));
const pad = (n: number) => String(n).padStart(2, "0");
/** A real date or nothing: February the 30th is refused, never rolled into March. */
function dateOf(y: number, month: number, day: number): string | null {
  const d = new Date(y, month, day);
  return month >= 0 && month < 12 && d.getMonth() === month && d.getDate() === day ? `${y}-${pad(month + 1)}-${pad(day)}` : null;
}

// PLUMB-F-05: "email Jan 4 times" is a count, not January the 4th, and Jan is
// a person. A number that is doing the work of a quantity cannot also be a
// day of the month.
const COUNTED = /^\s*(?:times?|more|people|others|items?|things?|weeks?|days?|hours?|minutes?|months?|years?|miles?|laps?|reps?|sets?|am|pm)\b/;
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

interface Raw { iso: string; at: number; end: number; kind: "near" | "weekday" | "date"; wd?: number; how?: string; past?: true; through?: string }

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
  return !d || year || d >= addDays(today, -1) ? d : dateOf(y + 1, month, day);
}
function comingMonthDay(today: string, day: number, ahead = 0): string | null {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
  const at = (k: number) => dateOf(y + Math.floor((m + k) / 12), (m + k) % 12, day);
  const first = at(ahead);
  return ahead || (first && first >= today) ? first : at(1);
}

// "Ran 40 miles in 3 days" says how long, "call Kim back in 3 days" says when.
const WAS = /\b(?:ran|lost|gained|did|took|made|finished|won|played|drove|read|wrote|walked|was|were|had|been|spent|paid)\b/;

function rawDays(lower: string, today: string, hasTime: boolean): Raw[] {
  const raw: Raw[] = [];
  const names = hasTime ? SHORT : FULL;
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
  each(`\\b(?:(this|next|the)\\s+)?weekend\\b(?!\\s+(?:bag|trip))`, (m) => {
    const now = dow(today), sat = m[1] === "next" ? weekdayDate(today, 6, "next") : now === 0 ? today : addDays(today, 6 - now);
    return { iso: sat, kind: "near", through: now === 0 && m[1] !== "next" ? today : addDays(sat, 1) };
  });
  each(`\\bnext week(?:\\s+on)?\\s+(${names})\\b${PART}`, (m) => ({ iso: weekdayDate(today, weekdayOf(m[1]!), "next"), kind: "weekday", wd: weekdayOf(m[1]!), how: "next" }));
  each(`\\b(?:(this coming|this upcoming|the coming|coming|upcoming|this|next|last|this past)\\s+)?(${names})(?:['\\u2019]s)?${PART}(?:\\s+(?:of\\s+)?(next week))?\\b`, (m) => {
    const wd = weekdayOf(m[2]!), how = m[3] ? "next" : /^last$|past$/.test(m[1] ?? "") ? "last" : /coming$/.test(m[1] ?? "") ? "" : m[1] ?? "";
    return { iso: weekdayDate(today, wd, how), kind: "weekday", wd, how, ...(how === "last" ? { past: true as const } : {}) };
  });
  // "aug 20", "august 20th, 2027", "the 5th of january", "5th january"
  each(`\\b(${MONTH})\\.?\\s+(?:the\\s+)?(\\d{1,2})(st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b(?!:)`, (m) => {
    if (!m[3] && !m[4] && COUNTED.test(lower.slice(m.index! + m[0].length))) return null;
    const on = comingDate(today, MONTHS.findIndex((n) => n.includes(m[1]!)), Number(m[2]), m[4] ? Number(m[4]) : undefined);
    return on ? { iso: on, kind: "date" } : null;
  });
  each(`\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\s+(?:of\\s+)?(${MONTH})\\b(?:,?\\s+(20\\d{2})\\b)?`, (m) => {
    const on = comingDate(today, MONTHS.findIndex((n) => n.includes(m[2]!)), Number(m[1]), m[3] ? Number(m[3]) : undefined);
    return on ? { iso: on, kind: "date" } : null;
  });
  // "8/20" and "8/20/27". "24/7" and "1/2 an hour" are not days.
  each("(?<![\\d/])(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{4}|\\d{2}))?(?![\\d/])(?!\\s*(?:an?\\s+)?(?:hours?|hrs?|minutes?|mins?|miles?|cups?|off|of|price)\\b)", (m) => {
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined;
    const on = comingDate(today, Number(m[1]) - 1, Number(m[2]), year);
    return on ? { iso: on, kind: "date" } : null;
  });
  each("\\b(20\\d{2})-(\\d{2})-(\\d{2})\\b", (m) => { const on = dateOf(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return on ? { iso: on, kind: "date" } : null; });
  // "On the 1st", "the 30th at 2": a day of the month, the next time it comes round. Rent is written this way.
  each("\\bthe\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?:\\s+of\\s+(this|next)\\s+month)?", (m) => {
    const before = lower.slice(0, m.index), after = lower.slice(m.index! + m[0].length);
    const led = /\b(?:on|by|until|till|through|thru|before|due|is|it['\u2019]?s|day)\s+$/.test(before) && !ORDINAL_THING.test(after);
    if (!led && !/^\s*(?:$|[,.;!?)\-\u2013]|\d|(?:at|from|to|through|thru|until|till|and|with|for|around|by|of)\b)/.test(after)) return null;
    const on = comingMonthDay(today, Number(m[1]), m[2] === "next" ? 1 : 0);
    return on ? { iso: on, kind: "date" } : null;
  });
  raw.sort((a, b) => a.at - b.at || b.end - a.end);
  const out: Raw[] = [];
  for (const h of raw) if (!out.length || h.at >= out[out.length - 1]!.end) out.push(h);
  return out;
}

/** JUST AFTER MIDNIGHT THE DAY HE NAMES IS THE ONE THAT HAS BEGUN (26 December 2026): "am I free Thursday afternoon", asked at two minutes past
 *  twelve on a Thursday, is asked on Wednesday night. A bare weekday is otherwise the next one. His own words are kept as he said them; only
 *  the reading of the day changes. */
export function sameNight(text: string, today: string, now?: string): string {
  if (!now || now >= "05:00") return text;
  const name = "sunday monday tuesday wednesday thursday friday saturday".split(" ")[dow(today)]!;
  return text.replace(new RegExp(`(?<!\\b(?:next|last|every|each|other|past|coming|until|through|to|and)\\s+)\\b(?:on\\s+)?(?:this\\s+)?${name}(?:\\s+(morning|afternoon|evening|night))?\\b(?!['\u2019]?s\\b|\\s+(?:and|through|to|next)\\b)`, "gi"),
    (_all, part?: string) => (!part ? "today" : /night/i.test(part) ? "tonight" : `this ${part.toLowerCase()}`));
}

const THROUGH = /^\s*(?:-|\u2013|to|through|thru|until|till|and through)\s*(?:the\s+)?$/;
const LISTED = /^\s*(?:,\s*(?:and\s+)?|and\s+|&\s*|\/\s*|or\s+)(?:on\s+|the\s+)?$/;
const REST_OF_RANGE = /^\s*(?:-|\u2013|to|through|thru|until)\s*(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?::|\/|am\b|pm\b|\d))/;
const REST_OF_LIST = /^\s*(?:,\s*(?:and\s+)?|and\s+|&\s*)(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/;

/** Every day the line names, in the order he said them. `hasTime` licenses the three-letter names. */
export function daysIn(lower: string, today: string, hasTime = false): DayHit[] {
  const out: (DayHit & { wd?: number; how?: string; kind: Raw["kind"] })[] = [];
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
      (prev.more ??= []).push(h.kind === "weekday" && !h.how && prev.how === "next" ? weekdayAfter(prev.iso, h.wd!) : h.iso);
      grow(h.end);
    } else out.push({ ...h, text: lower.slice(h.at, h.end) });
    // "January 3rd to 5th", "Dec 28-30", "the 3rd and 4th": the month said once.
    const last = out[out.length - 1]!;
    if (h.kind !== "date" || last.through) continue;
    const rest = lower.slice(last.end), r = REST_OF_RANGE.exec(rest), l = r ? null : REST_OF_LIST.exec(rest);
    const n = Number((r ?? l)?.[1] ?? 0);
    if (n <= Number(last.iso.slice(8))) continue;
    const on = dateOf(Number(last.iso.slice(0, 4)), Number(last.iso.slice(5, 7)) - 1, n);
    if (!on) continue;
    if (r) last.through = on; else (last.more ??= []).push(on);
    last.end += (r ?? l)![0].length; last.text = lower.slice(last.at, last.end);
  }
  return out.map(({ wd: _w, how: _h, kind: _k, ...day }) => day);
}

/** The day a line is on: the first it names that is not gone by. */
export function matchDay(lower: string, today: string, hasTime: boolean): DayHit | null {
  return daysIn(lower, today, hasTime).find((d) => !d.past) ?? null;
}

/** Resolve a day mention against today. Named weekdays mean the NEXT such day. */
export function resolveDay(lower: string, today: string, hasTime = false): string | null {
  return matchDay(lower, today, hasTime)?.iso ?? null;
}

// ---- repeats ---------------------------------------------------------------

export interface RepeatHit {
  recurrence: Recurrence;
  /** The weekdays it lands on, 0 = Sunday. */
  days?: number[];
  /** 2 = every other week. */
  interval?: 2;
  text: string;
  /** A repeat the calendar has no shape for ("every third Tuesday", "every other day"). It is never quietly made into something else. */
  odd?: true;
}

const JOIN = "\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*|\\/\\s*|\\s)\\s*";
const PLURAL = `(?:${FULL})s|(?:mon|tue|tues|wed|thu|thurs|fri|sat|sun)s`;
const UNIT = "days?|mornings?|afternoons?|evenings?|nights?|weekdays?|weekends?|weeks?|months?|years?";
const EVERY_LIST = new RegExp(`\\b(?:(?:on|every|each)\\s+)?(?:every|each)\\s+((?:${SHORT})(?:s)?(?:${JOIN}(?:every\\s+)?(?:${SHORT})s?)*)\\b(?:\\s+(?:morning|afternoon|evening|night)s?\\b)?`);
const PLURAL_LIST = new RegExp(`\\b(?:on\\s+)?((?:${PLURAL})(?:${JOIN}(?:${PLURAL}))*)\\b(?:\\s+(?:morning|afternoon|evening|night)s?\\b)?`);
const EVERY_OTHER = new RegExp(`\\b(?:every|each)\\s+(?:other|second|2|two)\\s+(${UNIT}|(?:${FULL})s?)\\b(?:\\s+on\\s+(?:the\\s+)?(${FULL})s?\\b)?`);
const EVERY_UNIT = new RegExp(`\\b(?:every|each)\\s+(?:single\\s+)?(day|morning|afternoon|evening|night|weekday|weekdays|weekend|weekends|week|month)\\b|\\b(daily|nightly|weekly|monthly)\\b`);
const ODD = new RegExp(`\\b(?:(?:every|each)\\s+(?:third|3rd|three|3|fourth|4th|four|4|five|5|six|6|few|year|quarter|(?:first|1st|last|second|2nd|third|3rd|fourth|4th)\\s+(?:${FULL}))|(?:first|1st|second|2nd|third|3rd|fourth|4th|last)\\s+(?:${FULL})\\s+of\\s+(?:every|each|the)\\s+month|yearly|annually|quarterly|(?:twice|two times|three times|\\d times)\\s+a\\s+(?:week|month|day))\\b(?:\\s+(?:days?|weeks?|months?|${FULL}))?`);

// "MONTHLY REPORT" NAMES THE REPORT (10/10 item 07, Astra's own case: "Finish the monthly report" was filed as "Finish the Report",
// repeating every month). A bare weekly, monthly, daily or nightly is a repeat only where it stands as one: at the end of the line,
// or before a day, a time or a word that leads to one. In front of the thing it describes it is part of that thing's name.
const REPEAT_STANDS = /^\s*(?:$|[,.;!)]|(?:on|at|by|from|starting|until|till|for|in|each|every|before|after|and|\d|mon|tue|wed|thu|fri|sat|sun|morning|night|evening|afternoon|today|tomorrow|tonight)\b)/;
const listOf = (words: string): number[] => [...new Set([...words.matchAll(new RegExp(`(?:${SHORT})`, "g"))].map((m) => weekdayOf(m[0])))].sort((a, b) => a - b);

export function matchRepeat(lower: string): RepeatHit | null {
  const odd = ODD.exec(lower);
  if (odd) return { recurrence: "weekly", text: odd[0], odd: true };
  const other = EVERY_OTHER.exec(lower);
  if (other) {
    const unit = other[1]!, day = other[2] ?? (weekdayOf(unit) >= 0 && new RegExp(`^(?:${FULL})s?$`).test(unit) ? unit : "");
    if (day) return { recurrence: "weekly", days: [weekdayOf(day)], interval: 2, text: other[0] };
    return /^week(?:s)?$/.test(unit) ? { recurrence: "weekly", interval: 2, text: other[0] } : { recurrence: "weekly", text: other[0], odd: true };
  }
  const named = EVERY_LIST.exec(lower) ?? PLURAL_LIST.exec(lower);
  if (named) return { recurrence: "weekly", days: listOf(named[1]!), text: named[0] };
  const m = EVERY_UNIT.exec(lower) ?? /\bon (weekdays|weekends)\b/.exec(lower);
  if (!m) return null;
  if (m[2] && !REPEAT_STANDS.test(lower.slice(m.index + m[0].length))) return null;
  const word = m[1] ?? m[2]!;
  if (/^weekday/.test(word)) return { recurrence: "weekdays", text: m[0] };
  if (/^weekend/.test(word)) return { recurrence: "weekly", days: [0, 6], text: m[0] };
  if (word === "week" || word === "weekly") return { recurrence: "weekly", text: m[0] };
  if (word === "month" || word === "monthly") return { recurrence: "monthly", text: m[0] };
  return { recurrence: "daily", text: m[0] };
}

/** The repeat a line names, for the reminder sheet's quick read. One the sheet has no shape for is left in the words. */
export function resolveRepeat(lower: string): { recurrence: Recurrence; days?: number[]; text: string } | null {
  const r = matchRepeat(lower);
  return r && !r.odd && !r.interval ? r : null;
}

/** The last day a repeat runs: "until March 3rd", "through the end of January", "for the next 6 weeks". */
export function matchUntil(lower: string, today: string): { iso: string; text: string } | null {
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
  const span = new RegExp(`\\bfor\\s+(?:the\\s+)?(?:next\\s+)?(${HOW_MANY})\\s+(weeks?|months?)\\b`).exec(lower);
  if (!span) return null;
  const n = Math.round(countOf(span[1]!));
  const to = span[2]!.startsWith("w") ? addDays(today, n * 7) : comingMonthDay(today, Math.min(28, Number(today.slice(8))), n);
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
  /** The other half of the clock, when nothing in the words says which. */
  other?: { hhmm: string; end?: string };
}

const hm = (mins: number) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
const minsOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const at = (h: number, m: number, ap: "am" | "pm") => ((h % 12) + (ap === "pm" ? 12 : 0)) * 60 + m;

/** Words that name a thing people go to. Beside one, "5 to 7" is a stretch of the day. */
export const EVENT_WORD = /\b(?:practices?|practise|games?|scrimmages?|try-?outs?|tournaments?|tourney|match|meets?|meeting|lessons?|sessions?|training|work-?outs?|work out|lift(?:ing)?|camps?|clinics?|class(?:es)?|course|appointments?|appt|dentist|doctor|orthodontist|haircut|calls?|interviews?|lunch|dinner|breakfast|brunch|supper|drinks|coffee|party|birthday|wedding|concert|show|movie|date|flight|shift|work|hearing|conference|webinar|events?|fundraiser|banquet|ceremony|service|church|mass|recital|rehearsal|open gym|film|walk-?through|shoot-?around|bus|tee time|golf|tennis|yoga|therapy|physical|check-?up|massage|showing|inspection|closing|zoom|podcast|shoot|vacation|trip|holiday|retreat|reunion|graduation|funeral|appointment)\b/;

// AM OR PM, WHEN NOBODY SAID (22 December 2026). The words settle it where they can: dinner is evening, breakfast is morning, and 12:30 is
// lunchtime. One to six with nothing else said is the afternoon, because nobody books a haircut for 3:45 in the morning.
const AM_WORDS = /\b(?:breakfast|mornings?|sunrise|wake ?up|alarm|church|mass|sunday school|before (?:work|school))\b/;
const PM_WORDS = /\b(?:dinner|supper|evenings?|tonight|nights?|afternoons?|happy hour|drinks|bedtime|after (?:work|school|practice)|lunch|party|concert|movie|banquet)\b/;
function halves(h: number, lower: string): { likely: "am" | "pm"; sure: boolean } {
  if (h === 12) return { likely: "pm", sure: true };
  if (/\b(?:lunch|brunch)\b/.test(lower)) return { likely: h >= 9 ? "am" : "pm", sure: true };
  const am = AM_WORDS.test(lower), pm = PM_WORDS.test(lower);
  if (am !== pm) return { likely: am ? "am" : "pm", sure: true };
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
  const hit = (start: number) => { const end = endFrom(start); return { hhmm: hm(start), ...(end > start && end < 1440 ? { end: hm(end) } : {}) }; };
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
function matchRange(lower: string, loose: boolean): TimeHit | null {
  for (const m of lower.matchAll(RANGE)) {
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
const NEAR_HOUR = new RegExp(`\\b(?:around|about|by|for)\\s+(\\d{1,2})(?:ish)?\\b${COUNTED_AT}(?=\\s*(?:$|[,.;!?]|(?:on|with|and|then|today|tonight|tomorrow|this|next|every|${FULL}|${MONTH})\\b))`);
/** "In the morning", "at night": the half of the day said after the clock. Those words are part of the time. */
const SAID_AFTER = /^\s+(?:in the (?:morning|afternoon|evening)|at night|sharp)\b/;

function matchClock(lower: string, loose: boolean, days: readonly { at: number; end: number }[]): TimeHit | null {
  const range = matchRange(lower, loose);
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
  const ahead = h.now && date === h.today ? one((s) => s > h.now!) : null;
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
export function matchSoon(lower: string, today: string, now: string | undefined): (TimeHit & { date: string }) | null {
  const m = now ? SOON_RE.exec(lower) : null;
  if (!m) return null;
  const before = lower.slice(0, m.index), after = lower.slice(m.index + m[0].length);
  if (TOOK.test(before) || (before.trim() && !/^\s*(?:remind me|ping me|nudge me|alert me)\s*$/.test(before) && !/^\s*(?:$|[,.;!?]|please\b|pls\b|to\b)/.test(after))) return null;
  const said = m[2] ?? m[6], unit = m[3] ?? m[7];
  const n = said ? countOf(said) : 0;
  const mins = m[1] ? 30 : /^h/.test(unit!) ? Math.round(n * 60) + (m[4] ? 30 : 0) + +(m[5] ?? 0) : Math.round(n);
  if (!mins || mins >= 1440) return null;
  const then = minsOf(now!) + mins;
  return { hhmm: hm(then % 1440), text: m[0], date: addDays(today, Math.floor(then / 1440)) };
}

/** Everything one line says about when. The settling of AM and PM is the caller's, who knows the day and the calendar. */
export interface WhenRead { time: TimeHit | null; day: DayHit | null; repeat: RepeatHit | null; until: { iso: string; text: string } | null }
export function readWhen(lower: string, today: string): WhenRead {
  const repeat = matchRepeat(lower), until = repeat ? matchUntil(lower, today) : null;
  // The days a repeat runs on, and the day it ends, are not the day it starts. Blanked, so every other position stands.
  const without = (s: string, text?: string) => (text ? s.replace(text, " ".repeat(text.length)) : s);
  const open = without(without(lower, until?.text), repeat?.days || repeat?.odd ? repeat.text : undefined);
  // "January 3 to 6" is four days. It was read as 3:00 to 6:00.
  const timed = daysIn(open, today, true).filter((d) => d.through && !/^\s*(?:am|pm|a\.m|p\.m|o'?clock|:)/.test(open.slice(d.end))).reduce((s, d) => s.slice(0, d.at) + " ".repeat(d.end - d.at) + s.slice(d.end), open), strict = matchTime(timed);
  let days = daysIn(open, today, !!strict);
  const time = strict ?? (days.length || repeat || EVENT_WORD.test(lower) ? matchTime(timed, true, days) : null);
  if (!strict && time && !days.length) days = daysIn(open, today, true);
  return { time, day: days.find((d) => !d.past) ?? days[0] ?? null, repeat, until };
}

/** Nothing in it but when: "tomorrow", "at 5 on friday", "8", "6 to 8". */
export function onlyWhen(lower: string, today: string): boolean {
  let left = lower;
  const time = matchTime(left, true), clock = /^(?:at\s+|around\s+)?\d{1,2}(?::[0-5]\d)?\s*(?:am|pm)?\b/.exec(left);
  if (time) left = left.replace(time.text, " "); else if (clock) left = left.replace(clock[0], " ");
  for (const d of daysIn(left, today, true)) left = left.replace(d.text, " ");
  return !/[a-z0-9]/.test(left.replace(/\b(?:at|on|from|for|and|again|too|also|the|in)\b/g, " "));
}

/** An end that a length gives, or none when it would run past midnight. */
export const endAfter = (start: string, mins: number): string | undefined => (minsOf(start) + mins < 1440 ? addMinutes(start, mins) : undefined);
