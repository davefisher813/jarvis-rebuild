// ONE THING HE SAID, AND WHAT IT IS (Dave, 26 December 2026: "Things like this are just unacceptable these are basic functions of the app if I
// can't just speak into the app and have it do these things then it's never going to be a real app. Anything along these lines has to be
// seamless, quick no friction").
//
// One line of his, or one part of a line that holds several (paste/parts.ts), read against his own records: something done about what he has,
// something new to keep, a question his records answer, a message to somebody, or talk. The same reading whether the AI is on, off or out of
// reach, so a plain thing he says never waits on it, never comes back as "I can't", and never as "want me to do that?".
//
// WHAT IT SAYS IS SURE OR IT IS NOT. A sure one is done by his own settings (ownRule.ts), a thing his words leave open is put to him as
// something to tap, and "unsure" goes to the AI. `otherwise` is what stands in for the AI when it cannot be asked.
//
// It writes nothing and says nothing. Every record comes from the desk (desk.ts), so it is tested with plain rows.
import { spellingLesson } from "./lesson";
import { spellingFix } from "../rules/spelling";
import { readQuestion } from "../capture/intent";
import type { ChatMessage } from "./ChatService";
import type { AnswerCard } from "./types";
import type { AskOption } from "./ask";
import { actOf, askOf, canUndo, keepAct } from "./ask";
import type { PlanJob } from "./asks";
import type { Desk, NoteRow } from "./desk";
import type { Prior } from "./answers";
import { detectDecision, looksLikeQuestion } from "./answers";
import { nameWords, peopleSaid } from "./records/who";
import { namesHisOwn } from "./records/question";
import { toldAlready, WRONG } from "./records/sameAsk";
import type { AboutRecord } from "./aboutRecord";
import { LAST_FOR_MS, onList, type LastDone } from "./lastDone";
import type { ProposalContent } from "./tools/proposals";
import type { DeletedOf } from "./tools/changes";
import { DELETED_WORD, clashesOf, deletionOf as deleteTasks, eventFacts } from "./tools/changes";
import type { RecordSet } from "./tools/edits";
import type { EventData, EventItem } from "../schedule/types";
import { cadenceOf } from "../schedule/repeats";
import type { TaskItem } from "../tasks/TasksService";
import type { Person } from "../people/types";
import type { CaptureContext, ParsedEntity } from "../paste/deterministic";
import { classifyLine, didIt, eachDay, sureTask } from "../paste/deterministic";
import type { PlannedSave } from "../paste/smartPaste";
import { eventTitle } from "../paste/eventTitle";
import type { NoDay } from "../paste/noDay";
import { EVENT_WORD, endAfter, matchDue, matchRepeat, onlyWhen, readWhen, sameNight } from "../paste/when";
import { HE_DID, NEWS, THEIR_NEWS } from "../paste/parts";
import { normalizeSpoken } from "../paste/spoken";
import { correctionLead, resolveCorrection } from "../paste/correction";
import { daysBetween, addDays, addMinutes, fmtTime, isAllDay, minToHHMM, minutesBetween, nextOccurrence, occursOn, shiftFitsDay, weekdaysOf } from "../schedule/calendar";
import { namePatterns } from "../people/mentions";
import { homeZone } from "../schedule/reality";
import { NO_REMINDER } from "../schedule/eventRemind";
import { lineCase, titleCase } from "../shared/casing";
import { weekdayShortDate } from "../shared/dateFormat";
import { isBillTask } from "../money/bills";
import { readEventChange, readMoveAgain, readCancelDay, readCancelPart, readMoveDay, type MoveDay, eventsNamed, hourSaid, landing, slotWords, tidyAsk, type EventChange, type NamedEvent } from "./eventChange";
import { howOften } from "./howOften";
import { placeName, readBell, readComesBack, readRecordEdit, sweep, type RecordEdit } from "./changeWords";
import { againWords, type Again } from "../shared/rhythm";
import { eventAgain, taskAgain, taskComesBack } from "./again";
import { describeRepeat, effectiveTime, movedFrom, nextOccurrence as nextRing, repeatRuleOf, runsOn } from "../tasks/reminders";
import { alsoDoes, spentRight } from "./alsoDoes";
import { listLines } from "../notes/docModel";
import { nextFor } from "./records/days";
import { PLACE, lastShown, lastTurn, pointed, type Shown } from "./pointing";
import { factsNamed, meets, newWords, numberPutRight, putRight, readFact, readForget, type Kept } from "./memory";
import { personLine } from "../paste/personLine";
import { readPrefix } from "../paste/prefixes";
import { meaning, namedBy, whichNamed, type Named } from "./matching";
import { decisionLine } from "../paste/decisionLine";
import { readMessage } from "./messageWords";
import { readSpendFix } from "./spendFix";
import { readAway, readDelete, readErrand, readNonsense, readOffIt, tasksToDelete, type SaidKind } from "./readLine";
import { clearing } from "./reminderPile";
import { decisionWords, inboxTitle } from "./handled";
import { onlyDay } from "./carriedOn";
import { NOT_THEN } from "./finalMeaning";
import { aScrap, awayUntil, cancelSpan, cantCome, dayOff, halfRead, isTold, justTold, offSpan, onItsDate, PASSED, noteNamed, ranOut, somebodyOff, wantsDone, whereabouts } from "./alsoHeard";
import { readChatter } from "./chatter";
import { readPutRight } from "./putRight";
import { putName, readJustDone } from "./justDone";
import { readOnceMore, WEEK_ON } from "./onceMore";
import { askTime, cancelOf, filedAs, keepAs, moveOf, repeatMove, ringTask, trackOf } from "./build";
import { alertFor } from "./alertFor";
import { doesToWhat, gapped, onlyPoints, pointsBack, restored, thatDay, thisThen, vague } from "./itThat";
import { canRing, hisAlarm, keepThat, remindNamed } from "./keepThat";
import { saysOf } from "./tools/edits";
import { readCommitment } from "./commitments";
import { lastRuleIn, readRevoke, readRule, revokePreview, ruleAnswer } from "./rules";
import { tellWords } from "./plan";
import { exactTask } from "./understand";
import type { RaisedRef } from "../intake/ownerSide";
import { goneNamed, goneSays, goneThings, readGetBack, restoreOf, type Gone } from "./getBack";

export type Refs = { kind: string; id: string; label: string; area?: string; sub?: string; when?: string; as?: "reminder" }[];
export type Read =
  /** Sure. Each job goes by his settings, with its own receipt. */
  /** `undo`: lines of this conversation it takes the place of, taken back by their own way back once it is done. With no jobs, that is all of it.
   *  `whole`: every word of it was in the shape it was read by ("mark my old reminders done", "delete what Dot flagged"), so nothing of it is left over (accounted.ts). */
  | { kind: "do"; jobs: PlanJob[]; refs?: Refs; undo?: string[]; whole?: true; /** What of it he has already, said beside what is done (wholeLine.ts). */ told?: { text: string; refs: Refs } }
  /** From his records, or a plain word from the app. `records`: false for talk, which is not an answer to a question. `worked`: worked out from what he said and nothing else, every word of it read (records/sums.ts). */
  | { kind: "answer"; text: string; worked?: true; card?: AnswerCard; refs?: Refs; /** Everything it showed, in order, when that is more than it draws. */ shown?: Refs; talk?: true; who?: string;
      /** He said to open it, so it opens (chat/doors.ts). */ open?: { kind: string; id: string }; /** What his assistants flagged, when the answer is those: "clear them" is about these, each as it stood when it was shown. */ flags?: readonly RaisedRef[] }
  | { kind: "choose"; title: string; options: AskOption[]; lines?: string[]; clash?: string[]; quiet?: true; fill?: string }
  | { kind: "question"; title: string; fill: string; lines?: string[] }
  /** Written with the AI, and left in the composer. Nothing sends. */
  | { kind: "draft"; medium: "text" | "email"; person: Person; about: string }
  /** Past what the app does by itself: the agents' (handOff.ts). */
  | { kind: "errand"; job: string; text: string }
  /** BETWEEN HIM AND HIS ASSISTANTS (records/flagged.ts), and no record of his changes: what they flagged is taken off his list, or one of them may see his day
   *  from now on, or may not. */
  | { kind: "theirs"; clear: readonly RaisedRef[] } | { kind: "theirs"; see: readonly { id: string; name: string }[]; to: "free" | "never" }
  /** Said, and nothing to do about it. */
  | { kind: "talk" }
  /** About something he has, and the list it would be on could not be read. The line waits until it can be. */
  | { kind: "unread"; lists: string[] }
  /** `scrap`: what it would have been called is a piece of a sentence, so nothing around it was read right either (alsoHeard.ts `aScrap`). `stands`: the app's
   *  own reading is a whole one with something he said left out of it, and it is what is done when there is no AI to ask (accounted.ts). */
  | { kind: "unsure"; otherwise?: Read; scrap?: true; stands?: true };

export interface LineContext {
  /** The conversation, his line last. */
  history: readonly ChatMessage[];
  prior: Prior | null;
  last: LastDone;
  about?: AboutRecord | null;
  /** The one he picked, of several his words fit. */
  pin?: string;
  /** What he says to do about what his assistants flagged, or about who sees his day. Null: the line is about neither. */
  theirs?: (text: string) => Promise<Read | null>;
  /** His line's own message id, for a decision's source. */
  from: string;
  /** This is one part of a line that holds several. */
  part?: true;
  /** There is an AI to read what is not plain (certain.ts). Without one, the app's own reading is all there is. */
  asks?: boolean;
  /** What it stands for could not be placed, so his words are kept as he said them (itThat.ts). */
  asSaid?: true;
  entity?: ParsedEntity;
  /** What a line is read with: his areas, people, times, the clock. */
  ctx: CaptureContext;
  /** A thing he said to keep, exactly as it would be saved. Null: there is nowhere for it here. */
  planned: (e: ParsedEntity) => Promise<{ plan: PlannedSave; names?: Record<string, string> } | null>;
  /** A question, answered from his records (askRecords.ts). */
  answer: (asked: string) => Promise<Read | null>;
  /** The stretches of a day he keeps for himself: nothing is offered in them. */
  kept?: (day: string) => Promise<readonly { label: string; start: string; end: string }[]>;
}

const NOTHING = "Nothing Was Changed";
const mine = (content: ProposalContent, tool?: PlanJob["tool"]): PlanJob => ({ content, own: true, ...(tool ? { tool } : {}) });
const doing = (content: ProposalContent, tool?: PlanJob["tool"]): Read => ({ kind: "do", jobs: [mine(content, tool)] });
/** A guess at which one, or a thing he did not quite say: put on a card, never done on the guess. */
const asking = (content: ProposalContent): Read => ({ kind: "do", jobs: [{ content, own: false }] });
const tell = (text: string, refs?: Refs): Read => ({ kind: "answer", text, ...(refs?.length ? { refs } : {}) });
const CHOOSE = 4;

const lower = (s: string) => normalizeSpoken(s).toLowerCase().trim();
/** A name with what does not tell two apart taken off. */
const plainName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/^(?:the|my|our|a|an)\s+/, "").replace(/\s+/g, " ").trim();
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const repeats = (e: EventItem) => !!e.data.recurrence && e.data.recurrence !== "none";
const clockOf = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const oneShot = (raw: string) => raw.trim().replace(/[.!]+$/, "");

/** The words of a day and a clock, either of which may be missing. */
function when(words: string, today: string): { day: string | null; clock: string | null } {
  // "10 tomorrow", "7:30 on Friday": the number he opens with is the hour, unless it counts something ("10 days") or is a date.
  const at = lower(hourSaid(words)), w = readWhen(/^\d{1,2}(?::\d{2})?(?!\d|\/|-|(?:st|nd|rd|th)\b)(?!\s*(?:days?|weeks?|months?|years?|minutes?|mins?|hours?|hrs?)\b)/.test(at) ? `at ${at}` : at, today);
  return { day: w.day && !w.day.past ? w.day.iso : null, clock: w.time?.hhmm ?? null };
}

// ---- HIS TASKS ----

const open = (tasks: readonly TaskItem[]) => tasks.filter((t) => !t.data.done);
const bySoonest = (a: TaskItem, b: TaskItem) => (a.data.due ?? "9999").localeCompare(b.data.due ?? "9999");
async function taskRow(t: TaskItem, desk: Desk, act: ProposalContent | null): Promise<AskOption | null> {
  if (!act) return null;
  const area = (await desk.areas()).find((c) => c.id === t.data.category)?.data.name;
  return { key: t.id, label: t.data.text, sub: `${area ?? "My Inbox"} · ${t.data.due ? weekdayShortDate(t.data.due) : "No Date"}`, act: keepAct(act) };
}
async function whichTask(rows: readonly TaskItem[], desk: Desk, act: (t: TaskItem) => ProposalContent | null, title = "Which One?", lines?: string[]): Promise<Read> {
  const options = (await Promise.all(rows.slice(0, CHOOSE).map((t) => taskRow(t, desk, act(t))))).filter((o): o is AskOption => !!o);
  return { kind: "choose", title, options, ...(lines ? { lines } : {}) };
}

// ---- WHAT WAS JUST DONE ----

