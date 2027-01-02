// THE DAYS THAT GO BY A NAME (30 December 2026, Duet's stress test). "Dinner with
// Kim New Year's Day at 6pm" was saved for the next evening, with the day's words
// left in the name. Every day with one date a year is worked out here, once, for
// the reader of a line (paste/when.ts) and for "how long until Christmas"
// (chat/records/days.ts). A day this list cannot work out (Hanukkah, Eid, the
// Super Bowl's own Sunday past next year) is named in UNDATED, so a line that says
// one is asked about and never put on some other day.
//
// Pure. The words given here are lower case.

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, month: number, day: number) => { const d = new Date(y, month, day, 12); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** The nth such weekday of a month, 1 to 5, or its last (-1). Null: that month has no fifth one. */
export function nthWeekday(y: number, month: number, wd: number, n: number): string | null {
  const last = new Date(y, month + 1, 0, 12).getDate();
  const day = n < 0 ? last - ((new Date(y, month, last, 12).getDay() - wd + 7) % 7) : 1 + ((wd - new Date(y, month, 1, 12).getDay() + 7) % 7) + (n - 1) * 7;
  return day <= last ? iso(y, month, day) : null;
}
/** Easter Sunday, by the Gregorian reckoning (Meeus, Jones and Butcher), and a day so many from it. */
function easter(y: number, off = 0): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433), month = Math.floor((h + l - 7 * m + 90) / 25);
  return iso(y, month - 1, ((h + l - 7 * m + 33 * month + 19) % 32) + off);
}
const on = (month: number, day: number) => (y: number) => iso(y, month, day);
const nth = (month: number, wd: number, n: number) => (y: number) => nthWeekday(y, month, wd, n)!;
const after = (month: number, wd: number, n: number, days: number) => (y: number) => { const [yy, m, d] = nthWeekday(y, month, wd, n)!.split("-").map(Number) as [number, number, number]; return iso(yy, m - 1, d + days); };
const AP = "['\\u2018\\u2019]?";

/** What it is said by, the day it is that year, and its name. An eve comes before its day, so the longer name is found first. */
const DAYS: readonly [string, (y: number) => string, string][] = [
  [`(?:christmas|xmas)\\s+eve`, on(11, 24), "Christmas Eve"],
  [`(?:christmas|xmas)(?:\\s+day)?`, on(11, 25), "Christmas"],
  [`new\\s+year${AP}s?${AP}\\s+eve|nye`, on(11, 31), "New Year\u2019s Eve"],
  [`(?:the\\s+)?new\\s+year${AP}s${AP}(?:\\s+day)?|new\\s+year\\s+day`, on(0, 1), "New Year\u2019s Day"],
  [`(?:martin\\s+luther\\s+king|mlk)(?:,?\\s+jr\\.?)?${AP}s?(?:\\s+day)?`, nth(0, 1, 3), "Martin Luther King Day"],
  ["groundhog\\s+day", on(1, 2), "Groundhog Day"],
  [`valentine${AP}s?${AP}(?:\\s+day)?`, on(1, 14), "Valentine\u2019s Day"],
  [`president${AP}s?${AP}\\s+day`, nth(1, 1, 3), "Presidents\u2019 Day"],
  [`(?:st\\.?|saint)\\s+patrick${AP}s?${AP}(?:\\s+day)?|st\\.?\\s+paddy${AP}s(?:\\s+day)?`, on(2, 17), "Saint Patrick\u2019s Day"],
  ["ash\\s+wednesday", (y) => easter(y, -46), "Ash Wednesday"],
  ["palm\\s+sunday", (y) => easter(y, -7), "Palm Sunday"],
  ["good\\s+friday", (y) => easter(y, -2), "Good Friday"],
  ["easter\\s+monday", (y) => easter(y, 1), "Easter Monday"],
  ["easter(?:\\s+sunday)?", (y) => easter(y), "Easter"],
  [`april\\s+fool${AP}s?${AP}(?:\\s+day)?`, on(3, 1), "April Fools\u2019 Day"],
  ["earth\\s+day", on(3, 22), "Earth Day"],
  ["cinco\\s+de\\s+mayo", on(4, 5), "Cinco de Mayo"],
  [`mother${AP}s?${AP}\\s+day`, nth(4, 0, 2), "Mother\u2019s Day"],
  ["memorial\\s+day", nth(4, 1, -1), "Memorial Day"],
  ["juneteenth", on(5, 19), "Juneteenth"],
  [`father${AP}s?${AP}\\s+day`, nth(5, 0, 3), "Father\u2019s Day"],
  ["(?:the\\s+)?(?:4th|fourth)\\s+of\\s+july|july\\s+(?:4th|4|fourth)|independence\\s+day", on(6, 4), "July 4th"],
  ["labor\\s+day", nth(8, 1, 1), "Labor Day"],
  [`columbus\\s+day|indigenous\\s+people${AP}s?${AP}\\s+day`, nth(9, 1, 2), "Columbus Day"],
  ["halloween", on(9, 31), "Halloween"],
  ["election\\s+day", after(10, 1, 1, 1), "Election Day"],
  [`veteran${AP}s?${AP}\\s+day`, on(10, 11), "Veterans Day"],
  ["thanksgiving(?:\\s+day)?", nth(10, 4, 4), "Thanksgiving"],
  ["black\\s+friday", after(10, 4, 4, 1), "Black Friday"],
  ["cyber\\s+monday", after(10, 4, 4, 4), "Cyber Monday"],
  ["super\\s+bowl(?:\\s+sunday)?", nth(1, 0, 2), "Super Bowl Sunday"],
];
/** Days with a name whose date moves by another calendar. Never worked out here, and so always asked. */
export const UNDATED = `(?:first\\s+(?:day|night)\\s+of\\s+)?(?:hanukkah|chanukah|passover|rosh\\s+hashanah?|yom\\s+kippur|purim|sukkot|shavuot|ramadan|eid(?:\\s+al[- ]\\w+)?|diwali|holi|vesak|(?:lunar|chinese)\\s+new\\s+year|mardi\\s+gras|fat\\s+tuesday)`;

