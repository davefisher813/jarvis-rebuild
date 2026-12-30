// WHOSE WORDS ARE THESE (Dave's order, 26 December 2026: "his own words save tasks, notes, reminders, paid expenses and Waiting items at once,
// and his own calendar events save directly; agent-proposed events ... take the approval card").
//
// The model is how his words are read, so a change it asks for can be his own or its own idea, and only the first may go through without a
// card. That is decided here, in code, from what he typed: every word that carries the thing, its day, its time and its amount have to be in
// a line of his. Nothing that came out of a note, a mail, a page or the model's own head passes, because none of it is in his lines, and
// nothing the model says about it is asked.
//
// It answers one question only. Whether his own words go through is his setting (chat/ownRule.ts), and a delete, a cancel, a bill and a
// send ask whatever this says.
import { classifyLine } from "../../paste/deterministic";
import { normalizeSpoken } from "../../paste/spoken";
import type { PlannedSave } from "../../paste/smartPaste";
import type { ProposalContent } from "./proposals";
import { asksForChange } from "./turnWords";
import { looksLikeQuestion } from "../answers";

export interface Said {
  /** The line being answered. */
  line: string;
  /** What he said before it in this conversation, newest first. Pasted lines are not his words and are never in here. */
  before: readonly string[];
  /** Names of what the two of them were just talking about: the records on the last few lines. */
  near?: readonly string[];
  today: string;
}

const SMALL = new Set("a an and the to of for in on at by with my your his her their our me i you he she they it is are be do does did this that these those from up out off as or if so not no new add task tasks reminder remind note event save saved put list make get about into one".split(" "));
/** The words that carry a line, cut to their stem's length so "calling" and "call" are one word. */
const roots = (text: string): string[] => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]s\b/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !SMALL.has(w)).map((w) => (/^\d+$/.test(w) ? w : w.slice(0, Math.max(4, w.length - 3))));

/** Are the words of `title` his? Four in five of the ones that carry it, and every number. */
function hisWords(title: string, said: string): boolean {
  const need = [...new Set(roots(title))], have = new Set(roots(said));
  if (!need.length) return false;
  const near = (w: string) => have.has(w) || [...have].some((h) => (h.length >= 4 && w.startsWith(h)) || (w.length >= 4 && h.startsWith(w)));
  if (need.some((w) => /\d/.test(w) && !have.has(w))) return false;
  return need.filter(near).length >= Math.ceil(need.length * 0.8);
}

const PIECES = /\s*(?:[,;.\n]+|\band\b|\bthen\b|\balso\b)\s*/i;
/** Every day and time his lines can be read to name, by the app's own reader. */
function named(lines: readonly string[], today: string): { days: Set<string>; times: Set<string> } {
  const days = new Set<string>(), times = new Set<string>();
  // "Half past twelve" is 12:30 to anybody who heard it, so what he said is read with its clocks written out as well.
  for (const l of [...new Set(lines.flatMap((x) => [x, normalizeSpoken(x)]))]) for (const part of [l, ...l.split(PIECES)]) {
    if (!part.trim()) continue;
    const e = classifyLine(part, today);
    for (const d of [e.date, e.reminder?.startDate]) if (d) days.add(d);
    for (const t of [e.start, e.end, e.reminder?.time]) if (t) times.add(t);
    // "at 7", "7:30", "19:00" with nothing around them the reader takes for a time.
    for (const m of part.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?(?=\W|$)/gi)) {
      const h = Number(m[1]), min = m[2] ?? "00", ap = m[3]?.[0]?.toLowerCase();
      if (h > 23 || Number(min) > 59) continue;
      for (const x of ap ? [ap === "p" ? (h % 12) + 12 : h % 12] : h < 12 ? [h, h + 12] : h === 12 ? [12, 0] : [h]) times.add(`${String(x).padStart(2, "0")}:${min}`);
    }
    if (/\bnoon\b/i.test(part)) times.add("12:00");
    if (/\bmidnight\b/i.test(part)) times.add("00:00");
  }
  return { days, times };
}

