// EVERYTHING ELSE HE ASKS FOR (Dave, 26 December 2026: "Think about it all now give it all the ability to do everything now. I don't want this to
// be a case by case thing it should be an overall functionality and ability of the app."). A project, a goal or an area started; something he was
// waiting for that came; a bill he paid; a budget, a balance, a subscription; what he weighs and how he slept; time kept free; a timer; a list
// begun; a contact's number; steps under a task; somebody put on an event. Each in his own words, asked for or told.
//
// Changes to a task, an event or a note are changeWords.ts and eventChange.ts. This claims only what is plain, and a thing told in passing
// ("Kim sent the contract") only when it is about something he has. Null: it is about none of these. It writes nothing.
import type { LineContext, Read, Refs } from "./oneThing";
import type { Desk } from "./desk";
import { keepAct, type AskOption } from "./ask";
import type { ProposalContent } from "./tools/proposals";
import type { Every, MadeOf } from "./tools/otherChanges";
import { MADE_WORD } from "./tools/otherChanges";
import type { ParsedEntity } from "../paste/deterministic";
import { classifyLine } from "../paste/deterministic";
import { normalizeSpoken } from "../paste/spoken";
import { matchDay, readWhen } from "../paste/when";
import { personReceipt, type PersonField } from "../paste/personLine";
import { birthdayMonthDay } from "../people/birthdays";
import { namePatterns } from "../people/mentions";
import type { Person } from "../people/types";
import { isPaid } from "../money/ledger/status";
import { DEFAULT_BUDGET_CATEGORIES } from "../money/ledger/types";
import { METRIC_PRESETS } from "../gym/metrics";
import { addDays, addMinutes, minToHHMM } from "../schedule/calendar";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";
import { eventsNamed, slotWords, tidyAsk } from "./eventChange";
import { namedBy, whichNamed } from "./matching";
import { lastShown, lastTurn, pointed } from "./pointing";
import { eventFacts } from "./tools/changes";

const doing = (content: ProposalContent): Read => ({ kind: "do", jobs: [{ content, own: true }] });
const tell = (text: string, refs?: Refs): Read => ({ kind: "answer", text, ...(refs?.length ? { refs } : {}) });
const ask = (title: string, fill: string, lines = ["Nothing saved yet"]): Read => ({ kind: "question", title: lineCase(title), fill, lines });
const strip = (s: string) => s.trim().replace(/[.!]+$/, "").replace(/^["“]|["”]$/g, "").trim();
const bare = (s: string) => strip(s).replace(/^(?:my|the|our|a|an)\s+/i, "");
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
function dayTold(t: string, today: string): string {
  if (/\byesterday\b|\blast night\b/i.test(t)) return addDays(today, -1);
  const w = /\b(?:on\s+|last\s+|this\s+(?:past\s+)?)?(sun|mon|tues|wednes|thurs|fri|satur)day\b/i.exec(t);
  if (w) { const i = ["sun", "mon", "tues", "wednes", "thurs", "fri", "satur"].indexOf(w[1]!.toLowerCase()), now = new Date(today + "T12:00:00").getDay(); return addDays(today, -(((now - i + 7) % 7) || 7)); }
  const d = matchDay(lower(t), today, false);
  return d && d.iso <= today ? d.iso : today;
}
const DAY_WORDS = /\s*\b(?:(?:on|last|this)\s+)?(?:today|yesterday|tonight|last night|this (?:morning|afternoon|evening|week)|just now|already|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b/gi;

// ---- A TIMER, AN ALARM ----

const TIMER = new RegExp(`^(?:set|start|give me|put on|run)\\s+(?:an?\\s+|another\\s+)?(?:(?:timer|countdown)\\s+(?:for|of)\\s+${SPAN}|${SPAN}\\s+(?:timer|countdown))(?:\\s+(?:to|for|called|named)\\s+(.+))?$`, "i");
const ALARM = /^(?:(?:set|add|create|make|put)\s+(?:me\s+)?(?:an?\s+|my\s+|another\s+)?alarm\s+(?:for|at|to)?\s*(.+)|(?:please\s+)?wake\s+me\s+(?:up\s+)?(.+))$/i;
/** Both are reminders: the phone tells him then, the way every reminder of his does. */
function rings(t: string, text: string, desk: Desk): Read | null {
  const remind = (title: string, time: string, date: string): Read => doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date, reminder: { time, repeat: { kind: "once" }, startDate: date } }, write: { raw: text } }] });
  const m = TIMER.exec(t), mins = m ? minutesIn(m[1] ?? m[2]!) : null;
  if (m && mins) {
    const [h, min] = desk.now.split(":").map(Number), at = h! * 60 + min! + mins, long = mins % 60 === 0 ? `${mins / 60} Hour` : `${mins} Minute`;
    return remind(m[3] ? titleCase(strip(m[3])) : `${long} Timer`, minToHHMM(at % 1440), addDays(desk.today, Math.floor(at / 1440)));
  }
  const a = ALARM.exec(t);
  if (!a) return null;
  const words = lower((a[1] ?? a[2])!), w = readWhen(/^\d{1,2}(?::\d{2})?(?!\d)/.test(words) ? `at ${words}` : words, desk.today), every = w.repeat;
  if (!w.time) return ask("What Time?", "set an alarm for ");
  const morning = !!a[2] || Number(w.time.hhmm.slice(0, 2)) < 12, time = morning && w.time.other && Number(w.time.other.hhmm.slice(0, 2)) < 12 ? w.time.other.hhmm : w.time.hhmm;
  const what = /\s(?:to|for)\s+(?!\d)([a-z].+)$/i.exec((a[1] ?? "").replace(w.time.text, " ")), title = what ? titleCase(strip(what[1]!)) : morning ? "Wake Up" : "Alarm";
  const day = w.day && !w.day.past ? w.day.iso : time <= desk.now ? addDays(desk.today, 1) : desk.today;
  if (!every) return remind(title, time, day);
  const repeat = every.recurrence === "weekdays" ? { kind: "weekdays" as const, days: [1, 2, 3, 4, 5] } : every.days?.length ? { kind: "weekdays" as const, days: every.days } : { kind: "daily" as const };
  return doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, reminder: { time, repeat, startDate: day } }, write: { raw: text } }] });
}

