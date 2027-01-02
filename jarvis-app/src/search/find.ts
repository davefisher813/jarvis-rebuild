// ONE PLACE TO FIND ANYTHING (10/10 item 17, 24 December 2026). Astra: "Use one search across authorized messages, people, plans, files,
// history and receipts. Link records by stable identity. Return the useful answer plus the exact supporting line, date and source. Ask
// before joining ambiguous identities ... zero cross-client results ... Show unknown or incomplete coverage on missing evidence."
//
// Every kind of record is flattened to one shape (a name, its typed fields, a day, the people it is linked to by id) and ranked by one
// scorer, so the best match leads whatever it is. A query that names a contact is about that contact: a record linked by id to somebody
// else is never returned for it, however well its words fit, and two contacts fitting the name are asked about before either one's
// records are shown. Each hit carries the exact line that matched, with the field it came from, and its day. Private areas never get
// here: the caller builds the records through `withoutPrivate`. Pure: no reads, no clock, no AI.
import { kindOf as trashKind, nameOf as trashName } from "../data/trashLabels";
import type { SearchInput } from "./search";
import { nearWord, noteBlockText } from "./search";
import type { NoteData } from "../notes/types";
import { isPaid } from "../money/ledger/status";
import type { BillData } from "../money/ledger/types";
import { emailsOf } from "../people/contactMethods";
import { linksOf } from "../decisions/types";
import { effectiveDay } from "../decisions/scope";
import { readSpan } from "../chat/askSpan";
import { addDays } from "../schedule/calendar";
import { amountsHidden, HIDDEN_AMOUNT } from "../money/amountView";

export interface Doc {
  kind: string; id: string; label: string;
  /** What was typed into it besides its name: the field's name, then the words. */
  fields: [string, string][];
  date?: string; area?: string;
  /** The contacts it is linked to BY ID. Absent: linked to nobody. */
  people?: string[];
  /** Already matched where it lives (mail, searched on the server): it is a hit even when the words here do not show why. */
  matched?: boolean;
  /** A spelling fallback in saved mail must not outrank a literal result from another list. */
  nearOnly?: boolean;
  /** When it was added and when it last changed, in milliseconds, where the record says. */
  made?: number; changed?: number;
  /** Finished (a ticked task, an achieved goal, a closed project) or in the Trash, and the day that happened. A deleted one is only
   *  ever found by asking for what was deleted. */
  state?: "done" | "deleted"; on?: string;
  /** A task that is a reminder: its own kind on the menu's chips. */
  reminder?: true;
}
export interface Hit { kind: string; id: string; label: string; area?: string; line?: string; date?: string; score: number;
  /** The day that answers a time or a state asked for: the day it was finished, deleted, added or changed. */
  on?: string; state?: "done" | "deleted"; reminder?: true }
export interface Found {
  hits: Hit[];
  /** What was read as a time or a state rather than as words ("Done Last Week"), and how many of the hits, from the first, it found.
   *  The hits after those hold the same words as plain words: a task named "Get It Done" is never hidden by the reading. */
  read?: { label: string; n: number };
  /** The contact the query is about, when it names exactly one. */
  who?: { id: string; name: string };
  /** A name two or more contacts fit, with more asked than the name: nothing is joined until he says which. */
  ask?: { said: string; people: { id: string; name: string }[] };
}

interface WaitingLike { id: string; data: { title: string; waitingFor?: string; counterpartyDisplay?: string; said?: string; contactId?: string; followUpOn?: string; dueOn?: string; startedAt: string; status: string } }
interface BillLike { id: string; data: Pick<BillData, "vendor" | "amountCents" | "dueDate" | "notes" | "paidAt" | "paidEvidence" | "paidNeedsReconfirm" | "autopay"> & { currency?: string } }
interface ReceiptLike { id: string; data: { vendor: string; amountCents: number; transactionDate: string; currency?: string; category?: string } }
interface MailLike { id?: string; account_id?: string; thread_id: string; subject: string; from_name: string; from_address: string; snippet: string; internal_date: string }
interface SaidLike { id: string; data: { role: string; text: string; ts: string } }
/** Something he told it that is about neither him nor one of his records ("the gate code is 4471"). */
interface FactLike { id: string; data: { text: string; category?: string; status?: string; supersededBy?: string } }
/** A copy kept in the Trash (data/trash.ts): the record as it was, and when it was deleted. */
export interface TrashLike { id: string; entityType: string; data: Record<string, unknown>; deletedAt: string }
export interface Sources extends SearchInput { facts?: readonly FactLike[]; waiting?: readonly WaitingLike[]; bills?: readonly BillLike[]; receipts?: readonly ReceiptLike[]; mail?: readonly MailLike[]; mailNear?: boolean; mailByMessage?: boolean; said?: readonly SaidLike[];
  /** Given only by a search that asked for what was deleted. The caller has taken private areas out of it too. */
  trash?: readonly TrashLike[] }

