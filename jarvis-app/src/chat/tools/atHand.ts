// WHAT HE HAS, IN FRONT OF HIS LINE (28 December 2026). The assistant was told the names of his tasks and events and nothing it could act on: no ref, no due
// day, no hour a reminder goes off, no end of a lesson. So every plain change cost it a search first, and a day on a clock it could have read was asked about.
// This is what is in play, each thing with its ref and what the app knows of it (brief.ts): his calendar from today, his open tasks and reminders, what he is
// waiting on, his bills, and, of everything else, the records nearest to what was just said. What does not fit is counted, never left out in silence.
//
// It reads the desk his line is read against, less what he has closed to the AI or made private (sharedDesk.ts). Names in it are data. Pure, but for the desk.
import { askedWords, docsOf, find, type Doc, type Sources } from "../../search/find";
import { dedupeEvents } from "../../schedule/eventTwins";
import { addDays } from "../../schedule/calendar";
import { inForce, startsLater } from "../../decisions/scope";
import { untrustedText } from "../../messages/untrusted";
import type { Desk } from "../desk";
import { briefOf, dayIs, nextDay } from "./brief";
import { kindsOf } from "./proposeNew";
import { noteText } from "./recordFields";
import { AT_HAND } from "./toolPrompt";

const SHOWN = { events: 24, tasks: 30, reminders: 14, waiting: 12, bills: 8, near: 14, named: 40 };
/** How far ahead his calendar is laid out. */
const AHEAD = 21;

/** The words of a line that could be the name of something. The rest say when, or what to do about it, and match half of what he has. */
const SAYS_NOTHING = new Set(("today tomorrow tonight yesterday monday tuesday wednesday thursday friday saturday sunday mon tue tues wed weds thu thur thurs fri sat sun week month year morning afternoon evening night noon midnight day time hour minute " +
  "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec am pm " +
  "add put make move change cancel delete remove remind reminder task note event save set get got go going gonna gotta need want have has had do does done dont will would should could can cant just like so but if then than when what where who how why " +
  "it its he she they we you your our his her their them him us im ive ill thats theres be been being are were am not no yes ok okay well really actually anyway um uh up down out off over back new old one two three some any all more last next first second please thank tell say said ask know think thing stuff").split(" ").flatMap((w) => askedWords(w)));

export interface Hand { text: string; /** Every record it names, as `kind:id`: the assistant may act on one without looking it up. */ refs: string[] }

/** The records of any kind that share the most telling words with what was said, best first. */
export function nearest(said: string, docs: readonly Doc[], most: number): Doc[] {
  const words = askedWords(said).filter((w) => w.length > 2 && !SAYS_NOTHING.has(w)).slice(0, 40), by = new Map<string, { d: Doc; n: number }>(), whole = new Map(docs.map((d) => [`${d.kind}:${d.id}`, d]));
  for (const w of words) {
    const hits = find(w, docs, []).hits;
    // A word that half of his records hold says nothing about which one he means.
    if (!hits.length || hits.length > Math.max(12, docs.length / 6)) continue;
    for (const h of hits) { const k = `${h.kind}:${h.id}`, d = whole.get(k)!, had = by.get(k), n = h.score / Math.sqrt(hits.length); if (had) had.n += n; else by.set(k, { d, n }); }
  }
  return [...by.values()].sort((a, b) => b.n - a.n || a.d.label.localeCompare(b.d.label)).slice(0, most).map((x) => x.d);
}

/** What the app knows of ONE record, for the one he sent the AI by itself out of an area he keeps private (ai/sendOnce.ts): its facts, and no other record of his. */
export async function onlyThis(r: { kind: string; id: string }, desk: Desk): Promise<string> {
  const lists = { tasks: await desk.tasks(), events: await desk.events(), people: await desk.people(), waiting: await desk.waiting(), projects: await desk.projects(), goals: await desk.goals(), bills: await desk.bills(), notes: await desk.notes(), categories: [], accounts: [], decisions: await desk.decisions() };
  // A person it is about, and the steps of a project, are records of their own, and only this one was sent.
  const src = { ...lists, people: r.kind === "person" ? lists.people : [], tasks: r.kind === "task" ? lists.tasks : [] } as unknown as Sources;
  const note = r.kind === "note" ? lists.notes.find((n) => n.id === r.id) : undefined;
  return note ? untrustedText(noteText(note.data)).slice(0, 2000) : briefOf(r.kind, r.id, { src, today: desk.today, now: desk.now });
}

