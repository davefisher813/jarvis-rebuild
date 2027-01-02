// HOW OFTEN SOMETHING HE HAS COMES BACK, CHANGED BY HIS WORDS (Dave, 26 December 2026: "add, move, cancel, and ask about events, any wording,
// one-time and repeating"). "Make it every other week" had renamed the event Every Other Week, and "make practice weekly" was a new thing to do.
// What he can mean is one of four things: another way of coming back, no more coming back, a last day, or one day left out. This reads which, and
// works out what it is for the record it turns out to be about. Which record that is comes from his lists (oneThing.ts), or from the ref a tool was
// given (tools/proposeChange.ts), so both doors set the same thing. Pure.
import type { ReminderInfo, TaskData } from "../notes/types";
import { normalizeSpoken } from "../paste/spoken";
import { firstDay, firstOf, matchRepeat, matchUntil, nextDate, onlyWhen, readWhen, reminderRule, type RepeatHit } from "../paste/when";
import { addDays, isAllDay, nextOccurrence as nextOfEvent, occursOn } from "../schedule/calendar";
import type { EventData } from "../schedule/types";
import type { Again } from "../shared/rhythm";
import { weekdayOf } from "../shared/rhythm";
import { nextDue } from "../tasks/grouping";
import { describeRepeat, nextOccurrence, repeatRuleOf, runsOn } from "../tasks/reminders";
import { landing } from "./eventChange";
import type { Edit, RecordEdit } from "./changeWords";
import type { RecordSet } from "./tools/edits";

type Said = Edit & { query: string } & Partial<Pick<RecordEdit, "of" | "stated">>;
type Repeating = Extract<RecordSet, { act: "repeat" }>;

/** A day that means nothing here but that the words are one. The real day is read when the record is known. */
const ANY = "2026-01-05";
const LASTLY = /^[\s,]*(?:(?:from\s+(?:now|here|then)\s+on(?:ward)?s?|going\s+forward|for\s+now|now|again|instead|please|only|just)[\s,]*)*$/i;
const IT = /^(?:it|that|this|them|those|these|the\s+(?:last\s+)?one)$/i;
/** The words between a thing and how often: "practice TO REPEAT every week". */
const LINK = /(?:\s+(?:to|into|be|as|repeat|repeating|happen|happening|recur|recurring|come\s+back|go|run|on|an?|thing))+$/i;
const WEEKDAY = "(?:(?:on|the)\\s+)*(?:mon|tues|wednes|thurs|fri|satur|sun)day", LISTED = `(${WEEKDAY}s?(?:\\s*(?:,|and|&|or)\\s*(?:and\\s+)?${WEEKDAY}s?)*)`;
/** "Add Fridays too", "add Friday to practice": the days it has, and these. */
const PLUS = new RegExp(`^(?:(?:and|also|plus)\\s+)*(?:(?:add|include|do|put\\s+in)\\s+)?${LISTED}(?:\\s+(?:to|for)\\s+(.+?))?(?:\\s+(?:too|also|as\\s+well))$|^(?:(?:and|also)\\s+)*(?:add|include)\\s+${LISTED}\\s+(?:to|for)\\s+(.+)$`, "i");
/** "Drop Wednesdays", "no more Wednesday practices": every one of that day, from here on. "The Wednesday practice" is one of them. */
const LESS = new RegExp(`^(?:(?:and|also)\\s+)*(?:drop|lose|remove|cut(?:\\s+out)?|take\\s+(?:off|out|away)|get\\s+rid\\s+of|no\\s+more|stop\\s+(?:doing\\s+)?|no)\\s+((?:(?:on|the)\\s+)*(?:mon|tues|wednes|thurs|fri|satur|sun)days(?:\\s*(?:,|and|&|or)\\s*(?:and\\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)days)*)(?:\\s+(?:from|for|of|at)\\s+(.+?))?(?:\\s+any\\s?more)?$`, "i");
const EXCEPT_ON = /^(?:(?:but|just|only|and|oh|also|actually|well|ok|okay|no|wait)[,\s]+)*(?:not|except(?:\s+for)?|excluding|besides|minus|no(?=\s+(?:more\s+)?(?:on\s+)?(?:every\s+)?weekends?\b))\s+(?:more\s+(?=weekend|every\s+weekend))?(?:(?:on|for)\s+)?(?:every\s+(?=week))?(\S.*?)(?:[,\s]+(?:though|tho|however|please|this\s+time))*$/i;
const ALL_OF_DAY = /^(?:(?:on|the)\s+)*(?:mon|tues|wednes|thurs|fri|satur|sun)days(?:\s*(?:,|and|&|or)\s*(?:and\s+|on\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)days)*$/i;
/** "Make dinner every night" is something to do. */
const MADE = /^(?:an?\s+|some\s+|the\s+|my\s+|our\s+)?(?:dinner|lunch|breakfast|supper|brunch|coffee|tea|food|snacks?|bed|beds|payments?|calls?|cookies|cakes?|copies|lists?|time|room|sure|sense|money|progress|notes?)\b/i;

