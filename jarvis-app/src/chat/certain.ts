// MAY THE APP SETTLE THIS BY ITSELF (28 December 2026)?
//
// 592 lines that nobody who worked on this had seen, written to be said to it. What the app was sure of by itself came out right about 5 times in 10, and after a
// round of fixes still only 6 or 7 on lines that were new again: the readers were put right for the lines in front of us, and the next hundred were different ones.
// What the AI read came out right about 9 times in 10, and never wrong. A list of what is wrong with a reading is never finished. So this is a list of what is right with one:
//
//   - what a thing would be called is words that name one: no "it", no "me", no "because", no day, no stop, and no number that counts nothing;
//   - every number, every day, every month and every length of time he said is in what comes of the line, as he said it or as what it comes to;
//   - no word that turns a meaning round ("not", "only", "except", "just this week", "instead", "same") is let go of;
//   - a message reads as something said to them;
//   - an answer covers what he asked: no "since", "yet" or "haven't" of his goes by without a word;
//   - he is asked only for what he did not say.
//
// All of it, or the AI reads that part. It is asked last of all (wholeLine.ts), after the readers and after accounted.ts, and it changes nothing by itself: with
// no AI to ask, the app's own reading is what there is, and `misread` says which of those are no reading at all. A line sent on that need not have been costs
// him a second or two, so what is there in another form is looked for first (`inAnotherForm`): the kept conversations say which those are. Pure.
import { PLACE } from "./pointing";
import type { Part } from "./wholeLine";
import type { Read } from "./oneThing";
import type { ProposalContent } from "./tools/proposals";
import { orderByShape } from "../paste/deterministic";
import { normalizeSpoken } from "../paste/spoken";
import { hourSkipped } from "../paste/when";
import { howMany, lookedFor, NO_MATTER, PLACES, says, TO_DO, wrongTopic } from "./accounted";
import { actOf } from "./ask";
import { hisOwnWords } from "./phoneMarks";
import { toldAlready } from "./records/sameAsk";
import { alike, stem, wordsIn } from "./stems";

/** What is his, to tell a name from a piece of a sentence, and one he has from a new one. */
export interface His {
  /** What his people are called, so that Will is somebody. */
  people: readonly string[];
  /** What everything of his is called. Left out, it is not known. */
  names?: readonly string[];
  /** A record of his as it stands, by its id: the day and the hour of what a change is made to. */
  at?: (id: string) => unknown;
  /** Nothing was said before this in the conversation, so there is nothing "it" could be. */
  first?: boolean;
  /** The whole of what he said, before the talk around it was taken off: "I'm bleeding money on equipment, what's that up to" is about money. */
  line?: string;
}

const flat = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").trim();
const list = (s: string) => new Set(s.trim().split(/\s+/));
const DAY = "(?:mon|tues|wednes|thurs|fri|satur|sun)days?", MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)", CLOCK = "\\d{1,2}(?::\\d\\d)?(?:\\s*[ap]\\.?m\\b\\.?)?";

// ---- WHAT A THING IS CALLED ----

/** What points at something. Nothing is called one of these. */
const POINTS = list(`it it's its it'll that's thats that'll this these those them they they're theyre they've theyve they'll they'd he he's hes he'll he'd him she she's shes she'll she'd her there there's theres here here's`);
/** Words that make a sentence of what they are in. A reminder may be one ("the oven is on"), and so may a note. */
const SPEAKS = list(`i i'm im i've ive i'll ill i'd me mine myself we we're we've we'll we'd us you you're youre you've you'll you'd yours that who who's whos whom whose which what what's whats when when's where where's how how's why
  is isn't isnt are aren't arent was wasn't wasnt were weren't be been being am has hasn't have haven't had hadn't do don't dont does doesn't doesnt did didn't didnt will won't wont would wouldn't can can't cant could couldn't
  should shouldn't shall might must gonna gotta wanna need needs want wants got gets says said told asked`);
/** Words that join, limit or turn round. In a name they are what was left of his sentence. */
const TURNS = list(`if because cause cuz since so but unless until till except instead then than though although or just only not no never without now again already still yet maybe probably actually really please also too either neither
  both anymore anyway else kinda sorta same other another rest everything everyone everybody anything anyone anybody nothing nobody something someone somebody somewhere all any every whoever whoevers whatever whichever whenever wherever`);
/** When it is, which is never what it is called. */
const WHENS = list(`today tonight tomorrow yesterday monday mondays tuesday tuesdays wednesday wednesdays thursday thursdays friday fridays saturday saturdays sunday sundays mon tue tues wed weds thu thur thurs fri sat sun am pm noon midnight
  week weeks weekday weekdays weekend weekends month months hour hours hr hrs minute minutes min mins ahead early late earlier later next last before after during by`);
/** The app's own words for what it keeps, which name nothing: "Reminder Lock the Shed". An alarm may be all it is. */
const APPS = /^(?:reminders?|alarms|calendar|to-?do|inbox)$/;
/** Where a name does not begin, and where it does not end: "Over at Barnhill", "Swim Signup To". */
const MID = list("at for with to of from and by in on over n or back"), OPEN = list("to for at of with and the a an my our your from by n or");
/** A stretch of time may be what a thing to do is about: "Plan the Week". */
const THE_WEEK = list("week weekend month day morning afternoon evening night");
/** What a thing to do may open with, whatever it is anywhere else: "Do the Laundry", "Have the Bats Checked". */
const MAY_OPEN = list("do have be need");
/** A number may stand after one of these ("Field 3", "Week 2", "Party of 6"), and before a thing it counts. */
const COUNTED = list("room rm court field grade game group team age unit route exit level phase part no number section cage lane hole chapter round class version highway gate door suite apt apartment step season period set quarter size channel station area zone bus flight platform table of for");
const NOT_COUNTED = list("at to on for in and from with until till now is are was were am pm the a an my our by or as of each off up out per");
const A_NUMBER = /^\$?\d[\d,]*(?:[.:/]\d+)?%?$/, AN_ORDINAL = /^\d+(?:st|nd|rd|th)$/, A_YEAR = /^20[2-9]\d$/;
const SAID_NUMBER = list("two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred");
/** What he pays or puts away may have its amount in it: "Pay the Ref 40". */
const A_SUM = /^(?:pay|repay|tip|loan|lend|venmo|zelle|send|give|deposit|transfer|refund|put|save|collect|get)\s/;
/** The whole of something is part of what there is to do: "Meet with All the Trainers", "Text Everyone". */
const ALL_OF = /^(?:all|every|everyone|everybody|everything)$/;
/** One trip with what is on it: "Buy Milk, Eggs and Bread". */
const A_TRIP = /^(?:buy|get|grab|pick up|bring|pack|order|return|drop off|print|wash|clean|load|unload)\s[^,]+(?:,\s[^,]+)+(?:,\s|\s)(?:and|&)\s[^,]+$/;

