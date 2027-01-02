// COULD HE HAVE SAID THAT (28 December 2026). What the AI asks for is his own words only when the thing, its day, its hour and its amount are in his line
// (own.ts), and those were looked for as digits and by the app's own reader. But the AI is asked exactly when the app's own reader could not read him. So
// "at three", "eighty five on gift cards" and "the twenty third at six" were never his: of 60 dictated lines a real model read right, 37 came back to him on a
// card for things he had said himself.
//
// So a number, an hour or a day is looked for the way people say it. It asks only whether his words allow it, never which one he meant: the AI has read that,
// the receipt says it, and there is an Undo. A day or an hour his words do not allow is still not his. Pure.
import { addDays } from "../../schedule/calendar";

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const ORDINALS = "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(" ");
const VALUE = new Map<string, number>([...ONES.map((w, i) => [w, i] as const), ...TENS.map((w, i) => [w, (i + 2) * 10] as const)]);
const flat = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/(\d),(?=\d{3}\b)/g, "$1");

/** Every number in a line, in digits or in words, and what two of them said one after the other can come to: "one fifty" is 150 and 1.50, "sixty two fifty" is
 *  62.50, "one oh five" is 105, and "6250" off a phone's dictation is 62.50 as well. */
export function numbersSaid(text: string): Set<number> {
  const out = new Set<number>(), add = (n: number) => out.add(Math.round(n * 100) / 100), t = flat(text);
  /** `d`: it was written in digits, so "20 5" is two numbers and "twenty five" is one. */
  let run: { n: number; d?: true }[] = [], end = 0;
  const close = () => {
    const r: { n: number; d?: true }[] = [];
    for (const x of run) {
      const p = r[r.length - 1], one = p && !p.d && !x.d && ((p.n >= 20 && p.n < 100 && p.n % 10 === 0 && x.n > 0 && x.n < 10) || (p.n >= 100 && p.n % 100 === 0 && x.n < 100) || (p.n >= 1000 && x.n < 1000));
      if (one) p.n += x.n; else r.push({ ...x });
    }
    r.forEach(({ n }, i) => {
      const b = r[i + 1]?.n, c = r[i + 2]?.n;
      add(n);
      if (b === undefined) return;
      if (b >= 10 && b < 100) { add(n * 100 + b); add(n + b / 100); if (c !== undefined && c >= 10 && c < 100) add(n * 100 + b + c / 100); }
      if (b === 0 && c !== undefined && c < 10) { add(n * 100 + c); add(n + c / 100); }
    });
    run = [];
  };
  for (const m of t.matchAll(/\d+(?:\.\d+)?|[a-z]+/g)) {
    const w = m[0], gap = t.slice(end, m.index), last = run[run.length - 1];
    end = m.index + w.length;
    if (run.length && !/^[\s:-]*$/.test(gap)) close();
    if (/^\d/.test(w)) { run.push({ n: Number(w), d: true }); if (/^\d{3,5}$/.test(w)) add(Number(w) / 100); continue; }
    if (/^(?:hundred|thousand|grand|k|dozen)$/.test(w)) { const by = w === "hundred" ? 100 : w === "dozen" ? 12 : 1000; if (w === "k" && !last) { close(); continue; } if (last && last.n < 100) { run.pop(); run.push({ n: last.n * by }); } else if (last && by === 1000) last.n *= by; else run.push({ n: by }); continue; }
    const v = w === "oh" || w === "o" ? (last ? 0 : undefined) : VALUE.get(w) ?? VALUE.get(w.replace(/ies$/, "y").replace(/s$/, ""));
    if (v !== undefined) run.push({ n: v });
    else if (w !== "and" && w !== "a") close();
  }
  close();
  if (/\band\s+a\s+half\b/.test(t)) for (const n of [...out]) add(n + 0.5);
  return out;
}
/** The days of the month he named by their words, and every number: "the second" is 2. For what a name may hold, never for what a thing cost. */
export function everyNumber(text: string): Set<number> {
  const t = flat(text), out = numbersSaid(t);
  ORDINALS.forEach((w, i) => { if (new RegExp(`(?<!(?:twenty|thirty)[- ])\\b${w}\\b`).test(t)) out.add(i + 1); });
  for (const m of t.matchAll(/\b(twenty|thirty)[- ]([a-z]+)\b/g)) { const i = ORDINALS.indexOf(m[2]!); if (i >= 0 && i < 9) out.add((m[1] === "twenty" ? 20 : 30) + i + 1); }
  if (/\bthirtieth\b/.test(t)) out.add(30);
  for (const m of t.matchAll(/\b(\d+)(?:st|nd|rd|th)\b/g)) out.add(Number(m[1]));
  return out;
}
/** Is this amount one he said? "$54", "54", "fifty four bucks", "one fifty". */
export const couldCost = (cents: number, text: string): boolean => numbersSaid(text).has(Math.abs(cents) / 100);

