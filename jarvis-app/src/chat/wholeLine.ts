// EVERYTHING ONE LINE OF HIS HOLDS (Dave, 26 December 2026: "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with
// Ryan Lem from 12:30 to 1:30." The app offered to save tasks. "It's like if I asked you to do it why doesn't it feel like that?").
//
// A line is one thing (oneThing.ts), a chain where one step stands on another ("move Kim to 11 and let her know"), or several things in one
// breath, each read by itself under its own rule. What is sure is done whatever the rest turns out to be, what his records can say is said,
// what his words leave open is put to him, and only what is left goes to the AI. So one part that cannot be read never holds up the others,
// and a plain sentence never waits on a model.
//
// It reads and says nothing by itself, and writes nothing: what comes back is what to do (ChatFlow carries it, asks.ts does it).
import { bornOn } from "./alsoHeard";
import type { Desk } from "./desk";
import type { EventItem } from "../schedule/types";
import type { ParsedEntity } from "../paste/deterministic";
import { classifyLine } from "../paste/deterministic";
import { readParts, splitParts } from "../paste/parts";
import { partOfDayTime } from "../paste/spoken";
import { addDays, addMinutes, nextOccurrence, shiftFitsDay } from "../schedule/calendar";
import { namePatterns } from "../people/mentions";
import { cancelOf, moveOf, repeatMove } from "./build";
import type { AskOption } from "./ask";
import type { PlanJob } from "./asks";
import { clashesOf, eventFacts } from "./tools/changes";
import { homeZone } from "../schedule/reality";
import type { ProposalContent } from "./tools/proposals";
import { eventsNamed, landing, slotWords } from "./eventChange";
import { BY_PHONE, blind, oneThing, type LineContext, type Read, type Refs } from "./oneThing";
import { pointed } from "./pointing";
import { wholly } from "./alsoDoes";
import { finalMeaning, namesBig, plainly } from "./finalMeaning";
import { readPlan, scoped, tellWords, type PlanStep } from "./plan";

/** One thing the line holds, in his own words, and what it came to. */
export interface Part { text: string; read: Read }

const repeats = (e: EventItem) => !!e.data.recurrence && e.data.recurrence !== "none";
const NOT_THERE = "I can’t find that on your calendar · Nothing changed";

/** "Move my session with Kim to 11, let her know and watch for a reply": the second and third only make sense if the first happened, and the
 *  reminder beside them stands on nothing (plan.ts). Everything is found before anything is written. */