// ---- TIME KEPT FREE ----

const BLOCK = /^(?:block|hold|protect|guard|reserve|keep|save|clear)\s+(?:(?:off|out)\s+)?(.+)$/i;
const PARTS: [RegExp, string, string][] = [[/\bmorning\b/, "08:00", "12:00"], [/\bafternoon\b/, "12:00", "17:00"], [/\bevening\b/, "17:00", "21:00"], [/\b(?:night|tonight)\b/, "18:00", "22:00"]];
/** "Block off Friday afternoon for family" is one thing on that day. "Protect 6 to 8 every night for the kids" is time nothing is planned into. */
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
  return doing({ kind: "save", plan: [{ kind: "event", title, result: { kind: "event", title, date, start: start ?? "00:00", ...(start && end && end > start ? { end } : {}) }, write: { raw: text } }] });
}

// ---- A LIST BEGUN ----

const LIST = /^(?:start|make|create|add|begin|set up|build|write|new)\s+(?:me\s+)?(?:(?:an?|the|my|our|another|new)\s+)*(.*?\blist\b.*)$/i;
async function newList(t: string, desk: Desk): Promise<Read | null> {
  const m = LIST.exec(t);
  if (!m || /^(?:to-?do|task|tasks|waiting|reminders?)\s+list\b|\blist of (?:my )?(?:tasks|to-?dos)\b/i.test(m[1]!)) return null;
  const cut = /^(.+?)\s*(?::|\s(?:with|that has|including|containing)\s)\s*(.+)$/i.exec(m[1]!), head = (cut?.[1] ?? m[1]!).trim(), called = /\blist\s+(?:called|named|titled)\s+(.+)$/i.exec(head);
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
  const m = /\s*,?\s*\b(?:by|before|due(?:\s+(?:on|by))?|no later than)\s+(.+)$/i.exec(words);
  if (!m) return null;
  const said = m[1]!.toLowerCase().trim(), end = /^(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?(year|month|[a-z]+)$/.exec(said), y = Number(today.slice(0, 4)), last = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}-${String(new Date(yy, mm, 0).getDate()).padStart(2, "0")}`;
  const month = MONTHS.findIndex((x) => x === (end?.[1] ?? said).replace(/^(?:next|this)\s+/, "")) + 1;
  if (end?.[1] === "year" || /^(?:new year'?s?(?: eve)?|year[- ]end)$/.test(said)) return { text: m[0], iso: `${y}-12-31` };
  if (end?.[1] === "month") return { text: m[0], iso: last(y, Number(today.slice(5, 7))) };
  if (month) { const yy = `${y}-${String(month).padStart(2, "0")}` > today.slice(0, 7) ? y : y + 1; return { text: m[0], iso: end ? last(yy, month) : `${yy}-${String(month).padStart(2, "0")}-01` }; }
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
  for (const [re, get] of CAME) { const m = re.exec(t); if (m) { said = get(m); break; } }
  if (order && !two) said = { who: order[1]!, what: order[1]! };
  if (!said && !order) return null;
  const open = (await desk.waiting()).filter((w) => w.data.status === "open"), names = (who: string, w: (typeof open)[number]) => { const n = w.data.counterpartyDisplay; return same(bare(who), n) || namePatterns(n).some((re) => re.test(who)) || n.toLowerCase().split(/\s+/)[0] === bare(who).toLowerCase(); };
  const about = (what: string, w: (typeof open)[number]) => !!namedBy(what, w.data.waitingFor) || !!namedBy(what, w.data.title) || w.data.waitingFor.toLowerCase().split(/\s+/).some((x) => x.length > 3 && what.toLowerCase().split(/\s+/).includes(x));
  const shown = c.pin ? null : order && !two ? pointed(order[1]!, c.history, ["waiting"]) : null;
  let hits = c.pin ? open.filter((w) => w.id === c.pin) : shown ? open.filter((w) => shown.some((s) => s.id === w.id)) : [];
  if (!c.pin && !shown && said) {
    const { who, what } = said;
    hits = who === what ? open.filter((w) => names(who!, w) || about(what!, w)) : open.filter((w) => (!who || names(who, w)) && (!what || about(what, w)));
  }
  if (!hits.length) return order ? tell(`I can’t find that on your waiting list · ${NOTHING}`) : null;
  const close = (w: (typeof open)[number]): ProposalContent => ({ kind: "edit", of: "waiting", items: [{ id: w.id, title: w.data.title }], set: { act: "done" } });
  if (hits.length === 1) return doing(close(hits[0]!));
  return { kind: "choose", title: "Which One?", options: hits.slice(0, 4).map((w): AskOption => ({ key: w.id, label: w.data.title, sub: w.data.counterpartyDisplay, act: keepAct(close(w)) })) };
}

// ---- MONEY ----

const PAID = /^(?:(?:i|we)(?:['’]ve|\s+have)?\s+)?(?:just\s+|already\s+|finally\s+)*paid\s+(?:off\s+)?(.+)$/i, IS_PAID = /^(.+?)\s+(?:bill\s+|payment\s+)?(?:is|has been|got|was)\s+(?:all\s+|already\s+|now\s+)?paid(?:\s+(?:off|for))?$/i, MARK_PAID = /^mark\s+(.+?)\s+(?:as\s+)?paid$/i;
async function billPaid(t: string, desk: Desk): Promise<Read | null> {
  const m = MARK_PAID.exec(t) ?? IS_PAID.exec(t) ?? PAID.exec(t);
  if (!m || !desk.has.ledger || /^(?:me|us|back)\b/i.test(m[1]!)) return null;
  const amt = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?(?=\s+(?:for|on|to|toward)\b|\s*$)/i.exec(m[1]!.replace(DAY_WORDS, "")), cents = amt ? centsOf(amt[1] ?? amt[2]!) : null;
  const name = m[1]!.replace(DAY_WORDS, " ").replace(amt?.[0] ?? /$^/, " ").replace(/^\s*(?:for|on|to|toward)\s+/i, "").replace(/\b(?:bill|payment|invoice)\b/gi, " ").replace(/^\s*(?:my|the|our)\s+/i, "").replace(/\s+/g, " ").trim(), says = /\b(?:bill|invoice)\b/i.test(t);
  if (!name) return null;
  const fits = (await desk.bills()).filter((b) => namedBy(name, b.data.vendor)), open = fits.filter((b) => !isPaid(b.data)).sort((a, b) => (a.data.dueDate ?? "9999").localeCompare(b.data.dueDate ?? "9999")), on = dayTold(t, desk.today);
  const pay = (b: (typeof open)[number]): ProposalContent => ({ kind: "pay_bill", id: b.id, vendor: b.data.vendor, amountCents: cents ?? b.data.amountCents, on });
  const vendors = new Set(open.map((b) => b.data.vendor.toLowerCase()));
  if (vendors.size > 1) return { kind: "choose", title: "Which Bill?", options: open.slice(0, 4).map((b): AskOption => ({ key: b.id, label: b.data.vendor, ...(b.data.dueDate ? { sub: `Due ${weekdayShortDate(b.data.dueDate)}` } : {}), act: keepAct(pay(b)) })) };
  if (open[0]) return doing(pay(open[0]));
  const last = fits.sort((a, b) => (b.data.paidAt ?? "").localeCompare(a.data.paidAt ?? ""))[0];
  if (last && !cents) return tell(lineCase(`${last.data.vendor} Is Paid Already${last.data.paidAt ? ` · ${shortDate(last.data.paidAt.slice(0, 10))}` : ""}`), [{ kind: "bill", id: last.id, label: last.data.vendor }]);
  // A bill of his that is a task (the older kind) is ticked off like any task.
  if (cents || !says || (await desk.tasks()).some((x) => !x.data.done && !!x.data.bill && namedBy(name, x.data.text))) return null;
  return ask(`How Much Was the ${titleCase(name)} Bill?`, `paid the ${name} bill `);
}

const BUDGET: [RegExp, (m: RegExpExecArray) => [string, number]][] = [
  [new RegExp(`^(?:set|make|change|update|put|raise|lower|drop|bump)\\s+(?:my\\s+|the\\s+|a\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)\\s+(?:to|at|for|of)?\\s*${AMOUNT}(?:\\s+(?:a|per|each|this|every)\\s+month)?$`, "i"), (m) => [m[1]!, money(m, 2)]],
  [new RegExp(`^(?:set|make|give me|create|add)\\s+(?:a\\s+|my\\s+)?(?:monthly\\s+)?budget\\s+(?:of\\s+)?${AMOUNT}\\s+(?:for|on)\\s+(.+?)$`, "i"), (m) => [m[2]!, money(m, 1)]],
  [new RegExp(`^(?:my\\s+|the\\s+|our\\s+)?(.+?)\\s+(?:budget|limit)\\s+(?:is|=|:)\\s*(?:now\\s+)?${AMOUNT}(?:\\s+(?:a|per|each|this|every)\\s+month)?$`, "i"), (m) => [m[1]!, money(m, 2)]],
  [new RegExp(`^budget\\s+${AMOUNT}\\s+(?:for|on)\\s+(.+?)(?:\\s+(?:a|per|each|this|every)\\s+month)?$`, "i"), (m) => [m[2]!, money(m, 1)]],
];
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
  const said = bare(hit[0]).replace(/\s*\b(?:account|balance)\b/gi, "").trim() || "Cash", [typed, m] = await Promise.all([desk.accounts(), desk.money()]), on = desk.today;
  const kind = /\bcredit|\bcard\b/i.test(said) ? "credit" : /\bsavings?\b/i.test(said) ? "savings" : /\bchecking\b/i.test(said) ? "checking" : null;
  const fits = (name: string, type: string) => !!namedBy(said, name) || (!!kind && (type.startsWith(kind) || new RegExp(kind, "i").test(name)));
  const rows = [...typed.filter((a) => fits(a.data.name, a.data.kind)).map((a) => ({ where: "typed" as const, id: a.id, name: a.data.name })), ...m.accounts.filter((a) => fits(a.data.name, a.data.type)).map((a) => ({ where: "tracker" as const, id: a.id, name: a.data.name }))];
  const set = (r: (typeof rows)[number]): ProposalContent => ({ kind: "set_balance", ...r, cents: hit[1], on });
  const exact = rows.filter((r) => same(r.name, said)), fit = exact.length ? exact : rows;
  if (fit.length === 1) return doing(set(fit[0]!));
  if (fit.length) return { kind: "choose", title: "Which Account?", options: fit.slice(0, 4).map((r): AskOption => ({ key: r.id, label: r.name, act: keepAct(set(r)) })) };
  return desk.has.accounts ? doing({ kind: "set_balance", where: "new", id: "", name: titleCase(said), cents: hit[1], on }) : null;
}

const PER: Record<string, Every> = { month: "Monthly", mo: "Monthly", monthly: "Monthly", year: "Yearly", yr: "Yearly", yearly: "Yearly", annually: "Yearly", week: "Weekly", weekly: "Weekly" };
const RATE = `${AMOUNT}(?:\\s*(?:a|per|each|every|\\/)\\s*(month|mo|year|yr|week)|\\s+(monthly|yearly|annually|weekly))?`;
const SUB: RegExp[] = [
  new RegExp(`^(?:add|track|save|start)\\s+(?:an?\\s+|my\\s+|the\\s+)?(?:new\\s+)?(.+?)\\s+(?:subscription|membership)(?:\\s*(?::|,|at|for|is)?\\s*${RATE})?$`, "i"),
  new RegExp(`^(?:add|track|save|start)\\s+(?:an?\\s+|my\\s+)?(?:new\\s+)?subscription\\s*(?::|to|for)?\\s*(.+?)(?:\\s*(?::|,|at|for|is)?\\s*${RATE})?$`, "i"),
  new RegExp(`^(?:i\\s+|we\\s+)?(?:just\\s+)?(?:signed up for|subscribed to)\\s+(.+?)(?:\\s*(?::|,|at|for|it'?s|which is)?\\s*${RATE})?$`, "i"),
  new RegExp(`^(?:my\\s+)?(.+?)(?:\\s+subscription|\\s+membership)?\\s+(?:is|costs?(?:\\s+me)?|runs?(?:\\s+me)?)\\s+${AMOUNT}(?:\\s*(?:a|per|each|every|\\/)\\s*(month|mo|year|yr|week)|\\s+(monthly|yearly|annually|weekly))$`, "i"),
];
function subscription(t: string, desk: Desk): Read | null {
  if (!desk.has.tracker) return null;
  const m = SUB.map((re) => re.exec(t)).find(Boolean);
  if (!m || /\b(?:budget|rent|mortgage|bill|insurance|i|he|she|they|we)\b/i.test(m[1]!)) return null;
  const name = titleCase(bare(m[1]!)), cents = m[2] ? centsOf(m[2]) : 0;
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
function body(t: string, desk: Desk): Read | null {
  if (!desk.has.metrics) return null;
  const words = t.replace(DAY_WORDS, " ").replace(/^log\s+(?:my\s+)?/i, "").replace(/\s+/g, " ").trim();
  for (const [re, key] of BODY) {
    const m = re.exec(words);
    if (!m) continue;
    const k = key || m[1]!.toLowerCase(), value = Number((key ? m[1]! : m[2]!).replace(/,/g, "")), p = METRIC_PRESETS.find((x) => x.key === k);
    if (!p || !Number.isFinite(value) || value <= 0 || (k === "sleep" && value > 24)) return null;
    // Last night's sleep is this morning's number: the page logs it on the day he woke up.
    const on = k === "sleep" && !/\byesterday\b/i.test(t) ? desk.today : dayTold(t, desk.today);
    return doing({ kind: "log_metric", key: k, name: p.name, value, unit: p.type === "scale5" ? "of 5" : p.unit ?? "", on });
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
function ranked(t: string, desk: Desk, c: LineContext): Read | null {
  const m = RANKED.exec(t);
  if (!m || !c.may("create_task")) return null;
  const e = classifyLine(m[3]!, desk.today, c.ctx);
  return e.start || e.recurrence ? null : { kind: "do", jobs: [{ content: { kind: "create_task", text: e.kind === "task" ? e.title : titleCase(strip(m[3]!)), ...(e.date ? { due: e.date } : {}), priority: m[1]?.toLowerCase() === "low" ? "low" : "high" }, own: true, tool: "create_task" }] };
}

// ---- WHAT WAS JUST SPENT, PUT RIGHT ----

const RIGHT = new RegExp(`^(?:(?:no|nope|actually|sorry|wait|oh|correction)\\b[,.\\s]*)*(?:(?:it|that|this)\\s+(?:was|is|should(?:\\s+have\\s+been|\\s+be))|it's|that's|make\\s+(?:it|that)|i\\s+meant|(?:it|that)\\s+(?:actually\\s+)?cost)\\s+(?:actually\\s+|really\\s+)?${AMOUNT}(?:\\s*,?\\s*not\\s+${AMOUNT})?$`, "i");
const RIGHT_AT = /^(?:(?:no|nope|actually|sorry|wait|oh)\b[,.\s]*)+(?:it|that)\s+was\s+(?:at|from)\s+(.+)$/i, FOR = /^(?:(?:put|file)\s+(?:it|that)\s+(?:under|in|as)|(?:it|that)(?:['’]s|\s+(?:is|was))\s+(?:for|under))\s+(.+)$/i;
const THE_SPEND = /\b(?:expense|purchase|payment|charge|transaction|spend)\b/i;
async function spentRight(t: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const last = c.last.spent, set = (id: string, title: string, s: Extract<ProposalContent, { kind: "edit" }>["set"]): Read => doing({ kind: "edit", of: "expense", items: [{ id, title }], set: s });
  if (last && !c.part) {
    const m = RIGHT.exec(t) ?? (/^(?:no|actually|sorry|wait|oh)\b/i.test(t) ? new RegExp(`^(?:(?:no|actually|sorry|wait|oh)\\b[,.\\s]*)+${AMOUNT}$`, "i").exec(t) : null);
    if (m) return set(last.id, last.title, { act: "amount", cents: money(m, 1) });
    const at = RIGHT_AT.exec(t);
    if (at) return set(last.id, last.title, { act: "rename", to: titleCase(strip(at[1]!)) });
    const f = FOR.exec(t), cat = f ? strip(f[1]!) : "", known = cat ? (await desk.money()).txs.map((x) => x.data.category).concat(DEFAULT_BUDGET_CATEGORIES).find((k) => same(k, cat)) : undefined;
    if (known) return set(last.id, last.title, { act: "category", to: known });
  }
  const del = /^(?:delete|remove|erase|undo|take (?:off|out))\s+(.+)$/i.exec(t);
  if (!del || !THE_SPEND.test(del[1]!)) return null;
  const rows = (await desk.money()).txs, words = bare(del[1]!).replace(new RegExp(THE_SPEND.source, "gi"), " ").replace(/\b(?:that|this|last|for|at|of|from)\b/gi, " ").replace(/\s+/g, " ").trim();
  const shown = lastShown(lastTurn(c.history), ["transaction", "expense"])[0], hit = c.pin ? rows.find((x) => x.id === c.pin) : !words ? rows.find((x) => x.id === (last?.id ?? shown?.id)) : undefined;
  const fits = hit ? [hit] : words ? rows.filter((x) => namedBy(words, x.data.merchant) || namedBy(words, x.data.name) || Number(words.replace(/[$,]/g, "")) * 100 === x.data.amountCents).sort((a, b) => b.data.date.localeCompare(a.data.date)) : [];
  const gone = (x: (typeof rows)[number]): ProposalContent => ({ kind: "delete_record", of: "expense", id: x.id, title: x.data.merchant });
  if (!fits.length) return tell("Which one? · Say where it was · Nothing was deleted");
  if (fits.length === 1) return doing(gone(fits[0]!));
  return { kind: "choose", title: "Which One?", lines: ["Nothing is deleted yet"], options: fits.slice(0, 4).map((x): AskOption => ({ key: x.id, label: x.data.merchant, sub: `$${(Math.abs(x.data.amountCents) / 100).toFixed(2)} · ${shortDate(x.data.date)}`, act: keepAct(gone(x)) })) };
}

/** In the order the plainest comes first. */
export async function alsoDoes(text: string, asked: string, desk: Desk, c: LineContext): Promise<Read | null> {
  if (text.length > 400 || /\n/.test(text.trim()) || /\?\s*$/.test(text)) return null;
  const t = tidyAsk(asked);
  if (!t || /^(?:if|unless|when|maybe)\b/i.test(t)) return null;
  return (await spentRight(t, text, desk, c)) ?? rings(t, text, desk) ?? keptFree(t, text, desk) ?? (await newList(t, desk)) ?? (await starts(t, desk)) ?? (await came(text, desk, c)) ?? (await onCard(t, text, desk, c))
    ?? (await billPaid(t, desk)) ?? (await budget(t, desk)) ?? (await balance(t, desk)) ?? subscription(t, desk) ?? body(t, desk) ?? ranked(t, desk, c) ?? (await steps(t, desk, c)) ?? (await joins(t, desk));
}
