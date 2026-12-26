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
  for (const l of lines) for (const part of [l, ...l.split(PIECES)]) {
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
    case "save": return tells(s.line) && c.plan.every((p) => {
      const r = p.result;
      if (p.kind === "person") return hisWords([p.write?.person?.name, p.write?.person?.value].filter(Boolean).join(" "), said);
      if (p.kind === "expense" || p.kind === "bill") {
        const cents = r?.expense?.amountCents ?? (r?.bill?.amount !== undefined ? Math.round(Number(r.bill.amount) * 100) : null);
        return cents !== null && amounts(said).has(cents) && hisWords(r?.expense?.merchant ?? p.title, said);
      }
      if (p.kind === "event") return hisWords(p.title, said) && day(r?.date) && time(r?.start);
      return hisWords(p.title, said) && (day(r?.date) || WHEN.test(said)) && (day(r?.reminder?.startDate) || WHEN.test(said)) && (time(r?.reminder?.time) || WHEN.test(said));
    }) ? c : null;
    // A draft stays his to send whoever thought of it. The rest is only ever read by the app's own readers.
    case "draft_message": return c;
    default: return null;
  }
}

const amounts = (text: string) => new Set([...text.matchAll(/\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/g)].map((m) => Number(m[1]!.replace(/,/g, "")) * 100 + Number((m[2] ?? "0").padEnd(2, "0"))));