// ---- an hour ----

/** A length of time, or where one thing stands to another: the hour is worked out from it ("a half hour later", "right after Tyler", "back an hour"). */
const WORKED_OUT = /\b(?:hours?|hrs?|half|min(?:ute)?s?|later|earlier|after|before|when\s+(?:i|we|he|she|they|it)|till|until|same\s+time|usual|right\s+(?:when|as)|done\s+with|ends?|over|as\s+soon\s+as|heads\s+up|on\s+(?:my|the)\s+way)\b/;
const PARTS: [RegExp, number, number][] = [
  [/\b(?:morning|mornings|breakfast|first\s+thing|a\.?m)\b/, 4, 12], [/\b(?:noon|lunch|lunchtime|midday)\b/, 11, 14], [/\b(?:afternoon|afternoons)\b/, 12, 18],
  [/\b(?:evening|evenings|dinner\s?time|after\s+work)\b/, 16, 22], [/\b(?:night|nights|tonight|bedtime|before\s+bed)\b/, 17, 24], [/\bmidnight\b/, 0, 1], [/\bend\s+of\s+(?:the\s+)?day\b/, 15, 20],
];
/** Is this hour one he said, or one he left to be worked out ("right after Tyler", "a half hour later")? `parts`: a part of the day is enough ("Tuesday
 *  morning"), which a reminder may ring by and his calendar may not. */
export function couldBeTime(hhmm: string, text: string, parts = false): boolean {
  const t = flat(text), said = numbersSaid(t), h = Number(hhmm.slice(0, 2)), m = Number(hhmm.slice(3, 5)), h12 = h % 12 || 12, next = (h12 % 12) + 1;
  const hour = (n: number) => said.has(n) || (n === 12 && /\b(?:noon|midnight)\b/.test(t));
  if (m === 0 && (hour(h12) || said.has(h))) return true;
  if (m && (said.has(h12 * 100 + m) || said.has(h * 100 + m))) return true;
  if (m && (hour(h12) || said.has(h)) && (said.has(m) || (m === 30 && /\bhalf\b/.test(t)) || (m === 15 && /\bquarter\b/.test(t)))) return true;
  if (m && hour(next) && ((m === 45 && /\bquarter\b/.test(t)) || said.has(60 - m))) return true;
  return (parts && PARTS.some(([re, from, to]) => re.test(t) && h >= from && h < to)) || WORKED_OUT.test(t);
}

/** Is this very hour in his words, and not only one it could be worked out to? For a thing of his he points at by nothing but when it starts. */
export function saysHour(hhmm: string, text: string): boolean {
  const said = numbersSaid(flat(text)), h = Number(hhmm.slice(0, 2)), m = Number(hhmm.slice(3, 5)), h12 = h % 12 || 12;
  return m ? said.has(h12 * 100 + m) || said.has(h * 100 + m) || (said.has(h12) && said.has(m) && new RegExp(`\\b${h12}:${String(m).padStart(2, "0")}\\b`).test(text)) : said.has(h12);
}

// ---- a day ----