async function chained(text: string, steps: PlanStep[], desk: Desk, c: LineContext): Promise<Part[] | null> {
  const change = (steps[0] as Extract<PlanStep, { kind: "change" }>).change, events = await desk.events(), today = desk.today;
  const own = steps.find((s): s is Extract<PlanStep, { kind: "remind" }> => s.kind === "remind");
  const beside: Part[] = own ? [{ text: own.words, read: await oneThing(own.words, desk, { ...c, part: true, entity: classifyLine(own.words, today, c.ctx) }) }] : [];
  const alone = (read: Read): Part[] => [{ text, read }, ...beside];
  // What he picked is an event, which of its days, or who should hear: only the first two say which event.
  const pin = c.pin?.split(":")[0], pinned = pin ? events.filter((e) => e.id === pin) : [];
  const shown = pinned.length ? null : pointed(change.query, c.history, ["event"]);
  const hits = pinned.length ? pinned.map((ev) => ({ ev, on: nextOccurrence(ev.data, today) ?? ev.data.date }))
    : shown ? events.filter((e) => shown.some((s) => s.id === e.id)).map((ev) => ({ ev, on: nextOccurrence(ev.data, today) ?? ev.data.date })) : eventsNamed(change.query, events, today);
  // A task of that name, or nothing of that name: not a chain about his calendar. Its parts are read on their own.
  if (!hits.length) return change.stated ? null : alone(blind(text, change.query ? `${change.kind} ${change.query}${change.kind === "move" ? ` to ${change.when}` : ""}` : text, desk) ?? { kind: "unsure", otherwise: { kind: "answer", text: NOT_THERE } });
  if (hits.length > 1) return alone({ kind: "choose", title: "Which One?", options: hits.slice(0, 4).map((n): AskOption => ({ key: n.ev.id, label: n.ev.data.title, sub: slotWords({ ...n.ev.data, date: n.on }), say: text })) });
  const { ev, on } = hits[0]!, was = { ...ev.data, date: on }, to = change.kind === "move" ? landing(was, change.when, today) : null;
  if (change.kind === "move" && !to) return alone({ kind: "question", title: "When To?", fill: `Move ${was.title} to `, lines: ["Nothing Changed"] });
  // WHICH OF A REPEAT IS NOT IN HIS WORDS (10/10 item 20), so nothing in the line is done until he has said. His pick is the same line again
  // with that said in it, and the message and the watch still stand on the change.
  if (to && repeats(ev) && !change.scope) {
    const r = repeatMove(ev, on, to);
    return alone({ kind: "choose", title: r.title, lines: r.lines, clash: clashesOf(moveOf(ev, to), events, homeZone()), options: r.options.map((o): AskOption => ({ key: `${ev.id}:${o.key}`, label: o.label, say: scoped(text, o.key as "one" | "all"), pin: ev.id })) });
  }
  const one = repeats(ev) ? { scope: change.scope ?? ("one" as const), on } : undefined;
  const refs: Refs = [{ kind: "event", id: ev.id, label: was.title }];
  const jobs: PlanJob[] = [{ content: to ? moveOf(ev, to, one) : cancelOf(ev, "cancel", repeats(ev) ? on : undefined), own: true }];
  const tell = steps.find((s): s is Extract<PlanStep, { kind: "tell" }> => s.kind === "tell");
  if (tell) {
    const all = await desk.people(), named = tell.who, withWhom = [was.personId, ...(Array.isArray((was as { personIds?: string[] }).personIds) ? (was as { personIds?: string[] }).personIds! : [])];
    const found = named ? all.filter((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(named)))
      : all.filter((p) => withWhom.includes(p.id)).length ? all.filter((p) => withWhom.includes(p.id)) : all.filter((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(was.title)));
    // Who hears about it is his to say, and nothing moves until he has: the move and the word about it are one thing he asked for.
    if (found.length !== 1) return alone(found.length
      ? { kind: "choose", title: "Who Should Hear About It?", lines: ["Nothing Changed Yet"], options: found.slice(0, 4).map((p) => ({ key: p.id, label: p.data.name, say: text.replace(named ?? /$/, named ? p.data.name : ` and tell ${p.data.name}`) })) }
      : { kind: "question", title: "Who Should Hear About It?", fill: `${text.replace(/[.!]+$/, "").replace(/,?\s*(?:and\s+)?(?:let|tell|text|email|notify|message)\s+(?:her|him|them|the client)(?:\s+know)?.*$/i, "")} and tell `, lines: ["Nothing Changed Yet"] });
    const p = found[0]!, first = p.data.name.split(/\s+/)[0]!, words = tellWords(first, was.title, to ? { kind: "move", was: slotWords(was), now: slotWords(to) } : { kind: "cancel", was: slotWords(was) });
    refs.push({ kind: "person", id: p.id, label: p.data.name });
    jobs.push({ content: { kind: "draft_message", personId: p.id, name: p.data.name, email: p.data.email ?? "", subject: words.subject, body: words.body, about: { id: ev.id, now: to ? { ...eventFacts(was), date: to.date, start: to.start, ...(to.end ? { end: to.end } : {}) } : null } }, own: true, after: 0 });
    // He asked for the watch in so many words, so it is one of his own Waiting items.
    if (steps.some((s) => s.kind === "watch")) jobs.push({ content: { kind: "track", side: "owed", what: `a reply about ${was.title}`, title: `Reply from ${p.data.name}`, who: p.data.name, personId: p.id, watch: was.title, at: desk.at.toISOString() }, own: true, after: 1 });
  }
  return [{ text, read: { kind: "do", jobs, refs } }, ...beside];
}

