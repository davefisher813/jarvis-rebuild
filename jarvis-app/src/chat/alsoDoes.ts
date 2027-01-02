// EVERYTHING ELSE HE ASKS FOR (Dave, 26 December 2026: "Think about it all now give it all the ability to do everything now. I don't want this to
// be a case by case thing it should be an overall functionality and ability of the app."). A project, a goal or an area started; something he was
// waiting for that came; a bill he paid; a budget, a balance, a subscription; what he weighs and how he slept; time kept free; a timer; a list
// begun; a contact's number; steps under a task; somebody put on an event. Each in his own words, asked for or told.
//
// Changes to a task, an event or a note are changeWords.ts and eventChange.ts. This claims only what is plain, and a thing told in passing
// ("Kim sent the contract") only when it is about something he has. Null: it is about none of these. It writes nothing.
import type { LineContext, Read, Refs } from "./oneThing";
import type { Desk } from "./desk";
import { whichAccount, type AccountRow } from "./accountNamed";
import { keepAct, type AskOption } from "./ask";
import { filedAs } from "./build";
import type { ProposalContent } from "./tools/proposals";
import type { Every, MadeOf } from "./tools/otherChanges";
import { MADE_WORD } from "./tools/otherChanges";
import type { ParsedEntity } from "../paste/deterministic";
import { classifyLine, sureTask } from "../paste/deterministic";
import { normalizeSpoken, partOfDayTime } from "../paste/spoken";
import { EVENT_WORD, matchDay, readWhen } from "../paste/when";
import { isWhenOnly } from "../paste/remindWords";
import { readFact } from "./memory";
import { personReceipt, type PersonField } from "../paste/personLine";
import { birthdayMonthDay } from "../people/birthdays";
import { namePatterns } from "../people/mentions";
import type { Person } from "../people/types";
import { isPaid } from "../money/ledger/status";
import { DEFAULT_BUDGET_CATEGORIES } from "../money/ledger/types";
import { doorSays, readDoor, readHowTo } from "./doors";
import { eachDayOf, readSpan, type DayPart } from "./askSpan";
import { openings } from "./records/days";
import { METRIC_PRESETS } from "../gym/metrics";
import { addDays, addMinutes, minToHHMM, nextOccurrence } from "../schedule/calendar";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";
import { eventsNamed, slotWords, tidyAsk } from "./eventChange";
import { readRecordEdit } from "./changeWords";
import { namedBy, whichNamed } from "./matching";
import { lastShown, lastTurn, pointed } from "./pointing";
import { eventFacts } from "./tools/changes";
import { aheadOf, doBefore } from "./remindBefore";
import { thatDay } from "./itThat";
import { couldCost } from "./tools/saidSo";
import { amountsHidden, HIDDEN_AMOUNT } from "../money/amountView";

const doing = (content: ProposalContent): Read => ({ kind: "do", jobs: [{ content, own: true }] });
const tell = (text: string, refs?: Refs): Read => ({ kind: "answer", text, ...(refs?.length ? { refs } : {}) });
const ask = (title: string, fill: string, lines = ["Nothing saved yet"]): Read => ({ kind: "question", title: lineCase(title), fill, lines });
const strip = (s: string) => s.trim().replace(/[.!]+$/, "").replace(/^["“]|["”]$/g, "").trim();
const bare = (s: string) => strip(s).replace(/^(?:my|the|our|a|an)\s+/i, "");
const dollars = (cents: number) => (cents % 100 ? `$${(cents / 100).toFixed(2)}` : `$${(cents / 100).toLocaleString("en-US")}`);
/** An amount out of his records, on a line he picks from (fine:88, money/amountView.ts): hidden while he has amounts hidden. What he typed is always said. */
const recorded = (cents: number) => (amountsHidden() ? HIDDEN_AMOUNT : dollars(cents));
const lower = (s: string) => normalizeSpoken(s).toLowerCase().trim();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const AMOUNT = "\\$?\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(?:k\\b)?(?:\\s*(?:dollars|bucks|usd))?";
const centsOf = (n: string, k = false) => Math.round(Number(n.replace(/[$,\s]/g, "")) * (k ? 1000 : 1) * 100);
const money = (m: RegExpExecArray, i: number) => centsOf(m[i]!, new RegExp(`${m[i]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*k\\b`, "i").test(m[0]));

const WORD_N: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, "forty-five": 45, sixty: 60, ninety: 90 };
const SPAN = "(half\\s+an?\\s+hour|(?:\\d{1,3}(?:\\.5)?|an?|one|two|three|four|five|ten|fifteen|twenty|thirty|forty[- ]five|forty|sixty|ninety)[\\s-]*(?:minutes?|mins?|hours?|hrs?)(?:\\s+and\\s+a\\s+half)?)";
/** A length in minutes. */
export function minutesIn(words: string): number | null {
  const t = words.trim().toLowerCase();
  if (/^half\s+an?\s+hour$/.test(t)) return 30;
  const m = /^(\d{1,3}(?:\.5)?|[a-z]+(?:[- ]five)?)[\s-]*(m|h)[a-z]*(\s+and\s+a\s+half)?$/.exec(t), n = m ? Number(m[1]) || WORD_N[m[1]!] : 0;
  return m && n ? Math.round((n + (m[3] ? 0.5 : 0)) * (m[2] === "h" ? 60 : 1)) : null;
}

/** The day a thing he tells about was: yesterday, last Friday, the 3rd, or today. */
/** What the thing itself is, before what it is for or where: "ice for the clinic" is ice. */
const headOf = (title: string): string => title.toLowerCase().replace(/\s(?:for|to|before|after|from|at|in|about|on)\s.*$/, "");
function dayTold(t: string, today: string): string {
  if (/\byesterday\b|\blast night\b/i.test(t)) return addDays(today, -1);
  const w = /\b(?:on\s+|last\s+|this\s+(?:past\s+)?)?(sun|mon|tues|wednes|thurs|fri|satur)day\b/i.exec(t);
  if (w) { const i = ["sun", "mon", "tues", "wednes", "thurs", "fri", "satur"].indexOf(w[1]!.toLowerCase()), now = new Date(today + "T12:00:00").getDay(); return addDays(today, -(((now - i + 7) % 7) || 7)); }
  const d = matchDay(lower(t), today, false);
  return d && d.iso <= today ? d.iso : today;
}
const DAY_WORDS = /\s*\b(?:(?:on|last|this)\s+)?(?:today|yesterday|tonight|last night|this (?:morning|afternoon|evening|week)|just now|already|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b/gi;

// ---- A TIMER, AN ALARM ----

const TIMER = new RegExp(`^(?:set|start|give me|put on|run)\\s+(?:an?\\s+|another\\s+)?(?:(?:timer|countdown|alarm)\\s+(?:for|of|in)\\s+${SPAN}|${SPAN}\\s+(?:timer|countdown))(?:\\s+(?:to|for|called|named)\\s+(.+))?$`, "i");
const ALARM = /^(?:(?:set|add|create|make|put)\s+(?:me\s+)?(?:an?\s+|my\s+|the\s+|another\s+)?alarm\s+(?:for|at|to)?\s*(.+)|(?:please\s+)?wake\s+me\s+(?:up\s+)?(.+))$/i;
/** Both are reminders: the phone tells him then, the way every reminder of his does. */
function rings(t: string, text: string, desk: Desk): Read | null {
  const remind = (title: string, time: string, date: string, alt?: { start: string; date: string }): Read => doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date, reminder: { time, repeat: { kind: "once" }, startDate: date } }, write: { raw: text }, ...(alt ? { alt } : {}) }] });
  const m = TIMER.exec(t), mins = m ? minutesIn(m[1] ?? m[2]!) : null;
  if (m && mins) {
    const [h, min] = desk.now.split(":").map(Number), at = h! * 60 + min! + mins, long = mins % 60 === 0 ? `${mins / 60} Hour` : `${mins} Minute`;
    return remind(m[3] ? titleCase(strip(m[3])) : `${long} Timer`, minToHHMM(at % 1440), addDays(desk.today, Math.floor(at / 1440)));
  }
  // "An alarm called game day for 7am" is one for 7 with that name.
  const said = t.replace(/\b(alarm)\s+(?:called|named|labell?ed)\s+(\S.*?)\s+(?:for|at)\s+(?=\S*\d|noon|midnight)(\S.*)$/i, "$1 for $3 for $2"), a = ALARM.exec(said);
  // "Set the alarm code to 9921" is a code, and nothing that rings.
  if (!a || /\balarm\s+(?!(?:for|at|to|every|each|on|in|tomorrow|tonight|noon|midnight|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b|\d)/i.test(said)) return null;
  const words = lower((a[1] ?? a[2])!), w = readWhen(/^\d{1,2}(?::\d{2})?(?!\d)/.test(words) ? `at ${words}` : words, desk.today), every = w.repeat;
  if (!w.time) return ask("What Time?", "set an alarm for ");
  // An alarm is what wakes him, so a bare 6:30 is the morning's, and the evening one is a tap on the receipt.
  const both = w.time.other ? [w.time.hhmm, w.time.other.hhmm].sort() : null, time = both && (a[2] || both[0]! >= "04:00") ? both[0]! : w.time.hhmm, morning = !!a[2] || Number(time.slice(0, 2)) < 12, late = both?.find((h) => h !== time);
  const what = /\s(?:to|for)\s+(?!\d)([a-z].+)$/i.exec((a[1] ?? "").replace(w.time.text, " ")), title = what ? titleCase(strip(what[1]!)) : morning ? "Wake Up" : "Alarm";
  const dayFor = (h: string) => (w.day && !w.day.past ? w.day.iso : h <= desk.now ? addDays(desk.today, 1) : desk.today), day = dayFor(time);
  if (!every) return remind(title, time, day, late && !a[2] ? { start: late, date: dayFor(late) } : undefined);
  const repeat = every.recurrence === "weekdays" ? { kind: "weekdays" as const, days: [1, 2, 3, 4, 5] } : every.days?.length ? { kind: "weekdays" as const, days: every.days } : { kind: "daily" as const };
  return doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, reminder: { time, repeat, startDate: day } }, write: { raw: text } }] });
}

// ---- A REMINDER HUNG ON SOMETHING ELSE ----

const LONG = "(\\d{1,3}|an?|half\\s+an?|one|two|three|five|ten|fifteen|twenty|thirty)\\s*(minutes?|mins?|hours?|hrs?|days?)";
/** "The night before", "the morning of": a part of a day, and not a count of hours. */
const PART = "((?:the\\s+)?(?:night|evening|day|morning)\\s+(?:before|of)|(?:an?|one|two|three|four|five|six|ten|\\d{1,2})\\s+(?:days?|weeks?)\\s+before)";
const NEAR_IT: [RegExp, (m: RegExpExecArray) => { long?: string; side: string; rest: string; what?: string; ahead?: string }][] = [
  [new RegExp(`^remind\\s+me\\s+(?:on\\s+)?${PART}\\s+(?!to\\b)(.+)$`, "i"), (m) => ({ ahead: m[1]!, side: "before", rest: m[2]! })],
  [new RegExp(`^remind\\s+me\\s+(?:to|about)\\s+(.+?)\\s+(?:on\\s+)?${PART}\\s+(?!to\\b)(.+)$`, "i"), (m) => ({ what: m[1]!, ahead: m[2]!, side: "before", rest: m[3]! })],
  [new RegExp(`^remind\\s+me\\s+(?:about\\s+)?(?:(${LONG})\\s+|right\\s+)?(before|after)\\s+(.+)$`, "i"), (m) => ({ ...(m[1] ? { long: m[1] } : {}), side: m[4]!, rest: m[5]! })],
  [new RegExp(`^remind\\s+me\\s+(?:to|about)\\s+(.+?)\\s+(?:(${LONG})\\s+|right\\s+)?(before|after)\\s+(.+)$`, "i"), (m) => ({ what: m[1]!, ...(m[2] ? { long: m[2] } : {}), side: m[5]!, rest: m[6]! })],
  [new RegExp(`^(?:(${LONG})\\s+|right\\s+)?(before|after)\\s+(.+?),?\\s+remind\\s+me\\s+(?:to|about)\\s+(.+)$`, "i"), (m) => ({ ...(m[1] ? { long: m[1] } : {}), side: m[4]!, rest: m[5]!, what: m[6]! })],
];
/** "Remind me 30 minutes before dinner with Marco to grab the gift": a reminder with its own words, at an hour his calendar gives. With no words of its
 *  own ("remind me an hour before practice") it is the event's own alert, which changeWords.ts reads. */
