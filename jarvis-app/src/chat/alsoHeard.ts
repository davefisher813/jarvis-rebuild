// WHAT HE SAYS WITHOUT ASKING (Dave, 26 December 2026: "A statement is the instruction."). Some of what a person tells an assistant is not an order:
// "Marco can't make dinner tomorrow", "we need milk", "the kids are off school January 18", "practice is cancelled for the rest of the month". Each is
// about something the app keeps, and each is read for what it changes. What only reports how something went ("practice went well", "we won 6 to 2")
// changes nothing, and is never filed as a task or an event because it had a day in it.
//
// Null: it is about none of these. It writes nothing.
import type { LineContext, Read } from "./oneThing";
import type { Desk } from "./desk";
import { keepAct } from "./ask";
import { cancelOf } from "./build";
import type { ProposalContent } from "./tools/proposals";
import { classifyLine, type ParsedEntity } from "../paste/deterministic";
import { normalizeSpoken } from "../paste/spoken";
import { readWhen } from "../paste/when";
import { namePatterns } from "../people/mentions";
import { addDays, nextOccurrence } from "../schedule/calendar";
import type { EventItem } from "../schedule/types";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";
import { eachDayOf, readSpan } from "./askSpan";
import { eventsNamed, slotWords } from "./eventChange";
import { namedBy } from "./matching";
import { eventFacts } from "./tools/changes";

const NOTHING = "Nothing Was Changed";
const repeats = (e: EventItem) => !!e.data.recurrence && e.data.recurrence !== "none";
const lower = (s: string) => normalizeSpoken(s).toLowerCase().trim();

// ---- SOMEBODY CANNOT COME ----

