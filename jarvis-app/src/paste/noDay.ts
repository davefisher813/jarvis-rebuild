// DAY WORDS NOTHING HERE CAN PUT A DAY TO (30 December 2026, Duet's stress test:
// 14 of 42 ways to say a day were saved for the next time that hour came round,
// and the receipt said Saved). "Dentist February 29 at 3", "lunch with Kim next
// month at noon", "Christmas party at 7", "game last Friday at 6": a clock with no
// day beside it is today's or tomorrow's, but only when he said no day. When he
// did, and it is not one the reader could work out, the day is asked for.
//
// This finds those words. It is read only once the day reader (when.ts) has
// found no day, and it never names one itself. Pure; the words are lower case.
import { UNDATED, holidaysIn } from "../shared/holidays";
import { COUNTED, EVENT_WORD, FULL, MONTH, dateOf, monthOf } from "./when";

export interface NoDay {
  text: string; at: number;
  /** `never`: there is no such day ("April 31"). `past`: it has gone by. `open`: a stretch, or a name with no one date. */
  why: "never" | "past" | "open";
}

const NEVER: readonly [RegExp, (m: RegExpExecArray, today: string) => boolean][] = [
  [new RegExp(`\\b(${MONTH})\\.?\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)(?:,?\\s+(20\\d{2})\\b)?`, "g"), (m, t) => real(t, monthOf(m[1]!), Number(m[2]), m[3])],
  [new RegExp(`\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\s+(?:of\\s+)?(${MONTH})\\b(?:,?\\s+(20\\d{2})\\b)?`, "g"), (m, t) => real(t, monthOf(m[2]!), Number(m[1]), m[3])],
  [/(?<![\d/$.])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])(?!\s*(?:an?\s+)?(?:hours?|hrs?|minutes?|mins?|miles?|cups?|off|of|price)\b)/g, (m, t) => Number(m[1]) > 12 || (Number(m[1]) === 24 && m[2] === "7") || !Number(m[1]) || !Number(m[2]) || real(t, Number(m[1]) - 1, Number(m[2]), m[3])],
  [/\b(20\d{2})-(\d{2})-(\d{2})\b/g, (m, t) => real(t, Number(m[2]) - 1, Number(m[3]), m[1])],
];
function real(today: string, month: number, day: number, year?: string): boolean {
  if (!day || day > 39) return true;
  const y = year ? (year.length === 2 ? 2000 + Number(year) : Number(year)) : Number(today.slice(0, 4)), here = dateOf(y, month, day);
  return !!here || (!year && !!dateOf(y + 1, month, day) && month < Number(today.slice(5, 7)) - 1);
}

/** What a stretch is about is not when a thing is: "the plan for next week", "next month's roster". */
const OF = /\b(?:for|about|of|from|regarding|re:?)\s+(?:the\s+)?$/, WHOSE = /^['\u2019]s\s+[a-z]/;
const OPEN = new RegExp(`\\b(?:(?:(?:some\\s?time|at\\s+some\\s+point|early|earlier|late|later|by|before|during|in|the)\\s+)*(?:(?:week|weekend|month|(?:${FULL}))\\s+after\\s+(?:next|this|that)|(?:next|this|the\\s+following)\\s+(?:week|month|year|quarter|season|spring|summer|fall|winter))|(?:the\\s+)?(?:end|beginning|start|middle|first\\s+(?:week|half)|last\\s+(?:week|half))\\s+of\\s+(?:(?:the|this|next)\\s+(?:week|month|year)|${MONTH})|(?:early|mid|late)[- ](?:${MONTH})|in\\s+(?:${MONTH})\\b(?!\\s*\\d)|(?:in\\s+)?(?:a\\s+few|several|some)\\s+(?:days|weeks|months)(?:\\s+from\\s+now)?|(?:some|one|another|any)\\s?day(?:\\s+soon)?|(?:the\\s+)?(?:following|next)\\s+day|${UNDATED}|(?:[a-z]+['\\u2019]?s?\\s+){1,2}day\\s+weekend)\\b`, "g");
const PAST = new RegExp(`\\b(?:(?:the\\s+)?day\\s+before\\s+yesterday|yesterday(?:\\s+(?:morning|afternoon|evening|night))?|last\\s+(?:night|week|weekend|month|year|${FULL})|the\\s+other\\s+(?:day|night|week)|earlier\\s+(?:today|this\\s+week)|(?:\\d{1,3}|an?|one|two|three|four|five|six|a\\s+few|a\\s+couple(?:\\s+of)?)\\s+(?:days?|weeks?|months?|years?)\\s+ago)\\b`, "g");

const first = (re: RegExp, lower: string, ok: (m: RegExpExecArray) => boolean) => { for (const m of lower.matchAll(re)) if (ok(m as RegExpExecArray)) return m; return null; };

/** The day words left in a line whose day could not be read, or null when he named none. */
export function noDayIn(lower: string, today: string): NoDay | null {
  for (const [re, fine] of NEVER) {
    const m = first(re, lower, (x) => !fine(x, today) && !COUNTED.test(lower.slice(x.index + x[0].length)));
    if (m) return { text: m[0], at: m.index!, why: "never" };
  }
  const stands = (m: RegExpExecArray) => !OF.test(lower.slice(0, m.index)) && !WHOSE.test(lower.slice(m.index + m[0].length));
  const past = first(PAST, lower, stands), open = first(OPEN, lower, stands);
  if (open) return { text: open[0], at: open.index!, why: "open" };
  if (past) return { text: past[0], at: past.index!, why: "past" };
  // "Christmas party at 7": the day is in what it is called. It may be that day and may not.
  const named = holidaysIn(lower, today).find((h) => new RegExp(`^\\s+(?:[a-z'\\u2019]+\\s+){0,2}?${EVENT_WORD.source}`).test(lower.slice(h.end)));
  return named ? { text: lower.slice(named.at, named.end), at: named.at, why: "open" } : null;
}
