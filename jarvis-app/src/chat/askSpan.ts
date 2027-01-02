// WHICH DAYS A QUESTION IS ABOUT (Dave, 26 December 2026: "answered from his real records for any day he names, in any wording, meanings tested not
// phrases"). A day, a week, a month, "the last ten days", "since November", and the part of the day beside it, worked out in code from the
// clock. The days ahead are read by the same reader that files his events (paste/when.ts), so a question and an answer can never mean two
// different Thursdays. `past`: he asked about what has been, so a bare Tuesday is the one gone by.
//
// Pure. The words given here are lower case and have been through normalizeSpoken.
import { addDays } from "../schedule/calendar";
import { shortDate } from "../shared/dateFormat";
import { daysIn, matchTime } from "../paste/when";
import { sinceHoliday } from "../shared/holidays";

export interface DayPart { /** HH:MM, the first minute asked about. */ from: string; /** The first minute that is not. */ to: string; label: string }
export interface AskSpan {
  from: string; to: string;
  /** "Tomorrow", "Thursday, Jan 1", "This Month". */
  label: string;
  part?: DayPart;
  /** Only what is still to come on the first day. */
  rest?: true;
  /** "By Wednesday", "before the 5th": everything from now up to a day. What was due before today is still owed by then, so it counts. */
  by?: true;
}

const pad = (n: number) => String(n).padStart(2, "0");
const at = (iso: string) => new Date(iso + "T12:00:00");
const monday = (iso: string) => addDays(iso, -((at(iso).getDay() + 6) % 7));
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const COUNT: Record<string, number> = { a: 1, one: 1, two: 2, "a couple": 2, "a couple of": 2, couple: 2, "couple of": 2, few: 3, "a few": 3, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, thirty: 30, sixty: 60, ninety: 90 };
const N = "\\d{1,3}|a couple of|a couple|couple of|couple|a few|few|one|two|three|four|five|six|seven|eight|nine|ten|thirty|sixty|ninety";
const count = (w: string) => COUNT[w] ?? Number(w);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Today", "Tomorrow", "Yesterday", or the day by name with its date. */
export function dayLabel(iso: string, today: string): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, 1)) return "Tomorrow";
  if (iso === addDays(today, -1)) return "Yesterday";
  return `${at(iso).toLocaleDateString("en-US", { weekday: "long" })}, ${shortDate(iso)}`;
}
const month = (y: number, m: number) => {
  const first = new Date(y, m, 1, 12), last = new Date(y, m + 1, 0, 12);
  return { from: `${first.getFullYear()}-${pad(first.getMonth() + 1)}-01`, to: `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}` };
};

/** Morning, afternoon, evening, "after 3", "before noon", "between 2 and 4", "at 3". */
export function readPart(q: string): DayPart | null {
  const between = /\b(?:between|from)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon)\s*(?:and|to|-|until|till)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight)\b/.exec(q);
  if (between) {
    const t = matchTime(`${between[1]} to ${between[2]}`.replace(/^/, "from "), true);
    if (t?.end) return { from: t.hhmm, to: t.end, label: "" };
  }
  const edge = /\b(after|before|by|until|till|past)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon)\b(?!\s*(?:days?|weeks?|months?))/.exec(q);
  if (edge) {
    const t = matchTime(`at ${edge[2]}`, true);
    if (t) return /^(?:after|past)$/.test(edge[1]!) ? { from: t.hhmm, to: "24:00", label: "" } : { from: "00:00", to: t.hhmm, label: "" };
  }
  if (/\b(?:morning|before (?:work|school|lunch))\b/.test(q)) return { from: "00:00", to: "12:00", label: "Morning" };
  if (/\b(?:afternoon|after (?:lunch|school))\b/.test(q)) return { from: "12:00", to: "17:00", label: "Afternoon" };
  if (/\b(?:tonight|evening|last night|after (?:work|dinner)|night)\b/.test(q)) return { from: "17:00", to: "24:00", label: "Evening" };
  if (/\b(?:at|for|over) lunch(?:time)?\b/.test(q)) return { from: "11:30", to: "13:30", label: "" };
  return null;
}

/** The days the words name, or null when they name none. `early`: it is before five in the morning, when "tomorrow" may well mean the day that
 *  has already begun, so tomorrow says which day it is. */
