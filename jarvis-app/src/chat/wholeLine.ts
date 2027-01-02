// EVERYTHING ONE LINE OF HIS HOLDS (Dave, 26 December 2026: "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with
// Ryan Lem from 12:30 to 1:30." The app offered to save tasks. "It's like if I asked you to do it why doesn't it feel like that?").
//
// A line is one thing (oneThing.ts), a chain where one step stands on another ("move Kim to 11 and let her know"), or several things in one
// breath, each read by itself under its own rule. What is sure is done whatever the rest turns out to be, what his records can say is said,
// what his words leave open is put to him, and only what is left goes to the AI. So one part that cannot be read never holds up the others,
// and a plain sentence never waits on a model.
//
// It reads and says nothing by itself, and writes nothing: what comes back is what to do (ChatFlow carries it, asks.ts does it).
import type { Desk } from "./desk";
import type { EventItem } from "../schedule/types";
import type { ParsedEntity } from "../paste/deterministic";
import { classifyLine, sureTask } from "../paste/deterministic";
import { hasOwnHours, HE_DID, onlyItsTime, THEIR_NEWS, readParts, splitParts } from "../paste/parts";
import { nextOccurrence } from "../schedule/calendar";
import { namePatterns } from "../people/mentions";
import { cancelOf, moveOf, repeatMove } from "./build";
import { askOf, isOpen, type AskOption } from "./ask";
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
import { BY_PHONE, blind, aboutJustDone, intoNamed, onceMore, oneThing, puttingRight, type LineContext, type Read, type Refs, notice } from "./oneThing";
import { placesSaid, pointed } from "./pointing";
import { wholly } from "./alsoDoes";
import { manyNamed } from "./manyNamed";
import { finalMeaning, plainly } from "./finalMeaning";
import { paused } from "./pauses";
import { rather, otherWay } from "./otherWay";
import { bareWords, meantWords, plainWords, spokenWords } from "./plainWords";
import { roundIt } from "./roundIt";
import { noReason, onlyRight, toThePoint } from "./toThePoint";
import { short, stands, type Owned } from "./accounted";
import { doubt, idsOf, misread } from "./certain";
import { namesOf } from "./desk";
import { whichOf } from "./twoPeople";
import { BEFORE, bringAlong, minutesAhead, remindBefore } from "./remindBefore";
import { readPlan, scoped, tellWords, type PlanStep } from "./plan";

