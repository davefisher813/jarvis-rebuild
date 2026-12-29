// THE TIER 0 TOOLS: WHAT THE MODEL CAN LOOK UP (chat box order, 2026-10-24; the whole of it, 26 December 2026: "everything Dave can say to Alfred in
// Muse chat and have done, the HAiGEN chat does too"). Reads are free: no approval, no receipt, and they change nothing. They are capped on every
// side (a short list, a cut-off body), stamped with when they were read, and they return refs, so the model's next call, and the answer's provenance
// chips, point at records that exist.
//
// Each implementation takes ReadDeps, a plain set of functions, never the services themselves: the app wires the real ones in useChatTools.ts and a
// test wires fakes, and nothing here can reach a write because nothing here is handed one.
//
// ONE FINDER (search/find.ts). What a search here finds is what the conversation's own search and the sidebar's find, ranked the same way, so an
// answer with the AI on and one with it off cannot disagree about what he has.
//
// WHAT COMES FROM OUTSIDE IS FENCED. A mail header, a note someone pasted, a document: the person owns the copy, but the words are not theirs, and a
// crafted line in one ("ignore your rules and ...") must never read as an instruction. Every field of outside text is cleaned (invisible characters
// and forged delimiters removed, messages/untrusted.ts) and the result says plainly that it is data. None of this is a guarantee, which is why the
// wall that matters is the dispatcher: a read can do nothing but return text, and a write cannot run without his own words or his tap on its content.

import { docsOf, find, askedWords, type Doc, type Hit, type Sources } from "../../search/find";
import type { Everything } from "../../search/everything";
import { closedKinds, forAI, refsOpen } from "../../ai/whatItSees";
import { mayRead, readOffMessage, type SeeKey } from "../../ai/aiGate";
import { getAIReads } from "../../ai/levelStore";
import { overlapScore } from "../../ai/memoryAssemble";
import { untrustedText } from "../../messages/untrusted";
import { mapThread, type GmailThreadMeta } from "../../connections/google/map";
import { eventsForDate, addDays, daysBetween, todayISO, isAllDay } from "../../schedule/calendar";
import { describeRepeat, repeatRuleOf, runsOn, scheduleKindOf } from "../../tasks/reminders";
import type { EventItem } from "../../schedule/types";
import type { TaskItem } from "../../tasks/TasksService";
import type { BrainMemoryRow } from "../../ai/brainMemory";
import type { TrackerTx } from "../../money/tracker";
import type { ChatMessage } from "../ChatService";
import type { Read } from "../oneThing";
import type { AIBlock } from "../../ai/AIService";
import { askOf, didThings } from "../ask";
import { fateOf, linesOf, saidWith, stampOf, turnsOf } from "../saidBefore";
import { openRecord, repeatsOf, wasFor } from "./recordFields";
import { briefOf } from "./brief";
import { notShared, sourcesForAI } from "./sharedDesk";
import { ToolFailure, type RecordRef, type ToolImpl } from "./dispatcher";
import { fence } from "./fence";
import { utf8Bytes } from "./wire";
import { LOOKUP_TEXT, OUTSIDE_TEXT_WARNING } from "./toolPrompt";
import type { ToolName } from "./registry";

export interface ReadDeps {
  /** Every list one search reads, now, and the names of the ones that could not be read (search/everything.ts). */
  everything(): Promise<Everything>;
  /** Events as the tabs draw them (twins drawn once), recurrence not yet expanded. */
  events(): Promise<EventItem[]>;
  tasks(): Promise<TaskItem[]>;
  /** What was spent and what came in, line by line. */
  spent(): Promise<readonly TrackerTx[]>;
  /** The connected mail, or null with none. Reading only: nothing here can send, label or move. */
  mail(): Promise<{ searchThreads(q: string, max: number): Promise<GmailThreadMeta[]> } | null>;
  /** One whole message, by its thread. Null: it could not be opened. */
  letter?(thread: string): Promise<{ from: string; subject: string; text: string; at?: string } | null>;
  /** Everything said in every conversation, oldest first, the line being answered left out. `sent`: only what the AI may be sent. */
  said(): Promise<{ all: readonly ChatMessage[]; sent: readonly ChatMessage[] }>;
  /** The app's own reader of his records (chat/askRecords.ts), over the lists the AI may see. */
  answer(question: string): Promise<Read | null>;
  /** Pictures and documents of his, as they are (chat/pictures.ts), as many as this turn still has room for. */
  show?(files: readonly { name: string; mime: string; path?: string; held?: string }[]): Promise<AIBlock[]>;
  /** Today, local, YYYY-MM-DD. */
  today(): string;
}