const remindOn = (title: string, at: { date: string; time: string }, raw: string): Read => doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: at.date, reminder: { time: at.time, repeat: { kind: "once" }, startDate: at.date } }, write: { raw } }] });
async function beforeIt(t: string, text: string, desk: Desk, c: LineContext, morning: string): Promise<Read | null> {
  // "Remind me to pack the night before", with nothing said that it comes before: the event last on the screen, or he says which.
  const plain = doBefore(t);
  if (plain) {
    const shown = lastShown(c.history.slice(0, -1), ["event"]), ev = shown.length === 1 ? (await desk.events()).find((e) => e.id === shown[0]!.id) : undefined, job = titleCase(strip(plain.job.replace(/^to\s+/i, "")));
    // "That morning", and no day it could be of.
    const that = /^that\s+(\w+)$/i.exec(plain.ahead);
    // "Remind me to call her that morning", and the day was said a moment ago (itThat.ts).
    if (!ev && that && thatDay(text, c.history, desk.today) !== text) return null;
    if (!ev && that) return ask("What Day?", `remind me ${plain.job} \u2026 ${that[1]!.toLowerCase()}`, [job, "Nothing saved yet"]);
    if (!ev) return ask(`${titleCase(plain.ahead.replace(/^(?=night|evening|day|morning)/i, "the "))} What?`, `remind me ${plain.job} ${plain.ahead} `, [job, "Nothing saved yet"]);
    const all = ev.data.start === "00:00" && !ev.data.end, at = aheadOf(plain.ahead, { date: nextOccurrence(ev.data, desk.today) ?? ev.data.date, start: all ? null : ev.data.start }, morning);
    if (at) return at.date < desk.today || (at.date === desk.today && at.time <= desk.now) ? tell(lineCase(`${slotWords({ date: at.date, start: at.time })} Has Passed · Nothing Was Saved`)) : remindOn(job, at, text);
  }
  const hit = NEAR_IT.map(([re, get]) => { const m = re.exec(t); return m ? get(m) : null; }).find(Boolean);
  if (!hit) return null;
  const events = await desk.events(), find = (q: string) => eventsNamed(q.replace(/^(?:my|the)\s+/i, ""), events, desk.today)[0];
  let what = hit.what, on = hit.what ? find(hit.rest) : undefined;
  // Where the event's name stops and what to do begins: the first "to" with an event of his in front of it.
  if (!hit.what) for (const m of hit.rest.matchAll(/,?\s+(?:to|about)\s+/gi)) { const e = find(hit.rest.slice(0, m.index)); if (e) { on = e; what = hit.rest.slice(m.index! + m[0].length); break; } }
  if (hit.ahead) {
    const say = strip(what ?? ""), at = on && say ? aheadOf(hit.ahead.replace(/^(?!the|\d|an?\b|one|two|three|four|five|six|ten)/i, "the "), { date: on.on, start: on.ev.data.start === "00:00" && !on.ev.data.end ? null : on.ev.data.start }, morning) : null;
    if (!at) return null;
    if (at.date < desk.today || (at.date === desk.today && at.time <= desk.now)) return tell(lineCase(`${slotWords({ date: at.date, start: at.time })} Has Passed · Nothing Was Saved`));
    return remindOn(titleCase(say), at, text);
  }
  if (!on || !what || on.ev.data.start === "00:00") return null;
  const e = on.ev.data, mins = hit.long ? minutesIn(hit.long.replace(/^an?\s/i, "1 ").replace(/^half\s+an?\s/i, "30 min ")) ?? 30 : hit.side.toLowerCase() === "before" ? 30 : 0;
  const base = hit.side.toLowerCase() === "before" ? e.start : e.end ?? addMinutes(e.start, 60), at = Number(base.slice(0, 2)) * 60 + Number(base.slice(3)) + (hit.side.toLowerCase() === "before" ? -mins : mins), day = addDays(on.on, Math.floor(at / 1440)), time = minToHHMM(((at % 1440) + 1440) % 1440), title = titleCase(strip(what));
  if (day < desk.today || (day === desk.today && time <= desk.now)) return tell(lineCase(`${slotWords({ date: day, start: time })} Has Passed · Nothing Was Saved`));
  return doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: day, reminder: { time, repeat: { kind: "once" }, startDate: day } }, write: { raw: text } }] });
}