const FLIP = /^(?:(?:no|nope|actually|sorry|wait|oh)\b[,.\s]*)*(?:i meant\s+|make (?:it|that)\s+|it'?s\s+|in the\s+|at\s+)*(am|pm|a\.m\.?|p\.m\.?|morning|evening|afternoon|night)[.!]*$/i;

/** One more of what was just saved, on another day or at another hour. Null when it had no day of its own: the day he says is the first one's. */
async function oneMore(about: { of: string; id: string }, words: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const to = when(words, desk.today), save = async (e: ParsedEntity) => { const got = await c.planned(e); return got ? doing({ kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }) : null; };
  if (about.of === "event") {
    const ev = (await desk.events()).find((e) => e.id === about.id), d = ev?.data;
    if (!ev || !d) return null;
    if (d.recurrence === "weekly" && to.day && !to.clock) return changing(`make it every ${[...new Set([...weekdaysOf(d), new Date(`${to.day}T12:00:00`).getDay()])].sort((a, b) => a - b).map((n) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][n]!).join(" and ")}`, text, desk, c);
    const at = repeats(ev) ? null : landing(d, words, desk.today);
    return at && (at.date !== d.date || at.start !== d.start) ? save({ kind: "event", title: d.title, date: at.date, start: at.start, ...(at.end ? { end: at.end } : {}), ...(isAllDay(d) ? { allDay: true } : {}), ...(d.location ? { location: d.location } : {}), confident: true, raw: `${d.title} ${words}`, inferred: [] }) : null;
  }
  const t = (await desk.tasks()).find((x) => x.id === about.id);
  return t && to.day && !to.clock && !t.data.reminder && t.data.due && t.data.due !== to.day ? save({ kind: "task", title: t.data.text, date: to.day, confident: true, raw: `${t.data.text} ${words}`, inferred: [] }) : null;
}

/** ONE MORE OF SOMETHING HE HAS, ON ANOTHER DAY (onceMore.ts): the same name, hour, length, place, person and area, unless he says another hour. Nothing by that name on his
 *  calendar, and it is a line like any other. */
export async function onceMore(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const r = c.pin || c.about ? null : readOnceMore(text);
  if (!r) return null;
  const today = desk.today, events = await desk.events();
  const soonest = (rows: readonly EventItem[]) => { const at = (e: EventItem) => (repeats(e) ? nextOccurrence(e.data, today) ?? e.data.date : e.data.date), ahead = rows.filter((e) => at(e) >= today).sort((a, b) => at(a).localeCompare(at(b))); return ahead[0] ?? [...rows].sort((a, b) => b.data.date.localeCompare(a.data.date))[0]; };
  const copy = async (ev: EventItem): Promise<{ at: { date: string; start: string; end?: string }; act?: ProposalContent } | null> => {
    const d = ev.data, on = repeats(ev) ? nextOccurrence(d, today) ?? d.date : d.date, week = WEEK_ON.test(r.when.trim());
    // A week on from the one it is. From one that is over, it is the same day of the coming week.
    const from = on >= today ? on : addDays(today, ((new Date(`${on}T12:00:00`).getDay() - new Date(`${today}T12:00:00`).getDay() + 7) % 7) || 7), to = week ? { date: on >= today ? addDays(on, 7) : from, start: d.start, ...(d.end ? { end: d.end } : {}) } : landing({ date: on, start: d.start, ...(d.end ? { end: d.end } : {}) }, r.when, today);
    if (!to) return null;
    // "Practice again next Monday", with practice on this one: the one after it.
    const at = to.date === on && /\bnext\b/i.test(r.when) ? { ...to, date: addDays(to.date, 7) } : to;
    if (events.some((e) => e.data.title.toLowerCase() === d.title.toLowerCase() && e.data.start === at.start && occursOn(e.data, at.date))) return { at };
    const got = await c.planned({ kind: "event", title: d.title, date: at.date, start: at.start, ...(at.end ? { end: at.end } : {}), ...(isAllDay(d) ? { allDay: true } : {}), ...(d.location ? { location: d.location } : {}), confident: true, raw: text, inferred: [] });
    if (!got?.plan.result) return null;
    const [areas, people] = await Promise.all([desk.areas(), desk.people()]), area = areas.find((a) => a.id === d.category), who = people.find((p) => p.id === d.personId);
    return { at, act: { kind: "save", plan: [{ ...got.plan, result: { ...got.plan.result, ...(area ? { category: area.id } : {}), ...(who ? { personId: who.id } : {}), ...(d.projectId ? { projectId: d.projectId } : {}) } }], names: { ...got.names, ...(area ? { [area.id]: area.data.name } : {}), ...(who ? { [who.id]: who.data.name } : {}) } } };
  };
  const there = (ev: EventItem, at: { date: string; start: string }): Read => tell(lineCase(`${ev.data.title} Is on Your Calendar Then Already \u00b7 ${slotWords(at)}`), [{ kind: "event", id: ev.id, label: ev.data.title }]);
  const of = async (rows: readonly EventItem[]): Promise<Read | null> => {
    const names = [...new Map(rows.map((e) => [e.data.title.toLowerCase(), e.data.title] as const)).keys()], each = names.map((n) => soonest(rows.filter((e) => e.data.title.toLowerCase() === n))!);
    if (each.length === 1) { const got = await copy(each[0]!); return !got ? null : got.act ? doing(got.act) : there(each[0]!, got.at); }
    const options = (await Promise.all(each.slice(0, CHOOSE).map(async (e) => { const got = await copy(e); return got?.act ? { key: e.id, label: e.data.title, sub: slotWords(got.at), act: keepAct(got.act) } : null; }))).filter((x): x is NonNullable<typeof x> => !!x);
    return options.length ? { kind: "choose", title: "Which One?", lines: ["Nothing saved yet"], options } : null;
  };
  if (!r.name) {
    const last = c.last.moved ? { of: "event", id: c.last.moved.id } : c.last.saved ? { of: c.last.saved.of, id: c.last.saved.id } : null, made = last ? await oneMore(last, r.when, text, desk, c) : null;
    if (made) return made;
    const shown = lastShown(c.history, ["event"]).flatMap((s) => events.filter((e) => e.id === s.id)), got = shown.length ? await of(shown) : null;
    // Nothing of his stands before it, so there is nothing for it to be the same as.
    return got ?? { kind: "unsure", otherwise: { kind: "question", title: "The Same as What?", fill: "", lines: ["Nothing saved yet"] } };
  }
  const people = await desk.people(), says = r.name, own = (rows: readonly EventItem[]) => rows.filter((e) => itsOwnName(says, e.data.title, people, today) || namedBy(says, e.data.title)?.exact), whose = peopleSaid(lower(says), people).length > 0 && !/\s(?:with|for)\s/i.test(says);
  const hits = own(events), rows = hits.length ? hits : whose && /\bsame\s+time\b/i.test(text) ? events.filter((e) => !!namedBy(says, e.data.title)) : [];
  if (r.another) return rows.length && !when(r.when, today).clock ? reading(`${soonest(rows)!.data.title} ${r.when}`, desk, { ...c, asSaid: true }, `${soonest(rows)!.data.title} ${r.when}`) : rows.length ? of(rows) : reading(`${says} ${r.when}`, desk, { ...c, asSaid: true }, `${says} ${r.when}`);
  return rows.length ? of(rows) : null;
}

/** "Actually 5:30", "no, pm", "make it Thursday", "at 5", said right after something was moved or saved: that same thing again. */
async function sameThingAgain(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  if (c.part || readComesBack(text)) return null;
  const { moved, saved } = c.last, today = desk.today;
  // "Buy eggs", and then "Tuesday" and nothing else: that is the day for it.
  const flip = FLIP.exec(oneShot(text)), again = readMoveAgain(text) ?? justWhen(text, today);
  if (!flip && !again) return null;
  const about = moved ? { of: "event" as const, id: moved.id } : saved ? { of: saved.of, id: saved.id } : null;
  if (!about) return null;
  // "Practice Monday at 5", and then "and Wednesday": one more of it, never the first one moved.
  const more = again && /^(?:(?:oh|ok(?:ay)?|yeah)[,\s]+)*(?:and|also|plus)\b/i.test(c.history.at(-1)?.data.text.trim() ?? "") ? await oneMore(about, again, text, desk, c) : null;
  if (more) return more;
  if (about.of === "event") {
    const ev = (await desk.events()).find((e) => e.id === about.id);
    if (!ev || (repeats(ev) && isAllDay(ev.data))) return null;
    const to = flip ? otherHalf(ev, flip[1]!) : landing(ev.data, again!, today);
    if (!to) return null;
    return doing(moveOf(ev, to, repeats(ev) ? { scope: "all", on: ev.data.date } : undefined));
  }
  const t = (await desk.tasks()).find((x) => x.id === about.id);
  if (!t || t.data.done) return null;
  if (flip) {
    const time = t.data.reminder?.time;
    if (!time) return null;
    const h = Number(time.slice(0, 2)), pm = /^(?:pm|p\.m|evening|afternoon|night)/i.test(flip[1]!);
    return h >= 12 === pm ? null : doing(remindAt(t, { time: minToHHMM(((h + 12) % 24) * 60 + Number(time.slice(3))), date: repeatRuleOf(t.data.reminder!).kind === "once" ? t.data.reminder!.startDate ?? t.data.due ?? today : null }, desk));
  }
  return moveTask(t, again!, desk);
}
/** "On Tuesday", "at 5 instead", and nothing else in it. "At 5 remind me to call Kim" and "on second thought, remind me at 5" are not that: each moved what was just
 *  saved, because it began with "at" or "on" (27 December 2026). */
function justWhen(text: string, today: string): string | null {
  const bare = lower(oneShot(text)).replace(/^on\s+second\s+thoughts?\b/, " ").replace(/\b(?:actually|instead|then|please|rather|maybe|ok|okay|sorry|better|works|is\s+(?:better|fine|good)|for\s+(?:me|us))\b|,/g, " ").replace(/\s+/g, " ").trim(), w = bare ? when(bare, today) : null;
  return w && (w.day || w.clock) && onlyWhen(bare, today) ? bare : null;
}
/** A DATE PUT RIGHT (putRight.ts): "the due date is this upcoming Friday, not tomorrow", "those are due Monday", "wrong day, it's Friday", "it's at 5, not 6".
 *
 *  The day he says is wrong is the one that says which he means. What the last turn put there on that day is changed, and nothing it put on another day. Put there
 *  a few lines ago, it is still the one when nothing else of his is on that day. Anything else is asked, by name, and nothing is changed until he says. */
export async function puttingRight(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const today = desk.today, p = c.pin || c.about ? null : readPutRight(text, today, c.last.made.length > 0);
  // "The dentist is actually at 4pm": with the dentist put there a few minutes ago, that is where it goes. Of anything else, it is read as it always was.
  const changed = !!p?.name && /\b(?:actually|really|supposed\s+to\s+be)\b/i.test(text) && whichNamed(p.name.replace(/^(?:the|my|our)\s+/i, ""), c.last.lately, (x) => x.title).filter((h) => h.exact || h.sure).length === 1;
  if (!p || readComesBack(text) || (p.name && !p.sure && !p.wrong && !changed) || (!p.right && !p.wrong && !c.last.made.length)) return null;
  // The day it is not can be one that has gone, and a late one is on it.
  const gone = !p.wrong ? null : /^yesterday$/i.test(p.wrong) ? addDays(today, -1) : readWhen(lower(p.wrong), today).day, was = typeof gone === "string" ? gone : gone?.past ? gone.iso : null;
  const wrong = p.wrong ? { ...when(p.wrong, today), ...(was ? { day: was } : {}) } : null, right = p.right ? when(p.right, today) : null, weekday = p.wrong ? /^(?:on\s+)?(?:sun|mon|tues|wednes|thurs|fri|satur)day$/i.test(p.wrong.trim()) : false;
  // Up past midnight, "tomorrow" is the day he called tomorrow before he stopped (when.ts, sameNight).
  const days = wrong?.day ? [wrong.day, ...(desk.now < "05:00" && /\b(?:tomorrow|tonight|today)\b/i.test(p.wrong!) ? [addDays(wrong.day, -1)] : [])] : [];
  const onDay = (d: string | undefined | null) => !!d && (days.includes(d) || (weekday && Math.abs(daysBetween(d, wrong!.day!)) === 7));
  const atClock = (t: string | undefined | null) => !!t && !!wrong?.clock && (t === wrong.clock || (!/[ap]\.?m|noon|midnight/i.test(p.wrong!) && minutesBetween(wrong.clock, t) % 720 === 0));
  const dayOf = (t: TaskItem) => { const r = t.data.reminder; return !r ? t.data.due : repeatRuleOf(r).kind === "once" ? r.startDate ?? t.data.due : nextRing(r, today, desk.now)?.date; };
  const fits = (r: Row) => !wrong || ((!wrong.day || onDay(r.of === "task" ? dayOf(r.t) : r.ev.data.date)) && (!wrong.clock || atClock(r.of === "task" ? r.t.data.reminder?.time : r.ev.data.start)));
  type Row = { of: "task"; t: TaskItem } | { of: "event"; ev: EventItem };
  const id = (r: Row) => (r.of === "task" ? r.t.id : r.ev.id), title = (r: Row) => (r.of === "task" ? r.t.data.text : r.ev.data.title);
  const tasks = open(await desk.tasks()).filter((t) => !isBillTask(t)), events = p.of === "due" ? [] : (await desk.events()).filter((e) => !repeats(e) && e.data.date >= addDays(today, -1));
  const pool: Row[] = [...tasks.map((t): Row => ({ of: "task", t })), ...events.map((ev): Row => ({ of: "event", ev }))];
  const change = (r: Row): Read | null => { if (!p.right) return null; if (r.of === "task") return moveTask(r.t, p.right, desk); const to = landing(r.ev.data, p.right, today); return to ? doing(moveOf(r.ev, to)) : null; };
  const already = (r: Row) => !!right?.day && !right.clock && (r.of === "task" ? dayOf(r.t) : r.ev.data.date) === right.day;
  const whenIts = (r: Row): Read => ({ kind: "question", title: r.of === "task" ? "When Is It Due?" : "When Is It?", fill: `Move ${title(r)} to `, lines: [title(r), "Nothing Changed Yet"] });
  // Said on a Thursday, Friday IS tomorrow. "Friday, not tomorrow" is a Friday and not that one, which is the week after, and that is his to say.
  const twice = !!right?.day && !right.clock && right.day === wrong?.day && !wrong.clock, after = twice ? addDays(right!.day!, 7) : "";
  const act = (rows: readonly Row[]): Read | null => {
    if (!p.right) return rows.length === 1 ? whenIts(rows[0]!) : null;
    if (twice) {
      const moves = rows.map((r) => (r.of === "task" ? moveTask(r.t, `${Number(after.slice(5, 7))}/${Number(after.slice(8))}/${after.slice(0, 4)}`, desk) : doing(moveOf(r.ev, { date: after, start: r.ev.data.start, ...(r.ev.data.end ? { end: r.ev.data.end } : {}) })))), jobs = moves.flatMap((r) => (r?.kind === "do" ? r.jobs : []));
      const all: ProposalContent | undefined = rows.length === 1 ? jobs[0]?.content : rows.every((r) => r.of === "task" && !r.t.data.reminder) ? { kind: "edit", of: "task", items: rows.map((r) => ({ id: id(r), title: title(r) })), set: { act: "due", due: after } } : undefined;
      return all ? { kind: "choose", title: `${weekdayShortDate(right!.day!)} Is ${right!.day === addDays(today, 1) ? "Tomorrow" : "the Same Day"}`, lines: [...rows.slice(0, CHOOSE).map(title), "Nothing Changed Yet"], options: [{ key: "after", label: `Move ${rows.length > 1 ? "Them" : "It"} to ${weekdayShortDate(after)}`, act: keepAct(all) }] } : null;
    }
    const left = rows.filter((r) => !already(r));
    if (!left.length) return tell(`${rows.length > 1 ? "Those Are" : `${title(rows[0]!)} Is`} Already on ${weekdayShortDate(right!.day!)}\nNothing Changed`, rows.map((r) => ({ kind: r.of, id: id(r), label: title(r) })));
    if (left.length === 1) return change(left[0]!);
    // Several at once: a day for each of them. An hour is for one.
    if (!right?.day || right.clock) return null;
    if (left.every((r) => r.of === "task" && !r.t.data.reminder)) return doing({ kind: "edit", of: "task", items: left.map((r) => ({ id: id(r), title: title(r) })), set: { act: "due", due: right.day } });
    const each = left.map(change), jobs = each.flatMap((r) => (r?.kind === "do" ? r.jobs : []));
    return jobs.length === left.length ? { kind: "do", jobs } : null;
  };
  /** Which one, by name. With several on that day and the day plain, all of them is one tap too. */
  const ask = async (rows: readonly Row[]): Promise<Read | null> => {
    if (!p.right) return { kind: "question", title: "Which One, and When?", fill: "Move … ", lines: [...rows.slice(0, CHOOSE).map(title), "Nothing Changed Yet"] };
    const tks = [...rows].sort((a, b) => Number(fits(b)) - Number(fits(a))), opts: AskOption[] = [];
    for (const r of tks.slice(0, CHOOSE)) { const got = change(r), one = got?.kind === "do" ? got.jobs[0]!.content : null; if (!one) continue; const o = r.of === "task" ? await taskRow(r.t, desk, one) : { key: r.ev.id, label: r.ev.data.title, sub: slotWords(r.ev.data), act: keepAct(one) }; if (o) opts.push(o); }
    const same = tks.filter(fits), all = wrong && same.length > 1 && opts.length < CHOOSE && right?.day && !right.clock && same.every((r) => r.of === "task" && !r.t.data.reminder) ? act(same) : null;
    if (all?.kind === "do") opts.push({ key: "all", label: same.length === 2 ? "Both of Them" : `All ${same.length} of Them`, act: keepAct(all.jobs[0]!.content) });
    return opts.length ? { kind: "choose", title: right?.day ? `Which One Is ${p.of === "due" ? "Due " : "on "}${weekdayShortDate(right.day)}?` : "Which One?", options: opts, lines: ["Nothing Changed Yet"] } : null;
  };

  // He named it.
  if (p.name) {
    const q = p.name.replace(/^(?:the|my|our)\s+/i, ""), named_ = whichNamed(q, tasks, (t) => t.data.text), evs = p.of === "due" ? [] : eventsNamed(q, events, today);
    const hits: Row[] = [...named_.map((h): Row => ({ of: "task", t: h.row })), ...evs.map((h): Row => ({ of: "event", ev: h.ev }))], on = hits.filter(fits), of = on.length ? on : hits;
    // "Kim's birthday is January 5, not January 6" can be news. With nothing said of a due date it is about something of his only on the day he says is wrong.
    if (!p.sure && p.of === "any" && !on.length) return null;
    // "The game is Friday, not tomorrow", "Marco's deadline is Friday": one that only mentions it is asked, never moved.
    const itself = (r: Row) => !!namedBy(q, title(r))?.exact || !!namedBy(q, title(r).split(/\s(?:about|for|to|at|on|before|after|from|re|regarding|because)\s/i)[0]!)?.sure;
    if (of.length === 1 && !itself(of[0]!)) return ask(of);
    if (of.length === 1) return act(of);
    if (of.length) return ask(of);
    if (!p.sure || !p.right || !/^\p{L}/u.test(q)) return null;
    // A bill, a project or a goal by that name has a due day of its own, read where those are.
    const elsewhere = [...(await desk.bills()).map((b) => b.data.vendor), ...(await desk.projects()).map((x) => x.data.title), ...(await desk.goals()).map((x) => x.data.title)].some((n) => namedBy(q, n));
    if (elsewhere) return p.of === "due" && !c.asSaid ? reading(`make ${q} due ${p.right}`, desk, { ...c, asSaid: true }, `make ${q} due ${p.right}`) : null;
    return right?.day ? { kind: "unsure", otherwise: { kind: "choose", title: lineCase(`I can't find ${titleCase(q)} in your tasks`), lines: [NOTHING], options: [{ key: "add", label: `Add It as a Task for ${weekdayShortDate(right.day)}`, act: keepAct({ kind: "create_task", text: titleCase(q), due: right.day }) }], quiet: true } } : null;
  }
  const from = (list: LineContext["last"]["made"]) => pool.filter((r) => list.some((x) => x.id === id(r))), made = from(c.last.made), of = made.filter(fits), kinds = new Set(of.map((r) => r.of));
  if (of.length && kinds.size === 1 && (kinds.has("task") || of.length === 1)) return act(of);
  if (of.length) return ask(of);
  if (!wrong) {
    // Said of nothing just done: the one task the two of them were on about, or he is asked which.
    if (!p.sure || p.of !== "due") return null;
    const shown = lastShown(c.history, ["task"]), on = pool.filter((r) => shown.some((x) => x.id === id(r)));
    return on.length === 1 ? act(on) : on.length ? ask(on) : tasks.length ? ask([...tasks].sort(bySoonest).map((t): Row => ({ of: "task", t }))) : null;
  }
  // What it put there is on the right day already: he is told, and nothing else of his is touched.
  if (made.length && made.every(already)) return act(made);
  const rest = pool.filter(fits), lately = from(c.last.lately);
  if (rest.length === 1 && lately.some((r) => id(r) === id(rest[0]!))) return act(rest);
  // "It's Monday, not tomorrow", with nothing just put there it could be about, is only talk.
  if (!p.sure && !made.length && !lately.some(fits)) return null;
  if (rest.length) return ask([...rest, ...made.filter((r) => r.of === "task" && !dayOf(r.t))]);
  // Nothing of his is on that day. One thing just added with no day at all is what he is giving a day to; on some other day, he is asked.
  if (made.length) return made.length === 1 && made[0]!.of === "task" && !dayOf(made[0]!.t) ? act(made) : ask(made);
  // "I said Friday not Thursday", said of nothing he was just doing, can be about anything he said to anyone.
  if (p.of !== "due" && !lately.length && /^(?:\W*\w+[,\s]+){0,2}i\s+(?:said|meant)\b/i.test(text.trim())) return null;
  return p.sure ? tell(`Nothing on Your List Is ${p.of === "due" ? "Due" : "on"} ${wrong.day ? weekdayShortDate(wrong.day) : "Then"}\n${NOTHING}`) : null;
}
function otherHalf(ev: EventItem, word: string) {
  const h = Number(ev.data.start.slice(0, 2)), pm = /^(?:pm|p\.m|evening|afternoon|night)/i.test(word);
  if (h >= 12 === pm) return null;
  const by = pm ? 720 : -720;
  return shiftFitsDay(ev.data.start, ev.data.end, by) ? { date: ev.data.date, start: addMinutes(ev.data.start, by), ...(ev.data.end ? { end: addMinutes(ev.data.end, by) } : {}) } : { date: ev.data.date, start: addMinutes(ev.data.start, by) };
}
/** The day it is on now, never one that has gone: a reminder's own day, else the one it is due. None: it has no day, or that day has gone. */
function keptDay(t: TaskItem, desk: Pick<Desk, "today" | "now">): string | undefined {
  const r = t.data.reminder, own = !r ? t.data.due : repeatRuleOf(r).kind === "once" ? r.startDate ?? t.data.due : nextRing(r, desk.today, desk.now)?.date;
  return own && own >= desk.today ? own : undefined;
}
const ownDay = (t: TaskItem, desk: Pick<Desk, "today" | "now">): string => keptDay(t, desk) ?? desk.today;
/** A reminder's new time: a one-off or an unscheduled one takes the day too, a daily one only its clock. */
function remindAt(t: TaskItem, to: { time: string; date: string | null }, desk: Pick<Desk, "today" | "now">): ProposalContent {
  const r = t.data.reminder, once = !r || r.scheduleKind === "unscheduled" || repeatRuleOf(r).kind === "once";
  const today = desk.today, date = to.date ?? (once ? ownDay(t, desk) : null), from = date && r && !once ? movedFrom(r, { date, time: to.time }, today, desk.now) : r?.startDate ?? t.data.due ?? date;
  return { kind: "edit", of: "task", items: [{ id: t.id, title: t.data.text }], set: { act: "remind", time: to.time, ...(date ? { date, from: from! } : {}) } };
}
/** A task given a new day, or a clock: a day is when it is due, a clock is when it rings. */
function moveTask(t: TaskItem, words: string, desk: Desk): Read | null {
  // One that has been moved already keeps the hour it was moved to.
  const r = t.data.reminder, single = !r || repeatRuleOf(r).kind === "once", from = { date: ownDay(t, desk), start: (r && single ? effectiveTime(r, ownDay(t, desk)) : r?.time) || "12:00" };
  const w = when(words, desk.today), by = /^\d+ (?:minutes|days) (?:later|earlier)$/.test(lower(words)), due = w.day || w.clock ? null : matchDue(lower(words), desk.today), to = due ? { date: due.iso, start: from.start } : landing(from, words, desk.today);
  if (!to) return null;
  if (w.clock || (by && /minutes/.test(words))) {
    // An hour that has gone today rings nobody: the other half of the day if he did not say which, else he is told.
    const gone = single && (w.day ?? ownDay(t, desk)) === desk.today && to.start <= desk.now, later = gone && w.clock && to.start < "12:00" && !/\d\s*a\.?m\b/i.test(words) ? addMinutes(to.start, 720) : null;
    // One with no day of its own left goes off the next time that hour comes.
    if (gone && !(later && later > desk.now) && !w.day && !keptDay(t, desk)) return doing(remindAt(t, { time: to.start, date: addDays(desk.today, 1) }, desk));
    if (gone && !(later && later > desk.now)) return tell(`${clockOf(to.start)} Has Passed\n${NOTHING}`, [{ kind: "task", id: t.id, label: t.data.text }]);
    return doing(remindAt(t, { time: later ?? to.start, date: w.day ?? null }, desk));
  }
  if (r && r.time) return doing(remindAt(t, { time: single ? from.start : effectiveTime(r, movedFrom(r, { date: to.date, time: r.time }, desk.today, desk.now)), date: to.date }, desk));
  return doing({ kind: "edit", of: "task", items: [{ id: t.id, title: t.data.text }], set: { act: "due", due: to.date } });
}

/** What he says about what was just done (justDone.ts): the one he means is a line of the last few minutes that says it was done, and it is that line that is put
 *  right or taken back. Null: he is not on about any of them, and it is read as a new line. */
/** MORE FOR THE NOTE HE JUST MADE (31 December 2026): "add pizza to that note", "add pizza to it", and then "and salad". The note is the one the last few
 *  minutes made or wrote in; "that note" with none just done is the last one shown. "Add buy cones to my list" is still his list. */
const TO_NOTE = /^(?:please\s+)?(?:(?:add|put|write|stick|throw|include)\s+(?:in\s+)?(\S.*?)\s+(?:to|in|on|into|onto)\s+(?:(that|this|the)\s+(?:same\s+)?note|(it|that|there))(?:\s+(?:too|also|as\s+well|please))?|(?:add|put|write)\s+(?:to|in|on)\s+(?:(that|this|the)\s+note|(it|that|there))\s*[:,]?\s+(\S.*?))[.!]*$/i;
const MORE_FOR = /^(?:and|also|plus)\s+(?:(?:add|put)\s+)?(\S.*?)(?:\s+(?:too|also|as\s+well))?[.!]*$|^(?:add|put)\s+(\S.*?)\s+(?:too|also|as\s+well)[.!]*$/i;
async function moreForNote(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const m = TO_NOTE.exec(text.trim()), more = m ? null : MORE_FOR.exec(text.trim()), named = !!(m?.[2] ?? m?.[4]), words = (m?.[1] ?? m?.[6] ?? more?.[1] ?? more?.[2] ?? "").trim();
  if (!words || /^(?:it|that|this|them|a|the)$/i.test(words) || readQuestion(text)) return null;
  const now = Date.parse(c.history.at(-1)?.data.ts ?? "") || Date.now(), turn = new Set(lastTurn(c.history).map((x) => x.id));
  const done = c.history.slice(0, -1).flatMap((x) => { const a = askOf(x), act = actOf(a?.act); return a?.state === "done" && act && now - a.at <= LAST_FOR_MS ? [{ here: turn.has(x.id), act, refs: x.data.provenance?.refs ?? [] }] : []; });
  // "And salad" is more of it only right after something went into a note. "That note" is the last one, whatever was done since.
  const near = more ? done.filter((d) => d.here && d.act.kind === "add_to_note") : named ? done : done.filter((d) => d.here);
  const refs = [...new Map((more || named ? near.flatMap((d) => d.refs.filter((r) => r.kind === "note")) : near.flatMap((d) => d.refs)).map((r) => [r.id, r] as const)).values()];
  const it = named ? refs.at(-1) ?? lastShown(c.history, ["note"])[0] : refs.length === 1 ? refs[0] : undefined;
  if (it?.kind !== "note") return null;
  // An order, or a thing with its own day or hour, said after it is a thing of its own.
  if (more && (sureTask(words) || readWhen(lower(words), desk.today).time)) return null;
  const note = (await desk.notes()).find((n) => n.id === it.id && !n.data.deletedAt);
  return note ? doing({ kind: "add_to_note", id: note.id, title: note.data.title || "Untitled", lines: [capital(words)] }) : null;
}

/** "Spent 42 on gas", said again a minute later: the same one, or another of the same. He is asked, and "another 42 on gas" says it. */
async function spentAgain(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const two = /\b(?:another|again|a\s+second)\b/i.test(text), said = text.replace(/\b(?:another|a\s+second)\s+(?=\$?\d)/i, "").replace(/\s+again(?=[.!]*$)/i, ""), e = classifyLine(said, desk.today, c.ctx);
  if (!e.expense) return null;
  const now = Date.parse(c.history.at(-1)?.data.ts ?? "") || Date.now(), key = (x: { amountCents: number; merchant: string }) => `${x.amountCents}|${x.merchant.trim().toLowerCase()}`;
  const had = c.history.slice(0, -1).some((x) => { const a = askOf(x), act = actOf(a?.act); return a?.state === "done" && now - a.at <= LAST_FOR_MS && act?.kind === "save" && act.plan.some((p) => p.result?.expense && key(p.result.expense) === key(e.expense!) && (p.result.date ?? desk.today) === (e.date ?? desk.today)); });
  if (!had && said === text) return null;
  const got = await c.planned(e);
  if (!got) return null;
  const act: ProposalContent = { kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) };
  return !had || two ? { kind: "do", jobs: [mine(act)] } : { kind: "choose", title: "Already Saved a Moment Ago", lines: [`${got.plan.title} · Nothing Saved Twice`], options: [{ key: "again", label: "Save Another", act: keepAct(act) }] };
}

/** "That was for the team", "it was at Home Depot, not Lowes", "that was yesterday": about the one purchase he just said (spendFix.ts). */
function aboutSpend(text: string, desk: Desk, c: LineContext): Read | null {
  const fix = c.part ? null : readSpendFix(text, desk.today), its = fix ? lastTurn(c.history).flatMap((m) => (askOf(m)?.state === "undone" ? [] : m.data.provenance?.refs ?? [])) : [], x = its.length === 1 && its[0]!.kind === "expense" ? its[0]! : null;
  if (!fix || !x || ("not" in fix && fix.not && !namedBy(fix.not, x.label))) return null;
  const set: RecordSet = "for" in fix ? { act: "note", add: titleCase(fix.for) } : "at" in fix ? { act: "rename", to: titleCase(fix.at) } : "on" in fix ? { act: "due", due: fix.on } : { act: "amount", cents: fix.cents };
  return doing({ kind: "edit", of: "expense", items: [{ id: x.id, title: x.label }], set });
}