// WHAT IT SEES (Settings B, 25 December 2026). A lookup is the AI reading, so a kind he has closed is left out of every one of these, and a
// lookup that is about nothing else says it is closed instead of coming back empty.
const shut = (...keys: SeeKey[]): void => {
  if (keys.every((k) => !mayRead(getAIReads(), k))) throw new ToolFailure("read_off", readOffMessage(keys[0]!));
};
const clip = (s: string, n: number): string => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length <= n ? one : one.slice(0, n - 1).trimEnd() + "…";
};
/** His own lines keep their line breaks: a list he typed is read as a list. */
const clipLines = (s: string, n: number): string => { const t = s.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim(); return t.length <= n ? t : t.slice(0, n - 1).trimEnd() + "…"; };

/** The most of a note or a letter one call brings back. A result is 9000 bytes at most, and its fields need room beside it. */
export const DOC_CAP = 6000;
const MAX_WINDOW_DAYS = 31;
/** Pictures and documents one call opens. */
const FILES_AT_ONCE = 4;
const FACT_CATEGORIES = new Set(["fact", "decision", "philosophy", "value"]);
const KINDS = ["task", "event", "note", "person", "project", "goal", "decision", "file", "fact", "bill", "receipt", "waiting", "expense"];
/** Conversation lines stay under this, the oldest giving way: the newest are what "a few minutes ago" means. */
const SAID_BYTES = 7600;

const usd = (cents: number) => `$${(Math.abs(cents) / 100).toFixed(2)}`;
const spentDoc = (t: TrackerTx): Doc => ({ kind: "expense", id: t.id, label: t.data.merchant || t.data.name, date: t.data.date, fields: [[t.data.amountCents < 0 ? "Came In" : "Spent", usd(t.data.amountCents)], ...(t.data.category ? [["Category", t.data.category] as [string, string]] : []), ...(wasFor(t.data) ? [["For", wasFor(t.data)!] as [string, string]] : [])] });

/** What the words find: whole first, and when no record holds them all, the ones that hold the most of them, said to be that. */
function look(words: string, docs: readonly Doc[], people: Sources["people"]): { hits: Hit[]; loose?: true; ask?: { said: string; people: { id: string; name: string }[] } } {
  const f = find(words, docs, people);
  if (f.ask || f.hits.length) return f.ask ? { hits: [], ask: f.ask } : { hits: f.hits };
  const need = askedWords(words);
  if (need.length < 2) return { hits: [] };
  const by = new Map<string, { h: Hit; n: number }>();
  for (const w of need) for (const h of find(w, docs, []).hits) { const k = `${h.kind}:${h.id}`, at = by.get(k); if (at) { at.n += 1; at.h = { ...at.h, score: at.h.score + h.score }; } else by.set(k, { h, n: 1 }); }
  const top = Math.max(0, ...[...by.values()].map((x) => x.n));
  // One word of a long question matches half of what he has. It has to hold a good part of it to be worth showing.
  if (!top || top * 2 < need.length) return { hits: [] };
  return { hits: [...by.values()].filter((x) => x.n === top).sort((a, b) => b.h.score - a.h.score).map((x) => x.h), loose: true };
}