/** One thing the line holds, in his own words, and what it came to. */
export interface Part { text: string; read: Read; /** One order with its steps, read whole from a closed set (plan.ts): nothing of it is left over. */ chain?: true }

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
  return [{ text, read: { kind: "do", jobs, refs }, chain: true }, ...beside];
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
  if (half.edit.act === "repeat") { const again = await readWhole(`${half.head} ${half.edit.how}`, desk, c); return again.length === 1 && again[0]!.read.kind === "do" ? [{ ...again[0]!, text: `${half.head} and ${half.words}` }] : null; }
  const parts = await readWhole(half.head, desk, c), at = parts.length - 1, r = parts[at]?.read;
  if (r?.kind !== "do") return null;
  const last = r.jobs.at(-1)!.content, id = oneOf(last), e = half.edit;
  // "The plumber is sorted, tick it off for me": said twice, and done once.
  if (e.act === "done" && ((last.kind === "update_task" && last.change.done) || (last.kind === "edit" && last.set.act === "done"))) return [...parts.slice(0, at), { ...parts[at]!, text: `${parts[at]!.text}, ${half.words}` }];
  if (id) {
    const read = await oneThing(e.act === "place" ? `set the place of it to ${e.to}` : e.act === "note" ? `add a note to it: ${e.add}` : e.act === "alert" ? (e.mins < 0 ? "no reminder on it" : `remind me ${e.mins} minutes before it`) : e.act === "rename" ? `rename it to ${e.to}` : half.words, desk, { ...c, part: true, pin: id });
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
    if (one) return [{ text: head, read: one, chain: true }, ...(await readWhole(rest, desk, c))];
  }
  const read = await puttingRight(said, desk, c);
  return read ? [{ text: said, read, chain: true }] : null;
}
const SEVERAL_PLACES = /^(?:(?:(?:i|we)\s+(?:just\s+|finally\s+)?)?[a-z]+(?:\s+(?:off|out|with|rid\s+of))?\s+)?numbers\s+\d{1,2}(?:\s+and\s+\d{1,2})+\b(?!.*[,;])/i;
/** What he said, each thing by itself, in the order he said it. */
async function readWhole(said_: string, desk: Desk, c: LineContext, asked_: string = said_): Promise<Part[]> {
  // What he means by the end of it. The words in the conversation are his, as he said them.
  const today = desk.today, names = (await desk.people()).map((p) => p.data.name), means = (s: string) => plainWords(s, today, names), text = means(said_), asked = asked_ === said_ ? text : means(asked_);
  // THREE THINGS ARE READ FROM HIS OWN WORDS, before anything is taken out of them. Each goes by what was just done or by one closed shape, so all of it is read.
  const own = onlyRight(spokenWords(said_, names));
  if (!c.pin && !c.about && tookItBack(own)) return [{ text: said_, read: { kind: "answer", text: "Got it · Nothing was saved", talk: true }, chain: true }];
  // A date put right: the half he says is wrong is what says which one he means.
  const putRight = c.pin ? null : await rightedDate(own, desk, c);
  if (putRight) return putRight;
  // What he says about what was just done: "undo the dentist", "I meant Marco", "make that a note" (justDone.ts).
  // "Add to camp ideas: relay races", and Camp ideas is a note of his: a head with a colon, and no list of things to do.
  const noteOf = c.pin || !/:\s*\S/.test(own) ? null : await intoNamed(own, desk);
  if (noteOf) { const r = await oneThing(noteOf, desk, c, noteOf); if (r.kind === "do") return [{ text: said_, read: r }]; }
  const near = await aboutJustDone(own, desk, c);
  if (near) return [{ text: said_, read: near, chain: true }];
  // "Do team practice again on Thursday", "same thing next Friday": the one he has, once more (onceMore.ts).
  const once = await onceMore(text, desk, c);
  if (once) return [{ text: said_, read: once, chain: true }];
  // "Jesse's number is 555-201-9999", with two of them in his contacts: whose it is is his to say (twoPeople.ts).
  const two = c.pin || c.about ? null : whichOf(text, await desk.people());
  if (two) return [{ text, read: two, chain: true }];
  const steps = readPlan(text, today);
  if (steps && steps.length > 1) { const chain = await chained(text, steps, desk, c); if (chain) return chain; }
  const noted = await notice(text, desk, c);
  if (noted) return [{ text, read: noted }];
  // "Kim sent the contract, take it off my waiting list" is one thing said twice, and a list with its lines is one list.
  const whole = await wholly(text, asked, desk, c);
  if (whole) return [{ text, read: whole }];
  // "Dentist Friday at 9 and put it at the Main Street office": the second half is about the first (sameThing.ts).
  const half = c.pin || hasOwnHours(text) ? null : secondHalf(text, (await desk.areas()).map((a) => a.data.name)), both = half && (await onIt(half, desk, c));
  if (both) return [...both, ...(half.rest ? await readWhole(half.rest, desk, c) : [])];
  // "Delete numbers 2 and 4": places in the list he was just shown, and one order for all of them.
  if (SEVERAL_PLACES.test(text)) { const r = await oneThing(text, desk, c, asked); if (r.kind === "do" || r.kind === "choose") return [{ text, read: r }]; }
  // One order over several of his own things is that order for each of them, and what comes after the last is a line of its own.
  const many = await manyNamed(text, desk, c);
  if (many) return [...many.parts, ...(many.rest ? await readWhole(many.rest, desk, c) : [])];
  // One call, and what the call is for.
  if (BY_PHONE.test(text.trim())) return [{ text, read: await oneThing(text, desk, c, asked) }];
  const people = await desk.people(), each = async (words: string): Promise<Part[] | null> => { const all = toEach(words, people); return all && Promise.all(all.map(async (w) => ({ text: w, read: await oneThing(w, desk, { ...c, part: true }) }))); };
  const said = splitParts(text, today), inPlain = (s: string) => plainly(otherWay(s)), read = said && readParts(text, today, c.ctx, (l, t, x) => classifyLine(inPlain(l), t, x));
  if (!said || !read || read.length !== said.length) {
    const them = c.pin ? null : await each(text);
    if (them) return them;
    const r = await oneThing(text, desk, c, asked), more = r.kind === "do" ? left(text) : null;
    // "Move dinner to 8 and see if the place can fit six": the move is made, and what was said after it is not let go of.
    return more ? [{ text: more.head, read: r }, ...(LEANS.test(more.rest) ? [{ text: more.rest, read: { kind: "unsure" as const } }] : await readWhole(more.rest, desk, c))] : [{ text, read: r }];
  }
  const parts: Part[] = [], line = c.history.at(-1), as = (text: string, n: number): ChatMessage | null => (line ? { ...line, id: `${line.id}:${n}`, data: { ...line.data, text } } : null);
  for (const [i, s] of said.entries()) {
    // Where it goes was said with it, and the add before the first of them.
    // "The plumber came by and wants $200": who wants it was said first.
    const who = i && /^(?:wants|needs|owes)\b/i.test(s.text) ? WHO_FIRST.exec(said[i - 1]!.text)?.[1] : null;
    const own = read[i]!.words, put = own && /^add\b/i.test(own) && !/^add\b/i.test(s.text) ? own : inPlain(who ? `${who} ${s.text}` : s.text);
    // "Had lunch with Kim and she owes me $20": who she is was said in the same breath.
    const near = i && line ? him(put, { history: [...said.slice(0, i).map((p, n) => as(p.text, n)!), as(put, i)!], people, now: Date.parse(line.data.ts) }, true) : put;
    if (near !== put || who) read[i] = classifyLine(near, today, c.ctx);
    const words = near, before = parts[i - 1]?.read;
    // "Where's the parent meeting, and when does it get out": the answer above says both. "What time", of a thing nobody has placed yet, asks nothing by itself.
    if (i && ONLY_WHEN_OF_IT.test(words)) { if (!(before?.kind === "answer" && before.refs?.some((r) => r.kind === "event"))) parts.push({ text: words, read: { kind: "unsure" } }); continue; }
    const last = before?.kind === "do" ? before.jobs.at(-1)?.content : undefined;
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
    // "Games Saturday at 11 and Sunday at 2", said on the Saturday evening: which Saturday is not known, so the Sunday is not either, and it went on tomorrow (2 January 2027).
    if (i && parts.at(-1)?.read.kind === "unsure" && onlyItsTime(s.text, today)) { parts.push({ text: words, read: { kind: "unsure" } }); continue; }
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

/** "Don't let me forget ice for the clinic. Saturday at 8." is one reminder, said in two breaths: the same thing twice over is made once. */
function onceEach(parts: Part[]): Part[] {
  const had = new Set<string>();
  return parts.filter((p) => { if (p.read.kind !== "do") return true; const is = JSON.stringify(p.read.jobs.map((j) => j.content), (k, v: unknown) => (k === "raw" || k === "said" || k === "at" ? undefined : v)); if (had.has(is)) return false; had.add(is); return true; });
}

/** "What time", "and when does it get out", "where": asked of what he has just asked about. */
const ONLY_WHEN_OF_IT = /^(?:(?:and|so|at|like|also|oh)[,\s]+)*(?:(?:what\s+time|when|where|how\s+long|what\s+day|which\s+day)(?:(?:['\u2019]s|\s+(?:is|does|do|was|did))\s+(?:it|that|this|they)(?:\s+(?:at|on|start|end|begin|finish|over|done|get\s+(?:out|over|done)|let\s+out|run|go|last|until|till|to))*)?)\s*\?*$/i;
/** "And the raffle, we made $210": what the next piece is about, said first. */
const NAMED_FIRST = /^(?:the|my|our|that)\s+[a-z][\w'\u2019-]*(?:\s+[a-z][\w'\u2019-]*)?$/i;
/** Where he stopped for breath, and what joins one thing to the next. "7 p.m. tomorrow" and "Dr. Lee" are not stops. */
const STOPS = /(?<=[.!?])(?<!\b[ap]\.m\.)(?<!\b(?:dr|mr|mrs|ms|st|vs|no)\.)\s+|\s*[;\n]+\s*|,(?!(?<=\b(?:sun|mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?)(?:day)?s?,)\s*(?:and\s+)?(?:sun|mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?)(?:day)?s?\b)\s+|\s+(?:and\s+also|and\s+then|oh\s+and|plus|also)\s+/i;
const JOINER = /^(?:(?:and|also|then|plus|oh|so|but|ok|okay)[,\s]+)+/i;
/** "Fix the note", "check the calendar": which one is what he has just been talking about. */
const ON_THE_ONE = /^(?:(?:and|then|also|please|so|just)\s+)*(?:fix|update|change|correct|edit|mark|check|delete|remove|cancel|move|clear|redo)\s+(?:the|that|my)\s+(?:notes?|list|task|event|calendar|reminder|one|record|contact|entry|schedule)[.!]*$/i;
const WANTED = /^(?:(?:and|also|then|so|oh)\s+)*(?:(?:i|we)(?:['\u2019]m|['\u2019]re|\s+am|\s+are)?\s+(?:also\s+|still\s+)?)?(?:need|want|get|grab|buy|order|out\s+of|low\s+on|pick\s+up)\s+\S/i;
/** A LINE THAT RUNS SEVERAL THINGS TOGETHER (28 December 2026): "wyatt sat 1230, pitching machine is fixed, 45 on pizza, remind me 9 tonight to call mom, what's
 *  Walt's email". Where it could not be read as it stands it is cut at every stop he made, and each piece is read by itself with the one before it in mind. Every
 *  piece sure: that is what he said, and it is done. Some of them: the AI reads the whole line, and with no AI to ask, those are done and the rest is held.
 *  A piece that is only a time, or that points at nothing, says the line was cut in the wrong place, and then none of this stands. */
const HANGS_ON = /^(?:if|unless|once|whenever|as\s+soon\s+as|in\s+case|when\s+(?!(?:is|are|was|were|do|does|did|will|would|can|could|should|has|have|am)\b))\s*(?:(?!\b(?:remind|text|call\s+(?!back)|tell|email|add|put|move|cancel|let\s+me)\b).)+$/i;
async function inPieces(line: string, desk: Desk, c: LineContext, own: readonly string[], names: string[]): Promise<Part[] | null> {
  if (/^\s*(?:text|email|message|tell|let|write|note|jot|journal)\b/i.test(line)) return null;
  // "Dentist Wednesday at 9am, the day before confirm the appointment": which day that is is in the piece before it, so it is worked out before the line is cut.
  // "If he doesn't call back by Tuesday, remind me to try the other guy": what it hangs on and what it is are one piece (2 January 2027: it was kept with the "if" and the day left off).
  const pieces = roundIt(line, desk.today).split(STOPS).map((s) => toThePoint(s.replace(JOINER, "").replace(/[,\s]+$/, ""), desk.today)).filter(Boolean).reduce<string[]>((all, s) => { if (HANGS_ON.test(all.at(-1) ?? "")) all[all.length - 1] = `${all.at(-1)}, ${s}`; else all.push(s); return all; }, []), leans = (s: string) => LEANS.test(s) || ONLY_WHEN_OF_IT.test(s);
  if (pieces.length < 2 || pieces.length > 12) return null;
  const today = desk.today, last = c.history.at(-1), after = (was: string): LineContext => { const s = was.replace(/,\s*[a-z]+(?:\s+[a-z]+)?\s+(?:it|them|that|this)\b[^,]*$/i, "").replace(/^(?=[a-z][\w'\u2019-]*(?:\s+[\w'\u2019-]+){0,3}\s+(?:is|are|was|were)\s)(?!(?:the|my|our|his|her|their|an?|i|we|he|she|it|they|this|that|there)\s)/, "the "); return last ? { ...c, history: [...c.history.slice(0, -1), { ...last, id: `${last.id}:p`, data: { ...last.data, text: s } }, last] } : c; };
  // "Period", "vets field", "two": a name and no more is a thing to do only on a list that has begun ("need bases, chalk, a rake").
  let list = false;
  const onlyNamed = (s: string, parts: Part[]): boolean => parts.some((p) => p.read.kind === "do" && p.read.jobs.some((j) => j.content.kind === "save" && j.content.plan.some((x) => x.kind === "task" && !x.result?.date && !x.result?.reminder))) && !sureTask(s) && !WANTED.test(s);
  const read = async (s: string, before?: string): Promise<{ text: string; parts: Part[]; sure: boolean }> => {
    const parts = await readWhole(s, desk, before ? after(before) : c), said = spokenWords(s, names), is = short(said, parts, own, finalMeaning(paused(said), today, names));
    return { text: s, parts, sure: !is.half && !is.some.size && !is.lost.length && (list || !onlyNamed(s, parts)) && parts.every((p) => p.read.kind === "do" || (p.read.kind === "answer" && !p.read.talk)) };
  };
  const out: Awaited<ReturnType<typeof read>>[] = [], people = await desk.people();
  // "Print it", after "practice plan is done": what it is was said a moment ago, in this same line.
  const named = (s: string): string => (out.length && last ? him(s, { history: [...out.map((o) => o.text), s].map((t, n) => ({ ...last, id: `${last.id}:${n}`, data: { ...last.data, text: t } })), people, now: Date.parse(last.data.ts) }, true) : s);
  let about = "";
  for (const [i, piece] of pieces.entries()) {
    if (NAMED_FIRST.test(piece) && /^(?:we|i|he|she|they|it|that|is|are|was|were)\b/i.test(pieces[i + 1] ?? "")) { about = piece; continue; }
    const said_ = about ? `${about}, ${piece}` : piece; about = "";
    const s = leans(said_) ? said_ : named(said_), before = out.at(-1), when = readWhen(normalizeSpoken(s).toLowerCase(), today);
    // "Practice plan is done, take it off": said of what came before it, and the two are one.
    if (before && (leans(s) || ON_THE_ONE.test(s) || onlyWhen(normalizeSpoken(s).toLowerCase(), today))) { const both = await read(`${before.text}, ${s}`, out.at(-2)?.text); if (both.sure) { out[out.length - 1] = both; continue; } if (!leans(s) || ONLY_WHEN_OF_IT.test(s)) return null; }
    if (WANTED.test(s) || sureTask(s)) list = true; else if (/\?\s*$/.test(s) || when.time || when.day) list = false;
    const one = await read(s, before?.text);
    // An hour with no day, after a thing with one, may be on that day: which is his to say.
    if (one.sure && when.time && !when.day && out.some((o) => !!readWhen(normalizeSpoken(o.text).toLowerCase(), today).day)) return null;
    if (!one.sure && (s.split(/\s+/).length < 2 || leans(s))) return null;
    out.push(one);
  }
  // "The truck's making that noise again, find me a shop that can take it Monday, I don't care which": one job for his team, and all of it is what they need.
  const job = out.flatMap((o) => o.parts).find((p) => p.read.kind === "errand");
  if (job?.read.kind === "errand" && !out.some((o) => o.sure)) return [{ text: line, read: { ...job.read, text: line } }];
  if (out.length < 2 || !out.some((o) => o.sure)) return null;
  const all = out.every((o) => o.sure);
  return out.flatMap((o): Part[] => all ? o.parts : o.sure ? o.parts.map((p) => ({ text: p.text, read: { kind: "unsure" as const, otherwise: p.read, stands: true as const } })) : [{ text: o.text, read: { kind: "unsure" as const } }]);
}

/** "Team photos Wednesday 5:15 to 6 at Kerrigan": a place his calendar has already is where it is, and no part of what it is called. */
function atHisPlace(parts: readonly Part[], places: readonly string[]): Part[] {
  const known = [...new Set(places.map((x) => x.trim()).filter(Boolean))], bare = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/^the\s+/, "").trim();
  return parts.map((p): Part => (p.read.kind !== "do" || !known.length ? p : { ...p, read: { ...p.read, jobs: p.read.jobs.map((j) => (j.content.kind !== "save" ? j : { ...j, content: { ...j.content, plan: j.content.plan.map((x) => {
    const m = x.kind === "event" && x.result && !x.result.place ? /^(.*\S)\s+at\s+(.+)$/i.exec(x.title) : null, to = m ? bare(m[2]!) : "", at = m ? known.filter((k) => bare(k) === to || bare(k).startsWith(`${to} `)) : [];
    return at.length === 1 ? { ...x, title: m![1]!, result: { ...x.result!, title: m![1]!, place: at[0]! } } : x;
  }) } })) } }));
}

/** What his things are called, his calendar's apart from the rest of them. */
async function owned(desk: Desk): Promise<Owned> {
  const [all, events, tasks, people] = await Promise.all([namesOf(desk), desk.events(), desk.tasks(), desk.people()]);
  const dated = events.flatMap((e) => [e.data.title, e.data.location ?? ""]).filter(Boolean), not = new Set([...dated, ...tasks.filter((t) => t.data.done).map((t) => t.data.text), ...people.flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])])]);
  return { all, things: all.filter((n) => !not.has(n)), dated, people: people.flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])]) };
}
/** AND ASKED ONCE, AT THE END, WHETHER ALL OF IT WAS READ (accounted.ts, 28 December 2026), WHETHER ALL OF IT IS PLAIN (certain.ts: a part that is not is the
 *  AI's to read), and whether what is left to do with nobody to ask is any better. */