export function readSpan(q: string, today: string, o: { past?: boolean; early?: boolean } = {}): AskSpan | null {
  const said = days(q, today, !!o.past), s = said && !o.past && !STRETCH.test(q) ? upTo(q, said, today) : said;
  if (!s) return null;
  if (o.early && s.label === "Tomorrow") s.label = `Tomorrow, ${dayLabel(s.from, s.from === today ? "" : addDays(today, -9))}`;
  const part = s.from === s.to ? readPart(q) : null;
  return part ? { ...s, part } : s;
}

/** "WHAT'S DUE BY WEDNESDAY" IS EVERYTHING UP TO WEDNESDAY (28 December 2026). It was answered with Wednesday alone, so what was late and what was due
 *  Monday and Tuesday were not in it. "How long until Friday" asks for a number, and "before practice Friday" is about the practice. */
const A_DAY = `(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|mon|tue|wed|thu|fri|sat|sun|week(?:end)?|month|year|(?:${MONTHS.map((x) => `${x}|${x.slice(0, 3)}`).join("|")})\\b|\\d{1,2}(?:st|nd|rd|th)\\b|\\d{1,2}\\/\\d{1,2})`;
const UP_TO = new RegExp(`(?<!\\b(?:run|walk|talk|take|go|going|step|look|looking|read|get|lead|guide)\\s+(?:(?:me|us|you)\\s+)?)\\b(by|before|until|till|til|through|thru|between now and|from now (?:to|until|till|through|thru)|from today (?:to|until|till|through|thru))\\s+((?:the\\s+)?(?:very\\s+)?end\\s+of\\s+)?(?:(?:the|this|my|next|coming|day\\s+after)\\s+)*${A_DAY}`);
/** "Monday through Wednesday": from the one to the other, and not everything up to the last. */
const STRETCH = new RegExp(`\\b(?!(?:today|tonight)\\b)${A_DAY}(?:\\s+\\d{1,2}(?:st|nd|rd|th)?)?\\s+(?:through|thru|till|until|til|to|-)\\s+(?:the\\s+)?${A_DAY}`, "i");
function upTo(q: string, s: AskSpan, today: string): AskSpan {
  const m = UP_TO.exec(q);
  if (!m || /\bhow (?:long|many|much|soon)\b/.test(q)) return s;
  const word = m[1] === "before" ? "Before" : m[1] === "by" ? "By" : "Through", whole = !!m[2], week = s.label === "The Rest of This Week" || s.label === "This Week" || s.label === "The Week Ahead";
  const to = word === "Before" && !whole && !week ? addDays(s.from, -1) : word === "By" && s.label === "This Weekend" ? s.from : s.to;
  return { from: today, to, label: week ? s.label : `${word} ${whole ? "the End of " : ""}${s.label.replace(/^This Weekend$/, "the Weekend")}`, by: true };
}