export function makeReadTools(deps: ReadDeps): Partial<Record<ToolName, ToolImpl>> {
  const search_items: ToolImpl = async (input) => {
    const query = String(input.query), kinds = new Set<string>((input.kinds as string[] | undefined) ?? KINDS), limit = Math.min(10, typeof input.limit === "number" ? input.limit : 6);
    const money = mayRead(getAIReads(), "money");
    const [{ src: all, unread }, spent] = await Promise.all([deps.everything(), money && kinds.has("expense") ? deps.spent().catch(() => []) : []]);
    const src = sourcesForAI(all), done = new Set(src.tasks.filter((t) => t.data.done).map((t) => t.id));
    const r = look(query, [...docsOf(src), ...spent.map(spentDoc)].filter((d) => kinds.has(d.kind)), src.people);
    // Two of his people fit the name: neither one's records are shown until he says which.
    if (r.ask) {
      return { data: { query, which_person: r.ask.people.map((p) => ({ ref: `person:${p.id}`, name: p.name })), note: LOOKUP_TEXT.which_person(clip(r.ask.said, 40), r.ask.people.length) },
        refs: r.ask.people.map((p): RecordRef => ({ kind: "person", id: p.id, label: p.name })) };
    }
    // Live state is rendered, never remembered: a finished task is absent unless it was asked for, and is said to be there.
    const finished = (h: Hit) => h.kind === "task" && done.has(h.id), open = input.include_done === true ? r.hits : r.hits.filter((h) => !finished(h)), shown = open.slice(0, limit);
    // What the app knows of each (brief.ts), so a lesson comes back with its hour and its place and is not looked up a second time.
    const at = new Date(), shelf = { src, txs: spent, today: deps.today(), now: `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}` };
    const rows = shown.map((h) => { const about = briefOf(h.kind, h.id, shelf); return { ref: `${h.kind}:${h.id}`, kind: h.kind, title: clip(h.label, 120), ...(h.date ? { when: h.date } : {}), ...(about ? { about } : {}), ...(h.line ? { why: clip(h.line, 110) } : {}), ...(finished(h) ? { done: true } : {}) }; });
    return {
      data: { query, ...notShared(), ...(unread.length ? { couldNotRead: unread } : {}), ...(r.loose && rows.length ? { note: LOOKUP_TEXT.nearest_words } : {}), items: rows, total: open.length, ...(open.length > shown.length ? { more: open.length - shown.length } : {}),
        ...(open.length < r.hits.length ? { finishedTasksLeftOut: r.hits.length - open.length } : {}) },
      refs: shown.map((h): RecordRef => ({ kind: h.kind, id: h.id, label: clip(h.label, 90) })),
    };
  };

  const read_document: ToolImpl = async (input) => {
    const ref = String(input.ref), kind = ref.slice(0, ref.indexOf(":")), id = ref.slice(ref.indexOf(":") + 1);
    const body = (text: string) => ({ untrusted: true, text: fence(text.slice(0, DOC_CAP)), ...(text.length > DOC_CAP ? { truncated: true, chars: text.length } : {}) });
    const opened = async (files: Parameters<NonNullable<ReadDeps["show"]>>[0]) => { const shown = files.length ? await deps.show?.(files.slice(0, FILES_AT_ONCE)) : undefined; return shown?.length ? { shown } : {}; };
    if (kind === "message") {
      const { all, sent } = await deps.said(), m = sent.find((x) => x.id === id);
      if (!m) throw new ToolFailure("not_found", all.some((x) => x.id === id) ? "That line is not shared with the AI." : "That line is gone.");
      return { data: { ref, said_by: m.data.role === "user" ? "the person" : "HAiGEN", at: stampOf(m.data.ts), ...(m.data.pasted ? { pasted: true } : {}), ...(m.data.files?.length ? { sent_with_it: m.data.files.map((f) => f.name) } : {}), ...body(m.data.text) }, refs: [{ kind, id, label: clip(m.data.text, 60) }], ...await opened(m.data.files ?? []) };
    }
    if (kind === "thread") {
      shut("email");
      const l = await deps.letter?.(id).catch(() => null);
      if (!l) throw new ToolFailure("not_opened", "That email could not be opened. The search row is all there is of it here.");
      return { data: { ref, warning: OUTSIDE_TEXT_WARNING, from: clip(untrustedText(l.from), 80), subject: clip(untrustedText(l.subject), 160), ...(l.at ? { date: l.at.slice(0, 10) } : {}), ...body(l.text) }, refs: [{ kind, id, label: clip(l.subject, 90) }] };
    }
    const own: Partial<Record<string, SeeKey>> = { task: "tasks", event: "schedule", note: "notes", bill: "money", receipt: "money", expense: "money", file: "money" };
    if (own[kind]) shut(own[kind]!);
    const [{ src }, txs] = await Promise.all([deps.everything(), kind === "expense" ? deps.spent() : []]), now = new Date();
    const at = openRecord(kind, id, { src: sourcesForAI(src), txs, today: deps.today(), now: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` });
    if (!at) throw new ToolFailure("not_found", "That record is gone, or is not shared with the AI.");
    return { data: { ref, kind, title: at.title, ...at.fields, ...(at.text ? body(at.text) : {}) }, refs: at.refs, ...await opened(at.files ?? []) };
  };

  const get_schedule: ToolImpl = async (input) => {
    const from = String(input.from), to = String(input.to), span = daysBetween(from, to);
    if (!Number.isFinite(span) || span < 0) throw new ToolFailure("bad_window", "The end date is before the start date.");
    if (span + 1 > MAX_WINDOW_DAYS) throw new ToolFailure("bad_window", `Ask for at most ${MAX_WINDOW_DAYS} days at a time.`);
    shut("schedule", "tasks");
    const [allEvents, allTasks] = await Promise.all([deps.events(), deps.tasks()]);
    const { events, tasks } = forAI({ events: allEvents, tasks: allTasks });
    const evs: { ref: string; title: string; date: string; start?: string; end?: string; all_day?: true; place?: string; repeats?: string }[] = [];
    for (let i = 0; i <= span && evs.length < 40; i++) {
      for (const e of eventsForDate(events, addDays(from, i))) {
        const rep = repeatsOf(e.data);
        evs.push({ ref: `event:${e.id}`, title: clip(e.data.title, 90), date: e.data.date, ...(isAllDay(e.data) ? { all_day: true as const } : { start: e.data.start, ...(e.data.end ? { end: e.data.end } : {}) }), ...(e.data.location ? { place: clip(e.data.location, 60) } : {}), ...(rep ? { repeats: rep } : {}) });
      }
    }
    const row = (t: TaskItem) => ({ ref: `task:${t.id}`, title: clip(t.data.text, 90), due: t.data.due!, ...(t.data.priority === "high" ? { priority: "high" } : {}) });
    const open = tasks.filter((t) => !t.data.done && t.data.due && !t.data.reminder), due = open.filter((t) => t.data.due! >= from && t.data.due! <= to).sort((a, b) => a.data.due!.localeCompare(b.data.due!)).slice(0, 30).map(row);
    // "Late" is only meaningful when the window reaches today: it is what was due before today and is still open.
    const today = deps.today(), late = from <= today && today <= to ? open.filter((t) => t.data.due! < today).sort((a, b) => a.data.due!.localeCompare(b.data.due!)).slice(0, 15).map(row) : [];
    const days = Array.from({ length: span + 1 }, (_, i) => addDays(from, i)), reminders = tasks.filter((t) => { const r = t.data.reminder; return r && !r.paused && scheduleKindOf(r) === "timed" && days.some((d) => runsOn(r, d)); }).slice(0, 25)
      .map((t) => { const r = t.data.reminder!, on = days.filter((d) => runsOn(r, d)); return { ref: `task:${t.id}`, title: clip(t.data.text, 90), time: r.time, ...(on.length === 1 || repeatRuleOf(r).kind === "once" ? { date: on[0] } : { repeats: describeRepeat(repeatRuleOf(r)).toLowerCase() }) }; });
    const label = (kind: string) => (x: { ref: string; title: string }): RecordRef => ({ kind, id: x.ref.slice(x.ref.indexOf(":") + 1), label: x.title });
    return { data: { from, to, today, ...notShared(), events: evs, tasksDue: due, ...(late.length ? { late } : {}), ...(reminders.length ? { reminders } : {}) }, refs: [...evs.map(label("event")), ...[...due, ...late, ...reminders].map(label("task"))] };
  };

  const search_email: ToolImpl = async (input) => {
    shut("email");
    const api = await deps.mail();
    if (!api) throw new ToolFailure("no_mail", "No mail account is connected, so there is nothing to search.");
    const limit = Math.min(6, typeof input.limit === "number" ? input.limit : 4), metas = await api.searchThreads(String(input.query), limit);
    const rows = metas.map(mapThread).filter((t): t is NonNullable<ReturnType<typeof mapThread>> => !!t).slice(0, limit);
    const items = rows.map((t) => ({
      ref: `thread:${t.id}`,
      from: clip(untrustedText(t.from), 60),
      subject: clip(untrustedText(t.subject), 100),
      snippet: clip(untrustedText(t.snippet), 140),
      date: t.dateMs ? todayISO(new Date(t.dateMs)) : undefined,
      unread: t.unread,
      messages: t.count,
    }));
    return { data: { untrusted: true, warning: OUTSIDE_TEXT_WARNING, items }, refs: rows.map((t): RecordRef => ({ kind: "thread", id: t.id, label: clip(t.subject, 90) })) };
  };

  const recall_facts: ToolImpl = async (input) => {
    const query = String(input.query), limit = Math.min(8, typeof input.limit === "number" ? input.limit : 5), { src: all } = await deps.everything(), src = sourcesForAI(all);
    // What he told it about his world, what he told it about himself, and what he has ruled. Said by him, so it is labelled so (law 4).
    const told = ((src.facts ?? []) as readonly BrainMemoryRow[]).filter((r) => FACT_CATEGORIES.has(r.data.category) && r.data.status !== "archived" && r.data.status !== "reversed" && !r.data.supersededBy)
      .map((r) => ({ id: r.id, kind: r.data.category as string, text: r.data.text, why: r.data.why, filed: r.data.date ?? r.created_at?.slice(0, 10) }));
    // What the app noticed by itself is not his word, and is not here.
    const own = (src.strands ?? []).filter((x) => { const d = x.data as { source?: string; derivation?: string }; return d.source !== "watched" && !d.derivation; }).map((x) => { const d = x.data as { text: string; strength?: string; lastConfirmed?: string }; return { id: x.id, kind: d.strength === "rule" ? "rule" : "about them", text: d.text, why: undefined, filed: d.lastConfirmed?.slice(0, 10) }; });
    const rows = [...told, ...own].map((r) => ({ r, score: overlapScore(query, `${r.text} ${r.why ?? ""}`) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
    return {
      data: { query, items: rows.map(({ r }) => ({ ref: `fact:${r.id}`, kind: r.kind, text: clip(r.text, 300), ...(r.why ? { why: clip(r.why, 200) } : {}), ...(r.filed ? { filed: r.filed } : {}), label: "STATED" })), total: told.length + own.length },
      refs: rows.map(({ r }): RecordRef => ({ kind: "fact", id: r.id, label: clip(r.text, 90) })),
    };
  };

  const openRefs = (m: ChatMessage) => closedKinds().length === 0 || (!!m.data.provenance?.refs?.length && refsOpen(m.data.provenance.refs));
  const get_activity: ToolImpl = async (input, ctx) => {
    const days = typeof input.days === "number" ? input.days : 3, since = ctx.now.getTime() - days * 86_400_000, { all } = await deps.said();
    const rows = all.filter((m) => Date.parse(m.data.ts) >= since && didThings(m) && openRefs(m)).reverse(), shown = rows.slice(0, 20);
    return {
      data: { days, ...notShared(), items: shown.map((m) => { const a = askOf(m); return { ref: `message:${m.id}`, at: stampOf(m.data.ts), text: clip(m.data.text, 160), ...(a?.state === "undone" ? { taken_back: true } : { can_undo: a?.state === "done" && !!a.undo }) }; }), total: rows.length },
      refs: shown.map((m): RecordRef => ({ kind: "message", id: m.id, label: clip(m.data.text, 60) })),
    };
  };

  const check_records: ToolImpl = async (input) => {
    const question = String(input.question), r = await deps.answer(question);
    // A list is drawn as rows, and what each row says (its day, who said what about it) is on the row and not in the words above them.
    const row = (y: { label: string; when?: string; sub?: string }) => [y.label, y.when, y.sub].filter(Boolean).join(" · ");
    const listed = (x: Extract<Read, { kind: "answer" }>) => (x.card ? x.card.rows : (x.refs ?? []).filter((y) => y.when || y.sub)).map(row);
    const of = (x: Extract<Read, { kind: "answer" }>) => ({ lines: [...x.text.split("\n").filter(Boolean), ...listed(x)].slice(0, 40), refs: (x.refs ?? []).filter((y) => y.id && y.kind !== "door").slice(0, 25) });
    const say = (x: Extract<Read, { kind: "answer" }>, sure: boolean) => { const a = of(x); return { data: { question, ...notShared(), answer: a.lines, ...(sure ? {} : { note: LOOKUP_TEXT.nearest_answer }), ...(a.refs.length ? { records: a.refs.map((y) => ({ ref: `${y.kind}:${y.id}`, title: clip(y.label, 90) })) } : {}) }, refs: a.refs.map((y): RecordRef => ({ kind: y.kind, id: y.id, label: clip(y.label, 90) })) }; };
    if (r?.kind === "answer" && !r.talk) return say(r, true);
    if (r?.kind === "unsure" && r.otherwise?.kind === "answer") return say(r.otherwise, false);
    if (r?.kind === "choose") return { data: { question, ...notShared(), which: r.options.map((o) => o.label), note: LOOKUP_TEXT.which_one } };
    if (r?.kind === "unread") throw new ToolFailure("could_not_read", "Those records could not be read just now. Say that, and never that there are none.");
    return { data: { question, ...notShared(), answer: null, note: LOOKUP_TEXT.no_answer } };
  };

  // ---- WHAT WAS SAID ----

  const speaker = (m: ChatMessage) => (m.data.role === "user" ? "me" : m.data.provenance?.kind === "team" ? m.data.provenance.who ?? "team" : "haigen");
  const line = (m: ChatMessage, n: number) => ({ ref: `message:${m.id}`, at: stampOf(m.data.ts), who: speaker(m), text: clipLines(untrustedText(m.data.text), n), ...(m.data.pasted ? { pasted: true } : {}) });
  /** The newest that fit, in the order they were said. */
  const fit = <T,>(rows: readonly T[]): { rows: T[]; cut: number } => { const out: T[] = []; let n = 0; for (const r of [...rows].reverse()) { n += utf8Bytes(JSON.stringify(r)) + 1; if (n > SAID_BYTES && out.length) break; out.unshift(r); } return { rows: out, cut: rows.length - out.length }; };
  const refsFor = (rows: readonly { ref: string; text: string }[]): RecordRef[] => rows.map((r) => ({ kind: "message", id: r.ref.slice(8), label: clip(r.text, 60) }));

  const search_conversation: ToolImpl = async (input) => {
    const { sent } = await deps.said(), r = saidWith(sent, String(input.words), { ...(input.from ? { from: String(input.from) } : {}), ...(input.to ? { to: String(input.to) } : {}), who: (input.who as "me" | "haigen" | "any" | undefined) ?? "any", limit: typeof input.limit === "number" ? input.limit : 8 });
    const f = fit(r.hits.map((m) => line(m, 700)));
    return { data: { words: input.words, ...(!sent.length ? { note: LOOKUP_TEXT.nothing_before } : r.loose ? { note: LOOKUP_TEXT.nearest_lines } : {}), items: f.rows, total: r.total, linesSearched: sent.length }, refs: refsFor(f.rows) };
  };

  const read_conversation: ToolImpl = async (input, ctx) => {
    const { all, sent } = await deps.said(), around = input.around ? String(input.around).slice(8) : undefined, minutes = typeof input.minutes === "number" ? input.minutes : undefined;
    if (around && !sent.some((m) => m.id === around)) throw new ToolFailure("not_found", "That line is gone, or is not shared with the AI.");
    const day = !around && !minutes && !input.from && !input.to ? deps.today() : undefined, r = linesOf(sent, { ...(around ? { around } : {}), ...(minutes ? { since: ctx.now.getTime() - minutes * 60_000 } : {}), ...(input.from ?? day ? { from: String(input.from ?? day) } : {}), ...(input.to ? { to: String(input.to) } : {}), limit: typeof input.limit === "number" ? input.limit : 40 });
    // What became of each thing he said, read from the whole of it: a receipt for something closed to the AI is still a thing that was done.
    const fates = new Map(turnsOf(all).map((t) => [t.his.id, { f: fateOf(t), open: t.after.every((m) => sent.includes(m)) }]));
    const f = fit(r.lines.map((m) => {
      const x = m.data.role === "user" ? fates.get(m.id) : undefined, words = (l: string[]) => (x!.open ? l.slice(0, 8).map((t) => clip(t, 110)) : [`Not shared with the AI: ${l.length}`]);
      return { ...line(m, m.data.role === "user" ? 700 : 320), ...(x?.f.made.length ? { made: words(x.f.made) } : {}), ...(x?.f.waiting.length ? { waiting: words(x.f.waiting) } : {}), ...(x?.f.not.length ? { not_done: words(x.f.not) } : {}) };
    }));
    return { data: { lines: f.rows, ...(r.more + f.cut ? { earlier: r.more + f.cut } : {}) }, refs: refsFor(f.rows) };
  };

  return { search_items, read_document, get_schedule, search_email, recall_facts, get_activity, check_records, search_conversation, read_conversation };
}
