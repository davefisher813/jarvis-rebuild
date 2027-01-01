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
import { HE_DID, THEIR_NEWS, readParts, splitParts } from "../paste/parts";
import { nextOccurrence } from "../schedule/calendar";
import { namePatterns } from "../people/mentions";
import { cancelOf, moveOf, repeatMove } from "./build";
import type { AskOption } from "./ask";
import type { PlanJob } from "./asks";
import { clashesOf, eventFacts } from "./tools/changes";
import { homeZone } from "../schedule/reality";
import type { ProposalContent } from "./tools/proposals";
import { eventsNamed, landing, readEventChange, slotWords } from "./eventChange";
import { vague } from "./itThat";
import { him } from "./meant";
import type { ChatMessage } from "./ChatService";
import { oneOf, secondHalf, withIt, type Half } from "./sameThing";
import { normalizeSpoken } from "../paste/spoken";
import { onlyWhen, readWhen } from "../paste/when";
import { toEach } from "./messageWords";
import { tookItBack } from "./justDone";
import { readPutRight } from "./putRight";
import { BY_PHONE, blind, aboutJustDone, oneThing, puttingRight, type LineContext, type Read, type Refs, notice } from "./oneThing";
import { pointed } from "./pointing";
import { wholly } from "./alsoDoes";
import { manyNamed } from "./manyNamed";
import { finalMeaning, namesBig, plainly } from "./finalMeaning";
import { otherWay } from "./otherWay";
import { spelled } from "./spelled";
import { whichOf } from "./twoPeople";
import { roundIt } from "./roundIt";
import { toThePoint } from "./toThePoint";
import { BEFORE, bringAlong, minutesAhead, remindBefore } from "./remindBefore";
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
    // A text where there is a number to send it to, unless he said which way it goes; a draft for Compose where there is only an address.
    const text_ = tell.by === "text" || (!tell.by && !!p.data.phone);
    jobs.push({ content: { kind: "draft_message", ...(text_ ? { medium: "text" as const, ...(p.data.phone ? { phone: p.data.phone } : {}) } : {}), personId: p.id, name: p.data.name, email: p.data.email ?? "", subject: words.subject, body: text_ ? words.body.replace(/\n+/g, " ") : words.body, about: { id: ev.id, now: to ? { ...eventFacts(was), date: to.date, start: to.start, ...(to.end ? { end: to.end } : {}) } : null } }, own: true, after: 0 });
    // He asked for the watch in so many words, so it is one of his own Waiting items.
    if (steps.some((s) => s.kind === "watch")) jobs.push({ content: { kind: "track", side: "owed", what: `a reply about ${was.title}`, title: `Reply from ${p.data.name}`, who: p.data.name, personId: p.id, watch: was.title, at: desk.at.toISOString() }, own: true, after: 1 });
  }
  return [{ text, read: { kind: "do", jobs, refs } }, ...beside];
}

