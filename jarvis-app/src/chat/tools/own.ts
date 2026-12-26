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

/** Is this change in his own words? */
export function ownWords(c: ProposalContent, s: Said): boolean {
  const back = POINTS.test(s.line) && (asksForChange(s.line) || s.line.length <= 160);
  // An older line counts only when this one points at it. "What's the weather?" does not make a task of what he said on Tuesday.
  const lines = [s.line, ...(back ? s.before : [])], said = lines.join("\n");
  const when = () => named(lines, s.today);
  const day = (d: string | null | undefined) => !d || when().days.has(d);
  const time = (t: string | null | undefined) => !t || when().times.has(t);
  switch (c.kind) {
    case "create_task": return hisWords(c.text, said) && day(c.due) && !c.priority || (!!c.priority && hisWords(c.text, said) && day(c.due) && /\b(?:high|low|important|urgent|priority|asap|top)\b/i.test(said));
    case "capture_decision": return hisWords(c.decision, said) && (!c.why || hisWords(c.why, said)) && (!c.ruledOut || hisWords(c.ruledOut, said));
    case "update_task": {
      // He asked for a change now, to a task he named or that the two of them were just looking at, and every part of the change is his.
      const about = hisWords(c.title, s.line) || roots(s.line).some((w) => w.length >= 4 && roots(c.title).includes(w)) || (back && !!s.near?.some((t) => t.toLowerCase() === c.title.toLowerCase()));
      const { change } = c;
      return about && asked(s.line) && (change.due === undefined || change.due === null || day(change.due)) && (!change.text || hisWords(change.text, said));
    }
    case "move_event": return asked(s.line) && (hisWords(c.was.title, s.line) || (back && !!s.near?.some((t) => t.toLowerCase() === c.was.title.toLowerCase())))
      && (c.to.date === (c.on ?? c.was.date) || day(c.to.date)) && (c.to.start === c.was.start || time(c.to.start));
    case "track": return hisWords(c.what, said) && hisWords(c.who, said) && day(c.due);
    case "save": return c.plan.every((p) => {
      const r = p.result;
      if (p.kind === "person") return hisWords([p.write?.person?.name, p.write?.person?.value].filter(Boolean).join(" "), said);
      if (p.kind === "expense" || p.kind === "bill") {
        const cents = r?.expense?.amountCents ?? (r?.bill?.amount !== undefined ? Math.round(Number(r.bill.amount) * 100) : null);
        return cents !== null && amounts(said).has(cents) && hisWords(r?.expense?.merchant ?? p.title, said);
      }
      return hisWords(p.title, said) && day(r?.date) && time(r?.start) && time(r?.reminder?.time) && day(r?.reminder?.startDate);
    });
    // A draft stays his to send whoever thought of it. The rest is only ever read by the app's own readers.
    case "draft_message": return true;
    default: return false;
  }
}

const asked = (line: string) => asksForChange(line) || /^(?:please\s+|can you\s+|could you\s+)?(?:complete|finish|check\s+off|tick|cross\s+off|undo|reopen|drop|switch|shift|swap|make|update|set|actually|no\b|wait|instead)/i.test(line.trim()) || /\b(?:is|are|'s)\s+(?:done|finished|complete)\b/i.test(line) || /\bI\s+(?:did|finished|completed|already)\b/i.test(line);
const amounts = (text: string) => new Set([...text.matchAll(/\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/g)].map((m) => Number(m[1]!.replace(/,/g, "")) * 100 + Number((m[2] ?? "0").padEnd(2, "0"))));