export async function wholeLine(said_: string, desk: Desk, c: LineContext, asked_: string = said_): Promise<Part[]> {
  // "Cross off 1 and 3", of the list he was just shown: the numbers are places in it (pointing.ts).
  const said = c.pin ? [said_] : placesSaid(said_, c.history), parts: Part[] = [];
  for (const s of said) parts.push(...(await gated(s, desk, c, said.length > 1 || s !== said_ ? s : asked_)));
  // What he has already is told beside what is done, as a line of its own.
  return parts.flatMap((p): Part[] => { const told = p.read.kind === "do" ? p.read.told : undefined; return told ? [p, { text: p.text, read: { kind: "answer", ...told }, chain: true }] : [p]; });
}
async function gated(said: string, desk: Desk, c: LineContext, asked: string): Promise<Part[]> {
  const read = atHisPlace(await accountedFor(said, desk, c, asked), (await desk.events()).map((e) => e.data.location ?? ""));
  if (c.pin) return read;
  const people = (await desk.people()).map((p) => p.data.name), alone = read.length === 1, all = alone ? bareWords(said, desk.today, people) : null, why = await doubts(read, said, people, desk, c), open = stillAsked(c.history);
  const parts = read.map((p, i): Part => {
    const own = p.read.kind === "unsure" ? p.read.otherwise : p.read;
    if (p.chain || !own) return p;
    if (misread({ ...p, read: own }, all, open)) return { ...p, read: { kind: "unsure" } };
    if (!why[i] || p.read.kind === "unsure") return p;
    // With nobody to ask, what the app makes of it is what there is, unless a number or a day he said is nowhere in what would be done.
    return c.asks ? { ...p, read: { kind: "unsure", otherwise: p.read, stands: true } } : p.read.kind === "do" && LEFT_OUT.test(why[i]!) ? { ...p, read: { kind: "unsure" } } : p;
  });
  if (!parts.some((p) => p.read.kind === "unsure" && p.read.otherwise)) return parts;
  const own = await owned(desk);
  return parts.map((p): Part => (stands(p, said, own, parts.length === 1) ? p : { ...p, read: { kind: "unsure" } }));
}
const LEFT_OUT = /^a (?:number|day) left:/;
/** He was asked which one, or for something he left out, a moment ago, and that is still up. */
const stillAsked = (history: readonly ChatMessage[]): boolean => { const last = history.at(-1)?.data.role === "user" ? history.at(-2) : history.at(-1), up = askOf(last); return !!up && isOpen(up) && (up.kind === "choice" || up.kind === "question"); };
/** Why each part of it is not the app's to settle (certain.ts), with what a change is made to beside it. What everything of his is called is read only where that
 *  could settle it. */
