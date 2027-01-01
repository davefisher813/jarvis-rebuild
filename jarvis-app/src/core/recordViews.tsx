import { inPrivateArea } from "../categories/privateAreas";
import { intakeDates } from "../people/intakeReview";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import RecordSheet, { type RecordAction, type RecordFact, type RecordRef, type RecordView } from "./RecordSheet";
import { lineMark } from "../shared/lineIcons";
import { lineCase, titleCase } from "../shared/casing";
import { weekdayShortDate } from "../shared/dateFormat";
import { minutesLabel, spanLabel } from "../shared/duration";
import { catName } from "../shared/categories";
import { sourceLabel, rowSource, type Source } from "../shared/provenance";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";
import { askEditor } from "./openAs";
import { useTasks, useSchedule, usePeople, useStore, useUserId } from "../data/NotesProvider";
import { WaitingService } from "../substrate/waiting/WaitingService";
import type { WaitingItem } from "../substrate/waiting/types";
import WaitingSheet, { waitingPatch, type WaitingFields } from "../tasks/WaitingSheet";
import { todayISO } from "../tasks/grouping";
import { blockerOf } from "../tasks/startAction";
import { describeRepeat, isDone, nextOccurrence, onlyAReminder, repeatRuleOf, runsOn, scheduleKindOf, whenWords } from "../tasks/reminders";
import { nowHHMM } from "../today/todayData";
import { cueLine } from "../tasks/ifThen";
import { addDays, fmtRange, minutesBetween } from "../schedule/calendar";
import { ownClock } from "../schedule/eventZone";
import { remindWord } from "../schedule/eventRemind";
import { cadenceOf } from "../schedule/repeats";
import { fmtTime } from "../schedule/calendar";
import { phonesOf, emailsOf, phoneText } from "../people/contactMethods";
import type { TaskItem } from "../tasks/TasksService";
import type { EventItem } from "../schedule/types";
import type { Person } from "../people/types";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/commands/errors";
import { watchWaiting } from "../email/followUpRead";
import { replyWords, type Prompt } from "../email/followUp";

// WHAT EACH KIND OF RECORD SAYS (detail B). One builder per kind, read by the record's own list and by the conversation, so a task opened
// from Life and the same task opened from Chat say the same things. A fact with nothing to say is not there. What can be DONE is handed in
// by whoever opened it, because only they hold the way to do it.

export interface RecordData { today: string; tasks: TaskItem[]; events: EventItem[]; people: Person[] }

const day = (iso: string, today: string) => iso === today ? "Today" : iso === addDays(today, 1) ? "Tomorrow" : iso === addDays(today, -1) ? "Yesterday" : weekdayShortDate(iso);
const clock = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const REPEAT: Record<string, string> = { daily: "Every Day", weekdays: "Weekdays", weekly: "Every Week", monthly: "Every Month" };

export interface TaskHooks {
  edit: (id: string) => void;
  /** Tick or untick, with the caller's own Undo. */
  toggle?: (id: string) => void;
  toggleStep?: (id: string, index: number, done: boolean) => void;
  /** Start, or the word the row wears for it (Unblock, Resume). */
  start?: { word: string; run: (id: string) => void } | undefined;
  actions?: (t: TaskItem) => RecordAction[];
  /** A new due day, or none (""), with the caller's own Undo. Given, the sheet draws Change the Day. */
  setDay?: ((id: string, iso: string) => void) | undefined;
  /** The reminder on a task that holds more than one: its line opens the reminder's own editor. */
  editReminder?: ((id: string) => void) | undefined;
  doors?: (t: TaskItem) => RecordView["doors"];
  openSource?: ((s: Source) => (() => void) | undefined) | undefined;
}