export async function aboutJustDone(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const more = c.pin || c.about ? null : (await moreForNote(text, desk, c)) ?? (await spentAgain(text, desk, c)) ?? aboutSpend(text, desk, c);
  if (more) return more;
  const r = c.pin || c.about ? null : readJustDone(text);
  if (!r || (r.do !== "undo" && readComesBack(text))) return null;
  const now = Date.parse(c.history.at(-1)?.data.ts ?? "") || Date.now(), told = c.history.slice(0, -1);
  const did = told.flatMap((m) => { const a = askOf(m), act = actOf(a?.act); return a && act && (a.state === "done" || a.state === "undone") && now - a.at <= LAST_FOR_MS ? [{ id: m.id, a, act, refs: m.data.provenance?.refs ?? [] }] : []; });
  const turn = new Set(lastTurn(c.history).map((m) => m.id)), last = did.filter((d) => turn.has(d.id)), fresh = last.filter((d) => d.a.state === "done"), one = fresh.length === 1 && fresh[0]!.refs.length === 1 ? fresh[0]! : null;
  const before = [...told].reverse().find((m) => m.data.role === "user")?.data.text.trim() ?? "";
  switch (r.do) {
    case "untick": {
      // Only right after something was ticked off, and only that.
      const ticked = fresh.filter((d) => (d.act.kind === "edit" && d.act.set.act === "done") || (d.act.kind === "update_task" && d.act.change.done));
      if (!ticked.length || ticked.length !== fresh.length || !ticked.every((d) => canUndo(d.a, now))) return null;
      // Said back as its own line, where it is only ticked. One that comes round went on to its next day, and only its own Undo puts that back.
      const ids = new Set(ticked.flatMap((d) => d.refs.filter((x) => x.kind === "task").map((x) => x.id))), rows = (await desk.tasks()).filter((t) => ids.has(t.id));
      if (rows.length && rows.length === ids.size && rows.every((t) => t.data.done && !t.data.recurrence && !t.data.reminder)) return doing({ kind: "edit", of: "task", items: rows.map((t) => ({ id: t.id, title: t.data.text })), set: { act: "reopen" } });
      return { kind: "do", jobs: [], undo: ticked.map((d) => d.id) };
    }
    case "redo": {
      const end = did.at(-1);
      if (end?.a.state !== "undone") return null;
      // What was taken back together comes back together.
      const all = end.a.plan ? did.filter((d) => d.a.state === "undone" && d.a.plan?.id === end.a.plan!.id && Math.abs(d.a.at - end.a.at) < 60_000) : [end];
      return { kind: "do", jobs: all.map((d) => mine(d.act)) };
    }
    case "undo": {
      const rows = did.filter((d) => canUndo(d.a, now) && (!r.added || d.act.kind === "save" || d.act.kind === "create_task")).flatMap((d) => d.refs.map((ref) => ({ d, ref }))), hits = whichNamed(r.name.replace(/^(?:the|my|our)\s+/i, ""), rows, (x) => x.ref.label), ids = new Set(hits.map((h) => h.row.ref.id));
      if (!hits.length) return /^\W*(?:\w+[,\s]+)?undo\b/i.test(text) ? tell(`${titleCase(r.name.replace(/^(?:the|my|our)\s+/i, ""))} Wasn't Changed Just Now\n${NOTHING}`) : null;
      if (ids.size > 1) return tell(`Which One? · ${[...new Set(hits.map((h) => h.row.ref.label))].slice(0, CHOOSE).join(" or ")}\n${NOTHING}`);
      // The newest thing done to it. One of several saved on one line goes by its own card, and the others stay.
      const { d, ref } = hits.at(-1)!.row;
      return d.refs.length === 1 ? { kind: "do", jobs: [], undo: [d.id] } : reading(`delete ${ref.label}`, desk, { ...c, asSaid: true }, `delete ${ref.label}`);
    }
    case "kind": {
      const ref = one?.refs[0], is = ref?.kind === "strand" || ref?.kind === "memory" ? "fact" : ref?.kind;
      if (!one || !ref || !canUndo(one.a, now) || !["task", "event", "note", "fact"].includes(is!) || r.to === "reminder" || r.to === "fact" || !(one.act.kind === "save" || one.act.kind === "create_task" || one.act.kind === "remember")) return null;
      if (is === r.to) return tell(lineCase(`${ref.label} is a ${r.to} already`) + `\n${NOTHING}`, [ref]);
      const said = one.a.plan ? ref.label : before.replace(/^(?:please\s+)?(?:note|task|to-?do|event)\s*[:,-]\s*/i, "") || ref.label, back = [one.id];
      if (r.to === "note") return { kind: "do", jobs: [mine(filedAs("note", is === "task" ? ref.label : said))], undo: back };
      const e = classifyLine(said, desk.today, c.ctx), day = e.date ?? (is === "task" ? (await desk.tasks()).find((t) => t.id === ref.id)?.data.due : is === "event" ? (await desk.events()).find((x) => x.id === ref.id)?.data.date : null) ?? undefined, title = is === "note" && e.title ? e.title : ref.label;
      if (r.to === "event" && !day) return { kind: "question", title: "When Is It?", fill: `${ref.label} `, lines: ["Nothing Changed Yet"] };
      const got = await c.planned(r.to === "event" ? { ...e, kind: "event", title, date: day!, start: e.start ?? "00:00", ...(e.start ? {} : { allDay: true }), confident: true } : { ...e, kind: "task", title, ...(day ? { date: day } : {}), start: undefined, end: undefined, allDay: undefined, confident: true });
      return got ? { kind: "do", jobs: [mine({ kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) })], undo: back } : null;
    }
    case "name": {
      // "Sorry, the haircut", under a change to the dentist: the haircut is the other one, and never the dentist's new name.
      const it = one?.refs[0], also = r.loose || r.from ? whichNamed(r.to.replace(/^(?:the|my|our)\s+/i, ""), did.flatMap((d) => d.refs).filter((x) => x.kind === it?.kind && x.id !== it?.id), (x) => x.label) : [];
      if (it && one && ["move_event", "edit", "cancel_events", "delete_tasks"].includes(one.act.kind) && new Set(also.map((h) => h.row.id)).size === 1 && (!r.from || namedBy(r.from, it.label))) return aboutJustDone(`not that one, ${also[0]!.row.label}`, desk, c);
      // "Change trash to Wednesday" is a day for it, and no name.
      if (onlyWhen(lower(r.to), desk.today)) return null;
      const people = await desk.people(), names = people.flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])]), seen = new Set<string>();
      const rows = [...fresh, ...(r.from || r.spelled ? did.filter((d) => d.a.state === "done").reverse() : [])].flatMap((d) => d.refs).filter((x) => (x.kind === "task" || x.kind === "event" || x.kind === "note") && !seen.has(x.id) && !!seen.add(x.id));
      const fits = rows.flatMap((x) => { const to = putName(x.label, r, names) ?? (r.loose && !r.known && /^\p{Lu}/u.test(r.to) ? putName(x.label, { to: r.to, spelled: true, loose: true }, names) : null); return to ? [{ x, ...to }] : []; }), near = fits.filter((f) => fresh.some((d) => d.refs.some((y) => y.id === f.x.id))), at = near.length === 1 ? near[0]! : fits.length === 1 ? fits[0]! : null;
      if (!at) return null;
      // How he spells a name is how it is read from now on (lesson.ts). "I meant Marco" is somebody else, and teaches nothing.
      const spelt = spellingFix(at.wrong, r.to, { said: !!r.spelled, people: names }), learn = spelt ? { learn: spellingLesson(spelt, at.x.label) } : {};
      if (at.x.kind === "note") return doing({ kind: "edit", of: "note", items: [{ id: at.x.id, title: at.x.label }], set: { act: "rename", to: at.title }, ...learn });
      const of = at.x.kind as "task" | "event", was = of === "task" ? (await desk.tasks()).find((t) => t.id === at.x.id)?.data.personId : (await desk.events()).find((e) => e.id === at.x.id)?.data.personId;
      // Whose it is goes with the name. Two people who answer to it name nobody.
      const who = people.filter((p) => namePatterns(p.data.name).some((re) => re.test(at.title))), old = people.find((p) => p.id === was), moved = who.length === 1 ? who[0]! : null;
      const person = (moved?.id ?? null) !== (was ?? null) && (moved || (old && namePatterns(old.data.name).some((re) => re.test(at.wrong)))) ? { id: moved?.id ?? null } : null;
      return doing({ kind: "correct", id: at.x.id, of, title: at.x.label, fix: { kind: "retitle", title: at.title, ...(person ? { personId: person.id } : {}) }, said: text, ...learn });
    }
    case "other": {
      // One he cancelled or deleted has nothing left to point at, and what it was is on the change itself.
      const sole = fresh.length === 1 ? fresh[0]! : null, gone = sole?.act.kind === "cancel_events" && sole.act.events.length === 1 ? { kind: "event", id: sole.act.events[0]!.id, label: sole.act.events[0]!.was.title } : sole?.act.kind === "delete_tasks" && sole.act.tasks.length === 1 ? { kind: "task", id: sole.act.tasks[0]!.id, label: sole.act.tasks[0]!.was.text } : null;
      const one = sole && (sole.refs.length === 1 || gone) ? sole : null, x = gone ?? one?.refs[0];
      if (!one || !x || !canUndo(one.a, now) || !["move_event", "edit", "cancel_events", "delete_tasks"].includes(one.act.kind)) return null;
      const rows = [...new Map([...did.flatMap((d) => d.refs), ...lastShown(told, ["task", "event"], true)].filter((y) => y.kind === x.kind && y.id !== x.id).map((y) => [y.id, y] as const)).values()];
      const them = r.name ? whichNamed(r.name.replace(/^(?:the|my|our)\s+/i, ""), rows, (y) => y.label).map((h) => h.row) : rows;
      if (!them.length) return null;
      if (them.length > 1) return { kind: "choose", title: "Which One?", lines: ["Nothing Changed Yet"], options: them.slice(0, CHOOSE).map((y) => ({ key: y.id, label: y.label, say: `not that one, ${y.label}`, pin: "" })) };
      // The same order, with the other one where this one was.
      const said = [...before.matchAll(/[\p{L}\p{N}'\u2019]+/gu)], own = new Set(meaning(x.label)), hit = said.filter((w) => meaning(w[0]).some((k) => own.has(k))), it = said.find((w) => /^(?:it|that|this)$/i.test(w[0]));
      const a = hit[0] ?? it, z = hit.at(-1) ?? it;
      if (!a || !z) return null;
      const line = `${before.slice(0, a.index)}${them[0]!.label}${before.slice(z.index! + z[0].length)}`, got = await reading(line, desk, { ...c, asSaid: true }, line);
      return got.kind === "do" ? { ...got, undo: [...(got.undo ?? []), one.id] } : null;
    }
    case "place": {
      const x = one?.refs[0];
      if (x?.kind !== "event" || onlyWhen(lower(r.to), desk.today) || /\b(?:hours?|minutes?|mins?|days?|weeks?|months?)\b|\d\s*[ap]\.?m\b/i.test(r.to)) return null;
      return doing({ kind: "edit", of: "event", items: [{ id: x.id, title: x.label }], set: { act: "place", to: capital(r.to) } });
    }
    case "again": {
      const about = c.last.moved ? { of: "event", id: c.last.moved.id } : c.last.saved ? { of: c.last.saved.of, id: c.last.saved.id } : null;
      const day = !about ? null : about.of === "event" ? (await desk.events()).find((e) => e.id === about.id)?.data.date : (await desk.tasks()).find((t) => t.id === about.id)?.data.due;
      if (!about || !day) return null;
      const to = addDays(day, r.days);
      return oneMore(about, `${Number(to.slice(5, 7))}/${Number(to.slice(8))}/${to.slice(0, 4)}`, text, desk, c);
    }
  }
}

/** "No, Josh Rudd", "I meant the cleats", said right after a save: about that save (paste/correction.ts). */
async function correcting(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const saved = c.last.saved, lead = !c.part && saved && !readComesBack(text) ? correctionLead(text) : null;
  // "Actually oat milk", right after "add eggs": in its place, or as well. With the AI on it is worked out, and with it off it is one tap, never a task called Actually Oat Milk.
  const swap = !c.part && saved?.of === "task" && !lead ? SWAP.exec(oneShot(text))?.[1]?.trim() : null;
  if (saved && swap && swap.split(/\s+/).length < 6 && !ON_SECOND.test(`actually ${swap}`) && !looksLikeQuestion(swap) && !readChatter(swap)) {
    const was = (await desk.tasks()).find((t) => t.id === saved.id), e = classifyLine(swap, desk.today, c.ctx), title = titleCase(swap);
    if (was && !was.data.done && e.kind === "task" && !e.date && !e.start && !e.bill && !e.expense)
      return { kind: "unsure", otherwise: { kind: "choose", title: lineCase(`${title}, Not ${was.data.text}?`), lines: ["Nothing Changed Yet"], options: [{ key: "swap", label: "Change It", act: keepAct({ kind: "correct", ...saved, fix: { kind: "retitle", title }, said: text }) }, { key: "both", label: "Add It Too", act: keepAct(filedAs("task", swap)) }] } };
  }
  if (!saved || !lead) return null;
  const people = (await desk.people()).map((p) => ({ id: p.id, name: p.data.name, ...(p.data.aliases?.length ? { aliases: p.data.aliases } : {}) }));
  const fix = resolveCorrection(lead, people);
  if (fix.kind === "unresolved") return { kind: "choose", title: "What Did You Mean?", options: keepAs(text), lines: ["I couldn't tell what to fix", "Nothing was saved"], quiet: true };
  return doing({ kind: "correct", ...saved, fix, said: text });
}

// ---- DELETE ----

/** "No reminder on that", "remove the reminder from practice": what rings for a thing, asked of it before anything in the line can be taken for a delete, for talk or for
 *  something to remember. "Don't remind me" is a way of talking anywhere but right under what was just done. */
async function quieting(asked: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  // "Delete the reminder", under an event: the event stays, and nothing rings for it.
  const its = /^(?:delete|remove|clear|kill|drop)\s+(?:the|that|this|my)\s+(?:reminder|alert)$/i.test(tidyAsk(asked)) && pointed("it", c.history, ["task", "event"])?.[0]?.kind === "event";
  const e = its ? { act: "pause" as const, on: false, query: "it", of: "reminder" as const } : readBell(asked);
  if (!e || (/^\W*(?:\w+,?\s+)*?(?:don['\u2019]?t|do\s+not|stop|quit)\s+remind(?:ing)?\s+me[.!]*$/i.test(asked.trim()) && !lastTurn(c.history).some((m) => askOf(m)?.state === "done"))) return null;
  return editing(e, text, desk, c);
}

/** Always a card, and never a task (his tiers; 22 December 2026, "Delete all my tasks." was saved as one). */
async function deleting(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const off = c.pin ? null : readOffIt(text) ?? readAway(text), del = off ? { kind: "one" as const, query: off } : readDelete(text), today = desk.today;
  if (!del) return null;
  if (del.kind === "other") {
    const day = readCancelDay(text.replace(/^\s*(?:please\s+)?(?:delete|remove|erase|clear(?:\s+out)?|wipe(?:\s+out)?)\b/i, "cancel"), today);
    if (day) return cancelDay(day, desk);
    const part = readCancelPart(text.replace(/^\s*(?:please\s+)?(?:delete|remove|erase|wipe(?:\s+out)?)\b/i, "clear"), today);
    if (part === "which") return { kind: "question", title: "Which Day Should I Clear?", fill: "clear my schedule ", lines: ["Nothing Was Changed"] };
    if (part) return cancelDay(part.day, desk, part);
    // "Empty my reminders list", "erase everything in my reminders": what there is, and a tap for each way.
    if (/\breminders?\b/i.test(del.what)) return clearing(text, desk, c.answer, { do: "clear", which: "some" });
    return tell("From here I can delete your tasks, or one thing by its name · Nothing was deleted");
  }
  const tasks = await desk.tasks();
  if (del.kind === "all") {
    const area = del.area ? (await desk.areas()).find((x) => x.data.name.toLowerCase() === del.area!.toLowerCase()) : undefined;
    if (del.area && !area) return tell("Which tasks? · Say all, done, late or an area's name · Nothing was deleted");
    const rows = tasksToDelete(tasks, del, today, area?.id);
    if (!rows.length) return tell("No tasks like that · Nothing was deleted");
    return doing({ ...deleteTasks(rows), ...(tasks.some((t) => t.data.bill || t.data.reminder) ? { stay: true as const } : {}) });
  }
  const shown = pointed(del.query, c.history, ["task", "event", "note", "person", "project", "goal", "bill"]);
  if (shown) {
    if (!shown.length) return tell("Which one? · Say its name · Nothing was deleted");
    const those = tasks.filter((t) => shown.some((s) => s.kind === "task" && s.id === t.id));
    if (those.length) return doing(deleteTasks(those, those.length === 1 ? (await desk.areas()).find((a) => a.id === those[0]!.data.category)?.data.name : undefined));
    return deleteShown(shown[0]!, desk);
  }
  // "Delete Friday from my calendar": what is on that day, as "clear Friday" asks it.
  const day = del.of === "event" ? readCancelDay(`cancel ${del.query}`, today) : null;
  return day ? cancelDay(day, desk) : deleteNamed(del.query, desk, c.pin, text, { ...del, part: c.part });
}
async function deleteShown(s: Shown, desk: Desk): Promise<Read> {
  if (s.kind === "event") {
    const ev = (await desk.events()).find((e) => e.id === s.id);
    if (!ev) return tell("That event is gone · Nothing was deleted");
    return doing(cancelOf(ev, "delete", repeats(ev) ? nextOccurrence(ev.data, desk.today) ?? undefined : undefined));
  }
  return doing({ kind: "delete_record", of: s.kind as DeletedOf, id: s.id, title: s.label });
}
/** "Delete the contact Kim", "delete team practice from my calendar": he said what kind of thing it is, so only those are looked at. Null: none of that kind fits. */
async function deleteOfKind(query: string, of: SaidKind, desk: Desk): Promise<Read | null> {
  const which = (options: AskOption[]): Read => ({ kind: "choose", title: "Which One?", lines: ["Nothing is deleted yet"], options });
  if (of === "task") {
    const tasks = await desk.tasks(), near = whichNamed(query, open(tasks), (t) => t.data.text), hits = (near.length ? near : whichNamed(query, tasks, (t) => t.data.text)).map((h) => h.row);
    return !hits.length ? null : hits.length > 1 ? whichTask(hits, desk, (t) => deleteTasks([t]), "Which One?", ["Nothing is deleted yet"]) : doing(deleteTasks(hits, (await desk.areas()).find((a) => a.id === hits[0]!.data.category)?.data.name));
  }
  if (of === "event") {
    const named = eventsNamed(query, await desk.events(), desk.today), cut = (n: (typeof named)[number]) => cancelOf(n.ev, "delete", repeats(n.ev) ? n.on : undefined);
    return !named.length ? null : named.length === 1 ? doing(cut(named[0]!)) : which(named.slice(0, CHOOSE).map((n) => ({ key: n.ev.id, label: n.ev.data.title, sub: slotWords({ ...n.ev.data, date: n.on }), act: keepAct(cut(n)) })));
  }
  const rows = of === "note" ? (await desk.notes()).filter((n) => !n.data.deletedAt).map((n) => ({ id: n.id, name: n.data.title || "Untitled" })) : of === "bill" ? (await desk.bills()).map((b) => ({ id: b.id, name: b.data.vendor }))
    : of === "person" ? (await desk.people()).map((p) => ({ id: p.id, name: p.data.name })) : (await (of === "goal" ? desk.goals() : desk.projects())).map((g) => ({ id: g.id, name: g.data.title }));
  const hits = whichNamed(query, rows, (r) => r.name).map((h) => h.row), gone = (r: { id: string; name: string }): ProposalContent => ({ kind: "delete_record", of, id: r.id, title: r.name });
  return !hits.length ? null : hits.length === 1 ? doing(gone(hits[0]!)) : which(hits.slice(0, CHOOSE).map((r) => ({ key: r.id, label: r.name, sub: DELETED_WORD[of], act: keepAct(gone(r)) })));
}
/** "Delete Kim", and Kim is a contact of his with a session on Sunday: which of the two is his to say. It was taken for the session (2 January 2027). Null: the name alone is nobody he has. */
async function deleteSomebody(query: string, desk: Desk): Promise<Read | null> {
  const q = lower(query).trim(), them = (await desk.people()).filter((p) => { const n = lower(p.data.name).trim(); return n === q || n.split(/\s+/)[0] === q; });
  if (!them.length) return null;
  const events = eventsNamed(query, await desk.events(), desk.today), tasks = whichNamed(query, open(await desk.tasks()), (t) => t.data.text).map((h) => h.row);
  const person = (p: (typeof them)[number]): ProposalContent => ({ kind: "delete_record", of: "person", id: p.id, title: p.data.name });
  if (!events.length && !tasks.length && them.length === 1) return doing(person(them[0]!));
  return { kind: "choose", title: "Which One?", lines: ["Nothing is deleted yet"], options: [
    ...them.map((p) => ({ key: p.id, label: p.data.name, sub: DELETED_WORD.person, act: keepAct(person(p)) })),
    ...events.map((n) => ({ key: n.ev.id, label: n.ev.data.title, sub: slotWords({ ...n.ev.data, date: n.on }), act: keepAct(cancelOf(n.ev, "delete", repeats(n.ev) ? n.on : undefined)) })),
    ...tasks.map((t) => ({ key: t.id, label: t.data.text, sub: "Task", act: keepAct(deleteTasks([t])) })),
  ].slice(0, CHOOSE) };
}
/** One thing by its name: his tasks, then the events ahead, then everything else that has a name. */
async function deleteNamed(query: string, desk: Desk, pin: string | undefined, text: string, said: { of?: SaidKind; whole?: string; part?: boolean } = {}): Promise<Read> {
  if (said.of && !pin) {
    const only = await deleteOfKind(query, said.of, desk);
    if (only) return only;
    // Nobody calls anything else a contact.
    if (said.of === "person") return tell(`I can't find ${titleCase(query)} in your contacts \u00b7 Nothing was deleted`);
    return deleteNamed(said.whole ?? query, desk, pin, text);
  }
  // "Delete milk, plumber and Jesse": said among his tasks, it is the task about Jesse, and nobody's card.
  const among = !!said.part && whichNamed(query, open(await desk.tasks()), (t) => t.data.text).length === 1, who = pin || among ? null : await deleteSomebody(query, desk);
  if (who) return who;
  const tasks = await desk.tasks(), today = desk.today;
  const areaName = async (t: TaskItem) => (await desk.areas()).find((a) => a.id === t.data.category)?.data.name;
  const openHits = whichNamed(query, open(tasks), (t) => t.data.text), hits = pin ? tasks.filter((t) => t.id === pin) : (openHits.length ? openHits : whichNamed(query, tasks, (t) => t.data.text)).map((h) => h.row);
  if (hits.length === 1) return doing(deleteTasks(hits, await areaName(hits[0]!)));
  if (hits.length) return whichTask(hits, desk, (t) => deleteTasks([t]), "Which One?", ["Nothing is deleted yet"]);
  const events = await desk.events(), named = eventsNamed(query, events, today).filter((n) => !pin || n.ev.id === pin);
  if (named.length === 1) return doing(cancelOf(named[0]!.ev, "delete", repeats(named[0]!.ev) ? named[0]!.on : undefined));
  if (named.length) return { kind: "choose", title: "Which One?", lines: ["Nothing is deleted yet"], options: named.slice(0, CHOOSE).map((n) => ({ key: n.ev.id, label: n.ev.data.title, sub: slotWords({ ...n.ev.data, date: n.on }), act: keepAct(cancelOf(n.ev, "delete", repeats(n.ev) ? n.on : undefined)) })) };
  const kinds: { of: DeletedOf; rows: { id: string; name: string }[] }[] = [
    { of: "note", rows: (await desk.notes()).filter((n) => !n.data.deletedAt).map((n) => ({ id: n.id, name: n.data.title || "Untitled" })) },
    { of: "project", rows: (await desk.projects()).map((p) => ({ id: p.id, name: p.data.title })) },
    { of: "goal", rows: (await desk.goals()).map((g) => ({ id: g.id, name: g.data.title })) },
    { of: "bill", rows: (await desk.bills()).map((b) => ({ id: b.id, name: b.data.vendor })) },
    { of: "person", rows: (await desk.people()).map((p) => ({ id: p.id, name: p.data.name })) },
  ];
  const told = factsNamed(query, await desk.facts());
  const found = kinds.flatMap((k) => whichNamed(query, k.rows, (r) => r.name).map((h) => ({ of: k.of, ...h.row }))).filter((x) => !pin || x.id === pin);
  if (!found.length && told.length) return forgetOne(told);
  if (found.length === 1) return doing({ kind: "delete_record", of: found[0]!.of, id: found[0]!.id, title: found[0]!.name });
  if (found.length) return { kind: "choose", title: "Which One?", lines: ["Nothing is deleted yet"], options: found.slice(0, CHOOSE).map((x) => ({ key: x.id, label: x.name, sub: DELETED_WORD[x.of], act: keepAct({ kind: "delete_record", of: x.of, id: x.id, title: x.name }) })) };
  // "Delete practice tomorrow", and there is none tomorrow: the next one is said.
  const next = readWhen(lower(query), today).day ? await nextFor(query, desk) : null;
  if (next) return tell(lineCase(`${next.said} · Next Is ${next.when}`) + "\nNothing Was Deleted", [next.ref]);
  // Deleted already: said, with the way back. He may have asked twice.
  const went = pin ? null : goneNamed(query, undefined, await goneThings(desk));
  if (went?.length === 1) return { kind: "choose", title: lineCase(`${went[0]!.title} Is Deleted Already`), lines: [`${goneSays(went[0]!)} · In the Trash`, "Nothing Was Changed"], options: [{ key: went[0]!.id, label: "Put Back", act: keepAct(restoreOf(went[0]!)) }, TRASH_DOOR], quiet: true };
  // It may be a chore ("delete old photos"). It is his to say so.
  return { kind: "choose", title: "What Did You Mean?", options: keepAs(text), lines: [`I can't find ${titleCase(query)} in your tasks, events or notes`, "Nothing was deleted"], quiet: true };
}

// ---- A THING HE DELETED, BACK AGAIN (getBack.ts; Dave, 28 December 2026: "Everything should be EASY for users") ----

const TRASH_DOOR: AskOption = { key: "trash", label: "Open the Trash", say: "open the trash", pin: "" }, TASKS_DOOR: AskOption = { key: "tasks", label: "Open All Tasks", say: "open all tasks", pin: "" };
const called = (query: string) => titleCase(query.replace(/^(?:an?|the|my)\s+/i, ""));
/** One that fits is put back at once, with its receipt and its Undo. Two are asked about. */
const putBack = (hits: readonly Gone[]): Read => (hits.length === 1 ? doing(restoreOf(hits[0]!))
  : { kind: "choose", title: "Which One?", lines: ["Nothing Is Put Back Yet"], options: hits.slice(0, CHOOSE).map((g) => ({ key: g.id, label: g.title, sub: goneSays(g), act: keepAct(restoreOf(g)) })) });
const reopenOf = (t: TaskItem): ProposalContent => ({ kind: "edit", of: "task", items: [{ id: t.id, title: t.data.text }], set: { act: "reopen" } });
/** "Bring back buy milk", "restore the camp ideas note", "I didn't mean to delete the dentist": what he deleted, by its name, out of the Trash. */
async function gettingBack(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  if (c.pin || c.part) return null;
  const want = readGetBack(text);
  if (!want) return null;
  const hits = goneNamed(want.query, want.of, await goneThings(desk));
  if (!hits.length) {
    // "Restore the deck" is a thing to do, and "bring back the plants reminder" a reminder that is turned off: read as they always were.
    if (!want.must) return null;
    if (desk.missed.has("trash")) return { kind: "unread", lists: ["trash"] };
    const tasks = await desk.tasks(), live = whichNamed(want.query, open(tasks), (t) => t.data.text).filter((h) => h.sure)[0]?.row, past = live ? undefined : whichNamed(want.query, tasks.filter((t) => t.data.done), (t) => t.data.text).filter((h) => h.sure)[0]?.row;
    // It was never deleted, or it was finished and not deleted: said, with the way on.
    if (live) return tell(lineCase(`${live.data.text} Is Still on Your List`) + "\nIt Was Not Deleted", [{ kind: "task", id: live.id, label: live.data.text, ...(live.data.reminder ? { as: "reminder" as const } : {}) }]);
    if (past) return { kind: "choose", title: lineCase(`${past.data.text} Is Finished, Not Deleted`), lines: [NOTHING], options: [{ key: past.id, label: "Mark Not Done", act: keepAct(reopenOf(past)) }, TASKS_DOOR], quiet: true };
    return tell(lineCase(`${called(want.query)} Is Not in the Trash`) + `\nWhat You Delete Is Kept There for 30 Days · ${NOTHING}`, [{ kind: "door", id: "set-trash", label: "Open Trash" }]);
  }
  if (want.reopens) {
    // A reminder of his by that name, turned off or gone by: that is the one "bring back" has always meant (onRecord).
    if (whichNamed(want.query, open(await desk.tasks()).filter((t) => !!t.data.reminder), (t) => t.data.text).some((h) => h.sure)) return null;
    // A finished one by the same name: which he means is his to say.
    const done = whichNamed(want.query, (await desk.tasks()).filter((t) => t.data.done), (t) => t.data.text).filter((h) => h.sure).slice(0, 2);
    if (done.length) return { kind: "choose", title: "Which One?", lines: ["Nothing Is Changed Yet"], options: [...done.map((h): AskOption => ({ key: h.row.id, label: h.row.data.text, sub: "Finished · Mark Not Done", act: keepAct(reopenOf(h.row)) })), ...hits.slice(0, CHOOSE - done.length).map((g): AskOption => ({ key: g.id, label: g.title, sub: goneSays(g), act: keepAct(restoreOf(g)) }))] };
  }
  return putBack(hits);
}
/** A NAME THAT IS NOT AMONG HIS LIVE THINGS IS LOOKED FOR WHERE IT WENT before he is told it cannot be found: deleted (the Trash), or finished. The answer
 *  says which, and carries the way back and the door. Null: it is in neither, and the caller says so as it always has. */
async function whereItWent(query: string, desk: Desk, o: { finished?: boolean; exactly?: boolean } = {}): Promise<Read | null> {
  const hits = goneNamed(query, undefined, await goneThings(desk), o);
  if (hits.length === 1) return { kind: "choose", title: lineCase(`${hits[0]!.title} Is in the Trash`), lines: [goneSays(hits[0]!), NOTHING], options: [{ key: hits[0]!.id, label: "Put Back", act: keepAct(restoreOf(hits[0]!)) }, TRASH_DOOR], quiet: true };
  if (hits.length) return { kind: "choose", title: lineCase(`${called(query)} Is in the Trash`), lines: ["Which One Should I Put Back?", NOTHING], options: hits.slice(0, CHOOSE).map((g) => ({ key: g.id, label: g.title, sub: goneSays(g), act: keepAct(restoreOf(g)) })), quiet: true };
  if (o.finished === false) return null;
  const past = whichNamed(query, (await desk.tasks()).filter((t) => t.data.done), (t) => t.data.text).filter((h) => h.sure)[0]?.row;
  return past ? { kind: "choose", title: lineCase(`${past.data.text} Is Finished`), lines: [NOTHING], options: [{ key: past.id, label: "Mark Not Done", act: keepAct(reopenOf(past)) }, TASKS_DOOR], quiet: true } : null;
}

/** A whole day called off is one card with every name on it. What repeats is left where it is, and said. */
/** Everything on a day by the same length, or to another day: each by its own rule, in one plan. A repeat moves for that day alone. */
async function movingDay(m: MoveDay, text: string, desk: Desk): Promise<Read> {
  const all = (await desk.eventsOn(m.day)).filter((e) => !isAllDay(e.data)), events = await desk.events(), rows = m.from ? all.filter((e) => e.data.start >= m.from! && e.data.start < m.till!) : all, when_ = `${weekdayShortDate(m.day)}${m.part ? ` ${titleCase(m.part)}` : ""}`;
  if (!rows.length) return tell(lineCase(`Nothing on Your Calendar ${when_} · Nothing Was Moved`));
  const jobs: PlanJob[] = [], stuck: string[] = [];
  for (const row of rows) {
    const ev = events.find((e) => e.id === row.id) ?? row, here = { ...ev.data, date: m.day }, to = m.to ? { date: m.to, start: here.start, ...(here.end ? { end: here.end } : {}) } : landing(here, m.by!, desk.today);
    if (!to) stuck.push(ev.data.title); else jobs.push({ content: repeats(ev) ? moveOf(ev, to, { scope: "one", on: m.day }) : moveOf(ev, to), own: true });
  }
  if (!jobs.length) return tell(lineCase(`${stuck.join(" and ")} Would Run Past Midnight · Nothing Was Moved`));
  // Latest first when the day slides later, so nothing lands on the one after it before that one has gone.
  if (!m.to && /later/.test(m.by ?? "")) jobs.reverse();
  return { kind: "do", jobs };
}
async function cancelDay(day: string, desk: Desk, part?: { from: string; to: string; label: string } | null): Promise<Read> {
  const all = (await desk.eventsOn(day)).filter((e) => !part || (!isAllDay(e.data) && e.data.start >= part.from && e.data.start < part.to)), rows = all.filter((e) => !repeats(e)), stay = all.length - rows.length;
  if (!rows.length && stay === 1) { const ev = (await desk.events()).find((e) => e.id === all[0]!.id)!; return doing(cancelOf(ev, "cancel", day)); }
  if (!rows.length) return tell((stay ? "Everything that day repeats · Say which one to call off" : part ? `Nothing on your calendar ${weekdayShortDate(day)} in the ${part.label.toLowerCase()}` : "Nothing scheduled that day") + " · Nothing was cancelled");
  return doing({ kind: "cancel_events", verb: "cancel", events: rows.map((e) => ({ id: e.id, was: eventFacts(e.data) })), ...(stay ? { stay } : {}) });
}

// ---- A NEW DAY OR TIME, OR CALLED OFF ----

/** What an event would look like after the change, from the day his words mean. */
const placedOn = (n: NamedEvent) => (repeats(n.ev) ? { ...n.ev.data, date: n.on } : n.ev.data);

/** "Move it to the Home area" is about where it is filed, and "move dinner to Lupa" is about where it is. Neither one is a time. */
const VAGUE = /\b(?:later|earlier|another|some|sometime|whenever|time|day|week|month|morning|afternoon|evening|night|next|noon|then)\b/i;
const readsWhen = (words: string, today: string) => { const w = when(words, today); return !!(w.day || w.clock) || VAGUE.test(words) || /^\d/.test(words.trim()); };
const TOLD_MOVED = /\b(?:moved|pushed|bumped|rescheduled|shifted|switched|postponed|delayed)\b/i;
const RENAMES = /^(?:please\s+)?(?:change|switch|edit|update)\b/i;
/** More than one it can be: each with where it is and where it would land, one tap away. */
async function severalFit(e: EventChange, text: string, hits: readonly NamedEvent[], rows: readonly Named<TaskItem>[], desk: Desk): Promise<Read> {
  const evs = hits.filter((n) => { const to = e.kind === "move" && !repeats(n.ev) ? landing(n.ev.data, e.when, desk.today) : null; return !to || to.date !== n.ev.data.date || to.start !== n.ev.data.start; }).slice(0, CHOOSE).map((n): AskOption => {
    const there = e.kind === "move" && !repeats(n.ev) ? landing(n.ev.data, e.when, desk.today) : null;
    const act = e.kind === "cancel" ? cancelOf(n.ev, "cancel", repeats(n.ev) ? n.on : undefined) : there ? moveOf(n.ev, there) : null;
    return { key: n.ev.id, label: n.ev.data.title, sub: slotWords(placedOn(n)) + (there ? ` to ${slotWords(there)}` : ""), ...(act ? { act: keepAct(act) } : { say: text }) };
  });
  const tks = (await Promise.all(rows.slice(0, CHOOSE - evs.length).map((r) => { const m = e.kind === "cancel" ? null : moveTask(r.row, e.when, desk); return taskRow(r.row, desk, e.kind === "cancel" ? deleteTasks([r.row]) : m?.kind === "do" ? m.jobs[0]!.content : null); }))).filter((o): o is AskOption => !!o);
  return { kind: "choose", title: "Which One?", options: [...evs, ...tks], lines: ["Nothing Changed Yet"] };
}
/** "Whenever my slowest day is" is a time only a reader of sentences can place: the AI is asked, and without it he is. */
const whenTo = (name: string, said: string, desk: Desk): Read => {
  const ask: Read = { kind: "question", title: "When To?", fill: `Move ${name} to `, lines: ["Nothing Changed"] };
  return desk.ai && /[a-z]{2,}\s+[a-z]{2,}/i.test(said) ? { kind: "unsure", otherwise: ask } : ask;
};
async function moving(e: EventChange, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const today = desk.today, events = await desk.events(), elsewhere = e.kind === "move" && !readsWhen(e.when, today);
  if (elsewhere) {
    const to = e.when.toLowerCase().replace(/^(?:my|the)\s+/, "").replace(/\s+(?:area|category|folder)$/, "");
    if (/\b(?:area|category|folder)$/i.test(e.when.trim()) || (await desk.areas()).some((a) => a.data.name.toLowerCase() === to)) return null;
  }
  const next = (ev: EventItem): NamedEvent => ({ ev, on: repeats(ev) ? nextOccurrence(ev.data, today) ?? ev.data.date : ev.data.date, named: false });
  let hits: NamedEvent[] = [], rows: Named<TaskItem>[] = [];
  const shown = c.pin ? null : pointed(e.query, c.history, ["event", "task"]);
  // Picked out of several: the day his words named goes with it.
  if (c.pin) { hits = events.filter((x) => x.id === c.pin).map((x) => eventsNamed(e.query, [x], today)[0] ?? next(x)); rows = (await desk.tasks()).filter((t) => t.id === c.pin).map((row) => ({ row, sure: true, exact: true })); }
  else if (shown) {
    // What was on the screen last was a bill or a goal: "it" is that, and not some event from before it.
    const last = lastShown(c.history, ["event", "task", "bill", "project", "goal", "expense"]);
    if (last.some((s) => s.kind !== "event" && s.kind !== "task")) {
      // A project or a goal has no hour: the day it is moved to is the day it is due.
      const big = last.length === 1 && e.kind === "move" && (last[0]!.kind === "project" || last[0]!.kind === "goal") ? last[0]! : null, w = big && e.kind === "move" ? when(e.when, today) : null;
      return big && w?.day && !w.clock ? doing({ kind: "edit", of: big.kind as "project" | "goal", items: [{ id: big.id, title: big.label }], set: { act: "due", due: w.day } }) : null;
    }
    if (!shown.length && e.stated) return null;
    const of = shown.length ? shown : lastShown(c.history, ["event", "task"]), has = (kind: string, id: string) => of.some((s) => s.kind === kind && s.id === id), asked = !shown.length;
    hits = events.map(next).filter((n) => (of.length ? has("event", n.ev.id) : n.on > today || (n.on === today && n.ev.data.start > desk.now)));
    rows = open(await desk.tasks()).filter((t) => (of.length ? has("task", t.id) : !!t.data.due && !isBillTask(t))).map((row) => ({ row, sure: true, exact: true }));
    // "Move it to Friday" with several things on the screen, or none: which one is asked, what is coming up first.
    if (asked) {
      if (!of.length) { hits = hits.sort((a, b) => (a.on + a.ev.data.start).localeCompare(b.on + b.ev.data.start)).slice(0, CHOOSE - 1); rows = rows.sort((a, b) => bySoonest(a.row, b.row)); }
      return hits.length + rows.length ? severalFit(e, text, hits, rows, desk) : tell("Which one? · Say its name · Nothing changed");
    }
  } else {
    hits = eventsNamed(e.query, events, today);
    const mine = open(await desk.tasks());
    // "Calling mom", as his list has it, is Call Mom.
    rows = [e.query, ...doingOf(e.query)].reduce<Named<TaskItem>[]>((had, q) => (had.length ? had : whichNamed(q, mine, (t) => t.data.text)), []);
    // His word for it says which kind ("the dentist task"), and a clock is an event's before it is a task's.
    if (/\b(?:task|to-?do|reminder)\b/i.test(e.query)) { if (rows.length) hits = []; }
    else if (hits.length && rows.length && !rows.some((r) => r.exact)) rows = [];
    else if (hits.length && rows.some((r) => r.exact) && !hits.some((h) => h.ev.data.title.toLowerCase() === lower(e.query))) hits = [];
  }
  const stretch = e.kind === "cancel" && !hits.some((h) => h.ev.data.title.toLowerCase() === lower(e.query)) ? offSpan(e.query, today) : null;
  // "Skip it this week": the one the two of them were just on about.
  if (stretch && /^(?:it|that|this|this one|that one)$/i.test(stretch.name)) { const it = pointed(stretch.name, c.history, ["event"])?.[0]; if (it) stretch.name = it.label; else return e.stated ? null : tell("Which one? · Say its name · Nothing changed"); }
  if (stretch) { const off = await cancelSpan(stretch, desk); if (off || e.stated) return off; }
  if (e.stated) rows = rows.filter((r) => r.sure);
  // "There's no milk" is no reason to take milk off his list.
  if (e.stated && e.kind === "cancel" && /^(?:(?:so|and|but|ok|okay|well)[,\s]+)*(?:no\s|there\b|(?:i|we)\s+(?:have\s+no|don['\u2019]?t\s+have|got\s+no)\b)/i.test(text.trim())) rows = [];
  if (hits.length + rows.length === 0) return await notThere(e, text, desk, c);
  if (hits.length + rows.length > 1) {
    // Several he pointed at, given one new day: all of them.
    if (shown && !hits.length && e.kind === "move") { const to = when(e.when, today); if (to.day && !to.clock) return doing({ kind: "edit", of: "task", items: rows.map((r) => ({ id: r.row.id, title: r.row.data.text })), set: { act: "due", due: to.day } }); }
    // Called off, or given another day, each at its own hour: "cancel both", "move 1 and 2 to Friday".
    if (shown && e.kind === "cancel") {
      const once = hits.filter((n) => !repeats(n.ev));
      return { kind: "do", jobs: [...(once.length ? [{ kind: "cancel_events" as const, verb: "cancel" as const, events: once.map((n) => ({ id: n.ev.id, was: eventFacts(n.ev.data) })) }] : []), ...hits.filter((n) => repeats(n.ev)).map((n) => cancelOf(n.ev, "cancel", n.on)), ...(rows.length ? [deleteTasks(rows.map((r) => r.row))] : [])].map((content) => ({ content, own: true })) };
    }
    const each = shown && e.kind === "move" && !rows.length && hits.every((n) => !repeats(n.ev)) && !when(e.when, today).clock ? hits.map((n) => landing(placedOn(n), e.when, today)) : [];
    if (each.length && each.every((x) => !!x)) return { kind: "do", jobs: hits.map((n, i) => ({ content: moveOf(n.ev, each[i]!), own: true })) };
    return severalFit(e, text, hits, rows, desk);
  }
  if (rows.length) {
    const t = rows[0]!.row;
    if (e.kind === "cancel") return doing(deleteTasks([t], (await desk.areas()).find((a) => a.id === t.data.category)?.data.name));
    // "Change buy milk to buy oat milk" is what it is called. A day or a clock in it is when.
    if (RENAMES.test(text.trim()) && !readsWhen(e.when, today)) return doing({ kind: "edit", of: "task", items: [{ id: t.id, title: t.data.text }], set: { act: "rename", to: titleCase(e.when) } });
    return moveTask(t, e.when, desk) ?? whenTo(t.data.text, e.when, desk);
  }
  const n = hits[0]!, ev = n.ev, was = ev.data;
  if (e.kind === "cancel") return doing(repeats(ev) && e.scope === "all" ? { ...(cancelOf(ev, "cancel", n.on) as Extract<ProposalContent, { kind: "cancel_events" }>), rest: true } : cancelOf(ev, "cancel", repeats(ev) ? n.on : undefined));
  const to = landing(placedOn(n), e.when, today);
  if (!to && elsewhere) return setOn(n, { act: "place", to: titleCase(placeName(e.when.replace(/^(?:at|in)\s+/i, ""))) }, text);
  if (!to) return whenTo(was.title, e.when, desk);
  // "Practice runs from 5 to 7", and it starts at 5 already: what is new is when it ends.
  if (!repeats(ev) && to.date === was.date && to.start === was.start && to.end && to.end !== was.end) return doing({ kind: "edit", of: "event", items: [{ id: ev.id, title: was.title }], set: { act: "length", end: to.end } });
  if (!repeats(ev)) return doing(moveOf(ev, to));
  // A REPEAT IS ASKED ABOUT (10/10 item 20): this one or every one is not in his words, unless he said so.
  if (e.scope) return doing(moveOf(ev, to, { scope: e.scope, on: n.on }));
  const r = repeatMove(ev, n.on, to);
  return { kind: "choose", title: r.title, options: r.options, lines: r.lines, clash: clashesOf(moveOf(ev, to), events, homeZone()) };
}
/** One of a repeat, or every one: he said which, or he is asked, once, by a tap. "Thursday's practice is at Lincoln Park" changed every Thursday there
 *  was going to be. */
const EVERY_ONE = /\b(?:every|all (?:the|of|my)|each|from now on|going forward|always|permanently|now)\b/i;
function setOn(n: NamedEvent, set: RecordSet, text: string): Read {
  const change = { kind: "edit" as const, of: "event" as const, items: [{ id: n.ev.id, title: n.ev.data.title }], set };
  if (!repeats(n.ev) || (!n.named && EVERY_ONE.test(text))) return doing(change);
  if (n.named) return doing({ ...change, on: n.on });
  return { kind: "choose", title: `${lineCase(`${n.ev.data.title} · ${saysOf(set)}`)}?`, options: [{ key: "one", label: "Just This One", sub: slotWords(placedOn(n)), act: keepAct({ ...change, on: n.on }) }, { key: "all", label: "Every One", act: keepAct(change) }] };
}
/** A CHANGE TO SOMETHING THAT IS NOT THERE IS NEVER A NEW EVENT (10/10 item 07: zero wrong writes). He is told so, and offered it as one tap. */
async function notThere(e: EventChange, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  // "Skip practice today", and there is none today: the next one is what he may have meant, and nothing is touched.
  if (e.kind === "cancel" && /^(?:please\s+)?skip\b/i.test(text.trim())) {
    const next = await nextFor(e.query, desk);
    if (next) return tell(lineCase(`${next.said} · Next Is ${next.when}`) + `\n${NOTHING}`, [next.ref]);
  }
  // "No practice this Tuesday", "cancel practice tomorrow", and there is none that day: the next one is said, and nothing is touched. It was saved as a
  // task called Cancel Practice.
  if (e.kind === "cancel" && readWhen(lower(e.query), desk.today).day) {
    const next = await nextFor(e.query, desk);
    if (next) return tell(lineCase(`${next.said} · Next Is ${next.when}`) + `\n${NOTHING}`, [next.ref]);
  }
  if (e.stated && !(e.kind === "move" && TOLD_MOVED.test(text))) return null;
  const would = c.entity ?? classifyLine(text, desk.today, c.ctx);
  if (would.kind !== "event" && e.kind === "cancel") return null;
  const to = e.kind === "move" ? when(e.when, desk.today) : { day: null, clock: null };
  if (would.kind !== "event" && !to.day && !to.clock) return null;
  // Looked for where his word for it says it is: "the dentist task" is on his list, not on his calendar.
  const TASK = /\s*\b(?:task|to-?do|reminder)s?\b/i, listed = TASK.test(e.query), name = titleCase(e.query.replace(/^(?:my|the)\s+/i, "").replace(TASK, "").trim() || e.query);
  const none = lineCase(`I can't find ${name} ${listed ? "in your tasks" : "on your calendar"}`);
  // Deleted, or finished: said, with the way back, before it is called not found.
  const went = c.pin || c.part || e.stated ? null : await whereItWent(e.query.replace(TASK, "").trim() || e.query, desk);
  if (went) return went;
  // "Set the dentist reminder for 9", and there is none by that name: one tap makes it, at the hour he said.
  const rings = listed && /\breminders?\b/i.test(e.query);
  // "Delayed to 8", said at a quarter to six in the evening, is not eight this morning.
  const pm = to.clock && to.clock < "12:00" ? addMinutes(to.clock, 720) : null, gone = !to.day && !!to.clock && to.clock <= desk.now, date = to.day ?? (gone && !(pm && pm > desk.now) ? addDays(desk.today, 1) : desk.today);
  if (gone && pm && pm > desk.now) to.clock = pm;
  // "Push camp to next week", with no camp there and no one day in it: nothing to offer but the truth.
  if (e.kind === "cancel" || (!to.day && !to.clock)) return { kind: "unsure", otherwise: tell(`${none} · Nothing changed`) };
  // "The parents meeting got pushed to Thursday": it goes on his calendar, and the hour is all that is missing.
  if (!to.clock && !listed && (e.stated || EVENT_WORD.test(e.query.toLowerCase()))) return { kind: "choose", title: "What Time?", lines: [`${name} · ${weekdayShortDate(date)}`, "It Is Not on Your Calendar Yet"], fill: `${name} ${weekdayShortDate(date)} at `, options: [{ key: "all", label: "All Day", act: keepAct({ kind: "save", plan: [{ kind: "event", title: name, result: { kind: "event", title: name, date, start: "00:00" }, write: { raw: text } }] }) }] };
  const anew = rings && to.clock ? await c.planned({ kind: "task", title: name, reminder: { time: to.clock, repeat: { kind: "once" }, startDate: date }, confident: true, raw: text, inferred: [] }) : null;
  if (anew) return { kind: "unsure", otherwise: { kind: "choose", title: none, lines: [NOTHING], options: [{ key: "add", label: `Remind Me ${slotWords({ date, start: to.clock! })}`, act: keepAct({ kind: "save", plan: [anew.plan], ...(anew.names ? { names: anew.names } : {}) }) }], quiet: true } };
  // A day and no clock is one tap from being on his list for that day.
  if (!to.clock || listed) return { kind: "unsure", otherwise: { kind: "choose", title: none, lines: [NOTHING], options: [{ key: "add", label: `Add It as a Task for ${weekdayShortDate(date)}`, act: keepAct({ kind: "create_task", text: name, due: date }) }], quiet: true } };
  const plan: PlannedSave = { kind: "event", title: name, result: { kind: "event", title: name, date, start: to.clock }, write: { raw: text } };
  return { kind: "unsure", otherwise: { kind: "choose", title: none, lines: [NOTHING], options: [{ key: "add", label: `Add It ${slotWords({ date, start: to.clock })}`, act: keepAct({ kind: "save", plan: [plan] }) }], quiet: true } };
}

// ---- ANYTHING ELSE ABOUT SOMETHING HE HAS ----

async function editing(e: RecordEdit, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const today = desk.today, tasks = await desk.tasks();
  if ((e.act === "due" || e.act === "done") && e.bulk) {
    const day = e.act === "due" && e.when ? when(e.when, today).day : null;
    const rows = open(tasks).filter((t) => !isBillTask(t) && !t.data.reminder).filter((t) => (e.bulk === "all" ? true : e.bulk === "late" ? !!t.data.due && t.data.due < today : e.bulk === "tomorrow" ? t.data.due === addDays(today, 1) : !!t.data.due && t.data.due <= today));
    if (e.act === "done") {
      if (!rows.length) return e.stated ? null : tell("No tasks like that · Nothing changed");
      const all: ProposalContent = { kind: "edit", of: "task", items: rows.map((t) => ({ id: t.id, title: t.data.text })), set: { act: "done" } };
      // "I finished everything" is his day talking. Every name it would tick off is shown first.
      return e.stated ? asking(all) : doing(all);
    }
    if (!day) return null;
    if (!rows.length) return tell("No tasks like that · Nothing changed");
    return doing({ kind: "edit", of: "task", items: rows.map((t) => ({ id: t.id, title: t.data.text })), set: { act: "due", due: day } });
  }
  if (e.act === "area") {
    // Only when the place he names is one of his areas is this about an area at all.
    const want = e.to.toLowerCase().replace(/^(?:my|the)\s+/, "").replace(/\s+(?:area|category|folder)$/, ""), area = (await desk.areas()).find((a) => a.data.name.toLowerCase() === want);
    if (!area) {
      if (!/\b(?:area|category)$/i.test(e.to.trim())) return null;
      const name = titleCase(want), it = await onRecord(e, text, desk, c, () => ({ act: "area", area: "", name })), would = it?.kind === "do" && it.jobs.length === 1 ? it.jobs[0]!.content : null, one = would?.kind === "edit" && would.items.length === 1 ? would : null;
      if (it?.kind === "choose") return it;
      const file = one && one.of !== "waiting" && one.of !== "expense" && one.of !== "bill" ? { of: one.of, ...one.items[0]! } : undefined;
      return { kind: "choose", title: lineCase(`You Have No Area Called ${name}`), lines: [NOTHING], options: [{ key: "make", label: `Make ${name}`, ...(file ? { sub: `${file.title} Goes in It` } : {}), act: keepAct({ kind: "create_record", of: "area", title: name, ...(file ? { file } : {}) }) }] };
    }
    return onRecord(e, text, desk, c, () => ({ act: "area", area: area.id, name: area.data.name }));
  }
  if (e.act === "delete") return e.stated && !whichNamed(e.query, open(tasks), (t) => t.data.text).some((h) => h.sure) ? null : deleteNamed(e.query, desk, c.pin, text);
  if (e.act === "note" && (e.of === "note" || e.list)) {
    const notes = (await desk.notes()).filter((n) => !n.data.deletedAt), hits = c.pin ? notes.filter((n) => n.id === c.pin) : whichNamed(e.query, notes, (n) => n.data.title || "").map((h) => h.row).filter((n) => !e.list || isTheList(n, e.list));
    if (e.list && !hits.length && MINE.test(e.list)) {
      const buys = notes.filter((n) => /\b(?:shopping|groceries|grocery|store)\b/i.test(n.data.title ?? "")), items = e.add.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map((l) => l.trim()).filter(Boolean);
      // "Put the jobs on my list": which of what was said, and the AI has all of it in front of it. Without it, he says which.
      if (items.some(pointsBack)) return WHICH_OF_IT;
      if (buys.length === 1 && items.every((i) => !sureTask(i))) return doing({ kind: "add_to_note", id: buys[0]!.id, title: buys[0]!.data.title, lines: items.map(capital) });
      // One that is there already is there once, and he is told so.
      const there = items.map((i) => onList(i, null, tasks)), had = there.flatMap((t) => (t ? [t] : [])), rest = items.filter((_i, n) => !there[n]);
      const told = { text: had.map((t) => lineCase(`${t.data.text} Is on Your List Already \u00b7 ${t.data.due ? `Due ${weekdayShortDate(t.data.due)}` : "No Date"}`)).join("\n"), refs: had.map((t) => ({ kind: "task", id: t.id, label: t.data.text })) };
      if (!rest.length) return tell(told.text, told.refs);
      return { kind: "do", jobs: [mine(filedAs("task", rest.length === 1 ? rest[0]! : rest))], ...(had.length ? { told, whole: true as const } : {}) };
    }
    const lines = (e.list ? e.add.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i) : [e.add]).map((l) => capital(l.trim())).filter(Boolean);
    if (hits.length > 1) return { kind: "choose", title: "Which Note?", options: hits.slice(0, CHOOSE).map((n) => ({ key: n.id, label: n.data.title || "Untitled", act: keepAct({ kind: "add_to_note", id: n.id, title: n.data.title || "Untitled", lines }) })) };
    if (hits[0]) return doing({ kind: "add_to_note", id: hits[0].id, title: hits[0].data.title || "Untitled", lines });
    return e.list ? doing({ kind: "add_to_note", title: titleCase(e.list), lines, make: true }) : null;
  }
  if (e.act === "tick") {
    const notes = (await desk.notes()).filter((n) => !n.data.deletedAt), hits = (c.pin ? notes.filter((n) => n.id === c.pin) : whichNamed(e.query, notes, (n) => n.data.title || "").map((h) => h.row));
    if (!hits.length) return { kind: "unsure", otherwise: tell(`${lineCase(`I can't find ${titleCase(e.query.replace(/^(?:an?|the|my)\s+/i, ""))} in your notes`)} · ${NOTHING}`) };
    const on = hits.flatMap((n) => whichNamed(e.line, listLines(n.data).filter((l) => l.checked !== e.done), (l) => l.text).map((h) => ({ n, line: h.row.text })));
    if (!on.length) return tell(lineCase(`${titleCase(e.line)} Is Not on ${hits[0]!.data.title || "It"} · ${NOTHING}`), [{ kind: "note", id: hits[0]!.id, label: hits[0]!.data.title || "Untitled" }]);
    return doing({ kind: "edit", of: "note", items: [{ id: on[0]!.n.id, title: on[0]!.n.data.title || "Untitled" }], set: { act: "tick", line: on[0]!.line, done: e.done } });
  }
  return onRecord(e, text, desk, c, (row) => setOf(e, row, desk));
}

type Row = { of: "task"; t: TaskItem } | { of: "event"; n: NamedEvent } | { of: "note" | "project" | "goal"; id: string; title: string };
/** What is set, worked out for the one it is set on. Null: his words do not say it whole. */
function setOf(e: RecordEdit, row: Row, desk: Desk): RecordSet | null {
  const today = desk.today;
  switch (e.act) {
    case "done": case "reopen": return { act: e.act };
    case "hold": return row.of === "project" ? { act: "hold", on: e.on } : null;
    case "pin": return row.of === "note" ? { act: "pin", on: e.on } : null;
    case "priority": return { act: "priority", priority: e.to };
    case "rename": return { act: "rename", to: titleCase(e.to) };
    case "note": return { act: "note", add: capital(e.add.trim()) };
    case "due": {
      if (e.when === null) return { act: "due", due: null };
      const w = when(e.when, today);
      return w.day ? { act: "due", due: w.day } : null;
    }
    // An event has no reminder of its own to turn off: it is told to ring for nothing, and turned back on it rings as it usually would.
    case "pause": return row.of === "event" ? (e.on && row.n.ev.data.remindMin !== NO_REMINDER ? null : { act: "alert", mins: e.on ? null : NO_REMINDER }) : row.of === "task" && row.t.data.reminder ? { act: "pause", paused: !e.on } : null;
    case "place": return { act: "place", to: titleCase(e.to) };
    case "alert": return { act: "alert", mins: e.mins };
    case "snooze": {
      const by = /^(\d+|an?|half an?)\s*(minutes?|mins?|hours?|hrs?)$/i.exec(lower(e.when));
      const mins = by ? (/^half/i.test(by[1]!) ? 30 : (Number(by[1]) || 1) * (/^h/i.test(by[2]!) ? 60 : 1)) : null;
      const [h, m] = desk.now.split(":").map(Number), at = mins ? h! * 60 + m! + mins : null;
      // Nothing rings for this one: put off to a day, that is its day, and put off to an hour, that is when it rings.
      if (row.of === "task" && !row.t.data.reminder) {
        if (at !== null) return { act: "remind", time: minToHHMM(at % 1440), date: at < 1440 ? today : addDays(today, 1) };
        const w = when(e.when, today), clock = w.clock && !w.day && w.clock <= desk.now && Number(w.clock.slice(0, 2)) < 12 ? addMinutes(w.clock, 720) : w.clock;
        return clock ? { act: "remind", time: clock, date: w.day ?? today } : w.day ? { act: "due", due: w.day } : null;
      }
      if (at !== null) return at < 1440 ? { act: "snooze", to: minToHHMM(at) } : { act: "remind", time: minToHHMM(at - 1440), date: addDays(today, 1), from: today };
      const w = when(e.when, today), time = row.of === "task" ? row.t.data.reminder?.time : undefined;
      if (w.day && w.day !== today) {
        // The one that is ringing today, or the next one: put off to that day, and not rung twice.
        const at = w.clock ?? time ?? "09:00", r = row.of === "task" ? row.t.data.reminder : undefined;
        return { act: "remind", time: at, date: w.day, from: r && !runsOn(r, today) ? movedFrom(r, { date: w.day, time: at }, today, desk.now) : today };
      }
      const c = w.clock && w.clock <= desk.now && Number(w.clock.slice(0, 2)) < 12 ? addMinutes(w.clock, 720) : w.clock;
      return c ? { act: "snooze", to: c } : null;
    }
    case "length": {
      if (row.of !== "event") return null;
      const { start, end } = row.n.ev.data, words = lower(e.when);
      const more = /^\+\s*(.+)$/.exec(words), span = spanOf(more ? more[1]! : words);
      if (span) { const base = more ? end ?? addMinutes(start, 60) : start; return shiftFitsDay(base, base, span) ? { act: "length", end: addMinutes(base, span) } : null; }
      const w = readWhen(words.replace(/^until\s+/, "at "), today).time;
      if (!w) return null;
      // "Until 7" is the first 7 after it starts.
      const to = [w.hhmm, w.other?.hhmm, addMinutes(w.hhmm, 720)].filter((x): x is string => !!x && x > start).sort()[0];
      return to ? { act: "length", end: to } : null;
    }
    case "repeat": case "until": case "skip": {
      const m = { today, now: desk.now };
      return row.of === "event" ? eventAgain(row.n.ev.data, e, m) : row.of === "task" ? taskAgain(row.t.data, e, m) : null;
    }
    default: return null;
  }
}
const spanOf = (s: string): number | null => {
  const m = /^(\d{1,3}(?:\.5)?|half an?|an?|one|two|three|four)\s*(minutes?|mins?|hours?|hrs?)(\s+and\s+a\s+half)?$/.exec(s.trim());
  if (!m) return null;
  const n = /^half/.test(m[1]!) ? 0.5 : Number(m[1]) || ({ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 } as Record<string, number>)[m[1]!] || 0;
  return Math.round((n + (m[3] ? 0.5 : 0)) * (/^h/.test(m[2]!) ? 60 : 1));
};

/** "Watering the plants", as his list has it: water the plants. "Running", "taking" and "practicing" lose more than their ending. */
const doingOf = (q: string): string[] => {
  // "Got the milk", "picked up milk": Buy Milk, on his list.
  const got = /^(get|buy|pick\s+up|grab|order|bring)\s+(?:the\s+|some\s+|more\s+)?(\S.*)$/i.exec(q.trim());
  if (got) return ["buy", "get", "pick up", "grab", "order"].filter((v) => v !== got[1]!.toLowerCase()).map((v) => `${v} ${got[2]!}`);
  const m = /^([a-z]{2,}?)ing\b(.*)$/i.exec(q.trim());
  return m ? [m[1]!, `${m[1]}e`, ...(/([b-df-hj-np-tv-z])\1$/i.test(m[1]!) ? [m[1]!.slice(0, -1)] : [])].map((v) => v + m[2]!) : [];
};
const TASK_ONLY = new Set(["done", "reopen", "due", "priority", "snooze", "pause", "remind", "hold", "skip"]), EVENT_ONLY = new Set(["place", "length", "alert"]), NO_NOTE = new Set(["repeat", "until"]);
/** What can be said about a project or a goal too, when none of his tasks or events is meant. */
const BIGGER = new Set(["done", "reopen", "due", "rename", "area", "hold"]);
async function onRecord(e: RecordEdit, text: string, desk: Desk, c: LineContext, make: (row: Row) => RecordSet | null): Promise<Read | null> {
  const today = desk.today, tasks = await desk.tasks(), events = await desk.events();
  const larger = BIGGER.has(e.act) && (!e.of || e.of === "project" || e.of === "goal") ? async (): Promise<{ row: Row; sure: boolean; exact: boolean }[]> => [
    ...(e.of !== "goal" ? whichNamed(e.query, (await desk.projects()).filter((p) => (e.act === "reopen" ? p.data.status === "done" : e.act === "hold" && !e.on ? p.data.status === "on_hold" : p.data.status !== "done")), (p) => p.data.title).map((h) => ({ ...h, row: { of: "project" as const, id: h.row.id, title: h.row.data.title } })) : []),
    ...(e.of !== "project" && e.act !== "hold" ? whichNamed(e.query, (await desk.goals()).filter((g) => (g.data.state === "achieved") === (e.act === "reopen")), (g) => g.data.title).map((h) => ({ ...h, row: { of: "goal" as const, id: h.row.id, title: h.row.data.title } })) : [])] : null;
  const wantTask = e.act !== "pin" && e.act !== "hold" && !EVENT_ONLY.has(e.act) && (!e.of || e.of === "task" || e.of === "reminder"), wantEvent = !TASK_ONLY.has(e.act) && (!e.of || e.of === "event"), wantNote = !TASK_ONLY.has(e.act) && !EVENT_ONLY.has(e.act) && !NO_NOTE.has(e.act) && (!e.of || e.of === "note");
  const pool = e.act === "reopen" ? tasks.filter((t) => t.data.done || t.data.reminder?.lastDone === today) : e.act === "pause" || e.act === "snooze" ? tasks.filter((t) => !!t.data.reminder) : open(tasks);
  // "Turn the reminder off" is about whatever was just shown, and "for dinner with Marco" about the event when no reminder of his has that name.
  const rings = e.act === "pause", kinds = [...(wantTask ? ["task"] : []), ...(wantEvent || rings ? ["event"] : []), ...(wantNote ? ["note"] : [])];
  let rows: { row: Row; sure: boolean; exact: boolean }[] = [];
  const big = larger ? [...(e.of !== "goal" ? ["project"] : []), ...(e.of !== "project" && e.act !== "hold" ? ["goal"] : [])] : [], shown = c.pin ? null : pointed(e.query, c.history, [...kinds, ...big]);
  if (c.pin || shown) {
    const has = (kind: string, id: string) => (c.pin ? id === c.pin : shown!.some((s) => s.kind === kind && s.id === id));
    rows = [...tasks.filter((t) => wantTask && has("task", t.id)).map((t): Row => ({ of: "task", t })),
      ...events.filter((ev) => (wantEvent || rings) && has("event", ev.id)).map((ev): Row => ({ of: "event", n: (c.pin ? eventsNamed(e.query, [ev], today)[0] : undefined) ?? { ev, on: nextOccurrence(ev.data, today) ?? ev.data.date, named: false } })),
      ...(shown ?? []).filter((s) => wantNote && s.kind === "note").map((s): Row => ({ of: "note", id: s.id, title: s.label })),
      // "Rename it", "make it due March 1", under a project or a goal he was just shown.
      ...(shown ?? []).filter((s) => big.includes(s.kind)).map((s): Row => ({ of: s.kind as "project" | "goal", id: s.id, title: s.label }))].map((row) => ({ row, sure: true, exact: true }));
    if (!rows.length) {
      // "Done", "mark it done" with nothing shown to point at: news with nothing behind it is only talk; an order names what it can.
      if (e.stated) return null;
      const near = [...pool].sort(bySoonest).slice(0, CHOOSE);
      return near.length && wantTask ? whichTask(near, desk, (t) => edit({ of: "task", t }, make({ of: "task", t })), "Which One?", ["Nothing changed yet"]) : tell("Which one? · Say its name · Nothing changed");
    }
  } else {
    // "Skip watering the plants" is Water the Plants.
    const called = (q: string) => whichNamed(q, pool, (x) => x.data.text).map((h) => ({ ...h, row: { of: "task", t: h.row } as Row }));
    const t = wantTask ? [e.query, ...doingOf(e.query)].reduce<ReturnType<typeof called>>((hits, q) => (hits.length ? hits : called(q)), []) : [];
    // Told as news it has to be the thing's own name: "Marco is at the gym" is not about Dinner with Marco.
    const people = e.stated ? await desk.people() : [], ev = wantEvent || (rings && !t.length) ? eventsNamed(e.query, events, today).map((n) => ({ row: { of: "event", n } as Row, sure: !e.stated || itsOwnName(e.query, n.ev.data.title, people, today), exact: false })) : [];
    const nt = wantNote ? whichNamed(e.query, (await desk.notes()).filter((n) => !n.data.deletedAt), (n) => n.data.title || "").map((h) => ({ ...h, row: { of: "note", id: h.row.id, title: h.row.data.title || "Untitled" } as Row })) : [];
    rows = [...t, ...ev, ...nt];
    // "Snooze the plumber until Friday", and nothing rings for the plumber: it is put off all the same.
    if (!rows.length && e.act === "snooze") rows = whichNamed(e.query, open(tasks).filter((x) => !x.data.reminder), (x) => x.data.text).map((h) => ({ ...h, row: { of: "task", t: h.row } as Row }));
    const exact = rows.filter((r) => r.exact);
    if (exact.length) rows = exact;
    if (e.stated) rows = rows.filter((r) => r.sure);
    if (larger && (!rows.length || e.of === "project" || e.of === "goal")) rows = (await larger()).filter((r) => !e.stated || r.sure);
    // A NAME THAT FITS A TASK AND A GOAL IS ASKED ABOUT, NEVER GUESSED (Dave, 28 December 2026): "Buy milk is done", with a goal called Buy Milk, ticked the
    // task and never said there was a goal. The goal is put beside the task only when it fits as well as the task does: its own name against the task's own name.
    else if (larger && e.act === "done" && !e.of && !e.todo && rows.length && rows.every((r) => r.row.of === "task")) {
      const tight = rows.some((r) => r.exact), goals = (await larger()).filter((r) => r.row.of === "goal" && (tight ? r.exact : r.sure && !e.stated));
      if (goals.length) rows = goals.some((g) => g.exact) && !tight ? goals.filter((g) => g.exact) : [...rows, ...goals];
    }
  }
  // "Finish the report" is how a new thing to do is said too. The whole line being a task of his, or its own name, ticks it off; a name that
  // only fits is put to him; and nothing of his is a new thing to do.
  if (e.todo && !c.pin && !rows.some((r) => r.row.of === "project" || r.row.of === "goal")) {
    const whole = open(tasks).filter((t) => exactTask(oneShot(text), t.data.text));
    if (whole.length) return doing(edit({ of: "task", t: whole[0]! }, { act: "done" })!);
    // "Finish the taxes task" says there is one. With none it is not found, and never a new one.
    if (!rows.length && e.of !== "task") return null;
    if (rows.length && !rows.some((r) => r.exact)) return rows.length === 1 ? asking(edit(rows[0]!.row, { act: "done" })!) : whichTask(rows.flatMap((r) => (r.row.of === "task" ? [r.row.t] : [])), desk, (t) => edit({ of: "task", t }, { act: "done" }));
  }
  if (!rows.length) {
    // "Practice tomorrow is in the big gym", and there is none tomorrow: the next one is said, and nothing is made up.
    if (e.stated && e.act === "place" && readWhen(lower(e.query), today).day) { const next = await nextFor(e.query, desk); if (next) return tell(lineCase(`${next.said} · Next Is ${next.when}`) + `\n${NOTHING}`, [next.ref]); }
    // "I haven't called the plumber yet", and nobody ticked it: it is there, and he is told so (2 January 2027).
    const waits = e.stated && e.act === "reopen" && !c.pin && !c.part ? whichNamed(e.query, open(tasks), (t) => t.data.text).filter((h) => h.sure) : [];
    if (waits.length === 1) { const t = waits[0]!.row; return tell(lineCase(`${t.data.text} Is Still on Your List \u00b7 ${t.data.due ? `Due ${weekdayShortDate(t.data.due)}` : "No Date"}`), [{ kind: "task", id: t.id, label: t.data.text }]); }
    // Told as news it has to be the thing's own name, and then it is said where that thing went: "buy milk is done", and buy milk is in the Trash.
    if (e.stated) return (e.act === "done" || e.act === "reopen") && !c.pin && !c.part ? whereItWent(e.query, desk, { finished: false, exactly: true }) : null;
    if (e.act === "done") {
      const past = whichNamed(e.query, tasks.filter((t) => t.data.done), (t) => t.data.text)[0]?.row;
      if (past) return tell(lineCase(`${past.data.text} Is Done Already`), [{ kind: "task", id: past.id, label: past.data.text }]);
    }
    // Deleted, or finished: said, with the way back, before "I can't find it" (never a dead end).
    const went = c.pin ? null : await whereItWent(e.query, desk, { finished: e.act !== "reopen" && e.act !== "done" });
    if (went && !(e.act === "reopen" && whichNamed(e.query, open(tasks).filter((t) => !!t.data.reminder), (t) => t.data.text).length === 1)) return went;
    if (e.act === "rename" || e.act === "note" || e.act === "place" || e.act === "length") return { kind: "unsure", otherwise: { kind: "choose", title: "What Did You Mean?", options: keepAs(text), lines: [`I can't find ${titleCase(e.query.replace(/^(?:an?|the|my)\s+/i, ""))}`, NOTHING], quiet: true } };
    // "Bring back the plants reminder": it is still there, turned off, or its day has gone.
    const still = e.act === "reopen" ? whichNamed(e.query, open(tasks).filter((t) => !!t.data.reminder), (t) => t.data.text) : [];
    if (still.length === 1) return still[0]!.row.data.reminder!.paused ? doing(edit({ of: "task", t: still[0]!.row }, { act: "pause", paused: false })!) : toWhen(`move ${still[0]!.row.data.text}`, desk, c);
    const near = [...pool].sort(bySoonest).slice(0, CHOOSE), lines = [lineCase(`I can't find ${titleCase(e.query.replace(/^(?:an?|the|my)\s+/i, ""))} in your ${e.of === "reminder" ? "reminders" : wantTask ? "tasks" : "events"}`), NOTHING];
    return { kind: "unsure", otherwise: near.length && wantTask ? await whichTask(near, desk, (t) => edit({ of: "task", t }, make({ of: "task", t })), "Which One?", lines) : tell(lines.join(" · ")) };
  }
  // Of two the words fit, the one it can be said of is the one he means: Fridays can only be added to something that is on days of the week.
  if (rows.length > 1 && !shown && NO_NOTE.has(e.act)) { const can = rows.filter((r) => !!make(r.row)); if (can.length) rows = can; }
  if (rows.length > 1) {
    // He pointed at all of them ("mark the first two done").
    const ts = rows.flatMap((r) => (r.row.of === "task" ? [r.row.t] : []));
    if (shown && NO_NOTE.has(e.act)) { const all = rows.map((r) => edit(r.row, make(r.row))).filter((x): x is ProposalContent => !!x); return all.length ? { kind: "do", jobs: all.map((content) => ({ content, own: true })) } : null; }
    if (shown && ts.length === rows.length) { const set = make({ of: "task", t: ts[0]! }); return set ? doing({ kind: "edit", of: "task", items: ts.map((t) => ({ id: t.id, title: t.data.text })), set }) : null; }
    const options = (await Promise.all(rows.slice(0, CHOOSE).map(async (r): Promise<AskOption | null> => {
      const set = make(r.row), late = r.row.of === "event" && set?.act === "alert" && set.mins !== null && set.mins >= 0 ? ringing(r.row.n, set.mins, desk, c, text) : null;
      const change = late ? ("change" in late ? late.change : null) : edit(r.row, set);
      if (!change) return null;
      if (r.row.of === "task") return taskRow(r.row.t, desk, change);
      // One that repeats, with no day said: which of them is asked once he has said which one it is.
      if (r.row.of === "event" && repeats(r.row.n.ev) && !r.row.n.named && (set?.act === "place" || set?.act === "length")) return { key: r.row.n.ev.id, label: r.row.n.ev.data.title, sub: slotWords(placedOn(r.row.n)), say: text };
      return r.row.of === "event" ? { key: r.row.n.ev.id, label: r.row.n.ev.data.title, sub: slotWords(placedOn(r.row.n)), act: keepAct(change) } : { key: r.row.id, label: r.row.title, sub: r.row.of === "note" ? "Note" : r.row.of === "project" ? "Project" : "Goal", act: keepAct(change) };
    }))).filter((o): o is AskOption => !!o);
    return options.length ? { kind: "choose", title: "Which One?", options } : e.act === "alert" ? tell(`That Time Has Passed\n${NOTHING}`) : null;
  }
  const row = rows[0]!.row, set = make(row);
  if (!set) {
    const its = row.of === "event" ? row.n.ev.data.title : row.of === "task" ? row.t.data.text : null, ring = row.of === "task" ? row.t.data.reminder : undefined;
    if (e.act === "repeat" && e.how !== null && e.ask === "often" && its) return { kind: "choose", ...howOften(`make ${its}${e.how ? ` ${e.how}` : ""}`, e.how ? matchRepeat(e.how)?.text ?? e.how : "", row.of === "event" ? row.n.ev.id : row.of === "task" ? row.t.id : "", ...(e.how || row.of !== "task" ? [] : [["every day", "every week", "every month"]])), lines: [its, "Nothing Changed Yet"] };
    // Nothing rings for this one: said when he wants it quiet, and when it should ring is the one thing missing when he wants it on.
    if (e.act === "pause" && its) {
      if (row.of === "event") return tell(lineCase(`${its} \u00b7 Reminder On Already`) + `\n${NOTHING}`, [{ kind: "event", id: row.n.ev.id, label: its }]);
      return e.on ? { kind: "question", title: "When Should It Ring?", fill: `remind me about ${its} at `, lines: [its, "Nothing Changed Yet"] } : tell(lineCase(`${its} Has No Reminder`) + `\n${NOTHING}`, row.of === "task" ? [{ kind: "task", id: row.t.id, label: its }] : []);
    }
    // Each time of day rings by itself, so the other one is another reminder.
    if (e.act === "repeat" && e.ask === "times" && its) return { kind: "question", title: "At What Other Time?", fill: ring || row.of === "task" ? `remind me every day to ${its} at ` : `${its} every day at `, lines: [...(ring?.time ? [`${its} · ${clockOf(ring.time)}`] : [its]), "Nothing Changed Yet"] };
    if (e.act === "skip" && row.of === "task" && taskComesBack(row.t.data)) { const d = e.when ? when(e.when, today).day : null; return tell(lineCase(`${row.t.data.text} Is Not ${d ? `on ${weekdayShortDate(d)}` : e.when ? titleCase(e.when) : "Coming Up"}`) + `\n${NOTHING}`, [{ kind: "task", id: row.t.id, label: row.t.data.text }]); }
    // It comes back that way already, or not at all: said, and nothing is made of it.
    if (e.act === "repeat" && (!e.already || (row.of === "event" ? repeats(row.n.ev) : ring ? repeatRuleOf(ring).kind !== "once" : row.of === "task" && !!row.t.data.recurrence))) {
      const how = row.of === "event" ? repeats(row.n.ev) && againWords(row.n.ev.data as Again, row.n.ev.data.date) : row.of === "task" ? (row.t.data.reminder ? repeatRuleOf(row.t.data.reminder).kind !== "once" && describeRepeat(repeatRuleOf(row.t.data.reminder)) : row.t.data.recurrence && titleCase(row.t.data.recurrence)) : null;
      const it = row.of === "event" ? { kind: "event", id: row.n.ev.id, label: row.n.ev.data.title } : row.of === "task" ? { kind: "task", id: row.t.id, label: row.t.data.text } : null;
      if (it) return tell(lineCase(`${it.label} · ${how ? `${how} Already` : "Does Not Repeat"}`) + `\n${NOTHING}`, [it]);
    }
    // Only something on his calendar can be told when it stops and have no way of stopping.
    if (e.act === "until" && row.of === "event" && !repeats(row.n.ev)) return tell(lineCase(`${row.n.ev.data.title} · Does Not Repeat`) + `\n${NOTHING}`, [{ kind: "event", id: row.n.ev.id, label: row.n.ev.data.title }]);
    if (e.stated) return null;
    const name = row.of === "task" ? row.t.data.text : row.of === "event" ? row.n.ev.data.title : row.title;
    return e.act === "length" ? { kind: "question", title: "Until When?", fill: `${name} goes until `, lines: ["Nothing Changed"] } : e.act === "snooze" ? { kind: "question", title: "Until When?", fill: `Snooze ${name} until `, lines: ["Nothing Changed"] } : { kind: "unsure" };
  }
  // Hearing about it more than a day ahead is a reminder of its own, and one whose hour has gone is said so (alertFor.ts).
  if (row.of === "event" && set.act === "alert" && set.mins !== null && set.mins >= 0) { const a = ringing(row.n, set.mins, desk, c, text); return "past" in a ? tell(`${a.past}\n${NOTHING}`) : doing(a.change); }
  if (row.of === "event" && set.act === "place") return setOn(row.n, set, text);
  // How long one of a repeat runs is that repeat's question: this one, or every one.
  if (row.of === "event" && set.act === "length" && repeats(row.n.ev) && !row.n.named) {
    const r = repeatMove(row.n.ev, row.n.on, { date: row.n.on, start: row.n.ev.data.start, end: set.end });
    return { kind: "choose", title: lineCase(`${row.n.ev.data.title} Until ${clockOf(set.end)}?`), options: r.options, lines: [`This One · ${slotWords({ date: row.n.on, start: row.n.ev.data.start })}`, "Every One · From Then On"] };
  }
  const now = row.of === "task" ? row.t.data : null;
  if (now && set.act === "done" && now.reminder?.lastDone === today) return tell(lineCase(`${now.text} Is Ticked Off for Today Already`), [{ kind: "task", id: row.of === "task" ? row.t.id : "", label: now.text }]);
  return doing(edit(row, set)!);
}
/** His words are what the event is called, not somebody it is with. */
function itsOwnName(query: string, title: string, people: readonly Person[], today: string): boolean {
  const q = readWhen(lower(query), today), words = [q.day?.text, q.time?.text].reduce<string>((t, x) => (x ? t.replace(x, " ") : t), lower(query)).replace(/^(?:my|the|our)\s+/, "").trim();
  // "Dinner is at Lupa" is Dinner with Marco: who it is with is not what it is called.
  const called = title.toLowerCase().replace(/\s+with\s+\S.*$/, "");
  return (!!namedBy(words, title)?.sure || (!!words && called === words)) && !people.some((p) => [p.data.name, p.data.name.split(/\s+/)[0]!, ...(p.data.aliases ?? [])].some((n) => n.toLowerCase() === words));
}
/** `on`: he named the day of one that repeats, so that day is all that changes. */
function edit(row: Row, set: RecordSet | null): ProposalContent | null {
  if (!set) return null;
  const item = row.of === "task" ? { id: row.t.id, title: row.t.data.text } : row.of === "event" ? { id: row.n.ev.id, title: row.n.ev.data.title } : { id: row.id, title: row.title };
  return { kind: "edit", of: row.of, items: [item], set, ...(row.of === "event" && row.n.named && repeats(row.n.ev) && !NO_NOTE.has(set.act) ? { on: row.n.on } : {}) };
}
const ringing = (n: NamedEvent, mins: number, desk: Desk, c: LineContext, text: string) => alertFor(n.ev, n.on, mins, { today: desk.today, now: desk.now, morning: c.ctx.morning ?? "08:00", text, one: n.named });

/** Everything his words can say about something he has. Null: they are not about a change. */
/** "Move dinner with Marco", and no more: it is his dinner, and when to is the one thing missing. "Move the couch" is something to do. */
async function toWhen(asked: string, desk: Desk, c: LineContext): Promise<Read | null> {
  // "The report can wait" says it is to be put off, and not until when.
  const m = /^((?:move|push|bump|resched\w+|shift|postpone|delay|put off|change)(?:\s+(?:up|back|out))?)\s+(?:my\s+|the\s+|our\s+)?(.+)$/i.exec(tidyAsk(asked).replace(/^((?:my|the|our)\s+)?(\S.*?)\s+(?:can|could)\s+(?:probably\s+|just\s+)?wait$/i, "move $1$2"));
  // It says when already: what it could not be read as is not a day that is missing.
  if (!m || m[2]!.split(/\s+/).length > 8 || /\bto\s+\S/i.test(m[2]!)) return null;
  const [events, tasks] = [await desk.events(), (await desk.tasks()).filter((t) => !t.data.done)];
  // "Move it", under his dinner: the dinner is what moves.
  const it = c.pin ? null : pointed(m[2]!, c.history, ["event", "task"]);
  if (it?.length === 1) return { kind: "question", title: `${lineCase(titleCase(`Move ${it[0]!.label}`))} to When?`, fill: "move it to ", lines: ["Nothing Changed Yet"] };
  const ev = eventsNamed(m[2]!, events, desk.today)[0]?.ev.data.title, t = ev ? undefined : whichNamed(m[2]!, tasks, (x) => x.data.text)[0]?.row.data.text;
  return ev || t ? { kind: "question", title: `${lineCase(titleCase(`Move ${ev ?? t}`))} to When?`, fill: `move ${m[2]} to `, lines: ["Nothing Changed Yet"] } : null;
}

/** "Kim wants to move to 11", "Marco asked to push dinner to 8": what they want of his calendar. */
const THEY_ASK = /^(?:(?:so|and|hey|oh|fyi|btw)[,\s]+)*((?!(?:I|We|You|He|She|They)\b)[A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+(?:wants|needs|asked|has|would\s+like|is\s+asking|is\s+trying)\s+(?:(?:me|us)\s+)?to\s+(move|push|switch|change|reschedule|bump|cancel|call\s+off)(?:\s+(?!to\b)(?:the\s+|our\s+)?(\S.*?))?(?:\s+to\s+(\S.*?))?[.!]*$/;
const TOLD_HIM = /^(?:(?:so|and|hey|oh|fyi|btw)[,\s]+)*(?!(?:i|we|you)\s)(?:my |the |our )?[a-z][\w'\u2019.-]*(?:\s+[A-Z][\w'\u2019-]*)?\s+(?:just\s+)?(?:(?:(?:called|texted|emailed|wrote)\s+(?:(?:me|us)\s+)?(?:(?:and\s+(?:said|says|told\s+(?:me|us))|to\s+say|saying)\s+)?)|(?:said|says|told\s+(?:me|us)|mentioned|let\s+(?:me|us)\s+know|confirmed)\s+)(?:that\s+)?(\S.*)$/i;
/** "Reminder: practice moved to 6" may be a notice he copied, and may be something he wants kept. The one of his it is about is put to him beside that, and nothing
 *  moves on it by itself: the first word was let go of and his practice moved (27 December 2026). With none of his by that name it is only kept. */
export async function notice(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const says = c.part || c.pin ? undefined : /^(?:(?:an?|just|friendly|quick|gentle)\s+)*reminder\s*[:,\u2013-]\s*(\S.*?)[.!]*$/i.exec(text.trim())?.[1], change = says ? readEventChange(says) : null;
  if (!says || !change?.stated) return null;
  const what = change.query.replace(/\s+(?:(?:on|for|this|next)\s+)*(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)$/i, ""), keep = `remind me that ${says}`;
  // "Kids are off school Monday" is a day off, and is read as one.
  if (!(await desk.events()).some((ev) => namedBy(what, ev.data.title)?.sure)) return change.kind === "cancel" && /\b(?:is|are)\s+off\b/i.test(says) ? null : reading(keep, desk, { ...c, asSaid: true }, keep);
  const r = await moving(change, says, desk, c), job = r?.kind === "do" && r.jobs.length === 1 ? r.jobs[0]!.content : null, off = change.kind === "cancel";
  if (!job) return r;
  const which = job.kind === "move_event" ? { sub: `${job.was.title} \u00b7 ${slotWords(job.to)}` } : job.kind === "cancel_events" ? { sub: job.events.map((x) => `${x.was.title} \u00b7 ${slotWords({ ...x.was, date: job.on ?? x.was.date })}`).join(", ") } : {};
  return { kind: "choose", title: off ? "Take It Off Your Calendar?" : "Move It on Your Calendar?", lines: [NOTHING], options: [{ key: "change", label: off ? "Cancel It" : "Move It", ...which, act: keepAct(job) }, { key: "keep", label: "Just Remember It", sub: capital(says), say: keep }] };
}
/** "No more practice on Tuesdays", "cancel the Tuesday practices", "stop practice for good": what comes back is taken off that day, or off the calendar where
 *  that is its only one, from its next day on (again.ts, and the card a whole series asks with). With nothing by that name on that day, "no games on
 *  Sundays" is a rule of his, and a cancel has nothing to cancel. */
const ON_DAY = "(?:sun|mon|tues|wednes|thurs|fri|satur)day", ON_DAYS = `${ON_DAY}s?(?:\\s*(?:,|and|&|or)\\s*(?:and\\s+)?${ON_DAY}s?)*`, DAY_IS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const OFF_SAID = "^(?:(?:ok|okay|so|alright|well|yeah|please|there['\\u2019]?s|there\\s+(?:is|are))[,\\s]+)*", NO_MORE = "(?:\\s+(?:any\\s?more|from\\s+now\\s+on|going\\s+forward|for\\s+good|permanently))*[.!]*$", OF_THEM = "(?:(?:doing|having|the|my|our|all)\\s+)*";
const OFF_DAYS: readonly { is: RegExp; at: readonly [verb: number, what: number, days: number] }[] = [
  { is: new RegExp(`${OFF_SAID}(no\\s+more|no|stop|cancel|call\\s+off|drop|quit|end)\\s+${OF_THEM}(\\S.*?)\\s+(?:on\\s+(?=${ON_DAY}s\\b)|every\\s+)(${ON_DAYS})${NO_MORE}`, "i"), at: [1, 2, 3] },
  { is: new RegExp(`${OFF_SAID}(take)\\s+${OF_THEM}(\\S.*?)\\s+off\\s+(?:of\\s+)?(?:my\\s+)?(?=${ON_DAY}s\\b)(${ON_DAYS})${NO_MORE}`, "i"), at: [1, 2, 3] },
  { is: new RegExp(`${OFF_SAID}(no\\s+more|stop|cancel|call\\s+off|drop|quit|end)\\s+${OF_THEM}(${ON_DAYS})\\s+((?:\\S+\\s+){0,2}?\\S+s)${NO_MORE}`, "i"), at: [1, 3, 2] },
  { is: new RegExp(`${OFF_SAID}(stop|cancel|call\\s+off|drop|quit|end)\\s+${OF_THEM}(\\S.*?)\\s+(?:for\\s+good|permanently|forever)[.!]*$`, "i"), at: [1, 2, 0] },
  // "No more Wednesdays" is about the thing just talked about, and says which days of it.
  { is: new RegExp(`${OFF_SAID}(no\\s+more)\\s+${OF_THEM}(?!${ON_DAYS}(?:\\s+any\\s?more)?[.!]*$)(\\S+(?:\\s+\\S+){0,3}?)(?:\\s+any\\s?more)?[.!]*$`, "i"), at: [1, 2, 0] },
];
async function offDays(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  if (c.pin) return null;
  for (const { is, at: [verb, what, days] } of OFF_DAYS) {
    const m = is.exec(text.trim());
    if (!m) continue;
    const on = days ? [...m[days]!.toLowerCase().matchAll(/(sun|mon|tue|wed|thu|fri|sat)\w*day/g)].map((d) => DAY_IS.indexOf(d[1]!)) : [0, 1, 2, 3, 4, 5, 6], all = (await desk.events()).filter(repeats);
    const found = [m[what]!, m[what]!.replace(/s$/i, "")].map((q) => ({ q, evs: all.filter((e) => e.data.recurrence === "weekly" && weekdaysOf(e.data).some((d) => on.includes(d)) && eventsNamed(q, [e], desk.today).length > 0) })).find((x) => x.evs.length);
    if (!found) return /^(?:cancel|call)/i.test(m[verb]!) && days ? tell(lineCase(`No ${titleCase(m[what]!)} on ${titleCase(m[days]!)} · Nothing Was Changed`)) : null;
    const only = found.evs.every((e) => weekdaysOf(e.data).every((d) => on.includes(d))), as = only ? `cancel every ${found.q}` : `drop ${on.map((d) => `${WEEK_DAY[d]!}s`).join(" and ")} from ${found.q}`;
    return oneThing(as, desk, c, as);
  }
  return null;
}
const WEEK_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
async function changing(asked: string, text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const said = sameNight(asked, desk.today, desk.now), day = readCancelDay(said, desk.today), slide = readMoveDay(said, desk.today), part = day || slide ? null : readCancelPart(said, desk.today);
  if (slide) return movingDay(slide, text, desk);
  if (part === "which") return { kind: "question", title: "Which Day Should I Clear?", fill: "clear my schedule ", lines: ["Nothing Was Changed"] };
  if (part) return cancelDay(part.day, desk, part);
  if (day) return cancelDay(day, desk);
  const all = sweep(tidyAsk(asked));
  if (all) { const r = await editing(all, text, desk, c); if (r) return r; }
  const back = readComesBack(asked), left = back?.act === "skip" && back.when && !c.pin ? pointed(back.query, c.history, ["event", "task"]) : null, of_ = left?.length === 1 && left[0]!.kind === "event" ? (await desk.events()).find((x) => x.id === left[0]!.id) : undefined;
  // "Not next Tuesday though", "except the 12th", of something on his calendar that comes back: that day of it is called off, as "cancel practice next Tuesday" is.
  if (of_ && back?.act === "skip") return repeats(of_) ? oneThing(`cancel ${of_.data.title} ${back.when}`, desk, { ...c, asSaid: true }, `cancel ${of_.data.title} ${back.when}`) : null;
  const put = back && (await onRecord(back, text, desk, c, (row) => setOf(back, row, desk)));
  if (put) return put;
  // "Coach says practice is at 6 now": somebody else said it, so nothing of his changes on their word (the team's rule of 22 December 2026). It is put
  // to him, and the tap is his.
  const asks = THEY_ASK.exec(said), theirs = asks ? `${/^(?:cancel|call\s+off)/i.test(asks[2]!) ? "cancel" : "move"} ${asks[3] && !/^(?:it|that|this)$/i.test(asks[3]) ? asks[3] : asks[1]!}${asks[4] ? ` to ${asks[4]}` : ""}` : TOLD_HIM.exec(said)?.[1], of = theirs ? readEventChange(theirs) : null;
  const what = of?.query.replace(/\s+(?:(?:on|for|this|next)\s+)*(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\s+(?:morning|afternoon|evening|night))?$/i, "");
  if (of && what && (await desk.events()).some((ev) => namedBy(what, ev.data.title)?.sure)) {
    const r = await moving({ ...of, stated: true }, theirs!, desk, c);
    return r?.kind === "do" ? { ...r, jobs: r.jobs.map((j) => ({ ...j, own: false })) } : r;
  }
  const said_ = readEventChange(said), e = said_?.kind === "cancel" && said_.stated && somebodyOff(said, (await desk.people()).map((p) => p.data.name)) ? null : said_;
  if (e) { const r = await moving(e, text, desk, c); if (r) return r; }
  const to = e ? null : await toWhen(asked, desk, c);
  if (to) return to;
  const r = readRecordEdit(asked);
  if (!r) return null;
  return editing(r, text, desk, c);
}

// ---- A MESSAGE ----

/** "Say I'm 20 minutes late instead", with the text to Marco still on the screen: the same message, in the words he says now. */
const SAY_IT = /^(?:(?:no|yes|yeah|ok|okay|actually|wait|but|just|please)[,\s]+)*(?:say|make\s+it\s+(?:say|read)|change\s+it\s+to\s+say|have\s+it\s+say|it\s+should\s+(?:say|read)|tell\s+(?:him|her|them))\s+(?:that\s+)?(.+?)(?:\s+instead)?[.]?$/i;
async function messaging(asked: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const again = c.part ? null : SAY_IT.exec(oneShot(asked)), card = again ? [...lastTurn(c.history)].reverse().find((m) => { const a = askOf(m), was = actOf(a?.act); return was?.kind === "draft_message" && !!was.medium && (a!.state === "open" || a!.state === "declined"); }) : undefined, was = card ? actOf(askOf(card)!.act) : null;
  if (again && card && was?.kind === "draft_message") {
    const r = readMessage(`${was.medium === "email" ? "email" : "text"} ${was.name} that ${again[1]!}`, await desk.people());
    if (r?.body) return { kind: "do", jobs: [{ content: { ...was, body: r.body, ...(was.medium === "email" ? { subject: r.body.replace(/[.!?]+$/, "").slice(0, 60) } : {}) }, own: true, over: card.id }] };
  }
  const people = await desk.people(), moved = c.last.moved ? (await desk.events()).find((e) => e.id === c.last.moved!.id) : undefined;
  const m = readMessage(asked, people, { changed: !!moved });
  if (!m) return null;
  const who = c.pin ? m.people.filter((p) => p.id === c.pin) : m.people;
  if (who.length > 1) {
    const areas = await desk.areas();
    return { kind: "choose", title: "Which One?", options: who.slice(0, CHOOSE).map((p) => { const sub = areas.find((a) => a.id === p.data.categoryIds?.[0])?.data.name ?? p.data.email ?? p.data.phone; return { key: p.id, label: p.data.name, ...(sub ? { sub } : {}), say: asked }; }) };
  }
  const p = who[0], first = (p?.data.name ?? m.to).split(/\s+/)[0]!;
  const change = !m.body && moved && m.about && /new|change|update|move|cancel/i.test(m.about);
  const words = change ? tellWords(first, moved!.data.title, { kind: "move", was: c.last.moved!.was ? slotWords(c.last.moved!.was) : "", now: slotWords(moved!.data) }) : null;
  // "Let Kim know when practice is": he asked for the answer to be sent, and his calendar has it.
  const when = m.body ? /^(?:when|what time|what day|where)\s+(.+?)\s+(?:is|starts|will be)[.?!]*$/i.exec(m.body) : null;
  // "Tell Kim when I'm free": his open times are read out, and the words are his.
  const free = m.body ? /^(?:when|what (?:times?|days?))\s+(?:i|we)(?:['\u2019]m|['\u2019]re|\s+am|\s+are)\s+((?:free|available|open|around)\b.*?)[.?!]*$/i.exec(m.body) : null;
  if (free) {
    const open = await c.answer(`when am I ${free[1]!}`);
    return { kind: "question", title: "What Should It Say?", fill: `tell ${p?.data.name ?? m.to} that `, lines: [...(open?.kind === "answer" ? open.text.split("\n").slice(0, 5) : []), "Nothing Was Written Yet"] };
  }
  const on = when ? eventsNamed(when[1]!, await desk.events(), desk.today).find((n) => n.on >= desk.today) : undefined;
  if (when && !on) return { kind: "question", title: "What Should It Say?", fill: `tell ${p?.data.name ?? m.to} that `, lines: [`I Can\u2019t Find ${titleCase(when[1]!.replace(/^(?:the|my|our)\s+/i, ""))} on Your Calendar`, "Nothing Was Written Yet"] };
  const body = on ? `${on.ev.data.title.replace(new RegExp(`\\s+with\\s+${first.replace(/[^\w'-]/g, "")}(?:\\s+\\S+)?$`, "i"), "") || on.ev.data.title} is ${weekdayShortDate(on.on)}${isAllDay(on.ev.data) ? "" : ` at ${clockOf(on.ev.data.start)}`}${/^where/i.test(m.body!) && on.ev.data.location ? `, at ${on.ev.data.location}` : ""}.` : m.body ?? words?.body;
  if (!body) {
    if (p) return { kind: "draft", medium: m.medium, person: p, about: m.about ?? "" };
    return { kind: "unsure", otherwise: tell(`I can't find ${m.to} in your contacts · Nothing was written`) };
  }
  return doing({ kind: "draft_message", medium: m.medium, personId: p?.id ?? "", name: p?.data.name ?? m.to, email: p?.data.email ?? "", ...(p?.data.phone ? { phone: p.data.phone } : {}), subject: words?.subject ?? body.replace(/[.!?]+$/, "").slice(0, 60), body,
    ...(change ? { about: { id: moved!.id, now: eventFacts(moved!.data) } } : {}) });
}

// ---- WHAT SOMEBODY OWES, AND A DECISION TAKEN BACK ----

/** "Kim said she'd send the contract by Friday" (commitments.ts). His own words, so it is kept as he said it, with its Undo. */
async function owing(text: string, desk: Desk): Promise<Read | null> {
  // "Loan Marco 40": done already, or still to do. Which is his to say, and either way it is one tap.
  const lend = /^(?:please\s+)?(?:loan|lend|spot|front)\s+([A-Z][\w'\u2019-]+(?:\s+[A-Z][\w'\u2019-]+)?)\s+(\$?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:dollars|bucks))?(?:\s+for\s+.+)?)$/.exec(oneShot(text));
  if (lend && desk.has.waiting) {
    const t = trackOf(text, { side: "owed", who: lend[1]!, what: lend[2]!, rest: lend[2]! }, await desk.people(), desk.today, desk.at.toISOString());
    return { kind: "choose", title: lineCase(titleCase(oneShot(text))), lines: ["Nothing saved yet"], options: [{ key: "done", label: "Already Did · Track It", sub: `${t.who} Owes You ${t.what}`, act: keepAct(t) }, { key: "task", label: "Add to My Tasks", act: keepAct(filedAs("task", oneShot(text))) }] };
  }
  // "Marco paid me back", and nothing of his was open: how much is the missing half.
  const back = /^([A-Z][\w'\u2019-]+(?:\s+[A-Z][\w'\u2019-]+)?)\s+(?:finally\s+|just\s+)?paid\s+me\s+back[.!]*$/.exec(oneShot(text));
  if (back) return { kind: "question", title: `How Much Did ${back[1]} Pay Back?`, fill: `${back[1]} paid me $`, lines: ["Nothing Open With Them · Nothing saved yet"] };
  // "He owes me $40", and nobody named who he is: the AI reads it with the conversation in front of it, and without it he says who.
  const nobody = /^(?:he|she|they)\s+(?:still\s+)?owes?\s+me\s+(\S.*?)[.!]*$/i.exec(oneShot(text)) ?? /^i\s+(?:still\s+)?owe\s+(?:him|her|them)\s+(\S.*?)[.!]*$/i.exec(oneShot(text));
  if (nobody) return { kind: "unsure", otherwise: { kind: "question", title: /^i\b/i.test(oneShot(text)) ? "Who Do You Owe?" : "Who Owes You?", fill: /^i\b/i.test(oneShot(text)) ? `I owe \u2026 ${nobody[1]!}` : `\u2026 owes me ${nobody[1]!}`, lines: [lineCase(titleCase(nobody[1]!)), "Nothing saved yet"] } };
  const s = readCommitment(text);
  if (!s || (s.side === "owed" && !desk.has.waiting)) return null;
  return doing(trackOf(text, s, await desk.people(), desk.today, desk.at.toISOString()));
}
/** "Revoke that rule": the one he names and it finds, or the one the last answer rested on. Always a card, and never a guess at "that". */
async function revoking(asked: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const r = desk.has.decisions && !readRule(asked) ? readRevoke(asked) : null;
  if (!r) return null;
  const [all, people, areas] = await Promise.all([desk.decisions(), desk.people(), desk.areas()]);
  const a = r.topic ? ruleAnswer(r.topic, { decisions: all, people, areas }, desk.today) : null, id = a ? a.rule?.id ?? null : lastRuleIn(c.history);
  const target = id ? all.find((d) => d.id === id && !d.data.revokedAt && !d.data.supersededById) : undefined;
  if (!target && !r.sure && !a?.card) return null;
  if (!target) return { kind: "answer", text: a && !a.rule ? a.text : "Which decision? · Ask What You Decided First", ...(a?.card ? { card: a.card } : {}) };
  return doing({ kind: "revoke_decision", id: target.id, decision: target.data.decision, says: revokePreview(target) });
}

// ---- WHAT HE TELLS IT TO KNOW (memory.ts) ----

const factRef = (k: Kept) => ({ kind: "fact", id: k.id, label: k.text });
/** Forgetting is a delete, so it is a card. */
function forgetOne(hits: readonly Kept[]): Read {
  const gone = (k: Kept): ProposalContent => ({ kind: "delete_record", of: k.of, id: k.id, title: k.text });
  if (hits.length === 1) return doing(gone(hits[0]!));
  return { kind: "choose", title: "Forget Which One?", lines: ["Nothing is forgotten yet"], options: hits.slice(0, CHOOSE).map((k) => ({ key: k.id, label: k.text, act: keepAct(gone(k)) })) };
}
/** "No, it's 5512", right after a fact was kept or read back to him: the same fact with the new answer in it, in the same record. */
async function factPutRight(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const shown = c.part || !desk.has.facts ? [] : lastShown(lastTurn(c.history), ["fact"]);
  if (!shown.length || shown.length > 3) return null;
  const right = (await desk.facts()).filter((k) => shown.some((s) => s.id === k.id)).flatMap((k) => { const now = putRight(text, k.text, desk.today) ?? numberPutRight(text, k.text); return now ? [{ k, now }] : []; });
  return right.length === 1 ? doing({ kind: "remember", text: right[0]!.now, was: { of: right[0]!.k.of, id: right[0]!.k.id, text: right[0]!.k.text } }) : null;
}
/** "Bump it to 13", right after a decision was made or read back to him: the same decision with the new number in it, in the old one's place. It went looking
 *  through his calendar for something to move to one o'clock (28 December 2026). */
async function decisionPutRight(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const shown = c.part || !desk.has.decisions ? [] : lastShown(lastTurn(c.history), ["decision", "event", "task"]);
  if (shown.length !== 1 || shown[0]!.kind !== "decision") return null;
  const d = (await desk.decisions()).find((x) => x.id === shown[0]!.id && !x.data.revokedAt && !x.data.supersededById), now = d && numberPutRight(text, d.data.decision);
  return d && now ? doing({ kind: "capture_decision", decision: now, from: c.from, replaces: { id: d.id, text: d.data.decision } }, "capture_decision") : null;
}
/** Something that will still be true tomorrow, said in passing or on purpose: kept in his words. Said before, he is told so; said differently before,
 *  the new word takes the old one's place. */
/** "I hate being that guy but shoot Marco a message" was kept as something to know about him. A line with an order in it is not that, unless he said to remember it. */
const FEELS = /^\s*(?:i|we)\s+(?:\w+\s+)?(?:hate|love|like|prefer|enjoy|can['\u2019]?t\s+stand)\b/i;
const saidToKeep = (text: string): boolean => /^\s*(?:[a-z]+[,\s]+)?(?:please\s+)?(?:remember|remind\s+me\s+that|don['\u2019]?t\s+forget|keep\s+in\s+mind|note|for\s+(?:future\s+)?reference|just\s+so\s+you\s+know|fyi|save|log|write|jot|make\s+(?:a\s+)?note)\b/i.test(text);
async function remembering(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  if (!desk.has.facts) return null;
  const today = desk.today, gone = c.part ? null : readForget(text);
  if (gone !== null) {
    const facts = await desk.facts(), shown = gone ? [] : lastShown(lastTurn(c.history), ["fact"]), hits = gone ? factsNamed(gone, facts) : facts.filter((k) => shown.some((s) => s.id === k.id));
    // "Forget the milk" is about his list.
    return hits.length ? forgetOne(hits) : gone ? deleteNamed(gone, desk, c.pin, text) : null;
  }
  const pre = readPrefix(text), told = pre?.kind === "rule" ? { text: pre.text, self: pre.category, rule: true as const } : null;
  // A detail about somebody goes on their card, where the rest of the app reads it (paste/personLine.ts).
  const card = told ? null : personLine(oneShot(text)), f = told || (card && card.field !== "note") ? null : readFact(text, today);
  if (!told && !f) return null;
  if (!saidToKeep(text) && (!told || FEELS.test(text)) && wantsDone(oneShot(text))) return null;
  // "My flight is delayed to 8" is a change to the flight, not something to know about it.
  if (!told && (TOLD_MOVED.test(text) || /\b(?:cancell?ed|called off|rained out)\b/i.test(text)) && ((e) => !!e && (e.kind !== "move" || readsWhen(e.when, today)))(readEventChange(text))) return null;
  // "Dinner is at Lupa", with a dinner on his calendar: that is where it is.
  const where = told ? null : readRecordEdit(text);
  if (where?.act === "place" && where.stated) { const people = await desk.people(); if (eventsNamed(where.query, await desk.events(), today).some((n) => itsOwnName(where.query, n.ev.data.title, people, today))) return null; }
  const facts = await desk.facts(), { same, was } = f ? meets(f, facts, today) : { same: facts.find((k) => k.text.toLowerCase() === told!.text.toLowerCase()), was: undefined };
  if (same) return tell(`I have that one already · ${same.text}`, [factRef(same)]);
  return doing({ kind: "remember", ...(told ?? { text: onItsDate(was ? newWords(f!, was.text, today) : f!.text, today), ...(f!.self ? { self: f!.self } : {}) }), ...(was ? { was: { of: was.of, id: was.id, text: was.text } } : {}) });
}

// ---- A DECISION, OR SOMETHING FOR HIS INBOX ----

/** "We're dropping the 9U team for good", "we're not doing Sunday practices anymore": settled, and it says so itself. */
const SETTLED = /^(?:(?:ok|okay|so|alright|yeah|well)[,\s]+)*(?:we|i)(?:['\u2019](?:re|m)|\s+are|\s+am)\s+(?:not\s+\w+ing|no\s+longer\s+\w+ing|dropping|cutting|quitting|ending|scrapping|closing|getting\s+rid\s+of|done\s+with|sticking\s+with|switching|moving\s+to|raising|lowering|capping|charging)\s+\S.*?\s*,?\s+(?:for\s+good|from\s+now\s+on|going\s+forward|permanently|any\s?more|(?:this|next)\s+(?:year|season|spring|summer|fall|winter))[.!]*$/i;
/** "I've decided, no more Friday night lessons. I'm too fried by then": what he decided, and why where he says it after. */
const DECIDED = /^(?:(?:ok|okay|so|alright|yeah|well|and|but)[,\s]+)*(?:i|we)(?:['\u2019]ve|\s+have)?\s+(?:(?:just|finally|already|pretty\s+much)\s+)*decided\s*[,:]?\s+(?:that\s+)?(?!(?:if|when|what|how|where|who|whether|to|on|it|against|not\s+to|about)\b)(\S+\s+\S.*?)[.!]*$/i;
/** "No more lessons on Fridays", "no texting after 9", "from now on no games on Sundays": a rule, in the words people make one with. */
const RULED = /^(?:(?:ok|okay|so|alright|well|yeah)[,\s]+)*(?:(?:from\s+now\s+on|new\s+rule|house\s+rule|going\s+forward)[,:]?\s+)?no\s+(?:more\s+)?(?!(?:need|problem|one|way|idea|clue|doubt|worries|rush|big|matter|reason|longer|thanks?|sir|he|she|they|we|i|it|that|this|not)\b)[a-z][\w'\u2019-]*(?:\s+(?!(?:on|after|before|during|past|at|is|are|was|were|until|till)\b)[\w'\u2019-]+){0,3}\s+(?:(?:on|over|during)\s+(?:(?:the|a)\s+)?(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days|week(?:ends?|days|nights)|school\s+nights|game\s+days)|(?:after|before|past)\s+(?:\d{1,2}(?::\d{2})?(?:\s*[ap]m)?|noon|midnight|dark|bed(?:time)?|dinner|lunch|games)|(?:at|during)\s+(?:the\s+)?(?:dinner|lunch|breakfast|the\s+table|practices?|games|meals|table|lessons))(?:\s+(?:anymore|any\s+more|from\s+now\s+on|going\s+forward|ever|again|for\s+me|for\s+us))*[.!]*$/i;
const DECIDES = new Set("we were i im ive weve decided decide deciding decision going go use using pick picked picking chose choose settled settle final call its is are will be now instead actually stick sticking staying stay changed mind no not doing do have".split(" "));
/** What a decision is about: its words without the deciding. */
const about_ = (s: string) => meaning(s).filter((w) => !DECIDES.has(w));
/** The decision in force about the same thing: both end on the same noun ("blue uniforms", "red uniforms"), or share most of what they say. */
async function decidedBefore(words: string, desk: Desk): Promise<{ id: string; text: string } | null> {
  const now = about_(words), alike = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && a.replace(/(?:es|s)$/, "") === b.replace(/(?:es|s)$/, ""));
  if (!now.length) return null;
  const held = (await desk.decisions()).filter((d) => !d.data.supersededById && !d.data.revokedAt && d.data.decision.trim().toLowerCase() !== words.trim().toLowerCase());
  const hit = held.find((d) => { const was = about_(d.data.decision), both = now.filter((w) => was.some((x) => alike(w, x))); return was.length > 0 && both.length > 0 && (alike(now.at(-1)!, was.at(-1)!) || both.length >= Math.max(2, Math.ceil(Math.min(now.length, was.length) / 2))); });
  return hit ? { id: hit.id, text: hit.data.decision } : null;
}
async function deciding(text: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const canShorten = desk.ai, fits = (w: string | null, max: number) => (w && w.length > max && canShorten ? null : w);
  const words = fits(decisionWords(text), 300);
  if (words !== null) {
    if (!words) return tell("What did you decide?");
    if (words.length > 300) return tell("Use up to 300 characters for the decision");
    return doing({ kind: "capture_decision", decision: capital(words), from: c.from }, "capture_decision");
  }
  // "Actually we're going with red uniforms", with blue decided: the new one stands in its place. Said with no sign that he changed his mind, whether
  // it does is his to say, because home and away can both be true.
  const LEAD = /^(?:(?:no|nope|actually|wait|sorry|ok|okay|scratch that|never ?mind|change of plans|(?:i|we)(?:['\u2019]?ve| have)? changed (?:my|our) minds?)\b[,.:\s]*)+/i, shot = oneShot(text), turned = LEAD.test(shot) || /\b(?:instead|not anymore|no longer)\b/i.test(shot);
  const line = desk.has.decisions ? decisionLine(shot.replace(LEAD, "")) : null;
  // Its "No" is the whole of a rule, and never a word on the way to it.
  if (desk.has.decisions && !line && RULED.test(shot)) return doing({ kind: "capture_decision", decision: capital(shot.replace(/^(?:(?:ok|okay|so|alright|well|yeah)[,\s]+)+/i, "").replace(/[.!]+$/, "")), from: c.from }, "capture_decision");
  // "We're not doing Sunday practices this spring. Everybody's burnt out": what is settled, and why in the breath after it.
  const [ruled, ...since] = desk.has.decisions && !line ? shot.split(/(?<=\S)[.;]\s+|,?\s+(?=(?:be)?cause\b)/) : [], reason = since.join(". ").replace(/^(?:be)?cause\s+/i, "").replace(/[.!]+$/, "").trim();
  if (ruled && SETTLED.test(ruled) && (!reason || (reason.split(/\s+/).length < 16 && !wantsDone(reason) && !/\?/.test(reason)))) return doing({ kind: "capture_decision", decision: capital(ruled.replace(LEAD, "").replace(/[.!,\s]+$/, "")), ...(reason ? { why: capital(reason) } : {}), from: c.from }, "capture_decision");
  const settled = desk.has.decisions && !line ? DECIDED.exec(shot)?.[1]?.split(/(?<=\S)[.;]\s+|,?\s+(?=(?:be)?cause\b)/) : undefined;
  let why = settled?.slice(1).join(". ").replace(/^(?:be)?cause\s+/i, "").trim();
  // "I've decided, no more. Friday night lessons.": the phone's own stop in the middle of it. "No more" by itself is no decision, and is never saved as one.
  if (settled && /^(?:no|no\s+more|not|not\s+\w+ing)[,\s]*$/i.test(settled[0]!)) {
    if (!settled[1] || /^(?:i|we|he|she|they|it|there|that|this|you|everybody|everyone|nobody)\b/i.test(settled[1])) return { kind: "unsure" };
    settled.splice(0, 2, `${settled[0]!.replace(/[,\s]+$/, "")} ${settled[1]}`); why = settled.slice(1).join(". ").replace(/^(?:be)?cause\s+/i, "").trim();
  }
  if (settled && !wantsDone(settled.join(". "))) return doing({ kind: "capture_decision", decision: capital(settled[0]!.replace(/[,\s]+$/, "")), ...(why ? { why: capital(why) } : {}), from: c.from }, "capture_decision");
  if (line) {
    const said = line.decision.charAt(0).toUpperCase() + line.decision.slice(1), old = await decidedBefore(said, desk), made = (replaces?: { id: string; text: string }): ProposalContent => ({ kind: "capture_decision", decision: said, from: c.from, ...(replaces ? { replaces } : {}) });
    if (old && turned) return doing(made(old), "capture_decision");
    if (old) return { kind: "choose", title: "In Place of the Last One?", lines: [`Decided Before · ${old.text}`, "Nothing saved yet"], options: [{ key: "yes", label: "Replace It", sub: said, act: keepAct(made(old)) }, { key: "both", label: "Keep Both", act: keepAct(made()) }] };
    if (turned) return doing(made(), "capture_decision");
  }
  // "Add a task", and nothing after it: what it says is the one thing missing, and his next line is it.
  const bare = /^(?:please\s+|can you\s+|could you\s+)*remind me(?:\s+(?:later|please))?[.!?]*$/i.test(oneShot(text)) ? "reminder"
    : /^(?:please\s+|can you\s+|could you\s+)*(?:add|create|make|start|set|new)\s+(?:me\s+)?(?:an?\s+|another\s+)?(?:new\s+)?(task|to-?do|reminder|note)(?:\s+for me)?[.!?]*$/i.exec(oneShot(text))?.[1]?.toLowerCase();
  if (bare) return bare === "reminder" ? { kind: "question", title: "Remind You of What?", fill: "remind me to " } : bare === "note" ? { kind: "question", title: "What Should the Note Say?", fill: "note: " } : { kind: "question", title: "What Should the Task Say?", fill: "add a task to my inbox to " };
  const title = fits(inboxTitle(text), 200);
  if (title !== null) {
    if (!title) return { kind: "question", title: "What Should the Task Say?", fill: "add a task to my inbox to " };
    if (title.length > 200) return tell("Use up to 200 characters for the task");
    return doing({ kind: "create_task", text: titleCase(title) }, "create_task");
  }
  if (!desk.has.decisions) return null;
  // A failure bubble is not something HAiGEN proposed, and a card is answered with a tap, so a "yes" never resolves against either.
  const prev = c.part ? undefined : [...c.history].reverse().find((m) => m.data.role === "jarvis" && m.data.provenance?.kind !== "error" && !m.data.provenance?.ask && !m.data.provenance?.plan);
  const cap = detectDecision({ role: "user", text }, prev ? { role: "assistant", text: prev.data.text } : null);
  if (!cap) return null;
  // "Practice 5 o'clock instead of what it says now, fix it" was kept as a decision. A line that asks for something is not one, unless he says he decided.
  if (wantsDone(shot) && !/\b(?:decid(?:e|ed|ing)|decisions?|going\s+with|go\s+with|settled|rul(?:e|ed|ing)|final|from\s+now\s+on|we['\u2019]?re\s+(?:not\s+)?(?:doing|using|going))\b/i.test(shot)) return null;
  return doing({ kind: "capture_decision", decision: capital(cap.decision), ...(cap.why ? { why: cap.why } : {}), ...(cap.ruledOut?.length ? { ruledOut: cap.ruledOut.join(", ") } : {}), from: c.from }, "capture_decision");
}

// ---- SOMETHING NEW TO KEEP ----

const SMALL = /^(?:i|we|he|she|they|you|it|its|this|that|there|here|not|no|yes|so|if|but|or|and|because|maybe|hmm+|ugh|wow|idk|dunno|what|when|where|who|why|how|is|are|was|were|am|do|does|did|can|could|should|would|will|open|start|stop|log|show|send|play|turn|set|go|run|finish|done|ok|okay|please|let|lets|let's|never|always)$/i;
/** "Milk", "new cleats", "gym bag": a thing on a list, said the way people say them. */
function shortThing(text: string, people: readonly Person[]): boolean {
  const t = oneShot(text), words = t.split(/\s+/);
  if (words.length > 4 || t.length > 40 || /[?\d:;]/.test(t) || SMALL.test(words[0]!) || /\b(?:is|are|was|were|not|isn't|sure|went|has|had|me|you|us)\b/i.test(t)) return false;
  return !people.some((p) => [p.data.name, p.data.name.split(/\s+/)[0]!, ...(p.data.aliases ?? [])].some((n) => n.toLowerCase() === t.toLowerCase()));
}
const REMIND = /^(?:(?:please|can you|could you|would you)\s+)*(?:remind me|set (?:a|me a) reminder)\s+(?:[\w'\u2019,]+\s+){0,5}?(?:to|about|that|for)\s+(.+)$/i;

/** What the app keeps of his has names of its own, and what is added to one of those is not a chore. */
const ADDS_TO = /^(?:please\s+)?add\s+(?!(?:another\s+|an?\s+)?(?:\d+(?:\.\d+)?|two|three|five|ten|fifteen|twenty)\s*(?:lbs?|pounds?|kgs?|kilos?|reps?|sets?|plates?)\b)(?:(?!\bto\b).)+?\s+to\s+(?:the|my|our|his|her|their|[A-Za-z][\w-]*['\u2019]s)\s+(?!.*\b(?:lists?|calendar|schedule|notes?|projects?|goals?|areas?|budgets?|bills?|events?|tasks?|to-?dos?|reminders?|tracker|contacts?|cards?|plans?|day|week|routine|workouts?|programs?|sessions?|log|folder|brain|memory|chat|room|inbox|invite|meeting|appointment)\b)\S/i;

const NEWS_END = /^(?!(?:get|have|make|keep|is|are|to|call|check|see)\b)\S.*\s(?:cancell?ed|arrived|shipped|delivered|delayed|approved|denied|confirmed|declined|accepted|signed|sold\s+out|closed|broken|fixed|gone)[.!]*$/i;
/** "Kim wants the roster", "the kids need new cleats": somebody wants something of him, and he says it so it is not forgotten. Not how they are. */
const WANTS_OF_HIM = /^(?:[A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?|(?:my|the|our)\s+[a-z][\w'\u2019-]*)\s+(?:(?:still|also|really)\s+)*(?:needs?|wants?)\s+(?:the|an?|his|her|their|my|our|\d+|some|more|new)\s+(?!(?:(?:good|quick|little|big|long|real|short)\s+)*(?:break|rest|nap|minute|moment|hug|win|vacation|day\s+off|night\s+off|week\s+off|drink|hand)\b)\S/;
/** "The insurance form is due January 5", "Marco needs a call by Friday": a day to have it done by makes it something to do, whatever else it says. */
const DEADLINE = /\b(?:due(?:\s+(?:on|by))?|by|before|no later than)\s+(?:(?:the|this|next|end of|coming|upcoming)\s+)*(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|week|month|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\d{1,2}(?:st|nd|rd|th|\/))/i;

/** "... before the clinic", "... before practice": what it has to be done ahead of. A meal, bed and work are times of any day. */
const BEFORE_IT = /\bbefore\s+((?:(?:the|my|our|this|that)\s+(?!(?:end|week|weekend|month|year|day|morning|afternoon|evening|night|holidays?|deadline|first|next|last)\b)[a-z][\w'\u2019 -]{2,40}?)|[A-Z][\w'\u2019-]*['\u2019]s\s+[a-z][\w -]{2,30}?|practice|tryouts|camp|church)[.!]*$/;
/** "Wyatt Saturday at 12:30": only who it is with. His own calendar says what he has with him ("Lesson with Wyatt", more than once), or with everybody
 *  ("Lesson with ..."), and it is called what those are. One dinner with Marco is no habit, "Marco Out" says more than who, and two kinds of thing with one
 *  person is his to say: all of those stay as he said them. */
async function asUsual(e: ParsedEntity, desk: Desk): Promise<ParsedEntity> {
  const title = e.title.trim(), first = lower(title.split(/\s+/)[0]!);
  if (e.kind !== "event" || !/^[A-Za-z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?$/.test(title)) return e;
  const people = await desk.people();
  if (/\s/.test(title) && !people.some((p) => lower(p.data.name) === lower(title))) return e;
  const met = (await desk.events()).flatMap((x) => { const m = /^(\S+(?:\s+\S+)?)\s+with\s+(\S+)(?:\s+\S+)?$/i.exec(x.data.title.trim()); return m ? [{ what: m[1]!, who: lower(m[2]!), title: x.data.title.trim(), again: repeats(x) }] : []; });
  const his = [...new Set(met.filter((x) => x.who === first).map((x) => x.title))], kinds = [...new Set(met.map((x) => lower(x.what)))], known = people.some((p) => lower(p.data.name.split(/\s+/)[0]!) === first), often = met.filter((x) => x.who === first).length > 1 || met.some((x) => x.who === first && x.again) || (kinds.length === 1 && met.length > 1);
  const as = his.length ? (his.length === 1 && often ? his[0]! : null) : known && kinds.length === 1 && met.length > 1 ? `${met[0]!.what} with ${title}` : null;
  return as ? { ...e, title: as } : e;
}
const WHICH_OF_IT: Read = { kind: "unsure", otherwise: { kind: "question", title: "Put What on Your List?", fill: "add ", lines: ["Nothing saved yet"] } };
async function filing(text_: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const text = c.entity ? text_ : thisThen(text_), e = c.entity ?? classifyLine(text, desk.today, c.ctx), people = await desk.people(), today = desk.today;
  // A DAY HE NAMED THAT NO DATE CAN BE PUT TO is asked for, and nothing is saved until he has said (30 December 2026; paste/noDay.ts).
  if (e.noDay) return whatDay(text, e.noDay, today);
  if (e.dayClash && (e.start || e.date)) return whichDay(text, e.dayClash, today);
  // "Call her tomorrow", "pick it up Friday": what he will read on his list has to say who and what. It is put back from what was just said or shown, or the
  // AI reads it with the conversation in front of it. Nothing is ever saved by the name of "It" (itThat.ts).
  const loose_ = c.asSaid || (e.kind === "fact" || e.kind === "decision") ? null : vague(e.title, people);
  if (loose_ || (!c.asSaid && onlyPoints(e.title))) {
    const t = thatDay(text, c.history, today), named_ = restored(t, e.title, c.history, people, desk.at.getTime()), { entity: _e, ...rest } = c;
    if (named_ && !onlyPoints(classifyLine(named_, today, c.ctx).title)) return filing(named_, desk, { ...rest, asSaid: true });
    if (onlyPoints(e.title)) return { kind: "unsure", otherwise: e.reminder ? { kind: "question", title: "Remind You of What?", fill: "remind me to ", lines: ["Nothing saved yet"] } : { kind: "question", title: "What Should It Say?", fill: "add ", lines: ["Nothing saved yet"] } };
    // "Print it", and nothing before it that it could be: what to print is the one thing missing.
    const what = loose_ === "it" || loose_ === "who" ? doesToWhat(e.title) : null, hole = what ? text.replace(new RegExp(`\\b${what.word}\\b(?=[^\\w'\\u2019]|$)`, "i"), "\u2026") : "";
    if (what && hole.includes("\u2026")) return { kind: "unsure", otherwise: { kind: "question", title: lineCase(titleCase(what.ask)), fill: hole.trim(), lines: ["Nothing saved yet"] } };
    const as = await filing(t, desk, { ...rest, asSaid: true });
    if (!as || as.kind === "unsure") return as;
    // "Call the electric one": which one is his to say, and it is never filed by that name.
    const gap = loose_ === "which" && as.kind === "do" ? gapped(text) : null;
    return { kind: "unsure", otherwise: gap ? { kind: "question", title: "Which One?", fill: gap, lines: ["Nothing saved yet"] } : as };
  }
  // "Sort out the plumber one for Friday": "the plumber one" is one he has. The AI reads what he wants done with it; without it, he says which.
  const one = c.part || e.kind !== "task" ? null : /\bthe\s+([\w'\u2019-]+(?:\s+[\w'\u2019-]+)?)\s+ones?\b/i.exec(text), mine_ = one && !/^(?:first|second|third|last|next|other|same|new|old|big|small|only|right|wrong|red|blue|black|white|green)$/i.test(one[1]!) ? whichNamed(one[1]!, open(await desk.tasks()), (t) => t.data.text) : [];
  if (mine_.length) {
    const due = e.date && e.date >= today ? e.date : null, got = await c.planned(e);
    return { kind: "unsure", otherwise: { kind: "choose", title: "Which One?", lines: [NOTHING], options: [
      ...mine_.slice(0, 3).map(({ row }) => ({ key: row.id, label: row.data.text, sub: due ? `Due ${weekdayShortDate(due)}` : row.data.due ? `Due ${weekdayShortDate(row.data.due)}` : "No Date", ...(due ? { act: keepAct({ kind: "edit", of: "task", items: [{ id: row.id, title: row.data.text }], set: { act: "due", due } } as ProposalContent) } : { say: `show me ${row.data.text}`, pin: row.id }) })),
      ...(got ? [{ key: "new", label: "Add a New Task", sub: titleCase(e.title), act: keepAct({ kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }) }] : [])] } };
  }
  const keep = async (x: ParsedEntity): Promise<Read | null> => {
    const called = x.kind === "note" ? noteNamed(x.body ?? x.title) : null;
    if (called) x = { ...x, title: titleCase(called) };
    if (x.kind === "task" && !x.reminder && !x.expense && !c.asSaid && pointsBack(x.title.replace(/^(?:save|add|put|keep|log|track)\s+/i, ""))) return c.part ? { kind: "unsure", scrap: true } : WHICH_OF_IT;
    if (x.kind === "event" || x.kind === "task" ? aScrap(x.expense ? x.expense.merchant : x.title, x.expense ? "money" : x.kind) : x.expense && aScrap(x.expense.merchant, "money")) return { kind: "unsure", scrap: true };
    // "Get new batteries before the clinic": it is due the day before that, which is on his calendar. One of them, or it says nothing of which.
    if (x.kind === "task" && !x.date && !x.reminder && !x.recurrence && !x.bill && !x.expense) {
      const what = BEFORE_IT.exec(x.words ?? text)?.[1], there = what ? eventsNamed(what.replace(/^(?:the|my|our|this|that)\s+/i, ""), await desk.events(), today) : [], first = there.map((n) => n.on).sort()[0];
      if (first && first >= today && new Set(there.map((n) => lower(n.ev.data.title))).size === 1) x = { ...x, date: first > today ? addDays(first, -1) : today };
    }
    // Said again because he was not sure it was heard: it is there once.
    // "Remind me to call the plumber at 9", and calling the plumber is on his list: that one rings, and there are not two of it.
    if (x.kind === "task" && x.reminder?.time && repeatRuleOf(x.reminder).kind === "once" && !x.bill) {
      const about = /\bremind\s+me\s+(?:(?!(?:to|that|about|of)\b)\S+\s+){0,8}?(?:about|of)\b/i.test(x.words ?? text) || /\breminder\s+(?:about|for)\b/i.test(text), free = open(await desk.tasks()).filter((t) => canRing(t, today));
      const same = free.filter((t) => plainName(t.data.text) === plainName(x.title)), near = same.length ? same : about ? whichNamed(x.title, free, (t) => t.data.text).map((n) => n.row) : [];
      const at = { time: x.reminder.time, date: x.reminder.startDate ?? today };
      if (near.length === 1) return doing(near[0]!.data.reminder?.time ? remindAt(near[0]!, at, desk) : ringTask({ id: near[0]!.id, text: near[0]!.data.text, due: near[0]!.data.due }, at, text));
    }
    // "Call the plumber tomorrow", with calling the plumber on his list and no day on it: it gets the day.
    if (x.kind === "task" && x.date && !x.reminder && !x.recurrence && !x.bill && !x.alsoOn?.length) {
      const same = open(await desk.tasks()).filter((t) => !t.data.due && !t.data.recurrence && !t.data.bill && !t.data.reminder && plainName(t.data.text) === plainName(x.title));
      // "Buy cones", and a little later "buy cones for Saturday too": that is another one, and the first keeps to itself.
      const another = c.last.lately.some((x) => x.id === same[0]?.id) && /\s(?:too|as\s+well|also)[\s.!]*$/i.test(text);
      if (same.length === 1 && !another) return doing({ kind: "edit", of: "task", items: [{ id: same[0]!.id, title: same[0]!.data.text }], set: { act: "due", due: x.date } });
    }
    if (x.kind === "task" && !x.reminder && !x.recurrence && !x.bill) {
      const had = onList(x.title, x.date, await desk.tasks());
      if (had) return tell(lineCase(`${had.data.text} Is on Your List Already · ${had.data.due ? `Due ${weekdayShortDate(had.data.due)}` : "No Date"}`), [{ kind: "task", id: had.id, label: had.data.text }]);
    }
    if (x.kind === "event" && x.date && x.start && !x.recurrence) {
      const had = (await desk.events()).find((e) => e.data.date === x.date && e.data.start === x.start && !repeats(e) && e.data.title.trim().toLowerCase() === x.title.trim().toLowerCase());
      if (had) return tell(lineCase(`${had.data.title} Is on Your Calendar Already · ${slotWords(had.data)}`), [{ kind: "event", id: had.id, label: had.data.title }]);
      // "Practice is at 6 tomorrow", and practice stands there at 5: whether it moved or there are two is his to say, and either way it is one tap.
      // "Practice is at 6", no day said, and the only one coming is Tuesday's at 5: the same question, about that one.
      const coming = /\b(?:is|starts|will be)\s+at\s+\S/i.test(text) && !readWhen(lower(text), desk.today).day ? eventsNamed(x.title, await desk.events(), desk.today).filter((n) => n.on > x.date! && n.on <= addDays(desk.today, 7) && namedBy(x.title, n.ev.data.title)?.sure) : [];
      if (coming.length === 1 && !(await desk.eventsOn(x.date)).some((e) => namedBy(x.title, e.data.title)?.sure)) {
        const { ev, on } = coming[0]!, now_ = slotWords({ ...ev.data, date: on }), ref = { kind: "event", id: ev.id, label: ev.data.title };
        if (ev.data.start === x.start) return tell(lineCase(`${ev.data.title} Is on Your Calendar Already · ${now_}`), [ref]);
        const got = await c.planned(x), to = { date: on, start: x.start, ...(x.end ? { end: x.end } : ev.data.end ? { end: endAfter(x.start, minutesBetween(ev.data.start, ev.data.end)) } : {}) } as { date: string; start: string; end?: string };
        if (got) return { kind: "choose", title: lineCase(`${ev.data.title} Is ${now_}`), lines: [NOTHING], options: [
          { key: "move", label: `Move It to ${clockOf(x.start)}`, sub: repeats(ev) ? `Just ${weekdayShortDate(on)}` : slotWords(to), act: keepAct(moveOf(ev, to, repeats(ev) ? { scope: "one", on } : undefined)) },
          { key: "both", label: "Add a Second One", sub: slotWords({ date: x.date, start: x.start }), act: keepAct({ kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }) }] };
      }
      const day = await desk.eventsOn(x.date), other = day.filter((e) => !isAllDay(e.data) && namedBy(x.title, e.data.title)?.sure && !people.some((p) => namePatterns(p.data.name).some((re) => re.test(x.title))));
      if (other.length === 1 && !(await c.planned(x) === null)) {
        const ev = (await desk.events()).find((e) => e.id === other[0]!.id) ?? null, to = { date: x.date, start: x.start, ...(x.end ? { end: x.end } : ev?.data.end ? { end: endAfter(x.start, minutesBetween(ev.data.start, ev.data.end)) } : {}) } as { date: string; start: string; end?: string };
        if (ev && ev.data.start === x.start && (!x.end || ev.data.end === x.end)) return tell(lineCase(`${ev.data.title} Is on Your Calendar Already · ${slotWords({ ...ev.data, date: x.date })}`), [{ kind: "event", id: ev.id, label: ev.data.title }]);
        const got = ev ? await c.planned(x) : null;
        if (ev && got) return { kind: "choose", title: lineCase(`${ev.data.title} Is There at ${clockOf(ev.data.start)}`), lines: [slotWords({ ...ev.data, date: x.date }), NOTHING], options: [
          { key: "move", label: `Move It to ${clockOf(x.start)}`, ...(repeats(ev) ? { sub: `Just ${weekdayShortDate(x.date)}` } : {}), act: keepAct(moveOf(ev, to, repeats(ev) ? { scope: "one", on: x.date } : undefined)) },
          { key: "both", label: "Add a Second One", sub: slotWords({ date: x.date, start: x.start }), act: keepAct({ kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }) }] };
      }
    }
    // "Remind me today at 3pm", at 5:45: that hour rings nobody. When he wants it is his to say.
    const ring = x.reminder;
    if (ring?.time && ring.repeat?.kind === "once" && ring.startDate === desk.today && ring.time < desk.now && !x.alsoOn?.length) {
      const next = addDays(desk.today, 1), got = await c.planned({ ...x, reminder: { ...ring, startDate: next }, ...(x.date ? { date: next } : {}) }), task = await c.planned({ ...x, reminder: undefined, date: desk.today });
      if (got && task) return { kind: "choose", title: `${clockOf(ring.time)} Has Passed`, lines: [titleCase(x.title), "Nothing saved yet"], options: [
        { key: "next", label: `Remind Me Tomorrow at ${clockOf(ring.time)}`, act: keepAct({ kind: "save", plan: [got.plan], ...(got.names ? { names: got.names } : {}) }) },
        { key: "task", label: "Add It as a Task for Today", act: keepAct({ kind: "save", plan: [task.plan], ...(task.names ? { names: task.names } : {}) }) }] };
    }
    // "8am and 8pm", "the 1st and 15th": one thing he said, and a record for each time it comes round.
    const got: NonNullable<Awaited<ReturnType<LineContext["planned"]>>>[] = [];
    x = await asUsual(x, desk);
    for (const one of eachDay(x)) { const g = await c.planned(one); if (!g) return null; got.push(g); }
    if (got.some((g) => g.plan.kind === "fact") && !saidToKeep(text) && wantsDone(oneShot(text))) return { kind: "unsure" };
    const names = Object.assign({}, ...got.map((g) => g.names ?? {})) as Record<string, string>;
    return doing({ kind: "save", plan: got.map((g) => g.plan), ...(Object.keys(names).length ? { names } : {}) }); };
  // "Remind me to call the bank", with no day and no clock: a reminder all the same, on his list until he gives it a time.
  const remind = REMIND.exec(oneShot(tidyAsk(e.words ?? text)));
  if (remind && !e.reminder && !e.start && (e.kind === "task" || e.kind === "note")) {
    const at = e.date ? { time: c.ctx.morning ?? "08:00", repeat: { kind: "once" as const }, startDate: e.date } : { time: "", scheduleKind: "unscheduled" as const, repeat: { kind: "once" as const }, startDate: today };
    return keep({ ...e, kind: "task", confident: true, reminder: at });
  }
  // What somebody told him is worth keeping as they said it, whatever else it may turn out to be.
  if (e.kind === "note" && !e.confident) return keep({ ...e, confident: true });
  // "The kids are off school January 18" is true of that whole day.
  const off = dayOff(e, today);
  if (off) return keep(off);
  if (e.kind === "task" && !e.start && !e.bill && WANTS_OF_HIM.test(text.trim()) && !looksLikeQuestion(text)) return keep({ ...e, confident: true });
  // A sentence about something is not the name of it: "I moved the session with Kim to Thursday" is never an event called that.
  // "They're delivering the couch Thursday at 2" is told and is still to come, so it goes on his calendar. What has happened never does.
  const toCome = e.kind === "event" && !!e.start && !e.allDay && !!e.date && (e.date > desk.today || (e.date === desk.today && e.start > desk.now)) && !NEWS.test(text) && !/\b(?:said|told|moved|cancell?ed|delayed|postponed|had|did|didn['\u2019]?t)\b/i.test(text);
  // "The lease ends March 1" is a day to know about.
  const ends = e.kind === "task" && !!e.date && e.date > desk.today && /\b(?:ends|starts|begins|opens|closes|expires|runs\s+out)$/i.test(e.title);
  // "Practice ran late, remind me to text coach": how it went is why he is saying it, and never a second thing to do.
  // "Remind me at 6 that the gym is closed" tells nobody anything: it is what he wants to hear at 6.
  const ring = !!e.reminder && /\bremind\s+me\b/i.test(e.words ?? text);
  if ((e.kind === "event" || e.kind === "task") && !ring && isTold(e.title) && (c.part ? NEWS.test(text) && !e.date && !e.start && !e.reminder : !toCome && !ends)) return null;
  // "Nothing on Sunday" is not a thing to do.
  if (/^(?:nothing|something|anything|everything|stuff|things?|it|that|this|(?:(?:no|ok|okay|so|wait|well|actually|instead|maybe|then|now|again|also|too|please|just|sorry|later|same|let['\u2019]?s)\s*)+)$/i.test(e.title)) return null;
  if ((e.kind === "event" || e.kind === "task") && !e.bill && halfRead(e.title)) return null;
  if (e.expense && /\b\d[\d,.]*\s+(?:on|for|at|to)\s/i.test(e.expense.merchant)) return null;
  if (e.noHour && !DEADLINE.test(text)) return whatTime(text, e, desk);
  const sure = e.confident && (e.kind === "event" ? !!e.date && (!!e.start || !!e.allDay) : true);
  if (sure) return keep(e);
  // A thing people meet for, on a day, with no clock: his usual time when his calendar has one, or the whole day. Never a guess, never a task.
  if (e.kind === "task" && !e.confident && e.date && !e.start && !e.recurrence && !sureTask(text) && !DEADLINE.test(text) && (EVENT_WORD.test(lower(e.title)) || IT_IS_ON.test(text))) return whatTime(text, e, desk);
  // "Meeting with Kim next week": everything but the day, and the day is asked for.
  const loose = e.kind === "task" && !e.confident && !e.date && !e.start && !e.often && !sureTask(text) && EVENT_WORD.test(lower(e.title)) && !looksLikeQuestion(text) ? matchDue(lower(text), today) : null;
  if (loose && !isTold(e.title)) { const said = oneShot(text), week = /week/.test(loose.text); return { kind: "question", title: "What Day?", fill: `${week ? said : said.replace(new RegExp(`\\s*${loose.text}`, "i"), "")} on `, lines: [lineCase(titleCase(said)), "Nothing saved yet"] }; }
  // "Work out three times a week" leaves one thing out, and it is asked for: which days they are.
  if (e.often) return { kind: "choose", ...howOften(e.words ?? text, e.often), lines: [lineCase(`${titleCase(e.title)} · ${titleCase(e.often)}`), "Nothing saved yet"] };
  if (sureTask(text) || (e.kind === "task" && e.date && !e.start && DEADLINE.test(text))) return keep({ ...e, kind: "task", confident: true });
  // "Tickets $25": spent already, or still to pay. Which is his to say, and either way it is one tap.
  const sum = e.kind === "task" && !e.confident && !e.date && !e.reminder && !c.part && !e.bill && !looksLikeQuestion(text) ? /\$\s?\d[\d,]*(?:\.\d{1,2})?/.exec(text)?.[0] : undefined;
  if (sum && text.trim().split(/\s+/).length <= 6) {
    const what = oneShot(text).replace(sum, " ").replace(/\s+/g, " ").trim().replace(/^(?:for|on|at|to)\s+/i, "").replace(/\s+(?:for|on|at|is|are|was)$/i, "");
    const [spent, owe] = what ? await Promise.all([`paid ${sum} for ${what}`, `${what} bill ${sum}`].map((l) => c.planned(classifyLine(l, today, c.ctx)))) : [];
    if (spent?.plan.result?.expense && owe) return { kind: "choose", title: lineCase(titleCase(oneShot(text))), lines: ["Nothing saved yet"], options: [["spent", "I Spent It", spent] as const, ["owe", "I Have to Pay It", owe] as const].map(([key, label, p]) => ({ key, label, act: keepAct({ kind: "save", plan: [p.plan], ...(p.names ? { names: p.names } : {}) }) })) };
  }
  // "Add oil to the car", and nothing of his goes by that name: it is a thing to do, in those words.
  if (e.kind === "task" && !e.start && ADDS_TO.test(text.trim()) && !looksLikeQuestion(text)) return keep({ ...e, confident: true });
  if (e.kind === "task" && e.date && !e.start && !EVENT_WORD.test(lower(e.title)) && shortThing(e.title, people) && !looksLikeQuestion(text)) return keep({ ...e, confident: true });
  if (e.kind === "task" && !e.date && shortThing(text, people) && !readNonsense(text, people.map((p) => p.data.name))) return keep({ ...e, confident: true });
  return null;
}
/** "The raffle is on the 9th": it takes place that day, whatever it is called. It was a thing to do by the 9th. */
const IT_IS_ON = /^(?:(?:ok|okay|so|oh|and|also)[,\s]+)*(?:(?:the|my|our)\s+)?(?!(?:it|that|this|he|she|they|there|i|we|you|who|what)\b)(?!(?:[\w'\u2019-]+\s+){0,4}?(?:rent|mortgage|bills?|payments?|deposit|invoice|tuition|dues|fees?|taxes|balance|renewal|deadline|insurance|subscription)\b)[a-z][\w'\u2019-]*(?:\s+[\w'\u2019-]+){0,4}?\s+(?:is|are|will\s+be)\s+on\s+(?:the\s+\d|(?:(?:this|next)\s+)?(?:sun|mon|tues|wednes|thurs|fri|satur)day\b|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d|\d{1,2}\/\d)/i;
/** What he said, with the day left open. One that has gone by is news, unless he asked for it to be put down. */
function whatDay(text: string, no: NoDay, today: string): Read {
  const said = oneShot(text), i = said.toLowerCase().indexOf(no.text);
  if (no.why === "past") return /^(?:(?:please|can\s+you|could\s+you)\s+)*(?:add|put|log|schedule|book|create|save)\b|\b(?:calendar|schedule)\b/i.test(said) ? { kind: "unsure" } : { kind: "unsure", otherwise: { kind: "answer", text: HEARD, talk: true } };
  // The words stay whole around the gap, so his answer finishes his own sentence: "Dentist on … at 3pm".
  const head = (i < 0 ? said : said.slice(0, i)).replace(/\s*\b(?:on|by|in|for)\s*$/i, "").trimEnd(), rest = i < 0 ? "" : said.slice(i + no.text.length).trim();
  const year = /\b(20\d\d)\b/.exec(no.text)?.[1] ?? String(Number(today.slice(0, 4)) + (/^(?:the\s+)?(?:feb|2\/|\S+\s+(?:of\s+)?feb)/.test(no.text) && today.slice(5) > "02-28" ? 1 : 0));
  const why = no.why === "never" ? [lineCase(`There Is No ${titleCase(no.text.trim().replace(/,?\s*20\d\d$/, ""))}${/feb|^2\//.test(no.text) ? ` in ${year}` : ""}`)] : [];
  return { kind: "question", title: "What Day?", fill: rest ? `${head} on \u2026 ${rest}` : `${head} on `, lines: [lineCase(titleCase(said)), ...why, "Nothing saved yet"] };
}
/** Two days his words fit: "Friday the 3rd" when the 3rd is a Saturday, "New Year's" for the night and the day, "December 20" said on the 26th. One tap says which. */
function whichDay(text: string, days: readonly [string, string], today: string): Read {
  const said = oneShot(text), hit = readWhen(lower(said), today).day, i = hit ? said.toLowerCase().indexOf(hit.text) : -1;
  if (i < 0) return { kind: "unsure" };
  const long = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", ...o });
  return { kind: "choose", title: "Which Day?", lines: [lineCase(titleCase(said)), "Nothing saved yet"], options: [...days].sort().map((d) => ({ key: d, label: long(d, { weekday: "long" }), say: said.slice(0, i) + long(d, {}) + said.slice(i + hit!.text.length) })) };
}
async function whatTime(text: string, e: ParsedEntity, desk: Desk): Promise<Read> {
  const events = await desk.events(), name = eventTitle(e.title) || e.title, date = e.date!;
  // "Every Last Thing on It Call It Off · Friday, What Time?" put a piece of his own sentence back to him as a question.
  if (aScrap(name, "event")) return { kind: "unsure", scrap: true };
  const again = e.recurrence ? { ...(e.recurrence === "weekdays" ? { recurrence: "weekly" as const, days: [1, 2, 3, 4, 5] } : { recurrence: e.recurrence, ...(e.days ? { days: e.days } : {}) }), ...(e.interval ? { interval: e.interval } : {}), ...(e.nth ? { nth: e.nth } : {}), ...(e.until ? { until: e.until } : {}) } : {};
  return { kind: "choose", ...askTime(name, [date, ...(e.alsoOn ?? [])], events, text, again), fill: `${oneShot(text)} at ` };
}

// ---- THE READING ----

/**
 * A FAILED READ IS NEVER AN EMPTY LIST (10/10 item 17). A line about something he has, with the list it would be on unread, is never "I can't find
 * it", never the one that happened to be left, and never saved as something new ("Complete the plumber" became a task called that). Null: every list
 * it needs was read, or it is about none.
 */
export function blind(text: string, asked: string, desk: Desk): Extract<Read, { kind: "unread" }> | null {
  if (!desk.missed.size) return null;
  const e = readRecordEdit(asked);
  const on = readDelete(text) ? ["tasks", "calendar", "notes"] : readCancelDay(asked, desk.today) ? ["calendar"] : readEventChange(asked) ? ["calendar", "tasks"]
    : !e ? [] : e.of === "note" ? ["notes"] : e.of === "event" || EVENT_ONLY.has(e.act) ? ["calendar"] : e.of || TASK_ONLY.has(e.act) ? ["tasks"] : ["tasks", "calendar", "notes"];
  const lists = on.filter((l) => desk.missed.has(l));
  return lists.length ? { kind: "unread", lists } : null;
}
/** Heard, and nothing in it to keep. */
export const HEARD = "Got it · Nothing was saved";
const HAVE_IT = /^(?:(?:the|my|our)\s+)?(?:(?!(?:add|make|write|take|start|new|get|buy|print|send|bring|do|finish|review|check|update|type|a|an)\b)[\w'\u2019-]+\s+){1,4}(?:notes?|list|ideas|file|files|receipts?)[.!]*$|^(?:(?:the|my|our)\s+)?(?:notes?|receipts?|files?|list)\s+for\s+\S/i;
/** A thing people look up, by its name and nothing else. */
const TO_KNOW = /^(?:(?:the|my|our)\s+)?(?:(?!(?:add|make|write|take|start|new|get|buy|print|send|bring|do|finish|review|check|update|type|a|an|change|set|find|reset|ask|call|text|email|give|tell|save|remember|need|fix|figure|pick|look|cancel|delete|put|verify|confirm|share|post|order|memorize|learn|and|or|to|for|with|is|was)\b)[\w'\u2019-]+\s+){1,5}(?:(?:pass)?codes?|passwords?|pins?|combos?|combinations?|wi-?fi|(?:phone\s+|account\s+|policy\s+|confirmation\s+|jersey\s+)?numbers?|cell(?:\s+phone)?|phone|mobile|address|email|login|username|sizes?|hours|prices?|rates?|(?:license\s+)?plates?|vin|birthday|bday|allerg(?:y|ies)|extension|dimensions|measurements)[.!?]*$/i;
const A_PIN_IN = /^(?:(?:ok|okay|so|and|let['\u2019]?s|we should|can we|please)[,\s]+)*(?:put|stick|leave)\s+a\s+pin\s+in\b/i;
/** "Add milk to my list": the one list everybody has. */
const MINE = /^(?:(?:my|the)\s+)?(?:(?:to[ -]?do|task|main|daily)s?\s+)?list$|^(?:my|the)$/i;
/** "The camp list" is not his note called Camp Ideas, and tape was written into that one (2 January 2027). A list is called one, is ticked off like one, or goes by the
 *  same name: "Groceries" is the grocery list. */
function isTheList(n: NoteRow, said: string): boolean {
  const title = n.data.title || "", base = (w: string) => w.toLowerCase().replace(/(?:ies|y)$/, "i").replace(/(?:es|s)$/, ""), names = said.split(/\s+/).map(base);
  if (/\blists?\b/i.test(title) || (n.data.blocks ?? []).some((b) => b.type === "checklist")) return true;
  const head = title.replace(/\s+(?:for|from|to|at|in|on|of)\s.*$/i, "").trim().split(/\s+/).at(-1) ?? "";
  return !!head && names.includes(base(head));
}
/** What it found is one of his own records: the rest of what could not be read does not change that. */
const NEW = new Set(["save", "create_task", "capture_decision"]);
const landed = (r: Read) => r.kind === "do" && r.jobs.every((j) => !NEW.has(j.content.kind) && j.own !== false);

/** "Order more baseballs": his to do, or somebody's to do for him. Which is his to say, and either way it is one tap. */
const EITHER = /^(?:please\s+)?(?:order|book|reserve|hire|rent(?!\s+(?:\$|\d|is\b|bill\b|payment\b))|make\s+(?:an?\s+|the\s+|my\s+|our\s+)?(?:[\w'\u2019-]+\s+){0,2}(?:reservations?|booking)\b)\s+\S/i;
/** "Book the plumber", "order the uniforms", "reserve my spot": one he has in mind already, so it is his to do, and saved as he says it (Dave, 26 December
 *  2026: "Adding a task from Dave's own words ... saves immediately"). "Order more baseballs" and "book a plumber" could be anybody's. */
const HIS_ONE = /^(?:please\s+)?(?:order|book|reserve|hire|rent)\s+(?:the|my|our)\s+\S/i;
/** "Find a babysitter for Saturday", "look into summer camps", "research electric bikes": out in the world, so it is his to do or the team's. What is
 *  his own ("find a time", "find the note") is looked for here, and so is anything these words find in his records. */
const OUT_THERE = /^(?:please\s+)?(?:(?:find|look\s+for|shop\s+(?:around\s+)?for)\s+(?:an?|some|someone|somebody|another|new)\s+(?!(?:(?:old|new|good|free|open)\s+)*(?:notes?|e-?mails?|messages?|texts?|tasks?|events?|reminders?|files?|receipts?|bills?|decisions?|facts?|contacts?|numbers?|times?|slots?|openings?|gaps?|hours?|days?|ways?|photos?|pictures?)\b)|(?:look\s+(?:into|up)|find\s+out|research|compare|price(?:\s+out)?|get\s+(?:(?:an?|some|a\s+few)\s+)?(?:quotes?|estimates?)\b)\s+|(?:track|trace)(?:\s+down)?\s+(?:the|my|our|that|this)\s+(?=(?:\S+\s+)?(?:package|order|shipment|delivery|parcel)\b))\S/i;
/** "Plan a trip to Denver": the AI plans it with him. Without it, it is his to do or the team's. */
const PLANS = /^(?:please\s+)?plan\s+(?:an?|our|my)\s+(?!(?:day|week|month|morning|afternoon|evening|weekend|workout)\b)\S/i;
/** "Sort out the plumber situation for me", "call the vet for me": he is asking for it to be done. The app cannot, and his agents may. */
const FOR_ME = /\s+for\s+me(?:\s+please)?[.!]*$/i;
/** Both ways, one tap each: somebody does it for him, or it goes on his list for the day he named. With an hour in it, on his calendar. */
function either(text: string, e: ParsedEntity): Read {
  const words = oneShot(tidyAsk(text)).replace(FOR_ME, ""), verb = /^\w+/.exec(words)![0].toLowerCase(), booked = /\b(?:reservations?|booking|table)\b/i.test(words);
  const not = ({ order: "Ordered", book: "Booked", reserve: "Reserved", hire: "Hired", rent: "Rented" } as Record<string, string>)[verb] ?? (booked ? "Booked" : "Done");
  const mine: AskOption = e.start && e.date
    ? { key: "event", label: "Put It on My Calendar", sub: slotWords({ date: e.date, start: e.start }), act: keepAct({ kind: "save", plan: [{ kind: "event", title: e.title, result: { kind: "event", title: e.title, date: e.date, start: e.start, ...(e.end ? { end: e.end } : {}) }, write: { raw: text } }] }) }
    : { key: "task", label: "Add to My Tasks", ...(e.date ? { sub: `Due ${weekdayShortDate(e.date)}` } : {}), act: keepAct(e.date ? { kind: "create_task", text: titleCase(e.title), due: e.date } : filedAs("task", words)) };
  return { kind: "choose", title: lineCase(titleCase(words)), lines: [`Nothing Is ${not} Yet`], options: [{ key: "team", label: "Hand It to the Team", job: words }, mine] };
}
/** "Call the dentist and move my appointment": one errand, and the second half of it is made by the call. The app does not ring anybody. */
export const BY_PHONE = /^(?:please\s+|can you\s+|could you\s+)*(?:call|phone|ring)\s+(?:the\s+|my\s+)?\S.{0,60}?\s+(?:and|to)\s+(?:move|change|cancel|resched\w+|book|make|set up|schedule|confirm|push)\s+(?:my|our|the|an?)\s+(?:\w+\s+){0,3}(?:appointment|appt|reservation|booking|order|visit|table|delivery|pickup|time)\b|^(?:please\s+|can you\s+|could you\s+)*(?:call|phone|ring)\s+(?!(?:it|me|them|him|her)\b)\S.{0,60}?\s+for\s+me\s+(?:and|to)\s+(?:see|ask|find\s+out|check|tell|let|get|have|try|make|set|book|order|cancel|move|change)\b/i;
/** "Pay 42": who is not said, and it is never the same as "I paid 42". */
const PAY_WHO = /^(?:please\s+)?(pay|send|give|owe)\s+(\$?\s?\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?[.!]*$/i;

/** Somebody sent, brought or answered something, and he is not waiting on it: news all the same. */
const SENT_NEWS = /^(?:the|my|our|[A-Z][\w'\u2019-]*)\s?(?:[\w'\u2019-]+\s+){0,3}(?:sent|gave|brought|returned|replied|answered|called|texted|emailed|dropped off|picked up|delivered|signed|approved|confirmed)\b/;
/** What gets booked for a person, on whatever day. "Order trophies by Friday" is still his to do. */
const BOOKED_FOR_HIM = /\b(?:flights?|hotels?|rooms?|tickets?|tables?|reservations?|rental|airbnb|uber|lyft|ride|limo|train|bus|cruise|trip|car service)\b/i;

/** The last thing said to him was the AI's own, and it ended on a question. */
const askedInWords = (history: LineContext["history"]): boolean => { const m = lastTurn(history).at(-1); return m?.data.role === "jarvis" && m.data.provenance?.kind === "ai" && /\?["\u201d)\s]*$/.test(m.data.text); };

/** "Skip it", "let's pass on that", said to what the AI offered him. Said to nothing, it is asked about. */
const PASSES = /^(?:(?:no|nah|nope|ok|okay|actually|just|well|let['\u2019]?s|i['\u2019]?ll|we['\u2019]?ll|i\s+think|maybe)[,\s]+)*(?:skip|pass|pass\s+on|drop|scrap|hold\s+off(?:\s+on)?|leave\s+out)(?:\s+(?:it|that|this|them|those|these|all\s+(?:of\s+)?(?:it|that|them|those)))?(?:\s+(?:for\s+now|today|this\s+time|then|please))*[.!]*$/i;

const SWAP = /^(?:(?:oh|ok|okay|no|wait|um+|hmm+)[,.\s]+)*(?:actually|on\s+second\s+thoughts?)[,.\s]+(?:(?:just|make\s+(?:it|that)|let['\u2019]?s\s+(?:do|get|make\s+it))\s+)?(.+?)(?:\s+instead)?$/i;
/** A change of mind, and then a whole order. */
const ON_SECOND = /^(?:(?:actually|wait|hold\s+on|hang\s+on|on\s+second\s+thoughts?|you\s+know\s+what|oh|ok|okay|no|hmm+|um+)[,.\s]+)*(?:actually|wait|hold\s+on|hang\s+on|on\s+second\s+thoughts?|you\s+know\s+what)[,.\s]+((?:(?:please|can\s+you|could\s+you|just|let['\u2019]?s)\s+)*(?:add|put|create|delete|remove|erase|cancel|clear|move|push|reschedule|change|rename|mark|make|check|cross|tick|turn|switch|mute|stop|remind\s+me|set|schedule|book|log|note|remember|save|snooze|skip|finish|reopen|show|tell\s+me|take|call\s+off|start|pin|unpin)\s+\S.*)$/i;

export async function oneThing(text: string, desk: Desk, c: LineContext, asked: string = text): Promise<Read> {
  const r = await reading(text, desk, c, asked);
  // "We're out of milk so throw milk on the list" is never answered "Got it · Nothing was saved": something in it was asked for.
  if (r.kind === "unsure" && r.otherwise?.kind === "answer" && r.otherwise.talk && r.otherwise.text === HEARD && (wantsDone(text) || wantsDone(asked))) return { kind: "unsure" };
  return calledRight(landed(r) ? r : blind(text, asked, desk) ?? r, desk);
}
/** A REMINDER IS KEPT AS A TASK AND IS NEVER CALLED ONE (Dave's walk of 28 December 2026: the link under a reminder said Open Task). An answer that names one
 *  of his reminders says so, in the one place every answer leaves by: the link reads Open Reminder and its line wears a reminder's mark. */
async function calledRight(r: Read, desk: Desk): Promise<Read> {
  if (r.kind === "unsure") return r.otherwise ? { ...r, otherwise: await calledRight(r.otherwise, desk) } : r;
  if (r.kind !== "answer" || !r.refs?.some((x) => x.kind === "task" && !x.as)) return r;
  const rings = new Set((await desk.tasks()).filter((t) => !!t.data.reminder).map((t) => t.id)), name = (x: Refs[number]): Refs[number] => (x.kind === "task" && !x.as && rings.has(x.id) ? { ...x, as: "reminder" } : x);
  return r.refs.some((x) => name(x) !== x) ? { ...r, refs: r.refs.map(name), ...(r.shown ? { shown: r.shown.map(name) } : {}) } : r;
}
/** "What was the second one": one of what he was just shown, by where it stands, as it is now. */
const WHICH_WAS = new RegExp(`^(?:(?:and|so|ok|okay|wait|sorry|hey|um+)[,\\s]+)*(?:what(?:['\u2019]?s|\\s+is|\\s+was|\\s+were|\\s+are)|which\\s+(?:one\\s+)?(?:is|was)|(?:can\\s+you\\s+)?(?:read|tell)\\s+me|remind\\s+me\\s+what)\\s+(${PLACE})(?:\\s+(?:is|was|were|again|say|said))*[?.!]*$`, "i");
async function placeAsked(asked: string, desk: Desk, c: LineContext): Promise<Read | null> {
  const words = WHICH_WAS.exec(asked.trim())?.[1], those = words && !c.part ? pointed(words, c.history, ["task", "event", "note", "bill", "project", "goal", "person", "expense"]) : null;
  if (!those?.length) return null;
  const tasks = await desk.tasks(), events = await desk.events();
  const line = (s: Shown): string => { const t = s.kind === "task" ? tasks.find((x) => x.id === s.id)?.data : undefined, e = s.kind === "event" ? events.find((x) => x.id === s.id)?.data : undefined; return t ? `${t.text} \u00b7 ${t.done ? "Done" : t.due ? `Due ${weekdayShortDate(t.due)}` : "No Date"}` : e ? `${e.title} \u00b7 ${slotWords(e)}` : s.label; };
  return tell(those.map(line).join("\n"), those);
}
/** "Add relay races to camp ideas", and Camp ideas is a note of his (2 January 2027): it was held, while "to the camp ideas note" went in. */
const INTO_NAMED = /^(?:please\s+)?(?:add|put|write|jot|stick|throw|include)\s+(?:(?:to|in|into|on)\s+(?:my\s+|the\s+|our\s+)?([^:,]{3,60}?)\s*[:,]\s*(\S.*)|(\S.*?)\s+(?:to|in|into|on|onto)\s+(?:my\s+|the\s+|our\s+)?(\S[^:]{2,60}?))\s*[.!]*$/i;
export async function intoNamed(text: string, desk: Desk): Promise<string | null> {
  const m = INTO_NAMED.exec(text.trim()), name = (m?.[1] ?? m?.[4] ?? "").trim(), what = (m?.[2] ?? m?.[3] ?? "").trim();
  if (!/\S\s+\S/.test(name) || !what || /\b(?:notes?|lists?|calendar|schedule)$/i.test(name)) return null;
  const same = (await desk.notes()).filter((n) => !n.data.deletedAt && plainName(n.data.title ?? "") === plainName(name));
  return same.length === 1 ? `add ${what} to the ${name} note` : null;
}
async function reading(text: string, desk: Desk, c: LineContext, asked: string): Promise<Read> {
  // "Put it on my list", "remind me about that tomorrow", "save that": the thing is what was just said or shown (keepThat.ts).
  const that = c.part || c.pin || c.asSaid ? null : await keepThat(text, desk, c, (words, pin) => reading(words, desk, { ...c, asSaid: true, ...(pin ? { pin } : {}) }, words));
  if (that) return that;
  // "Remind me about the dentist": the one thing of his by that name gets the reminder.
  const ring = c.part || c.pin || c.asSaid ? null : await remindNamed(text, desk, c, (words, pin) => reading(words, desk, { ...c, asSaid: true, ...(pin ? { pin } : {}) }, words));
  if (ring) return ring;
  // "Set my alarm for 6:30": his alarm is one thing.
  const alarm = c.pin || c.asSaid ? null : await hisAlarm(text, desk);
  if (alarm && "read" in alarm) return alarm.read;
  if (alarm) return reading(alarm.words, desk, { ...c, asSaid: true, ...(alarm.pin ? { pin: alarm.pin } : {}) }, alarm.words);
  const intoIt = c.pin || c.asSaid ? null : await intoNamed(text, desk);
  if (intoIt) return reading(intoIt, desk, { ...c, asSaid: true }, intoIt);
  const quiet = await quieting(asked, text, desk, c);
  if (quiet) return quiet;
  // "Forget that", under something he told it to know, is about that.
  if (!c.part && readForget(text) === "" && lastShown(lastTurn(c.history), ["fact"]).length) { const gone = await remembering(text, desk, c); if (gone) return gone; }
  // "Put a pin in the uniform thing" leaves it for now. It is never a thing with that name on his calendar.
  if (A_PIN_IN.test(text)) return { kind: "unsure" };
  // Talk that is only talk is answered before anything is looked for in it: "never mind" with no card up was kept as a rule that begins with "never".
  // "That's not right" and "I told you that already" are about what was just said here, and get looked into (records/found.ts), never a "got it".
  const said = !c.part && (WRONG.test(text.trim()) || toldAlready(text.trim())) ? null : readChatter(text), hi = c.part ? null : said;
  // "Oh shit, I forgot to call mom": the first half of it is nothing to do.
  if (c.part && said && said.kind !== "request") return { kind: "talk" };
  // How he feels, or what he thinks of the day, is nothing to look for and nothing to keep. With the AI on he is answered; without it he is heard.
  const heard: Read = { kind: "unsure", otherwise: { kind: "answer", text: hi?.reply ?? HEARD, talk: true } };
  // "Yes", "the early one works", right under something the AI asked him in its own words, is the answer to it, and only the AI knows what it asked.
  if (((hi && hi.kind !== "thanks" && hi.kind !== "request") || (!c.part && PASSES.test(text.trim()))) && askedInWords(c.history)) return heard;
  if (hi?.reply) return { kind: "answer", text: hi.reply, talk: true };
  if (hi?.kind === "mood" || (!c.part && PASSED.test(text.trim()))) return heard;
  const isnt = c.part ? null : NOT_THEN.exec(oneShot(text));
  if (isnt && onlyWhen(lower(isnt[3]!), desk.today)) {
    // The one that is there is moved. With none by that name, what is left is a new one at the time he says.
    const there = eventsNamed(isnt[1]!.replace(/^(?:the|my|our)\s+/i, ""), await desk.events(), desk.today);
    const put = there.length ? await moving({ kind: "move", query: isnt[1]!.replace(/^(?:the|my|our)\s+/i, ""), when: isnt[2]! }, text, desk, c) : null;
    const left = text.replace(/[,\s]+(?:and\s+)?not\s+(?:(?:at|on)\s+)?[^\s,.!?]+(?:\s?[ap]\.?m\b\.?)?[.!]*$/i, "");
    return put ?? reading(left, desk, c, left);
  }
  const people = await desk.people(), names = people.map((p) => p.data.name);
  const again = (c.part ? await onceMore(text, desk, c) : null) ?? (await sameThingAgain(text, desk, c)) ?? (await puttingRight(text, desk, c)) ?? (await factPutRight(text, desk, c)) ?? (await decisionPutRight(text, desk, c)) ?? (await revoking(asked, desk, c)) ?? (await spentRight(tidyAsk(asked), text, desk, c)) ?? (await c.theirs?.(text)) ?? (await clearing(text, desk, c.answer)) ?? (await deleting(text, desk, c)) ?? (await gettingBack(text, desk, c)) ?? (await owing(text, desk));
  if (again) return again;
  const also = await alsoDoes(text, asked, desk, c);
  if (also) return also;
  // "Find me a cheaper phone plan" is not in his records, and is not looked for there.
  const out = /\bfind (?:me|us)\b/i.test(text) ? readErrand(text) : null;
  if (out) return { kind: "errand", job: out.task, text };
  const placed = await placeAsked(asked, desk, c);
  if (placed) return placed;
  // "Look up receipts from Target" looks in his own, and says so when there are none.
  const q = await c.answer(asked), there_ = OUT_THERE.test(text.trim()) && !namesHisOwn(text.trim().replace(/^(?:please\s+)?(?:look\s+up|look\s+for|find)\s+/i, "")), away = there_ && !c.part;
  // "Find a babysitter" is not in his records, and "I can't find that in your records" is no answer to it.
  if (q && !(there_ && (q.kind === "unsure" || (q.kind === "answer" && !q.refs?.length && !q.card)))) return q;
  const out_ = c.part ? null : await cantCome(tidyAsk(asked), desk);
  if (out_) return out_;
  const kept = await remembering(text, desk, c);
  if (kept) return kept;
  if (!c.part && readNonsense(text, names)) return { kind: "choose", title: "What Did You Mean?", options: keepAs(text), lines: ["That doesn't look like a task or a note", "Nothing was saved"], quiet: true };
  // A day and nothing else, with nothing just saved it could be for: what is on that day. It was saved as a task called Tuesday.
  const alone = !c.part && onlyWhen(lower(text), desk.today) ? readWhen(lower(text), desk.today) : null, day_ = !c.part && !alone?.time && (alone?.day || onlyDay(oneShot(text), desk.today));
  if (day_) return (await c.answer(`${alone?.day?.past || /\b(?:yesterday|last|past|ago)\b/i.test(text) ? "what did I have" : "what's on"} ${oneShot(text).replace(/^on\s+/i, "")}`)) ?? { kind: "talk" };
  if (alone?.day) return { kind: "question", title: `What's on ${titleCase(oneShot(text).replace(/^on\s+/i, ""))}?`, fill: `${oneShot(text).replace(/^on\s+/i, "")} `, lines: ["Nothing saved yet"] };
  // A clock and nothing else, with nothing waiting for one: what is at that time is the missing half.
  if (!c.part && onlyWhen(lower(text), desk.today) && when(text, desk.today).clock) return { kind: "question", title: `What's at ${oneShot(text).replace(/^at\s+/i, "")}?`, fill: `at ${oneShot(text).replace(/^at\s+/i, "")} `, lines: ["Nothing saved yet"] };
  const errand = readErrand(text);
  if (errand) return { kind: "errand", job: errand.task, text };
  const found = (await messaging(asked, desk, c)) ?? (await correcting(text, desk, c)) ?? (await offDays(text, desk, c)) ?? (await changing(asked, text, desk, c)) ?? (await deciding(text, desk, c));
  if (found) return found;
  // "Actually delete the milk task", "wait, mark it done": nothing said before it was being put right, so what is left is an order of its own. It was kept as a task
  // called Actually Delete Buy Milk (27 December 2026). "Actually add oat milk instead" is still about what came before it.
  const order = (s: string) => ON_SECOND.exec(s.trim())?.[1];
  if (!c.part && order(text) && order(asked) && !/\binstead\b/i.test(text)) return reading(order(text)!, desk, c, order(asked)!);
  // "I want to learn guitar": a goal or a thing to do. Which is his to say, and either way it is one tap.
  const want = c.part ? null : /^i(?:['\u2019]d|\s+would)?\s+(?:(?:really|just|also|definitely|seriously)\s+)*(?:want|like|love|hope|plan|(?:need|have|ought|gotta|got)(?=\s+to\s+(?:get\s+(?:in\s+shape|stronger|fit|healthier|healthy)|lose\s+(?:some\s+)?(?:weight|\d)|save\s+(?:more\s+)?money|eat\s+(?:better|healthier|less|clean)|sleep\s+more|drink\s+(?:more\s+water|less)|work\s+out\s+more|read\s+more|quit|be\s+(?:more|less|better|a\s+better))))\s+to\s+((?:learn|eat\s+(?:better|healthier|less|clean)|sleep\s+more|drink\s+(?:more\s+water|less)|work\s+out\s+more|be\s+(?:more|less|a\s+better)|get\s+(?:better|good|in\s+shape|stronger|fit)|become|improve|start|stop|quit|lose|gain|save|run\s+a|read\s+more|travel|build|be\s+(?:able|better))\b.{0,80}?)[.!]*$/i.exec(text.trim());
  if (want && !readWhen(lower(text), desk.today).day && desk.has.goals) { const title = titleCase(want[1]!); return { kind: "choose", title: lineCase(title), lines: ["Nothing saved yet"], options: [{ key: "goal", label: "Make It a Goal", act: keepAct({ kind: "create_record", of: "goal", title }) }, { key: "task", label: "Add to My Tasks", act: keepAct(filedAs("task", want[1]!)) }] }; }
  const chatter = readChatter(asked);
  if (looksLikeQuestion(asked) || looksLikeQuestion(tidyAsk(asked))) return { kind: "unsure" };
  if (chatter) return { kind: "unsure" };
  // "Marco", and nothing else: one of his people, so what there is on them.
  if (!c.part) { const people = await desk.people(), t = lower(text).replace(/[.!]+$/, "").trim(), who = peopleSaid(t, people); if (who.length && !t.split(/\s+/).some((x) => !nameWords(...who).includes(x))) { const got = await c.answer(`who is ${text.trim()}`); if (got) return got; } }
  // "Camp notes", "grocery list", "notes for Kim's session": the one he has is shown. With none by that name it is a thing of his to do or to keep.
  // "Hangar door code", "Kim's number", "wifi password": something he has written down or told it is read back. Not found, it is a thing of his to do or to keep.
  if (!c.part && TO_KNOW.test(text.trim())) { const got = await c.answer(`what is ${/^(?:the|my|our)\s/i.test(text.trim()) || /^[A-Z][\w'\u2019-]*['\u2019]s\s/.test(text.trim()) ? "" : "the "}${asked.trim().replace(/[.!]+$/, "")}`); if (got?.kind === "answer" && got.refs?.some((r) => /^(?:note|fact|person|decision|file|bill)$/.test(r.kind))) return got; }
  if (!c.part && HAVE_IT.test(text.trim())) { const got = await c.answer(`show me ${asked}`); if (got?.kind === "answer" && got.refs?.some((r) => r.kind === "note" || r.kind === "file" || r.kind === "receipt")) return got; }
  const e = c.entity ?? classifyLine(text, desk.today, c.ctx);
  const pay = PAY_WHO.exec(text.trim());
  if (pay) return { kind: "question", title: `${titleCase(pay[1]!)} Who?`, fill: `${pay[1]} ${pay[2]} to `, lines: ["Nothing saved yet"] };
  // Where a package is is never his to do. In a longer line it goes with the rest of it to whoever can look.
  if (there_ && c.part && /^(?:please\s+)?(?:track|trace)\b/i.test(text.trim())) return { kind: "unsure" };
  if (away || (!c.part && FOR_ME.test(text) && e.kind === "task" && !e.start && !e.bill) || (!c.part && EITHER.test(text.trim()) && !/\b(?:cancell?ed|arrived|shipped|came|delivered|delayed)\b/i.test(text) && (BOOKED_FOR_HIM.test(text) ? !e.recurrence : e.kind === "task" && !e.date && !e.start && !HIS_ONE.test(text.trim()))) || BY_PHONE.test(text.trim())) return either(text, e);
  if (!c.part && PLANS.test(text.trim()) && !e.start) return { kind: "unsure", otherwise: either(text, e) };
  // "Note the score of the game" says what the note is about, and not yet what it says.
  const noted = c.part ? null : /^(?:please\s+)?(?:note|write\s+down|jot\s+down|record|log)\s+((?:the|my|our)\s+(?:final\s+)?(?:score|time|result|count|number|total|weight|name|address|date|temperature|mileage|reading)s?\b.*?)[.!]*$/i.exec(text.trim());
  if (noted && !/\b(?:is|was|are|were|:)\b/i.test(noted[1]!)) return { kind: "question", title: titleCase(`what was ${noted[1]!}?`), fill: `note: ${noted[1]} was `, lines: ["Nothing saved yet"] };
  const till = c.part ? null : awayUntil(text, e, desk.today) ?? awayUntil(tidyAsk(asked), e, desk.today), days = till && (await c.planned({ ...till, raw: text }));
  if (days) return doing({ kind: "save", plan: [days.plan], ...(days.names ? { names: days.names } : {}) });
  const needed = await ranOut(tidyAsk(asked), text, desk, c);
  if (needed) return needed;
  const there = c.part ? null : whereabouts(text, desk.today);
  if (there) return doing({ kind: "remember", text: there });
  // How something went is news. It is not on the calendar because it had a day in it, and not a task because it had none.
  if (!c.part && ((NEWS.test(text) && isTold(e.title)) || (SENT_NEWS.test(text) && !e.start && !e.date && e.kind !== "note")) && !/^(?:remember|note|remind)/i.test(text)) {
    // With a day still to come in it, it holds something ("Friday is really the modules getting finished"), and that is never let go with a "Got it".
    const ahead = readWhen(normalizeSpoken(text).toLowerCase(), desk.today).day;
    return ahead && !ahead.past && ahead.iso > desk.today ? { kind: "unsure" } : heard;
  }
  // "Order cancelled", "permit approved", "flight delayed": how something stands is news, and never what to do about it.
  if (e.kind === "task" && !e.date && !e.reminder && !e.bill && text.trim().split(/\s+/).length <= 4 && NEWS_END.test(text.trim())) return c.part ? { kind: "talk" } : heard;
  // "Mowed the lawn yesterday", and it was never on his list: heard, and never a thing to do.
  if (e.kind === "task" && !e.expense && !e.bill && !e.reminder && (didIt(text) || (HE_DID.test(text) && !/^(?:(?:ok(?:ay)?|yep|yes|yeah)[,\s]+)?(?:it|that|this)\b|[,;:]|\b(?:so|please|can\s+you|you\s+can|could\s+you|but)\b/i.test(text)) || THEIR_NEWS(text))) return c.part ? { kind: wantsDone(text) ? "unsure" : "talk" } : heard;
  const filed = await filing(text, desk, c);
  if (filed) return filed;
  if (c.part && NEWS.test(text) && !/^(?:remember|note|remind)/i.test(text)) return { kind: wantsDone(text) ? "unsure" : "talk" };
  // "It's done", and nothing before it that it could be.
  if (!c.part && /^(?:(?:ok(?:ay)?|yep|yes|yeah)[,\s]+)?(?:it|that|this)(?:['\u2019]?s|\s+is)\s+(?:all\s+|already\s+|finally\s+)?(?:done|finished|complete(?:d)?|taken\s+care\s+of|handled)[.!]*$/i.test(text.trim())) return { kind: "question", title: "What’s Done?", fill: "finished ", lines: [NOTHING] };
  // Said on the way to something else in the same breath, it needs no answer of its own.
  return justTold(text, desk.today) && !(c.part && wantsDone(text)) ? (c.part ? { kind: "talk" } : heard) : { kind: "unsure" };
}