const DAYS = "sunday monday tuesday wednesday thursday friday saturday".split(" "), SHORT = ["sun", "mon", "tues?", "wed(?:s|nes)?", "thur?s?", "fri", "sat"];
const MONTHS = "january february march april may june july august september october november december".split(" ");
/** Days with a name of their own, as month and day. */
const NAMED: [RegExp, (y: number) => string][] = [
  [/\bnew\s+year'?s?\s+eve\b/, (y) => `${y}-12-31`], [/\bnew\s+year'?s?(?:\s+day)?\b(?!\s+eve)/, (y) => `${y}-01-01`], [/\bchristmas\s+eve\b/, (y) => `${y}-12-24`], [/\bchristmas\b(?!\s+eve)/, (y) => `${y}-12-25`],
  [/\bvalentine'?s?\b/, (y) => `${y}-02-14`], [/\bhalloween\b/, (y) => `${y}-10-31`], [/\b(?:fourth|4th)\s+of\s+july\b/, (y) => `${y}-07-04`],
];
/** A day that hangs on another one, or on a stretch of them: which one it is has to be worked out. */
const HANGS = /\b(?:(?:day|night|morning|evening|week|weekend)\s+(?:before|after|of)|that\s+(?:day|morning|afternoon|evening|night|week|weekend|\w+day)|same\s+day|before|after|by|until|till|within|in\s+(?:a|an|one|two|three|four|five|six|\d+)\s+(?:days?|weeks?|months?)|(?:a|one|two|three|\d+)\s+(?:days?|weeks?|months?)\s+(?:from|later|out|earlier)|next\s+(?:week|month|year|time)|this\s+(?:week|month)|weekend|(?:end|beginning|start|middle|first\s+week|last\s+week|first|last)\s+(?:of|in)|(?:bump|push|move|slide|put)\s+(?:it|that|them|him|her)\s+(?:back|out|up|off)|a\s+week|a\s+month|every\w*|each|daily|weekly|monthly|weekdays?|\w+days)\b/;
/** Could this day be the one he named? True as well for a day that has to be worked out from what he said ("the day before the clinic"). */
export function couldBeDay(iso: string, text: string, today: string): boolean {
  const t = flat(text), d = new Date(`${iso}T12:00:00`), n = d.getDate(), dow = d.getDay(), y = d.getFullYear();
  if (iso === today && /\b(?:today|tonight|now|this\s+(?:morning|afternoon|evening)|later|just|earlier|in\s+(?:a|an|\d+|\w+)\s+(?:min(?:ute)?s?|hours?|bit|sec(?:ond)?s?))\b/.test(t)) return true;
  if (iso === addDays(today, 1) && /\b(?:tomorrow|tmrw?|tmw|2morrow)\b/.test(t)) return true;
  if (iso === addDays(today, -1) && /\b(?:yesterday|last\s+night)\b/.test(t)) return true;
  if (new RegExp(`\\b(?:${DAYS[dow]}|${SHORT[dow]})(?:'?s)?\\b`).test(t)) return true;
  // The date itself: "the 23rd", "jan 10", "1/10", "the twenty third".
  if (new RegExp(`\\b${n}(?:st|nd|rd|th)\\b|\\b(?:${MONTHS.map((m) => `${m}|${m.slice(0, 3)}`).join("|")}|sept)\\.?\\s+(?:the\\s+)?${n}\\b|\\b${n}\\s+(?:of\\s+)?(?:${MONTHS.map((m) => m.slice(0, 3)).join("|")})|\\b0?${d.getMonth() + 1}[/-]0?${n}\\b|\\bthe\\s+${n}\\b`).test(t)) return true;
  const o = n <= 20 ? ORDINALS[n - 1]! : n < 30 ? `twenty[- ]${ORDINALS[n - 21]!}` : n === 30 ? "thirtieth" : "thirty[- ]first";
  if (new RegExp(`(?<!(?:twenty|thirty)[- ])\\b${o}\\b`).test(t)) return true;
  if (NAMED.some(([re, on]) => re.test(t) && on(y) === iso)) return true;
  // "Sometime in March", "starting in January": the first of it, or any day of it.
  if (new RegExp(`\\b${MONTHS[d.getMonth()]}\\b`).test(t)) return true;
  return HANGS.test(t);
}