export function taskView(t: TaskItem, d: RecordData, h: TaskHooks): RecordView {
  const x = t.data;
  const late = !x.done && !!x.due && x.due < d.today;
  const facts: RecordFact[] = [];
  if (x.done) facts.push({ label: "State", value: "Done", mark: lineMark("check"), tone: "good" });
  if (x.due) facts.push({ label: late ? "Late" : "Due", value: day(x.due, d.today), mark: lineMark("calendar"), ...(late ? { tone: "late" as const } : {}) });
  // A REMINDER SAYS WHEN IT GOES OFF, HOW OFTEN AND UNTIL WHEN (27 December 2026). It said its time alone, so "every morning at 8 until June
  // 1" opened as "8:00 AM" and nothing else. The words are the reminder's own page's.
  const r = x.reminder;
  if (r?.time || (r && scheduleKindOf(r) !== "timed")) {
    const timed = scheduleKindOf(r) === "timed", rule = repeatRuleOf(r);
    const next = !timed || r.paused ? null : runsOn(r, d.today) && !isDone(r, d.today) ? { date: d.today, time: r.movedTimes?.[d.today] ?? r.time } : nextOccurrence(r, d.today, nowHHMM());
    const open = h.editReminder;
    facts.push({ label: "Reminder", value: timed && !r.paused && !next ? clock(r.time) : whenWords(r, next?.date ?? null, next?.time ?? null, d.today, catName(x.category)), mark: lineMark("bell"), ...(open ? { onOpen: () => open(t.id) } : {}) });
    if (timed && rule.kind !== "once") facts.push({ label: "Repeats", value: describeRepeat(rule), mark: lineMark("sync") });
    if (timed && r.until) facts.push({ label: "Until", value: weekdayShortDate(r.until), mark: lineMark("calendar") });
  }
  if (x.recurrence) facts.push({ label: "Repeats", value: REPEAT[x.recurrence] ?? titleCase(x.recurrence), mark: lineMark("sync") });
  const area = catName(x.category);
  if (area) facts.push({ label: "Area", value: area, mark: lineMark("tag") });
  if (x.priority) facts.push({ label: "Priority", value: titleCase(x.priority), mark: lineMark("flag") });
  if (x.estimateMin) facts.push({ label: "Takes About", value: minutesLabel(x.estimateMin), mark: lineMark("timer") });
  const plan = x.plan ? cueLine(x.plan) : "";
  if (plan) facts.push({ label: "Plan", value: lineCase(plan), mark: lineMark("idea") });
  const block = blockerOf(x);
  const waitsOn = block?.taskId ? d.tasks.find((y) => y.id === block.taskId) : undefined;
  // A blocking TASK is a record with its own door, under Connected (fine:78); anything else in the way is a fact in his words.
  if (block && !waitsOn) facts.push({ label: "Waiting On", value: block.what, mark: lineMark("hand"), tone: "due" });
  const src = rowSource(x.source, x.moved);
  const from = sourceLabel(src);
  if (src && from) { const go = h.openSource?.(src); facts.push({ label: "Where It Came From", value: from, mark: lineMark("link"), ...(go ? { onOpen: go } : {}) }); }

  const related: NonNullable<RecordView["related"]> = [];
  if (waitsOn) related.push({ ref: { kind: "task", id: waitsOn.id }, title: titleCase(waitsOn.data.text), why: waitsOn.data.done ? "It Waited on This, Which Is Done" : "Waiting on This First" });
  const ev = x.eventId ? d.events.find((e) => e.id === x.eventId) : undefined;
  if (ev) related.push({ ref: { kind: "event", id: ev.id }, title: titleCase(ev.data.title), why: "The Event It Is For" });
  const who = x.personId ? d.people.find((p) => p.id === x.personId) : undefined;
  if (who) related.push({ ref: { kind: "person", id: who.id }, title: who.data.name, why: "Who It Is With" });

  const done: RecordAction | undefined = h.toggle ? { label: x.done ? "Mark Not Done" : x.bill ? "Mark Paid" : "Mark Done", icon: "check", onRun: () => h.toggle!(t.id) } : undefined;
  const start: RecordAction | undefined = h.start && !x.done && !x.bill ? { label: h.start.word, icon: "play", onRun: () => h.start!.run(t.id) } : undefined;
  const steps = (x.steps ?? []).map((s, index) => ({ s, index })).filter(({ s }) => s.text.trim());
  return {
    kind: "task", id: t.id, title: titleCase(x.text), privateArea: inPrivateArea(x), facts, notes: x.notes?.trim() || undefined, edit: () => h.edit(t.id),
    primary: start ?? done,
    actions: [...(start && done ? [done] : []), ...(h.actions?.(t) ?? [])],
    // A reminder's due day is not when it goes off (its own editor moves that), and a finished task or a bill is not moved from here.
    day: h.setDay && !x.done && !x.bill && !onlyAReminder(x) ? { value: x.due ?? "", clearable: true, set: (iso) => h.setDay!(t.id, iso) } : undefined,
    checks: steps.length ? { title: "Checklist", items: steps.map(({ s, index }) => ({ text: s.text, done: s.done, onToggle: h.toggleStep ? () => h.toggleStep!(t.id, index, !s.done) : undefined })) } : undefined,
    related, doors: h.doors?.(t) ?? [],
  };
}