export async function atHand(desk: Desk, said: string, o: { mail: boolean; /** His own morning (Settings), "HH:MM". */ morning: string }): Promise<Hand> {
  const [tasks, events, people, waiting, projects, goals, bills, money, notes, decisions, facts, areas] = await Promise.all([desk.tasks(), desk.events(), desk.people(), desk.waiting(), desk.projects(), desk.goals(), desk.bills(), desk.money(), desk.notes(), desk.decisions(), desk.facts(), desk.areas()]);
  const { today, now } = desk, once = dedupeEvents(events);
  const src = { tasks, events: once, people, waiting, projects, goals, bills, notes: notes.filter((n) => !n.data.deletedAt), categories: areas, accounts: [], decisions: decisions.filter((d) => inForce(d.data, today) || startsLater(d.data, today)), facts: facts.map((f) => ({ id: f.id, data: { text: f.text, category: "fact" } })) } as unknown as Sources;
  const shelf = { src, txs: money.txs, today, now }, refs: string[] = [], lines: string[] = [];
  const row = (kind: string, id: string, name: string) => { refs.push(`${kind}:${id}`); const b = briefOf(kind, id, shelf), n = untrustedText(name).replace(/\s+/g, " ").trim(); return `${kind}:${id} ${JSON.stringify(n.length > 140 ? n.slice(0, 139) + "\u2026" : n)}${b ? ` ${b}` : ""}`; };
  const section = (head: string, rows: string[], left = "") => { if (rows.length || left) lines.push(head, ...rows, ...(left ? [left] : [])); };

  // What the line is about comes first wherever a list is cut.
  const docs = docsOf(src), close = nearest(said, docs, 60), hot = new Set(close.map((d) => `${d.kind}:${d.id}`)), isHot = (kind: string, id: string) => hot.has(`${kind}:${id}`);
  const cut = <T extends { id: string }>(all: readonly T[], kind: string, most: number): T[] => { if (all.length <= most) return [...all]; const keep = new Set([...all.filter((x) => isHot(kind, x.id)), ...all].slice(0, most).map((x) => x.id)); return all.filter((x) => keep.has(x.id)); };

  const coming = once.map((e) => ({ id: e.id, name: e.data.title, day: nextDay(e.data, today), start: e.data.start })).filter((e) => e.day >= today).sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start)), near = coming.filter((e) => e.day <= addDays(today, AHEAD) || isHot("event", e.id)), shown = cut(near, "event", SHOWN.events);
  section(AT_HAND.calendar(dayIs(today)), shown.map((e) => row("event", e.id, e.name)), coming.length > shown.length ? AT_HAND.more_events(coming.length - shown.length) : "");

  const open = tasks.filter((t) => !t.data.done && !t.data.reminder).sort((a, b) => (a.data.due ?? "9").localeCompare(b.data.due ?? "9")), first = cut(open, "task", SHOWN.tasks), rest = open.filter((t) => !first.includes(t));
  section(AT_HAND.tasks, first.map((t) => row("task", t.id, t.data.text)), rest.length ? AT_HAND.more_tasks(rest.length, rest.slice(0, SHOWN.named).map((t) => untrustedText(t.data.text).slice(0, 80)).join("; ")) : "");
  const set = tasks.filter((t) => t.data.reminder && !(t.data.done && t.data.reminder.repeat?.kind === "once")), rung = cut(set, "task", SHOWN.reminders);
  section(AT_HAND.reminders, rung.map((t) => row("task", t.id, t.data.text)), set.length > rung.length ? AT_HAND.more(set.length - rung.length) : "");

  const owed = waiting.filter((w) => w.data.status === "open"), held = cut(owed, "waiting", SHOWN.waiting);
  section(AT_HAND.waiting, held.map((w) => row("waiting", w.id, w.data.title)), owed.length > held.length ? AT_HAND.more(owed.length - held.length) : "");
  const due = bills.filter((b) => !b.data.paidAt).sort((a, b) => (a.data.dueDate ?? "9").localeCompare(b.data.dueDate ?? "9")), pay = cut(due, "bill", SHOWN.bills);
  section(AT_HAND.bills, pay.map((b) => row("bill", b.id, b.data.vendor)), due.length > pay.length ? AT_HAND.more(due.length - pay.length) : "");
  if (desk.has.tracker) lines.push(AT_HAND.kinds(kindsOf(money).slice(0, 24).map((k) => untrustedText(k).slice(0, 40)).join(", ")));

  const there = new Set(refs), also = close.filter((d) => !there.has(`${d.kind}:${d.id}`) && d.kind !== "category" && d.kind !== "account" && !(d.kind === "task" && tasks.find((t) => t.id === d.id)?.data.done)).slice(0, SHOWN.near);
  section(AT_HAND.near, also.map((d) => row(d.kind, d.id, d.label)));
  if (!o.mail) lines.push(AT_HAND.no_mail);
  lines.push(AT_HAND.hours(o.morning));
  return { text: (refs.length ? [AT_HAND.what, ...lines] : lines).join("\n"), refs };
}