/** When a thing the line has just said happens: an event it adds or moves, or a task with a day. */
function whenIs(c: ProposalContent | undefined): { title: string; date: string; start: string | null } | null {
  if (c?.kind === "save" && c.plan.length === 1) { const p = c.plan[0]!, r = p.result; return r?.date ? { title: p.title, date: r.date, start: r.kind === "event" && r.start && !(r.start === "00:00" && !r.end) ? r.start : null } : null; }
  if (c?.kind === "move_event") return { title: c.was.title, date: c.to.date, start: c.to.start };
  if (c?.kind === "create_task" && c.due) return { title: c.text, date: c.due, start: null };
  return null;
}
const WHO_FIRST = /^((?:my|the|our)\s+[a-z][\w'\u2019-]*|[A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s/;
/** It means the part before it: "move the dentist to 3 and mark it high priority". What that is has only just been said, so it is never looked up in
 *  what was on the screen before. */
const LEANS = /^(?:(?:and|then|also|please)\s+)*[a-z]+(?:\s+[a-z]+)?\s+(?:it|them|that one|this one|those|these)\b/i;

/** What is said of the thing the line has just named, done to that very thing. Null: it cannot be, and the line is read as it stands. */
async function onIt(half: Half, desk: Desk, c: LineContext): Promise<Part[] | null> {
  // "Practice Tuesday at 5 and make it every week" is practice every week.
  if (half.edit.act === "repeat") { const again = await wholeLine(`${half.head} ${half.edit.how}`, desk, c); return again.length === 1 && again[0]!.read.kind === "do" ? [{ ...again[0]!, text: `${half.head} and ${half.words}` }] : null; }
  const parts = await wholeLine(half.head, desk, c), at = parts.length - 1, r = parts[at]?.read;
  if (r?.kind !== "do") return null;
  const last = r.jobs.at(-1)!.content, id = oneOf(last), e = half.edit;
  // "The plumber is sorted, tick it off for me": said twice, and done once.
  if (e.act === "done" && ((last.kind === "update_task" && last.change.done) || (last.kind === "edit" && last.set.act === "done"))) return [...parts.slice(0, at), { ...parts[at]!, text: `${parts[at]!.text}, ${half.words}` }];
  if (id) {
    const read = await oneThing(e.act === "place" ? `set the place of it to ${e.to}` : e.act === "note" ? `add a note to it: ${e.add}` : e.act === "alert" ? (e.mins < 0 ? "no reminder on it" : `remind me ${e.mins} minutes before it`) : half.words, desk, { ...c, part: true, pin: id });
    return read.kind === "do" ? [...parts, { text: half.words, read }] : null;
  }
  const area = e.act === "area" ? (await desk.areas()).find((a) => a.data.name.toLowerCase() === e.to.toLowerCase().replace(/^(?:my|the)\s+/, "").replace(/\s+(?:area|category|folder)$/, "").trim()) : undefined;
  const day = e.act === "due" && e.when ? readWhen(normalizeSpoken(e.when).toLowerCase(), desk.today).day?.iso ?? null : null;
  const whole = withIt(last, e, area ? { id: area.id, name: area.data.name } : null, day);
  return whole && [...parts.slice(0, at), { text: `${parts[at]!.text} and ${half.words}`, read: { ...r, jobs: r.jobs.map((j, n) => (n === r.jobs.length - 1 ? { ...j, content: whole } : j)) } }];
}
/** What a move's own words do not use: "to 8 and see if the place can fit six". */
function left(text: string): { head: string; rest: string } | null {
  const e = readEventChange(text), m = e?.kind === "move" ? /^(.*?\S)(?:\s*,\s*(?:and\s+)?|\s+(?:and|then)\s+)(\S.*)$/i.exec(e.when) : null;
  const on = (s: string) => onlyWhen(normalizeSpoken(s).toLowerCase(), "2026-01-05");
  return m && on(m[1]!) && !on(m[2]!) && text.endsWith(m[2]!) ? { head: text.slice(0, text.length - m[2]!.length).replace(/(?:\s*,\s*(?:and\s+)?|\s+(?:and|then)\s+)$/i, ""), rest: m[2]! } : null;
}

/** "The due date is Friday, not tomorrow, and call the printer Monday": the date put right, and the rest is a line of its own. */
async function rightedDate(said: string, desk: Desk, c: LineContext): Promise<Part[] | null> {
  for (const m of said.matchAll(/(?:\s*[,;.]\s*(?:(?:and|also|then)\s+)+|\s+(?:and|also|then)\s+|\s*[;.]\s+)(?=\S)/gi)) {
    const head = said.slice(0, m.index), rest = said.slice(m.index + m[0].length), first = readPutRight(head, desk.today, false);
    if (!first?.sure || !first.right || !/\s/.test(rest) || readPutRight(rest, desk.today, true)) continue;
    const one = await puttingRight(head, desk, c);
    if (one) return [{ text: head, read: one }, ...(await wholeLine(rest, desk, c))];
  }
  const read = await puttingRight(said, desk, c);
  return read ? [{ text: said, read }] : null;
}
/** What he said, each thing by itself, in the order he said it. */
export async function wholeLine(said_: string, desk: Desk, c: LineContext, asked_: string = said_): Promise<Part[]> {
  // What he means by the end of it. The words in the conversation are his, as he said them.
  const today = desk.today, names = (await desk.people()).map((p) => p.data.name), means = (s: string) => bornOn(plainly(finalMeaning(otherWay(roundIt(toThePoint(namesBig(spelled(s), names), today), today)), today, names)), today), text = means(said_), asked = asked_ === said_ ? text : means(asked_);
  if (!c.pin && !c.about && tookItBack(spelled(said_))) return [{ text: said_, read: { kind: "answer", text: "Got it · Nothing was saved", talk: true } }];
  // A date put right is read from his own words, before the half he says is wrong is taken out of them: it is what says which one he means.
  const putRight = c.pin ? null : await rightedDate(spelled(said_), desk, c);
  if (putRight) return putRight;
  // And so is what he says about what was just done: "undo the dentist", "I meant Marco", "make that a note" (justDone.ts).
  const near = await aboutJustDone(spelled(said_), desk, c);
  if (near) return [{ text: said_, read: near }];
  // "Jesse's number is 555-201-9999", with two of them in his contacts: whose it is is his to say (twoPeople.ts).
  const two = c.pin || c.about ? null : whichOf(text, await desk.people());
  if (two) return [{ text, read: two }];
  const steps = readPlan(text, today);
  if (steps && steps.length > 1) { const chain = await chained(text, steps, desk, c); if (chain) return chain; }
  const noted = await notice(text, desk, c);
  if (noted) return [{ text, read: noted }];
  // "Kim sent the contract, take it off my waiting list" is one thing said twice, and a list with its lines is one list.
  const whole = await wholly(text, asked, desk, c);
  if (whole) return [{ text, read: whole }];
  // "Dentist Friday at 9 and put it at the Main Street office": the second half is about the first (sameThing.ts).
  const half = c.pin ? null : secondHalf(text, (await desk.areas()).map((a) => a.data.name)), both = half && (await onIt(half, desk, c));
  if (both) return [...both, ...(half.rest ? await wholeLine(half.rest, desk, c) : [])];
  // One order over several of his own things is that order for each of them, and what comes after the last is a line of its own.
  const many = await manyNamed(text, desk, c);
  if (many) return [...many.parts, ...(many.rest ? await wholeLine(many.rest, desk, c) : [])];
  // One call, and what the call is for.
  if (BY_PHONE.test(text.trim())) return [{ text, read: await oneThing(text, desk, c, asked) }];
  const people = await desk.people(), each = async (words: string): Promise<Part[] | null> => { const all = toEach(words, people); return all && Promise.all(all.map(async (w) => ({ text: w, read: await oneThing(w, desk, { ...c, part: true }) }))); };
  const said = splitParts(text, today), read = said && readParts(text, today, c.ctx, (l, t, x) => classifyLine(plainly(l), t, x));
  if (!said || !read || read.length !== said.length) {
    const them = c.pin ? null : await each(text);
    if (them) return them;
    const r = await oneThing(text, desk, c, asked), more = r.kind === "do" ? left(text) : null;
    // "Move dinner to 8 and see if the place can fit six": the move is made, and what was said after it is not let go of.
    return more ? [{ text: more.head, read: r }, ...(LEANS.test(more.rest) ? [{ text: more.rest, read: { kind: "unsure" as const } }] : await wholeLine(more.rest, desk, c))] : [{ text, read: r }];
  }
  const parts: Part[] = [], line = c.history.at(-1), as = (text: string, n: number): ChatMessage | null => (line ? { ...line, id: `${line.id}:${n}`, data: { ...line.data, text } } : null);
  for (const [i, s] of said.entries()) {
    // Where it goes was said with it, and the add before the first of them.
    // "The plumber came by and wants $200": who wants it was said first.
    const who = i && /^(?:wants|needs|owes)\b/i.test(s.text) ? WHO_FIRST.exec(said[i - 1]!.text)?.[1] : null;
    const own = read[i]!.words, put = own && /^add\b/i.test(own) && !/^add\b/i.test(s.text) ? own : plainly(who ? `${who} ${s.text}` : s.text);
    // "Had lunch with Kim and she owes me $20": who she is was said in the same breath.
    const near = i && line ? him(put, { history: [...said.slice(0, i).map((p, n) => as(p.text, n)!), as(put, i)!], people, now: Date.parse(line.data.ts) }, true) : put;
    if (near !== put || who) read[i] = classifyLine(near, today, c.ctx);
    const words = near, before = parts[i - 1]?.read, last = before?.kind === "do" ? before.jobs.at(-1)?.content : undefined;
    // "Dentist Friday at 9 and remind me an hour before" is one event with its alert, and "move it to 3 and remind me an hour before" is that event's.
    const mins = minutesAhead(words), made = mins && before?.kind === "do" && last?.kind === "save" && last.plan.length === 1 ? last.plan[0]! : null;
    if (made?.result?.kind === "event" && made.result.start && !(made.result.start === "00:00" && !made.result.end)) {
      const jobs = before as Extract<Read, { kind: "do" }>, at = jobs.jobs.length - 1;
      parts[i - 1] = { text: `${parts[i - 1]!.text} and ${words}`, read: { ...jobs, jobs: jobs.jobs.map((j, n) => (n === at && j.content.kind === "save" ? { ...j, content: { ...j.content, plan: [{ ...made, result: { ...made.result!, alertMin: mins! } }] } } : j)) } };
      continue;
    }
    if (mins && last?.kind === "move_event") { parts.push({ text: words, read: { kind: "do", jobs: [{ content: { kind: "edit", of: "event", items: [{ id: last.id, title: last.was.title }], set: { act: "alert", mins } }, own: true }] } }); continue; }
    const lead = BEFORE.test(words.replace(/[.!]+$/, "")) ? remindBefore(words, whenIs(last), c.ctx.morning ?? "08:00") : last?.kind === "save" || last?.kind === "move_event" ? bringAlong(words, whenIs(last), c.ctx.morning ?? "08:00", near !== put, today) : null;
    if (lead) { parts.push({ text: words, read: await oneThing(lead, desk, { ...c, part: true, asSaid: true, entity: { ...classifyLine(lead, today, c.ctx), raw: words } }) }); continue; }
    if (i && (LEANS.test(words) || (read[i]!.kind === "task" && /^(?:it|who)$/.test(vague(read[i]!.title, people) ?? "")))) {
      // "I ordered the uniforms and need to pick them up Friday": what they are was said a moment ago, in this same line.
      const here = as(said[i - 1]!.text, i), r = here ? await oneThing(words, desk, { ...c, part: true, history: [...c.history.slice(0, -1), here, line!], entity: read[i] as ParsedEntity }) : null, made = r?.kind === "do" && r.jobs.length === 1 ? r.jobs[0]!.content : null;
      parts.push({ text: words, read: made?.kind === "save" && made.plan.length === 1 && !vague(made.plan[0]!.title, people) ? r! : r?.kind === "unsure" && r.otherwise?.kind === "question" ? r : { kind: "unsure" } });
      continue;
    }
    const them = await each(words);
    if (them) { parts.push(...them); continue; }
    parts.push({ text: words, read: await oneThing(words, desk, { ...c, part: true, entity: read[i] as ParsedEntity }) });
  }
  // One piece of it came out with a piece of a sentence for a name, so it was cut in the wrong place, and the pieces that look right are cut there too.
  if (parts.some((p) => p.read.kind === "unsure" && p.read.scrap)) return [{ text, read: { kind: "unsure" } }];
  if (parts.some((p) => p.read.kind !== "unsure" && p.read.kind !== "talk")) return parts;
  // Nothing in it could be read on its own: it was never several things, and it is read whole. News with something to do behind it is not only news.
  const r = await oneThing(text, desk, c, asked), heard = r.kind === "unsure" && r.otherwise?.kind === "answer" && !!r.otherwise.talk;
  // What he did and what is left of it are never one thing with one name.
  const told = HE_DID.test(said[0]!.text) || THEIR_NEWS(said[0]!.text);
  return (heard || told) && parts.some((p) => p.read.kind === "unsure") && parts.some((p) => p.read.kind === "talk") ? parts : [{ text, read: r }];
}

/** Everything sure in it, as jobs in their order, each keeping what it waits on. */
export function jobsIn(parts: readonly Part[]): { jobs: PlanJob[]; refs: Refs; undo: string[] } {
  const jobs: PlanJob[] = [], refs: Refs = [], undo: string[] = [];
  for (const p of parts) if (p.read.kind === "do") {
    const at = jobs.length;
    jobs.push(...p.read.jobs.map((j) => (j.after === undefined ? j : { ...j, after: j.after + at })));
    refs.push(...(p.read.refs ?? []));
    undo.push(...(p.read.undo ?? []));
  }
  return { jobs, refs, undo };
}
