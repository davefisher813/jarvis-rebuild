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
import { EVENT_WORD, onlyWhen, readWhen } from "../paste/when";
import { namePatterns } from "../people/mentions";
import { addDays, isAllDay, nextOccurrence } from "../schedule/calendar";
import type { EventItem } from "../schedule/types";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";
import { dayLabel, eachDayOf, readSpan } from "./askSpan";
import { eventsNamed, slotWords } from "./eventChange";
import { namedBy } from "./matching";
import { BOUGHT } from "./spelled";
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
  // "I'm not going to practice tonight": "practice" is what is on, and "I'm not going to call Kim" is not this.
  const skip = /^(i|we)\s*(?:['\u2019](?:m|re)|\s+am|\s+are)\s+not\s+(?:going|gonna\s+go)\s+(?:to\s+)?(?:the\s+|my\s+)?(.+)$/i.exec(t), at_ = skip && readWhen(lower(skip[2]!), desk.today).day, gone = skip && !/^(?:to\s+)?(?:be|do|call|text|make)\b/i.test(skip[2]!) ? lower(skip[2]!).replace(at_?.text ?? /$^/, " ").replace(/\s+(?:any\s?more|after all|either)\b/, " ").trim() : "";
  const m = CANT.exec(t) ?? NOT_COMING.exec(t) ?? (skip && gone && (EVENT_WORD.test(gone) || eventsNamed(gone, await desk.events(), desk.today).length) ? skip : null);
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
  // "I can't make it tonight": what he has then. With nothing on, he is told so; with several, it is his to say which.
  const me = /^(?:i|we)$/i.test(who), day = w.day && !w.day.past ? w.day.iso : null;
  if (!hit && me && bare.length <= 1) {
    const left = (days: string[]) => Promise.all(days.map(async (on) => (await desk.eventsOn(on)).filter((x) => on > desk.today || isAllDay(x.data) || x.data.start > desk.now).map((x) => ({ ev: events.find((y) => y.id === x.id) ?? x, on, named: true as const })))).then((all) => all.flat());
    const rows = day ? await left([day]) : (await left(eachDayOf({ from: desk.today, to: addDays(desk.today, 7) }))).slice(0, 3);
    if (rows.length === 1) hit = rows[0];
    else if (rows.length) return { kind: "choose", title: "Which One?", lines: [NOTHING], quiet: true, options: rows.slice(0, 4).map(({ ev, on }) => ({ key: `${ev.id}:${on}`, label: ev.data.title, sub: slotWords({ date: on, start: ev.data.start, ...(ev.data.end ? { end: ev.data.end } : {}) }), act: keepAct(cancelOf(ev, "cancel", repeats(ev) ? on : undefined)) })) };
  }
  if (!hit && me && day) return { kind: "answer", text: `Nothing${bare.length > 1 ? ` Called ${titleCase(bare)}` : ""} on Your Calendar ${dayLabel(day, desk.today)}\nNothing Was Changed` };
  if (!hit) return null;
  const { ev, on } = hit, at = slotWords({ date: on, start: ev.data.start });
  return {
    kind: "choose", title: lineCase(`${ev.data.title} Is ${at}`), lines: [NOTHING],
    options: [{ key: "off", label: "Cancel It", act: keepAct(cancelOf(ev, "cancel", repeats(ev) ? on : undefined)) }, { key: "move", label: "Move It", say: `move ${ev.data.title}`, pin: ev.id }],
  };
}

// ---- SOMETHING RAN OUT ----

const OUT_OF = "(?:i|we)(?:['\u2019](?:m|re)|\\s+(?:am|are))(?:\\s+(?:all|almost|about|nearly|completely|totally))*\\s+(?:out\\s+of|running\\s+(?:low|out)\\s+(?:on|of)|low\\s+on)|(?:i|we)(?:['\u2019]ve|\\s+have)?\\s+r[au]n\\s+out\\s+of|running\\s+(?:low|out)\\s+(?:on|of)|(?:(?:all|almost|about|nearly|completely|totally|just)\\s+)*out\\s+of|(?:(?:getting|pretty|really|a\\s+little)\\s+)*low\\s+on";
const NEED = new RegExp(`^(?:(?:i|we)(?:\\s+(?:really|still|also|do|just|definitely))*\\s+need|${OUT_OF})\\s+(.+)$`, "i");
/** What is needed and cannot be bought, or is somebody. "I need to call Kim" is read as the call it is. */
const NOT_A_BUY = /^(?:(?:town|office|state|country|school|work|here|shape|breath|commission|action|control|touch|order|service|season)\b|to\b|you\b|your\b|help\b|him\b|her\b|them\b|it\b|that\b|this\b|these\b|those\b|everyone\b|somebody\b|someone\b|advice\b|(?:an?\s+)?(?:answer|idea|break|nap|vacation|hug|favor|minute|moment|second|reminder|plan|summary|list|haircut|ride|job|lawyer|doctor|sub|coach)\b|(?:more\s+)?(?:time|space|room|money|cash|energy|sleep|luck|patience|ideas?|breath|options|motivation|rest|help|practice|steam|juice|gas in)\b|my\b|the\b)/i;
/** "We're out of milk so throw milk on the list, there was something else too": the list is where a thing he needs goes anyway. */
const SO_LIST = /[,\s]+(?:so|and)\s+(?:(?:please|just|can\s+you|go\s+ahead\s+and)\s+)*(?:throw|put|add|stick|get|jot|write)\s+(\S+(?:\s+\S+){0,3}?)\s+(?:down\s+)?(?:on|to|onto)\s+(?:the|my|our)\s+(?:\w+\s+)?list\b/i;
const AND_I_NEED = /^(.+?)[,\s]+(?:and|so|but)\s+(?:i|we)\s+(?:(?:also|still|really|just)\s+)*(?:need|have|got|gotta|should|better)\s+(?:to\s+)?(?!(?:some|more|an?|the)\b)(.+)$/i;
export async function ranOut(t: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const m = NEED.exec(t);
  if (!m || NOT_A_BUY.test(m[1]!.trim())) return null;
  const two = AND_I_NEED.exec(m[1]!), on = two ? null : SO_LIST.exec(m[1]!), what = on ? m[1]!.slice(0, on.index).trim() : two ? two[1]!.trim() : m[1]!.trim();
  if (on && !(/^(?:it|them|that|those|some|more|some\s+more)$/i.test(on[1]!) || lower(on[1]!) === lower(what))) return { kind: "unsure", scrap: true };
  if (on && wantsDone(m[1]!.slice(on.index + on[0].length))) return { kind: "unsure", scrap: true };
  const rest = what.replace(/^(?:some|any|a\s+few|a\s+couple(?:\s+of)?)\s+/i, "");
  // On the shopping list, when he keeps one.
  const list = (await desk.notes()).find((n) => !n.data.deletedAt && /\b(?:shopping|grocer(?:y|ies))\b/i.test(n.data.title));
  const items = rest.replace(/[.!]+$/, "").split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map((x) => x.replace(/^(?:some|an?|the)\s+/i, "").trim()).filter(Boolean);
  if (list && !readWhen(lower(rest), desk.today).day && items.length <= 8 && items.every((x) => x.split(/\s+/).length <= 4)) return { kind: "do", jobs: [{ content: { kind: "add_to_note", id: list.id, title: list.data.title, lines: items.map(titleCase) }, own: true }] };
  const e = classifyLine(`get ${rest}`, desk.today, c.ctx);
  if (e.kind !== "task") return null;
  if (aScrap(e.title, "task")) return { kind: "unsure", scrap: true };
  const got = await c.planned({ ...e, confident: true, raw: text });
  if (!got) return null;
  if (!two) return { kind: "do", jobs: [{ content: { kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }, own: true }] };
  // "We're low on tape and we need to call Marco" is two things to do. It was one task called Get Tape and We Need to Call Marco.
  const f = classifyLine(two[2]!, desk.today, c.ctx), also = f.kind === "task" && !aScrap(f.title, "task") ? await c.planned({ ...f, confident: true, raw: two[2]! }) : null;
  return also ? { kind: "do", jobs: [{ content: { kind: "save", plan: [got.plan, also.plan], ...(got.names || also.names ? { names: { ...got.names, ...also.names } } : {}) }, own: true }] } : { kind: "unsure", scrap: true };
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

/** "I'm away until Friday", "the pool is closed through Monday", "no school till January 5": those days, from today or from the day he says it starts. It was put on the
 *  one day it is over. Until a day is up to it and through a day has it in it, as it is for what he calls off (offSpan). */
const STATE = "(?:out\\s+of\\s+(?:the\\s+)?(?:town|office|state|country)|(?:all\\s+)?(?:off|away|closed|gone|out)|on\\s+(?:vacation|leave|holiday)|travell?ing)";
const STATE_TILL = new RegExp(`^(?:(i|we)(?:['\u2019](?:m|re|ll\\s+be)|\\s+(?:am|are|will\\s+be))|((?:(?:my|our|the)\\s+)?[\\w'\u2019-]+(?:\\s+[\\w-]+)?)(?:['\u2019]s|\\s+(?:is|are|will\\s+be))|(no)(?=\\s))\\s+(${STATE}|(?:school|work|class|classes|camp|daycare|practice))\\s+(?:(?:from\\s+)?(\\S.*?)\\s+)?(until|till|through|thru)\\s+(\\S.*)$`, "i");
export function awayUntil(text: string, e: ParsedEntity, today: string): ParsedEntity | null {
  const m = STATE_TILL.exec(text.trim().replace(/[.!]+$/, ""));
  if (!m || (!!m[3] === new RegExp(`^${STATE}$`, "i").test(m[4]!)) || /^(?:it|that|this|there|what|who|he|she|they)$/i.test(m[2] ?? "")) return null;
  const from = m[5] ? lower(m[5]) : "", to = lower(m[7]!);
  if ((from && !onlyWhen(from, today)) || !onlyWhen(to, today)) return null;
  const a = from ? readWhen(from, today) : null, b = readWhen(to, today), date = a ? a.day?.iso : today;
  if (!date || !b.day || b.day.past || b.time || a?.time || a?.day?.past) return null;
  const until = /^th/i.test(m[6]!) ? b.day.iso : addDays(b.day.iso, -1), state = m[4]!.replace(/^all\s+/i, "");
  if (until < date) return null;
  const title = titleCase(m[3] ? `no ${m[4]!}` : m[1] ? state : `${m[2]!.replace(/^(?:my|our|the)\s+/i, "")} ${state}`);
  return { ...e, kind: "event", title, date, start: "00:00", allDay: true, confident: true, ...(until > date ? { recurrence: "daily" as const, until } : { recurrence: undefined, until: undefined }) };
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
/** A SCRAP OF A SENTENCE IS NO NAME FOR ANYTHING (27 December 2026). Twenty of 153 fresh lines, nearly all of them dictated, were saved under a piece of
 *  what he said: "That's Going", "Get That Booked for Me", "Yeah So Out So Go Ahead". Each has a sign on it: words said to the app, a start that hangs on
 *  what stood before it, a question inside, or an end that waits for more. Where a name has one the line was not read through, so code saves nothing out of
 *  it: with the AI on it reads the whole line, and without it the line is held as he said it. "Tell Kim that I'm running late" and "Ask Marco if he's
 *  coming" are whole. */
const TO_APP = /\b(?:(?:put|get|add|write|log|save|throw|stick|jot|note)\s+(?:both\s+of\s+(?:those|them|these)|all\s+of\s+(?:those|them|that)|(?:those|these|the)\s+two|them|those|these|both)(?:\s+both)?\s+(?:in|on|down)(?:\s+(?:there|here|for\s+me))*\s*$|(?:put|add|throw|stick|log|save|get|enter)\s+(?:(?:it|that|this|them|those|these|both)\s+)?(?:to|on|in|onto|into)\s+(?:(?:my|the|our)\s+)?(?:calendar|schedule|agenda|planner|list|to-?\s?dos?|tasks|spending|budget|finances)\s*$|(?<=\S\s)so\s+(?:just\s+|please\s+)?(?:give|get|put|add|log|save|remind|let|cancel|move|delete|take|text|send|call|book|order|find|fix|switch|change)\s|(?<=\S\s)(?:remind|ping|nudge|bug|buzz|alert)\s+me\b|(?:holler|yell|shout)\s+at\s+me\b|give\s+me\s+an?\s+(?:nudge|reminder|heads|ping|shout|holler|buzz)|it['\u2019]?s\s+(?:gotta|got\s+to|gonna|going\s+to|supposed\s+to)|instead\s+of\s+what|call\s+it\s+off|every\s+(?:last|single)\s+(?:thing|one)\s+(?:on|of)|go\s+ahead(?:\s+and)?|you\s+know\s+what|(?:so|and)\s+(?:just\s+)?(?:can|could|would|will)\s+you|(?:put|get|add|write|log|save)\s+(?:that|it|this)\s+(?:in|on|down)(?:\s+(?:there|here|for\s+me))*\s*$|in\s+there\b|let['\u2019]?s\s+do\b|right\s+after\s+that|and\s+(?:that|that\s+one|it)(?:['\u2019]?s|\s+is)\s+(?:gonna|going|at|from|for|on|like|\d)|i\s+know\s+i|(?:gonna|going\s+to)\s+forget|(?:put|get|add|write|log|save|change|move)\s+(?:that|it|this)\s+(?:in|on|down|over|to|for)\s+(?:there|me|here)\b|i\s+can['\u2019]?t\s+(?:remember|think|find)|hold\s+on|out\s+of\s+everything|i\s+want\s+to\s+know|like\s+(?:who|what|how|when|where|all\s+together))\b/i;
const HANGS = /^(?:(?:feels|felt|seems|looks|sounds)\s+like|look\s+at\s+me|(?:ping|nudge|bug|buzz|alert|poke)\s+me|(?:don['\u2019]?t|do\s+not)\s+(?:erase|delete|remove|clear|wipe|get\s+rid|touch|lose)|(?:get\s+rid\s+of|delete|remove|erase|wipe|trash|scratch|clear|cancel|keep|leave|undo|reverse)\s+(?:(?:out|off)\s+)?(?:(?:that|the|this|my|all|every|those|these|of|whole|entire|single|very)\s+)*(?:(?:last|latest|newest|most\s+recent|tasks?|lists?|events?|reminders?|calendar|schedule|stuff)\b(?!\s+(?:off|from|in|out|at|with|to|for)\s+(?!(?:there|here)\b)\S)|(?:everything|it|them|those|that|this)(?:\s+(?:off|out)(?:\s+(?:there|here))?)?\s*$)|that['\u2019]?s|that\s+one|this\s+one|one['\u2019]?s|it['\u2019]s|['\u2019]s|yeah|yep|yup|and|but|or|which|wait|of|gonna|going\s+(?:to|from|at)|because|cause|cuz|hey|ok|okay|alright|so\s+(?:i|we|go|just|that|it|the|my|then|if|can|could|when|now)|not\s+\d|like\s+(?:i|we|what|who|how|that|a)|(?:get|have|got)\s+(?:that|it|them|this|those)\s+\w+(?:ed|t|n)|i(?:['\u2019]m|\s+am)\s+(?:gonna|going\s+to|just|about|trying)|did\s+(?:i|you|we|they|he|she)|do\s+i|am\s+i|is\s+(?:it|that|there))\b/i;
/** "Is the Same", "Was Late Again": what was said of something, with the something gone. */
const ONLY_JOINS = /^(?:(?:except|besides|excluding|minus|only|just|not|but|also|too|instead|though|for|on|at|the)\s*)+$/i;
const SAID_ONLY = /^(?:is|are|was|were|am|been|has|had|does|did|isn['\u2019]?t|wasn['\u2019]?t|aren['\u2019]?t)\s/i;
const WAITS = /\b(?:so|and|that|the|an?|just|but|cause|because|says?|or|if|my|our|i['\u2019]?m|it['\u2019]?s|gonna|which|when|(?<!\band\s)i|we|you\s+know)$/i, VERB_LAST = /\b(?:is|are|was|were|what|how|who)$/i, LEFT_OPEN = /\b(?:instead|lately|right\s+now|rn|at\s+the\s+moment|these\s+days)$/i;
const ASKS_IN = /\b(?:(?:what|how|who|when|where)['\u2019]?s|what\s+(?:do|did|am|are|is|time)|how\s+(?:do|did|much|many|long|soon)|am\s+i|do\s+i|did\s+i|is\s+it|are\s+we|should\s+i)\b/i, HOLDS = /^(?:ask|tell|text|email|message|call|let|remind|find|see|check|figure|know|learn|look|decide|show|explain|write|note|remember|make|send|talk|research|read|watch|google|confirm|work)\b/i;
/** How many of it he wants, and which: "Separate Tasks", "As Two Tasks", "All Six". It is said of what is on the screen (listTake.ts). */
const HOW_MANY = /^(?:(?:make|turn|keep|as|into|them|those|these|it|that|all|just|my)\s+)*(?:(?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s+)?(?:(?:separate|different|individual|single|distinct)(?:\s+(?:tasks?|items?|things?|ones?|lists?|reminders?|events?|notes?))?|(?:tasks?|items?))$|^(?:all|the other|the last|the first)\s+(?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)(?:\s+of\s+(?:them|those|these))?$|^(?:one|a single|a|another)\s+(?:single\s+)?task$/i;
/** An order to read back what was said here: "Go Through Everything We Said About Opening Day". */
const READ_BACK = /^(?:go|look|read|scroll|search|check|think)\s+(?:(?:back|through|over|at|up|for|on)\s+)+(?:(?:everything|all|all\s+of\s+it|what(?:ever)?|the\s+(?:things?|stuff))\s+(?:that\s+)?(?:i|we|you)\b|(?:the|our|this|my)\s+(?:whole\s+|entire\s+)?(?:chat|conversation|thread|convo)\b)/i;
/** "Same as Last Week", "Same Thing Again": the same as what was said of something else, and what that is is not in it. "Same Day Delivery" is a thing. */
const SAME_AS = /^(?:(?:the|exact)\s+)*same\s+(?:as\b.*|(?:exact\s+)?(?:thing|time|one|deal|way|here|again|old|story|place|spot)(?:\s+(?:again|as|with|for|too|next|this|every|on|at)\b.*)?)$/i;
export function aScrap(title: string, kind: "event" | "task" | "money"): boolean {
  if (SAME_AS.test(title.trim())) return true;
  if (HOW_MANY.test(title.trim()) || READ_BACK.test(title.trim()) || ONLY_JOINS.test(title.trim())) return true;
  const t = title.trim().replace(/\bto-dos?\b/gi, "list"), n = t.split(/\s+/).length, verb = DOES.test(t) || HOLDS.test(t);
  if (HANGS.test(t) || SAID_ONLY.test(t) || TO_APP.test(t) || (WAITS.test(t) && !/^(?:vitamin|plan|team|group|section|class|unit|size|grade|type|what)\b/i.test(t))) return true;
  if (VERB_LAST.test(t) && !(verb && /\b(?:what|where|who|how|when|which|if|whether)\b/i.test(t))) return true;
  if ((kind === "event" || !verb) && LEFT_OPEN.test(t)) return true;
  if (!verb && n > 2 && ASKS_IN.test(t)) return true;
  // Said in one breath and never stopped: "Get Coach an Email with When Practice Is Now Cause I'm the One Who's Gonna Hear About It".
  if (n > 18 || (n > 8 && /\s(?:cause|cuz|because)\s+(?:i|we|it|he|she|they|my|the)\b/i.test(t))) return true;
  return kind === "money" ? n > 7 && /\b(?:i|we|that|so|says?|needs?)\b/i.test(t) : kind === "event" ? n > 10 : !verb && n > 14;
}
/** WHAT A NOTE IS CALLED. "I Had This Thought What If" and "Talked to Coach After and Coach" were the first words he said, and named nothing. What leads up to
 *  it is left off the name. Every word of it stays in the note. Null: its first words are its name. */
const UP_TO_IT = new RegExp(`^(?:(?:(?:so|and|ok|okay|oh|well|like|also|yeah|hey|man|um+|uh+)[,\\s]+)*(?:(?:i|we)\\s+(?:just\\s+)?(?:had|have|got)\\s+(?:this|an?|another)\\s+(?:(?:cool|good|great|crazy|random|new|little|quick)\\s+)*(?:thought|idea)(?:\\s+(?:earlier|today|just\\s+now|the\\s+other\\s+day))?|(?:i\\s+was|i['\\u2019]?ve\\s+been|i\\s+have\\s+been|i['\\u2019]?m|i\\s+am)\\s+(?:just\\s+)?thinking|(?:(?:i|we)\\s+)?(?:just\\s+)?(?:talked\\s+(?:to|with)|spoke\\s+(?:to|with)|was\\s+talking\\s+(?:to|with)|ran\\s+into|met\\s+with)\\s+(?:the\\s+|my\\s+)?\\S+(?:\\s+(?:after|earlier|today|yesterday|before|tonight|afterwards|this\\s+\\w+|last\\s+night))*\\s+and\\s+(?:(?:the|my)\\s+)?\\S+\\s+(?:(?:was|were)\\s+)?(?:saying|said|says|told\\s+(?:me|us)|mentioned))(?:[,\\s]+(?:that|like|about|of|maybe|how|um+|uh+))*[,\\s]+)`, "i");
const WHAT_IF = /^what\s+if\s+(?:we|i|you)\s+(?:just\s+)?(?:did|had|ran|made|started|tried|do|run|have|hosted|held|set\s+up|put\s+on)\s+(?:an?\s+|the\s+|some\s+)?/i, GOES_ON_TO = /\s+(?:you\s+know\s+)?(?:right\s+before|right\s+after|before|because|cause|cuz|so|when|while|which|like|i\s+think|i\s+feel|and\s+(?:i|we|it|he|she|they|you|then))\s.*$/i;
export function noteNamed(said: string): string | null {
  const t = said.trim(), rest = t.replace(UP_TO_IT, "").replace(WHAT_IF, "");
  if ((rest === t && !(t.split(/\s+/).length > 8 && /^(?:(?:the|my)\s+)?\S+(?:\s+[A-Z]\S*)?\s+said\s/.test(t))) || rest.split(/\s+/).length < 2) return null;
  const talk = rest.replace(/[,\s]+you\s+know(?:[,\s]+like)?(?=[,\s])/gi, ""), first = talk.split(/[.;!?\n]/)[0]!.replace(GOES_ON_TO, ""), n = first.trim().split(/\s+/);
  return n.length < 2 ? null : n.slice(0, rest === t ? 10 : 8).join(" ").replace(/[,:]+$/, "").replace(/\s+(?:at|on|in|of|to|for|from|with|by|the|an?|and|or|but|is|are|was|that|this)$/i, "");
}
/** Somebody or something, and what it did or does: "Kim loved the idea", "dinner ran late", "school starts soon". The word has to come after a name for
 *  who did it, because "closed toe shoes" and "lost dog posters" are things. */
const DID = /^(?:(?:the|my|our|his|her|their|that|this)\s+)?[\w'\u2019-]+(?:\s+[\w'\u2019-]+)?\s+(?:(?:just|finally|really|already|totally|actually|still|barely|almost|never)\s+)*(?:ran|loved|liked|hated|enjoyed|pitched|hit|threw|caught|scored|struck|played|sold|fell|slept|woke|ate|drank|cost|spent|grew|hurt|cried|laughed|smiled|helped|worked|turned|stayed|opened|closed|sounded|looked|felt|seemed|became|began|lasted|rained|snowed|crashed|froze|leaked|stopped|failed|passed|agreed|decided|refused|forgot|remembered|loves|likes|hates|hopes|knows|feels|looks|seems|sounds|starts|begins|ends|opens|closes|keeps|hurts|thinks|says|wants|got|gets|became|took|made|gave|showed|missed|asked|wanted|needed|dropped|kept|let|sent|bought|brought|threw)\b(?!\s+(?:up|down)?\s*(?:sheet|form|list|sign|shoes?|goods?)\b)/i;
/** "Lost dog posters" are posters. "Lost my wallet" is told. */
const A_THING = /^(?:lost|tied|moved|started|finished|left|beat|won|cancell?ed|delayed)\s+(?!(?:my|the|an?|our|his|her|their|to|by|again|it|that|this|him|them|in|on|at|for|with|some|all|another|\d)\b)\S+\s*\S*/i;
/** "Coach called", "Kim just texted me": how he comes to know it, and all there is to it. */
export const CAME_BY = /^(?:(?:so|and|ok|okay|oh|hey|also|just|well)[,\s]+)*(?:(?:the|my|our)\s+)?[\w'-]+(?:\s+[\w'-]+)?\s+(?:(?:just|finally|already|also)\s+)*(?:called|texted|emailed|messaged|phoned|wrote|stopped\s+by|came\s+by)(?:\s+(?:me|us|back|earlier|today|again|just\s+now|this\s+(?:morning|afternoon)|last\s+night|yesterday))*$/i;
export const isTold = (title: string): boolean => CAME_BY.test(title.trim()) || (!A_THING.test(title) && (TELLS.test(title) || DID.test(title)) && (!DOES.test(title) || SAID_OF.test(title)));

// ---- TOLD, AND NOTHING ASKED ----
//
// "I'm at the gym", "Kim said yes", "the van broke down", "I might skip practice": 139 of 267 of these were held "until the AI is on", as though he had
// asked for something. It is the last reader there is: whatever could be saved, changed, looked up or asked about has been by then. With the AI on he is
// answered by it; without it he is told he was heard, and that nothing was saved. What wants something, counts something or holds a day still to come is
// never let go this way, except how he feels about it.
const SOFTLY = "(?:(?:just|really|so|very|pretty|kind of|kinda|still|already|finally|also|actually|honestly|totally|completely|super|a (?:little|bit)|almost|about|not|too|only|always|definitely|probably|literally|now|way|lowkey|highkey|far|getting|feeling|barely|never|even|all|both)\\s+)*";
const WANTS_IT = /\b(?:needs?|needed\s+to|should|must|gotta|(?:have|has|got)\s+to|had\s+better|remind|remember\s+to|don't\s+(?:forget|let)|make\s+sure|please|can\s+you|could\s+you|let's|want(?:s|ed)?\s+(?:you|him|her|them|me|us|[A-Z][\w'-]+)\s+to|(?:i|we)(?:\s+\w+)?\s+want\s+to|would\s+like|i'd\s+like|instead|put\s+(?:it|that)|add\s+(?:it|that))\b/i;
const COUNTS = /\$|%|\b\d{3,}\b|\d:\d\d|\b\d+(?:\.\d+)?\s*(?:am|pm|dollars|bucks|percent|pounds?|lbs?|kg|kilos?|miles?|km|reps?|sets?|hours?|hrs?|minutes?|mins?|oz|ounces|grams|calories|steps)\b/i;
const FEELING = new RegExp(`^(?:(?:i|we)(?:'m|'re|'ve been| am| are| was| were| feel| felt| have been)|feeling)\\s+${SOFTLY}(?:excited|nervous|worried|mad|angry|proud|happy|sad|glad|scared|afraid|anxious|stressed|pumped|hyped|pissed|upset|annoyed|disappointed|jealous|embarrassed|sick\\s+(?:of|about)|tired\\s+of|over\\s+(?:it|this|that)|fed\\s+up|grateful|thankful|lucky|swamped|slammed|sorry|surprised|confused|obsessed|frustrated|overwhelmed|behind|dreading|looking\\s+forward|counting\\s+down|ready\\s+for|bummed|stoked|psyched|ashamed|impressed|amazed|shocked|relieved|hopeful)\\b|^(?:i|we)\\s+${SOFTLY}(?:hope|wish|can't\\s+wait|cannot\\s+wait|can't\\s+believe|miss|dread|appreciate|look\\s+forward)\\b`, "i");
const HIM = new RegExp(`^(?:i|we)(?:'m|'re| am| are| was| were)\\s+${SOFTLY}(?:at|in|on|with|by|near|over|outside|inside|here|home|back|off|out|up|down|done|good|short|stuck|late|early|sick|hurt|sore|fine|going|\\w+ing|about\\s+to|supposed)\\b`, "i");
const HE_DID = new RegExp(`^(?:i|we)(?:'ve|'d)?\\s+${SOFTLY}(?:had|have|did|didn't|got|went|came|said|told|asked|talked|spoke|saw|met|paid|bought|dropped|hurt|broke|lost|won|woke|slept|ate|drank|left|quit|made|took|gave|found|sent|ran|drove|cut|hit|fell|read|wrote|heard|knew|know|think|thought|guess|figure|suppose|doubt|bet|wonder|believe|love|like|hate|enjoy|forget|forgot|used\\s+to|might|may|could|couldn't|can't|cannot|won't|wouldn't|don't|haven't|hadn't|feel|felt|want(?!\\s+to\\b)|wanted|kept|let|sold|taught|caught|threw|played|\\w{3,}ed)\\b`, "i");
const WHO_ELSE = "(?:(?:he|she|it|they|that|this|nobody|no\\s+one|somebody|someone|everybody|everyone)|(?:my|the|our|his|her|their|this|that|these|those|some|a|an|one\\s+of\\s+(?:my|the|our))\\s+(?:[\\w'-]+\\s+){0,3}?[\\w'-]+|[A-Za-z][\\w'-]*(?:\\s+[A-Z][\\w'-]*)?(?:\\s+and\\s+[A-Z][\\w'-]*)?)";
const THEY_DO = new RegExp(`^${WHO_ELSE}(?:'s|'re|'ve|'d|'ll)?\\s+${SOFTLY}(?:is|are|was|were|isn't|aren't|wasn't|weren't|has|have|had|hasn't|haven't|did|didn't|does|doesn't|do|don't|can't|won't|will|got|went|came|said|says|told|asked|loved|loves|hated|hates|liked|likes|thinks|thought|looks|looked|seems|seemed|sounds|sounded|feels|felt|keeps|kept|quit|broke|hurt|hit|ran|runs|won|lost|tied|left|fell|made|took|gave|sent|paid|bought|sold|pitched|threw|caught|struck|wants|wanted|knows|knew|forgot|starts|ends|opens|closes|works|sucks|rocks|blew|died|woke|slept|ate|drove|started|\\w{3,}ed|\\w+ing|good|great|bad|late|mad|down|out|gone|closed|open|full|empty|broken|sick|here|there|home|back|fine|ok|okay|ready|insane|crazy)\\b`, "i");
const THERE_IS = /^there(?:'s|\s+is|\s+are|\s+was|\s+were|\s+isn't|\s+aren't|\s+wasn't)\s/i;
/** A question of his own in the same breath, or an order to keep it: that is wanted, whatever stands in front of it. "I know what I did" only tells. */
const ASKS_TOO = /(?<!\b(?:know|knew|knows|wonder|wondering|forget|forgot|remember|see|saw|sees|guess|care|about|of|like|is|was|that's|understand|learned|tell|told|ask|asked|heard|out|sure|idea|clue|matter|matters|and|or|to|on|with|from|for|by|than|exactly|just|show|showed|say|said)\s+)\b(?:what's|what\s+(?:do|did|am|are|is|was|day|time|all)|how\s+(?:do|did|much|many|long|soon|am)|who\s+(?:is|all|am|do|did|still|has)|when\s+(?:is|do|did|am)|where\s+(?:is|do|did)|am\s+i|do\s+i|did\s+(?:i|we|they|anybody|anyone)|should\s+i)\b|\b(?:write|log|save|note|jot|keep|track|record)\s+(?:that|it|this)\b|\btell\s+me\b/i;
/** SOMETHING IN IT IS ASKED FOR. "We're out of milk so throw milk on the list" and "I'm already stressed about next week, how bad is it" were answered "Got it ·
 *  Nothing was saved": he had asked, and was waved off (27 December 2026: 32 of 164 new lines, with the AI off). Where an order to the app, a question or money
 *  he paid stands anywhere in a line, it is never let go as only said. A hit that is wrong costs little: the line is held, and answered when the AI is on. */
const TAKES_IT = "(?<!\\b(?:know|knew|knows|knowing|wonder|wondering|forget|forgot|remember|see|saw|sees|guess|care|about|of|is|was|that's|understand|learned|tell|told|ask|asked|heard|sure|idea|clue|matter|matters|to|on|with|from|for|by|than|exactly|show|showed|say|said|matter|ones?|guys?|kids?|man|woman|people|person|coach|place|things?|reason)\\s+)";
const CLAUSE_AT = "(?:^|[,.;!?]\\s*|\\b(?:so|and|then|but|please|just|yeah|now|anyway|ok|okay|also|cause|because|can\\s+you|could\\s+you|would\\s+you|will\\s+you|you\\s+can|(?:need|want|like)\\s+you\\s+to|go\\s+ahead\\s+and)\\s+)(?:(?:please|just|go\\s+ahead\\s+and|also)\\s+)*";
const IDIOM = "(?!(?:let\\s+(?:me\\s+(?:tell|see|think)|it\\s+go|that\\s+sink)|take\\s+(?:it\\s+easy|a\\s+(?:nap|break|shower|walk)|my\\s+(?:time|word))|give\\s+me\\s+a\\s+break|get\\s+(?:me\\s+wrong|it|this|a\\s+(?:nap|break))(?:\\s*$|\\s*[,.])|leave\\s+me\\s+alone|call\\s+(?:it\\s+a|me\\s+(?:crazy|old))|keep\\s+it\\s+(?:up|real|moving|going)|make\\s+(?:me|it\\s+(?:home|there|back|up|work))|run\\s+(?:the|a)\\b(?!.*\\bby\\s+me)|read\\s+(?:the|a|my)\\s+(?:book|paper|news))\\b)";
const ORDER_IN = new RegExp(`${CLAUSE_AT}${IDIOM}(?:(?:add|put|get|throw|stick|log|save|write|jot|note|track|record|keep|remember|clear|delete|remove|erase|wipe|trash|scratch|cancel|take|drop|toss|call|check|cross|mark|tick|move|push|switch|change|fix|update|bump|swap|undo|reverse|revert|send|text|email|message|shoot|tell|let|pass|book|order|reorder|buy|find|leave|show|give|read|pull|open|walk|run|help|set|schedule|reschedule|make)\\s+(?:it|that|this|them|those|these|me|us|the|my|our|all|every\\w*|an?|any|some|more|both|one|another|him|her|over|up|out|off|around|\\d|[\\w'-]+\\s+(?:on|off|in|out|to|for|from|down|back|that|an?|the|my))\\b|look\\s+(?:around|into|up|for)\\b|shop\\s+around\\b|remind\\s+me\\b|(?:don't|do\\s+not)\\s+(?:do|get|delete|remove|erase|clear|cancel|touch|lose|forget|let|move|change|add|send)\\b)`, "i");
/** An order wherever it stands, when nobody else is the one doing it: "it's happening again shoot Marco a message", "can't even look at it clear every task". */
const ORDER_ANY = /(?<!\b(?:to|i|we|you|they|he|she|who|that|will|would|can|could|should|might|may|must|did|do|does|didn't|don't|doesn't|won't|can't|not|never|always|gonna|just|and|or)\s+)\b(?:(?:shoot|send|drop)\s+(?:[\w']+\s+){1,3}an?\s+(?:\w+\s+)?(?:text|message|note|email|line)|(?:clear|delete|wipe|erase|remove|cancel)\s+(?:every|all|everything)|(?:clear|cancel|wipe|free\s+up|open\s+up)\s+(?:out\s+)?(?:my|the\s+rest\s+of|the\s+whole)\s+(?:(?:whole|entire)\s+)?(?:day|morning|afternoon|evening|night|week|weekend|schedule|calendar|today|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b|(?:write|jot|put|get|note)\s+(?:that|this|it)\s+down|don't\s+(?:lose|forget)\s+(?:it|that|this)|remind\s+me\s+(?:to|about|at|on|when|tomorrow|tonight))\b/i;
/** "Where did I land", "what should I do": asked straight out, whatever word is in front of it. */
const ASKED_OUT = /\b(?:what|who|when|where|how|which|why)(?:\s+[\w'-]+){0,3}?\s+(?:do|does|did|should|have|has|am|can|could|will|would)\s+(?:i|we|they|he|she|it|you|anybody|anyone|somebody|someone)\b/i;
const EXCLAIMS = /\bwhat\s+can\s+(?:you|i|we)\s+(?:do|say)\b|\bwhat\s+do\s+you\s+know\b|\bwhat\s+did\s+i\s+(?:tell|say)\b(?:\s+you)?|\bhow\s+(?:would|should|could)\s+i\s+know\b|\bhow\s+do\s+you\s+like\s+that\b|\bhow\s+(?:crazy|cool|wild|insane|funny|nice|great|awesome|annoying|dumb|stupid|sad|amazing|ridiculous|good|sweet|lucky)\s+(?:is|was|are|am)\s+(?:that|this|it|i|we)\b|\bwho\s+(?:does|knew|cares|knows|would\s+have)\b|\bwhat\s+(?:was\s+i|were\s+(?:they|we))\s+thinking\b/gi;
const SUBJECT = "(?:i|we|you|it|they|he|she|that|this|there|the|my|our|those|these|anybody|anyone|somebody|someone|everybody|everyone)";
const QUESTION_IN = new RegExp(`${TAKES_IT}\\b(?:what|who|when|where|how|which|why)(?:\\s+(?!${SUBJECT}\\b)[\\w'-]+){0,3}?(?:'s|'d|'ve|'re|\\s+(?:is|are|am|was|were|do|does|did|have|has|can|could|should|will|would))\\s+${SUBJECT}\\b|(?<!\\b(?:i|we|you|they|he|she|it|to|who|that|so|neither|nor|as|than|glad|not|don't|didn't|can't|won't|what|when|where|how|why|which)\\s+)\\b(?:did|do|does|has|have|am|is|are|was|were|can|could|will|would|should)\\s+(?:i|we|anybody|anyone|somebody|someone)\\b`, "i");
const PAID_IN = /\b(?:paid|pay|paying|spent|spending|cost|bought|gave|owe|owes|forked|dropped|blew|shelled|coughed)\b|\b(?:it|that)(?:'s|\s+was|\s+came\s+to|\s+ran\s+me)\s+(?:about\s+|like\s+)?\$\s?\d/i, A_SUM = /\$\s?\d|\b\d[\d,.]*\s*(?:dollars|bucks|even)\b/i;
/** "Paid Marco 40": what he paid, with no sign and no word for money. "Spent 2 hours on it", "paid 3 bills" and "paid for 2 of them" count something else. */
const PAID_SUM = /\b(?:paid|spent|venmoed|zelled|tipped|cashapped|paypaled)\s+(?:(?!(?:for|on|off|until|till|from)\b)[a-z][\w'\u2019-]*\s+){0,3}\$?\d[\d,]*(?:\.\d{1,2})?\b(?!\s*(?:[:%]|(?:am|pm|a\.m|p\.m|o'clock|st|nd|rd|th|x|hour|hr|minute|min|day|week|month|year|time|people|of|and\s+an?\s+(?:half|quarter))\b))(?!\s+(?!(?:bucks|dollars|this|plus|as|was|is|for|on)\b)[a-z]+s\b)/i;
/** "Add milk and lunch was 12": what something he bought came to. */
const CAME_TO_IT = new RegExp(`\\b${BOUGHT}\\s+(?:was|were|ran(?:\\s+me)?|cost(?:\\s+me)?|came\\s+(?:out\\s+)?to)\\s+(?:about\\s+|like\\s+)?\\$?\\d[\\d,.]*(?!\\s*(?:am|pm|minutes?|mins?|hours?|people|o'clock|:))`, "i");
/** "Cut it to forty five minutes", "keep track of that", "got the gear ordered", "he gave me the one fifty cash": something to do or to mark, with no list named. */
const TO_MARK = /\b(?:that|it|this|everything)(?:'s|\s+is)\s+(?:all\s+)?(?:handled|taken\s+care\s+of|squared\s+away)\b|\S(?:'s|\s+has|\s+have)\s+(?:all\s+)?paid(?:\s+(?:up|in\s+full))?$|\bpaid\s+(?:me|us|up)\b|^(?:i\s+)?(?:just\s+)?(?:ran|walked|biked|rowed|swam|cycled|slept|weighed(?:\s+in\s+at)?|benched|squatted|deadlifted)\s+(?:like\s+|about\s+)?\d|\b(?:i|we)\s+(?:gotta|need\s+to|have\s+to|got\s+to|ought\s+to)\s+(?:figure\s+out|find|look\s+into|track\s+down|sort\s+out|deal\s+with|take\s+care\s+of|get\s+(?:a|the|my|our|some|more|new)\s+(?!(?:sleep|rest|break|nap|drink)\b))\b|\b(?:cut|trim|shorten|stretch|extend|bump|drop|make|push|move)\s+(?:it|that|this)\s+(?:down\s+|up\s+|back\s+|out\s+)?(?:to|by)\s+\S|\bkeep\s+(?:track\s+of|an\s+eye\s+on|tabs\s+on)\s+(?:that|it|this)\b|\bhold\s+(?:him|her|them)\s+to\s+(?:that|it)\b|^(?:(?:ok|okay|so|and|finally|dude|man|yes|oh)[,\s]+)*(?:i\s+|we\s+)?(?:finally\s+)?(?:got|had)\s+(?!(?:nothing|anything|something|everything|stuff|so\s+much|a\s+(?:lot|ton|bunch)|not?\b|it\b))(?:(?:the|my|our|that|those|all)\s+)?(?:(?:damn|dang|stupid|freaking|darn)\s+)?(?:\S+\s+){1,4}?(?:ordered|done|finished|fixed|signed|mailed|shipped|booked|paid|submitted|scheduled|cleaned|sent|returned|picked\s+up|taken\s+care\s+of)\b|\b(?:gave|paid|handed|venmo(?:'?d|ed)|sent)\s+(?:me|us)\s+(?:back\s+)?(?:the|that|his|her|their|my)\s+(?:money|cash|check|\$?\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b)|\b(?:is|are|was|were)\s+going\s+(?:up\s+|down\s+)?to\s+\$?\d+\s*(?:,?\s*not\b|now\b|from\b|instead\b|$)/i;
/** "I forgot the tip on that diner charge so it's really 48.60": a sum put right, whatever it was for. */
const REALLY_WAS = /\b(?:it|that)(?:'s|\s+is|\s+was|\s+should(?:'ve|\s+have)?\s+be(?:en)?)\s+(?:really|actually|supposed\s+to\s+be)\s+(?:like\s+|about\s+)?(?:\$?\d|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a\s+hundred|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen)\b)/i;
/** "You've got Theo as a four on that list, and the kid's a fourteen": what it holds is wrong, and he is saying so. */
const YOU_HAVE = /^(?:(?:hey|wait|no|so|and|oh|also|ok|okay)[,\s]+)*(?:you|it|the\s+app|haigen)(?:'ve|'s|\s+have|\s+has)?\s+(?:got|have|has|put|wrote|listed|marked|saved|spelled)\b.*\b(?:as|down|wrong)\b/i;
/** "The Riverside check came in, 1500", "Tony's paying me back half", "gotta order more", "we're skipping it", "I never got back to her": each of them is something to keep or to do, and the
 *  answer was "Got it · Nothing was saved" (2 January 2027). */
const CAME_IN = /\b(?:check|cheque|payment|deposit|refund|retainer|money|invoice)\b.*\b(?:came\s+(?:in|through)|went\s+through|cleared|hit|landed|posted|showed\s+up)\b/i;
const STILL_TO = /\bpaying\s+(?:me|us)\s+(?:back|for)\b|(?:^|(?<!\b(?:i|we|you|he|she|they|it|who|that|'s|'ve))[\s,;.])gotta\s+(?!(?:say|admit|love|be|go|run|get\s+going|laugh|hand\s+it|give\s+it)\b)[a-z]{2,}|\b(?:we|i)(?:'re|'m|\s+are|\s+am|re)?\s+(?:skipping|passing\s+on|not\s+doing)\s+(?:it|that|this)\b|\bwere\s+(?:skipping|passing\s+on|not\s+doing)\s+(?:it|that|this)\b|\bi\s+(?:(?:still|just|totally)\s+)*(?:never|haven't|didn't)\s+(?:ever\s+)?(?:got|gotten|get)\s+back\s+to\s+(?!(?:it|sleep|work|normal|that|this)\b)\S/i;
/** "When it rains cancel practice", "if he calls text me": what it hangs on comes first, and the order after it is an order. */
const WHEN_THEN = /(?:^|[.!;]\s+)(?:when(?:ever)?|if|once|unless|as\s+soon\s+as)\s+(?:(?!\bto\b)[^.?!;\s]+\s+){1,10}?(?<!\b(?:i|we|you|they|he|she|to|a|the|his|her|my|our|your)\s)(?:cancel|call|text|remind|tell|email|message|move|push|add|delete|book|order|send|let|buy|get)\s+(?!(?:is|was|were|it\s+a)\b)\S/i;
export const wantsDone = (line: string): boolean => { const t = line.trim().replace(/[\u2018\u2019]/g, "'").replace(EXCLAIMS, ""); return ORDER_IN.test(t) || ORDER_ANY.test(t) || QUESTION_IN.test(t) || ASKED_OUT.test(t) || (PAID_IN.test(t) && A_SUM.test(t)) || PAID_SUM.test(t) || CAME_TO_IT.test(t) || REALLY_WAS.test(t) || YOU_HAVE.test(t) || TO_MARK.test(t) || (CAME_IN.test(t) && /\d/.test(t)) || STILL_TO.test(t) || WHEN_THEN.test(t); };
export function justTold(line: string, today: string): boolean {
  const t = line.trim().replace(/[\u2018\u2019]/g, "'").replace(/[.!\s]+$/, "");
  if (!t || t.length > 160 || /[?\n]/.test(line.trim()) || WANTS_IT.test(t) || COUNTS.test(t) || ASKS_TOO.test(t)) return false;
  if (FEELING.test(t)) return true;
  // Who he spoke to about it is told, whatever day it was about.
  if (/^(?:i|we)(?:'ve)?\s+(?:just\s+|already\s+|finally\s+)?(?:talked|spoke|spoken|chatted|met)\s+(?:to|with)\b.*\babout\b|^i\s+think\s+(?:it|today|tomorrow|that)(?:'s|\s+is|\s+was)\b/i.test(t)) return true;
  const day = readWhen(lower(t), today).day;
  if (day && !day.past && (day.iso > today || /\b(?:tonight|later|this\s+(?:afternoon|evening))\b/i.test(day.text))) return false;
  return HIM.test(t) || HE_DID.test(t) || THERE_IS.test(t) || (THEY_DO.test(t) && !DOES.test(t));
}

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