const NAMED = DAYS.map(([src, day, name]) => ({ re: new RegExp(`\\b(?:${src})(?![\\w'\\u2019])`, "g"), day, name }));

export interface Holiday { iso: string; name: string; at: number; end: number }
/** Every day the words name, the next time each comes round, or the year said with it. Longest first where two begin together. */
export function holidaysIn(lower: string, today: string): Holiday[] {
  const y = Number(today.slice(0, 4)), all: Holiday[] = [];
  for (const { re, day, name } of NAMED) for (const m of lower.matchAll(re)) {
    const end = m.index! + m[0].length, year = /^,?\s+(20\d{2})\b/.exec(lower.slice(end)), here = year ? day(Number(year[1])) : day(y);
    all.push({ iso: year || here >= today ? here : day(y + 1), name, at: m.index!, end: end + (year ? year[0].length : 0) });
  }
  all.sort((a, b) => a.at - b.at || b.end - a.end);
  return all.filter((h, i) => !all.slice(0, i).some((x) => h.at < x.end));
}

/** The words with the name of each of these dates taken out: "order flowers on Valentine's Day", once it is for February 14, is "order flowers on". */
export const withoutNamedDays = (lower: string, dates: readonly string[]): string =>
  NAMED.reduce((t, { re, day }) => t.replace(re, (m) => (dates.some((d) => day(Number(d.slice(0, 4))) === d) ? " " : m)), lower);

/** "Since New Year's", "since last Thanksgiving", "since the new year". */
export const SINCE_A_HOLIDAY = new RegExp(`\\bsince\\s+(?:last\\s+)?(${DAYS.map(([src]) => `(?:${src})`).join("|")}|(?:the\\s+)?new\\s+year)(?![\\w'\\u2019])`);
/** The last time it came round, today counted. Null: the line says "since" no such day. */
export function sinceHoliday(lower: string, today: string): string | null {
  const said = SINCE_A_HOLIDAY.exec(lower)?.[1];
  if (!said) return null;
  const day = (/^(?:the\s+)?new\s+year$/.test(said) ? on(0, 1) : DAYS.find(([src]) => new RegExp(`^(?:${src})$`).test(said))?.[1]), y = Number(today.slice(0, 4));
  return !day ? null : day(y) <= today ? day(y) : day(y - 1);
}