const money = (cents: number, currency?: string): string => currency && currency !== "USD" ? currency + " " + (cents / 100).toFixed(2) : `$${(cents / 100).toFixed(2)}`;
const day = (s: string | undefined | null): string | undefined => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : undefined);
// Only real words: a record saved by an older build can hold something else under a field's name.
const some = (pairs: [string, unknown][]): [string, string][] => pairs.filter((p): p is [string, string] => typeof p[1] === "string" && !!p[1].trim());
const ids = (...x: (string | undefined | null)[]): string[] | undefined => { const l = x.filter((v): v is string => !!v); return l.length ? l : undefined; };
const opt = <K extends string, V>(k: K, v: V | undefined): { [P in K]?: V } => (v === undefined ? {} : { [k]: v } as { [P in K]?: V });
const pad = (n: number): string => String(n).padStart(2, "0");
/** A moment as his own day. A store that counts instead of keeping time (a test's) says nothing. */
export const dayOfMs = (ms: number | undefined): string | undefined => { if (!ms || ms < 1e11) return undefined; const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** A mail timestamp is an instant. Its UTC date can be tomorrow while it is still today here. */
export const messageDay = (iso: string) => iso.length === 10 ? day(iso) : dayOfMs(Date.parse(iso));

/** When a record was added and last changed, as the store says (jarvis-core `Item`: `createdAt`, and `serverTime`, the row's last write). */
const times = (x: object): { made?: number; changed?: number } => {
  const r = x as { createdAt?: unknown; serverTime?: unknown }, real = (v: unknown): number | undefined => (typeof v === "number" && v > 1e11 ? v : undefined);
  return { ...opt("made", real(r.createdAt)), ...opt("changed", real(r.serverTime)) };
};
/** Every record as one shape. The caller has already taken private areas out. */
export function docsOf(s: Sources): Doc[] {
  const byMail = new Map<string, string>();
  for (const p of s.people) for (const m of emailsOf(p.data)) byMail.set(m.value.trim().toLowerCase(), p.id);
  const docs: Doc[] = [];
  for (const t of s.tasks) {
    const at = times(t);
    docs.push({ kind: "task", id: t.id, label: t.data.text, fields: some([["Notes", t.data.notes], ...(t.data.steps ?? []).map((x): [string, string] => ["Checklist", x.text])]),
      ...opt("date", day(t.data.due)), ...opt("area", t.data.category || undefined), ...opt("people", ids(t.data.personId)), ...at, ...(t.data.reminder ? { reminder: true as const } : {}),
      // Ticked: the day it says it was finished, or the day of its last write, which for a finished task is the tick.
      ...(t.data.done === true ? { state: "done" as const, ...opt("on", day(t.data.lastDone) ?? day((t.data as { completedAt?: string }).completedAt) ?? dayOfMs(at.changed)) } : {}) });
  }
  for (const e of s.events) docs.push({ kind: "event", id: e.id, label: e.data.title, fields: some([["Location", e.data.location], ["Notes", (e.data as { notes?: string }).notes]]),
    ...opt("date", day(e.data.date)), ...opt("area", e.data.category || undefined), ...opt("people", ids((e.data as { personId?: string }).personId)), ...times(e) });
  for (const n of s.notes) {
    const d = n.data as unknown as NoteData;
    docs.push({ kind: "note", id: n.id, label: d.title || "Untitled", fields: noteBlockText(d).split(" ␟ ").filter((x) => x.trim()).map((x): [string, string] => ["Note", x]),
      ...opt("date", day((d as { updatedAt?: string }).updatedAt)), ...opt("area", d.category || undefined), ...opt("people", ids(...(d.connections ?? []).filter((c) => c.kind === "person").map((c) => c.targetId))), ...times(n) });
  }
  for (const p of s.people) docs.push({ kind: "person", id: p.id, label: p.data.name, people: [p.id], ...opt("area", p.data.categoryIds?.[0]), ...times(p),
    fields: some([...(p.data.aliases ?? []).map((a): [string, string] => ["Also Called", a]), ["Phone", p.data.phone], ["Email", p.data.email], ["Relationship", p.data.relationship], ["Notes", p.data.notes]]) });
  for (const p of s.projects) { const at = times(p); docs.push({ kind: "project", id: p.id, label: p.data.title, fields: [], ...opt("area", p.data.category || undefined), ...at,
    ...(p.data.status === "done" ? { state: "done" as const, ...opt("on", day(p.data.closedOn) ?? dayOfMs(at.changed)) } : {}) }); }
  for (const g of s.goals) { const at = times(g); docs.push({ kind: "goal", id: g.id, label: g.data.title, fields: [], ...opt("area", g.data.tags?.[0]), ...at,
    ...(g.data.state === "achieved" ? { state: "done" as const, ...opt("on", day(g.data.achievedOn) ?? dayOfMs(at.changed)) } : {}) }); }
  for (const c of s.categories) docs.push({ kind: "category", id: c.id, label: c.data.name, fields: [], area: c.id });
  for (const a of s.accounts) docs.push({ kind: "account", id: a.id, label: a.data.name, fields: [] });
  for (const d of s.decisions ?? []) docs.push({ kind: "decision", id: d.id, label: d.data.decision, fields: some([["Why", d.data.why], ...(d.data.ruledOut ?? []).map((x): [string, string] => ["Ruled Out", x])]),
    date: effectiveDay(d.data), ...opt("area", linksOf(d.data).find((l) => l.type === "org")?.id), ...opt("people", ids(...linksOf(d.data).filter((l) => l.type === "person").map((l) => l.id))), ...times(d) });
  for (const f of s.files ?? []) if (f.data.path !== "") docs.push({ kind: "file", id: f.id, label: f.data.name, fields: [], ...opt("date", day(f.data.addedAt)), ...times(f) });
  for (const x of s.strands ?? []) docs.push({ kind: "fact", id: x.id, label: x.data.text, fields: [], ...opt("date", day((x.data as { lastConfirmed?: string; createdAt?: string }).lastConfirmed ?? (x.data as { createdAt?: string }).createdAt)) });
  for (const x of s.facts ?? []) if (x.data.category === "fact" && !x.data.supersededBy && x.data.status !== "archived") docs.push({ kind: "fact", id: x.id, label: x.data.text, fields: [], ...opt("date", day((x.data as { date?: string }).date)) });
  for (const w of s.waiting ?? []) docs.push({ kind: "waiting", id: w.id, label: w.data.title, fields: some([["Waiting For", w.data.waitingFor], ["From", w.data.counterpartyDisplay], ["What You Said", w.data.said]]),
    ...opt("date", day(w.data.followUpOn ?? w.data.dueOn ?? w.data.startedAt)), ...opt("people", ids(w.data.contactId)), ...times(w) });
  for (const b of s.bills ?? []) {
    const d = b.data, paid = isPaid(d);
    const amount = money(d.amountCents, d.currency);
    docs.push({ kind: "bill", id: b.id, label: d.vendor, fields: some([
      ["Amount", amount], ["Notes", d.notes], ["Due", d.dueDate], ["Payment", d.autopay ? "Autopay" : undefined],
      ["Status", paid ? "Paid" : d.paidNeedsReconfirm ? "Needs Confirmation" : "Unpaid"],
    ]), ...opt("date", day(d.dueDate)), ...times(b), ...(paid ? { state: "done" as const, ...opt("on", day(d.paidAt)) } : {}) });
  }
  for (const r of s.receipts ?? []) docs.push({ kind: "receipt", id: r.id, label: r.data.vendor, fields: some([["Amount", money(r.data.amountCents, r.data.currency)], ["Category", r.data.category]]), ...opt("date", day(r.data.transactionDate)), ...times(r) });
  const threads = new Set<string>();
  for (const m of s.mail ?? []) {
    // Thread ids are scoped to a mailbox. The saved-mail screen opens a message by its row id.
    const key = JSON.stringify([m.account_id, m.thread_id || m.id]);
    if (threads.has(key)) continue;
    threads.add(key);
    docs.push({ kind: "thread", id: s.mailByMessage && m.id ? m.id : m.thread_id, label: m.subject || "No Subject", matched: true,
      ...(s.mailNear ? { nearOnly: true } : {}), fields: some([["From", m.from_name || m.from_address], ["Address", m.from_name && m.from_address], ["Email", m.snippet]]),
      ...opt("date", messageDay(m.internal_date)), ...opt("people", ids(byMail.get(m.from_address.trim().toLowerCase()))) });
  }
  for (const m of s.said ?? []) if (m.data.role === "user" && m.data.text.trim()) docs.push({ kind: "said", id: m.id, label: m.data.text.trim().split("\n")[0]!.slice(0, 90), fields: m.data.text.length > 90 || m.data.text.includes("\n") ? [["You Said", m.data.text]] : [], ...opt("date", day(m.data.ts)) });
  // What is in the Trash, each under the name it had. They are found only by a search that asks for what was deleted (`find`).
  for (const x of s.trash ?? []) {
    const { kind } = trashKind(x);
    const label = trashName(x);
    const fields: [string, string][] = kind === "note" && Array.isArray(x.data.blocks)
      ? some([["Note", noteBlockText(x.data as unknown as NoteData)]]) : [];
    docs.push({ kind, id: x.id, label, fields, state: "deleted", ...(kind === "task" && x.data.reminder ? { reminder: true as const } : {}),
      ...opt("on", dayOfMs(Date.parse(x.deletedAt))), ...opt("area", typeof x.data.category === "string" && x.data.category ? x.data.category : undefined) });
  }
  return docs;
}

const SMALL = new Set(["a", "an", "the", "my", "of", "on", "to", "for", "in", "at", "and", "or", "with", "about", "from", "is", "was", "did", "i", "me", "that", "this", "s"]);
const WORD = /[^\p{L}\p{N}@.$]+/u;
const stem = (w: string): string => (w.length > 3 && w.endsWith("ies") ? w.slice(0, -3) + "y" : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const wordsOf = (s: string): string[] => s.toLowerCase().replace(/[’']/g, "").split(WORD).map((w) => w.replace(/^[.]+|[.]+$/g, "")).filter(Boolean);
/** What is asked, as words: small words dropped unless that leaves nothing. */
export function askedWords(query: string): string[] {
  const all = wordsOf(query);
  const kept = all.filter((w) => !SMALL.has(w));
  return [...new Set((kept.length ? kept : all).map(stem))];
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const dateWords = (d: string | undefined): string[] => (d ? [MONTHS[Number(d.slice(5, 7)) - 1] ?? "", d.slice(0, 4)] : []).filter(Boolean);

/** How a word asked sits in a set of words: 2 the word itself, 1 the start of one (or one slip apart, when `near`), 0 not there. */
function sits(w: string, words: readonly string[], near: boolean): number {
  let best = 0;
  for (const x of words) {
    const s = stem(x);
    if (s === w || x === w) return 2;
    if (best === 0 && ((w.length >= 2 && x.startsWith(w)) || (near && w.length >= 4 && nearWord(w, x)))) best = 1;
  }
  return best;
}

interface PersonLike { id: string; data: { name: string; aliases?: string[] } }
/** The contacts the words name. A whole name or alias, said as written, is that contact alone; short of that, every contact one of
 *  whose names (first, last, or an alias) is a word asked. `used` are the words that were the name. */
export function namedIn(query: string, people: readonly PersonLike[]): { people: PersonLike[]; used: string[]; said: string } {
  const queryWords = wordsOf(query);
  const q = " " + queryWords.join(" ") + " ";
  const whole: { p: PersonLike; n: string }[] = [];
  for (const p of people) for (const n of [p.data.name, ...(p.data.aliases ?? [])]) {
    const parts = wordsOf(n), w = parts.join(" ");
    // Every part must be an exact word. Never infer a contact link from a spelling correction.
    const reordered = parts.length > 1 && new Set(parts).size === parts.length && parts.every((part) => queryWords.includes(part));
    if (w && (q.includes(" " + w + " ") || reordered)) whole.push({ p, n: w });
  }
  if (whole.length > 0) {
    // The longest name said wins: "Kim Lee" is not also every other Kim.
    const top = Math.max(...whole.map((x) => x.n.split(" ").length));
    const best = whole.filter((x) => x.n.split(" ").length === top);
    const multi = top > 1;
    const chosen = [...new Map(best.map((x) => [x.p.id, x.p])).values()];
    // A one-word whole name ("Mom", or a contact saved as just "Kim") still has to be told from others who share the word.
    const sharing = multi ? chosen : [...new Map(people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((n) => wordsOf(n).includes(best[0]!.n))).map((p) => [p.id, p])).values()];
    return { people: sharing, used: best[0]!.n.split(" ").map(stem), said: best[0]!.n };
  }
  const asked = wordsOf(query).filter((w) => !SMALL.has(w));
  for (const w of asked) {
    const fit = people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((n) => wordsOf(n).includes(w)));
    if (fit.length > 0) return { people: fit, used: [stem(w)], said: w };
  }
  return { people: [], used: [], said: "" };
}

const KIND_ORDER = ["person", "task", "event", "waiting", "note", "decision", "project", "goal", "thread", "bill", "receipt", "file", "fact", "account", "category", "said"];
const snippet = (s: string): string => { const one = s.replace(/\s+/g, " ").trim(); if (one.length <= 72) return one; const cut = one.slice(0, 72), sp = cut.lastIndexOf(" "); return (sp > 36 ? cut.slice(0, sp) : cut) + "..."; };

function score(doc: Doc, words: readonly string[], phrase: string, near: boolean, plainText = false): { score: number; line?: string } | null {
  if (doc.nearOnly && !near) return null;
  const label = wordsOf(doc.label);
  const fields = doc.fields.map(([name, text]) => ({ name, text, words: wordsOf(text) }));
  const dates = plainText ? [] : dateWords(doc.date);
  let total = 0, inLabel = 0, real = 0;
  const per = fields.map(() => 0);
  for (const w of words) {
    if ((w === "bill" && doc.kind === "bill") || ((w === "mail" || w === "email") && doc.kind === "thread")) {
      total++; real++; continue;
    }
    const l = sits(w, label, near);
    let f = 0;
    fields.forEach((x, i) => {
      // Match the value with or without the currency sign. A partial or similar amount is never evidence.
      const amount = x.name === "Amount" && /^[$]?\d+(?:[.]\d{1,2})?$/.test(w);
      const v = amount ? (Number(w.replace(/^[$]/, "")) === Number(x.text.replace(/^(?:[$]|[A-Z]{3} )/, "")) ? 2 : 0)
        : sits(w, x.words, near && x.name !== "Address");
      if (v) per[i]! += v;
      f = Math.max(f, v);
    });
    const d = sits(w, dates, false);
    // A word that is the NAME of a field it has ("dentist phone" finds the dentist and shows the phone). It counts only beside a real match.
    const n = !l && !f && !d ? fields.findIndex((x) => sits(w, wordsOf(x.name), false) === 2) : -1;
    if (!l && !f && !d && n < 0) { if (plainText || !doc.matched) return null; continue; }
    if (l) { inLabel++; total += l === 2 ? 6 : 4; real++; } else if (f) { total += f === 2 ? 3 : 2; real++; } else if (d) { total += 1; real++; } else { total += 1; per[n]! += 3; }
  }
  if (real === 0 && !doc.matched) return null;
  if (words.length > 0 && inLabel === words.length) total += 5;
  if (phrase.includes(" ")) { if (doc.label.toLowerCase().includes(phrase)) total += 6; else if (fields.some((x) => x.text.toLowerCase().includes(phrase))) total += 3; }
  if (wordsOf(doc.label).join(" ") === words.join(" ")) total += 4;
  if (doc.matched && total === 0) total = 1;
  // The line that says why: the field holding most of what was asked, when the name alone did not hold it all.
  let line: string | undefined;
  if (inLabel < words.length || doc.matched) {
    const best = per.indexOf(Math.max(0, ...per));
    const at = per[best]! > 0 ? best : doc.matched ? fields.findIndex((x) => x.name === "Email") : -1;
    // fine:88 (28 December 2026): an amount is still FOUND by its number while amounts are hidden; the line that says why does not say it back.
    if (at >= 0) line = `${fields[at]!.name}: ${fields[at]!.name === "Amount" && amountsHidden() ? HIDDEN_AMOUNT : snippet(fields[at]!.text)}`;
  }
  return { score: total, ...(line ? { line } : {}) };
}

/** Is a record about this contact? Linked by id: yes. Linked by id to others only: never. Linked to nobody: only when it says the name. */
function isOf(doc: Doc, person: PersonLike, used: readonly string[]): boolean {
  if (doc.people?.length) return doc.people.includes(person.id);
  const text = wordsOf(doc.label + " " + doc.fields.map((f) => f[1]).join(" ")).map(stem);
  return used.every((w) => text.includes(w));
}

// ---- A TIME OR A STATE SAID AS PART OF WHAT IS LOOKED FOR (Dave, 28 December 2026: "Everything should be EASY for users."; the walk's step 19:
// "last week" and "done" found nothing). "Invoice last week" is the invoice things added, changed or dated last week; "done" alone is what
// he finished, newest first; "deleted" alone is what is in the Trash. The days are worked out by the reader that answers his questions
// about a day (chat/askSpan.ts), so a search and an answer can never mean two different weeks. It is read only when the caller says what
// day it is: the finder holds no clock.

export interface Asked {
  /** What is left to look for as words. */
  words: string;
  state?: "done" | "deleted";
  kind?: string;
  /** The days asked about. A month said with no year is the last one gone by and the next one coming: a search looks both ways. */
  spans?: { from: string; to: string }[];
  /** What was read, as he would say it: "Done Last Week". */
  label?: string;
}
const KINDS: Record<string, string> = {
  task: "task", reminder: "reminder", event: "event", note: "note", goal: "goal", project: "project",
  email: "thread", bill: "bill", receipt: "receipt", file: "file", person: "person", people: "person",
  contact: "person", area: "category", decision: "decision", account: "account", subscription: "subscription", message: "said",
};
const DONE = /\b(?:done|finished|completed)\b/, DELETED = /\bdeleted\b/;
const TIME = new RegExp(`\\b(?:(?:in|from|during)\\s+)?(?:last week|this week|last month|this month|yesterday|today)\\b|\\b(?:in|during|from|last|this)\\s+(?:${MONTHS.join("|")})\\b(?:\\s+20\\d{2}\\b|(?!\\s+(?:the\\s+)?\\d))`);
const MONTH = new RegExp(`\\b(${MONTHS.join("|")})\\b(?:\\s+20\\d{2}\\b|(?!\\s+(?:the\\s+)?\\d))`);
// A name can also be a month. Without the address book keep it literal. A year or an
// explicit date phrase is unambiguous. The plain-word results still follow a date reading.
function bareMonth(q: string, people?: readonly PersonLike[]): RegExpExecArray | null {
  const m = MONTH.exec(q);
  if (!m || !people) return null;
  if (/\d/.test(m[0])) return m;
  if (namedIn(m[1]!, people).people.length) return null;
  return m;
}

/** The time and the state in a search, and the words left. `today` is his own day, YYYY-MM-DD. */
export function readAsk(query: string, today: string, people?: readonly PersonLike[]): Asked {
  let q = " " + query.trim().toLowerCase().replace(/\s+/g, " ") + " ";
  let state: Asked["state"], spans: Asked["spans"], when = "";
  const cut = (m: RegExpExecArray) => { q = q.slice(0, m.index) + " " + q.slice(m.index + m[0].length); };
  const explicit = TIME.exec(q), t = explicit ?? bareMonth(q, people);
  if (t) {
    const period = explicit ? t[0] : "in " + t[0];
    const back = readSpan(period, today, { past: true });
    if (back) {
      cut(t);
      when = back.label;
      // This week is the whole of it, the days still to come included: a search is not only about what has been.
      if (/\bthis week\b/.test(t[0])) spans = [{ from: back.from, to: addDays(back.from, 6) }];
      else {
        const ahead = /\d{4}|last|week|month|yesterday|today/.test(t[0]) ? null : readSpan(period, today);
        spans = [{ from: back.from, to: back.to }, ...(ahead && ahead.from !== back.from ? [{ from: ahead.from, to: ahead.to }] : [])];
        if (ahead && ahead.from !== back.from) when = back.label.replace(/ 20\d{2}$/, "");
      }
    }
  }
  const gone = DELETED.exec(q);
  if (gone) { cut(gone); state = "deleted"; }
  else { const d = DONE.exec(q); if (d) { cut(d); state = "done"; } }
  const words = q.replace(/\s+/g, " ").trim();
  if (!state && !spans) return { words };
  const label = [state === "done" ? "Done" : state === "deleted" ? (when ? "Deleted" : "In the Trash") : "", when].filter(Boolean).join(" ");
  return { words, ...(state ? { state } : {}), ...(spans ? { spans } : {}), label };
}

/** Apply the kind only to the date/state reading. "Get It Done" still matches as plain words. */
export function searchAsk(query: string, today: string, people: readonly PersonLike[]): Asked {
  const ask = readAsk(query, today, people);
  if (!ask.label) return ask;
  const noun = /^([a-z]+)\b/.exec(ask.words)?.[1] ?? "";
  const key = noun.replace(/s$/, "");
  const kind = Object.hasOwn(KINDS, key) ? KINDS[key] : undefined;
  return kind ? { ...ask, kind, words: ask.words.slice(noun.length).trim() } : ask;
}

/** Null skips mail. A date without keywords reads the saved Inbox for those days. */
export const mailQuery = (ask: Asked): string | null =>
  ask.state || (ask.kind && ask.kind !== "thread") ? null :
    ask.words.length >= 2 || (!ask.words && ask.spans?.length) ? ask.words : null;

/** Does a record answer the time and the state asked? The day that says so, and the word for why when its own day does not. */
function answers(doc: Doc, ask: Asked): { on?: string; why?: string } | null {
  const within = (d: string | undefined): d is string => !!d && (!ask.spans || ask.spans.some((s) => d >= s.from && d <= s.to));
  if (ask.kind && (ask.kind === "reminder" ? !doc.reminder : ask.kind !== doc.kind)) return null;
  if (ask.state) {
    if (doc.state !== ask.state) return null;
    if (ask.spans && !within(doc.on)) return null;
    return { ...opt("on", doc.on), why: ask.state === "done" ? "Done" : "In the Trash" };
  }
  if (doc.state === "deleted") return null;
  if (within(doc.date)) return { on: doc.date };
  if (doc.state === "done" && within(doc.on)) return { on: doc.on, why: "Done" };
  const made = dayOfMs(doc.made), changed = dayOfMs(doc.changed);
  if (within(made)) return { on: made, why: "Added" };
  if (within(changed)) return { on: changed, why: "Changed" };
  return null;
}

/** Everything the words find, best first. With `today` given, a time or a state in them is read as one (`readAsk`); without it, and for
 *  every caller that does not hand it over, the words are only words, as they always were. */
export function find(query: string, docs: readonly Doc[], people: readonly PersonLike[], o: { today?: string } = {}): Found {
  // What is in the Trash is deleted: only asking for what was deleted finds it.
  const live = docs.some((d) => d.state === "deleted") ? docs.filter((d) => d.state !== "deleted") : docs;
  const ask = o.today ? searchAsk(query, o.today, people) : null;
  // Mail was requested for the words left after reading the date. It can
  // only bypass scoring inside that date range, never in the plain fallback.
  const plain = findWords(query, live, people, !!ask?.spans);
  if (!ask?.label) return plain;
  const fit = new Map<Doc, { on?: string; why?: string }>();
  for (const d of docs) { const a = answers(d, ask); if (a) fit.set(d, a); }
  const key = (h: { kind: string; id: string; state?: string }) => h.kind + ":" + h.id + ":" + (h.state ?? "");
  const said = new Map([...fit].map(([d, a]) => [key(d), a]));
  const dress = (h: Hit): Hit => { const a = said.get(key(h)); return { ...h, ...opt("on", a?.on), ...(a?.why && !h.line ? { line: a.why } : {}) }; };
  let read: Found;
  if (ask.words) read = findWords(ask.words, [...fit.keys()], people);
  // Nothing but the time or the state: everything that answers it, newest first.
  else read = { hits: [...fit.keys()]
    .sort((a, b) => (fit.get(b)?.on ?? "").localeCompare(fit.get(a)?.on ?? "") || (b.changed ?? b.made ?? 0) - (a.changed ?? a.made ?? 0) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.label.localeCompare(b.label))
    .map((d): Hit => ({ kind: d.kind, id: d.id, label: d.label, score: 1, ...opt("area", d.area), ...opt("date", d.date), ...opt("state", d.state), ...opt("reminder", d.reminder) })) };
  if (read.ask) return read;
  const first = read.hits.map(dress), seen = new Set(first.map(key));
  return { ...read, hits: [...first, ...plain.hits.filter((h) => !seen.has(key(h)))], read: { label: ask.label, n: first.length } };
}

/** The words, as words. */
function findWords(query: string, docs: readonly Doc[], people: readonly PersonLike[], plainText = false): Found {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q) return { hits: [] };
  const named = namedIn(q, people);
  const words = askedWords(q);
  const rest = words.filter((w) => !named.used.includes(w));
  // A name two contacts fit, with more asked than the name: ask. The name alone finds the contacts themselves, below.
  if (named.people.length > 1 && rest.length > 0) return { hits: [], ask: { said: named.said, people: named.people.map((p) => ({ id: p.id, name: p.data.name })) } };
  const who = named.people.length === 1 && rest.length > 0 ? named.people[0]! : null;
  // The name alone: the contact, and what is linked to them by id even where their name is not in its words.
  const solo = named.people.length === 1 && rest.length === 0 ? named.people[0]! : null;
  const run = (near: boolean): Hit[] => {
    const out: Hit[] = [];
    for (const doc of docs) {
      if (who && !isOf(doc, who, named.used)) continue;
      let s = score(doc, who ? rest : words, who ? rest.join(" ") : q, near, plainText);
      if (solo && doc.kind !== "person" && doc.people?.includes(solo.id) && !s) s = { score: 3, line: `About: ${solo.data.name}` };
      if (!s || s.score <= 0) continue;
      out.push({ kind: doc.kind, id: doc.id, label: doc.label, score: s.score + (who && doc.people?.includes(who.id) ? 2 : 0),
        ...opt("area", doc.area), ...opt("line", s.line), ...opt("date", doc.date), ...opt("state", doc.state), ...opt("reminder", doc.reminder) });
    }
    // A line he typed that BECAME a record is that record, not a second hit: a chat line is dropped when it holds every word of
    // something else found. A line that made nothing (a code he only said) stays, and says where it is.
    const made = out.filter((h) => h.kind !== "said").map((h) => wordsOf(h.label).filter((w) => !SMALL.has(w)));
    const kept = out.filter((h) => {
      if (h.kind !== "said") return true;
      const doc = docs.find((d) => d.kind === "said" && d.id === h.id);
      const said = wordsOf((doc?.label ?? "") + " " + (doc?.fields ?? []).map((f) => f[1]).join(" "));
      return !made.some((label) => label.length > 0 && label.every((w) => said.includes(w)));
    }).map((h) => (h.kind === "said" && !h.line ? { ...h, line: "In This Chat" } : h));
    // His records lead; a line he only said comes after them, however well its words fit.
    return kept.sort((a, b) => Number(a.kind === "said") - Number(b.kind === "said") || b.score - a.score || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (b.date ?? "").localeCompare(a.date ?? "") || a.label.localeCompare(b.label));
  };
  let hits = run(false);
  if (hits.length === 0) hits = run(true);
  return { hits, ...(who ? { who: { id: who.id, name: who.data.name } } : {}) };
}