function days(q: string, today: string, past: boolean): AskSpan | null {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1, mon = monday(today);
  const one = (iso: string): AskSpan => ({ from: iso, to: iso, label: dayLabel(iso, today) });
  const back = new RegExp(`\\b(?:past|last|previous)\\s+(${N})\\s+(days?|weeks?|months?)\\b`).exec(q);
  if (back) {
    const n = count(back[1]!), unit = back[2]![0];
    const from = unit === "m" ? (() => { const d = new Date(y, m - n, Number(today.slice(8)), 12); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })() : addDays(today, -(unit === "w" ? n * 7 : n) + (unit === "d" ? 1 : 0));
    return { from, to: today, label: `The Last ${n} ${cap(back[2]!.replace(/s$/, ""))}${n === 1 ? "" : "s"}` };
  }
  const ahead = new RegExp(`\\b(?:next|coming)\\s+(${N})\\s+(days?|weeks?|months?)\\b`).exec(q);
  if (ahead) { const n = count(ahead[1]!), k = ahead[2]![0] === "d" ? n : ahead[2]![0] === "w" ? n * 7 : n * 30; return { from: today, to: addDays(today, k), label: `The Next ${n} ${cap(ahead[2]!.replace(/s$/, ""))}${n === 1 ? "" : "s"}` }; }
  // "The weekend of the 23rd", "the week of January 18": the one that day is in. It was answered for this week, and for this weekend.
  const holds = /\bweek(end)?s?\s+of\s+(?:the\s+)?(?=\S)/.exec(q), in_ = holds ? daysIn(`on the ${q.slice(holds.index + holds[0].length)}`, today, true)[0] ?? daysIn(q.slice(holds.index + holds[0].length), today, true)[0] : undefined;
  if (holds && in_) {
    const dow = at(in_.iso).getDay(), sat = addDays(in_.iso, dow === 0 ? -1 : 6 - dow), first = monday(in_.iso);
    return holds[1] ? { from: sat, to: addDays(sat, 1), label: `The Weekend of ${shortDate(sat)}` } : { from: first, to: addDays(first, 6), label: `The Week of ${shortDate(first)}` };
  }
  // "The weekend after next", "the week after next": the one past the next one.
  const past2 = /\bweek(end)?\s+after\s+next\b/.exec(q);
  if (past2) return past2[1] ? { from: addDays(mon, 19), to: addDays(mon, 20), label: `The Weekend of ${shortDate(addDays(mon, 19))}` } : { from: addDays(mon, 14), to: addDays(mon, 20), label: `The Week of ${shortDate(addDays(mon, 14))}` };
  // "Since New Year's", "since Christmas": the last one there was.
  const feast = past ? sinceHoliday(q, today) : null;
  if (feast) return { from: feast, to: today, label: `Since ${shortDate(feast)}` };
  // "Tuesday of last week", "last week on Tuesday": that one day. It was answered for the whole week.
  const ofWeek = new RegExp(`\\b(${DAYS.join("|")})\\s+(?:of|in|from)\\s+(last|this|next)\\s+week\\b|\\b(last)\\s+week(?:'s)?\\s+(?:on\\s+)?(${DAYS.join("|")})\\b`).exec(q);
  if (ofWeek) { const which = ofWeek[2] ?? ofWeek[3]!, n = (DAYS.indexOf(ofWeek[1] ?? ofWeek[4]!) + 6) % 7; return one(addDays(mon, n + (which === "last" ? -7 : which === "next" ? 7 : 0))); }
  if (/\b(?:rest of|left (?:of|in)|remaining|else) (?:the |my |this )?(?:day|today|tonight)\b|\bleft (?:for )?(?:today|tonight)\b|\b(?:else|remaining)\b.*\b(?:today|tonight)\b/.test(q)) return { ...one(today), label: "The Rest of Today", rest: true };
  if (/\blast week(?!end)\b/.test(q)) return { from: addDays(mon, -7), to: addDays(mon, -1), label: "Last Week" };
  if (/\bnext week(?!end)\b(?!\s+(?:on\s+)?(?:sun|mon|tue|wed|thu|fri|sat))/.test(q)) return { from: addDays(mon, 7), to: addDays(mon, 13), label: "Next Week" };
  if (/\b(?:this|the|my|rest of the) week(?!end)(?:'s)?\b|\bweek so far\b|\bweekly\b/.test(q)) return past || /\bso far\b/.test(q) ? { from: mon, to: today, label: "This Week" } : at(today).getDay() === 0 && !/\brest of\b/.test(q) ? { from: today, to: addDays(today, 7), label: "The Week Ahead" } : { from: today, to: addDays(mon, 6), label: today === mon ? "This Week" : "The Rest of This Week" };
  if (/\blast weekend\b/.test(q)) return { from: addDays(mon, -2), to: addDays(mon, -1), label: "Last Weekend" };
  if (/\bnext weekend\b/.test(q)) return { from: addDays(mon, 12), to: addDays(mon, 13), label: "Next Weekend" };
  if (/\bweekend\b/.test(q)) return at(today).getDay() === 0 ? one(today) : { from: addDays(mon, 5), to: addDays(mon, 6), label: "This Weekend" };
  if (/\blast month\b/.test(q)) return { ...month(y, m - 1), label: "Last Month" };
  if (/\bnext month\b/.test(q)) return { ...month(y, m + 1), label: "Next Month" };
  if (/\b(?:this|the|my) month\b|\bmonth so far\b|\bmonthly\b/.test(q)) return { ...month(y, m), label: "This Month" };
  if (/\b(?:this|the) year\b|\byear (?:to date|so far)\b|\bytd\b/.test(q)) return { from: `${y}-01-01`, to: `${y}-12-31`, label: "This Year" };
  if (/\blast year\b/.test(q)) return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: "Last Year" };
  if (/\bday before yesterday\b/.test(q)) return one(addDays(today, -2));
  if (/\byesterday\b|\blast night\b/.test(q)) return one(addDays(today, -1));
  const ago = new RegExp(`\\b(${N})\\s+(days?|weeks?)\\s+ago\\b`).exec(q);
  if (ago) return one(addDays(today, -count(ago[1]!) * (ago[2]![0] === "w" ? 7 : 1)));
  // "In November" with nothing after it is the month; "November 3rd" is a day, read below. "May" is a month only where it stands as one.
  const named = new RegExp(`\\b(?:(in|for|from|during|since|of|this|last|next|all(?: of)?)\\s+)?(${MONTHS.join("|")})\\b(?:\\s+(20\\d{2})\\b|(?!\\s+(?:the\\s+)?\\d))`).exec(q);
  if (named && (named[2] !== "may" || named[1]) && !(named[2] === "march" && !named[1])) {
    const want = MONTHS.indexOf(named[2]!), year = named[3] ? Number(named[3]) : past || named[1] === "last" || named[1] === "since" ? (want <= m && !(named[1] === "last" && want === m) ? y : y - 1) : want >= m ? y : y + 1;
    const span = month(year, want), label = cap(named[2]!) + (year === y ? "" : ` ${year}`);
    return named[1] === "since" ? { from: span.from, to: today, label: `Since ${label}` } : { ...span, label };
  }
  // A weekday he looks back on. "Last Tuesday" says so itself; "what did I have on Tuesday" says it with "did".
  const wd = new RegExp(`\\b(?:(last|this past|past)\\s+)?(${DAYS.join("|")}|mon|tues?|weds?|thu(?:rs?)?|fri|sat|sun)(?:'s)?\\b`).exec(q);
  if (wd && (wd[1] || past)) { const n = (at(today).getDay() - DAYS.findIndex((d) => d.startsWith(wd[2]!.slice(0, 3))) + 7) % 7 || 7; return one(addDays(today, -n)); }
  // "Between January 5 and 9": the month said once.
  const said = q.replace(new RegExp(`\\b(between|from)\\s+(?:the\\s+)?((?:${MONTHS.join("|")})\\s+\\d{1,2})(?:st|nd|rd|th)?\\s+(?:and|to|-)\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)`), "$1 $2 to $3");
  const hits = daysIn(said, today, true), h = hits[0];
  if (!h) return null;
  const since = /\bsince\s+(?:the\s+)?$/.test(q.slice(0, h.at));
  // A date he looks back on is the last one: "what did I do on December 3rd", asked in January; "the 20th", asked on the 26th.
  const dated = new RegExp(`${MONTHS.map((x) => x.slice(0, 3)).join("|")}|\\/|20\\d\\d`).test(h.text);
  const iso = past && h.iso > today ? (() => { const d = at(h.iso), b = dated ? new Date(d.getFullYear() - 1, d.getMonth(), d.getDate(), 12) : new Date(d.getFullYear(), d.getMonth() - 1, d.getDate(), 12); return `${b.getFullYear()}-${pad(b.getMonth() + 1)}-${pad(b.getDate())}`; })() : h.iso;
  if (since) return { from: iso, to: today, label: `Since ${shortDate(iso)}` };
  const second = hits[1], range = second && /^\s*(?:and|to|through|thru|until|-)\s*(?:the\s+)?$/.test(q.slice(h.end, second.at)) && /\b(?:between|from)\s+(?:the\s+)?$/.test(q.slice(0, h.at)) ? second.iso : h.through ?? (h.more?.length === 1 && /\bbetween\s+(?:the\s+)?$/.test(q.slice(0, h.at)) ? h.more[0] : undefined);
  return range && range > iso ? { from: iso, to: range, label: `${shortDate(iso)} to ${shortDate(range)}` } : one(iso);
}

/** Every day of it, `most` at the longest. */
export function eachDayOf(s: Pick<AskSpan, "from" | "to">, most = 62): string[] {
  const out: string[] = [];
  for (let d = s.from; d <= s.to && out.length < most; d = addDays(d, 1)) out.push(d);
  return out;
}
