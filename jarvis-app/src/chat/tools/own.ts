// WHOSE WORDS ARE THESE (Dave's order, 26 December 2026: "his own words save tasks, notes, reminders, paid expenses and Waiting items at once,
// and his own calendar events save directly; agent-proposed events ... take the approval card").
//
// The model is how his words are read, so a change it asks for can be his own or its own idea, and only the first may go through without a
// card. That is decided here, in code, from what he typed: every word that carries the thing, its day, its time and its amount have to be in
// a line of his. Nothing that came out of a note, a mail, a page or the model's own head passes, because none of it is in his lines, and
// nothing the model says about it is asked.
//
// LOOKED FOR THE WAY PEOPLE SAY IT (28 December 2026). A real model read 60 dictated lines right and 37 of them came back to him on a card for what he had
// just said: "eighty five" is not 85 to a reader of digits, "Karen" was not Karen Whitlow, and an order was only seen at the front of a short line. So a word
// is his in any of its forms (hisWords.ts), a number, an hour and a day the way they are spoken (saidSo.ts), and telling it wherever in the line it stands
// (telling.ts). What the model added that he never said is taken off, and what he did say is saved. Its reading of the day is not swapped for the app's own:
// it is asked because the app could not read him, and that once put New Year's Day on the 26th of December.
//
// It answers one question only. Whether his own words go through is his setting (chat/ownRule.ts), and a delete, a cancel, a bill and a
// send ask whatever this says.
import { classifyLine } from "../../paste/deterministic";
import { normalizeSpoken } from "../../paste/spoken";
import type { PlannedSave } from "../../paste/smartPaste";
import { reader } from "./hisWords";
import type { ProposalContent } from "./proposals";
import { couldBeDay, couldBeTime, couldCost, numbersSaid, saysHour } from "./saidSo";
import { orders, passedOn, sentences, toldIn } from "./telling";

export interface Said {
  /** The line being answered. */
  line: string;
  /** The same line with its slips mended and its shorthand spelled out, which is how the app itself reads it. */
  plain?: string;
  /** What he said before it in this conversation, newest first. Pasted lines are not his words and are never in here. */
  before: readonly string[];
  /** Names of what the two of them were just talking about: the records on the last few lines. */
  near?: readonly string[];
  /** The ids of the same records: an answer may call one a little differently than its own list does. */
  shown?: ReadonlySet<string>;
  /** What his own things are called (hisWords.ts). */
  known?: readonly string[];
  /** Who a record of his is with, by its id. "Greg squared up with me" names the $340 Greg owes him as well as its own title would. */
  whose?: ReadonlyMap<string, readonly string[]>;
  /** The hour each event of his starts. "We're only going an hour this Thursday, 6:30 to 7:30" is the 6:30 that day, and he never said its name. */
  starts?: ReadonlyMap<string, string>;
  today: string;
}

const PIECES = /\s*(?:[,;.\n]+|\band\b|\bthen\b|\balso\b)\s*/i;
/** Every day his lines can be read to name by the app's own reader, for a day of the model's that is nowhere in them. */
function plainDays(lines: readonly string[], today: string): Set<string> {
  const days = new Set<string>();
  for (const l of [...new Set(lines.flatMap((x) => [x, normalizeSpoken(x)]))]) for (const part of [l, ...l.split(PIECES)]) {
    if (!part.trim()) continue;
    const e = classifyLine(part, today);
    for (const d of [e.date, e.reminder?.startDate]) if (d) days.add(d);
  }
  return days;
}

