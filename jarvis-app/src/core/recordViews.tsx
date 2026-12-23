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
import { useTasks, useSchedule, usePeople } from "../data/NotesProvider";
import { todayISO } from "../tasks/grouping";
import { blockerOf } from "../tasks/startAction";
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
  doors?: (t: TaskItem) => RecordView["doors"];
  openSource?: ((s: Source) => (() => void) | undefined) | undefined;
}

export function taskView(t: TaskItem, d: RecordData, h: TaskHooks): RecordView {
  const x = t.data;
  const late = !x.done && !!x.due && x.due < d.today;
  const facts: RecordFact[] = [];
  if (x.done) facts.push({ label: "State", value: "Done", mark: lineMark("check"), tone: "good" });
  if (x.due) facts.push({ label: late ? "Late" : "Due", value: day(x.due, d.today), mark: lineMark("calendar"), ...(late ? { tone: "late" as const } : {}) });
  if (x.reminder?.time) facts.push({ label: "Reminder", value: clock(x.reminder.time), mark: lineMark("bell") });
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
    kind: "task", id: t.id, title: titleCase(x.text), facts, notes: x.notes?.trim() || undefined, edit: () => h.edit(t.id),
    primary: start ?? done,
    actions: [...(start && done ? [done] : []), ...(h.actions?.(t) ?? [])],
    checks: steps.length ? { title: "Checklist", items: steps.map(({ s, index }) => ({ text: s.text, done: s.done, onToggle: h.toggleStep ? () => h.toggleStep!(t.id, index, !s.done) : undefined })) } : undefined,
    related, doors: h.doors?.(t) ?? [],
  };
}

export interface EventHooks {
  edit: (id: string) => void;
  toggleTask?: (id: string) => void;
  actions?: (e: EventItem) => RecordAction[];
  doors?: (e: EventItem) => RecordView["doors"];
  openSource?: ((s: Source) => (() => void) | undefined) | undefined;
}

/** The meeting link, when it is one a tap may open. */
export function joinUrl(url: string | undefined): string | null { const u = url?.trim() ?? ""; return /^https?:\/\//i.test(u) ? u : null; }

export function eventView(e: EventItem, d: RecordData, h: EventHooks, occurrence?: string): RecordView {
  const x = e.data;
  const facts: RecordFact[] = [{ label: "When", value: day(occurrence ?? x.date, d.today), mark: lineMark("calendar") }];
  if (x.start) facts.push({ label: "Time", value: fmtRange(x.start, x.end), mark: lineMark("clock") });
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
    kind: "event", id: e.id, title: titleCase(x.title), facts, notes: x.notes?.trim() || undefined, edit: () => h.edit(e.id),
    primary: join ? { label: "Join Meeting", icon: "globe", onRun: () => { window.open(join, "_blank", "noopener,noreferrer"); } } : undefined,
    actions: h.actions?.(e) ?? [],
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
  const soon = d.events.filter((e) => e.data.personId === p.id && e.data.date >= d.today).sort((a, b) => a.data.date.localeCompare(b.data.date)).slice(0, 3);
  const open = d.tasks.filter((t) => t.data.personId === p.id && !t.data.done).slice(0, 5);
  return {
    kind: "person", id: p.id, title: x.name, facts, notes: x.notes?.trim() || undefined, edit: () => h.edit(p.id),
    actions: h.actions?.(p) ?? [],
    related: [
      ...open.map((t) => ({ ref: { kind: "task" as const, id: t.id }, title: titleCase(t.data.text), why: "Still Open" })),
      ...soon.map((e) => ({ ref: { kind: "event" as const, id: e.id }, title: titleCase(e.data.title), why: day(e.data.date, d.today) })),
    ],
    doors: h.doors?.(p) ?? [],
  };
}
/** A birthday, stored as a full date or as month and day only. */
function weekdayless(b: string): string {
  const m = /(\d{2})-(\d{2})$/.exec(b);
  return m ? new Date(2000, Number(m[1]) - 1, Number(m[2])).toLocaleDateString(undefined, { month: "long", day: "numeric" }) : b;
}

/** THE SHEET ON ITS OWN, for a page that holds none of these services (the conversation). It reads the record, does the two things every
 *  task can have done to it (done, tomorrow) with Undo, and hands Edit back as the kind and the id. */
export function RecordDoor({ open, onEdit, onClose }: { open: RecordRef; onEdit: (ref: RecordRef) => void; onClose: () => void }): ReactNode {
  const tasks = useTasks(), schedule = useSchedule(), people = usePeople();
  const [d, setD] = useState<RecordData | null>(null);
  const read = useCallback(async () => {
    const [t, e, p] = await Promise.all([tasks.listTasks(), schedule.listEvents(), people.list()]);
    setD({ today: todayISO(), tasks: t, events: e, people: p });
  }, [tasks, schedule, people]);
  useEffect(() => { void attemptWrite(read); }, [read]);
  if (!d) return null;
  const say = (message: string, back: () => Promise<boolean>) => showToast({ message, actionLabel: "Undo", onAction: async () => { await back(); } });
  const toggle = async (id: string) => {
    const before = await tasks.task(id);
    if (!before) return;
    if (!(await attemptWrite(async () => { if (!(await tasks.toggleDone(id))) throw new Error("not written"); }))) return;
    say(before.done ? "Task Reopened" : "Task Completed", () => attemptWrite(() => tasks.restoreCompletion(id, before)));
  };
  const tomorrow = async (t: TaskItem) => {
    const was = t.data.due ?? null;
    if (await attemptWrite(() => tasks.setDue(t.id, addDays(d.today, 1)))) say("Moved to Tomorrow", () => attemptWrite(() => tasks.setDue(t.id, was)));
  };
  const resolve = (ref: RecordRef): RecordView | null => {
    const edit = () => { askEditor(ref.kind, ref.id); onEdit(ref); };
    if (ref.kind === "task") {
      const t = d.tasks.find((x) => x.id === ref.id);
      return t ? taskView(t, d, { edit, toggle: (id) => void toggle(id), actions: (x) => x.data.done ? [] : [{ label: "Move to Tomorrow", icon: "calendar", onRun: () => void tomorrow(x) }] }) : null;
    }
    if (ref.kind === "event") { const e = d.events.find((x) => x.id === ref.id); return e ? eventView(e, d, { edit }) : null; }
    const p = d.people.find((x) => x.id === ref.id);
    return p ? personView(p, d, { edit }) : null;
  };
  return <RecordSheet open={open} resolve={resolve} onClose={onClose} />;
}