const SO_THAT = /^remind\s+me\s+(?:that\s+)?(?!to\b|about\b|of\b|at\b|on\b|in\b|when\b|every\b|before\b|after\b|the\s+(?:day|night|morning)\b|\d)(.+)$/i;
const STATES = /^(?:the\s+|my\s+|our\s+)?[$\w'\u2019-]+(?:\s+[\w'\u2019-]+){0,4}?\s+(?:is|are|has|have|starts?|needs?|ends?|expires?|closes?|opens?|leaves?|arrives?|gets?|wants?|likes?|said)\b/i;
/** "Remind me the rent is due on the 1st": what it says is the reminder, on the day it names, at the hour his mornings start. */
async function remindThat(t: string, text: string, desk: Desk, c: LineContext, morning: string): Promise<Read | null> {
  // A line the app put back in full words says when to ring, and is nothing he told it.
  const about = c.asSaid ? undefined : /^remind\s+me\s+(?:about|of)\s+(.+)$/i.exec(t)?.[1]?.trim(), told = /^remind\s+me\s+(\S.*?)\s+that\s+(\S+\s+\S.*)$/i.exec(t), says = about ?? SO_THAT.exec(t)?.[1]?.trim();
  // "Remind me Friday that Kim is out": the day is when he is told, and what comes after is what he is told, whole.
  if (told && isWhenOnly(told[1]!)) {
    const when = readWhen(lower(told[1]!), desk.today), title = titleCase(strip(told[2]!)), on = when.day && !when.day.past ? when.day.iso : null;
    // "Tonight" and "this evening" have an hour of their own. It was set for eight that morning, which had already gone.
    return !when.time && !when.repeat && on ? doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: on, reminder: { time: partOfDayTime(lower(told[1]!), morning)?.hhmm ?? morning, repeat: { kind: "once" }, startDate: on } }, write: { raw: text } }] }) : null;
  }
  if (!says) return null;
  const w = readWhen(lower(says), desk.today), day = w.day && !w.day.past ? w.day : null, states = !about && STATES.test(says);
  // "Remind me that the trash goes out at 7 tonight": told when to be told.
  if (!about && !states) {
    if (!/^remind\s+me\s+that\b/i.test(t) || !w.time) return null;
    const got = await c.planned(classifyLine(`remind me to ${says}`, desk.today, c.ctx));
    return got?.plan.result?.reminder ? { kind: "do", jobs: [{ content: { kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }, own: true }] } : null;
  }
  // "Remind me that the meeting is at 3 tomorrow" says when the meeting is, and a reminder at 3 would come too late. It goes on his calendar with an alert
  // ahead of it, or the one that is there already gets the alert.
  if (w.time) {
    const e = classifyLine(says, desk.today, c.ctx);
    if (e.kind !== "event" || !e.date || !e.start || e.date < desk.today || (about && (e.recurrence || !EVENT_WORD.test(headOf(e.title))))) return null;
    const named_ = (await desk.eventsOn(e.date)).filter((x) => !!namedBy(e.title, x.data.title)?.sure), there = named_.filter((x) => x.data.start === e.start), late = e.date === desk.today && addMinutes(e.start, -60) <= desk.now;
    // "Remind me about dinner at 5", and dinner is at 7: 5 is when he wants to hear it.
    if (about && named_.length === 1 && !there.length) { const title = named_[0]!.data.title; return doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: e.date, reminder: { time: e.start, repeat: { kind: "once" }, startDate: e.date } }, write: { raw: text } }] }); }
    if (late) return null;
    if (there.length === 1) return doing({ kind: "edit", of: "event", items: [{ id: there[0]!.id, title: there[0]!.data.title }], set: { act: "alert", mins: 60 } });
    const got = await c.planned(e);
    return got?.plan.result ? { kind: "do", jobs: [{ content: { kind: "save", plan: [{ ...got.plan, result: { ...got.plan.result, alertMin: 60 } }], ...(got.names ? { names: got.names } : {}) }, own: true }] } : null;
  }
  if (about) {
    if (!day || w.repeat) return null;
    // "Remind me about dinner tomorrow", and it is on tomorrow: that one gets its alert. "Remind me about Kim's birthday on March 3" rings that morning,
    // and is not a question about her birthday.
    const what = strip(`${says.slice(0, day.at)} ${says.slice(day.end)}`.replace(/\s{2,}/g, " ").trim().replace(/\s+(?:on|by|for|at)$/i, "")), on = (await desk.eventsOn(day.iso)).filter((x) => !!namedBy(what, x.data.title)?.sure);
    if (on.length === 1 && on[0]!.data.start !== "00:00") return doing({ kind: "edit", of: "event", items: [{ id: on[0]!.id, title: on[0]!.data.title }], set: { act: "alert", mins: 60 } });
    const title = titleCase(what.replace(/^(?:the|my|our)\s+/i, ""));
    return on.length || !title ? null : doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: day.iso, reminder: { time: morning, repeat: { kind: "once" }, startDate: day.iso } }, write: { raw: text } }] });
  }
  // "Remind me that trash day is every Tuesday": it rings on Tuesdays.
  if (w.repeat) {
    const what = strip(says.replace(new RegExp(`\\b${w.repeat.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), " ").replace(/\s{2,}/g, " ").trim().replace(/\s+(?:is|are|on|happens|comes)$/i, "").replace(/\s+(?:is|are)$/i, "").replace(/^(?:the|my|our)\s+/i, ""));
    const got = what ? await c.planned(classifyLine(`remind me ${w.repeat.text} about ${what}`, desk.today, c.ctx)) : null;
    return got?.plan.result?.reminder ? { kind: "do", jobs: [{ content: { kind: "save", plan: [got.plan] }, own: true }] } : null;
  }
  // "Remind me that Kim likes tea" has no day in it and will be true tomorrow: something to know, not something to do.
  if (!day && readFact(text, desk.today)) return null;
  const rest = strip((day ? `${says.slice(0, day.at)} ${says.slice(day.end)}` : says).replace(/\s{2,}/g, " ").replace(/^(?:the|my|our)\s+/i, "").trim().replace(/\s+(?:on|by|for|at)$/i, "").replace(day ? /(?<=\S)\s+(?:is|are|was|were)$/i : /$^/, "")), title = titleCase(rest);
  const reminder = day ? { time: morning, repeat: { kind: "once" as const }, startDate: day.iso } : { time: "", scheduleKind: "unscheduled" as const, repeat: { kind: "once" as const }, startDate: desk.today };
  return doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, ...(day ? { date: day.iso } : {}), reminder }, write: { raw: text } }] });
}
const CARD_LINE = /^(?:(?:please|can you|could you)\s+)*(?:add|save|new\s+contact|create)\s*:?\s+(?:a\s+(?:new\s+)?contact(?:\s+(?:for|called|named))?\s*:?\s+)?(?![^,:\d@]*['\u2019]s\b)([A-Z][\w.'\u2019-]*(?:\s+[A-Z][\w.'\u2019-]*){0,2})\s*(?:,|:|-|\u2013|\s)\s*(?:(?:his|her|their|the)?\s*(?:phone|number|cell|email)\s*(?:is|:)?\s*)?(\+?[\d(][\d\s().-]{6,}\d|\S+@\S+\.\w+)\s*(?:[,.;]\s*|\s+)?(.*)$/;
/** "Add Sam Brown, 555 444 3322, he coaches the U12s": a card with the number on it, and the rest kept about him by name. */
function newCard(t: string, desk: Desk, c: LineContext): Read | null {
  const m = CARD_LINE.exec(t);
  if (!m) return null;
  const name = m[1]!.trim(), value = m[2]!.trim(), about = strip(m[3] ?? "");
  const raw = `${name}'s ${value.includes("@") ? "email" : "number"} is ${value}`, field = value.includes("@") ? "email" as const : "phone" as const;
  const card: ProposalContent = { kind: "save", plan: [{ kind: "person", title: raw, write: { raw, person: { name, field, value } } }] };
  if (!about) return doing(card);
  const says = /^(?:he|she|they)(?:['\u2019]s|['\u2019]re|\s)/i.test(about) ? about.replace(/^(?:he|she|they)(['\u2019](?:s|re))?/i, (_x, is: string | undefined) => `${name}${is ? " is" : ""}`) : `${name} · ${about}`;
  return { kind: "do", jobs: [{ content: card, own: true }, { content: { kind: "remember", text: says.replace(/\b(coach|teach|work|live|run|own|play)\b(?=\s)/, (v, _g, at: number) => (/^they/i.test(about) && at === name.length + 1 ? (/ch$/.test(v) ? `${v}es` : `${v}s`) : v)) }, own: true }] };
}
const PUT_ON = /^(?:schedule|plan|book|put|set\s+up|set|slot|block)\s+(?:in\s+)?(.+?)\s+(?:for|on|in)?\s*((?:(?:this|next)\s+)?(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\s+(?:in\s+the\s+)?(?:morning|afternoon|evening|night)|tonight|(?:this|tomorrow)\s+(?:morning|afternoon|evening))$/i;
/** "Schedule the report for Monday morning": on his calendar, at the hour his mornings start. The receipt says the hour, and it is one tap to change. */
function putOn(t: string, text: string, desk: Desk, morning: string): Read | null {
  const m = PUT_ON.exec(t);
  // "Put the bins out tonight" is a thing to do tonight, and never an event called Bins Out.
  if (!m || /\b(?:free|clear|open|off)\b/i.test(m[1]!) || (/^(?:put|set)\b/i.test(t) && sureTask(t))) return null;
  const said = lower(m[2]!), w = readWhen(said, desk.today), part = partOfDayTime(said, morning), date = w.day?.iso ?? (/tonight|this/.test(said) ? desk.today : null), start = w.time?.hhmm ?? part?.hhmm;
  if (!date || !start || w.day?.past) return null;
  const title = titleCase(strip(m[1]!).replace(/^(?:the|my|our|a|an)\s+(?=\S)/i, ""));
  return doing({ kind: "save", plan: [{ kind: "event", title, result: { kind: "event", title, date, start }, write: { raw: text } }] });
}
const PLACE_WHEN = /\b(?:when|once|as soon as|after|before)\s+(?:i|we)(?:['\u2019]?m|\s+am|\s+are|\s+get|\s+leave|\s+arrive|\s+walk|\s+go|\s+start|\s+finish|\s+see|\s+wake)?\b.*?(?=\s+to\s+[a-z]|$)|\b(?:before|at)\s+bed(?:time)?\b|\b(?:before|after)\s+(?:work|school|church)\b/i;
/** "Remind me later to check on Dad" says no hour, and it was kept with none, called Later to Check on Dad: it would never have rung (2 January 2027). */
const LATER = /(?<=^remind\s+me\s)(?:again\s+)?(?:later(?:\s+on)?(?:\s+today)?|(?:at\s+)?some\s?time|at\s+some\s+point|in\s+a\s+(?:bit|while|little(?:\s+(?:bit|while))?))\b(?=\s+(?:to|about|that)\b)|(?<=\S\s)(?:later(?:\s+on)?(?:\s+today)?|at\s+some\s+point(?:\s+today)?|in\s+a\s+(?:bit|while|little(?:\s+(?:bit|while))?))(?=\s*[.!]*$)/i;
/** "Remind me when I get home to take out the trash". The app is not told where he is, so it says so and asks for an hour, a few of them to tap. */
function whenThere(t: string, text: string, desk: Desk, morning: string): Read | null {
  if (!/^remind\s+me\b/i.test(t)) return null;
  const m = PLACE_WHEN.exec(t) ?? LATER.exec(t);
  if (!m || readWhen(lower(t.replace(m[0], " ")), desk.today).time) return null;
  const w = readWhen(lower(t), desk.today).day, day = w && !w.past ? w.iso : null, rest = t.replace(m[0], " "), at = w ? rest.toLowerCase().indexOf(w.text) : -1;
  const what = strip((at >= 0 ? rest.slice(0, at) + " " + rest.slice(at + w!.text.length) : rest).replace(/^remind\s+me\s+(?:to\s+)?/i, "").replace(/\s{2,}/g, " ").trim().replace(/^to\s+/i, "")), says = /^(that|about|of)\s+/i.exec(what)?.[1]?.toLowerCase() ?? "to", it = says === "to" ? what : what.slice(says.length).trim();
  // "Remind me to do it later": what "it" is was not said, and a thing called Do It is nobody's.
  if (!it || /^(?:\S+\s+){0,2}(?:it|that|this|them|those|these|him|her)(?:\s+(?:back|again|up|off|out|in|over|done))*$/i.test(it)) return null;
  const said = m[0].toLowerCase(), title = titleCase(says === "about" || says === "of" ? it.replace(/^(?:the|my|our|an?)\s+(?=\S)/i, "") : it);
  const hours = /\bwake\b/.test(said) ? [morning] : /\bbed/.test(said) ? ["21:00", "22:00"] : /\b(?:before work|before school|before church)\b/.test(said) ? ["07:00", "08:00"] : /\b(?:after work|after school)\b/.test(said) ? ["15:30", "17:30", "18:30"] : LATER.test(t) && !PLACE_WHEN.test(t) ? ["12:00", "17:00", "20:00"] : ["17:30", "19:00", "20:30"];
  // Said of today: the hours that are left of it, and the next two where the usual ones have gone by. Past eleven at night it is tomorrow's.
  const soon = [1, 2].map((n) => Number(desk.now.slice(0, 2)) + n).filter((h) => h < 24).map((h) => `${String(h).padStart(2, "0")}:00`), left = day === desk.today && hours.length > 1 ? hours.filter((h) => h > desk.now) : hours, all = left.length > 1 || hours.length === 1 ? left : [...new Set([...soon, ...left])], put = all.length ? all : hours;
  const save = (time: string): ProposalContent => { const on = day && !(day === desk.today && time <= desk.now) ? day : time > desk.now ? desk.today : addDays(desk.today, 1); return { kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: on, reminder: { time, repeat: { kind: "once" }, startDate: on } }, write: { raw: text } }] }; };
  if (put.length === 1) return doing(save(put[0]!));
  const seen = /\b(?:get|leave|arrive|home|there|store|gym|office|walk)\b/.test(said) ? "HAiGEN can’t tell where you are, so give it an hour" : "Which hour is that?";
  return { kind: "choose", title: "What Time?", lines: [title, seen, "Nothing saved yet"], fill: `remind me ${says} ${it} at `, options: put.map((h) => { const c = save(h) as Extract<ProposalContent, { kind: "save" }>; return { on: c.plan[0]!.result!.reminder!.startDate! + h, key: h, label: slotWords({ date: c.plan[0]!.result!.reminder!.startDate!, start: h }), act: keepAct(c) }; }).sort((a, b) => a.on.localeCompare(b.on)).map(({ on, ...o }): AskOption => o) };
}

// ---- TIME KEPT FREE ----

const BLOCK = /^(?:block|hold|protect|guard|reserve|keep|save|clear)\s+(?:(?:off|out)\s+)?(.+)$/i;
const PARTS: [RegExp, string, string][] = [[/\bmorning\b/, "08:00", "12:00"], [/\bafternoon\b/, "12:00", "17:00"], [/\bevening\b/, "17:00", "21:00"], [/\b(?:night|tonight)\b/, "18:00", "22:00"]];
/** "Block off Friday afternoon for family" is one thing on that day. "Protect 6 to 8 every night for the kids" is time nothing is planned into. */
const WORKS = /^(?:i|we)\s+(?:always\s+|usually\s+)?(work|teach|coach|train|have\s+(?:work|school))\s+(?!on\s+the\b|for\b|with\b|at\s+(?!\d))(.+)$/i;
/** "I work Monday to Friday 9 to 5": those hours are kept, every week, the same as an hour he asks to have kept free. */
function hisHours(t: string, desk: Desk): Read | null {
  const m = WORKS.exec(t);
  if (!m) return null;
  const w = readWhen(lower(m[2]!), desk.today), week = w.day?.through && w.day.through <= addDays(w.day.iso, 6) ? eachDayOf({ from: w.day.iso, to: w.day.through }).map((d) => new Date(`${d}T12:00:00`).getDay()) : null;
  const days = w.repeat?.days ?? (w.repeat?.recurrence === "weekdays" || /\bweekdays\b/i.test(m[2]!) ? [1, 2, 3, 4, 5] : w.repeat?.recurrence === "daily" ? [0, 1, 2, 3, 4, 5, 6] : week);
  // "I work Friday 9 to 5" is this Friday, and that is an event like any other.
  if (!days || !w.time?.end || w.time.end <= w.time.hhmm || /\d{1,2}(?:st|nd|rd|th)\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(m[2]!)) return null;
  const num = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3)), verb = m[1]!.toLowerCase().replace(/^have\s+/, "");
  return doing({ kind: "protect", label: ({ teach: "Teaching", coach: "Coaching", train: "Training" } as Record<string, string>)[verb] ?? titleCase(verb), startMin: num(w.time.hhmm), endMin: num(w.time.end), days: [...new Set(days)].sort() });
}
function keptFree(t: string, text: string, desk: Desk): Read | null {
  const m = BLOCK.exec(t);
  if (!m) return null;
  const off = /^(?:block|hold|protect|guard)/i.test(t), cut = /^(.*?)(?:\s+(?:free|clear|open))?(?:\s+(?:for|to)\s+(?!\d)(?!(?:noon|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)(.+?))?(?:\s+(?:free|clear|open))?$/i.exec(m[1]!)!;
  // "Keep Friday free", "save Saturday for the kids": without the word "free" those verbs are about anything at all.
  if (!off && !/\b(?:free|clear|open)\b/i.test(m[1]!)) return null;
  const whole = lower(m[1]!), what = cut[2] ? cut[2].replace(/\s+every\s+.+$/i, "") : "", words = lower(m[1]!.replace(cut[2] && !/\bevery\b/i.test(cut[2]) ? new RegExp(`\\s+(?:for|to)\\s+${cut[2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i") : /$^/, " "));
  const w = readWhen(/^\d{1,2}(?::\d{2})?(?!\d)/.test(words) ? `from ${words}` : words, desk.today), part = PARTS.find(([re]) => re.test(words));
  const repeat = w.repeat ?? readWhen(whole, desk.today).repeat;
  if (!w.time && !part && !w.day && !repeat) return null;
  const evening = /\b(?:night|evening|tonight)\b/.test(whole), pm = (hhmm: string) => (evening && Number(hhmm.slice(0, 2)) < 12 ? addMinutes(hhmm, 720) : hhmm);
  const start = w.time ? pm(w.time.hhmm) : part?.[1], end = w.time?.end ? pm(w.time.end) : w.time ? addMinutes(start!, 60) : part?.[2];
  const label = what ? titleCase(what.replace(/^(?:the|my|our)\s+/i, "")) : "Kept Free", days = repeat?.days ?? (repeat?.recurrence === "weekdays" ? [1, 2, 3, 4, 5] : repeat?.recurrence === "daily" ? [0, 1, 2, 3, 4, 5, 6] : null);
  if (repeat) {
    if (!days || !start || !end || end <= start) return ask("From When to When?", `${strip(t)} from `);
    const num = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
    return doing({ kind: "protect", label, startMin: num(start), endMin: num(end), days });
  }
  const date = w.day && !w.day.past ? w.day.iso : desk.today, title = what ? titleCase(what.replace(/^(?:the|my|our)\s+/i, "")) : "Blocked Off";
  // "January 10 to 17": every one of those days, not the first.
  const over = start ? null : classifyLine(`vacation ${words}`, desk.today, {}), through = over?.kind === "event" && over.date === date && over.recurrence === "daily" && over.until ? { recurrence: "daily" as const, until: over.until } : {};
  return doing({ kind: "save", plan: [{ kind: "event", title, result: { kind: "event", title, date, start: start ?? "00:00", ...(start && end && end > start ? { end } : {}), ...through }, write: { raw: text } }] });
}

// ---- A LIST BEGUN ----

const LIST = /^(?:(?:start|make|create|begin|set up|build|write|new)\s+(?:me\s+)?(?:(?:an?|the|my|our|another|new)\s+)*|add\s+(?:me\s+)?(?:an?|another|new)\s+(?:new\s+)?)((?:[\w'\u2019&-]+\s+){0,4}?list\b[\s\S]*)$/i;
async function newList(t: string, desk: Desk): Promise<Read | null> {
  const m = LIST.exec(t);
  if (!m || /\b(?:to|on|for)\s+(?:my|the|our)\s+(?:[\w'\u2019-]+\s+){0,3}list\b/i.test(m[1]!.split(/[:\n]/)[0]!) || /^(?:to-?do|task|tasks|waiting|reminders?)\s+list\b|\blist of (?:my )?(?:tasks|to-?dos)\b/i.test(m[1]!)) return null;
  const cut = /^(.+?)\s*(?::|\n|\s(?:with|that has|including|containing)\s)\s*([\s\S]+)$/i.exec(m[1]!), head = (cut?.[1] ?? m[1]!).trim(), called = /\blist\s+(?:called|named|titled)\s+(.+)$/i.exec(head);
  if (!cut && /\band\s+(?:text|email|send|call)\b|\blist\s+(?:is|was|on|to|from)\b/i.test(head)) return null;
  const title = titleCase(strip(called ? called[1]! : head)), lines = (cut?.[2] ?? "").split(/\s*[,;\n]\s*(?:and\s+)?|\s+and\s+/i).map((l) => strip(l)).filter(Boolean).map((l) => l.charAt(0).toUpperCase() + l.slice(1));
  const had = (await desk.notes()).find((n) => !n.data.deletedAt && same(n.data.title || "", title));
  if (!lines.length) return had ? tell(lineCase(`You Have a ${title} Already · ${NOTHING}`), [{ kind: "note", id: had.id, label: had.data.title }]) : ask(`What Goes on the ${title}?`, `start a ${head}: `);
  return doing(had ? { kind: "add_to_note", id: had.id, title: had.data.title, lines } : { kind: "add_to_note", title, lines, make: true });
}
const NOTHING = "Nothing Was Changed";

// ---- A PROJECT, A GOAL, AN AREA ----

const MAKE = /^(?:(create|start|add|make|set up|open|begin|build)\s+(?:me\s+|us\s+)?(?:(?:an?|another|the|my|our)\s+)?(new\s+)?|(new)\s+|i\s+(?:want|need)\s+(?:an?\s+)(new\s+)?)(project|goal|area|category)\b(\s*[:,]\s*|\s+(?:called|named|titled|for|to|about|on|-)\s+|\s+|$)(.*)$/i;
const GOAL_IS = /^(?:(?:(?:my|our)\s+(?:(?:new|big|main|next|number one)\s+)?goal\s+(?:for\s+\S+(?:\s+\S+)?\s+)?is\s+(?:to\s+)?)|(?:(?:set|make)\s+(?:it\s+)?(?:a|my)\s+goal\s+(?:to|of)\s+))(.+)$/i;
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** "By June", "before March 15", "by the end of the year": the day a goal or a project is to be done by. */
function byWhen(words: string, today: string): { text: string; iso: string } | null {
  const m = /\s*,?\s*\b(?:by|before|due(?:\s+(?:on|by|in))?|no later than|(?=in\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)$)in)\s+(.+)$/i.exec(words), within = /\bin\s+[a-z]+$/i.test(words);
  if (!m) return null;
  const said = m[1]!.toLowerCase().trim(), end = /^(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?(year|month|[a-z]+)$/.exec(said), y = Number(today.slice(0, 4)), last = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}-${String(new Date(yy, mm, 0).getDate()).padStart(2, "0")}`;
  const month = MONTHS.findIndex((x) => x === (end?.[1] ?? said).replace(/^(?:next|this)\s+/, "")) + 1;
  if (end?.[1] === "year" || /^(?:new year'?s?(?: eve)?|year[- ]end)$/.test(said)) return { text: m[0], iso: `${y}-12-31` };
  if (end?.[1] === "month") return { text: m[0], iso: last(y, Number(today.slice(5, 7))) };
  if (month) { const yy = `${y}-${String(month).padStart(2, "0")}` > today.slice(0, 7) ? y : y + 1; return { text: m[0], iso: end || within ? last(yy, month) : `${yy}-${String(month).padStart(2, "0")}-01` }; }
  const d = readWhen(lower(m[1]!), today).day;
  return d && !d.past ? { text: m[0], iso: d.iso } : null;
}
async function starts(t: string, desk: Desk): Promise<Read | null> {
  const g = GOAL_IS.exec(t), m = g ? null : MAKE.exec(t);
  if (!g && !m) return null;
  const kind = g ? "goal" : m![5]!.toLowerCase(), of: MadeOf = kind === "category" ? "area" : (kind as MadeOf), asNew = !!(m && (m[2] || m[3] || m[4]));
  let rest = strip(g ? g[1]! : m![7]!);
  const joined = m ? m[6]!.trim().toLowerCase() : "to";
  if (!rest) return ask(`What’s the ${MADE_WORD[of]}?`, `new ${kind}: `);
  // "Start the project report" is a thing to do. A name is said to be one, is said to be new, or is written like one.
  if (m && !asNew && !joined && !/^["“A-Z0-9]/.test(rest)) return null;
  if (m && joined === "for" && of === "project") rest = rest.replace(/^(?:the|my|our)\s+/i, "");
  const due = of === "area" ? null : byWhen(rest, desk.today);
  if (due) rest = strip(rest.replace(due.text, ""));
  const areas = of === "area" ? [] : await desk.areas(), inArea = /\s+(?:in|under|for)\s+(?:my\s+|the\s+)?(.+?)(?:\s+area)?$/i.exec(rest), area = inArea ? areas.find((a) => same(a.data.name, inArea[1]!)) : undefined;
  if (area) rest = strip(rest.slice(0, inArea!.index));
  if (!rest) return ask(`What’s the ${MADE_WORD[of]}?`, `new ${kind}: `);
  const title = titleCase(rest), rows = of === "project" ? (await desk.projects()).filter((p) => p.data.status !== "done").map((p) => ({ id: p.id, title: p.data.title })) : of === "goal" ? (await desk.goals()).filter((x) => x.data.state !== "achieved").map((x) => ({ id: x.id, title: x.data.title })) : (await desk.areas()).map((a) => ({ id: a.id, title: a.data.name }));
  const had = rows.find((r) => same(r.title, title));
  if (had) return tell(lineCase(`You Have ${/^[aeiou]/i.test(MADE_WORD[of]) ? "an" : "a"} ${MADE_WORD[of]} Called ${had.title} Already · ${NOTHING}`), [{ kind: of === "area" ? "category" : of, id: had.id, label: had.title }]);
  const save = of === "goal" ? /\bsave\s+(?:up\s+)?\$?\s?(\d[\d,]*)(k)?\b/i.exec(rest) : null;
  return doing({ kind: "create_record", of, title, ...(area ? { area: area.id, areaName: area.data.name } : {}), ...(due ? { due: due.iso } : {}), ...(save ? { target: Number(save[1]!.replace(/,/g, "")) * (save[2] ? 1000 : 1) } : {}) });
}

// ---- WHAT HE WAS WAITING FOR ----

const WHO = "((?:my\\s+|the\\s+)?[A-Za-z][\\w'’.-]*(?:\\s+[A-Z][\\w'’.-]*)?)";
const NOW = "(?:finally\\s+|just\\s+|already\\s+|also\\s+)*";
/** WHAT SOMEBODY OWED HIM HAS COME (28 December 2026). "Greg paid me", "Greg squared up with me", "got the 340 from Greg": with one thing of Greg's about money still
 *  open, it is that one, and it comes off his list. "Greg finally paid up" was a new task by that name, and "Greg paid me 340" left the $340 waiting. */
const SUM = "((?:(?:the|my|our|that|his|her|their)\\s+)?(?:\\$?\\s?\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s*(?:bucks|dollars))?|money|cash|check|(?:\\w+\\s+)?(?:payments?|deposit|fees?|dues|balance|invoice|rent|tab)))", HOW_PAID = "(?:\\s+(?:in\\s+cash|by\\s+check|with\\s+a\\s+check|(?:on|over|through|by|via)\\s+(?:venmo|zelle|paypal|cash\\s?app)))?";
const PAID_UP: [RegExp, (m: RegExpExecArray) => { who: string; sum?: string; for?: string }][] = [
  [new RegExp(`^${WHO}\\s+${NOW}(?:paid(?:\\s+(?:me|us))?(?:\\s+(?:back|up|off|in\\s+full))?|(?:squared|settled)\\s+up(?:\\s+with\\s+(?:me|us))?|(?:gave|handed|sent|brought)\\s+(?:me|us)(?=\\s+${SUM}))(?:\\s+${SUM})?(?:\\s+(?:what\\s+|that\\s+)?(?:he|she|they)\\s+owed?(?:\\s+(?:me|us))?)?(?:\\s+for\\s+(.+?))?${HOW_PAID}$`, "i"), (m) => ({ who: m[1]!, sum: m[3] ?? m[2], for: m[4] })],
  [new RegExp(`^(?:(?:i|we)\\s+)?${NOW}(?:got|received|collected)\\s+${SUM}\\s+(?:back\\s+)?(?:from|off)\\s+${WHO}(?:\\s+for\\s+(.+?))?${HOW_PAID}$`, "i"), (m) => ({ who: m[2]!, sum: m[1]!, for: m[3] })],
];
/** A thing he waits on that is money: it has a sum in it, or a word for one. */
const IS_MONEY = /\$\s?\d|\b(?:money|cash|check|payments?|fees?|deposit|dues|rent|balance|invoice|\d+\s*(?:bucks|dollars))\b/i;
const CAME: [RegExp, (m: RegExpExecArray) => { who?: string; what?: string }][] = [
  [new RegExp(`^${WHO}\\s+${NOW}paid\\s+(?:me|us)\\s+back$`, "i"), (m) => ({ who: m[1]! })],
  [new RegExp(`^${WHO}\\s+${NOW}(?:got|gets|has gotten)\\s+back\\s+to\\s+(?:me|us)$|^${WHO}\\s+${NOW}(?:replied|responded|wrote back|called (?:me )?back|answered(?: me)?)$`, "i"), (m) => ({ who: (m[1] ?? m[2])! })],
  [new RegExp(`^${WHO}\\s+${NOW}(?:sent|gave|got|brought|returned|delivered|dropped\\s+off|emailed|texted|signed|finished|shared|mailed|shipped|turned\\s+in)\\s+(?:me\\s+|us\\s+|over\\s+|back\\s+)*(.+?)(?:\\s+(?:over|back|to\\s+me|to\\s+us))?$`, "i"), (m) => ({ who: m[1]!, what: m[2]! })],
  [new RegExp(`^(?:i\\s+|we\\s+)?${NOW}(?:got|received|have)\\s+(.+?)\\s+(?:back\\s+)?from\\s+${WHO}$`, "i"), (m) => ({ what: m[1]!, who: m[2]! })],
  [new RegExp(`^(?:i\\s+|we\\s+)?${NOW}heard\\s+back\\s+from\\s+${WHO}$`, "i"), (m) => ({ who: m[1]! })],
  [/^(?:i['’]?m|i am|we['’]?re|we are)\s+(?:not|no longer)\s+waiting\s+(?:on|for)\s+(.+?)(?:\s+any\s?more)?$/i, (m) => ({ who: m[1]!, what: m[1]! })],
];
const OFF = /^(?:(?:you can|please|so|and)\s+)*(?:take|cross|get|remove|drop|clear)\s+(.+?)\s+(?:off|from)\s+(?:of\s+)?(?:my|the)\s+waiting(?:[- ]?on)?(?:\s+list)?$/i;
/** Off his waiting list by his word. `off`: he said so outright, so nothing found is said too; otherwise only his own record makes it that. */
export async function came(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  if (!desk.has.waiting) return null;
  const two = /^(.+?)\s*[,;.]\s*(?:so\s+|and\s+)?(.*\bwaiting\b.*)$/i.exec(strip(text)), order = OFF.exec(tidyAsk(two ? two[2]! : text));
  const t = strip(two && order ? two[1]! : text).replace(DAY_WORDS, "").trim();
  let said: { who?: string; what?: string } | null = null;
  const paid = order || c.pin ? null : PAID_UP.map(([re, get]) => { const m = re.exec(t); return m ? get(m) : null; }).find(Boolean) ?? null;
  for (const [re, get] of CAME) { const m = re.exec(t); if (m) { said = get(m); break; } }
  if (order && !two) said = { who: order[1]!, what: order[1]! };
  if (!said && !order && !paid) return null;
  const open = (await desk.waiting()).filter((w) => w.data.status === "open"), names = (who: string, w: (typeof open)[number]) => { const n = w.data.counterpartyDisplay; return same(bare(who), n) || namePatterns(n).some((re) => re.test(who)) || n.toLowerCase().split(/\s+/)[0] === bare(who).toLowerCase() || (n.includes(" ") && n.toLowerCase().split(/\s+/).at(-1) === bare(who).toLowerCase()); };
  const about = (what: string, w: (typeof open)[number]) => !!namedBy(what, w.data.waitingFor) || !!namedBy(what, w.data.title) || w.data.waitingFor.toLowerCase().split(/\s+/).some((x) => x.length > 3 && what.toLowerCase().split(/\s+/).includes(x));
  const close = (w: (typeof open)[number]): ProposalContent => ({ kind: "edit", of: "waiting", items: [{ id: w.id, title: w.data.title }], set: { act: "done" } });
  if (paid) {
    const sum = /\d[\d,]*(?:\.\d{1,2})?/.exec(paid.sum ?? "")?.[0], cents = sum ? centsOf(sum) : null, words = (w: (typeof open)[number]) => `${w.data.title} ${w.data.waitingFor}`;
    const theirs = open.filter((w) => names(paid.who, w) && IS_MONEY.test(words(w))), fits = cents === null ? theirs : theirs.filter((w) => couldCost(cents, words(w))), on = paid.for && fits.length > 1 ? fits.filter((w) => about(paid.for!, w)) : fits;
    if (on.length === 1) {
      // What came in goes in his money as well, where he said how much: the two are one thing, with one Undo.
      const got = cents !== null && desk.has.ledger ? await c.planned({ ...classifyLine(`${paid.who} paid me $${cents / 100}`, desk.today, c.ctx), date: dayTold(text, desk.today) }) : null;
      return { kind: "do", jobs: [{ content: close(on[0]!), own: true }, ...(got?.plan.result?.expense ? [{ content: { kind: "save" as const, plan: [{ ...got.plan, write: { raw: text } }], ...(got.names ? { names: got.names } : {}) }, own: true as const }] : [])], whole: true };
    }
    if (on.length > 1) return { kind: "choose", title: "Which One?", options: on.slice(0, 4).map((w): AskOption => ({ key: w.id, label: w.data.title, sub: w.data.counterpartyDisplay, act: keepAct(close(w)) })) };
    if (!said) return null;
  }
  const shown = c.pin ? null : order && !two ? pointed(order[1]!, c.history, ["waiting"]) : null;
  let hits = c.pin ? open.filter((w) => w.id === c.pin) : shown ? open.filter((w) => shown.some((s) => s.id === w.id)) : [];
  if (!c.pin && !shown && said) {
    const { who, what } = said;
    hits = who === what ? open.filter((w) => names(who!, w) || about(what!, w)) : open.filter((w) => (!who || names(who, w)) && (!what || about(what, w)));
  }
  if (!hits.length) return order ? tell(`I can’t find that on your waiting list · ${NOTHING}`) : null;
  if (hits.length === 1) return doing(close(hits[0]!));
  return { kind: "choose", title: "Which One?", options: hits.slice(0, 4).map((w): AskOption => ({ key: w.id, label: w.data.title, sub: w.data.counterpartyDisplay, act: keepAct(close(w)) })) };
}

// ---- MONEY ----

const PAID = /^(?:(?:i|we)(?:['’]ve|\s+have)?\s+)?(?:just\s+|already\s+|finally\s+)*paid\s+(?:off\s+)?(.+)$/i, IS_PAID = /^(.+?)\s+(?:bill\s+|payment\s+)?(?:is|has been|got|was)\s+(?:all\s+|already\s+|now\s+)?paid(?:\s+(?:off|for))?$/i, MARK_PAID = /^mark\s+(.+?)\s+(?:as\s+)?paid$/i;
const BILL_NOW = [/^(?:change|update|set|make|fix|correct|move|push|bump)\s+(?:the\s+|my\s+|our\s+)?(.+?)\s+(?:bill|payment)(?:\s+amount|\s+due\s+date)?\s+(?:back\s+|up\s+)?(?:to|at)\s+(.+)$/i,
  /^(?:the\s+|my\s+|our\s+)?(.+?)\s+bill\s+(?:just\s+)?(?:went\s+(?:up|down)|goes\s+(?:up|down)|is\s+going\s+(?:up|down)|changed|jumped|dropped|is\s+(?:now|actually|really)(?:\s+due)?|(?:is\s+)?due|got\s+(?:moved|changed|bumped)|moved)\s+(?:to\s+|on\s+)?(.+)$/i];
/** "Move it to the 10th", "it's actually 105", "I paid it", under a bill he was just shown or has just saved: that bill, by its name. */
const BILL_IT = [/^make\s+(?:it|that)\s+(?:due\s+)?(?:on\s+)?(.+)$/i, /^(?:(?:no|actually|sorry|wait|oh)\b[,\s]*)*(?:it|that)(?:['\u2019]?s|\s+is|\s+was|\s+should\s+be)\s+(?:actually\s+|really\s+|now\s+)*(?:due\s+)?(?:on\s+|by\s+)?((?:\$|\d|the\s+\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|tomorrow|today|next)).*)$/i];
function billIt(t: string, c: LineContext): { t: string; id: string } | null {
  if (c.part || !/\b(?:it|that|this)\b/i.test(t)) return null;
  const last = lastShown(c.history, ["bill", "event", "task", "project", "goal", "note", "expense"]), b = last.length === 1 && last[0]!.kind === "bill" ? last[0]! : null;
  if (!b) return null;
  const name = /\bbill$/i.test(b.label) ? b.label : `${b.label} bill`, now = BILL_IT.map((re) => re.exec(t)).find(Boolean);
  return { id: b.id, t: now ? `change ${name} to ${now[1]}` : t.replace(/\b(?:it|that|this)['\u2019]s\b/i, `${name} is`).replace(/\b(?:it|that|this)(?:\s+(?:one|bill))?\b/i, name) };
}
/** "My gym bill went up to 60", "change the internet bill to the 20th": what it comes to now, or when it is due. One he has not told of is a new one. */
async function billChange(t: string, text: string, desk: Desk, c: LineContext, only?: string): Promise<Read | null> {
  const m = desk.has.ledger ? BILL_NOW.map((re) => re.exec(t)).find(Boolean) : null;
  if (!m) return null;
  const amt = /^\$?\s?(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks|a\s+month))?$/i.exec(m[2]!.trim()), cents = amt ? centsOf(amt[1]!) : null, day = cents ? null : readWhen(lower(m[2]!), desk.today).day?.iso ?? null;
  // A day and an amount together ("electric bill due January 20 $95") is the whole of a bill.
  if ((!cents && !day) || (day && /\$\s?\d/.test(m[2]!))) return null;
  const open = (await desk.bills()).filter((b) => (only ? b.id === only : namedBy(m[1]!, b.data.vendor)) && !isPaid(b.data)).sort((a, b) => (a.data.dueDate ?? "9999").localeCompare(b.data.dueDate ?? "9999"));
  const put = (b: (typeof open)[number]): ProposalContent => ({ kind: "edit", of: "bill", items: [{ id: b.id, title: b.data.vendor }], set: cents ? { act: "amount", cents } : { act: "due", due: day } });
  if (new Set(open.map((b) => b.data.vendor.toLowerCase())).size > 1) return { kind: "choose", title: "Which Bill?", options: open.slice(0, 4).map((b): AskOption => ({ key: b.id, label: b.data.vendor, ...(b.data.dueDate ? { sub: `Due ${weekdayShortDate(b.data.dueDate)}` } : {}), act: keepAct(put(b)) })) };
  if (open[0]) return doing(put(open[0]));
  // "The electric bill is due the 20th", and there is none yet: it is a new one, and what it comes to is all that is missing.
  if (!cents) return /\bdue\b/i.test(t) ? ask(`How Much Is the ${titleCase(m[1]!)} Bill?`, `${m[1]} bill due ${shortDate(day!)} $`) : tell(lineCase(`No ${titleCase(m[1]!)} Bill Saved`) + "\nNothing Was Changed");
  const got = await c.planned(classifyLine(`${m[1]} bill $${cents / 100}`, desk.today, c.ctx));
  return got ? doing({ kind: "save", plan: [{ ...got.plan, write: { raw: text } }], ...(got.names ? { names: got.names } : {}) }) : null;
}
async function billPaid(t: string, desk: Desk, only?: string): Promise<Read | null> {
  const m = MARK_PAID.exec(t) ?? IS_PAID.exec(t) ?? PAID.exec(t);
  if (!m || !desk.has.ledger || /^(?:me|us|back)\b/i.test(m[1]!)) return null;
  const amt = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?(?=\s+(?:for|on|to|toward)\b|\s*$)/i.exec(m[1]!.replace(DAY_WORDS, "")), cents = amt ? centsOf(amt[1] ?? amt[2]!) : null;
  const name = m[1]!.replace(DAY_WORDS, " ").replace(amt?.[0] ?? /$^/, " ").replace(/^\s*(?:for|on|to|toward)\s+/i, "").replace(/\b(?:bill|payment|invoice)\b/gi, " ").replace(/^\s*(?:my|the|our)\s+/i, "").replace(/\s+/g, " ").trim(), says = /\b(?:bill|invoice)\b/i.test(t);
  if (!name) return null;
  const fits = (await desk.bills()).filter((b) => (only ? b.id === only : namedBy(name, b.data.vendor))), open = fits.filter((b) => !isPaid(b.data)).sort((a, b) => (a.data.dueDate ?? "9999").localeCompare(b.data.dueDate ?? "9999")), on = dayTold(t, desk.today);
  const pay = (b: (typeof open)[number]): ProposalContent => ({ kind: "pay_bill", id: b.id, vendor: b.data.vendor, amountCents: cents ?? b.data.amountCents, on });
  const vendors = new Set(open.map((b) => b.data.vendor.toLowerCase()));
  if (vendors.size > 1) return { kind: "choose", title: "Which Bill?", options: open.slice(0, 4).map((b): AskOption => ({ key: b.id, label: b.data.vendor, ...(b.data.dueDate ? { sub: `Due ${weekdayShortDate(b.data.dueDate)}` } : {}), act: keepAct(pay(b)) })) };
  if (open[0]) return doing(pay(open[0]));
  const last = fits.sort((a, b) => (b.data.paidAt ?? "").localeCompare(a.data.paidAt ?? ""))[0];
  if (last && !cents) return tell(lineCase(`${last.data.vendor} Is Paid Already${last.data.paidAt ? ` · ${shortDate(last.data.paidAt.slice(0, 10))}` : ""}`), [{ kind: "bill", id: last.id, label: last.data.vendor }]);
  // A bill of his that is a task (the older kind) is ticked off like any task.
  const kind = /^(?:rent|mortgage|insurance|tuition|daycare|(?:car|loan|credit\s+card)(?:\s+payment)?|(?:car|health|home|life)\s+insurance|property\s+tax(?:es)?|electric(?:ity)?|water|gas|internet|cable|phone|utilities)$/i.test(name);
  if (cents || (!says && !kind) || (await desk.tasks()).some((x) => !x.data.done && !!x.data.bill && namedBy(name, x.data.text))) return null;
  // "Paid for gas" is a tank of it, and no bill.
  if (/\bpaid\s+for\b/i.test(t)) return ask(`How Much Was the ${titleCase(name)}?`, `paid for ${name} `);
  return /^(?:rent|mortgage|insurance|tuition|daycare)$|insurance$|payment$|tax(?:es)?$/i.test(name) ? ask(`How Much Was the ${titleCase(name)}?`, `paid the ${name} `) : ask(`How Much Was the ${titleCase(name)} Bill?`, `paid the ${name} bill `);
}

const SAVED = new RegExp(`^(?:(i|we)\\s+)?(?:just\\s+)?(put|putting|saved?|add(?:ed)?|set\\s+aside|moved?|transfer(?:red)?|contributed?|deposit(?:ed)?|stashed)\\s+(?:away\\s+)?(?:another\\s+)?${AMOUNT}(?:\\s+more)?\\s+(?:away\\s+)?(?:in|into|to|toward|towards|for|on)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+)$`, "i");
/** "Put 200 toward the Hawaii fund": the goal with money on it. In an account, it is a thing to do or a balance he can give; the app moves no money. */
async function savedUp(t: string, desk: Desk): Promise<Read | null> {
  const m = SAVED.exec(t);
  if (!m) return null;
  const cents = money(m, 3), to = strip(m[4]!.replace(DAY_WORDS, "")).replace(/\s+(?:goal|fund|account|savings goal|pot|jar)$/i, ""), goals = (await desk.goals()).filter((g) => g.data.state !== "achieved" && !!g.data.moneyTarget);
  if (!Number.isFinite(cents) || cents <= 0 || !to) return null;
  const put = (g: (typeof goals)[number]): ProposalContent => ({ kind: "edit", of: "goal", items: [{ id: g.id, title: g.data.title }], set: { act: "saved", cents, on: dayTold(t, desk.today) } });
  const hits = whichNamed(to, goals, (g) => g.data.title), into = /^savings?$/i.test(to), all = hits.length ? hits.map((h) => h.row) : into || /\b(?:goal|fund)\b/i.test(m[4]!) ? goals : [];
  if (all.length === 1 && hits.length) return doing(put(all[0]!));
  const accounts = [...(await desk.accounts()).map((a) => ({ id: a.id, where: "typed" as const, name: a.data.name, cents: Math.round(a.data.balance * 100) })), ...(await desk.money()).accounts.filter((a) => !a.data.balanceUnknown).map((a) => ({ id: a.id, where: "tracker" as const, name: a.data.name, cents: a.data.currentBalanceCents }))].filter((a) => namedBy(to, a.name));
  if (!all.length && !accounts.length && !into) return null;
  const done = !!m[1] || /ed$|^put$/i.test(m[2]!) && !!m[1];
  return { kind: "choose", title: lineCase(`Put ${dollars(cents)} in ${titleCase(to)}?`), lines: [NOTHING], options: [
    ...all.slice(0, 3).map((g): AskOption => ({ key: g.id, label: `Toward ${g.data.title}`, act: keepAct(put(g)) })),
    ...accounts.slice(0, 1).map((a): AskOption => ({ key: a.id, ...(amountsHidden() ? { label: `${a.name} Goes Up ${dollars(cents)}` } : { label: `${a.name} Is Now ${dollars(a.cents + cents)}`, sub: "The Balance, With This in It" }), act: keepAct({ kind: "set_balance", where: a.where, id: a.id, name: a.name, cents: a.cents + cents, on: desk.today }) })),
    ...(done ? [] : [{ key: "task", label: "Add to My Tasks", act: keepAct({ kind: "create_task", text: titleCase(t) }) } as AskOption]),
    ...(done && !all.length && !accounts.length ? [{ key: "note", label: "Keep It as a Note", act: keepAct(filedAs("note", t)) } as AskOption] : []) ] };
}

const BUDGET: [RegExp, (m: RegExpExecArray) => [string, number]][] = [
  [new RegExp(`^(?:set|make|change|update|put|raise|lower|drop|bump)\\s+(?:my\\s+|the\\s+|a\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)\\s+(?:to|at|for|of)?\\s*${AMOUNT}(?:\\s+(?:a|per|each|this|every)\\s+month)?$`, "i"), (m) => [m[1]!, money(m, 2)]],
  [new RegExp(`^(?:set|make|give me|create|add)\\s+(?:a\\s+|my\\s+)?(?:monthly\\s+)?budget\\s+(?:of\\s+)?${AMOUNT}\\s+(?:for|on)\\s+(.+?)$`, "i"), (m) => [m[2]!, money(m, 1)]],
  [new RegExp(`^(?:my\\s+|the\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)\\s+(?:is|=|:)\\s*(?:now\\s+)?${AMOUNT}(?:\\s+(?:a|per|each|this|every)\\s+month)?$`, "i"), (m) => [m[1]!, money(m, 2)]],
  [new RegExp(`^budget\\s+${AMOUNT}\\s+(?:for|on)\\s+(.+?)(?:\\s+(?:a|per|each|this|every)\\s+month)?$`, "i"), (m) => [m[2]!, money(m, 1)]],
];
/** "Add $50 to my food budget", "cut the gas budget by 20": the limit he has this month, that much more or less. */
const BUDGET_BY: [RegExp, (m: RegExpExecArray) => [string, number]][] = [
  [new RegExp(`^(?:add|put)\\s+(?:another\\s+)?${AMOUNT}(?:\\s+more)?\\s+(?:to|in|into|on)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)$`, "i"), (m) => [m[2]!, money(m, 1)]],
  [new RegExp(`^(?:take|cut|drop|remove)\\s+${AMOUNT}\\s+(?:from|off|out of|off of)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)$`, "i"), (m) => [m[2]!, -money(m, 1)]],
  [new RegExp(`^(?:raise|increase|bump(?:\\s+up)?|up|grow)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)\\s+(?:up\\s+)?by\\s+${AMOUNT}$`, "i"), (m) => [m[1]!, money(m, 2)]],
  [new RegExp(`^(?:lower|decrease|cut|reduce|drop|trim)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)\\s+(?:down\\s+)?by\\s+${AMOUNT}$`, "i"), (m) => [m[1]!, -money(m, 2)]],
];
async function budgetBy(t: string, desk: Desk): Promise<Read | null> {
  const hit = BUDGET_BY.map(([re, get]) => { const m = re.exec(t); return m ? get(m) : null; }).find(Boolean);
  if (!hit || !desk.has.tracker || !Number.isFinite(hit[1])) return null;
  const said = bare(hit[0]).replace(/^(?:monthly|spending)\s+/i, ""), month = desk.today.slice(0, 7), now = (await desk.money()).budgets.find((b) => b.data.month === month)?.data.allocations ?? {};
  const name = Object.keys(now).find((k) => same(k, said)) ?? Object.keys(now).find((k) => namedBy(said, k)?.exact), has = name ? now[name]! : null;
  if (!name || has === null) return ask(`How Much Is the ${titleCase(said)} Budget?`, `set my ${said} budget to `, [`No ${titleCase(said)} Budget This Month`, NOTHING]);
  return doing({ kind: "set_budget", month, name, cents: Math.max(0, has + hit[1]) });
}
async function budget(t: string, desk: Desk): Promise<Read | null> {
  const hit = BUDGET.map(([re, get]) => { const m = re.exec(t); return m ? get(m) : null; }).find(Boolean);
  if (!hit || !desk.has.tracker || !Number.isFinite(hit[1]) || hit[1] < 0) return null;
  const said = bare(hit[0]).replace(/^(?:monthly|spending)\s+/i, ""), m = await desk.money(), known = [...new Set([...m.budgets.flatMap((b) => Object.keys(b.data.allocations)), ...m.txs.map((x) => x.data.category), ...DEFAULT_BUDGET_CATEGORIES])];
  if (/^(?:monthly|total|overall|my|spending)$/i.test(said)) return null;
  const name = known.find((k) => same(k, said)) ?? known.find((k) => namedBy(said, k)?.exact) ?? titleCase(said), month = desk.today.slice(0, 7);
  return doing({ kind: "set_budget", month, name, cents: hit[1] });
}

const HOLDS = "(?:account|balance|checking|savings?|card|credit|cash|wallet|venmo|paypal|cash app|bank)";
const BALANCE: [RegExp, (m: RegExpExecArray) => [string, number]][] = [
  [new RegExp(`^(?:my\\s+|the\\s+|our\\s+)?(.*?\\b${HOLDS}\\b.*?)\\s+(?:is|has|=|:|is at|sits at|is down to|is up to)\\s*(?:now\\s+|only\\s+|at\\s+|about\\s+)*${AMOUNT}(?:\\s+(?:in it|left|on it|right now|now|today))*$`, "i"), (m) => [m[1]!, money(m, 2)]],
  [new RegExp(`^(?:(?:i|we)\\s+(?:have|got|owe)|there(?:['’]s|\\s+is))\\s+(?:about\\s+|only\\s+)?${AMOUNT}\\s+(?:left\\s+)?(?:in|on)\\s+(?:my\\s+|the\\s+|our\\s+)?(.*?\\b${HOLDS}\\b.*?)(?:\\s+(?:right now|now|today))?$`, "i"), (m) => [m[2]!, money(m, 1)]],
  [new RegExp(`^(?:set|update|change|make)\\s+(?:my\\s+|the\\s+|our\\s+)?(.*?\\b${HOLDS}\\b.*?)\\s+to\\s+${AMOUNT}$`, "i"), (m) => [m[1]!, money(m, 2)]],
];
async function balance(t: string, desk: Desk): Promise<Read | null> {
  const hit = BALANCE.map(([re, get]) => { const m = re.exec(t); return m ? get(m) : null; }).find(Boolean);
  if (!hit || (!desk.has.tracker && !desk.has.accounts) || !Number.isFinite(hit[1])) return null;
  const said = bare(hit[0]).replace(/\s*\b(?:account|balance)\b/gi, "").trim() || "Cash", on = desk.today, fit = await whichAccount(said, desk);
  const set = (r: AccountRow): ProposalContent => ({ kind: "set_balance", ...r, cents: hit[1], on });
  if (fit.length === 1) return doing(set(fit[0]!));
  if (fit.length) return { kind: "choose", title: "Which Account?", options: fit.slice(0, 4).map((r): AskOption => ({ key: r.id, label: r.name, act: keepAct(set(r)) })) };
  return desk.has.accounts ? doing({ kind: "set_balance", where: "new", id: "", name: titleCase(said), cents: hit[1], on }) : null;
}

const PER: Record<string, Every> = { month: "Monthly", mo: "Monthly", monthly: "Monthly", year: "Yearly", yr: "Yearly", yearly: "Yearly", annually: "Yearly", week: "Weekly", weekly: "Weekly" };
const RATE = `${AMOUNT}(?:\\s*(?:a|per|each|every|\\/)\\s*(month|mo|year|yr|week)|\\s+(monthly|yearly|annually|weekly))?`;
const SUB: RegExp[] = [
  new RegExp(`^(?:add|track|save|start)\\s+(?:an?\\s+|my\\s+|the\\s+)?(?:new\\s+)?(.+?)\\s+(?:subscription|membership)(?:\\s*(?::|,|at|for|is)?\\s*${RATE})?$`, "i"),
  new RegExp(`^(?:add|track|save|start)\\s+(?:an?\\s+|my\\s+)?(?:new\\s+)?subscription\\s*(?::|to|for)?\\s*(.+?)(?:\\s*(?::|,|at|for|is)?\\s*${RATE})?$`, "i"),
  new RegExp(`^(?:i\\s+|we\\s+)?(?:just\\s+)?(?:signed up for|subscribed to)\\s+(.+?)(?:[\\s,:;.]*(?:(?:so|and)\\s+)?(?:at|for|(?:it|that)['\u2019]?s|(?:it|that|which)\\s+is|(?:it\\s+|that\\s+|which\\s+)?(?:costs?|runs?)(?:\\s+me)?)?\\s*${RATE}(?:[\\s,]+(?:starting|beginning|as\\s+of|from)\\s+(?:today|now|right\\s+now|this\\s+month))?)?$`, "i"),
  new RegExp(`^(?:my\\s+|the\\s+|an?\\s+)?(.+?\\s+(?:subscription|membership))\\s*(?::|,|at|for)?\\s*${RATE}$`, "i"),
  new RegExp(`^(?:my\\s+)?(?!(?:the|our)\\s)(.+?)(?:\\s+subscription|\\s+membership)?\\s+(?:is|costs?(?:\\s+me)?|runs?(?:\\s+me)?)\\s+${AMOUNT}(?:\\s*(?:a|per|each|every|\\/)\\s*(month|mo|year|yr|week)|\\s+(monthly|yearly|annually|weekly))$`, "i"),
];
function subscription(t: string, desk: Desk): Read | null {
  if (!desk.has.tracker) return null;
  const m = SUB.map((re) => re.exec(t)).find(Boolean);
  if (!m || /\b(?:budget|rent|mortgage|bill|insurance|i|he|she|they|we)\b/i.test(m[1]!)) return null;
  const name = titleCase(bare(m[1]!).replace(/\s+(?:subscription|membership)$/i, "")), cents = m[2] ? centsOf(m[2]) : 0;
  if (!cents) return ask(`How Much Is ${name}?`, `add ${name} subscription `);
  return doing({ kind: "add_sub", name, cents, every: PER[(m[3] ?? m[4] ?? "month").toLowerCase()] ?? "Monthly" });
}

// ---- HOW HE IS ----

const BODY: [RegExp, string][] = [
  [/^(?:(?:i|my)\s+)?(?:(?:weigh|weighed|weighing)(?:\s+in)?(?:\s+at)?|weight(?:\s+(?:is|was))?\s*:?)\s+(\d{2,3}(?:\.\d)?)(?:\s*(?:pounds|lbs?|lb))?$/i, "bodyweight"], [/^(?:i['’]?m|i am)\s+(?:at\s+|down to\s+|up to\s+)?(\d{2,3}(?:\.\d)?)\s*(?:pounds|lbs?)$/i, "bodyweight"],
  [/^(?:i\s+)?(?:only\s+)?(?:slept|got)\s+(?:for\s+|about\s+|only\s+)?(\d{1,2}(?:\.\d{1,2})?)\s*(?:hours?|hrs?)(?:\s+(?:of\s+)?sleep)?$/i, "sleep"], [/^(?:i\s+)?slept\s+(\d{1,2}(?:\.\d{1,2})?)$/i, "sleep"], [/^sleep\s*(?::|was)?\s+(\d{1,2}(?:\.\d{1,2})?)(?:\s*(?:hours?|hrs?))?$/i, "sleep"],
  [/^(?:i\s+)?(?:(?:walked|did|got|took|hit)\s+)?(\d{1,3}(?:,\d{3})|\d{3,6})\s+steps$/i, "steps"], [/^(?:i\s+)?(?:drank|had|got)\s+(\d{1,3})\s*(?:oz|ounces)(?:\s+of\s+water)?$/i, "hydration"],
  [/^(?:i\s+)?(?:ate|had|got)\s+(\d{1,3})\s*(?:g|grams?)\s+(?:of\s+)?protein$/i, "protein"], [/^(?:i\s+)?(?:drank|had)\s+(\d{1,4})\s*mg\s+(?:of\s+)?caffeine$/i, "caffeine"],
  [/^(?:my\s+)?resting\s+(?:heart\s+rate|hr|pulse)\s+(?:is|was)?\s*:?\s*(\d{2,3})(?:\s*bpm)?$/i, "restingHR"],
  [/^(?:my\s+)?(energy|stress|soreness)(?:\s+level)?\s*(?:is|was|:)?\s*(?:a\s+|at\s+(?:a\s+)?)?([1-5])(?:\s*(?:out of|\/)\s*5)?$/i, ""],
];
const WENT = /^(?:i\s+)?(?:just\s+)?(ran|jogged|walked|biked|cycled|rode|swam|hiked|rowed)\s+(?:for\s+)?(\d{1,3}(?:\.\d{1,2})?)\s*(miles?|mi|k|kms?|kilometers?|minutes?|mins?|hours?|hrs?|laps?|yards?|yds?|meters?)$/i;
const WENT_NAME: Record<string, string> = { ran: "Running", jogged: "Running", walked: "Walking", biked: "Biking", cycled: "Biking", rode: "Biking", swam: "Swimming", hiked: "Hiking", rowed: "Rowing" };
const LONG_UNIT: [RegExp, string][] = [[/^mi(?:les?)?$/i, "mi"], [/^k/i, "km"], [/^min/i, "min"], [/^h/i, "hrs"], [/^lap/i, "laps"], [/^y/i, "yd"], [/^m/i, "m"]];
/** What adds up over a day. The rest is one number for the day, and a newer one takes its place. */
const ADDS_UP = new Set(["hydration", "protein", "caffeine"]);
function body(t: string, desk: Desk): Read | null {
  if (!desk.has.metrics) return null;
  const went = WENT.exec(t.replace(DAY_WORDS, " ").replace(/\s+/g, " ").trim());
  // Miles and minutes are two numbers, so each has its own name.
  if (went) { const unit = LONG_UNIT.find(([re]) => re.test(went[3]!))![1], name = WENT_NAME[went[1]!.toLowerCase()]!; return doing({ kind: "log_metric", key: "custom", name: unit === "mi" ? name : `${name}, ${({ km: "Kilometers", min: "Minutes", hrs: "Hours", laps: "Laps", yd: "Yards", m: "Meters" } as Record<string, string>)[unit]}`, value: Number(went[2]), unit, on: dayTold(t, desk.today), add: true }); }
  const words = t.replace(DAY_WORDS, " ").replace(/^log\s+(?:my\s+)?/i, "").replace(/\s+/g, " ").trim();
  for (const [re, key] of BODY) {
    const m = re.exec(words);
    if (!m) continue;
    const k = key || m[1]!.toLowerCase(), value = Number((key ? m[1]! : m[2]!).replace(/,/g, "")), p = METRIC_PRESETS.find((x) => x.key === k);
    if (!p || !Number.isFinite(value) || value <= 0 || (k === "sleep" && value > 24)) return null;
    // Last night's sleep is this morning's number: the page logs it on the day he woke up.
    const on = k === "sleep" && !/\byesterday\b/i.test(t) ? desk.today : dayTold(t, desk.today);
    return doing({ kind: "log_metric", key: k, name: p.name, value, unit: p.type === "scale5" ? "of 5" : p.unit ?? "", on, ...(ADDS_UP.has(k) ? { add: true as const } : {}) });
  }
  return null;
}

// ---- A CONTACT ----

const DETAIL = "(?:new\\s+)?(e-?mail(?:\\s+address)?|(?:phone|cell|mobile)(?:\\s+number)?|number|cell|birthday|b-?day)";
const CARD = new RegExp(`^(?:add|save|set|update|put|store|change|log|jot down|write down)\\s+(?:down\\s+)?(.+?)['’]s?\\s+${DETAIL}(?:\\s*(?::|,|=)\\s*|\\s+(?:as|to|is|in)\\s+|\\s+)(.+)$`, "i");
const NEW_CARD = /^(?:(?:add|create|make|save|new|set up)\s+(?:me\s+)?(?:an?\s+)?(?:new\s+)?contact\s*(?::|,|for|called|named)?\s*(.+)|(?:add|save|put)\s+(.+?)\s+(?:to|in|into|as)\s+(?:(?:my|the)\s+)?(?:contacts|address book|phone ?book|a (?:new )?contact)(?:\s*[,:]?\s*(.*))?)$/i;
const PHONE = /\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|\b\d{3}[\s.-]\d{4}\b/, EMAIL = /[^\s,;<>]+@[^\s,;<>]+\.[a-z]{2,}/i;
const personEntry = (raw: string, name: string, field: PersonField, value: string): ParsedEntity => ({ kind: "person", title: personReceipt({ name, field, value }), confident: true, inferred: [], raw, person: { name, field, value } });
async function onCard(t: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const save = async (entries: ParsedEntity[]): Promise<Read | null> => {
    const got = (await Promise.all(entries.map((e) => c.planned(e)))).flatMap((g) => (g ? [g.plan] : []));
    return got.length ? doing({ kind: "save", plan: got }) : null;
  };
  const m = CARD.exec(t);
  if (m) {
    const people = await desk.people(), hits = c.pin ? people.filter((p) => p.id === c.pin) : named(m[1]!, people), value = strip(m[3]!), kind = m[2]!.toLowerCase();
    const field: PersonField = /mail/.test(kind) ? "email" : /day/.test(kind) ? "birthday" : "phone", good = field === "email" ? EMAIL.exec(value)?.[0] : field === "phone" ? PHONE.exec(value)?.[0] : birthdayMonthDay(value.replace(/,?\s+\d{4}$/, "")) ? value.replace(/,?\s+\d{4}$/, "") : undefined;
    if (!good) return ask(`What Is ${titleCase(bare(m[1]!))}’s ${field === "email" ? "Email" : field === "phone" ? "Number" : "Birthday"}?`, `add ${m[1]}'s ${kind} `);
    if (hits.length > 1) return { kind: "choose", title: "Which One?", options: hits.slice(0, 4).map((p): AskOption => ({ key: p.id, label: p.data.name, say: text })) };
    return save([personEntry(text, hits[0]?.data.name ?? titleCase(bare(m[1]!)), field, good)]);
  }
  const n = NEW_CARD.exec(t);
  if (!n) return null;
  const all = [n[1] ?? n[2]!, n[3] ?? ""].join(" ").trim(), phone = PHONE.exec(all)?.[0].trim(), email = EMAIL.exec(all)?.[0];
  const name = titleCase(strip((phone ?? email ? all.slice(0, Math.min(...[phone, email].filter((x): x is string => !!x).map((x) => all.indexOf(x)))) : all).replace(/[\s,:-]*\b(?:phone|number|cell|mobile|email|at|is|with|his|her|their)\b[\s,:-]*$/i, "").replace(/[\s,:-]+$/, "")));
  if (!name || name.split(/\s+/).length > 4 || /\d|@/.test(name)) return null;
  const had = (await desk.people()).find((p) => same(p.data.name, name));
  if (had && !phone && !email) return tell(lineCase(`${had.data.name} Is in Your Contacts Already`), [{ kind: "person", id: had.id, label: had.data.name }]);
  return save([...(phone ? [personEntry(text, name, "phone", phone)] : []), ...(email ? [personEntry(text, name, "email", email)] : []), ...(!phone && !email ? [personEntry(text, name, "name", name)] : [])]);
}
/** The people a name could mean: the whole name when he gave it, else everyone with that first name. */
export function named(who: string, people: readonly Person[]): Person[] {
  const said = bare(who).replace(/['’]s$/i, ""), exact = people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((n) => same(n, said)));
  return exact.length ? exact : people.filter((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(said)) || same(p.data.name.split(/\s+/)[0]!, said));
}

// ---- STEPS UNDER A TASK, SOMEBODY ON AN EVENT ----

const STEPS: [RegExp, (m: RegExpExecArray) => [string, string]][] = [
  [/^(?:split|break)\s+(?:down\s+|up\s+)?(.+?)\s+(?:down\s+|up\s+)?(?:into|in)\s+(?:(?:smaller\s+|a few\s+|\w+\s+)?(?:steps|pieces|parts|subtasks|sub-tasks))\s*(?::|,|-)?\s*(.*)$/i, (m) => [m[1]!, m[2]!]],
  [/^add\s+(?:an?\s+|these\s+|the\s+|some\s+|two\s+|three\s+)?(?:steps?|sub-?tasks?)\s+(?:to|under|on|for)\s+(.+?)\s*(?::|,|-)\s*(.+)$/i, (m) => [m[1]!, m[2]!]],
  [/^add\s+(.+?)\s+as\s+(?:an?\s+)?(?:steps?|sub-?tasks?)\s+(?:to|under|on|for|of)\s+(.+)$/i, (m) => [m[2]!, m[1]!]],
];
async function steps(t: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const hit = STEPS.map(([re, get]) => { const m = re.exec(t); return m ? get(m) : null; }).find(Boolean);
  if (!hit) return null;
  const tasks = (await desk.tasks()).filter((x) => !x.data.done), shown = c.pin ? null : pointed(bare(hit[0]), c.history, ["task"]), rows = c.pin ? tasks.filter((x) => x.id === c.pin) : shown ? tasks.filter((x) => shown.some((s) => s.id === x.id)) : whichNamed(bare(hit[0]), tasks, (x) => x.data.text).map((h) => h.row);
  const add = hit[1].split(/\s*[,;\n]\s*(?:and\s+(?:then\s+)?|then\s+)?|\s+then\s+/i).map(strip).filter(Boolean).map((s) => titleCase(s));
  if (!rows.length) return tell(lineCase(`I can’t find ${titleCase(bare(hit[0]))} in your tasks · ${NOTHING}`));
  const set = (x: (typeof rows)[number]): ProposalContent => ({ kind: "edit", of: "task", items: [{ id: x.id, title: x.data.text }], set: { act: "steps", add } });
  // No steps said: working them out is thinking, which is the AI's or the team's.
  if (!add.length) return { kind: "unsure", otherwise: ask(`What Are the Steps for ${rows[0]!.data.text}?`, `add steps to ${rows[0]!.data.text}: `, [NOTHING]) };
  if (rows.length === 1) return doing(set(rows[0]!));
  return { kind: "choose", title: "Which One?", options: rows.slice(0, 4).map((x): AskOption => ({ key: x.id, label: x.data.text, ...(x.data.due ? { sub: `Due ${weekdayShortDate(x.data.due)}` } : {}), act: keepAct(set(x)) })) };
}

const JOINS = /^(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:my\s+|the\s+|our\s+)?(.+?)(?:\s+(?:event|meeting|appointment|invite))?$/i, OFF_IT = /^(?:take|remove)\s+(.+?)\s+(?:off|from)\s+(?:of\s+)?(?:my\s+|the\s+|our\s+)?(.+?)(?:\s+event)?$/i;
async function joins(t: string, desk: Desk): Promise<Read | null> {
  const on = JOINS.exec(t), off = on ? null : OFF_IT.exec(t), m = on ?? off;
  if (!m || /\blist\b|\bnotes?\b|\bcalendar\b|\bcontacts\b/i.test(m[2]!)) return null;
  const people = await desk.people(), who = named(m[1]!, people);
  if (!who.length || !/^(?:my\s+)?[A-Za-z]/.test(m[1]!) || m[1]!.split(/\s+/).length > 3) return null;
  const n = eventsNamed(m[2]!, await desk.events(), desk.today)[0], ev = n?.ev;
  if (!ev) return null;
  const now = people.find((p) => p.id === ev.data.personId), set = (p: Person | null): ProposalContent => ({ kind: "edit", of: "event", items: [{ id: ev.id, title: ev.data.title }], set: { act: "person", person: p?.id ?? null, name: p?.data.name ?? "" } });
  if (off) return now && who.some((p) => p.id === now.id) ? doing(set(null)) : tell(lineCase(`${who[0]!.data.name} Is Not on ${ev.data.title} · ${NOTHING}`));
  if (who.length > 1) return { kind: "choose", title: "Which One?", options: who.slice(0, 4).map((p): AskOption => ({ key: p.id, label: p.data.name, act: keepAct(set(p)) })) };
  if (now?.id === who[0]!.id) return tell(lineCase(`${now.data.name} Is on ${ev.data.title} Already`), [{ kind: "event", id: ev.id, label: ev.data.title }]);
  if (!now) return doing(set(who[0]!));
  // An event names one person. A second one is his call: in place of the first, or beside them in its notes.
  return { kind: "choose", title: lineCase(`${ev.data.title} Has ${now.data.name} on It`), lines: [slotWords({ ...eventFacts(ev.data), date: n!.on }), NOTHING], options: [
    { key: "both", label: `Keep Both`, sub: `${who[0]!.data.name} Goes in Its Notes`, act: keepAct({ kind: "edit", of: "event", items: [{ id: ev.id, title: ev.data.title }], set: { act: "note", add: `With ${who[0]!.data.name}` } }) },
    { key: "swap", label: `Change It to ${who[0]!.data.name}`, act: keepAct(set(who[0]!)) }] };
}

// ---- A TASK SAID WITH HOW MUCH IT MATTERS ----

const RANKED = /^(?:add|create|make|new|put in)\s+(?:me\s+)?(?:an?\s+)?(?:new\s+)?(?:(high|top|low)[- ]priority|(urgent|important))\s+(?:task|to-?do|item|thing)\s*(?:to|for|called|named|:|,|-)?\s*(.+)$/i;
async function ranked(t: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const m = RANKED.exec(t);
  if (!m) return null;
  // "Send Valerie the invoice, that's my top priority", and it is on his list: how much it matters is what he said of it.
  const has = whichNamed(m[3]!, (await desk.tasks()).filter((x) => !x.data.done), (x) => x.data.text).filter((h) => h.exact);
  if (has.length === 1) return doing({ kind: "edit", of: "task", items: [{ id: has[0]!.row.id, title: has[0]!.row.data.text }], set: { act: "priority", priority: m[1]?.toLowerCase() === "low" ? "low" : "high" } });
  const e = classifyLine(m[3]!, desk.today, c.ctx);
  return e.start || e.recurrence ? null : { kind: "do", jobs: [{ content: { kind: "create_task", text: e.kind === "task" ? e.title : titleCase(strip(m[3]!)), ...(e.date ? { due: e.date } : {}), priority: m[1]?.toLowerCase() === "low" ? "low" : "high" }, own: true, tool: "create_task" }] };
}

// ---- WHAT WAS JUST SPENT, PUT RIGHT ----

const RIGHT = new RegExp(`^(?:(?:no|nope|actually|sorry|wait|oh|correction)\\b[,.\\s]*)*(?:(?:it|that|this)\\s+(?:was|is|should(?:\\s+have\\s+been|\\s+be))|it's|that's|make\\s+(?:it|that)|i\\s+meant|(?:it|that)\\s+(?:actually\\s+)?cost)\\s+(?:actually\\s+|really\\s+)?${AMOUNT}(?:\\s*,?\\s*not\\s+${AMOUNT})?$`, "i");
const RIGHT_AT = /^(?:(?:no|nope|actually|sorry|wait|oh)\b[,.\s]*)+(?:it|that)\s+was\s+(?:at|from)\s+(.+)$/i, FOR = /^(?:(?:put|file)\s+(?:it|that)\s+(?:under|in|as)|(?:it|that)(?:['’]s|\s+(?:is|was))\s+(?:for|under))\s+(.+)$/i;
const BY_NAME = new RegExp(`^(?:(?:no|actually|sorry|wait|oh|correction)\\b[,.\\s]*)+(?:the\\s+|my\\s+)?(.+?)\\s+(?:was|cost|came\\s+to|is)\\s+(?:actually\\s+)?${AMOUNT}$`, "i");
const THE_SPEND = /\b(?:expense|purchase|payment|charge|transaction|spend)\b/i;
export async function spentRight(t: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const last = c.last.spent, set = (id: string, title: string, s: Extract<ProposalContent, { kind: "edit" }>["set"]): Read => doing({ kind: "edit", of: "expense", items: [{ id, title }], set: s });
  if (last && !c.part) {
    const m = RIGHT.exec(t) ?? (/^(?:no|actually|sorry|wait|oh)\b/i.test(t) ? new RegExp(`^(?:(?:no|actually|sorry|wait|oh)\\b[,.\\s]*)+${AMOUNT}$`, "i").exec(t) : null);
    if (m) return set(last.id, last.title, { act: "amount", cents: money(m, 1) });
    const at = RIGHT_AT.exec(t);
    if (at) return set(last.id, last.title, { act: "rename", to: titleCase(strip(at[1]!)) });
    const f = FOR.exec(t), cat = f ? strip(f[1]!) : "", known = cat ? (await desk.money()).txs.map((x) => x.data.category).concat(DEFAULT_BUDGET_CATEGORIES).find((k) => same(k, cat)) : undefined;
    if (known) return set(last.id, last.title, { act: "category", to: known });
  }
  // "Actually gas was 54": the one he named, whichever line it was on.
  const by = c.part ? null : BY_NAME.exec(t);
  if (by) {
    const near = (await desk.money()).txs.filter((x) => x.data.date >= addDays(desk.today, -14) && (namedBy(by[1]!, x.data.merchant) || namedBy(by[1]!, x.data.name))).sort((a, b) => b.data.date.localeCompare(a.data.date));
    if (near[0]) return set(near[0].id, near[0].data.merchant, { act: "amount", cents: money(by, 2) });
  }
  // Said later, or in another chat: which one it was is his to say, from the last few days of them.
  const late = last || c.part || c.last.saved || c.last.moved ? null : RIGHT.exec(t), sum = late ? money(late, 1) : 0;
  if (late && sum >= 100) {
    const near = (await desk.money()).txs.filter((x) => x.data.date >= addDays(desk.today, -3) && x.data.amountCents > 0).sort((a, b) => b.data.date.localeCompare(a.data.date)).slice(0, 4);
    if (near.length) return { kind: "choose", title: lineCase(`What Was ${dollars(sum)}?`), lines: [NOTHING], options: near.map((x): AskOption => ({ key: x.id, label: x.data.merchant, sub: `${recorded(x.data.amountCents)} · ${shortDate(x.data.date)}`, act: keepAct({ kind: "edit", of: "expense", items: [{ id: x.id, title: x.data.merchant }], set: { act: "amount", cents: sum } }) })) };
  }
  const del = /^(?:delete|remove|erase|undo|take (?:off|out))\s+(.+)$/i.exec(t);
  if (!del || !THE_SPEND.test(del[1]!)) return null;
  const rows = (await desk.money()).txs, words = bare(del[1]!).replace(new RegExp(THE_SPEND.source, "gi"), " ").replace(/\b(?:that|this|last|for|at|of|from)\b/gi, " ").replace(/\s+/g, " ").trim();
  const shown = lastShown(lastTurn(c.history), ["transaction", "expense"])[0], hit = c.pin ? rows.find((x) => x.id === c.pin) : !words ? rows.find((x) => x.id === (last?.id ?? shown?.id)) : undefined;
  const fits = hit ? [hit] : words ? rows.filter((x) => namedBy(words, x.data.merchant) || namedBy(words, x.data.name) || Number(words.replace(/[$,]/g, "")) * 100 === x.data.amountCents).sort((a, b) => b.data.date.localeCompare(a.data.date)) : [];
  const gone = (x: (typeof rows)[number]): ProposalContent => ({ kind: "delete_record", of: "expense", id: x.id, title: x.data.merchant });
  if (!fits.length) return tell("Which one? · Say where it was · Nothing was deleted");
  if (fits.length === 1) return doing(gone(fits[0]!));
  return { kind: "choose", title: "Which One?", lines: ["Nothing is deleted yet"], options: fits.slice(0, 4).map((x): AskOption => ({ key: x.id, label: x.data.merchant, sub: `${amountsHidden() ? HIDDEN_AMOUNT : `$${(Math.abs(x.data.amountCents) / 100).toFixed(2)}`} · ${shortDate(x.data.date)}`, act: keepAct(gone(x)) })) };
}

// ---- WHEN COULD IT BE ----

const SOMETIME = /\b(?:some\s?time|whenever\s+i(?:['\u2019]?m|\s+am)\s+(?:free|open)|when\s+i(?:['\u2019]?m|\s+am)\s+(?:free|open)|in\s+an?\s+open\s+(?:slot|spot|time))\b/i;
const FIND_TIME = /^(?:(?:find|get|look\s+for|pick|suggest)\s+(?:me\s+|us\s+)?(?:an?\s+|some\s+|the\s+)?(?:good\s+|best\s+|open\s+|free\s+)*(?:times?|slots?|spots?|openings?|windows?|days?)\s+(?:for|to)\s+|(?:fit|squeeze)\s+in\s+|(?:when|what\s+time|what\s+day)\s+(?:can|could|should|would)\s+(?:i|we)\s+(?:(?:fit(?:\s+in)?|squeeze\s+in|do|schedule|get\s+in)\s+|(?=(?:meet|meet\s+up|get\s+together|work\s?out|train|lift|golf|play|practice|have\s+(?:lunch|dinner|coffee|breakfast))\b))|(?:what['\u2019]?s|what\s+is|when['\u2019]?s|when\s+is)\s+(?:an?\s+|the\s+)?(?:good|best|open|free)\s+(?:time|day)\s+(?:for|to)\s+)(.+)$/i;
/** The hour a thing like that is at, when his calendar has none to go by. */
const HOUR_OF: [RegExp, string][] = [[/\bbreakfast\b/i, "08:00"], [/\bbrunch\b/i, "10:30"], [/\bcoffee\b/i, "10:00"], [/\blunch\b/i, "12:00"], [/\b(?:drinks?|happy hour)\b/i, "17:30"], [/\b(?:dinner|supper)\b/i, "18:30"]];
const DAY_SAID = /\s*\b(?:(?:on|for|by|this|next|coming|later|any\s?time|early|late|in\s+the|over\s+the|sometime)\s+)*(?:today|tonight|tomorrow|week(?:end|day)?s?|month|morning|afternoon|evening|night|(?:sun|mon|tues|wednes|thurs|fri|satur)days?)\b/gi;
/** "Find time for a 1 hour lesson with Ryan this week": up to three openings, around his calendar and the time he keeps free. A tap puts it there. */
async function findTime(t: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const m = FIND_TIME.exec(t), put = m || !SOMETIME.test(t) ? null : /^(?:schedule|book|plan|set\s+up|put\s+in|put|add)\s+(.+)$/i.exec(t);
  const said = m?.[1] ?? put?.[1];
  if (!said) return null;
  const long = new RegExp(`\\b(?:for\\s+)?${SPAN}\\b(?:\\s+(?:long|of))?`, "i").exec(said), mins = long ? minutesIn(long[1]!) ?? 60 : 60;
  // "When can I meet Kim": the thing to do is the meeting.
  const doing_ = !!m && /^(?:when|what)\b/i.test(t) && /^(?:meet|get\s+together|work\s?out|train|lift|golf|play|practice|have)\b/i.test(said);
  const what = strip(said.replace(long?.[0] ?? /$^/, " ").replace(SOMETIME, " ").replace(DAY_SAID, " ").replace(/\s+/g, " ").trim()).replace(/^(?:an?|my|the)\s+/i, "").replace(/\s+(?:in|at|on|for)$/i, "");
  if (!what || what.split(/\s+/).length > 9) return null;
  const asked = readSpan(lower(said), desk.today), week = { from: desk.today, to: addDays(desk.today, 6), label: "in the Next 7 Days" } as { from: string; to: string; label: string; part?: DayPart };
  // On a Sunday "this week" is the week coming, when it is about finding time in it.
  const s = !asked ? week : /\bthis week\b/i.test(said) && asked.to < addDays(desk.today, 2) ? { ...week, ...(asked.part ? { part: asked.part } : {}) } : asked, title = titleCase(what), days = eachDayOf(s, 14).filter((d) => d >= desk.today);
  // His usual hour for it, when his calendar has one and it is open.
  const before = (await desk.events()).filter((e) => e.data.start !== "00:00" && namedBy(what, e.data.title)?.sure).sort((a, b) => b.data.date.localeCompare(a.data.date))[0]?.data.start ?? (s.part ? undefined : HOUR_OF.find(([re]) => re.test(what))?.[1]);
  const open = await Promise.all(days.map(async (day) => ({ day, gaps: (await openings(desk, c.kept, day, mins, s.part ?? null)).map((g) => (!s.part && !before && g.from < 540 && g.to - 540 >= mins ? { ...g, from: 540 } : g)) })));
  const num = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)), half = (n: number) => Math.ceil(n / 30) * 30, spots: { day: string; at: number }[] = [];
  const inGap = (g: { from: number; to: number }): number | null => { const usual = before ? num(before) : -1; const at = usual >= g.from && usual + mins <= g.to ? usual : half(g.from); return at + mins <= g.to ? at : null; };
  for (const o of open) { const at = o.gaps.map((g) => ({ g, usual: !!before && num(before) >= g.from && num(before) + mins <= g.to })).sort((a, b) => Number(b.usual) - Number(a.usual)).map((x) => inGap(x.g)).find((x): x is number => x !== null); if (at !== undefined && spots.length < 3) spots.push({ day: o.day, at }); }
  for (const o of open) for (const g of o.gaps) { const at = inGap(g); if (at !== null && spots.length < 3 && !spots.some((x) => x.day === o.day && x.at === at)) spots.push({ day: o.day, at }); }
  // One long open stretch is more than one choice: its start, and later in the same day.
  for (const o of open) for (const g of o.gaps) for (const at of [half(g.from + 240), half(g.from + 480)]) if (spots.length < 3 && at + mins <= g.to && !spots.some((x) => x.day === o.day && Math.abs(x.at - at) < 120)) spots.push({ day: o.day, at });
  const len = mins % 60 ? `${mins} Minutes` : `${mins / 60} ${mins === 60 ? "Hour" : "Hours"}`;
  if (!spots.length) return tell(lineCase(`Nothing Open for ${len} ${s.label} · ${title} Is Not on Your Calendar`));
  const slot = (x: { day: string; at: number }) => ({ date: x.day, start: minToHHMM(x.at), end: minToHHMM(x.at + mins) });
  return { kind: "choose", title: lineCase(`When ${doing_ ? "to" : "for"} ${title}?`), lines: [lineCase(`${len} · Open on Your Calendar`), "Nothing saved yet"], fill: `${title} `, options: spots.sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at).map((x): AskOption => ({ key: `${x.day}:${x.at}`, label: slotWords(slot(x)), act: keepAct({ kind: "save", plan: [{ kind: "event", title, result: { kind: "event", title, ...slot(x) }, write: { raw: text } }] }) })) };
}

// ---- A PAGE, OR ONE OF HIS THINGS, OPENED ----

const SHOW = /^(?:(?:can|could|would) you\s+|please\s+)*(?:open|pull up|bring up|go to|take me to)\s+(?:up\s+)?(?:the\s+|my\s+)?(.+?)(?:\s+(?:please|for me|now))?$/i, KIND = /\s+(note|task|event|project|goal|contact|card|area|list)$/i;
async function opens(t: string, desk: Desk): Promise<Read | null> {
  const d = readDoor(t);
  if (d) return { kind: "answer", text: d.go ? lineCase(`Opening ${d.door.label}`) : doorSays(d.door, /^how\b/i.test(t.trim())), refs: [{ kind: "door", id: d.door.key, label: `Open ${d.door.label}` }], ...(d.go ? { open: { kind: "door", id: d.door.key } } : {}) };
  // "How do I add a goal?": how it is done here, and the door to where it is done.
  const how = readHowTo(t);
  if (how) return { kind: "answer", text: how.text, refs: [{ kind: "door", id: how.door.key, label: `Open ${how.door.label}` }] };
  const m = SHOW.exec(t);
  if (!m) return null;
  const of = KIND.exec(m[1]!)?.[1]?.toLowerCase(), name = m[1]!.replace(KIND, "").replace(/['\u2019]s$/, "").trim(), only = (k: string) => !of || of === k || (k === "note" && of === "list") || (k === "person" && /contact|card/.test(of)) || (k === "category" && of === "area");
  if (!name) return null;
  const rows: { kind: string; id: string; label: string; exact: boolean }[] = [], put = <T,>(kind: string, list: readonly T[], id: (x: T) => string, title: (x: T) => string) => { if (only(kind)) rows.push(...whichNamed(name, list, title).filter((h) => h.sure).map((h) => ({ kind, id: id(h.row), label: title(h.row), exact: h.exact }))); };
  put("note", (await desk.notes()).filter((n) => !n.data.deletedAt), (n) => n.id, (n) => n.data.title || ""); put("project", await desk.projects(), (p) => p.id, (p) => p.data.title); put("goal", await desk.goals(), (g) => g.id, (g) => g.data.title);
  put("category", await desk.areas(), (a) => a.id, (a) => a.data.name); put("task", (await desk.tasks()).filter((x) => !x.data.done), (x) => x.id, (x) => x.data.text);
  if (only("person")) rows.push(...named(name, await desk.people()).map((p) => ({ kind: "person", id: p.id, label: p.data.name, exact: same(p.data.name, name) })));
  if (only("event")) { const e = eventsNamed(name, await desk.events(), desk.today)[0]; if (e && (of || !rows.length)) rows.push({ kind: "event", id: e.ev.id, label: e.ev.data.title, exact: same(e.ev.data.title, name) }); }
  const exact = rows.filter((r) => r.exact), hits = exact.length === 1 ? exact : rows;
  if (hits.length === 1) return { kind: "answer", text: lineCase(`Opening ${hits[0]!.label}`), refs: [{ kind: hits[0]!.kind, id: hits[0]!.id, label: hits[0]!.label }], open: { kind: hits[0]!.kind, id: hits[0]!.id } };
  if (hits.length) return { kind: "answer", text: "Which one?", refs: hits.slice(0, 6).map((h) => ({ kind: h.kind, id: h.id, label: h.label })) };
  return null;
}

// ---- WHAT HIS MAILBOX NEEDS DONE ----

/** Chores in his mailbox are his agents' work: the conversation reads his mail and writes drafts, and changes nothing in it. */
const MAIL_JOB = /^(?:(?:can|could|would) you\s+|please\s+)*(?:(?:e-?mail|send|forward)\s+(?:me|us)\b(?!\s+(?:a\s+)?reminder).*|(?:play|pause|resume|skip)\s+(?:some\s+|my\s+|the\s+)?(?:music|songs?|playlist|podcast|video|movie|radio|spotify)\b.*|(?:turn|switch)\s+(?:on|off|up|down)\s+.*\b(?:lights?|lamp|tv|heat|ac|a\/c|air|fan|thermostat|volume|music|alarm system)\b.*|(?:turn|switch)\s+(?:the\s+|my\s+)?.*\b(?:lights?|lamp|tv|heat|ac|a\/c|air|fan|thermostat|volume|music)\b\s+(?:on|off|up|down)\b.*|set\s+(?:the\s+)?(?:thermostat|temperature|heat|ac|volume|lights?)\b.*|(?:lock|unlock)\s+(?:the\s+|my\s+)?(?:doors?|car|house)\b.*|(?:archive|unarchive|star|flag|snooze|unsubscribe|unsubscribe me|unsubscribe us|label)\b.*|(?:delete|trash|clear out|clean up|clean out|organize|sort|go through|forward|mark)\s+.*\b(?:e-?mails?|inbox|mail|newsletters?|spam|threads?)\b.*|forward\s+.+\s+to\s+.+)$/i;

const NOTE_ON = /^(?:(?:please|can you|could you)\s+)*(?:(?:take|make|start|create|write|add|jot(?:\s+down)?|leave|save)\s+(?:me\s+)?(?:an?\s+|some\s+|the\s+)?(?:new\s+|quick\s+)?notes?|(?:new\s+|quick\s+)?notes?)\s+(?:about|on|for|from|regarding|called|titled|named)\s+(.+?)\s*(?::|\s[\u2013-\u2015-]\s|,\s*(?:it\s+)?(?:says?|saying)\s)\s*(.+)$/i;
/** "Take a note about the parents meeting: we agreed on Saturday games": what it is about is its name, and the rest is what it says. */
async function noteOn(t: string, text: string, desk: Desk): Promise<Read | null> {
  const m = NOTE_ON.exec(t);
  if (!m) return null;
  const about = bare(m[1]!), says = strip(m[2]!), had = whichNamed(about, (await desk.notes()).filter((n) => !n.data.deletedAt), (n) => n.data.title).find((h) => h.exact)?.row;
  if (had) return doing({ kind: "add_to_note", id: had.id, title: had.data.title, lines: [says[0]!.toUpperCase() + says.slice(1)] });
  const title = titleCase(about);
  return doing({ kind: "save", plan: [{ kind: "note", title, result: { kind: "note", title, notes: says[0]!.toUpperCase() + says.slice(1) }, write: { raw: text } }] });
}
const IN_PROJECT = /^(?:add|put|file|stick)\s+(?:a\s+(?:new\s+)?task\s+(?:to|called|for|:)?\s*)?["\u201c]?(.+?)["\u201d]?\s+(?:to|on|in|under|into)\s+(?:my\s+|the\s+|our\s+)?(.+?)\s+project$/i, TO_PROJECT = /^(?:add|put)\s+(?:a\s+(?:new\s+)?|some\s+)?tasks?\s+(?:to|under|for|in|on)\s+(?:my\s+|the\s+)?(.+?)(?:\s+project)?\s*(?::|,|-|\u2013)\s*(.+)$/i;
/** "Add buy posts to the fence repair project": a new task, filed there. */
async function inProject(t: string, text: string, desk: Desk): Promise<Read | null> {
  const a = IN_PROJECT.exec(t), b = a ? null : TO_PROJECT.exec(t);
  if (!a && !b) return null;
  const name = (a ? a[2]! : b![1]!).trim(), rows = (await desk.projects()).filter((p) => p.data.status !== "done"), hit = whichNamed(name, rows, (p) => p.data.title);
  const said = (a ? [a[1]!] : b![2]!.split(/\s*[,;]\s*(?:and\s+)?|\s+and\s+/i)).map(strip).filter(Boolean).slice(0, 20);
  // It names a task he has: that one is filed there (changeWords.ts), not a second one.
  if (a && (await desk.tasks()).some((x) => !x.data.done && same(x.data.text, said[0]!))) return null;
  const save = (p: { id: string; area?: string }): ProposalContent => ({ kind: "save", plan: said.map((w) => { const e = classifyLine(w, desk.today, {}), title = e.kind === "task" && e.title ? e.title : titleCase(w); return { kind: "task" as const, title, result: { kind: "task" as const, title, projectId: p.id, ...(p.area ? { category: p.area } : {}), ...(e.kind === "task" && e.date ? { date: e.date } : {}) }, write: { raw: text } }; }) });
  if (hit.length === 1 || (hit.length > 1 && hit[0]!.exact)) { const p = hit[0]!.row; return { kind: "do", jobs: [{ content: save({ id: p.id, ...(p.data.category ? { area: p.data.category } : {}) }), own: true }], whole: true }; }
  if (hit.length > 1) return { kind: "choose", title: "Which Project?", lines: [lineCase(titleCase(said[0]!)), "Nothing saved yet"], options: hit.slice(0, 6).map((h): AskOption => ({ key: h.row.id, label: h.row.data.title, act: keepAct(save({ id: h.row.id, ...(h.row.data.category ? { area: h.row.data.category } : {}) })) })) };
  const title = titleCase(bare(name));
  return { kind: "choose", title: lineCase(`You have no project called ${title}`), lines: [NOTHING], options: [
    { key: "make", label: lineCase(`Make ${title}`), sub: lineCase(`${said.length === 1 ? titleCase(said[0]!) : `${said.length} Tasks`} ${said.length === 1 ? "Goes" : "Go"} in It`), act: keepAct({ kind: "create_record", of: "project", title, tasks: said.map(titleCase) }) },
    { key: "task", label: "Add to My Tasks", act: keepAct(filedAs("task", said.length === 1 ? said[0]! : said)) }] };
}

/** "Make a project for the camp website and add tasks: pick colors, write the copy, find photos": one thing started, with what it takes. */
const WITH_TASKS = /^((?:start|create|make|add|set up|begin|new)\s+(?:me\s+)?(?:an?\s+|the\s+|my\s+)?(?:new\s+)?project\b.+?)\s*(?:[,;:.]|\band\b|\bwith\b)\s*(?:and\s+|then\s+)?(?:(?:add|put|include|it\s+needs|that\s+has|has)\s+)?(?:(?:these|the|some|following)\s+)*(?:tasks?|steps?|to-?dos?)(?:\s+(?:to|in|under|for)\s+it)?\s*[:,]?\s+(.+)$/i;
async function withTasks(t: string, desk: Desk): Promise<Read | null> {
  const m = WITH_TASKS.exec(t);
  if (!m) return null;
  const made = await starts(m[1]!, desk);
  if (made?.kind !== "do" || made.jobs[0]!.content.kind !== "create_record") return made;
  const tasks = m[2]!.replace(/[.!]+$/, "").split(/\s*[,;]\s*(?:and\s+)?|\s+and\s+/i).map((x) => titleCase(strip(x))).filter((x) => x.length > 1).slice(0, 20);
  return tasks.length ? doing({ ...made.jobs[0]!.content, tasks }) : made;
}

/** What only makes sense whole, before the line is taken apart: a list with what goes on it, and a task with its steps. */
export async function wholly(text: string, asked: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const t = tidyAsk(asked);
  if (/^(?:if|unless|when|maybe)\b/i.test(t) || text.length > 1200) return null;
  const list = await newList(t, desk);
  if (list?.kind === "do") return list;
  const started = (await withTasks(t, desk)) ?? (await inProject(t, text, desk)) ?? (await noteOn(t, text, desk));
  if (started) return started;
  const under = STEPS.some(([re]) => re.test(t)) ? await steps(t, desk, c) : null;
  if (under) return under;
  return /\bwaiting\b/i.test(text) ? await came(asked, desk, c) : null;
}

/** In the order the plainest comes first. */
export async function alsoDoes(text: string, asked: string, desk: Desk, c: LineContext): Promise<Read | null> {
  if (text.length > 400 || /\n/.test(text.trim())) return null;
  const t = tidyAsk(asked), there = await opens(t, desk);
  if (there) return there;
  const free = await findTime(t, text, desk, c);
  if (free) return free;
  if (/\?\s*$/.test(text)) return null;
  // "Mark email Josh about Friday done" is a task of his by that name, and never his mailbox.
  const edits = MAIL_JOB.test(t) ? readRecordEdit(t) : null, own = !!edits && whichNamed(edits.query, (await desk.tasks()).filter((x) => !x.data.done), (x) => x.data.text).some((h) => h.sure);
  if (MAIL_JOB.test(t) && !own && !/^(?:mark|label|flag|star|snooze)\b(?!.*\b(?:e-?mails?|inbox|mail|thread|message)\b)/i.test(t)) return { kind: "errand", job: lineCase(titleCase(t)), text };
  if (!t || /^(?:if|unless|when|maybe)\b/i.test(t)) return null;
  const bill = desk.has.ledger ? billIt(t, c) : null, his = bill ? (await billChange(bill.t, text, desk, c, bill.id)) ?? (await billPaid(bill.t, desk, bill.id)) : null;
  if (his) return his;
  return newCard(t, desk, c) ?? (await beforeIt(t, text, desk, c, c.ctx.morning ?? "08:00")) ?? (/^remind\s+me\s+(?:about|of)\s+(?:it|that|this|them|those|these)\b/i.test(t) ? null : whenThere(t, text, desk, c.ctx.morning ?? "08:00")) ?? (await remindThat(t, text, desk, c, c.ctx.morning ?? "08:00")) ?? rings(t, text, desk) ?? putOn(t, text, desk, c.ctx.morning ?? "08:00") ?? whenThere(t, text, desk, c.ctx.morning ?? "08:00") ?? hisHours(t, desk) ?? keptFree(t, text, desk) ?? (await newList(t, desk)) ?? (await starts(t, desk)) ?? (await came(text, desk, c)) ?? (await onCard(t, text, desk, c))
    ?? (await billChange(t, text, desk, c)) ?? (await billPaid(t, desk)) ?? (await savedUp(t, desk)) ?? (await budgetBy(t, desk)) ?? (await budget(t, desk)) ?? (await balance(t, desk)) ?? subscription(t, desk) ?? body(t, desk) ?? (await ranked(t, desk, c)) ?? (await steps(t, desk, c)) ?? (await joins(t, desk));
}