/** What his line says about how often something comes back, and of what, or null. */
export function readAgain(line: string): Said | null {
  // "From Tuesdays to Wednesdays" is Wednesdays.
  const t = normalizeSpoken(line).replace(/[.!]+$/, "").replace(/\s+from\s+(?:every\s+)?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?(?:\s+and\s+|\s+(?=to\b)))+to\s+/i, " to ").replace(/\b(to|be|just|only|on)\s+(weekday|weekend)s\b/i, "$1 every $2").trim(), lower = t.toLowerCase();
  // ---- one of its days, on or off ----
  const more = PLUS.exec(t), less = more ? null : LESS.exec(t), some = more ?? less;
  if (some) {
    const names = some[1] ?? some[3]!, whose = some[2] ?? some[4];
    const on = (names.toLowerCase().match(/(?:mon|tues|wednes|thurs|fri|satur|sun)day/g) ?? []).map((d) => `${d}s`);
    return { act: "repeat", how: `on ${on.join(" and ")}`, days: more ? "plus" : "less", query: whose ?? "it", stated: true };
  }
  // "Make it repeat", and not how often: that is the one thing to ask.
  const bareAsk = /^(?:make|set|have)\s+(.+?)\s+(?:to\s+)?(?:repeat|recur|repeating|recurring|(?:an?\s+)?recurring\s+(?:event|thing|task))$/i.exec(t);
  if (bareAsk) return { act: "repeat", how: "", ask: "often", query: bareAsk[1]!, stated: true };

  // ---- no more ----
  const stop = /^(?:stop|quit)\s+(?:repeating|recurring)\s+(.+)$/i.exec(t)
    ?? /^(?:make|set|turn|change)\s+(.+?)\s+(?:(?:to\s+)?not\s+(?:to\s+)?(?:repeat|recur)(?:ing)?|(?:to\s+)?stop\s+(?:repeating|recurring)|(?:(?:in)?to\s+)?(?:an?\s+)?one[- ]?time(?:\s+(?:thing|event|task|reminder|only))?|(?:happen\s+)?(?:just|only)\s+(?:the\s+)?once)$/i.exec(t)
    ?? /^(?:take|remove|turn)\s+(?:off\s+)?the\s+repeat\s+(?:off|from|for|on)\s+(?:of\s+)?(.+)$/i.exec(t);
  if (stop) return { act: "repeat", how: null, query: stop[1]! };
  const told = /^(.+?)\s+(?:does\s*n['\u2019]?t|does\s+not|no\s+longer|should\s*n['\u2019]?t|should\s+not|is\s*n['\u2019]?t|is\s+not)\s+(?:repeats?|repeating|recurs?|recurring|every\s+(?:day|week|month)|daily|weekly|monthly)(?:\s+any\s?more)?$/i.exec(t);
  if (told) return { act: "repeat", how: null, query: told[1]!, stated: true };

  // ---- a last day ----
  const last = lastDay(t);
  if (last && !matchRepeat(last.query.toLowerCase())) return last;

  // ---- one day left out ----
  // "Not next Tuesday though", "except the 12th", "but not this week", under something that comes back: that day of it. "Not on weekends" is every one of them (2 January 2027).
  // "Not tomorrow. Friday" leaves no day out: it says which day is wrong and which is right (putRight.ts).
  const but = EXCEPT_ON.exec(t)?.[1]?.trim();
  if (but && !/[,.;]\s*(?!\d{4}\b)(?:but\s+)?\S|\sbut\s/i.test(but)) {
    const many = /^weekends?$/i.test(but) ? ["saturdays", "sundays"] : ALL_OF_DAY.test(but) ? but.toLowerCase().match(/(?:mon|tues|wednes|thurs|fri|satur|sun)days/g)! : null;
    if (many) return { act: "repeat", how: `on ${many.join(" and ")}`, days: "less", query: "it", stated: true };
    return /^(?:this|next)\s+week$/i.test(but) || onlyWhen(but.toLowerCase(), ANY) ? { act: "skip", when: but.toLowerCase(), query: "it", stated: true } : null;
  }
  const skip = /^skip\s+(?:doing\s+)?(.+)$/i.exec(t);
  if (skip) {
    const week = /\s+(?:for\s+)?((?:this|next)\s+week)$/i.exec(skip[1]!), said = week ? skip[1]!.slice(0, week.index) : skip[1]!.replace(/\s+(?:(?:just\s+)?(?:this\s+)?(?:once|time)|this\s+one)$/i, "");
    const w = week ? null : readWhen(said.toLowerCase(), ANY).day, query = (w ? said.slice(0, w.at) + said.slice(w.end) : said).replace(/\s+(?:on|for)\s*$/i, "").replace(/^the\s+next\s+(?=\S)/i, "").replace(/\s{2,}/g, " ").trim();
    return query ? { act: "skip", when: week ? week[1]!.toLowerCase() : w ? w.text : "", query, stated: true } : null;
  }

  // ---- another way of coming back ----
  const r = matchRepeat(lower);
  if (!r || (r.dates?.length ?? 0) > 1) return null;
  const at = lower.indexOf(r.text), after = t.slice(at + r.text.length), rest = after.replace(/\s+(?:from\s+now\s+on|now|instead|please)\s*$/i, ""), now = rest !== after || (/\S/.test(after) && LASTLY.test(after)), clock = LASTLY.test(rest) ? "" : rest.trim();
  // Behind it there can be a clock, the day it begins and the day it ends, and nothing else.
  const end = matchUntil(clock.toLowerCase(), ANY);
  if (clock && !onlyWhen((end ? clock.toLowerCase().replace(end.text, " ") : clock.toLowerCase()).replace(/\b(?:starting|beginning|start|as of|effective)\b/g, " "), ANY)) return null;
  // "Twice a week" does not say which days, and "twice a day" is two of them: which record it is comes first, and the rest is asked.
  const open = r.odd ? { ask: "often" as const } : r.daily ? { ask: "times" as const } : {}, how = `${r.text}${clock ? ` ${clock}` : ""}`, head = t.slice(0, at).trim(), bare = head.replace(LINK, ""), linked = bare !== head;
  // "Every other week, actually", "no, every Tuesday": the one he was just on about.
  if (/^(?:(?:no|nope|actually|sorry|wait|oh|i\s+meant?|just|only|but|let['\u2019]?s\s+do|do)[,\s]*)*$/i.test(bare)) return { act: "repeat", how, ...open, query: "it", stated: true };
  if (/^do$/i.test(bare.split(/\s+/)[0]!) && IT.test(bare.replace(/^do\s+/i, ""))) return { act: "repeat", how, ...open, query: "it", stated: true };
  const want = linked ? /^(?:have|let|(?:i\s+)?(?:want|need)|let['\u2019]?s\s+(?:do|make|have))\s+(.+)$/i.exec(bare) : null;
  if (want) return { act: "repeat", how, ...open, query: want[1]!, stated: true };
  const put = /^(?:make|set)\s+(.+)$/i.exec(bare);
  if (put) {
    if (MADE.test(put[1]!) && !linked) return null;
    // "Make practice weekly" is about something on his calendar. A thing to do says it is one: "make the plumber task monthly".
    return { act: "repeat", how, ...open, query: put[1]!, stated: true, ...(linked || IT.test(put[1]!) || /\b(?:task|to-?do|reminder|event)$/i.test(put[1]!) ? {} : { of: "event" as const }) };
  }
  const change = /^(?:change|switch|move|shift|update)\s+(.+)$/i.exec(bare);
  if (change) return linked ? { act: "repeat", how, ...open, query: change[1]!, stated: true } : null;
  const repeat = /^repeat\s+(.+)$/i.exec(bare);
  if (repeat) return { act: "repeat", how, ...open, query: repeat[1]!, stated: true };
  const should = /^(.+?)\s+(?:should|needs?\s+to|has\s+to|have\s+to|ought\s+to|is\s+going\s+to|is\s+supposed\s+to)$/i.exec(bare);
  if (should) return /^(?:i|we|you|he|she|they)$/i.test(should[1]!) ? null : { act: "repeat", how, ...open, query: should[1]!, stated: true };
  // "Practice is every Tuesday now": told of something that comes back already. Without that it is a new thing on his calendar.
  const is = /^(.+?)(?:\s+(?:is|are|meets?|happens?|repeats?|recurs?)|['\u2019]s)((?:\s+(?:now|only|just))*)$/i.exec(head.replace(/\s+(?:on|an?)$/i, ""));
  return is && !/^(?:i|we|he|she|they|there|what|who|how|when)$/i.test(is[1]!) ? { act: "repeat", how, ...open, query: is[1]!, stated: true, ...(now || /\S/.test(is[2]!) || IT.test(is[1]!) ? {} : { already: true as const }) } : null;
}

const ON_DAY = "(?:after|before|on|in|at\\s+the\\s+end\\s+of)\\s+.+";
const ENDS = [
  new RegExp(`^(?:end|stop|finish|quit|wrap\\s+up)\\s+(?!at\\b)(.+?)\\s+(${ON_DAY})$`, "i"),
  new RegExp(`^(?:make|have|let|set)\\s+(.+?)\\s+(?:to\\s+)?(?:end|stop|finish)\\s+(${ON_DAY}|\\S.*)$`, "i"),
  /^(?:run|keep|repeat|continue|make|do)\s+(.+?)\s+(?:(?:going|running|repeating|only|just)\s+)*((?:until|till|through|thru|for)\s+.+)$/i,
];
const ENDS_TOLD = [
  new RegExp(`^(.+?)\\s+(?:ends|stops|finishes|is\\s+over|is\\s+done|wraps\\s+up|will\\s+end)\\s+(${ON_DAY}|\\S.*)$`, "i"),
  /^(.+?)\s+(?:(?:is|are|goes|go|runs|run|lasts|continues|repeats|only|just)\s+)+((?:until|till|through|thru)\s+.+)$/i,
  /^(?:the\s+)?(?:last|final)\s+(?:day\s+(?:of|for)\s+)?(.+?)\s+is\s+(.+)$/i,
];
const MONTH = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/i;
/** "End it on March 1", "piano goes through June", "the last practice is March 20". A clock in it is when it lets out, which is changeWords.ts's. */
function lastDay(t: string): Said | null {
  const alone = /^(?:(?:just|only)\s+)*((?:until|till|through|thru|for)\s+.+)$/i.exec(t), asked = ENDS.map((re) => re.exec(t)).find(Boolean), told = asked ? null : ENDS_TOLD.map((re) => re.exec(t)).find(Boolean), m = asked ?? told;
  const query = alone ? "it" : m?.[1], whole = (alone?.[1] ?? m?.[2] ?? "").toLowerCase(), before = /^before\s/.test(whole), long = /^for\s/.test(whole);
  const words = whole.replace(/^(?:after|before|on|in|until|till|through|thru|for)\s+/, "").replace(/^at\s+(?=the\s+end)/, "").trim();
  if (!query || !words || /^\d{1,2}(?::\d{2})?$/.test(words) || readWhen(words, ANY).time) return null;
  const said = long ? `for ${words}` : before ? `before ${words}` : `through ${MONTH.test(words) ? `the end of ${words}` : words}`;
  return lastOf(said, ANY, ANY) ? { act: "until", when: said, query, stated: true } : null;
}
/** The last day his words give it. `from`: the day it begins from, which "for 6 weeks" is counted from. */
function lastOf(said: string, today: string, from: string): string | null {
  const before = /^before\s+(.+)$/.exec(said);
  if (before) {
    const day = readWhen(MONTH.test(before[1]!) ? `${before[1]} 1` : before[1]!, today).day;
    return day && !day.past && !before[1]!.replace(day.text.replace(/\s1$/, ""), "").replace(/\b(?:the|on)\b/g, "").trim() ? addDays(day.iso, -1) : null;
  }
  const hit = matchUntil(said, said.startsWith("for ") ? from : today);
  return hit && hit.text.trim() === said ? hit.iso : null;
}

// ---- WHAT IT COMES TO, FOR THE RECORD IT IS ABOUT ----

export interface Moment { today: string; now: string }
const comesBack = (e: Pick<EventData, "recurrence">): boolean => !!e.recurrence && e.recurrence !== "none";
/** A repeat as it is kept: every weekday is Monday to Friday, and a date of the month is the day it starts on. */
export const keptAs = (r: Pick<RepeatHit, "recurrence" | "days" | "interval" | "nth">): Again => ({
  recurrence: r.recurrence === "weekdays" ? "weekly" : r.recurrence, ...(r.recurrence === "weekdays" ? { days: [1, 2, 3, 4, 5] } : r.days?.length ? { days: r.days } : {}),
  ...(r.interval && r.interval > 1 ? { interval: r.interval } : {}), ...(r.nth?.length ? { nth: r.nth } : {}),
});
/** The first day a new way of coming back falls on: its own weekday or date when it says one, and otherwise the one the thing had. */
function starts(r: RepeatHit, had: string, from: string): string {
  const own = firstDay({ ...keptAs(r), text: r.text, ...(r.dates ? { dates: r.dates } : {}) }, from);
  if (own) return own;
  if (had >= from) return had;
  return r.recurrence === "weekly" ? firstOf([weekdayOf(had)], from) : r.recurrence === "monthly" ? nextDate(Number(had.slice(8)), from) : from;
}

/** An event's. Null: it is that way already, or never came back. `says`: a clock and a last day in the same words. */
export function eventRepeat(ev: EventData, r: RepeatHit | null, m: Moment, says: { from?: string; start?: string; end?: string; until?: string } = {}): Repeating | null {
  const { today, now } = m, going = comesBack(ev);
  if (!r) return going ? { act: "repeat", again: null, day: nextOfEvent(ev, today) ?? ev.date } : null;
  // What has happened stays as it was. The new way begins with today, unless today's is over.
  const over = going && occursOn(ev, today) && ev.start <= now && ev.start !== "00:00";
  // Still to come and put on another day of the week, it is that day of the same week: Tuesday the 29th moved to Mondays starts on the 28th.
  const monday = addDays(ev.date, -((weekdayOf(ev.date) + 6) % 7)), first = r.days?.length && !r.days.includes(weekdayOf(ev.date)) && r.recurrence === "weekly" ? (monday > today ? monday : today) : ev.date;
  const soon = ev.date > today ? first : going ? (over ? addDays(today, 1) : today) : ev.date === today ? ev.date : today;
  const cut = says.from && says.from > soon ? says.from : soon;
  // "Every other week" keeps the days it has.
  const rule = r.recurrence === "weekly" && !r.days?.length && ev.recurrence === "weekly" && (ev.days?.length ?? 0) > 1 ? { ...r, days: ev.days } : r;
  const again = keptAs(rule), day = starts(rule, cut === says.from ? cut : going ? nextOfEvent(ev, cut) ?? cut : ev.date, cut);
  const days = (a: { days?: number[] }, on: string) => [...(a.days?.length ? a.days : [weekdayOf(on)])].sort().join();
  const same = going && again.recurrence === ev.recurrence && (again.interval ?? 1) === (ev.interval ?? 1) && (again.nth ?? []).join() === (ev.nth ?? []).join()
    && (again.recurrence !== "weekly" || days(again, day) === days(ev, ev.date)) && (again.recurrence !== "monthly" || (again.nth ? weekdayOf(day) === weekdayOf(ev.date) : day.slice(8) === ev.date.slice(8))) && (!says.start || says.start === ev.start) && !says.from && !says.until;
  return same ? null : { act: "repeat", again, day, ...(going && cut > ev.date ? { cut } : {}), ...(says.start ? { start: says.start, ...(says.end ? { end: says.end } : {}) } : {}), ...(says.until && says.until >= day ? { until: says.until } : {}) };
}
/** A task's or a reminder's. */
export function taskRepeat(t: TaskData, r: RepeatHit | null, m: Moment, says: { from?: string; start?: string; until?: string } = {}): Repeating | null {
  const { today, now } = m, rem = t.reminder, had = rem?.startDate ?? t.due ?? today;
  if (!r) {
    if (rem) return repeatRuleOf(rem).kind === "once" ? null : { act: "repeat", again: null, day: nextOccurrence(rem, today, now)?.date ?? today };
    return t.recurrence ? { act: "repeat", again: null, day: t.due ?? today } : null;
  }
  const time = says.start ?? rem?.time, soon = rem && time && time <= now ? addDays(today, 1) : today, cut = says.from && says.from > soon ? says.from : soon;
  const again = keptAs(r), day = starts(r, cut === says.from ? cut : had, cut), plain = !says.from && !says.until && (!says.start || says.start === rem?.time);
  // Said of something that comes back that way already, it changes nothing.
  if (plain && (rem ? repeatRuleOf(rem).kind !== "once" && describeRepeat(repeatRuleOf(reminderWith(again, { time: rem.time, from: day }))) === describeRepeat(repeatRuleOf(rem)) : !!t.recurrence && held(again) === t.recurrence)) return null;
  return { act: "repeat", again, day, ...(says.start ? { start: says.start } : {}), ...(says.until ? { until: says.until } : {}) };
}

/** The days it has with these on, or with these off. Null: it is not on days of the week, or none would be left. */
/** Every day is all seven of them: "not on weekends" leaves five. */
const WHOLE_WEEK: readonly number[] = [0, 1, 2, 3, 4, 5, 6];
function otherDays(had: readonly number[] | null, r: RepeatHit, way: "plus" | "less", interval?: number): RepeatHit | null {
  if (!had || !r.days?.length) return null;
  const days = way === "plus" ? [...new Set([...had, ...r.days])].sort((a, b) => a - b) : had.filter((d) => !r.days!.includes(d));
  return days.length && days.length !== had.length ? { recurrence: "weekly", days, text: r.text, ...(interval && interval > 1 ? { interval } : {}) } : null;
}
/** What stands beside how often: a clock, a last day, and "starting January 5", which is not one of the days it is on. */
function beside(said: string, r: RepeatHit | null, today: string) {
  const how = said.toLowerCase(), w = readWhen(how, today), rest = r ? how.replace(r.text, " ").replace(w.until?.text ?? " ", " ") : "", day = readWhen(rest, today).day;
  return { time: w.time, until: w.until, from: day && !day.past ? day.iso : null };
}
/** The change his words come to for one event. */
export function eventAgain(ev: EventData, e: RecordEdit, m: Moment): RecordSet | null {
  if (e.act === "until") {
    // "Camp ends Friday", of a day off with no end said: it is the days from the one through the other.
    const last = !comesBack(ev) && isAllDay(ev) ? lastOf(e.when, m.today, ev.date) : null;
    if (last && last > ev.date) return { act: "repeat", again: { recurrence: "daily" }, day: ev.date, until: last };
    const day = comesBack(ev) ? lastOf(e.when, m.today, ev.date > m.today ? ev.date : nextOfEvent(ev, m.today) ?? m.today) : null;
    return day && day >= ev.date ? { act: "until", day } : null;
  }
  if (e.act !== "repeat" || (e.already && !comesBack(ev))) return null;
  if (e.how === null) return eventRepeat(ev, null, m);
  const found = e.ask ? null : matchRepeat(e.how), r = found && e.days ? otherDays(ev.recurrence === "weekly" ? ev.days?.length ? ev.days : [weekdayOf(ev.date)] : ev.recurrence === "daily" && !((ev.interval ?? 1) > 1) ? WHOLE_WEEK : null, found, e.days, ev.interval) : found, w = beside(e.how, r, m.today), to = w.time ? landing(ev, w.time.text, m.today) : null;
  return r ? eventRepeat(ev, r, m, { ...(w.from ? { from: w.from } : {}), ...(to ? { start: to.start, ...(to.end ? { end: to.end } : {}) } : {}), ...(w.until ? { until: w.until.iso } : {}) }) : null;
}
/** One day of something on his list left out. Null: it does not come back, or not on that day. */
export function skipOf(t: TaskData, day: string): RecordSet | null {
  if (t.reminder) return repeatRuleOf(t.reminder).kind !== "once" && runsOn(t.reminder, day) ? { act: "skip", day } : null;
  if (!t.recurrence || !lands(t, day)) return null;
  // A task holds one day at a time: the one it is on is left out by going on to the next. A later one takes a reminder to hold it (taskFields).
  return !t.due || day === t.due ? { act: "skip", day, next: nextDue(day, t.recurrence) } : { act: "skip", day };
}
/** Is a task that comes back on this day, counted on from the one it is on now? */
function lands(t: TaskData, day: string): boolean {
  let d = t.due ?? day;
  for (let i = 0; d < day && i < 800; i++) d = nextDue(d, t.recurrence!);
  return d === day;
}
/** Does it come back at all? */
export const taskComesBack = (t: TaskData): boolean => (t.reminder ? repeatRuleOf(t.reminder).kind !== "once" : !!t.recurrence);
/** And for one thing on his list. */
export function taskAgain(t: TaskData, e: RecordEdit, m: Moment): RecordSet | null {
  const rem = t.reminder, back = taskComesBack(t);
  if (e.act === "until") { const day = back ? lastOf(e.when, m.today, rem ? nextOccurrence(rem, m.today, "00:00")?.date ?? m.today : t.due ?? m.today) : null; return day && day >= m.today ? { act: "until", day } : null; }
  if (e.act === "skip") {
    const next = rem ? nextOccurrence(rem, m.today, "00:00")?.date : t.due ?? m.today, week = /^(this|next)\s+week$/.exec(e.when);
    // The one that falls in that week, Monday through Sunday.
    const monday = addDays(m.today, (week?.[1] === "next" ? 7 : 0) - ((weekdayOf(m.today) + 6) % 7)), days = week ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d >= m.today) : [];
    const day = week ? days.find((d) => (rem ? runsOn(rem, d) : !!t.recurrence && !!t.due && lands(t, d))) : e.when ? readWhen(e.when, m.today).day?.iso : next;
    return day ? skipOf(t, day) : null;
  }
  if (e.act !== "repeat" || (e.already && !back)) return null;
  if (e.how === null) return taskRepeat(t, null, m);
  const found = e.ask ? null : matchRepeat(e.how), rule = rem ? repeatRuleOf(rem) : null, had = rule ? (rule.kind === "weekdays" ? rule.days : rule.kind === "daily" ? WHOLE_WEEK : null) : t.recurrence === "daily" ? WHOLE_WEEK : t.recurrence === "weekdays" ? [1, 2, 3, 4, 5] : t.recurrence === "weekly" ? [weekdayOf(t.due ?? m.today)] : null;
  const r = found && e.days ? otherDays(had, found, e.days) : found, w = beside(e.how, r, m.today);
  return r ? taskRepeat(t, r, m, { ...(w.from ? { from: w.from } : {}), ...(w.time ? { start: w.time.hhmm } : {}), ...(w.until ? { until: w.until.iso } : {}) }) : null;
}

/** A reminder's own rule: what it runs by, from which day, and its last. */
export const reminderWith = (a: Again, o: { time: string; from: string; until?: string }): Pick<ReminderInfo, "days" | "repeat" | "startDate" | "until"> & { time: string } => ({
  time: o.time, startDate: o.from, ...(o.until ? { until: o.until } : {}),
  ...(a.interval || a.recurrence === "monthly" ? { repeat: reminderRule(a) } : a.recurrence === "weekly" ? { days: a.days ?? [weekdayOf(o.from)] } : { repeat: { kind: "daily" as const } }),
});
/** The few repeats a plain task can hold. The rest make it a reminder, which can hold any. */
const held = (a: Again): TaskData["recurrence"] | null => a.interval || a.nth ? null : a.recurrence === "daily" || a.recurrence === "monthly" ? a.recurrence : a.days?.join() === "1,2,3,4,5" ? "weekdays" : (a.days?.length ?? 1) > 1 ? null : "weekly";
/** What a task becomes: the fields to write, whole. Null: it cannot be done to this one. */
export function taskFields(t: TaskData, set: Extract<RecordSet, { act: "repeat" | "until" | "skip" }>, o: { today: string; morning: string }): Partial<Record<keyof TaskData, unknown>> | null {
  const { reminder: rem } = t, plain = (r: ReminderInfo): ReminderInfo => { const { days: _d, repeat: _r, startDate: _s, until: _u, skippedDates: _k, extraDates: _x, movedTimes: _m, ...rest } = r; return rest; };
  if (set.act !== "repeat") {
    if (set.act === "skip" && set.next) return { due: set.next };
    if (rem) return { reminder: set.act === "skip" ? { ...rem, skippedDates: [...new Set([...(rem.skippedDates ?? []), set.day])].slice(-60) } : { ...rem, until: set.day, startDate: rem.startDate ?? o.today } };
    if (!t.recurrence) return null;
    // A task has no last day and no day it leaves out. As a reminder it keeps its rhythm, and does what he said.
    const from = t.due ?? o.today, rule: Again = t.recurrence === "weekdays" ? { recurrence: "weekly", days: [1, 2, 3, 4, 5] } : { recurrence: t.recurrence as Again["recurrence"] };
    return { recurrence: null, due: from, reminder: { ...reminderWith(rule, { time: o.morning, from, ...(set.act === "until" ? { until: set.day } : {}) }), ...(set.act === "skip" ? { skippedDates: [set.day] } : {}) } };
  }
  if (!set.again) return rem ? { due: set.day, reminder: { ...plain(rem), repeat: { kind: "once" }, startDate: set.day } } : { recurrence: null };
  const keeps = !rem && !set.start && !set.until ? held(set.again) : null;
  if (keeps) return { recurrence: keeps, due: set.day };
  return { recurrence: null, due: set.day, reminder: { ...(rem ? plain(rem) : {}), ...reminderWith(set.again, { time: set.start ?? rem?.time ?? o.morning, from: set.day, ...(set.until ? { until: set.until } : {}) }) } };
}
