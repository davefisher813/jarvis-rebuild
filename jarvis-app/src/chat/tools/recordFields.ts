// ONE RECORD, OPENED (26 December 2026: "the same specs that Muse does"). A lookup finds a record by its name; to answer about it, change it well or
// say it back, the assistant needs what is in it. Every kind he keeps is laid out here as plain fields with their own names, from the lists it may see
// (sharedDesk.ts), so a name it is linked to that is private or closed to it is simply not there. Pure.
import { minutesBetween } from "../../schedule/calendar";
import { cadenceOf } from "../../schedule/repeats";
import type { EventData } from "../../schedule/types";
import { describeRepeat, isDone, nextOccurrence, repeatRuleOf, scheduleKindOf } from "../../tasks/reminders";
import { emailsOf, phonesOf } from "../../people/contactMethods";
import { linksOf } from "../../decisions/types";
import { effectiveDay } from "../../decisions/scope";
import { blocksToDoc } from "../../notes/docModel";
import { docToPlainText } from "../../notes/markdown";
import { noteBlockText } from "../../search/search";
import type { NoteData } from "../../notes/types";
import { untrustedText } from "../../messages/untrusted";
import type { Sources } from "../../search/find";
import type { TrackerTx } from "../../money/tracker";
import type { BrainMemoryRow } from "../../ai/brainMemory";
import type { BillData } from "../../money/ledger/types";
import type { WaitingData } from "../../substrate/waiting/types";
import type { RecordRef } from "./dispatcher";

export interface Opened { title: string; fields: Record<string, unknown>; /** Its long words, when it has them: outside text more often than not. */ text?: string; refs: RecordRef[]; /** The pictures and documents in it. */ files?: { name: string; mime: string; path: string }[] }
export interface Shelf { src: Sources; txs: readonly TrackerTx[]; today: string; now: string }

/** What something he bought was for, when he said so beside where it was. On one the bank sent, that line is the bank's own. */
export const wasFor = (d: TrackerTx["data"]): string | null => ((d.source ?? "manual") === "manual" && d.name && d.name.toLowerCase() !== d.merchant.toLowerCase() ? d.name : null);
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const full = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false && !(Array.isArray(v) && !v.length)));
const plain = (s: string | undefined, n = 300) => (s ? untrustedText(s).replace(/\s+/g, " ").trim().slice(0, n) : undefined);
/** A note as he reads it, its lists line by line with what is checked off. A template page is its own records, one to a line. */
export const noteText = (d: NoteData) => (d.page ? noteBlockText(d).split(" \u241f ").map((x) => x.trim()).filter(Boolean).join("\n") : docToPlainText(d.doc ?? blocksToDoc(d.blocks ?? [])));
/** How an event repeats: "every week on Tuesday, Thursday, until 2026-06-01". */
export const repeatsOf = (e: EventData): string | undefined => { const how = cadenceOf(e); return how ? `${how[0]!.toLowerCase()}${how.slice(1)}${e.until ? `, until ${e.until}` : ""}` : undefined; };