const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, "half an": 0.5 };
/** "And remind me about it the night before", "remind me an hour before": about the thing said just ahead of it. */
const BEFORE = /^(?:please\s+|also\s+|then\s+|and\s+)*remind me(?:\s+(?:about|of)\s+(?:it|that|this|them)|\s+to\s+(?:go|leave|get ready)(?:\s+for\s+(?:it|that))?)?\s+(?:(?:the\s+)?(night|evening|day|morning)\s+(before|of)|(half an|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|\d{1,3})\s*(hours?|hrs?|minutes?|mins?|days?|weeks?)\s+(?:before|early|ahead|prior)(?:\s+(?:it|that))?)$/i;
/** When a thing the line has just said happens: an event it adds or moves, or a task with a day. */
function whenIs(c: ProposalContent | undefined): { title: string; date: string; start: string | null } | null {
  if (c?.kind === "save" && c.plan.length === 1) { const p = c.plan[0]!, r = p.result; return r?.date ? { title: p.title, date: r.date, start: r.kind === "event" && r.start && !(r.start === "00:00" && !r.end) ? r.start : null } : null; }
  if (c?.kind === "move_event") return { title: c.was.title, date: c.to.date, start: c.to.start };
  if (c?.kind === "create_task" && c.due) return { title: c.text, date: c.due, start: null };
  return null;
}
/** The words of that reminder with its day and its clock worked out, or null when it cannot be: what it is before has no hour. */
export function remindBefore(text: string, of: { title: string; date: string; start: string | null } | null, morning: string): string | null {
  const m = BEFORE.exec(text.trim().replace(/[.!]+$/, ""));
  if (!m || !of) return null;
  let date = of.date, at: string | null;
  if (m[1]) {
    const word = m[1].toLowerCase();
    if (m[2]!.toLowerCase() === "before") date = addDays(date, -1);
    at = word === "day" || word === "morning" ? morning : partOfDayTime(word)!.hhmm;
  } else {
    const n = COUNT[m[3]!.toLowerCase()] ?? Number(m[3]), unit = m[4]![0]!.toLowerCase(), days = unit === "d" ? n : unit === "w" ? n * 7 : 0;
    if (days) { date = addDays(date, -Math.round(days)); at = of.start ?? morning; }
    else {
      if (!of.start) return null;
      const mins = Math.round(n * (unit === "h" ? 60 : 1));
      if (!shiftFitsDay(of.start, undefined, -mins)) { date = addDays(date, -1); }
      at = addMinutes(of.start, -mins);
    }
  }
  const [y, mo, d] = date.split("-").map(Number), [h, min] = at.split(":").map(Number);
  return `remind me about ${of.title} on ${mo}/${d}/${y} at ${((h! + 11) % 12) + 1}:${String(min).padStart(2, "0")} ${h! < 12 ? "am" : "pm"}`;
}

/** It means the part before it: "move the dentist to 3 and mark it high priority". What that is has only just been said, so it is never looked up in
 *  what was on the screen before. */
const LEANS = /^(?:(?:and|then|also|please)\s+)*[a-z]+(?:\s+[a-z]+)?\s+(?:it|them|that one|this one|those|these)\b/i;

/** What he said, each thing by itself, in the order he said it. */
export async function wholeLine(said_: string, desk: Desk, c: LineContext, asked_: string = said_): Promise<Part[]> {
  // What he means by the end of it. The words in the conversation are his, as he said them.
  const today = desk.today, names = (await desk.people()).map((p) => p.data.name), means = (s: string) => bornOn(plainly(finalMeaning(namesBig(s, names), today, names)), today), text = means(said_), asked = asked_ === said_ ? text : means(asked_);
  const steps = readPlan(text, today);
  if (steps && steps.length > 1) { const chain = await chained(text, steps, desk, c); if (chain) return chain; }
  // "Kim sent the contract, take it off my waiting list" is one thing said twice, and a list with its lines is one list.
  const whole = await wholly(text, asked, desk, c);
  if (whole) return [{ text, read: whole }];
  // One call, and what the call is for.
  if (BY_PHONE.test(text.trim())) return [{ text, read: await oneThing(text, desk, c, asked) }];
  const said = splitParts(text, today), read = said && readParts(text, today, c.ctx, classifyLine);
  if (!said || !read || read.length !== said.length) return [{ text, read: await oneThing(text, desk, c, asked) }];
  const parts: Part[] = [];
  for (const [i, s] of said.entries()) {
    const words = s.text, before = parts[i - 1]?.read, last = before?.kind === "do" ? before.jobs.at(-1)?.content : undefined;
    const lead = BEFORE.test(words.replace(/[.!]+$/, "")) ? remindBefore(words, whenIs(last), c.ctx.morning ?? "08:00") : null;
    if (lead) { parts.push({ text: words, read: await oneThing(lead, desk, { ...c, part: true, entity: { ...classifyLine(lead, today, c.ctx), raw: words } }) }); continue; }
    if (i && LEANS.test(words)) { parts.push({ text: words, read: { kind: "unsure" } }); continue; }
    parts.push({ text: words, read: await oneThing(words, desk, { ...c, part: true, entity: read[i] as ParsedEntity }) });
  }
  // Nothing in it could be read on its own: it was never several things, and it is read whole.
  return parts.every((p) => p.read.kind === "unsure" || p.read.kind === "talk") ? [{ text, read: await oneThing(text, desk, c, asked) }] : parts;
}

/** Everything sure in it, as jobs in their order, each keeping what it waits on. */
export function jobsIn(parts: readonly Part[]): { jobs: PlanJob[]; refs: Refs } {
  const jobs: PlanJob[] = [], refs: Refs = [];
  for (const p of parts) if (p.read.kind === "do") {
    const at = jobs.length;
    jobs.push(...p.read.jobs.map((j) => (j.after === undefined ? j : { ...j, after: j.after + at })));
    refs.push(...(p.read.refs ?? []));
  }
  return { jobs, refs };
}