export interface EventHooks {
  edit: (id: string) => void;
  toggleTask?: (id: string) => void;
  actions?: (e: EventItem) => RecordAction[];
  /** A new day for an event that does not repeat, with the caller's own Undo. Given, the sheet draws Change the Day. */
  setDay?: ((id: string, iso: string) => void) | undefined;
  doors?: (e: EventItem) => RecordView["doors"];
  openSource?: ((s: Source) => (() => void) | undefined) | undefined;
}

/** The meeting link, when it is one a tap may open. */
export function joinUrl(url: string | undefined): string | null { const u = url?.trim() ?? ""; return /^https?:\/\//i.test(u) ? u : null; }

export function eventView(e: EventItem, d: RecordData, h: EventHooks, occurrence?: string): RecordView {
  const x = e.data;
  // THE DAY AND THE TIME LEAD (the hierarchy sweep, 26 December 2026: "The date and time, what he came for, are the size of everything
  // else"). They were the first two of eight lines alike. They are the sheet's opening words now, said once, and the lines under them
  // are the rest.
  const facts: RecordFact[] = [];
  const lead = { day: day(occurrence ?? x.date, d.today), time: x.start ? fmtRange(x.start, x.end) : undefined };
  const own = ownClock({ date: occurrence ?? x.date, start: x.start, zone: x.zone });
  if (own) facts.push({ label: "In " + own.place, value: own.says, mark: lineMark("globe") });
  if (x.remindMin !== undefined) facts.push({ label: "Reminder", value: remindWord(x.remindMin), mark: lineMark("bell") });
  const mins = x.start && x.end ? minutesBetween(x.start, x.end) : 0;
  if (mins > 0) facts.push({ label: "Length", value: spanLabel(mins), mark: lineMark("timer") });
  if ((x.recurrence ?? "none") !== "none") facts.push({ label: "Repeats", value: lineCase(cadenceOf(x)), mark: lineMark("sync") });
  if (x.location) facts.push({ label: "Where", value: x.location, mark: lineMark("globe") });
  const area = catName(x.category ?? "");
  if (area) facts.push({ label: "Area", value: area, mark: lineMark("tag") });
  if (x.attendees?.length) facts.push({ label: "Who Is Coming", value: x.attendees.map((a) => a.name || a.email).join(", "), mark: lineMark("everyone") });
  const src = rowSource(x.source, x.moved);
  const from = sourceLabel(src);
  if (src && from) { const go = h.openSource?.(src); facts.push({ label: "Where It Came From", value: from, mark: lineMark("link"), ...(go ? { onOpen: go } : {}) }); }

  const prep = d.tasks.filter((t) => t.data.eventId === e.id);
  const who = x.personId ? d.people.find((p) => p.id === x.personId) : undefined;
  const join = joinUrl(x.url);
  return {
    kind: "event", id: e.id, title: titleCase(x.title), privateArea: inPrivateArea(x), lead, facts, notes: x.notes?.trim() || undefined, edit: () => h.edit(e.id),
    primary: join ? { label: "Join Meeting", icon: "globe", onRun: () => { window.open(join, "_blank", "noopener,noreferrer"); } } : undefined,
    actions: h.actions?.(e) ?? [],
    // One that repeats is moved in its editor, which asks Just This One or Every One: which one he meant is not known here.
    day: h.setDay && (x.recurrence ?? "none") === "none" ? { value: x.date, set: (iso) => h.setDay!(e.id, iso) } : undefined,
    checks: prep.length ? { title: "Prep Tasks", items: prep.map((t) => ({ text: titleCase(t.data.text), done: t.data.done, ref: { kind: "task" as const, id: t.id }, onToggle: h.toggleTask ? () => h.toggleTask!(t.id) : undefined })) } : undefined,
    related: [
      ...(who ? [{ ref: { kind: "person" as const, id: who.id }, title: who.data.name, why: "Who It Is With" }] : []),
    ],
    doors: h.doors?.(e) ?? [],
  };
}

export interface PersonHooks { edit: (id: string) => void; actions?: (p: Person) => RecordAction[]; doors?: (p: Person) => RecordView["doors"] }

export function personView(p: Person, d: RecordData, h: PersonHooks): RecordView {
  const x = p.data;
  const facts: RecordFact[] = [];
  if (x.relationship) facts.push({ label: "Who They Are", value: x.relationship, mark: lineMark("account") });
  const work = [x.title, x.org].filter(Boolean).join(", ");
  if (work) facts.push({ label: "Work", value: work, mark: lineMark("work") });
  const phone = phonesOf(x)[0]?.value;
  if (phone) facts.push({ label: "Phone", value: phoneText(phone), mark: lineMark("device"), onOpen: () => { window.location.href = "tel:" + phone; } });
  const mail = emailsOf(x)[0]?.value;
  if (mail) facts.push({ label: "Email", value: mail, mark: lineMark("mail") });
  const areas = (x.categoryIds ?? []).map((c) => catName(c)).filter(Boolean).join(", ");
  if (areas) facts.push({ label: "Area", value: areas, mark: lineMark("tag") });
  if (x.birthday) facts.push({ label: "Birthday", value: weekdayless(x.birthday), mark: lineMark("celebrate") });
  // THREE DATES ON WHAT CAME FROM A FILE (the intake review, 26 December 2026): the file's own day where the phone gave one, the day it
  // came in, and the last day he confirmed it. A person he added by hand has none, and nothing is drawn.
  for (const f of intakeDates(x.intake)) facts.push({ label: f.label, value: f.value, mark: lineMark(f.icon) });
  const soon = d.events.filter((e) => e.data.personId === p.id && e.data.date >= d.today).sort((a, b) => a.data.date.localeCompare(b.data.date)).slice(0, 3);
  const open = d.tasks.filter((t) => t.data.personId === p.id && !t.data.done).slice(0, 5);
  return {
    kind: "person", id: p.id, title: x.name, privateArea: inPrivateArea(x), facts, notes: x.notes?.trim() || undefined, edit: () => h.edit(p.id),
    actions: h.actions?.(p) ?? [],
    related: [
      ...open.map((t) => ({ ref: { kind: "task" as const, id: t.id }, title: titleCase(t.data.text), why: "Still Open" })),
      ...soon.map((e) => ({ ref: { kind: "event" as const, id: e.id }, title: titleCase(e.data.title), why: day(e.data.date, d.today) })),
    ],
    doors: h.doors?.(p) ?? [],
  };
}
// ---- A COMMITMENT (10/10 item 12): what he is waiting on, and a job an assistant holds ----

export interface WaitingHooks { edit: (id: string) => void; settle?: (w: WaitingItem) => void; reopen?: (w: WaitingItem) => void;
  /** Opens the editor of one that has no mail behind it. */
  change?: (w: WaitingItem) => void;
  /** What the recheck of its mail found (10/10 item 13, email/followUp.ts), in the sheet's words. Absent: nothing to say. */
  reply?: { words: string; tone?: "due" } | null }

/** One thing somebody owes him. It says who, what and by when, and then what it RESTS ON: his own words, or the mail it was tracked from.
 *  Handled says what settled it. A follow-up he drafted is not on this sheet as an answer, because it is not one. */
export function waitingView(w: WaitingItem, d: RecordData, h: WaitingHooks): RecordView {
  const x = w.data;
  const done = x.status !== "open";
  const due = x.dueOn ?? null;
  const late = !done && !!due && due < d.today;
  const facts: RecordFact[] = [];
  if (done) facts.push({ label: x.status === "withdrawn" ? "Let Go" : x.evidence?.kind === "reply" ? "Handled · They Answered" : "Handled · You Said So",
    value: x.resolvedAt ? day(isoDay(x.resolvedAt), d.today) : "Handled", mark: lineMark("check"), tone: "good" });
  facts.push({ label: done ? "Was Waiting On" : "Waiting On", value: x.counterpartyDisplay || "Someone", mark: lineMark("account") });
  if (x.waitingFor && x.waitingFor.toLowerCase() !== x.title.toLowerCase()) facts.push({ label: "For", value: titleCase(x.waitingFor), mark: lineMark("hand") });
  if (due) facts.push({ label: late ? "Late" : "Due", value: day(due, d.today) + (x.dueTime ? ", " + clock(x.dueTime) : ""), mark: lineMark("calendar"), ...(late ? { tone: "late" as const } : {}) });
  if (x.followUpOn && !done) facts.push({ label: "Follow Up", value: day(x.followUpOn, d.today), mark: lineMark("bell"), ...(x.followUpOn <= d.today ? { tone: "due" as const } : {}) });
  if (h.reply && !done) facts.push({ label: "Reply", value: h.reply.words, mark: lineMark("mail"), ...(h.reply.tone ? { tone: h.reply.tone } : {}) });
  facts.push({ label: "Since", value: day(isoDay(x.startedAt), d.today), mark: lineMark("clock") });
  if (x.nextAction && !done) facts.push({ label: "Next", value: lineCase(x.nextAction), mark: lineMark("play") });
  if (x.fallback && !done) facts.push({ label: "If It Never Comes", value: lineCase(x.fallback), mark: lineMark("redo") });
  if (x.resolutionNote) facts.push({ label: "Note", value: x.resolutionNote, mark: lineMark("words") });
  if (x.threadId) facts.push({ label: "Where It Came From", value: "An Email", mark: lineMark("mail"), onOpen: () => h.edit(w.id) });
  else if (x.said) facts.push({ label: "Where It Came From", value: "What You Said", mark: lineMark("chat") });
  const who = x.contactId ? d.people.find((p) => p.id === x.contactId) : undefined;
  return {
    // ONE THAT CAME FROM MAIL lives on its thread, so its button goes there. One he said or typed has no thread to open: its button is Edit,
    // and what it was and who owes it can be changed (28 December 2026; it said "Open in Email" on every one, and opened a page with no mail).
    kind: "waiting", id: w.id, title: titleCase(x.title), privateArea: inPrivateArea(x), facts, edit: () => (!x.threadId && h.change ? h.change(w) : h.edit(w.id)), ...(x.threadId || !h.change ? { editLabel: "Open in Email" } : { editStays: true }),
    notes: x.said ? `“${x.said}”` : undefined,
    primary: done ? (h.reopen ? { label: "Reopen", icon: "redo", onRun: () => h.reopen!(w) } : undefined) : h.settle ? { label: "Mark Handled", icon: "check", onRun: () => h.settle!(w) } : undefined,
    related: who ? [{ ref: { kind: "person", id: who.id }, title: who.data.name, why: "Who You Are Waiting On" }] : [],
  };
}

export interface JobLike { id: string; title: string; goal: string; status: string; next_owner: string; waiting_on: string | null; due_at: string | null; safe_next: string | null; held: boolean; uncertain: string | null; updated_at: string }
export interface JobProof { stage: string; evidence: string; by: string; at: string; failed?: boolean }
const JOB_STANDS: Record<string, string> = { ready: "Not Started", in_progress: "Being Worked On", blocked: "Blocked", waiting: "Waiting", done: "Done", cancelled: "Cancelled" };

/** A job one of his assistants holds: who has it, where it stands, and the newest proof on record. Words are not proof, so with none it says so. */
export function jobView(j: JobLike, proof: JobProof | null, d: RecordData, h: { edit: (id: string) => void }): RecordView {
  const dueDay = j.due_at ? isoDay(j.due_at) : null;
  const open = j.status !== "done" && j.status !== "cancelled";
  const late = open && !!dueDay && dueDay < d.today;
  const facts: RecordFact[] = [
    { label: "Who Has It", value: titleCase(j.next_owner), mark: lineMark("ai") },
    { label: "Where It Stands", value: j.held ? "On Hold" : JOB_STANDS[j.status] ?? titleCase(j.status), mark: lineMark(j.status === "done" ? "check" : "gauge"), ...(j.status === "done" ? { tone: "good" as const } : j.held || j.status === "blocked" ? { tone: "due" as const } : {}) },
  ];
  if (dueDay) facts.push({ label: late ? "Late" : "Due", value: day(dueDay, d.today), mark: lineMark("calendar"), ...(late ? { tone: "late" as const } : {}) });
  if (j.waiting_on) facts.push({ label: "Waiting On", value: lineCase(j.waiting_on), mark: lineMark("hand") });
  if (j.safe_next) facts.push({ label: "Next", value: lineCase(j.safe_next), mark: lineMark("play") });
  if (j.uncertain) facts.push({ label: "Not Sure About", value: lineCase(j.uncertain), mark: lineMark("warning"), tone: "due" });
  facts.push(proof
    ? { label: proof.failed ? `Failed at ${titleCase(proof.stage)} · ${titleCase(proof.by)}` : `Proof · ${titleCase(proof.stage)} · ${titleCase(proof.by)}`, value: proof.evidence, mark: lineMark(proof.failed ? "warning" : "receipt"), ...(proof.failed ? { tone: "due" as const } : {}) }
    : { label: "Proof", value: "None on Record Yet", mark: lineMark("receipt") });
  facts.push({ label: "Last Touched", value: day(isoDay(j.updated_at), d.today), mark: lineMark("clock") });
  return { kind: "job", id: j.id, title: titleCase(j.title), facts, notes: j.goal?.trim() || undefined, edit: () => h.edit(j.id), editLabel: "Open Assistants" };
}

/** The local day of an instant, or the date itself. */
function isoDay(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? iso.slice(0, 10) : `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

/** A birthday, stored as a full date or as month and day only. */
function weekdayless(b: string): string {
  const m = /(\d{2})-(\d{2})$/.exec(b);
  return m ? new Date(2000, Number(m[1]) - 1, Number(m[2])).toLocaleDateString(undefined, { month: "long", day: "numeric" }) : b;
}

/** THE SHEET ON ITS OWN, for a page that holds none of these services (the conversation). It reads the record, does what every task and
 *  event can have done to it (done, a new day, delete) with Undo, and hands Edit back as the kind and the id. */
export function RecordDoor({ open, onEdit, onClose, readJobs, onChanged, personActions }: {
  /** What the page behind it can do with a contact (its page, delete), for the page that holds the way to do it. */
  personActions?: (p: Person) => RecordAction[];
  open: RecordRef; onEdit: (ref: RecordRef) => void; onClose: () => void;
  /** A change this sheet made has landed (or its Undo has): the sheet closes before the write does, so a list behind it reads again on this. */
  onChanged?: () => void;
  /** His assistants' jobs and the newest proof on each, for whoever can reach them. Null: they could not be read. */
  readJobs?: () => Promise<{ jobs: JobLike[]; proof: Record<string, JobProof | null> } | null>;
}): ReactNode {
  const tasks = useTasks(), schedule = useSchedule(), people = usePeople();
  const store = useStore(), owner = useUserId();
  const [d, setD] = useState<RecordData | null>(null);
  const [waiting, setWaiting] = useState<WaitingItem[]>([]);
  const [jobs, setJobs] = useState<{ jobs: JobLike[]; proof: Record<string, JobProof | null> } | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [changing, setChanging] = useState<WaitingItem | null>(null);
  const read = useCallback(async () => {
    const [t, e, p] = await Promise.all([tasks.listTasks(), schedule.listEvents(), people.list()]);
    if (open.kind === "waiting" && store && owner) {
      const list = await new WaitingService(store, owner).list();
      setWaiting(list);
      // The recheck, for this one record, before the sheet says anything about a reply.
      const db = owner === "local" ? null : (supabase as unknown as RpcClient | null);
      const one = list.filter((w) => w.id === open.id);
      void watchWaiting(db, one, todayISO(), { addressesOf: (id) => emailsOf(p.find((x) => x.id === id)?.data ?? {}).map((m) => m.value) }).then((r) => setPrompt(r[open.id] ?? null), () => setPrompt(null));
    }
    if (open.kind === "job" && readJobs) setJobs(await readJobs().catch(() => null));
    setD({ today: todayISO(), tasks: t, events: e, people: p });
  }, [tasks, schedule, people, store, owner, open.kind, readJobs]);
  useEffect(() => { void attemptWrite(read); }, [read]);
  if (!d) return null;
  const say = (message: string, back: () => Promise<boolean>) => { onChanged?.(); showToast({ message, actionLabel: "Undo", onAction: async () => { await back(); onChanged?.(); } }); };
  const toggle = async (id: string) => {
    const before = await tasks.task(id);
    if (!before) return;
    // Completing is a SET, not a flip (Dave's six taps, 30 December 2026; see
    // TasksFlow.onToggle): an open task goes through completeTask, which
    // cannot reopen what is already finished. Only a task read as finished
    // reopens, through the flip.
    if (!(await attemptWrite(async () => {
      if (!before.done) { if (!(await tasks.completeTask(id)).ok) throw new Error("not written"); }
      else if (!(await tasks.toggleDone(id))) throw new Error("not written");
    }))) return;
    say(before.done ? "Task Reopened" : "Task Completed", () => attemptWrite(() => tasks.restoreCompletion(id, before)));
  };
  // CHANGE THE DAY, AND DELETE (E2, 28 December 2026: the sheet opened from a receipt had neither, so "I tapped my thing" had three
  // different answers). Each is his own hand on his own record, so it saves at once and says so with an Undo that puts back what stood.
  const setTaskDay = async (id: string, iso: string) => {
    const before = await tasks.task(id);
    if (!before) return;
    if (await attemptWrite(async () => { if (!(await tasks.setDue(id, iso || null))) throw new Error("not written"); })) say(iso ? "Moved to " + day(iso, d.today) : "Date Removed", () => attemptWrite(async () => { await tasks.restoreMove(id, before); }));
  };
  const deleteTask = async (id: string) => {
    const before = await tasks.task(id);
    if (!before) return;
    if (await attemptWrite(() => tasks.deleteTask(id))) say("Task Deleted", () => attemptWrite(async () => { await tasks.recreateFrom(before, id); }));
  };
  const setEventDay = async (id: string, iso: string) => {
    const before = await schedule.event(id);
    if (!before || !iso) return;
    if (await attemptWrite(async () => { if (!(await schedule.moveDay(id, iso))) throw new Error("not written"); })) say("Moved to " + day(iso, d.today), () => attemptWrite(async () => { await schedule.moveDay(id, before.date); }));
  };
  const deleteEvent = async (id: string) => {
    const before = await schedule.event(id);
    if (!before) return;
    if (await attemptWrite(() => schedule.deleteEvent(id))) say("Event Deleted", () => attemptWrite(async () => { await schedule.recreateFrom(before, id); }));
  };
  // HANDLED IS HIS WORD, with what settled it kept beside it and an Undo that reopens it. Nothing here sends anything.
  const settle = async (w: WaitingItem) => {
    const svc = new WaitingService(store!, owner!);
    // With their answer on the thread, Handled keeps WHICH message settled it. Without one it is his word.
    const by = prompt?.kind === "review" && w.id === open.id ? { kind: "reply" as const, at: prompt.at, from: prompt.from } : undefined;
    if (await attemptWrite(async () => { if (!(await svc.resolve(w.id, undefined, by))) throw new Error("not written"); })) say("Marked Handled", () => attemptWrite(async () => { await svc.reopen(w.id); }));
  };
  const reopen = async (w: WaitingItem) => {
    const svc = new WaitingService(store!, owner!);
    // Resolving again would stamp today, invent evidence on older rows and turn a withdrawn item into a resolved one.
    const { status, resolvedAt, resolutionNote, evidence } = w.data;
    if (!(await attemptWrite(async () => { if (!(await svc.reopen(w.id))) throw new Error("not written"); }))) return;
    say("Reopened", () => attemptWrite(async () => {
      if (!(await svc.putBack(w.id, { status, resolvedAt, resolutionNote, evidence }))) throw new Error("not written");
    }));
  };
  // CHANGED WHERE IT IS READ. What it was, who owes it and the day to chase it, with an Undo that puts back exactly what stood there.
  const change = async (w: WaitingItem, f: WaitingFields) => {
    const svc = new WaitingService(store!, owner!), next = waitingPatch(f);
    const was = { title: w.data.title, waitingFor: w.data.waitingFor, counterpartyDisplay: w.data.counterpartyDisplay, followUpOn: w.data.followUpOn };
    // A record whose "for" was its own words keeps them: only a "for" that was the name itself follows the name.
    const patch = { ...next, waitingFor: w.data.waitingFor && w.data.waitingFor.toLowerCase() !== w.data.title.toLowerCase() ? w.data.waitingFor : next.waitingFor };
    if (!(await attemptWrite(async () => { if (!(await svc.putBack(w.id, patch))) throw new Error("not written"); }))) return false;
    setChanging(null); onClose();
    say("Saved", () => attemptWrite(async () => { await svc.putBack(w.id, was); }));
    return true;
  };
  if (changing) return <WaitingSheet editing={changing} onCancel={() => setChanging(null)} onSave={(f) => change(changing, f)} />;
  const resolve = (ref: RecordRef): RecordView | null => {
    const edit = () => { askEditor(ref.kind, ref.id); onEdit(ref); };
    if (ref.kind === "task") {
      const t = d.tasks.find((x) => x.id === ref.id);
      return t ? taskView(t, d, { edit, toggle: (id) => void toggle(id), setDay: (id, iso) => void setTaskDay(id, iso), actions: (x) => [{ label: "Delete Task", icon: "trash", onRun: () => void deleteTask(x.id) }] }) : null;
    }
    if (ref.kind === "event") {
      const e = d.events.find((x) => x.id === ref.id);
      // One that repeats is deleted in its editor, which asks which one he means.
      return e ? eventView(e, d, { edit, setDay: (id, iso) => void setEventDay(id, iso), actions: (x) => (x.data.recurrence ?? "none") === "none" ? [{ label: "Delete Event", icon: "trash", onRun: () => void deleteEvent(x.id) }] : [] }) : null;
    }
    if (ref.kind === "waiting") {
      const w = waiting.find((x) => x.id === ref.id);
      const words = w && w.id === open.id ? replyWords(prompt ?? undefined, (iso) => day(iso, d.today)) : null;
      return w ? waitingView(w, d, { edit: () => onEdit(ref), ...(words ? { reply: { words, ...(prompt?.kind === "review" || prompt?.kind === "cannot_verify" ? { tone: "due" as const } : {}) } } : {}), ...(store && owner ? { settle: (x) => void settle(x), reopen: (x) => void reopen(x), change: (x) => setChanging(x) } : {}) }) : null;
    }
    if (ref.kind === "job") {
      const j = jobs?.jobs.find((x) => x.id === ref.id);
      return j ? jobView(j, jobs?.proof[j.id] ?? null, d, { edit: () => onEdit(ref) }) : null;
    }
    const p = d.people.find((x) => x.id === ref.id);
    return p ? personView(p, d, { edit, ...(personActions ? { actions: personActions } : {}) }) : null;
  };
  return <RecordSheet open={open} resolve={resolve} onClose={onClose} />;
}