async function doubts(read: readonly Part[], said: string, people: readonly string[], desk: Desk, c: LineContext): Promise<(string | null)[]> {
  const meant = meantWords(said, desk.today, people), rows = new Map<string, unknown>(), touched = read.some((p) => p.read.kind === "do" && p.read.jobs.some((j) => idsOf(j.content).length));
  if (touched) for (const x of [...(await desk.events()), ...(await desk.tasks())]) rows.set(x.id, x.data);
  const ask = (names?: readonly string[]) => read.map((p) => doubt(p, meant, read.length === 1, { people, names, at: (id) => rows.get(id), first: c.history.length <= 1, line: said }, desk.today)), first = ask();
  return first.some((w) => w === "one he may have") ? ask(await namesOf(desk)) : first;
}
/** One he has already picked an answer to is his. */
async function accountedFor(said: string, desk: Desk, c: LineContext, asked: string): Promise<Part[]> {
  const parts = onceEach(await readWhole(said, desk, c, asked));
  if (c.pin) return parts;
  const people = await desk.people(), names = people.map((p) => p.data.name), line = spokenWords(said, names), kept = finalMeaning(rather(paused(noReason(line))), desk.today, names), first = short(line, parts, null, kept);
  // What his own things are called is read only where it could matter: a word that is left over may be one of them.
  const s = first.some.size && !first.half ? short(line, parts, await namesOf(desk), kept) : first;
  const none = parts.every((p) => p.read.kind === "unsure" && (!p.read.otherwise || (p.read.otherwise.kind === "answer" && !!p.read.otherwise.talk)));
  if (s.half || s.some.size || none) {
    const pieces = await inPieces(kept, desk, c, await namesOf(desk), names);
    if (pieces && !s.one && (s.half || none || pieces.every((p) => p.read.kind !== "unsure"))) return onceEach(pieces);
    if (s.half) return [{ text: parts.length === 1 ? parts[0]!.text : line, read: { kind: "unsure" } }];
  }
  if (!s.some.size && !s.lost.length) return parts;
  // A piece that was let go of is read by itself, ahead of what he is told and after what is done.
  const more = (await Promise.all(s.lost.map((x) => readWhole(x, desk, c)))).flatMap((ps, i) => (short(s.lost[i]!, ps).half ? [{ text: s.lost[i]!, read: { kind: "unsure" as const } }] : ps.map((p): Part => (p.read.kind === "talk" ? { text: p.text, read: { kind: "unsure" } } : p))));
  const again = new Set(s.lost), all = parts.flatMap((p, i): Part[] => (p.read.kind === "talk" && again.has(p.text) ? [] : [s.some.has(i) ? { ...p, read: s.never.has(i) ? { kind: "unsure" } : { kind: "unsure", otherwise: p.read, stands: true } } : p])), does = (p: Part) => p.read.kind === "do" || (p.read.kind === "unsure" && p.read.otherwise?.kind === "do");
  return [...all.filter(does), ...more, ...all.filter((p) => !does(p))];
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