/** Does the line point back at something said before it: "add those", "the tasks I asked for", "the second one", "yes, do it"? */
const POINTS = /\b(?:that|those|them|it|this|these|the (?:first|second|third|fourth|fifth|last|other|next|same)|(?:first|second|third|fourth|fifth|last|other|next) ones?|both|all of|earlier|before|back|again|asked|said|told|mentioned|yes|yeah|yep|ok|okay|sure|do it|go ahead)\b/i;
/** Does it put right what was just done: "the due date is Friday, not tomorrow", "I meant six", "should be Thursday"? */
const CORRECTS = /^\s*(?:no|nope|not|actually|wait|sorry|oops|scratch that|i meant)\b|\bnot\s+(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|the\s+\w+|at\s+\d|\d)|\b(?:instead|i meant|should(?:'ve| have)? (?:be|been|say)|(?:is|was|are|were) wrong)\b|\b(?:due|deadline)\b/i;
/** Does the line name a time at all, whether or not the app's own reader can turn it into a day: "before Christmas", "end of next week"? */
const WHEN = /\b(?:today|tonight|tomorrow|noon|midnight|morning|afternoon|evening|night|weeks?|weekend|months?|years?|quarter|days?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:this|next|on|by|due)\s+(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)|jan(?:uary)?|feb(?:ruary)?|march|apr(?:il)?|(?:in|by|of|this|next|early|late|mid)\s+may|may\s+\d|june|july|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|christmas|thanksgiving|easter|halloween|new year'?s?|\d{1,2}(?:st|nd|rd|th)|\d{1,2}\/\d{1,2}|\d{1,2}\s*(?:am|pm)|\d{1,2}:\d{2})\b/i;
/** Day words the app's own reader can take too plainly: "the Friday after next", "end of the week". */
const TRICKY = /\b(?:after|before|next|following|end|weeks?|months?|other|coming|upcoming|eve|until|from now)\b/i;
/** A last day said some way other than as a day: "through February", "for six weeks". */
const LASTLY = /\b(?:through|thru|until|till|ends?|stops?|last|for)\b/i;
const PRIORITY = /\b(?:high|low|important|urgent|priority|asap|top|first|matters?|crucial|critical|big one|(?:can'?t|cannot|can not) (?:miss|forget)|no rush|whenever|can wait|before anything|right away|must|star|number one|no\.? ?1|most important|main thing|biggest|above (?:all|everything)|more than anything|priorit\w+)\b|#\s?1\b/i;
/** Said of one that is finished: an order to mark it, or that it happened. */
const DONE = /\b(?:done|finished|finally|completed?|handled|already|took care|taken care|cross(?:ed)?|mark|tick|check|off (?:my|the|that) list|paid|sent|bought|got|made|wrote|gave|went|did|left|took|brought|came|set|put|cut|stuck|threw|ran|met|spoke|saw|told|sold|built|spent|hung|dug|drove|swept|found|picked|(?:is|are|it's|they're|got) (?:in|on|up|hung|back (?:on|up|in))|out of the way|square|settled|\w{3,}ed)\b/i;
const NOT_YET = /\b(?:still (?:have|need|got|gotta|haven'?t)|haven'?t|hasn'?t|not (?:yet|done)|need to|have to|gotta|going to|gonna|don'?t forget)\b/i, SAYS_DONE = /\b(?:done|finished|cross|mark|check|tick|handled|already)\b/i;
/** All of them, by no name: "everything I've got that afternoon", "both". */
const ALL = /\b(?:everything|all|both|whatever|every one|anything|the (?:whole|rest)|each)\b/i;
/** He goes on from the line before it: "n caleb at 5", right after "lesson w wyatt tmrw at 4", is the same day. */
const GOES_ON = /^\s*(?:and|n|&|also|then|plus)\s/i;
/** The words a change needs that sets no word, day or number of his. */
const FOR: Partial<Record<string, RegExp>> = {
  reopen: /\b(?:re-?open|open|undo|un-?(?:check|tick|mark|do)|not (?:done|finished|yet)|(?:isn|wasn|haven|hasn|didn|don)'?t|still|back|again|never)\b/i,
  pause: /\b(?:pause|stop|off|quit|kill|turn|silence|mute|no more|don'?t|(?:any ?|no )more|any ?longer|enough|resume|back|on|start|again)\b/i,
  hold: /\b(?:hold|pause|park|shelve|wait|down|back|pick|resume|later|for now|ice|again|off)\b/i, pin: /\b(?:un-?pin|pin|top|stick|keep|star)\b/i,
};

/** The change as far as it is his own words. What the model put on it that he never said (a day, a priority, a person) is taken off, so what
 *  he did say is still saved as he said it. Null: the thing itself is not his, and it asks. */
export function asHis(c: ProposalContent, s: Said): ProposalContent | null {
  // A draft stays his to send whoever thought of it.
  if (c.kind === "draft_message") return c;
  const back = POINTS.test(s.line) && (orders(s.line) || s.line.length <= 160) || CORRECTS.test(s.line);
  // A question asks for nothing, so nothing is made of one. An older line counts only when this one points at it: "What's the weather?" does not make a task
  // of what he said on Tuesday.
  const now = [...new Set([s.line, ...(s.plain ? [s.plain] : [])].map(toldIn))].filter(Boolean);
  if (!now.length) return null;
  const lines = [...now, ...(back ? s.before : [])], said = lines.join("\n"), { his, names } = reader({ said, known: s.known, ...(back ? { near: s.near } : {}) });
  // Its day may be the one he said a line ago; what it is, he says here.
  const from = !back && GOES_ON.test(s.line) && s.line.length <= 80 ? s.before.slice(0, 1) : [], dated = [said, ...from].join("\n");
  let days: Set<string> | null = null;
  const plain = () => (days ??= plainDays([...lines, ...from], s.today)), day = (d: string | null | undefined) => !d || couldBeDay(d, dated, s.today);
  const time = (t: string | null | undefined, parts = false) => !t || couldBeTime(t, said, parts);
  // THE DUE DAY. He named none: there is none. One his words can mean is the model's to read, and the receipt says the day it took. One they cannot mean gives
  // way to the one plain day he did name.
  const due = (d: string | null | undefined): string | undefined => {
    if (!d || day(d)) return d ?? undefined;
    if (!WHEN.test(dated)) return undefined;
    return plain().size === 1 && !TRICKY.test(dated) ? [...plain()][0] : d;
  };
  const near = (title: string, id = "") => back && (!!s.shown?.has(id) || !!s.near?.some((t) => t.toLowerCase() === title.toLowerCase()));
  /** Is it the thing he named, or the one the two of them were just looking at? He may name it anywhere in the line, in a sentence that only wonders too: "I'm
   *  thinking about the Firecracker thing. ... And Renata's driving up separate." What is done to it is still only what he tells. */
  const line = reader({ said: [s.line, s.plain ?? "", said].join("\n"), known: s.known, ...(back ? { near: s.near } : {}) });
  const about = (title: string, id = "") => line.names(title) || near(title, id) || ALL.test(said) || !!s.whose?.get(id)?.some((n) => line.names(n));
  switch (c.kind) {
    case "create_task": {
      if (!his(c.text)) return null;
      // A name in his words never picks a person (Dave, 27 October 2026), so none is filed without his tap.
      const { due: d, priority: p, personId: _i, personName: _n, ...rest } = c, on = due(d);
      return { ...rest, ...(on ? { due: on } : {}), ...(p && PRIORITY.test(said) ? { priority: p } : {}) };
    }
    case "capture_decision": {
      // One he changes keeps the words it had, but for what he says is different now.
      const { why, ruledOut, ...rest } = c, r = c.replaces ? reader({ said: `${said}\n${c.replaces.text}`, known: s.known }) : { his };
      return r.his(c.decision) && (!c.replaces || names(c.replaces.text) || near(c.replaces.text)) ? { ...rest, ...(why && r.his(why) ? { why } : {}), ...(ruledOut && r.his(ruledOut) ? { ruledOut } : {}) } : null;
    }
    case "update_task": {
      // He asked for a change now, to a task he named or that the two of them were just looking at, and every part of the change is his.
      const { change } = c, on = due(change.due);
      if (!about(c.title, c.taskId) || (change.due && !on) || (change.text && !his(change.text)) || (change.priority && !PRIORITY.test(said)) || (change.done && !finished(c.title, c.taskId))) return null;
      return on && on !== change.due ? { ...c, change: { ...change, due: on } } : c;
    }
    // His calendar is read to the minute: the day and the time are ones he said, or it is a card. So is what somebody else said about it.
    case "move_event": return !passedOn(s.line) && (about(c.was.title) || couldBeTime(c.was.start, said)) && (c.to.date === (c.on ?? c.was.date) || day(c.to.date)) && (c.to.start === c.was.start || time(c.to.start)) ? c : null;
    case "track": {
      if (!his(c.what) || !(his(c.who) || names(c.who))) return null;
      const { due: d, ...rest } = c, on = due(d);
      return { ...rest, ...(on ? { due: on } : {}) };
    }
    case "save": {
      const plan = c.plan.map(mine);
      return plan.every((p): p is PlannedSave => !!p) ? { ...c, plan, ...(c.names ? { names: named_(c.names, plan) } : {}) } : null;
    }
    // One thing set on a record of his: he named it, or it is what the two of them were just looking at, and what is set is in his words.
    case "edit": {
      const { set } = c;
      // His words put on the end of a line in a note, with nothing taken out of it: what is written is his, and the receipt says where.
      const adds = set.act === "reword" && set.to.toLowerCase().startsWith(set.line.toLowerCase().replace(/[.!\s]+$/, ""));
      const itsHour = (id: string) => c.of === "event" && !!c.on && plain().has(c.on) && !!s.starts?.get(id) && saysHour(s.starts.get(id)!, said);
      if ((!adds && !c.items.every((i) => about(i.title, i.id) || itsHour(i.id))) || (c.of === "event" && passedOn(s.line))) return null;
      switch (set.act) {
        case "done": return c.items.every((i) => finished(i.title, i.id)) ? c : null;
        case "reopen": case "pause": case "hold": case "pin": return FOR[set.act]!.test(said) ? c : null;
        case "due": { const on = due(set.due); return !set.due ? (/\b(?:no|clear|remove|take|drop|without|any ?time|whenever|off|forget)\b/i.test(said) ? c : null) : on ? { ...c, set: { act: "due", due: on } } : null; }
        case "priority": return !set.priority || PRIORITY.test(said) ? c : null;
        // What kind of spending it was is filing, whoever does it, as it is when it is first logged (log_expense): the receipt says it.
        case "category": return c.of === "expense" || his(set.to) ? c : null;
        case "rename": case "place": return his(set.to) ? c : null;
        case "note": return his(set.add) ? c : null;
        case "steps": return set.add.every((x) => his(x)) ? c : null;
        case "tick": return his(set.line) || names(set.line) ? c : null;
        // What is new in the line is his. What comes out of it he told it to take out, or named.
        case "reword": { const had = new Set(set.line.toLowerCase().split(/[^\p{L}\p{N}'\u2019]+/u)), fresh = set.to.split(/[^\p{L}\p{N}'\u2019.,/$%-]+/u).filter((w) => /[\p{L}\p{N}]/u.test(w) && !had.has(w.toLowerCase().replace(/^\W+|\W+$/gu, ""))).join(" "); return (fresh ? his(fresh) : /\b(?:take|remove|delete|drop|cut|lose|strike|scratch|cross|get rid|no longer|not|isn'?t|out|off|gone|wrong)\b/i.test(said)) ? c : null; }
        case "area": return his(set.name) || names(set.name) ? c : null;
        case "remind": { const on = due(set.date); return (time(set.time, true) || WHEN.test(said)) && (!set.date || on) ? { ...c, set: { ...set, ...(on ? { date: on } : {}) } } : null; }
        case "snooze": return time(set.to, true) || LENGTH.test(said) || WHEN.test(said) ? c : null;
        case "length": return time(set.end) || LENGTH.test(said) ? c : null;
        case "repeat": return (set.again ? REPEATS.test(said) : /\b(?:stop|end|quit|once|repeat\w*|recur\w*|any ?more|no longer|one[- ]?time|done with|only)\b/i.test(said)) && time(set.start) && (!set.until || !!due(set.until)) ? c : null;
        case "until": return WHEN.test(said) && (day(set.day) || TRICKY.test(said) || LASTLY.test(said)) ? c : null;
        case "skip": return /\b(?:skip|not|no|off|miss|without|except|won'?t|can'?t|isn'?t)\b/i.test(said) && !!due(set.day) ? c : null;
        case "alert": return (set.mins !== null && set.mins < 0 ? /\b(?:no|not|never|don['\u2019]?t|stop|off|mute|silence|quiet|without|kill)\b/i.test(said) : LENGTH.test(said) || AHEAD.test(said)) ? c : null;
        case "person": return !set.person || names(set.name) ? c : null;
        case "amount": case "saved": return couldCost(set.cents, said) ? c : null;
      }
      return null;
    }
    // The words are his. Which of his notes they go in is where they are found again, and the receipt says it. A list or a note he asked to have written is
    // his asking, whoever finds the words.
    case "add_to_note": return c.lines.every((l) => his(l)) || (!!c.make && WRITE_ME.test(s.line)) ? c : null;
    // "Stop asking me stuff I already told you" and "Don't ask me what I already told you" are one wish. A "never" he did not say is not his.
    case "remember": return his(c.text.replace(NEVER, " ")) && (!NEVER.test(c.text) || NEVER_SAID.test(said)) ? c : null;
    case "create_record": {
      if (!his(c.title) || (c.target !== undefined && !couldCost(Math.round(c.target * 100), said)) || !(c.tasks ?? []).every((x) => his(x))) return null;
      const { due: d, ...rest } = c, on = due(d);
      return { ...rest, ...(on ? { due: on } : {}) };
    }
    case "pay_bill": return /\b(?:paid|pay|payed|took care of|settled|cleared|sent|done|handled|square)\b/i.test(said) && about(c.vendor) && (c.on === s.today || day(c.on)) ? c : null;
    case "set_budget": return (his(c.name) || names(c.name)) && (c.cents === null ? /\b(?:no limit|remove|take|off|drop|clear|unlimited)\b/i.test(said) : couldCost(c.cents, said)) ? c : null;
    case "set_balance": return couldCost(c.cents, said) && about(c.name) ? c : null;
    case "log_metric": return (numbersSaid(said).has(c.value) || numbersSaid(said).has(c.value / 1000)) && (c.on === s.today || day(c.on)) ? c : null;
    case "protect": return time(clockAt(c.startMin)) && time(clockAt(c.endMin)) ? c : null;
    // A delete, a cancel and the rest ask whatever this says.
    default: return null;
  }

  /** He says it is done, or that it happened. "I still have to order the gear" names it and says it has not. */
  function finished(title: string, id = ""): boolean {
    // "Priya finally gave me that form so we're good there and Arjun's gonna do Mondays": what is still to come is said of something else.
    if (sentences(said).flatMap((x) => x.split(CLAUSE)).some((x) => DONE.test(x) && !NOT_YET.test(x) && (reader({ said: x, known: s.known }).names(title) || !!s.whose?.get(id)?.some((n) => reader({ said: x, known: s.known }).names(n))))) return true;
    const on = sentences(said).filter((x) => reader({ said: x, known: s.known }).names(title)), at = (on.length ? on : [said]).join("\n");
    return DONE.test(said) && !(on.length > 0 && at.length <= 200 && NOT_YET.test(at) && !SAYS_DONE.test(at));
  }

  /** One thing to save, with what he never said about it taken off. Null: the thing, its day, its hour or its amount is not his. */
  function mine(p: PlannedSave): PlannedSave | null {
    const r = p.result;
    if (p.kind === "person") return his([p.write?.person?.name, p.write?.person?.value].filter(Boolean).join(" ")) ? p : null;
    if (p.kind === "expense" || p.kind === "bill") {
      const cents = r?.expense?.amountCents ?? (r?.bill?.amount !== undefined ? Math.round(Number(r.bill.amount) * 100) : null);
      // What it cost is his. What it was for, he may have said another way: "filled up the truck" is gas.
      const what = r?.expense?.merchant ?? p.title;
      return cents !== null && couldCost(cents, said) && (his(what, 2) || (p.kind === "expense" && PLAIN_KIND.test(what))) ? p : null;
    }
    // What is written in it is his. What it is called is only its label.
    if (p.kind === "note") return (r?.notes ? his(r.notes) : his(p.title)) || WRITE_ME.test(s.line) ? p : null;
    if (!r) return his(p.title) ? p : null;
    // A name in his words never picks a person, so none is filed without his tap; and a repeat, a place, a note or an alert he never said is not his.
    const { personId: _who, recurrence, days: on_, interval, nth, until, place, alertMin, end, priority, notes, ...rest } = r, again = REPEATS.test(said);
    const kept: typeof r = { ...rest,
      ...(again && recurrence ? { recurrence, ...(on_ ? { days: on_ } : {}), ...(interval ? { interval } : {}), ...(nth ? { nth } : {}) } : !again && recurrence === "daily" && until && THROUGH.test(said) ? { recurrence } : {}),
      ...((again || THROUGH.test(said)) && until ? { until } : {}), ...(place && his(place) ? { place } : {}), ...(alertMin !== undefined && (LENGTH.test(said) || AHEAD.test(said)) ? { alertMin } : {}),
      ...(end && (time(end) || LENGTH.test(said)) ? { end } : {}), ...(priority && PRIORITY.test(said) ? { priority } : {}), ...(notes && his(notes) ? { notes } : {}) };
    if (!his(p.title)) return null;
    // Nor is a note under it that he never said.
    if (p.write?.details && !his(p.write.details)) { const { details: _n, ...write } = p.write; p = { ...p, write }; }
    if (p.kind === "event") {
      // His calendar is read to the minute: the hour is one he said, and so is the day. No day at all is today, as it is to anybody.
      const on = !r.date ? undefined : day(r.date) ? r.date : !WHEN.test(said) ? (r.date === s.today ? r.date : undefined) : plain().size === 1 && !TRICKY.test(said) ? [...plain()][0] : undefined;
      return on && ((r.start === "00:00" && !r.end) || time(r.start)) ? { ...p, result: { ...kept, date: on } } : null;
    }
    const m = r.reminder, on = due(r.date);
    if (m) {
      const from = m.startDate ? due(m.startDate) ?? (plain().size ? null : m.startDate) : undefined;
      if (from === null || !(time(m.time, true) || WHEN.test(said) || !AT_ALL.test(said))) return null;
      return { ...p, result: { ...kept, ...(r.date ? { date: on } : {}), reminder: { ...m, ...(from ? { startDate: from } : {}) } } };
    }
    const { date: _d, ...bare } = kept;
    return { ...p, result: { ...bare, ...(on ? { date: on } : {}) } };
  }
}
/** What of a change was left off because his words do not hold it, in the words the assistant is told it by. Nothing is dropped in silence. */
export function leftOff(asked: ProposalContent, his: ProposalContent): string[] {
  const out = new Set<string>(), gone = (a: unknown, b: unknown, names: Record<string, string>) => { for (const [k, say] of Object.entries(names)) if ((a as Record<string, unknown> | undefined)?.[k] !== undefined && (b as Record<string, unknown> | undefined)?.[k] === undefined) out.add(say); };
  if (asked.kind === "save" && his.kind === "save") asked.plan.forEach((p, i) => {
    gone(p.result, his.plan[i]?.result, { recurrence: "how often it comes back", until: "its last day", place: "the place", alertMin: "the alert", end: "when it ends", priority: "the priority", notes: "the note on it", ...(p.kind === "task" ? { date: "its day" } : {}) });
    gone(p.write, his.plan[i]?.write, { details: "the note on it" });
  });
  if (asked.kind === "create_task" || asked.kind === "track" || asked.kind === "create_record") gone(asked, his, { due: "its day", priority: "the priority" });
  if (asked.kind === "capture_decision") gone(asked, his, { why: "the reason", ruledOut: "what was ruled out" });
  return [...out];
}
/** The names still in use, so a card never shows one that was taken off. */
const named_ = (names: Record<string, string>, plan: readonly PlannedSave[]) => Object.fromEntries(Object.entries(names).filter(([id]) => plan.some((p) => p.result?.personId === id || p.result?.category === id)));

/** "I filled up this morning" is gas, and "grabbed a bite" is lunch: what an amount he gave himself went on, in the plainest word for it. */
const PLAIN_KIND = /^(?:gas|fuel|groceries|food|breakfast|lunch|dinner|coffee|drinks|snacks|parking|tolls?|tickets?|supplies|equipment|gear|clothes|medicine|haircut|gifts?|tips?|cash|taxi|ride|laundry|repairs?|supplements|other)$/i;
/** Where one thing he says ends and the next begins. */
const CLAUSE = /\s*(?:[,;]|\b(?:and|but|so|because|then|plus)\b)\s*/i;
const REPEATS = /\b(?:every|each|always|from now on|from here on|regularly|standing|daily|(?:bi-?)?weekly|(?:bi-?)?monthly|yearly|annual(?:ly)?|quarterly|nightly|weekdays|weekends|(?:mon|tues|wednes|thurs|fri|satur|sun)days|(?:mon|tues|wednes|thurs|fri|satur|sun)day (?:mornings|afternoons|evenings|nights)|(?:once|twice|\w+ times|\w+ days) (?:a|an|per) (?:day|week|month|year)|(?:first|1st|second|2nd|third|3rd|fourth|4th|last) (?:mon|tues|wednes|thurs|fri|satur|sun)day of)\b/i;
const THROUGH = /\b(?:through|thru|until|till|to|for (?:\d+|two|three|four|five|six|a) (?:days?|nights?|weeks?)|(?:\d+|two|three|four|five|six|seven|couple(?: of)?|few|both|all|whole|entire|long)[- ](?:days?|nights?|weekend|week)|(?:the|this|that|next|all) (?:weekend|week)|(?:\d{1,2}(?:st|nd|rd|th)?|\w+(?:th|st|nd|rd|first|second|third|eth)) and (?:the )?(?:\d{1,2}(?:st|nd|rd|th)?|\w+(?:th|first|second|third|eth)))\b|\d\s*[-\u2013]\s*\d/i;
/** A length of time in his words: "2 hours before", "for an hour and a half", "in 20 minutes". */
const LENGTH = /\b(?:\d+|an?|half|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty|sixty|couple)\b[\w\s-]{0,14}\b(?:min(?:ute)?s?|h(?:ou)?rs?|days?|weeks?)\b|\b(?:starts?|starting)\b/i;
/** How far ahead of it, in no number: "remind me the day before", "the morning of". */
const AHEAD = /\b(?:the|a)\s+(?:day|night|week|hour|morning|evening)\s+(?:before|ahead|prior|of)\b|\b(?:that|the\s+same)\s+(?:morning|day)\b/i;
const AT_ALL = /\bat\s+\d|\d\s*(?:am|pm)\b|\d:\d\d/i;
/** He asked for it to be written, so the words in it are the answer to him and not an idea nobody asked for. */
const WRITE_ME = /\b(?:make|write|create|put together|draft|start|build|give|draw up|come up with|save|turn|jot)\b[\s\S]{0,60}\b(?:list|note|notes|plan|agenda|outline|summary|checklist|schedule|program|packing|menu|script|recap)\b/i;
const NEVER = /\b(?:do\s+not|don['\u2019]?t|never|stop|quit|avoid)\b/i, NEVER_SAID = /\b(?:do\s+not|don['\u2019]?t|never|stop|quit|avoid|no\s+more|enough|not|can['\u2019]?t|won['\u2019]?t|without|hate|sick\s+of|tired\s+of|leave\s+(?:it|that|them|me))\b/i;
const clockAt = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** Did he ask for something to be taken back? Nothing is undone on the model's own idea. */
export const asksBack = (line: string): boolean => /\b(?:un-?do|take\s+(?:it|that|those|them|this|all\s+of\s+(?:it|that|them))\s+(?:back|off|out)|put\s+(?:it|that|them|those|everything|all\s+of\s+it)\s+back|revert|roll\s*back|reverse|never\s?mind|did\s?n['\u2019]?t\s+(?:mean|want|ask)|should\s?n['\u2019]?t\s+have|get\s+rid\s+of)\b/i.test(line);