export function openRecord(kind: string, id: string, s: Shelf): Opened | null {
  const { src, today } = s, refs: RecordRef[] = [];
  /** A record this one is tied to, by a ref that can be used next. */
  const tied = (k: string, x: string | undefined | null, list: readonly { id: string }[], name: (r: never) => string) => {
    const r = x ? list.find((y) => y.id === x) : undefined;
    if (!r) return undefined;
    const label = plain(name(r as never), 90) ?? ""; refs.push({ kind: k, id: r.id, label });
    return { ref: `${k}:${r.id}`, name: label };
  };
  const area = (x: string | undefined) => (x ? src.categories.find((c) => c.id === x)?.data.name : undefined);
  const person = (x: string | undefined) => tied("person", x, src.people, (p: { data: { name: string } }) => p.data.name);
  const project = (x: string | undefined) => tied("project", x, src.projects, (p: { data: { title: string } }) => p.data.title);
  const goal = (x: string | undefined) => tied("goal", x, src.goals, (g: { data: { title: string } }) => g.data.title);
  const made = (title: string, fields: Record<string, unknown>, text?: string): Opened => ({ title: plain(title, 200) ?? "", fields: full(fields), ...(text?.trim() ? { text: text.trim() } : {}), refs: [{ kind, id, label: plain(title, 90) ?? "" }, ...refs] });
  switch (kind) {
    case "task": {
      const d = src.tasks.find((t) => t.id === id)?.data;
      if (!d) return null;
      const r = d.reminder, next = r && !r.paused ? nextOccurrence(r, today, s.now) : null, timed = !!r && scheduleKindOf(r) === "timed";
      return made(d.text, {
        ...(r ? { reminder: true, time: timed ? r.time : undefined, repeats: `${describeRepeat(repeatRuleOf(r)).toLowerCase()}${r.until ? `, until ${r.until}` : ""}`, next: next ? `${next.date}${timed ? ` ${next.time}` : ""}` : undefined, paused: r.paused, ticked_today: isDone(r, today) } : { done: d.done, due: d.due, repeats: d.recurrence }),
        priority: d.priority, area: area(d.category), also_in: d.extraCategories?.map(area).filter(Boolean), person: person(d.personId), owed_to: plain(d.owedTo), project: project(d.projectId), goal: goal(d.goalId),
        event: tied("event", d.eventId, src.events, (e: { data: { title: string } }) => e.data.title), minutes: d.estimateMin, blocked_by: plain(d.blockedBy?.what), times_put_off: d.slips, last_done: d.lastDone,
        bill: d.bill ? full({ amount: d.bill.amount }) : undefined, steps: d.steps?.map((x) => ({ text: plain(x.text, 200), done: x.done })),
      }, d.notes);
    }
    case "event": {
      const d = src.events.find((e) => e.id === id)?.data;
      if (!d) return null;
      const allDay = d.start === "00:00" && !d.end;
      return made(d.title, {
        date: d.date, all_day: allDay, start: allDay ? undefined : d.start, end: d.end, minutes: d.end ? minutesBetween(d.start, d.end) : undefined, repeats: repeatsOf(d), skipped_days: d.exdates?.slice(-20), place: plain(d.location), drive_minutes: d.travelMin,
        area: area(d.category), person: person(d.personId), project: project(d.projectId), alert_minutes_before: d.remindMin === undefined || d.remindMin < 0 ? undefined : d.remindMin, link: plain(d.url), guests: d.attendees?.slice(0, 20).map((a) => plain(a.name || a.email, 80)),
      }, d.notes);
    }
    case "note": {
      const d = src.notes.find((n) => n.id === id)?.data as unknown as NoteData | undefined;
      if (!d) return null;
      const files = (d.blocks ?? []).flatMap((b) => { const f = b as { type: string; name?: string; mime?: string; path?: string }; return (f.type === "photo" || f.type === "file") && f.path ? [{ name: f.name ?? "Picture", mime: f.mime ?? "", path: f.path }] : []; });
      return { ...made(d.title || "Untitled", { area: area(d.category), pinned: d.pinned, tags: d.tags, person: person(d.connections?.find((c) => c.kind === "person")?.targetId), files: files.map((f) => f.name) }, noteText(d)), ...(files.length ? { files } : {}) };
    }
    case "person": {
      const d = src.people.find((p) => p.id === id)?.data;
      if (!d) return null;
      const linked = src.tasks.filter((t) => t.data.personId === id && !t.data.done).slice(0, 10).map((t) => tied("task", t.id, src.tasks, (x: { data: { text: string } }) => x.data.text));
      const coming = src.events.filter((e) => e.data.personId === id && (e.data.date >= today || !!e.data.recurrence)).slice(0, 10).map((e) => tied("event", e.id, src.events, (x: { data: { title: string } }) => x.data.title));
      return made(d.name, { also_called: d.aliases, relationship: d.relationship, company: plain(d.org), title: plain(d.title), phones: phonesOf(d).map((m) => m.value), emails: emailsOf(d).map((m) => m.value), birthday: d.birthday, addresses: d.addresses?.map((a) => plain(a)), areas: d.categoryIds?.map(area).filter(Boolean),
        next_time_you_talk: d.talkingPoints?.map((x) => plain((x as { text?: string }).text)).filter(Boolean), open_tasks: linked, events: coming }, d.notes);
    }
    case "project": {
      const d = src.projects.find((p) => p.id === id)?.data;
      if (!d) return null;
      const of = src.tasks.filter((t) => t.data.projectId === id), open = of.filter((t) => !t.data.done);
      return made(d.title, { status: d.status.replace("_", " "), area: area(d.category), due: d.due, hold_until: d.holdUntil, closed: d.closedOn, goal: goal(d.goalId), done_tasks: of.length - open.length, open_tasks: open.slice(0, 25).map((t) => ({ ...tied("task", t.id, src.tasks, (x: { data: { text: string } }) => x.data.text), ...(t.data.due ? { due: t.data.due } : {}) })) });
    }
    case "goal": {
      const d = src.goals.find((g) => g.id === id)?.data;
      if (!d) return null;
      const put = (d.saved ?? []).reduce((n, x) => n + x.amount, 0);
      return made(d.title, { state: d.achievedOn ? "achieved" : d.dropped ? "dropped" : d.state.replace("_", " "), achieved_on: d.achievedOn, dropped_on: d.dropped?.on, by: d.by, areas: d.tags?.map(area).filter(Boolean), target_dollars: d.moneyTarget, saved_dollars: d.moneyTarget || put ? put : undefined,
        projects: src.projects.filter((p) => p.data.goalId === id).slice(0, 15).map((p) => tied("project", p.id, src.projects, (x: { data: { title: string } }) => x.data.title)), open_tasks: src.tasks.filter((t) => t.data.goalId === id && !t.data.done).slice(0, 15).map((t) => tied("task", t.id, src.tasks, (x: { data: { text: string } }) => x.data.text)) });
    }
    case "decision": {
      const d = src.decisions?.find((x) => x.id === id)?.data;
      return d ? made(d.decision, { why: plain(d.why, 600), ruled_out: d.ruledOut, in_force_from: effectiveDay(d), taken_out_of_force: d.revokedAt?.slice(0, 10), replaced_by_a_newer_one: !!d.supersededById, look_again_on: d.revisitOn, about: linksOf(d).map((l) => l.label).filter(Boolean) }, d.notes) : null;
    }
    case "file": {
      const d = src.files?.find((f) => f.id === id)?.data as { name?: string; mime?: string; addedAt?: string; path?: string } | undefined;
      return d ? { ...made(d.name ?? "File", { type: d.mime, added: d.addedAt?.slice(0, 10) }), ...(d.path ? { files: [{ name: d.name ?? "File", mime: d.mime ?? "", path: d.path }] } : {}) } : null;
    }
    case "fact": {
      const own = src.strands?.find((x) => x.id === id)?.data as { text: string; strength?: string; category?: string; createdAt?: string } | undefined;
      const d = own ? null : (src.facts as readonly BrainMemoryRow[] | undefined)?.find((x) => x.id === id)?.data;
      return own ? made(own.text, { kind: own.strength === "rule" ? "a rule he set" : "something about him", said_by: "the person" }) : d ? made(d.text, { why: plain(d.why, 600), told_on: d.date, said_by: "the person" }) : null;
    }
    case "bill": {
      const d = src.bills?.find((b) => b.id === id)?.data as BillData | undefined;
      return d ? made(d.vendor, { amount: usd(d.amountCents), due: d.dueDate, paid_on: d.paidAt?.slice(0, 10), repeats: d.recurrence, autopay: d.autopay, pay_at: plain(d.payUrl) }, d.notes) : null;
    }
    case "receipt": {
      const d = src.receipts?.find((r) => r.id === id)?.data;
      return d ? made(d.vendor, { amount: usd(d.amountCents), date: d.transactionDate, category: d.category, picture: tied("file", (d as { attachmentFileId?: string }).attachmentFileId, src.files ?? [], (f: { data: { name?: string } }) => f.data.name ?? "File") }) : null;
    }
    case "expense": {
      const d = s.txs.find((t) => t.id === id)?.data;
      return d ? made(d.merchant || d.name, { ...(d.amountCents < 0 ? { came_in: usd(-d.amountCents) } : { spent: usd(d.amountCents) }), date: d.date, for: wasFor(d) ?? undefined, category: d.category, account: d.account }) : null;
    }
    case "waiting": {
      const d = src.waiting?.find((w) => w.id === id)?.data as WaitingData | undefined;
      return d ? made(d.title, { waiting_for: plain(d.waitingFor), from: plain(d.counterpartyDisplay), person: person(d.contactId), since: d.startedAt.slice(0, 10), follow_up_on: d.followUpOn, due: d.dueOn, status: d.status === "open" ? "still waiting" : "it came", came_on: d.resolvedAt?.slice(0, 10), he_said: plain(d.said, 400) }) : null;
    }
    default: return null;
  }
}