const NOT = "(?:can(?:['\u2019]?t|\\s?not)|won['\u2019]?t(?:\\s+be\\s+able\\s+to)?|(?:is|are|am)(?:n['\u2019]?t|\\s+not)\\s+(?:able\\s+to|going\\s+to(?:\\s+be\\s+able\\s+to)?|gonna)|(?:['\u2019]m|['\u2019]s|['\u2019]re)\\s+not\\s+(?:able\\s+to|going\\s+to(?:\\s+be\\s+able\\s+to)?|gonna)|might\\s+not(?:\\s+be\\s+able\\s+to)?)";
const CANT = new RegExp(`^(.+?)\\s*${NOT}\\s+(?:make|come(?:\\s+to)?|do|be\\s+at|get\\s+to|attend|be\\s+there\\s+for|be\\s+there)\\b\\s*(?:it\\b\\s*)?(?:(?:to|for)\\s+)?(.*)$`, "i");
const NOT_COMING = /^(.+?)\s*(?:(?:is|are|am)(?:n['\u2019]?t|\s+not)|['\u2019](?:m|s|re)\s+not)\s+coming(?:\s+(?:to|for))?\s*(.*)$/i;
/** "Marco can't make dinner tomorrow": the dinner is what it is about, and whether it is off or moved is his to say. */
export async function cantCome(t: string, desk: Desk): Promise<Read | null> {
  const m = CANT.exec(t) ?? NOT_COMING.exec(t);
  if (!m || m[1]!.split(/\s+/).length > 4) return null;
  const who = m[1]!.trim(), rest = m[2]!.trim().replace(/^(?:the|our|my)\s+/i, ""), events = await desk.events(), w = readWhen(lower(rest), desk.today), bare = rest.toLowerCase().replace(w.day?.text ?? /$^/, " ").replace(/\b(?:it|anymore|any more|after all|either|at all|on|the)\b/g, " ").trim();
  const names = /^(?:i|we|you)$/i.test(who) ? [] : namePatterns(who, []), his = (e: EventItem) => names.length > 0 && names.some((re) => re.test(e.data.title));
  const one = bare.length > 1 ? eventsNamed(rest, events, desk.today) : [];
  let hit = one.find((n) => his(n.ev)) ?? one[0];
  // "Marco can't make it tomorrow": what the two of them have then.
  if (!hit && bare.length <= 1 && names.length) {
    const days = w.day && !w.day.past ? [w.day.iso] : eachDayOf({ from: desk.today, to: addDays(desk.today, 14) });
    for (const on of days) { const e = (await desk.eventsOn(on)).find((x) => his(events.find((y) => y.id === x.id) ?? x) && (on > desk.today || x.data.start > desk.now)); if (e) { hit = { ev: events.find((y) => y.id === e.id)!, on, named: true }; break; } }
  }
  if (!hit) return null;
  const { ev, on } = hit, at = slotWords({ date: on, start: ev.data.start });
  return {
    kind: "choose", title: lineCase(`${ev.data.title} Is ${at}`), lines: [NOTHING],
    options: [{ key: "off", label: "Cancel It", act: keepAct(cancelOf(ev, "cancel", repeats(ev) ? on : undefined)) }, { key: "move", label: "Move It", say: `move ${ev.data.title}`, pin: ev.id }],
  };
}

// ---- SOMETHING RAN OUT ----

const OUT_OF = "(?:i|we)(?:['\u2019](?:m|re)|\\s+(?:am|are))(?:\\s+(?:all|almost|about|nearly|completely|totally))*\\s+(?:out\\s+of|running\\s+(?:low|out)\\s+(?:on|of)|low\\s+on)|(?:i|we)(?:['\u2019]ve|\\s+have)?\\s+r[au]n\\s+out\\s+of|running\\s+(?:low|out)\\s+(?:on|of)|out\\s+of";
const NEED = new RegExp(`^(?:(?:i|we)(?:\\s+(?:really|still|also|do|just|definitely))*\\s+need|${OUT_OF})\\s+(.+)$`, "i");
/** What is needed and cannot be bought, or is somebody. "I need to call Kim" is read as the call it is. */
const NOT_A_BUY = /^(?:to\b|you\b|your\b|help\b|him\b|her\b|them\b|it\b|that\b|this\b|these\b|those\b|everyone\b|somebody\b|someone\b|advice\b|(?:an?\s+)?(?:answer|idea|break|nap|vacation|hug|favor|minute|moment|second|reminder|plan|summary|list|haircut|ride|job|lawyer|doctor|sub|coach)\b|(?:more\s+)?(?:time|space|room|money|cash|energy|sleep|luck|patience|ideas?|breath|options|motivation|rest|help|practice|steam|juice|gas in)\b|my\b|the\b)/i;
export async function ranOut(t: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const m = NEED.exec(t);
  if (!m || NOT_A_BUY.test(m[1]!.trim())) return null;
  const rest = m[1]!.trim().replace(/^(?:some|any|a\s+few|a\s+couple(?:\s+of)?)\s+/i, "");
  // On the shopping list, when he keeps one.
  const list = (await desk.notes()).find((n) => !n.data.deletedAt && /\b(?:shopping|grocer(?:y|ies))\b/i.test(n.data.title));
  const items = rest.replace(/[.!]+$/, "").split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map((x) => x.replace(/^(?:some|an?|the)\s+/i, "").trim()).filter(Boolean);
  if (list && !readWhen(lower(rest), desk.today).day && items.length <= 8 && items.every((x) => x.split(/\s+/).length <= 4)) return { kind: "do", jobs: [{ content: { kind: "add_to_note", id: list.id, title: list.data.title, lines: items.map(titleCase) }, own: true }] };
  const e = classifyLine(`get ${rest}`, desk.today, c.ctx);
  if (e.kind !== "task") return null;
  const got = await c.planned({ ...e, confident: true, raw: text });
  return got ? { kind: "do", jobs: [{ content: { kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }, own: true }] } : null;
}

// ---- A DAY OFF ----

const OFF = /\b(?:is|are|will be)\s+(?:off|out|away|closed|gone|visiting|in\s+town|out\s+of\s+town|here|home|on\s+vacation|on\s+leave|travell?ing|back)\b/i;
const NO = /^no\s+(?:school|work|class|classes|camp|daycare|office)\b/i;
/** "Picture day", "Mother's Day", "a rest day": the day is what it is. A game day has an hour in it, and that is asked for. */
const A_DAY = /^(?:(?:an?|the|my|our)\s+)?(?!(?:all|every|each|any|some|one|other|whole|half|good|bad|great|long|big|busy|first|last|next|game|match|meet|race|that|this)\s)(?:[\w'\u2019-]+\s+){1,3}day$|^(?:(?:an?|the|my|our)\s+)?(?:(?!(?:all|every|each|any)\s)[\w'\u2019-]+\s+){0,2}holiday$|^(?:(?:an?|the|my|our)\s+)?(?:personal\s+|sick\s+)?days?\s+off$/i;
/** People, whoever they are to him: when one of them is off, it is their day, and nothing on his calendar is called off. */
const SOMEBODY = /^(?:(?:my|our|the)\s+)?(?:mom|mother|mum|dad|father|wife|husband|son|daughter|brother|sister|grandma|grandpa|aunt|uncle|cousin|girlfriend|boyfriend|fianc[e\u00e9]e?|partner|kids?|children|boys|girls|baby|parents|family|coach(?:es)?|boss|team|staff|crew|sitter|babysitter|nanny|assistant|everyone|everybody|nobody|he|she|they|we|i)$/i;
export function somebodyOff(text: string, names: readonly string[]): boolean {
  const who = /^(.+?)(?:['\u2019](?:s|re|m)|\s+(?:is|are|am|was|were|will\s+be))\s+off\b/i.exec(text.trim())?.[1]?.trim();
  return !!who && (SOMEBODY.test(who) || names.some((n) => n.toLowerCase() === who.toLowerCase() || n.split(/\s+/)[0]!.toLowerCase() === who.toLowerCase()));
}
/** "The kids are off school January 18", "no school Monday": true of the whole day, so it is on the calendar all day. */
export function dayOff(e: ParsedEntity, today: string): ParsedEntity | null {
  if (!e.date || e.start || e.reminder || (!OFF.test(e.title) && !NO.test(e.title) && !(A_DAY.test(e.title) && !DOES.test(e.title) && !e.recurrence))) return null;
  const title = titleCase(e.title.replace(/^(?:i|we)(?:['\u2019]ve(?:\s+got)?|\s+(?:have|got|have\s+got))\s+/i, "").replace(/^(?:the|my|our|an?)\s+/i, "").replace(/^off$/i, "Day Off").replace(/\s+(?:is|are|will\s+be)\s+/i, " ").replace(/[\s,]+(?:on|from|for|the)$/i, "").trim());
  // "January 3 to 6" is each of those days.
  const over = e.recurrence || e.until ? undefined : readWhen(e.raw.toLowerCase(), today).day?.through;
  return title.split(/\s+/).length > 8 ? null : { ...e, kind: "event", title, start: "00:00", allDay: true, confident: true, ...(over ? { recurrence: "daily" as const, until: over } : {}) };
}

// ---- NEWS ----

/** The name of a thing never reads as a sentence about it. "I Moved the Session with Kim" and "Practice Went Well" were put on the calendar. */
const HALF_READ = /^(?:(?:no|ok|okay|so|actually|wait|well|um|uh|please|just|then|and|but|yes|yeah|maybe|let['\u2019]?s)\s+)*(?:make|do|set|put|have|get|call|say|try|keep|leave)\s+(?:it|that|this|them)(?:\s+(?:instead|again|now|too))*$|\b(?:that['\u2019]s\s+(?:what|when|where|who|why|how|the)|is\s+(?:what|when|where|who|why))\b|^(?:please\s+)?(?:move|change|push|bump|shift|cancel|delete|remove|erase|rename|resched\w+|postpone|delay|mark|undo|snooze|skip|finish|complete|reopen|(?:check|cross)\s+off)\s+(?:it|that|this|them|those|these)(?:\s+(?:to|on|for|at|by|from|until|till|off|back|up|out|down|now|today|tomorrow|tonight|please|as|done|again|and)\b.*)?$|\b(?:is|was|are|came to|costs?)\s+\$?\d|^(?:add|take|make|put|save|log|track|set|create|new|start|open|show|enter)\s+(?:me\s+)?(?:an?|the|my|some|another)?\s*(?:new\s+)?(?:bill|note|event|reminder|task|list|expense|subscription|goal|project|budget|alarm|timer|contact|decision(?!\s+(?:about|on))|area)s?\b|:\s*\S|\b(?:every|each)\s+(?:other\s+|\d+\s+)?(?:day|night|morning|evening|week|weekday|weekend|month|quarter|year|(?:mon|tues|wednes|thurs|fri|satur|sun)day)s?\b|\b(?:and|until|from)$/i;
/** "Will is coming to practice tomorrow", "Kim is out Friday": where somebody will be on a day, with no hour in it to put on a calendar. */
const WILL_BE = /^(?!(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|i|we|it|that|this|there|what|who|where|when|how|practice|game|class|dinner|lunch|the\s+(?:game|practice|meeting|event|party))\b)(?:(?:my|our|the)\s+)?[\w'\u2019-]+(?:\s+[\w'\u2019-]+)?\s+(?:is|are|isn['\u2019]?t|aren['\u2019]?t|will\s+be|won['\u2019]?t\s+be)\s+(?:not\s+)?(?:coming|going|bringing|picking\s+up|driving|taking|helping|staying|running\s+late|late|sick|out|away|off|leaving|arriving|working|travell?ing|home|here|in\s+town|out\s+of\s+town|joining|playing|missing|covering|hosting|watching|free|busy)\b/i;
const CLOSE = /\b(?:today|tonight|tomorrow|yesterday|this|next|last|in\s+[\w-]+\s+(?:days?|weeks?))\b/i, NEAR = new RegExp(`${CLOSE.source}|\\b(?:sun|mon|tues|wednes|thurs|fri|satur)day\\b`, "i");
/** Something he wants kept, with its day written out: "the deposit goes out tomorrow" read next week has to say which day that was. "Trash day is
 *  Tuesday" is every Tuesday, and stays as he said it. */
export function onItsDate(text: string, today: string): string {
  const w = readWhen(text.toLowerCase(), today);
  if (!w.day || w.repeat || !CLOSE.test(w.day.text)) return text;
  return `${text.slice(0, w.day.at)}${w.day.through ? `${shortDate(w.day.iso)} to ${shortDate(w.day.through)}` : weekdayShortDate(w.day.iso)}${text.slice(w.day.end)}`;
}
/** "Kim's birthday is tomorrow" is the day it falls on every year, and that is what is kept: on her card, or as he said it of somebody else. */
export function bornOn(text: string, today: string): string {
  const m = /^(?!(?:who|when|what|is|was|does|do)\b)(.*?\b(?:birthday|b-?day|anniversary))\s+is\s+(?:on\s+|coming\s+up\s+)?(.+?)[.!]*$/i.exec(text.trim()), w = m && readWhen(m[2]!.toLowerCase(), today);
  if (!m || !w?.day || w.time || w.repeat || w.day.through || !NEAR.test(w.day.text) || m[2]!.toLowerCase().replace(w.day.text, "").trim()) return text;
  return `${m[1]} is ${new Date(`${w.day.iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;
}
/** Kept as he said it, with the day written out, because "tomorrow" is not tomorrow for long. */
export function whereabouts(text: string, today: string): string | null {
  const t = text.trim().replace(/[.!]+$/, ""), w = readWhen(t.toLowerCase(), today);
  // Off school, out of town, visiting: that is the whole day, and it goes on the calendar (dayOff).
  if (!WILL_BE.test(t) || OFF.test(t) || NO.test(t) || !w.day || w.day.past || w.time || w.repeat || t.length > 120) return null;
  const on = w.day.through ? `${shortDate(w.day.iso)} to ${shortDate(w.day.through)}` : weekdayShortDate(w.day.iso), out = `${t.slice(0, w.day.at).replace(/\s+(?:on|from|for)\s*$/i, "").trimEnd()} ${w.day.through ? "from " : ""}${on}${t.slice(w.day.end)}`.replace(/\s+/g, " ").trim();
  return out[0]!.toUpperCase() + out.slice(1);
}
/** Talk about time he spent, or about how he is: nothing to file, and nothing to look for. */
export const PASSED = /^(?:i\s+|we\s+)?(?:just\s+)?spent\s+(?:about\s+|like\s+|over\s+)?(?:\d+(?:\.\d+)?|an?|half\s+an?|all|the\s+(?:whole|entire)|most\s+of|a\s+(?:few|couple)(?:\s+of)?)\s*(?:hours?|hrs?|min(?:ute)?s?|days?|weeks?|morning|afternoon|evening|night|day|week)\b/i;
const TELLS = /^(?:i|we|you|he|she|they|it|that|this|there)(?:['\u2019](?:m|s|re|ve|ll|d))?\s|\b(?:can(?:['\u2019]?t|not)|won['\u2019]?t|didn['\u2019]?t|doesn['\u2019]?t|don['\u2019]?t|isn['\u2019]?t|aren['\u2019]?t|wasn['\u2019]?t|weren['\u2019]?t|was|were|went|has been|have been|had|said|says|told|thinks|wants|moved|delayed|postponed|cancell?ed|happened|sucks|sucked|rocks|came|left|arrived|showed up|called back|broke|died|quit|texted|emailed|answered|paid me|won|lost|tied|beat|ended|started|finished)\b/i;
/** "Practice went well" opens on a word that is also something to do. What is said of it right after says which. */
const SAID_OF = /^\S+(?:\s+(?:today|yesterday|tonight|just))?\s+(?:was|were|went|is|are|has|had|got|came|ended|started|finished|moved|happened|sucked|rocked|ran)\b/i;
const DOES = /^(?:call|email|text|send|pay|buy|book|get|make|ask|tell|find|check|see|figure|look|write|read|fix|finish|clean|pick|drop|bring|take|cook|order|schedule|plan|remind|remember|don['\u2019]?t|do|go|meet|talk|follow|confirm|return|renew|sign|print|pack|learn|watch|prep|prepare|update|review|submit|register|start|stop|try|use|keep|let|have|help|give|show|put|set|turn|move|work|train|study|practice|visit|wash|walk|feed|water)\b/i;
/** The name still holds an order to the app, an amount or a colon: it was not read through, and is never saved half read ("Add a Bill: Internet 80"). */
export const halfRead = (title: string): boolean => HALF_READ.test(title);
export const isTold = (title: string): boolean => TELLS.test(title) && (!DOES.test(title) || SAID_OF.test(title));

// ---- CALLED OFF FOR A STRETCH ----

const STRETCH = /^(.+?)\s+(?:(?:for|all|during|the)\s+)*((?:the\s+)?rest\s+of\s+(?:the|this)\s+(?:week|month|year)|(?:this|next)\s+(?:week|month)|(?:until|till|through|thru)\s+.+|week|month)$/i;
export interface OffSpan { name: string; from: string; to: string; label: string }
/** "Practice for the rest of the month", "practice until January 10": what is off, and from when to when. */
export function offSpan(query: string, today: string): OffSpan | null {
  const m = STRETCH.exec(query.trim());
  if (!m) return null;
  const words = m[2]!.toLowerCase(), till = /^(until|till|through|thru)\s+(.+)$/.exec(words);
  if (till) {
    const d = readWhen(till[2]!, today).day;
    if (!d || d.past) return null;
    const to = /^unt|^till/.test(till[1]!) ? addDays(d.iso, -1) : d.iso;
    return to < today ? null : { name: m[1]!, from: today, to, label: `${/^unt|^till/.test(till[1]!) ? "Before" : "Through"} ${weekdayShortDate(d.iso)}` };
  }
  const s = readSpan(/^(?:week|month)$/.test(words) ? `this ${words}` : words, today);
  return s ? { name: m[1]!, from: s.from < today ? today : s.from, to: s.to, label: s.label } : null;
}
/** Every one of them in that stretch, on one card. A repeating event keeps the days outside it. */
/** "No school next week": with none on his calendar to call off, it is something he is telling, and those days are off. */
export const NO_SUCH = /^(?:school|work|class|classes|daycare|office)$/i;
export async function cancelSpan(s: OffSpan, desk: Desk): Promise<Read | null> {
  const events = await desk.events(), days = new Map<string, string[]>();
  for (const on of eachDayOf({ from: s.from, to: s.to }).slice(0, 370)) for (const e of await desk.eventsOn(on)) {
    if (!namedBy(s.name, e.data.title)?.sure || (on === desk.today && e.data.start !== "00:00" && e.data.start <= desk.now)) continue;
    days.set(e.id, [...(days.get(e.id) ?? []), on]);
  }
  let rows = [...days].map(([id, on]) => ({ ev: events.find((e) => e.id === id), on })).filter((r): r is { ev: EventItem; on: string[] } => !!r.ev);
  // The one called just that is the one he means, and "practice" with no such one is every kind of practice he has.
  const exact = rows.filter((r) => namedBy(s.name, r.ev.data.title)?.exact);
  if (exact.length) rows = exact;
  if (!rows.length && NO_SUCH.test(s.name.trim())) return null;
  if (!rows.length) {
    const next = eventsNamed(s.name, events, desk.today)[0], on = next ? (repeats(next.ev) ? nextOccurrence(next.ev.data, desk.today) ?? next.on : next.on) : null;
    return { kind: "answer", text: [lineCase(`No ${titleCase(s.name.replace(/^(?:my|the|our)\s+/i, ""))} ${s.label} · Nothing was cancelled`), on && next ? lineCase(`The Next One Is ${slotWords({ date: on, start: next.ev.data.start })}`) : ""].filter(Boolean).join("\n"), ...(next ? { refs: [{ kind: "event", id: next.ev.id, label: next.ev.data.title }] } : {}) };
  }
  const jobs = rows.filter((r) => repeats(r.ev)).map((r): ProposalContent => ({ kind: "cancel_events", verb: "cancel", events: [{ id: r.ev.id, was: eventFacts(r.ev.data) }], days: r.on })), singles = rows.filter((r) => !repeats(r.ev));
  if (singles.length) jobs.push({ kind: "cancel_events", verb: "cancel", events: singles.map((r) => ({ id: r.ev.id, was: eventFacts(r.ev.data) })) });
  return { kind: "do", jobs: jobs.map((content) => ({ content, own: true })) };
}