type Kind = "event" | "task" | "ring" | "note" | "goal" | "thing" | "who" | "place" | "money";
const LONGEST: Record<Kind, number> = { event: 7, task: 10, ring: 11, note: 14, goal: 9, thing: 8, who: 4, place: 5, money: 5 };
/** Words that look like a piece of a sentence and are how a thing is called. Each is put as the plain words that say as much. */
const WHOLE_WAYS: readonly [RegExp, string, readonly Kind[]][] = [
  [/\bthank\s+you\b/g, "thanks", ["task", "ring", "thing", "note"]],
  [/\brest\s+day\b/g, "break", ["event", "task", "ring"]],
  [/^\d+\s+(?:minute|hour)\s+timer$/, "timer", ["task", "ring"]],
  [/\b(my|your|our|the)\s+hours\b/g, "$1 timesheet", ["task", "ring"]],
  [/^(?:no|maybe|be)\s+(?=\S)/, "", ["event"]],
  [/^(?:don't|do\s+not)\s+forget\s+(?:to\s+|about\s+)?/, "remember ", ["task", "ring"]],
  // "Find out who fixes the scoreboard", "make sure the gate is locked": what follows is what it is about.
  [/\b(figure\s+out|find\s+out|ask\s+\S+(?:\s+and\s+\S+)?|check|see|decide|look\s+up|learn|confirm|remember)\s+(?:who|whose|what|which|where|when|how|why|whether|if|that)\b(?:\s+((?:\S+\s+){1,3}?)?(?:can|will|does|do|did|is|are|was|were|should|has|have|gets?|needs?|wants?|said|to)\b)?/g, "$1 $2", ["task", "ring"]],
  [/\bmake\s+sure\s+(?:that\s+)?(.+?)\s+(?:is|are|gets?|has|have|can|will)\b/g, "check $1", ["task", "ring"]],
  // "Finish the report and email it to Kim": it is the report.
  [/^((?:\S+\s+){2,}?(?:and|then)\s+[a-z]+\s+)(?:it|them|him|her)\b/, "$1stuff", ["task", "ring"]],
  [/^([a-z]+(?:\s+(?:up|out|off|down|in|back|on|over))?)\s+that\s+(?=[a-z])/, "$1 the ", ["task", "ring"]],
  [/\b(?:he|she|they)\s+owes?\s+(?:me|us)$/, "", ["task", "ring"]],
  // "Get 2 or 3 cones": how many, and he says himself that either will do.
  [/\b(\d+)\s+or\s+\d+\s+(?=[a-z])/g, "$1 ", ["task", "ring", "note", "thing"]],
  // "Call the dentist again", "Try Kim again": once more is what there is to do. "Buy cones again" is the one he had.
  [/^((?:call|text|e-?mail|message|phone|ring|try|ask|check|remind|contact|see|visit|meet|write|talk|speak)\s.*\S)\s+again$/, "$1", ["task", "ring"]],
  // "Kim needs the roster": what somebody wants of him is his to do.
  [/^([a-z'-]+(?:\s+[a-z'-]+)?)\s+(?:needs|wants)\s+(?=(?:the|a|an|his|her|their|my|our|some|more|new)\s)/, "$1 ", ["task", "ring"]],
  // By when, and before what: a list has no hour of its own, so it stands in the name.
  [new RegExp(`\\s(?:by|before|at)\\s+(?:noon|midnight|${CLOCK})$`), "", ["task", "ring"]],
  [/\s(?:before|after|during)\s+(?=\S)/, " ", ["task", "ring"]],
  // "Email Josh about this Friday", "text Kim re Friday night", "call Kim about that Monday's practice": a day it is about.
  [new RegExp(`\\b(for|about|re|regarding)\\s+(?:this|that|next|last)\\s+(?=(?:${DAY}|weekend|week|month|season)(?:'s)?\\b)`, "g"), "$1 ", ["task", "ring", "event", "note"]],
  [new RegExp(`\\b(for|about|re|regarding)\\s+((?:the\\s+)?(?:\\S+\\s+){0,2})(?:${DAY}|weekend|tonight|tomorrow|week|month|season)(?:\\s+(?:morning|afternoon|evening|night))?$`), "$1 $2day", ["task", "ring", "event"]],
];
/** A sentence, told to him later: "The Roster Is Due Monday", "I Owe Kim 40". */
const TOLD_LATER = /\b(?:is|are|was|were|has|have|said|says|got|gets|needs?|wants?|owes?|leaves|closes|opens|ends|starts|goes|comes|works)\b/;
const IS_WHERE = /^(?:at|in|on|with)\s/;

/** Why these words are not plainly the name of something. Null: they are. `text`: the line they came from. */
export function notAName(name: string, kind: Kind, his: His = { people: [] }, text = ""): string | null {
  let t = flat(name).replace(/[.!]+$/, "");
  const trip = (kind === "task" || kind === "ring") && A_TRIP.test(t);
  if (!t) return "no name";
  if (/[;:!?"()=+*#\\]|\s-\s|--|\.\s/.test(t.replace(/\b(?:dr|mr|mrs|ms|st|jr|sr|ft|mt|vs|ave|blvd)\.\s/g, "").replace(/\b\d{1,2}:\d\d\b/g, (at) => (kind === "ring" || kind === "note" ? "9" : at))) || (/,/.test(t) && !trip && !(kind === "place" && /^[^,]+,\s[^,]+$/.test(t)))) return "a stop in the name";
  const long = t.replace(/,/g, "").split(/\s+/).filter((w) => !/^(?:the|an?)$/.test(w)).length;
  if (long > (trip ? 12 : LONGEST[kind])) return "a long name";
  if ((kind === "event" || kind === "task") && /^(?:the|that|this|our)\s/.test(t)) {
    const own = wordsIn(t).slice(1).filter((w) => w.length > 2 && !WHENS.has(w)).map(stem);
    if (!his.names || his.names.some((n) => wordsIn(n).map(stem).some((w) => w.length > 2 && own.some((o) => alike(o, w))))) return "one he may have";
    if (kind === "task") t = t.replace(/^\S+\s+/, "").replace(/\s+(?:needs?|ends?|starts?)\b/, "");
  }
  // "I'll be at the gym": where he is going to be is what it is.
  if (kind === "event" && IS_WHERE.test(t) && long <= 4 && new RegExp(`\\b(?:i'm|i'll\\s+be|we're|we'll\\s+be|have\\s+to\\s+be|gotta\\s+be|got\\s+to\\s+be|i\\s+have|we\\s+have|i've\\s+got)\\s+(?:back\\s+)?${t.replace(/^with\s+/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) t = t.replace(/^\S+\s+/, "");
  if (kind === "task" || kind === "ring" || kind === "event" || kind === "thing" || kind === "note") for (const [re, to, kinds] of WHOLE_WAYS) if (kinds.includes(kind)) t = t.replace(re, to).trim();
  const words = t.replace(/,/g, "").split(/\s+/), will = new Set(his.people.flatMap((p) => flat(p).split(/\s+/)));
  if (MID.has(words[0]!) || OPEN.has(words.at(-1)!)) return "it starts or ends in the middle";
  const told = kind === "note" || (kind === "ring" && TOLD_LATER.test(t) && !/^(?:to|and|so|that)\b/.test(t));
  for (const [i, w] of words.entries()) {
    const next = words[i + 1], was = words[i - 1];
    if (THE_WEEK.has(w) && was === "the") continue;
    if (AN_ORDINAL.test(w) && !/^(?:grade|graders?|birthday|bday|anniversary|street|st|ave|avenue|floor|base|inning|annual|place)$/.test(next ?? "")) return `a day in the name: ${w}`;
    if (A_NUMBER.test(w) || SAID_NUMBER.has(w)) {
      const counts = kind !== "event" && kind !== "who" && !!next && !NOT_COUNTED.has(next) && !A_NUMBER.test(next) && (!WHENS.has(next) || /^(?:minute|hour)$/.test(next));
      // "Camp 2027", "Bench 315", "Ask Josh About the $40", "The Bus Leaves at 6": his own words for it, or money that is not being spent here.
      const his_ = told || kind === "goal" || (kind === "thing" && A_YEAR.test(w)) || (/^\$/.test(w) && kind !== "event" && kind !== "money" && kind !== "who" && kind !== "place") || (/^\d/.test(w) && A_SUM.test(t));
      if (!counts && !(was && COUNTED.has(was)) && !his_) return `a number in the name: ${w}`;
      continue;
    }
    if ((will.has(w) && !WHENS.has(w)) || ((kind === "task" || kind === "ring") && ALL_OF.test(w))) continue;
    if (told ? POINTS.has(w) || (TURNS.has(w) && !/^(?:no|not|all|now|never|every|any|another|other|both)$/.test(w)) : (POINTS.has(w) || SPEAKS.has(w) || TURNS.has(w) || WHENS.has(w) || APPS.test(w)) && !(i === 0 && (kind === "task" || kind === "ring") && MAY_OPEN.has(w))) return `said and not named: ${w}`;
  }
  return null;
}

// ---- IS ALL OF IT IN THERE ----

const HIS_OWN_LINE = /^(?:raw|said|from|id|at|startedAt|personId|contactId|noteId|taskId|copyId|phone|email|seed)$/;
const plain = (n: string): string => { const t = n.replace(/[$,%]/g, ""); return /^\d+(?:\.\d+)?$/.test(t) ? String(Number(t)) : t.replace(/^0+(?=\d)/, ""); };
const NUMBERS = /\d+(?:,\d{3})*(?:[.:/]\d+)?/g;
/** Every number a change or an answer holds, in every way he could have said it. */
function numbersIn(v: unknown, key = "", out: Set<string> = new Set()): Set<string> {
  const add = (n: number) => { if (Number.isFinite(n)) out.add(plain(String(Math.abs(n)))); };
  if (typeof v === "number") { add(v); add(v / 100); if (v % 30 === 0) add(v / 60); if (/^(?:start|end)Min$/.test(key) && v % 60 === 0) add((v / 60) % 12 || 12); }
  else if (typeof v === "string") {
    if (HIS_OWN_LINE.test(key)) return out;
    const left = v.replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (_m, y: string, m: string, d: string) => { add(+y); add(+y % 100); add(+m); add(+d); out.add(`${+m}/${+d}`); return " "; })
      .replace(/\b(\d{1,2}):(\d\d)\b/g, (_m, h: string, m: string) => { for (const x of [+h, +h % 12 || 12]) { out.add(`${x}:${m}`); out.add(`${x}${m}`); if (m === "00") add(x); } return " "; });
    for (const m of normalizeSpoken(left).matchAll(NUMBERS)) out.add(plain(m[0]));
  } else if (Array.isArray(v)) v.forEach((x) => numbersIn(x, key, out));
  else if (v && typeof v === "object") {
    const o = v as Record<string, unknown>, mins = (x: unknown) => (typeof x === "string" && /^\d\d:\d\d$/.test(x) ? +x.slice(0, 2) * 60 + +x.slice(3) : null), a = mins(o.start), b = mins(o.end);
    if (a !== null && b !== null) { const long = (b - a + 1440) % 1440; add(long); add(long / 60); }
    for (const [k, x] of Object.entries(o)) numbersIn(x, k, out);
  }
  return out;
}
/** A number he said that nothing holds: the 24th in "clinic sat 24th 10am", made for the 10th. */
function numberLeft(text: string, held: unknown): string | null {
  const has = numbersIn(held);
  // "The first of every month" is a day, and "in 20 minutes" is counted from now: it is there as the hour it comes to.
  const t = normalizeSpoken(text).replace(/\b(first|second|third)(?=\s+of\b)/g, (o) => ({ first: "1", second: "2", third: "3" })[o]!), soon = /"time":"\d\d:\d\d"/.test(JSON.stringify(held)) ? t.replace(/\bin\s+(?:(?:about|like)\s+)?(?:\d+|an?|half\s+an?|a\s+couple(?:\s+of)?)\s*(?:more\s+)?(?:minutes?|mins?|hours?|hrs?)\b/g, " ") : t;
  // The night the clocks go forward has no 2:30, and it is there as 3:30.
  const nights = [...JSON.stringify(held ?? null).matchAll(/\b20\d\d-\d\d-\d\d\b/g)].map((m) => m[0]), moved = (n: string) => { const m = /^(\d{1,2})(?::?(\d\d))?$/.exec(n), to = m && hourSkipped(nights, m[1]!, m[2] ?? "00"); return !!to && has.has(`${+to.slice(0, 2)}:${to.slice(3)}`); };
  for (const m of soon.matchAll(NUMBERS)) if (!has.has(plain(m[0])) && !moved(plain(m[0]))) return m[0];
  if (/\bhalf\s+(?:an\s+|a\s+)?hour\b/.test(soon) ? !has.has("30") : /\b(?:an|one)\s+hour\b/.test(soon) && !has.has("60") && !/\d\s+an\s+hour\b/.test(soon)) return "how long";
  return null;
}
const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], A_DAY = /\b(sun|mon|tue|wed|thu|fri|sat)(?:s|nes|rs|ur)?(?:days?)?\b/g, MONTHS = MONTH.slice(3, -1).split("|");
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, on = (day: string) => new Date(`${day}T12:00:00`);
const later = (day: string, by: number): string => { const d = on(day); d.setDate(d.getDate() + by); return iso(d); };
/** The days of the week and the dates in something, the ones written as words with them: "Kim's birthday is January 1". */
function daysOf(held: unknown, today: string): { dates: string[]; days: Set<number>; all: string } {
  const all = JSON.stringify(held ?? null, (k, v: unknown) => (HIS_OWN_LINE.test(k) ? undefined : v)), dates = [...all.matchAll(/\b\d{4}-\d\d-\d\d\b/g)].map((m) => m[0]);
  for (const m of all.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/gi)) {
    const month = MONTHS.findIndex((x) => x.startsWith(m[1]!.toLowerCase())) + 1, near = [-1, 0, 1].map((y) => `${+today.slice(0, 4) + y}-${String(month).padStart(2, "0")}-${m[2]!.padStart(2, "0")}`).sort((a, b) => Math.abs(+on(a) - +on(today)) - Math.abs(+on(b) - +on(today)))[0]!;
    dates.push(near);
  }
  const days = new Set(dates.map((d) => on(d).getDay()));
  for (const m of all.matchAll(/"(?:days|weekdays|on)":\[([\d,]*)\]/g)) m[1]!.split(",").filter(Boolean).forEach((d) => days.add(Number(d)));
  return { dates, days, all };
}
/** A day or a month he said that nothing holds. */
function dayLeft(text: string, held: unknown, kept: string, today: string): string | null {
  const { dates, days } = daysOf(held, today);
  for (const m of text.matchAll(A_DAY)) { const n = WEEK.findIndex((d) => d.startsWith(m[1]!)); if (!days.has(n) && !new RegExp(`\\b${m[1]}`).test(kept)) return m[0]; }
  if (/\btomorrow\b/.test(text) && !dates.includes(later(today, 1)) && !/\btomorrow\b/.test(kept)) return "tomorrow";
  if (/\b(?:today|tonight)\b/.test(text) && !dates.includes(today) && !/\b(?:today|tonight)\b/.test(kept)) return "today";
  for (const m of text.matchAll(new RegExp(`\\b${MONTH}\\b`, "g"))) {
    if (/^(?:may|march)$/.test(m[0]) && !new RegExp(`\\b(?:in|until|till|through|by|of|on|this|next|last|since|from|starting|early|late)\\s+${m[0]}\\b|\\b${m[0]}\\s+(?:the\\s+)?\\d|\\d(?:st|nd|rd|th)?\\s+(?:of\\s+)?${m[0]}\\b`).test(text)) continue;
    if (!dates.some((d) => +d.slice(5, 7) === MONTHS.indexOf(m[0]) + 1) && !new RegExp(`\\b${m[0].slice(0, 3)}`).test(kept)) return m[0];
  }
  return null;
}
/** What turns a meaning round, in what he asks to have done. `kept`: what is written down word for word, where it stands as he said it. */
const SAID_ROUND = list(`not isn't isnt aren't arent wasn't weren't don't dont doesn't doesnt didn't didnt won't wont wouldn't can't cant couldn't shouldn't haven't hasn't hadn't never no nobody nothing none without except but only just instead unless if or
  either neither maybe might probably same rest other others another else both anymore still yet until till starting second third half extra more less early late later earlier actually wait sorry scratch nevermind rather whoever whoevers whatever
  whichever whenever supposed first last again already whole`);
const ROUND_ASKED = list(`not isn't isnt aren't arent wasn't weren't don't dont doesn't doesnt didn't didnt won't wont wouldn't can't cant couldn't shouldn't haven't havent hasn't hasnt hadn't never no nobody nothing none without except but only just instead
  unless if or either neither maybe might same other others another else both still yet until till since before after between besides total average most least last usually normally already first second supposed more less than why
  altogether combined compared versus vs`);
const turned = (text: string, words: ReadonlySet<string>, kept: string): string | null => { const has = new Set(wordsIn(kept)); return wordsIn(text.replace(NO_MATTER, " ").replace(/\bhalf\s+(?:an?\s+)?(?:hour|hr|day|dozen)\b|\b(?:hours?|hrs?)\s+and\s+a\s+half\b/g, " ")).find((w) => words.has(w) && !has.has(w)) ?? null; };

// ---- WHAT IS THERE IN ANOTHER FORM ----

const LENGTH = "(?:half(?:\\s+an?)?|an?|one|\\d+(?:\\.\\d+)?|a\\s+couple(?:\\s+of)?)\\s*(?:and\\s+a\\s+half\\s+)?(?:more\\s+|extra\\s+)?(?:hours?|hrs?|minutes?|mins?)";
const mins = (at: unknown): number | null => (typeof at === "string" && /^\d\d:\d\d$/.test(at) ? +at.slice(0, 2) * 60 + +at.slice(3) : null);
/** How many minutes a change of his moves something by, and how long it makes it. */
function shifts(c: ProposalContent, at: (id: string) => unknown): number[] {
  const by = (a: unknown, b: unknown): number[] => { const x = mins(a), y = mins(b); return x === null || y === null ? [] : [Math.abs(y - x)]; };
  if (c.kind === "move_event") return by(c.was.start, c.to.start);
  if (c.kind !== "edit") return [];
  const was = at(c.items[0]?.id ?? "") as { start?: string; end?: string; reminder?: { time?: string } } | undefined;
  // One with no end of its own is an hour long, as it is wherever it is made longer.
  const start = mins(was?.start), end = was?.end ?? (start === null ? undefined : `${String(Math.floor((start + 60) / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`);
  return c.set.act === "length" ? [...by(end, c.set.end), ...by(was?.start, c.set.end)] : c.set.act === "remind" ? by(was?.reminder?.time, c.set.time) : [];
}
const minutesSaid = (s: string): number => { const n = /\bhalf\b/.test(s) ? 0.5 : Number(/\d+(?:\.\d+)?/.exec(s)?.[0] ?? (/couple/.test(s) ? 2 : 1)); return n * (/\bh(?:ou)?rs?\b/.test(s) ? 60 : 1); };

/** WHAT HE SAID THAT IS THERE AS WHAT IT COMES TO. "Until June" is an end, "every other" is every two weeks, "for 6 weeks" is a last day, "back an hour" is an hour
 *  later, "not 5, 6" is a six, and "don't call the plumber" is the plumber off his list. Each goes only where the change does hold it. */
function inAnotherForm(line: string, jobs: readonly ProposalContent[], his: His, today: string): string {
  const at = his.at ?? (() => undefined), is = (...kinds: ProposalContent["kind"][]) => jobs.some((c) => kinds.includes(c.kind)), acts = new Set(jobs.flatMap((c) => (c.kind === "edit" ? [c.set.act as string] : [])));
  // What it comes to, without what it was: "at 5 instead of 4" is right when no four is left in it.
  const comes = jobs.map((c) => (c.kind === "move_event" ? c.to : c.kind === "cancel_events" ? { days: (c as { days?: unknown }).days } : c)), now = numbersIn(comes), { dates, days, all } = daysOf(comes, today), again = /"(?:recurrence|repeat|again|nth|interval)":/.test(all);
  const change = is("move_event", "edit", "correct", "cancel_events", "delete_tasks", "delete_record", "remember", "capture_decision", "set_budget", "amend_set"), gone = is("delete_tasks", "cancel_events", "delete_record"), ends = /"(?:until|end)":/.test(all) || acts.has("until") || acts.has("due") || acts.has("remind") || /"due":"/.test(all) || /\bends at \d/i.test(all) || gone;
  let t = line;
  const off = (re: RegExp, when: boolean | ((...m: string[]) => boolean) = true, to = " ") => { if (when) t = t.replace(re, (...m: string[]) => (when === true || (when as (...m: string[]) => boolean)(...m) ? to.replace(/\$1/g, m[1] ?? "") : m[0]!)).trimStart(); };
  // How he comes to it, and what goes for nothing on the way.
  off(/^(?:(?:actually|on\s+second\s+thought|yes|yeah|yep|ok|okay|so|well|hmm|oh)[,.\s]+)+/);
  off(/^(?:(?:no(?!\s+(?:more|later)\b)|nah|nope|wait|sorry|hold\s+on|actually|but)[,.\s]+)+/, change);
  off(/\b(it's|its|that's|that|was|is|are|to)\s+actually\b/g, true, "$1"); off(/\b(?:i|we)\s+still\s+(?=(?:need|have|gotta|got|owe|want)\b)|^still\s+(?=(?:need|have|gotta|got\s+to|owe)\b)/g);
  off(/\bjust\s+(?!(?:this|that|the|those|these|one|today|tonight|tomorrow|for|until|till|on|in|weekdays?|weekends?|me|us|him|her)\b)(?!(?:mon|tues|wednes|thurs|fri|satur|sun)day)/g);
  off(/\bno\s+later\s+than\b/g, true, "by"); off(/\bdon't\s+(?:lose|bother(?:\s+me)?\s+about)\s+(?:it|that|this|them)\b/g); off(/\b(?:until|till)\s+(?:it's|its|that's|they're|i'm)\s+(?:done|finished|over|sent|in)\b/g);
  off(/\b(?:late|early|later|earlier)\b/g, !is("move_event", "edit")); off(/\bwhat\s+if\b/g, jobs.every((c) => c.kind === "save" && c.plan.every((p) => p.kind === "note"))); off(/\blast\s+night\b/g, is("log_metric")); off(/\bstarting\s+(?:today|now|this\s+month)\b/g, is("add_sub")); off(/\bcan\s+wait\b/g, acts.has("due") || acts.has("remind"));
  // How often, from when and until when.
  off(/\b(?:until|till|through)\s+.*$/g, gone);
  off(/\bevery\s+other\b/g, /"interval":2|"n":(?:2|14)\b/.test(all), "every"); off(/\b(?:first|second|third|fourth|last|1st|2nd|3rd|4th)\s+(?=(?:mon|tues|wednes|thurs|fri|satur|sun)day\b)/g, /"nth":\[/.test(all));
  // "The first Tuesday of February", said once: the day it comes to is that one.
  off(new RegExp(`\\b(first|second|third|fourth|last|1st|2nd|3rd|4th)\\s+(?=(${DAY})\\s+(?:of|in)\\b)`, "g"), (_m, n, d) => dates.some((x) => WEEK[on(x).getDay()]!.startsWith(d!.slice(0, 3)) && (/^l/.test(n!) ? +later(x, 7).slice(5, 7) !== +x.slice(5, 7) : Math.ceil(+x.slice(8) / 7) === ({ f: /^fo/.test(n!) ? 4 : 1, s: 2, t: 3 }[n![0]!] ?? +n![0]!))));
  off(/\b(?:first|1st)\s+(?:day\s+)?of\s+(?:every|each|the)\s+month\b/g, dates.some((d) => d.endsWith("-01"))); off(/\bfirst\s+week\s+of\b/g, dates.some((d) => d.endsWith("-01") || +d.slice(8) <= 7));
  off(new RegExp(`\\b(?:starting|beginning)\\s+(?=(?:on\\s+|in\\s+|the\\s+)?(?:today|tonight|tomorrow|next|this|${DAY}|${MONTH}|\\d))`, "g"), dates.length > 0);
  off(new RegExp(`\\bonly\\s+(?=(?:until|till|on|for|through)\\b)|\\b(weekdays|weekends)\\s+only\\b`, "g"), acts.has("repeat") || acts.has("until") || ends, "$1"); off(/\bonly\b/g, acts.has("length")); off(/\b(?:this|next)\s+week\s+only\b/g, dates.length > 0 && !again); off(/\bjust\s+(?:this|the)\s+(?:once|one\s+time)\b/g, gone && !again);
  off(new RegExp(`\\b(?:until|till|til|through|thru)\\s+(?=(?:the\\s+)?(?:end\\s+of|${DAY}|${MONTH}|\\d|next|tomorrow|tonight|then|noon|midnight))`, "g"), ends);
  off(/\bfor\s+(?:(?:about|like|the\s+next)\s+)?(?:\d+|an?|a\s+couple(?:\s+of)?|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:weeks?|months?|days?|nights?|years?)\b/g, /"until":"/.test(all) || acts.has("until"));
  off(/\bin\s+(\d+|an?|a\s+couple(?:\s+of)?)\s+(days?|weeks?)\b/g, (_m, n, unit) => dates.includes(later(today, (/^\d/.test(n!) ? +n! : /couple/.test(n!) ? 2 : 1) * (/^w/.test(unit!) ? 7 : 1))));
  off(/\b(?:the\s+)?rest\s+of\s+(?:the|this)\s+(?:week|month|year|season|day)\b/g, is("cancel_events"));
  // "The day after tomorrow" and "a week from today" are one day each, and neither of them is tomorrow or today.
  off(/\b(?:the\s+)?day\s+after\s+tomorrow\b/g, dates.includes(later(today, 2)));
  off(/\b(an?|one|two|three|four|\d+)\s+weeks?\s+from\s+(today|tonight|tomorrow)\b/g, (_m, n, d) => dates.includes(later(today, ({ two: 2, three: 3, four: 4 }[n!] ?? (/^\d/.test(n!) ? +n! : 1)) * 7 + (d === "tomorrow" ? 1 : 0))));
  // How far before, and how far on.
  off(new RegExp(`\\b${LENGTH}\\s+(?:before(?:hand)?|after|ahead|early|earlier|prior)\\b`, "g"), /"time":"\d\d:\d\d"/.test(all) || acts.has("alert"));
  const by = jobs.flatMap((c) => shifts(c, at));
  if (by.length) { off(new RegExp(`\\b(?:(?:back|up|ahead|forward|over|out|by|an\\s+extra)\\s+)*${LENGTH}(?:\\s+(?:later|earlier|back|longer|shorter|extra|more|less))?\\b`, "g"), (m) => by.includes(minutesSaid(m!))); off(/\b(?:earlier|later|longer|shorter|extra)\b/g); }
  // What it is not, what it was and what he took back: right when that is nowhere in what it comes to.
  const nowhere = (x: string) => { const d = WEEK.findIndex((w) => new RegExp(`^${w}s?$`).test(x)); return d >= 0 ? !days.has(d) : x === "tomorrow" ? !dates.includes(later(today, 1)) : /^(?:today|tonight)$/.test(x) ? !dates.includes(today) : /^\d/.test(x) ? !now.has(plain(x.replace(/\s*[ap]\.?m\b\.?$/, ""))) : true; };
  off(new RegExp(`,?\\s*\\b(?:and\\s+)?(?:not|instead\\s+of|rather\\s+than)\\s+(?:at\\s+|on\\s+|the\\s+)?(${CLOCK}|${DAY}|today|tomorrow|tonight|noon|midnight)(?![\\w:])`, "g"), (_m, x) => nowhere(x!)); off(new RegExp(`\\bfrom\\s+(${CLOCK}|${DAY})(?=\\s+to\\b)`, "g"), (_m, x) => is("move_event", "edit") && nowhere(x!));
  off(/(\$?\d[\d:.]*)[,\s]+(?:no|nah|wait|no[,\s]+wait|sorry|i\s+mean|make\s+that)[,\s]+(?=\$?\d)/g, (_m, x) => nowhere(x!.replace("$", ""))); off(/\binstead\b(?!\s+of\b)/g, is("move_event", "edit", "correct", "draft_message"));
  // "I didn't finish it", "the report isn't done yet", "I never meant to delete it": what is open again, or back, is exactly what is not.
  off(/\b(?:(?:did|do|have|has|is|are|was)(?:n't|\s+not)|not|never)\b|\b(?:yet|again|already|still|actually)\b/g, jobs.every((c) => c.kind === "restore" || (c.kind === "edit" && c.set.act === "reopen")));
  // "It doesn't have a due date", and now it has none.
  off(/\b(?:doesn't|don't|does\s+not|do\s+not)\s+(?=(?:have|need|get)\s+(?:a|any)\b)/g, jobs.some((c) => c.kind === "edit" && c.set.act === "due" && !c.set.due));
  // Off his list or his calendar, done with, or given up on.
  off(/^(?:don't|do\s+not|no\s+need\s+to|never\s?mind|scratch(?!\s+that\b))[,\s]+/g, gone);
  // "Not next Tuesday though", "except weekends", said of one that comes back: the days that are gone are the ones he says.
  off(/^(?:but\s+)?(?:not|except(?:\s+for)?|minus|besides|excluding)\s+/g, gone || acts.has("repeat") || acts.has("skip")); off(/\bstarting\s+over\b/g, gone); off(/\b(?:already|whole|all\s+of|anymore)\b/g, gone || acts.has("done")); off(/\bdon't\s+cancel\b/g, !gone);
  off(/\b(?:can't|cannot|won't|couldn't)\s+(?:make|be|do|come)\b/g, is("move_event", "cancel_events")); off(/\bdoesn't\s+(?:repeat|happen|meet|go)\b(?:.*\banymore\b)?|\bno(?:\s+more)?\b|\b(?:drop|except|minus|besides|excluding)(?:\s+for)?\b/g, acts.has("repeat") || acts.has("skip"));
  // "No more Wednesdays": the day that is gone is one it had.
  if (acts.has("repeat") || acts.has("alert") || acts.has("place") || acts.has("length") || acts.has("rename")) off(new RegExp(`\\b${DAY}\\b`, "g"), (m) => { const was = daysOf(jobs.flatMap((c) => (c.kind === "edit" ? c.items.map((x) => at(x.id)) : [])), today); return was.days.has(WEEK.findIndex((d) => m!.startsWith(d))); });
  // Which ones, of a list he was just shown.
  const many = howMany(jobs), which = is("edit", "delete_tasks", "cancel_events", "delete_record", "move_event"), COUNT: Record<string, number> = { one: 1, item: 1, thing: 1, task: 1, reminder: 1, two: 2, couple: 2, three: 3, four: 4, five: 5 };
  off(/\b(?:the\s+)?(?:first|second|third|fourth|fifth|last|top|next|1st|2nd|3rd)\s+(one|item|thing|task|reminder|two|couple|three|four|five|\d)\b/g, (_m, n) => which && (COUNT[n!] ?? +n!) === many);
  // "Number 2", "numbers 1 and 4": places in it, and as many things changed.
  off(PLACES, (m) => which && m!.match(/\d+/g)!.length === many);
  // "Put both under Work", "move both of them to Tuesday": two of them, and two things changed.
  off(/\bboth(?:\s+of\s+(?:them|those|these))?\b/g, which && many === 2);
  off(/\b(?:the|my)\s+last\s+(?=\S)/g, acts.has("until"), "the "); off(/\bsame\s+time\b/g, jobs.some((c) => (c.kind === "move_event" && c.was.start === c.to.start) || (c.kind === "edit" && c.set.act === "remind" && (at(c.items[0]?.id ?? "") as { reminder?: { time?: string } } | undefined)?.reminder?.time === c.set.time))); off(/\bsame\s+(?:place|spot)\b/g, is("move_event"));
  // There is none, so he gets some.
  off(/\b(?:there's|there\s+is|we've\s+got|i've\s+got|we\s+have|i\s+have|got)\s+no\b|\bdon't\s+have\s+any\b|\bno\s+more\b/g, jobs.some((c) => c.kind === "save" && c.plan.some((p) => p.kind === "task" && /^(?:get|buy)\b/i.test(p.title))));
  // What a message asks, and how it is to be said.
  off(/\b(?:if|whether)\b|\bbut\s+(?=(?:say|tell|make|add)\b)/g, is("draft_message")); off(/\b(?:add|raise|cut|lower|drop|up|bump|reduce|increase|put)\b.*\$?\d[\d,.]*/g, is("set_budget"));
  return t;
}

// ---- EACH KIND OF THING ----

/** Something to know: a whole sentence about somebody or something it names. */
function notAFact(s: string, longest = 14): string | null {
  const t = flat(s).replace(/[.!]+$/, "").replace(/\b(sun|mon|tue|wed|thu|fri|sat),\s+(?=[a-z]{3}\s+\d)/g, "$1 "), words = t.split(/\s+/);
  if (words.length > longest) return "more than one thing to know";
  if (/[,;?]|\.\s/.test(t)) return "a stop in it";
  if (/^(?:never\s?mind|forget|scratch|wait|hold\s+on|but|so|because|cause|if|sorry|ok|okay|oh|please)\b/.test(t)) return "it is no fact";
  if (/\b(?:fix|change|update|correct|delete|remove|save|write|put|add)\s+(?:the|my|that|this)\s+(?:notes?|one|list|tasks?|reminders?|event|fact)\b/.test(t)) return "it is something to do";
  const at = words.find((w, i) => (w === "this" ? !/^(?:spring|summer|fall|autumn|winter|week|month|year|season|weekend|semester)$/.test(words[i + 1] ?? "") : w === "one" ? /^(?:the|that|this|which)$/.test(words[i - 1] ?? "") : /^(?:it|it's|its|that|that's|these|those|they|they're|them|he|he's|him|she|she's|you|your|so|but|because|cause|if|sorry|please)$/.test(w)));
  return at ? `it points or talks: ${at}` : null;
}
/** A message, as it would reach them. Who it is to may be nobody he has a number for: "Tell the Team". */
function notAMessage(c: Extract<ProposalContent, { kind: "draft_message" }>): string | null {
  const t = flat(c.body), to = flat(c.name);
  if (!c.personId && (/'s\b/.test(to) || to.split(/\s+/).length > 3 || to.split(/\s+/).some((w) => POINTS.has(w) || TURNS.has(w) && !/^every(?:one|body)$/.test(w) || SPEAKS.has(w) || WHENS.has(w)))) return "nobody he has";
  // The app wrote it itself, from the change it has just made.
  if (c.about) return null;
  if (/^(?:(?:by|if|that|about|to|and|or|of|for|with|from|him|her|them|tell|ask|let|say|saying|asking|whether|because|cause|so|but|text|email|dm)\b|(?:is|are|was|were|has|have)\s+(?:gotta|gonna|got|going|not|no|just|\w+ing|\w+ed)\b)/.test(t)) return "it starts in the middle";
  const at = wordsIn(t).find((w) => /^(?:he|he's|he'll|he'd|him|his|she|she's|she'll|she'd|her|they|they're|they'll|them|their)$/.test(w)) ?? /\b(?:text|email|message|tell|ask)\s+(?=(?:him|her|them)\b)/.exec(t)?.[0];
  if (at) return `said about somebody: ${at}`;
  if (/\b(?:keep|make)\s+it\s+(?:short|brief|nice|friendly|polite|quick|simple|professional|casual|light|warm|firm)\b|\bbe\s+(?:nice|polite|brief|quick|firm)\b/.test(t)) return "how it was to be said";
  return t.split(/[.!?]+\s+/).length > 2 || t.split(/\s+/).length > 22 ? "a long one" : null;
}
const named = (c: ProposalContent, his: His, text: string): string | null => {
  const is = (name: string, kind: Kind) => notAName(name, kind, his, text);
  switch (c.kind) {
    case "save": return c.plan.map((p) => p.result?.expense ? is(p.result.expense.merchant, "money") : p.kind === "event" ? is(p.title, "event") ?? (p.result?.place ? is(p.result.place, "place") : null)
      : p.kind === "task" ? is(p.title, p.result?.reminder ? "ring" : "task") : p.kind === "note" ? is(p.title.replace(/[,:]/g, ""), "note") : p.kind === "fact" ? notAFact(p.title) : null).find(Boolean) ?? null;
    case "create_task": return is(c.text, "task");
    case "capture_decision": return notAFact(c.decision, 18);
    case "remember": return notAFact(c.text);
    case "track": return is(c.title, "thing") ?? (c.personId ? null : is(c.who || "", "who"));
    case "add_to_note": return (c.make ? is(c.title, "thing") : null) ?? c.lines.map((l) => is(l.replace(/,/g, ""), "task")).find(Boolean) ?? null;
    case "edit": return c.set.act === "steps" ? c.set.add.map((l) => is(l, "task")).find(Boolean) ?? null : c.set.act === "place" ? is(c.set.to, "place") : c.set.act === "rename" ? (/^(?:say|read|be|is|as|to)\s/.test(flat(c.set.to)) ? "how it was to be said" : is(c.set.to.replace(/\b20[2-9]\d\b/, ""), "task")) : null;
    case "correct": return c.fix.kind === "retitle" ? is(c.fix.title, "task") : null;
    case "create_record": return is(c.title, "goal");
    case "add_sub": return is(c.name, "thing");
    case "draft_message": return notAMessage(c);
    default: return null;
  }
};
/** He said it was for his list, or for the shop, anywhere in what he said. */
const FOR_HIS_LIST = /\b(?:add|need|needs|put|list|tasks?|to-?dos?|get|buy|buying|grab|pick\s+up|due|by|out\s+of|low\s+on|remind|bring|order|gotta|have\s+to|don't\s+have\s+any|there's\s+no)\b/;
/** What he would be asking for: "Hangar Door Code". */
const LOOKED_UP = /\b(?:codes?|numbers?|address|passwords?|passcode|pin|names?|price|cost|score|phone|e-?mail|birthday|hours|schedule|balance|total|size|status|weather|directions|combo|combination|deadline)$/;
const NEWS = /^\S+(?:\s+\S+)?\s+(?:\w{3,}ed|paid|sent|came|got|gave|said|told|left|took|made|won|lost|did|went|is|was|are|were|has|had|broke|fell|quit|called)\b/, ALLERGIC = /'s\s+(?:\w+ing|\w+ed|allergic|out|in|off|on|back|sick|hurt|done|here|there|late|gone|free)\b/;
/** Told to do it, whatever the verb: "tip the driver", "weed the garden". */
const AN_ORDER = /^\S+(?:\s+\S+)?\s+(?:needs|wants)\s|^(?!(?:the|my|our|his|her|a|an|at|in|on|for|with|from|to|of|and|all|both)\b)[a-z]+\s+(?:the|my|our|his|her|a|an|some|those|these|all)\s|^(?:venmo|zelle|paypal|cashapp|leave|feed|weed|tip|dispute|trim|walk)\s/;
/** "Boyle Paid the Deposit", "Hangar Door Code": it opens with nothing he does, he never said it was for his list, and it has no day. It may be news, or
 *  something he wants to know. "Milk" is milk. */
function nothingToDo(c: ProposalContent, said: string, his: His): boolean {
  const somebody = new Set(his.people.flatMap((p) => flat(p).split(/\s+/)));
  const is = (title: string, dated: boolean) => { const t = flat(title), w = t.split(/\s+/); return !dated && !TO_DO.test(t) && !AN_ORDER.test(t) && !orderByShape(t) && !FOR_HIS_LIST.test(said) && (NEWS.test(t) || ALLERGIC.test(t) || LOOKED_UP.test(t) || w.length > 3 || (w.length === 1 && (somebody.has(w[0]!) || his.names?.some((n) => flat(n).split(/\s+/).includes(w[0]!)) === true))); };
  return c.kind === "create_task" ? is(c.text, !!c.due) : c.kind === "save" && c.plan.some((p) => p.kind === "task" && !p.result?.expense && is(p.title, !!(p.result?.date || p.result?.reminder)));
}
/** What is kept in his own words, or says itself back to him whole: what is in it is not lost. */
const WORD_FOR_WORD = new Set(["remember", "capture_decision", "draft_message", "add_to_note", "revoke_decision"]);
/** The records of his a change is made to. */
export const idsOf = (c: ProposalContent): string[] => (c.kind === "edit" ? c.items.map((x) => x.id) : c.kind === "move_event" ? [c.id] : c.kind === "cancel_events" ? c.events.map((e) => e.id) : c.kind === "delete_tasks" ? c.tasks.map((x) => x.id) : c.kind === "delete_record" ? [c.id] : []);

/** Is all of a change plainly what he said? Null: it is. Otherwise what is not. */
function doing(r: Extract<Read, { kind: "do" }>, text: string, said: string, his: His, today: string): string | null {
  const jobs = r.jobs.map((j) => j.content), bad = jobs.map((c) => named(c, his, text)).find(Boolean);
  if (bad) return bad;
  if (jobs.some((c) => nothingToDo(c, said, his))) return "nothing in it is to do";
  if (r.whole) return null;
  const notes = jobs.every((c) => c.kind === "save" && c.plan.every((p) => p.kind === "note" || p.kind === "fact" || p.kind === "person")), kept = flat(jobs.every((c) => WORD_FOR_WORD.has(c.kind)) || notes ? `${says(r)} ${JSON.stringify(jobs)}` : says(r));
  if (notes && !hisOwnWords(text) && !jobs.some((c) => c.kind === "save" && c.plan.some((p) => p.kind === "person")) && !/\b(?:notes?|write|jot|log|save|keep|remember|ideas?|down|said|thoughts?|thinking|what\s+if|hold\s+on\s*to|hang\s+on\s*to)\b/.test(text)) return "a note he never asked for";
  // What it is made to stands with it: "the five o'clock lesson" is one at five.
  const all = [jobs, r.refs?.map((x) => x.when), jobs.flatMap(idsOf).map((id) => his.at?.(id))], left = inAnotherForm(text, jobs, his, today);
  const n = numberLeft(left, all), d = dayLeft(left, all, kept, today), w = turned(left, SAID_ROUND, kept);
  if (/"recurrence":/.test(JSON.stringify(jobs)) && /\bfor\s+(?:\d+|an?|a\s+couple(?:\s+of)?|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:weeks?|months?)\b/.test(left)) return "how long it goes on";
  return n ? `a number left: ${n}` : d ? `a day left: ${d}` : w ? `let go of: ${w}` : null;
}
/** The app's own words in what it asks, around what is his. */
const ASKS_OF = /^(?:how\s+much\s+(?:is|was|were|did|are)|what\s+time\s+is|when\s+is|who\s+is|what\s+day\s+is|what\s+was|what's\s+(?:at|on)|waiting\s+on|move|reschedule|what\s+are\s+the\s+steps\s+for|what\s+goes\s+on)\s+|(?:\s+(?:to\s+when|for\s+what|pay\s+back|who|what))?\?$/g;
const ONLY_THE_APPS = /^(?:what\s+day|what\s+time|when\s+to|until\s+when|which\s+one|which\s+day\s+should\s+i\s+clear|who\s+should\s+hear\s+about\s+it|when\s+should\s+it\s+ring|who\s+owes\s+you|who\s+do\s+you\s+owe|what\s+should\s+(?:it|the\s+task|the\s+note)\s+say|what\s+should\s+i\s+remember|what's\s+done|remind\s+you\s+of\s+what|put\s+what\s+on\s+your\s+(?:list|calendar)|at\s+what\s+other\s+time|from\s+when\s+to\s+when|(?:pay|text|email|call)\s+who|the\s+(?:night|day|morning)\s+before\s+what)\?$/;
/** "Delete the banquet", and there is none: he is told so, there and then. */
const A_PLAIN_DELETE = /^(?:please\s+)?(?:delete|remove|cancel|erase|get\s+rid\s+of)\s+(?:the\s+|my\s+)?(?!(?:it|that|this|them|those|these|one|last|first|second|other|whole|all|every)\b)[\w'-]+(?:\s+(?!and\b)[\w'-]+)?$/;
/** Which of his it is, or what time: is that what he left out? */
function asking(r: Extract<Read, { kind: "choose" | "question" }>, text: string, his: His, today: string): string | null {
  const title = flat(r.title);
  if (r.kind === "question") {
    if (ONLY_THE_APPS.test(title)) return null;
    const of = title.replace(ASKS_OF, "").trim();
    return title.split(/\s+/).length > 12 ? "a long name" : of.split(/\s+/).every((w) => WHENS.has(w) || /^\d[\d:]*$/.test(w) || /^(?:at|on|the)$/.test(w)) ? null : notAName(of, "thing", his, text);
  }
  // Words that are no words: nobody could read those.
  if (r.title === "What Did You Mean?") return r.lines?.some((l) => /look like a task or a note/i.test(l) || (/can.t find/i.test(l) && A_PLAIN_DELETE.test(text))) ? null : "it could not be read";
  if (/^which\b/.test(title)) {
    const said = wordsIn(text).map(stem);
    if (/^which\s+(?:days|day|part)\b/.test(title)) return null;
    // Nothing was said before it, so nobody could tell which one he means.
    if (his.first && /\b(?:it|that|this|them|those|these|one|ones|two)\b|\b(?:make|do|come|be\s+there)\b|\b(?:first|last|top|1st)\s+\d\b/.test(text)) return null;
    if (r.options.length > 1 && /\b(?:my|the|an?|that)\s+(?:alarms?|reminders?|events?|tasks?|appointments?|meetings?)\b/.test(text)) return null;
    return r.options.length < 2 || !r.options.every((o) => wordsIn(o.label).some((w) => w.length > 1 && said.some((s) => alike(s, stem(w))))) ? "none of these is what he said" : /\b(?:first|second|third|last|other|next|latest|1st|2nd|3rd)\b/.test(text) && !/\blast\s+(?:night|week|month|time|year)\b/.test(text) ? "he said which" : null;
  }
  if (/^what (?:time|day)\b/.test(title)) {
    const [name = ""] = (r.lines?.[0] ?? "").split(" \u00b7 "), acts = r.options.map((o) => (o.act ? actOf(o.act) : null)), rest = text.replace(new RegExp(`\\b${flat(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`), " ");
    return notAName(name, "event", his, text) ?? (numberLeft(rest, [r.lines, acts]) ? "he said a number" : /\b(?:hours?|minutes?|mins?|morning|afternoon|evening|night|noon|midnight|before|after|same|right)\b/.test(rest) ? "he said when" : dayLeft(rest, [r.lines, acts], flat((r.lines ?? []).join(" ")), today));
  }
  return null;
}
/** Does an answer cover what he asked? */
function answering(r: Extract<Read, { kind: "answer" }>, text: string, told: string, first: boolean, today: string): string | null {
  const answer = flat(r.text);
  // He has said it before, and it was not found: whoever reads the whole conversation may. With nothing said before there is nothing to find, unless what he says
  // is that it came out wrong.
  if (toldAlready(text)) return !r.talk && /^i can.t find (?:it|that)\b/.test(answer) && (!first || /\b(?:wrong|listen(?:ing)?)\b/.test(told)) ? "he told it already" : null;
  if (r.talk || r.worked) return null;
  // There is none of it at all, whatever else he said about it.
  if (/^no\s+purchases\s+in\s+your\s+finances\s+yet\b/.test(answer)) return null;
  if (/^(?:please\s+)?remind\s+me\b(?!\s+(?:what|who|whose|when|where|why|how|which)\b)/.test(text) && !/remind/.test(answer)) return "he wanted to be reminded";
  // "I can't find Practice Call": two words of his that are no name of anything.
  const named = [...text.matchAll(A_DAY)].map((m) => m[1]!);
  // Two days asked about, and only one of them in the answer.
  if (new Set(named).size > 1 && !/\bor\b/.test(text)) {
    const close = (d: string) => (/\btoday\b/.test(answer) && WEEK[new Date(`${today}T12:00:00`).getDay()]!.startsWith(d.slice(0, 3))), out = named.find((d) => !new RegExp(`\\b${d.slice(0, 3)}`).test(answer) && !close(d));
    if (out) return `a day left: ${out}`;
  }
  const topic = lookedFor(r.text);
  if (topic) { const said = wordsIn(text).map(stem); if (wrongTopic(r.text, text) || wordsIn(topic).some((w) => POINTS.has(w) || SPEAKS.has(w) || TURNS.has(w) || !said.some((s) => alike(s, stem(w))))) return "it looked for what nothing is called"; }
  if (/\bfrom\s+your\s+finances\b/.test(answer) && /\bwhen\b/.test(text) && !/\b(?:paid|pay|spent|spend|bought|buy|bill|due|charged?)\b/.test(text)) return "he asked when";
  if (/\bfrom\s+your\s+finances\b/.test(answer) && /\b(?:i|we)\s+charge\b|\bmy\s+rates?\b/.test(text)) return "he asked what he charges";
  if (/\b(?:money|spend(?:ing)?|spent|costs?|paid|owes?|charged?)\b/.test(told) && /\bnothing\s+scheduled\b|\u00b7\s+\d+\s+events?\b/.test(answer)) return "he asked about money";
  if (/^\d+\s+handled\b/.test(answer) && /\b(?:still|waiting|haven't|hasn't|havent|hasnt)\b/.test(text)) return "he asked who has not";
  let asked = text;
  const off = (re: RegExp, when = true) => { if (when) asked = asked.replace(re, " "); };
  // "Who still owes me money", "when did Dom last write": what is open is still open, and the newest is the last one.
  off(/\bstill\s+(?=(?:owes?|waiting|need|needs|open|left|due|to\s+do|on\s+my\s+(?:list|plate))\b)|\bstill\s+(?=(?:on|happening|good|a\s+go|going)\b)/g);
  // "What's on between Sunday and Monday", and both of them are in it.
  off(/\bbetween\b/g, named.length > 1);
  // "I haven't called the plumber yet", and he is told it is still on his list.
  off(/\b(?:(?:did|do|have|has|is|are|was)(?:n't|nt|\s+not)|never|not|yet|still)\b/g, /\b(?:is|are)\s+still\s+on\s+your\s+list\b/.test(answer));
  asked = asked.replace(/^(?:(?:so|and|hey|ok|okay)[,\s]+)*when\b.*$/, (q) => q.replace(/\blast\b/g, " "));
  // How far off something is, what is left of a day, and what comes first: said in the answer in its own way.
  off(/\b(?:till|until|before)\b/g, /\bin\s+\d+\s*(?:hr|min|days?|weeks?)\b|\bthat\s+out\s+yet\b/.test(answer) && /\b(?:how\s+long|time|how\s+many|left)\b/.test(text)); off(/\belse\b|\bbefore\s+i\s+call\s+it\s+a\s+(?:day|night)\b|\b(?:or\s+)?am\s+i\s+done\b/g, /\brest\s+of\b/.test(answer));
  off(/\bfirst\b|\bif\s+i\s+can\s+only\s+do\s+(?:one|1)\s+thing\b/g, /\b(?:first|starts?|next|then|nothing)\b/.test(answer)); off(/\bmost\s+(?:important|urgent)\b/g); off(/\b(?:am|are|is|was|were)\s+(?:i|we)\s+supposed\s+to\b/g);
  off(/\b(?:the\s+)?(?:day|night|week|month)\s+(?:before|after)\b/g, /\b(?:sun|mon|tues|wednes|thurs|fri|satur)day,/.test(answer)); off(new RegExp(`\\blast\\s+(?:night|week|month|year|time|${DAY})\\b`, "g"), new RegExp(`\\blast\\b|\\b(?:sun|mon|tue|wed|thu|fri|sat)\\w*,?\\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\\bfrom\\s+your\\b`).test(answer));
  off(/\b(?:don't\s+have|have|got|with)\s+(?:absolutely\s+)?(?:anything|nothing)\b/g, /\bfree\b/.test(answer)); off(/\b(?:i|we)\s+(?:can't|won't|cannot)\s+(?:make|be)\b|\bonly\s+until\b|\bnot\s+doing\s+anything\b/g, /\bnothing\s+was\s+(?:changed|cancelled)\b/.test(answer));
  off(/\bif\s+(?:it's|its)\b|\bif\s+i\s+(?:stick|put|add|book|schedule|squeeze|move|do)\b/g, /^(?:yes|no|\d)/.test(answer)); off(/\b(?:still\s+)?(?:hasn't|haven't|hasnt|havent)\s+(?:gotten?\s+back|heard|replied|answered|responded|written)\b/g, /^(?:nothing\s+owed|waiting\s+on|\d+\s+(?:waiting|owed\s+to\s+you))/.test(answer));
  off(/\byet\b/g, /^(?:nothing\s+owed|\d+\s+owed)/.test(answer)); off(/\bwhy\b/g, /\bbecause\b|\bwhy\b|\bflagged\b[^]*\u201c/.test(answer)); off(/\bdid\s+i\s+never\s+(?:do|finish|get\s+to)\b|\bi\s+never\s+(?:did|finished|got\s+to)\b/g, /\bold\s+reminders?\b/.test(answer));
  asked = asked.replace(/\b(?:with,?\s+no|without(?:\s+an?)?)\s+(\w+)\b/g, (m, x: string) => (answer.includes(x) ? x : m)); off(/\btotal\b/g, /\$/.test(answer)); asked = asked.replace(/\b(\w+)\s+or\s+(\w+)\b/g, (m, a: string, b: string) => (new RegExp(`\\b(?:${a}|${b})\\b`).test(answer) ? `${a} ${b}` : m));
  // "What was the second one", answered with the one that stands there.
  off(new RegExp(`\\b${PLACE}(?![\\w'])`, "g"), !!r.refs?.length && r.refs.every((x) => answer.includes(flat(x.label))));
  off(/^(?:ok\s+)?one\s+last\s+(?:thing|question)\b/); off(/\bhow\s+(?:do|can)\s+you\s+not\s+know\b/); off(/#1\b|\bnumber\s+(?:one|1)\b/g);
  const all = flat(`${r.text} ${(r.refs ?? []).map((x) => [x.label, x.sub, x.when].filter(Boolean).join(" ")).join(" ")} ${JSON.stringify(r.card ?? "")}`), w = turned(asked, ROUND_ASKED, all);
  if (w) return `asked with: ${w}`;
  if (text.split(/\s+/).length > 16) return "a long question";
  const n = [...normalizeSpoken(asked).matchAll(NUMBERS)].map((m) => plain(m[0])).find((x) => !numbersIn(all).has(x));
  return n ? `a number left: ${n}` : null;
}

/** Why the app is not to settle this part of his line by itself. Null: all of it is plain. `said`: the whole of what he said, with what he took back gone;
 *  `alone`: this part is all there is of it. */
export function doubt(p: Part, said: string, alone: boolean, his: His, today: string): string | null {
  const r = p.read, whole = flat(said), text = alone ? whole : flat(p.text);
  if (r.kind === "do") return doing(r, text, whole, his, today);
  if (r.kind === "answer") return answering(r, text, alone ? flat(his.line ?? said) : text, !!his.first, today);
  if (r.kind === "choose" || r.kind === "question") return asking(r, text, his, today);
  return r.kind === "talk" && !alone && moreThanTalk(text) ? "there is more in it than talk" : null;
}
/** Told on the way to something else, with a day, a number or an hour in it: "and Arjun's gonna do Mondays at 4 from now on" was let go of as news. What was won
 *  6 to 2 and who he saw today is only news. */
function moreThanTalk(text: string): boolean {
  const t = normalizeSpoken(text).replace(/\b(?:won|lost|beat\s+\S+|tied)\b.*?\d+\s*(?:to|-)\s*\d+/g, " "), past = /\b(?:saw|talked|ran|had|went|got|was|were|did|met)\b/.test(t) ? t.replace(/\b(?:today|tonight)\b/g, " ") : t;
  return /\d/.test(past) || new RegExp(A_DAY.source).test(past) || /\b(?:today|tonight|tomorrow)\b/.test(past);
}

// ---- WITH NOBODY TO ASK ----

/** A sentence where the name of a thing to do would be, and where the name of something on his calendar would. A reminder may be one ("the oven is on"), and so
 *  may what somebody needs of him ("Kim Wants the Roster"). */
const A_SENTENCE = /^i\b|\b(?:i'm|i've|i'll|it's|he's|she's|they|they're|they've|they'll|that's|there's|gonna|gotta|wanna|instead|never)\b|\bi\s+(?:gotta|need|have|want|think|guess|mean|don't|can't)\b|\bnot\b(?!\s+to\b)/;
const NO_EVENT = /\b(?:i|i'm|i've|i'll|me|we're|it|it's|he|he's|him|she|she's|they|they're|them|this|these|those|that's|there's|wants|gonna|gotta|wanna|just|only|instead|not|never|because|if)\b/;
/** What hangs on one of these is about the words before it: "Find Out Who Fixes the Scoreboard", "Get New Tires Before the Tournament". */
const HANGS = /\s(?:who|whose|what|which|where|when|how|why|that|whether|if|before|after|until|till|because|unless)\s.*$/;
/** Told to the app and not to him: "Tell Me to Eat Something". */
const TOLD_THE_APP = /^(?:tell|let|ping|bug|nag|remind|ask|wake|show|make)\s+me\b/;
const A_TIME_THERE = /(?:^|,\s*)\d[\d:.]*(?:\s+(?:to|at|in|on|for|and)\b|\s*$)|\b\d{3,4}\s+(?:at|to)\b|\b\d+(?:st|nd|rd|th)\b(?!\s+(?:grade|graders?|birthday|bday|anniversary|street|st|ave|avenue|floor|base|inning|annual|place)\b)/;
function inPieces(name: string, kind: Kind): boolean {
  const t = flat(name).replace(/[.!]+$/, ""), after = /,\s*(.+)$/.exec(t)?.[1] ?? "";
  if (A_TIME_THERE.test(t)) return true;
  return kind === "event" ? NO_EVENT.test(t) || /^(?:after|before|until|till|by|from)\s/.test(t) || TOLD_THE_APP.test(t) || /^(?:and|so|but|or)\b/.test(after) || after.split(/\s+/).length > 3 : TOLD_THE_APP.test(t) || /,\s*(?:it|he|she|we|they|i)\s/.test(t) || (kind !== "ring" && A_SENTENCE.test(t.replace(HANGS, "")));
}
/** What came, was paid or was sent has happened: "Lou's Proofs Came In" is no thing to do. */
const HAS_HAPPENED = /^\S+(?:\s+\S+)?\s+(?:came|paid|sent|arrived|left|gave|said|told|brought|showed|dropped|finished|called|signed)\b/;
/** Something he has, to be changed: "Push Mateo's Lesson Back Half an Hour" is not what a new one is called. */
const CHANGED = /^(?:push|bump|shift|reschedule|cancel|skip|swap|delay|move)\s+(?!(?:days?|in|out)\b)/;
/** What it says it could not find is a piece of what he said and no name. */
const aPiece = (told: string): boolean => { const t = lookedFor(told), w = t && !/^(?:it|that|this|them|those|these)$/i.test(t) ? wordsIn(t) : []; return w.length > 6 || w.some((x) => POINTS.has(x) || SPEAKS.has(x) || TURNS.has(x)); };
/** He was asked something a moment ago, and a name by itself is his answer to that: "Which One?", "Mateo's dad". It is never a new thing to do. */
const bare = (c: ProposalContent, text: string): boolean => (c.kind === "create_task" ? !c.due : c.kind === "save" && c.plan.every((x) => (x.kind === "task" || x.kind === "note") && !x.result?.date && !x.result?.reminder && !x.result?.expense)) && text.split(/\s+/).length < 6 && !TO_DO.test(text) && !AN_ORDER.test(text) && !FOR_HIS_LIST.test(text);
/** He let go of it as he said it. It is nothing to know. */
const LET_GO = /^(?:never\s?mind|forget|scratch|wait|hold on|hang on)\b/;
/** Something in it is a day and an hour, or how it is from now on: that is no talk. */
const A_PLAN_IN_IT = /\bfrom\s+now\s+on\b|\b(?:every|each)\s+\w+day\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b.*\b(?:at|from)\s+(?:like\s+)?\d|\b\d{1,2}(?::\d\d)?\s*(?:am|pm)\b/;
/** WITH NOBODY TO ASK, what the app makes of a line is what there is, and most of what is only doubted above is still what he meant. This is not, whatever else
 *  he meant: it is held, he is told so, and it goes by itself when there is somebody to ask. `open`: he was asked something a moment ago, and has not said. */
export function misread(p: Part, line: string | null, open = false): boolean {
  const r = p.read, text = flat(line ?? p.text);
  if (r.kind === "talk") return line === null && (A_PLAN_IN_IT.test(text) || moreThanTalk(text));
  if (r.kind === "answer") return aPiece(r.text);
  if (r.kind === "question") return /^which one\b/i.test(r.title);
  if (r.kind === "choose" && (aPiece(r.lines?.[0] ?? "") || (/^what (?:time|day)\b/i.test(r.title) && CHANGED.test(flat(r.lines?.[0] ?? ""))))) return true;
  if (r.kind === "choose") return /^what (?:time|day)\b/i.test(r.title) && (r.lines?.[0] ?? "").split(" \u00b7 ")[0]!.toLowerCase().split(/\s+/).every((w) => WHENS.has(w) || SAID_NUMBER.has(w) || A_NUMBER.test(w) || /^(?:an?|the|half|one|in|at|on)$/.test(w));
  if (r.kind !== "do" || r.whole) return false;
  if (open && r.jobs.every((j) => bare(j.content, text))) return true;
  return r.jobs.some(({ content: c }) => {
    if (c.kind === "save") return c.plan.some((x) => !x.result?.expense && ((x.kind === "task" && HAS_HAPPENED.test(flat(x.title)) && !TO_DO.test(flat(x.title)) && !AN_ORDER.test(flat(x.title)) && !FOR_HIS_LIST.test(flat(p.text))) || (x.kind === "event" && inPieces(x.title, "event")) || (x.kind === "task" && inPieces(x.title, x.result?.reminder ? "ring" : "task")) || (x.kind === "fact" && LET_GO.test(flat(x.title)))));
    if (c.kind === "create_task") return inPieces(c.text, "task");
    if (c.kind === "remember") return LET_GO.test(flat(c.text));
    if (c.kind === "draft_message") return !c.about && /^(?:by\s+(?:text|e-?mail|phone|message)|(?:is|are|has|have)\s+(?:gotta|gonna|got to|going to|not))\b/.test(flat(c.body));
    // "Move that to like seven because I'm out the door by 7:30" was put at half past.
    if (c.kind !== "edit" || c.set.act !== "remind" || /\b(?:no|actually|wait|rather|make it)\b/.test(text)) return false;
    const to = /\b(?:to|at|for)\s+(?:(?:like|about|around)\s+)?(\d{1,2}(?::\d\d)?)\b(?!\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?))/.exec(normalizeSpoken(text))?.[1];
    return !!to && !numbersIn(c.set).has(plain(to));
  });
}