/** Does the line point back at something said before it: "add those", "the tasks I asked for", "the second one", "yes, do it"? */
const POINTS = /\b(?:that|those|them|it|this|these|the (?:first|second|third|fourth|fifth|last|other|next|same)|both|all of|earlier|before|back|again|asked|said|told|mentioned|yes|yeah|yep|ok|okay|sure|do it|go ahead)\b/i;
/** Does it put right what was just done: "the due date is Friday, not tomorrow", "I meant six", "should be Thursday"? */
const CORRECTS = /^\s*(?:no|nope|not|actually|wait|sorry|oops|scratch that|i meant)\b|\bnot\s+(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|the\s+\w+|at\s+\d|\d)|\b(?:instead|i meant|should(?:'ve| have)? (?:be|been|say)|(?:is|was|are|were) wrong)\b|\b(?:due|deadline)\b/i;
/** Does the line name a time at all, whether or not the app's own reader can turn it into a day: "before Christmas", "end of next week"? */
const WHEN = /\b(?:today|tonight|tomorrow|noon|midnight|morning|afternoon|evening|night|weeks?|weekend|months?|years?|quarter|days?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:this|next|on|by|due)\s+(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)|jan(?:uary)?|feb(?:ruary)?|march|apr(?:il)?|(?:in|by|of|this|next|early|late|mid)\s+may|may\s+\d|june|july|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|christmas|thanksgiving|easter|halloween|new year'?s?|\d{1,2}(?:st|nd|rd|th)|\d{1,2}\/\d{1,2}|\d{1,2}\s*(?:am|pm)|\d{1,2}:\d{2})\b/i;
/** Day words the app's own reader can take too plainly: "the Friday after next", "end of the week". */
const TRICKY = /\b(?:after|before|next|following|end|weeks?|months?|other|coming|upcoming|eve|until|from now)\b/i;
/** A last day said some way other than as a day: "through February", "for six weeks". */
const LASTLY = /\b(?:through|thru|until|till|ends?|stops?|last|for)\b/i;
const PRIORITY = /\b(?:high|low|important|urgent|priority|asap|top)\b/i;

const asked = (line: string) => asksForChange(line) || CORRECTS.test(line) || /^(?:please\s+|can you\s+|could you\s+)?(?:complete|finish|check\s+off|tick|cross\s+off|undo|reopen|drop|switch|shift|swap|make|update|set)/i.test(line.trim()) || /\b(?:is|are|'s)\s+(?:done|finished|complete)\b/i.test(line) || /\bI\s+(?:did|finished|completed|already)\b/i.test(line);
/** He is telling, listing or asking for it to be done. A question asks for nothing, so nothing is made of one. */
const tells = (line: string) => !looksLikeQuestion(line) || asksForChange(line) || asksForChange(line.slice(0, 120));

/** The change as far as it is his own words. What the model put on it that he never said (a day, a priority, a person) is taken off, so what
 *  he did say is still saved as he said it. Null: the thing itself is not his, and it asks. */
export function asHis(c: ProposalContent, s: Said): ProposalContent | null {
  const back = POINTS.test(s.line) && (asksForChange(s.line) || s.line.length <= 160) || CORRECTS.test(s.line);
  // An older line counts only when this one points at it. "What's the weather?" does not make a task of what he said on Tuesday.
  const lines = [s.line, ...(back ? s.before : [])], said = lines.join("\n");
  let read: ReturnType<typeof named> | null = null;
  const when = () => (read ??= named(lines, s.today));
  const day = (d: string | null | undefined) => !d || when().days.has(d);
  const time = (t: string | null | undefined) => !t || when().times.has(t);
  // THE DUE DAY. He named none: there is none. He named one plain day, which the app reads for itself: that one, whatever the model made of
  // it. Anything harder ("before Christmas", "the Friday after next") is the model's to read, and the receipt says the day it took.
  const due = (d: string | null | undefined): string | undefined => {
    if (!d || when().days.has(d)) return d ?? undefined;
    if (!WHEN.test(said)) return undefined;
    return when().days.size === 1 && !TRICKY.test(said) ? [...when().days][0] : d;
  };
  const near = (title: string) => back && !!s.near?.some((t) => t.toLowerCase() === title.toLowerCase());
  switch (c.kind) {
    case "create_task": {
      if (!tells(s.line) || !hisWords(c.text, said)) return null;
      // A name in his words never picks a person (Dave, 27 October 2026), so none is filed without his tap.
      const { due: d, priority: p, personId: _i, personName: _n, ...rest } = c, on = due(d);
      return { ...rest, ...(on ? { due: on } : {}), ...(p && PRIORITY.test(said) ? { priority: p } : {}) };
    }
    case "capture_decision": return tells(s.line) && hisWords(c.decision, said) && (!c.why || hisWords(c.why, said)) && (!c.ruledOut || hisWords(c.ruledOut, said)) ? c : null;
    case "update_task": {
      // He asked for a change now, to a task he named or that the two of them were just looking at, and every part of the change is his.
      const about = hisWords(c.title, s.line) || roots(s.line).some((w) => w.length >= 4 && roots(c.title).includes(w)) || near(c.title), { change } = c, on = due(change.due);
      if (!about || !tells(s.line) || !asked(s.line) || (change.due && !on) || (change.text && !hisWords(change.text, said)) || (change.priority && !PRIORITY.test(said))) return null;
      return on && on !== change.due ? { ...c, change: { ...change, due: on } } : c;
    }
    // His calendar is read to the minute: the day and the time are the ones he said, or it is a card.
    case "move_event": return tells(s.line) && asked(s.line) && (hisWords(c.was.title, s.line) || near(c.was.title))
      && (c.to.date === (c.on ?? c.was.date) || day(c.to.date)) && (c.to.start === c.was.start || time(c.to.start)) ? c : null;
    case "track": {
      if (!tells(s.line) || !hisWords(c.what, said) || !hisWords(c.who, said)) return null;
      const { due: d, ...rest } = c, on = due(d);
      return { ...rest, ...(on ? { due: on } : {}) };
    }
    case "save": {
      if (!tells(s.line)) return null;
      const plan = c.plan.map(mine);
      return plan.every((p): p is PlannedSave => !!p) ? { ...c, plan, ...(c.names ? { names: named_(c.names, plan) } : {}) } : null;
    }
    // One thing set on a record of his: he named it, or it is what the two of them were just looking at, and every part of what is set is in his words.
    case "edit": {
      const about = (t: string) => hisWords(t, s.line) || roots(s.line).some((w) => w.length >= 4 && roots(t).includes(w)) || near(t), { set } = c;
      if (!tells(s.line) || !(asked(s.line) || SAYS_SO.test(s.line)) || !c.items.every((i) => about(i.title))) return null;
      switch (set.act) {
        case "done": case "reopen": case "pause": case "hold": case "pin": return c;
        case "due": { const on = due(set.due); return !set.due ? c : on ? { ...c, set: { act: "due", due: on } } : null; }
        case "priority": return !set.priority || PRIORITY.test(said) ? c : null;
        case "rename": case "place": case "category": return hisWords(set.to, said) ? c : null;
        case "note": return hisWords(set.add, said) ? c : null;
        case "steps": return set.add.every((x) => hisWords(x, said)) ? c : null;
        case "tick": return hisWords(set.line, said) ? c : null;
        case "area": return hisWords(set.name, said) ? c : null;
        case "remind": { const on = due(set.date); return (time(set.time) || WHEN.test(said)) && (!set.date || on) ? { ...c, set: { ...set, ...(on ? { date: on } : {}) } } : null; }
        case "snooze": return time(set.to) || LENGTH.test(said) ? c : null;
        case "length": return time(set.end) || LENGTH.test(said) ? c : null;
        case "repeat": return (set.again ? REPEATS.test(said) : /\b(?:stop|end|quit|once|repeat\w*|recur\w*|any ?more|no longer|one[- ]?time)\b/i.test(said)) && time(set.start) && (!set.until || !!due(set.until)) ? c : null;
        case "until": return WHEN.test(said) && (when().days.has(set.day) || TRICKY.test(said) || LASTLY.test(said)) ? c : null;
        case "skip": return /\b(?:skip|not|no|off|miss|without|except)\b/i.test(said) && !!due(set.day) ? c : null;
        case "alert": return (set.mins !== null && set.mins < 0 ? /\b(?:no|not|never|don['\u2019]?t|stop|off|mute|silence|quiet|without|kill)\b/i : LENGTH).test(said) ? c : null;
        case "person": return !set.person || hisWords(set.name.split(/\s+/)[0]!, said) ? c : null;
        case "amount": case "saved": return amounts(said).has(set.cents) ? c : null;
      }
      return null;
    }
    // The items are his. What the list is called is only its label. A list or a note he asked to have written is his asking, whoever finds the words.
    case "add_to_note": return tells(s.line) && ((c.make || hisWords(c.title, said) || near(c.title)) && c.lines.every((l) => hisWords(l, said)) || (!!c.make && WRITE_ME.test(s.line))) ? c : null;
    case "remember": return tells(s.line) && hisWords(c.text, said) ? c : null;
    case "create_record": {
      if (!tells(s.line) || !hisWords(c.title, said) || (c.target !== undefined && !amounts(said).has(Math.round(c.target * 100))) || !(c.tasks ?? []).every((t) => hisWords(t, said))) return null;
      const { due: d, ...rest } = c, on = due(d);
      return { ...rest, ...(on ? { due: on } : {}) };
    }
    case "pay_bill": return tells(s.line) && /\b(?:paid|pay|payed|took care of|settled|cleared|sent)\b/i.test(s.line) && (hisWords(c.vendor, said) || near(c.vendor)) && (c.on === s.today || day(c.on)) ? c : null;
    case "set_budget": return tells(s.line) && hisWords(c.name, said) && (c.cents === null ? /\b(?:no limit|remove|take|off|drop|clear|unlimited)\b/i.test(said) : amounts(said).has(c.cents)) ? c : null;
    case "set_balance": return tells(s.line) && amounts(said).has(c.cents) && (hisWords(c.name, said) || near(c.name) || roots(said).some((w) => roots(c.name).includes(w))) ? c : null;
    case "log_metric": return tells(s.line) && numbers(said).has(c.value) && (c.on === s.today || day(c.on)) ? c : null;
    case "protect": return tells(s.line) && time(clockAt(c.startMin)) && time(clockAt(c.endMin)) ? c : null;
    // A draft stays his to send whoever thought of it. A delete, a cancel and the rest ask whatever this says.
    case "draft_message": return c;
    default: return null;
  }

  /** One thing to save, with what he never said about it taken off. Null: the thing, its day, its hour or its amount is not his. */
  function mine(p: PlannedSave): PlannedSave | null {
    const r = p.result;
    if (p.kind === "person") return hisWords([p.write?.person?.name, p.write?.person?.value].filter(Boolean).join(" "), said) ? p : null;
    if (p.kind === "expense" || p.kind === "bill") {
      const cents = r?.expense?.amountCents ?? (r?.bill?.amount !== undefined ? Math.round(Number(r.bill.amount) * 100) : null);
      return cents !== null && amounts(said).has(Math.abs(cents)) && hisWords(r?.expense?.merchant ?? p.title, said) ? p : null;
    }
    if (p.kind === "note") return hisWords(p.title, said) && (!r?.notes || hisWords(r.notes, said)) || WRITE_ME.test(s.line) ? p : null;
    if (!r) return hisWords(p.title, said) ? p : null;
    // A name in his words never picks a person, so none is filed without his tap; and a repeat, a place or an alert he never said is not his.
    const { personId: _who, recurrence, days, interval, nth, until, place, alertMin, end, priority, ...rest } = r, again = REPEATS.test(said);
    const kept: typeof r = { ...rest,
      ...(again && recurrence ? { recurrence, ...(days ? { days } : {}), ...(interval ? { interval } : {}), ...(nth ? { nth } : {}) } : !again && recurrence === "daily" && until && THROUGH.test(said) ? { recurrence } : {}),
      ...((again || THROUGH.test(said)) && until ? { until } : {}), ...(place && hisWords(place, said) ? { place } : {}), ...(alertMin !== undefined && LENGTH.test(said) ? { alertMin } : {}),
      ...(end && (time(end) || LENGTH.test(said)) ? { end } : {}), ...(priority && PRIORITY.test(said) ? { priority } : {}) };
    if (!hisWords(p.title, said)) return null;
    if (p.kind === "event") {
      // His calendar is read to the minute: the hour is one he said. The day is the one the app reads for itself, whatever the model made of it, and one it
      // cannot read is a card.
      const on = r.date && when().days.has(r.date) ? r.date : due(r.date);
      return on && when().days.has(on) && (r.start === "00:00" && !r.end ? true : time(r.start)) ? { ...p, result: { ...kept, date: on } } : null;
    }
    const m = r.reminder, on = due(r.date);
    if (m) {
      const from = m.startDate ? due(m.startDate) ?? (when().days.size ? null : m.startDate) : undefined;
      if (from === null || !(time(m.time) || WHEN.test(said) || !AT_ALL.test(said))) return null;
      return { ...p, result: { ...kept, ...(r.date ? { date: on } : {}), reminder: { ...m, ...(from ? { startDate: from } : {}) } } };
    }
    const { date: _d, ...bare } = kept;
    return { ...p, result: { ...bare, ...(on ? { date: on } : {}) } };
  }
}
/** The names still in use, so a card never shows one that was taken off. */
const named_ = (names: Record<string, string>, plan: readonly PlannedSave[]) => Object.fromEntries(Object.entries(names).filter(([id]) => plan.some((p) => p.result?.personId === id || p.result?.category === id)));

const REPEATS = /\b(?:every|each|daily|(?:bi-?)?weekly|(?:bi-?)?monthly|yearly|annual(?:ly)?|quarterly|nightly|weekdays|weekends|(?:mon|tues|wednes|thurs|fri|satur|sun)days|(?:once|twice|\w+ times|\w+ days) (?:a|an|per) (?:day|week|month|year)|(?:first|1st|second|2nd|third|3rd|fourth|4th|last) (?:mon|tues|wednes|thurs|fri|satur|sun)day of)\b/i;
const THROUGH = /\b(?:through|thru|until|till|to|for (?:\d+|two|three|four|five|six|a) (?:days?|nights?|weeks?))\b|\d\s*[-\u2013]\s*\d/i;
/** A length of time in his words: "2 hours before", "for an hour and a half", "in 20 minutes". */
const LENGTH = /\b(?:\d+|an?|half|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty|sixty|couple)\b[\w\s-]{0,14}\b(?:min(?:ute)?s?|h(?:ou)?rs?|days?|weeks?)\b|\b(?:starts?|starting)\b/i;
const AT_ALL = /\bat\s+\d|\d\s*(?:am|pm)\b|\d:\d\d/i;
/** Said as how it is, which is how a change is told: "practice is at Lincoln Park now", "the gas bill came to 80". */
const SAYS_SO = /\b(?:is|are|was|were|will be|it'?s|has been|got)\s+(?:now\s+|actually\s+)?(?:at|in|on|with|called|due|until|done|off|back|moved|changed|cancell?ed|going to)\b|\b(?:ends?|starts?|goes|runs|lasts?|came to|costs?)\b/i;
/** He asked for it to be written, so the words in it are the answer to him and not an idea nobody asked for. */
const WRITE_ME = /\b(?:make|write|create|put together|draft|start|build|give|draw up|come up with|save|turn|jot)\b[\s\S]{0,60}\b(?:list|note|notes|plan|agenda|outline|summary|checklist|schedule|program|packing|menu|script|recap)\b/i;
const clockAt = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const numbers = (text: string) => new Set([...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].flatMap((m) => { const n = Number(m[0].replace(/,/g, "")); return [n, n + (/\b(?:and a half|and a \u00bd)\b/i.test(text.slice(m.index)) ? 0.5 : 0), n * 1000]; }));
/** Did he ask for something to be taken back? Nothing is undone on the model's own idea. */
export const asksBack = (line: string): boolean => /\b(?:un-?do|take\s+(?:it|that|those|them|this|all\s+of\s+(?:it|that|them))\s+(?:back|off|out)|put\s+(?:it|that|them|those|everything|all\s+of\s+it)\s+back|revert|roll\s*back|reverse|never\s?mind|did\s?n['\u2019]?t\s+(?:mean|want|ask)|should\s?n['\u2019]?t\s+have|get\s+rid\s+of)\b/i.test(line);

const amounts = (text: string) => new Set([...text.matchAll(/\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/g)].map((m) => Number(m[1]!.replace(/,/g, "")) * 100 + Number((m[2] ?? "0").padEnd(2, "0"))));
