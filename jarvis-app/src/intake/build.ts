// THE AUTOMATIC INTAKE (Dave, 24 December 2026): "when an agent goes into HAiGEN there's a handful of things it automatically does initially,
// right away." And: "I don't see anybody going and looking at the schedule and then bringing it to my attention, ever. Stuff that's sitting
// idle, like I realized today I have a bunch of reminders I need to clear out."
//
// This is the reading. The database hands over his rows (migration 0093, `intake_rows`: private areas already out, a whitelist of fields),
// and this file turns them into the five blocks every assistant gets at check-in, with the SAME rules the app draws his day by: an event
// occurs when `occursOn` says so, a reminder runs when `runsOn` says so, a task is late when `urgencyFor` says so. One truth, two readers.
//
// What the team settled in the Room (Dot and P1, 24 December):
//   - A block that could not be read says UNAVAILABLE and why. Unavailable is never shown as empty.
//   - Every finding is keyed record + revision. An assistant answers each one; an answered finding is not handed out again until the
//     record changes. So four assistants never raise one thing four times.
//   - Nothing here deletes, completes, sends or widens a permission. It is a reading.
// Pure: no clock, no network, no storage. The gateway hands in the time.
import type { EventData, EventItem } from "../schedule/types";
import type { TaskData } from "../notes/types";
import type { TaskItem } from "../tasks/TasksService";
import { fmtTime, occursOn } from "../schedule/calendar";
import { durationOf, overlapsOn } from "../schedule/dayEdit";
import { urgencyFor } from "../tasks/grouping";
import { repeatRuleOf, scheduleKindOf, viewOf } from "../tasks/reminders";
import { INTAKE_HOW, INTAKE_SAYS } from "./words";

export { INTAKE_HOW };

export const INTAKE_VERSION = 1;
/** How many findings a block carries at a time. An URGENT finding is never held back by it (Dot's note, 24 December 2026: a cap must
 *  not hide the thirteenth late thing behind a count): every urgent one is in the first read, the rest fill what is left of twelve, and
 *  what did not fit is counted in `more` and read twelve at a time with `next`. Nothing is dropped, and a full block never reads as clear. */
export const BLOCK_CAP = 12;
export type BlockName = "now" | "late_and_due" | "idle" | "waiting_on_him";
const BLOCKS: readonly BlockName[] = ["now", "late_and_due", "idle", "waiting_on_him"];
/** Where a later read of one block starts: `"late_and_due:12"`. Anything else is no cursor. */
export function readCursor(after: unknown): { block: BlockName; from: number } | null {
  const m = typeof after === "string" ? /^([a-z_]+):(\d{1,5})$/.exec(after) : null;
  return m && (BLOCKS as readonly string[]).includes(m[1]!) ? { block: m[1] as BlockName, from: Number(m[2]) } : null;
}
/** Untouched this long is idle (the app's own Set Aside number, tasks/lifecycle.ts). */
export const IDLE_DAYS = 14;

export type FindingKind = "task" | "reminder" | "event" | "waiting" | "question" | "request" | "flag" | "clash";
export type Disposition = "looking" | "raised" | "handled" | "not_mine" | "later" | "no_action" | "unavailable";
export interface IntakeItem { id: string; type: "task" | "reminder" | "event" | "waiting"; rev: string; updated_at: string; data: Record<string, unknown> }
export interface IntakeWaiting { key: string; kind: "question" | "request" | "flag"; rev: string; at: string; title: string }
export interface IntakeAnswer { key: string; rev: string; disposition: Disposition; by: string; mine: boolean; until: string | null; expires_at: string | null; answered_at: string }
export interface IntakeRows {
  version: number; as_of: string; timezone: string | null; zone_from: "owner" | "assistant" | null;
  items: IntakeItem[]; more: boolean; waiting: IntakeWaiting[]; answers: IntakeAnswer[]; section: string[];
}
export interface Finding {
  key: string; rev: string; kind: FindingKind; title: string;
  /** When it happens or was due, in his own clock's words. */
  when?: string;
  /** Why it is in front of the assistant. */
  why: string;
  /** Another assistant is on it right now: leave it, unless that claim runs out. */
  held?: { by: string; disposition: Disposition };
  /** Never held back by the cap: happening now, a clash, late, missed today, trouble that needs his eye. */
  urgent?: true;
}
/** `more` is how many findings are not in this read; `next` is what to pass as `after` to read the following twelve. */
export interface Block { state: "ok" | "unavailable"; reason?: string; findings: Finding[]; more: number; settled: number; next?: string }
export interface Intake {
  version: number; as_of: string; timezone: string | null;
  blocks: { now: Block; late_and_due: Block; idle: Block; waiting_on_him: Block };
  yours: string[];
  /** The fixed routine, said every time. */
  how: string[];
}

/** The wall clock in a zone: his date and his time of day. Null for a zone this runtime does not know. */
export function wallClock(ms: number, tz: string): { date: string; time: string } | null {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const date = `${get("year")}-${get("month")}-${get("day")}`;
    const time = `${get("hour")}:${get("minute")}`;
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) ? { date, time } : null;
  } catch { return null; }
}

const DAY = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{2}:\d{2}$/;
const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const clock = (hm: string) => { const t = fmtTime(hm); return `${t.time} ${t.ap}`; };
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
const one = (s: unknown, max = 160) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const days = (n: number) => `${n} Day${n === 1 ? "" : "s"}`;

/** What an answer does to a finding: gone from the list, shown as held, or shown as new. */
function standing(f: Finding, answers: Map<string, IntakeAnswer>): "show" | "settled" | Finding {
  const a = answers.get(f.key);
  if (!a || a.rev !== f.rev) return "show";
  if (a.disposition === "looking") return a.mine ? "show" : { ...f, held: { by: a.by, disposition: a.disposition } };
  if (a.disposition === "not_mine") return a.mine ? "settled" : "show";
  if (a.disposition === "unavailable") return "show";
  return "settled";
}

function block(name: BlockName, found: Finding[], answers: Map<string, IntakeAnswer>, page: { block: BlockName; from: number } | null): Block {
  const out: Finding[] = [];
  let settled = 0;
  for (const f of found) {
    const s = standing(f, answers);
    if (s === "settled") settled++;
    else out.push(s === "show" ? f : s);
  }
  // Every urgent finding, in the order found, then the rest up to twelve in all. What did not fit waits behind `next`, in order.
  const urgent = out.filter((f) => f.urgent), rest = out.filter((f) => !f.urgent);
  const room = Math.max(0, BLOCK_CAP - urgent.length);
  if (page && page.block === name) {
    // A later read: the rest only, twelve at a time, from where the read before it stopped. Past the end is empty, with nothing more.
    const from = Math.max(room, page.from), slice = rest.slice(from, from + BLOCK_CAP), left = Math.max(0, rest.length - from - slice.length);
    return { state: "ok", findings: slice, more: left, settled, ...(left > 0 ? { next: `${name}:${from + slice.length}` } : {}) };
  }
  const left = Math.max(0, rest.length - room);
  return { state: "ok", findings: [...urgent, ...rest.slice(0, room)], more: left, settled, ...(left > 0 ? { next: `${name}:${room}` } : {}) };
}
const unavailable = (reason: string): Block => ({ state: "unavailable", reason, findings: [], more: 0, settled: 0 });

const asEvent = (i: IntakeItem): EventItem | null => {
  const d = i.data as Partial<EventData>;
  return typeof d.title === "string" && typeof d.date === "string" && ISO_DATE.test(d.date) && typeof d.start === "string" && HM.test(d.start) ? { id: i.id, data: d as EventData } : null;
};
const asTask = (i: IntakeItem): TaskItem => ({ id: i.id, data: { done: false, ...(i.data as object) } as TaskData } as TaskItem);

export function buildIntake(rows: IntakeRows, nowMs: number, after?: unknown): Intake {
  const page = readCursor(after);
  const answers = new Map(rows.answers.map((a) => [a.key, a]));
  const rev = new Map(rows.items.map((i) => [i.id, i.rev]));
  const wall = rows.timezone ? wallClock(nowMs, rows.timezone) : null;
  const cut = rows.more ? INTAKE_SAYS.cut : undefined;
  const events = rows.items.filter((i) => i.type === "event").map(asEvent).filter((e): e is EventItem => e !== null);
  const tasks = rows.items.filter((i) => i.type === "task");
  const reminders = rows.items.filter((i) => i.type === "reminder");

  // NOW: the next 24 hours on his own clock, clashes included. Without his time zone there is no "today", so it is not guessed.
  let now: Block, late: Block;
  if (!wall) {
    const why = rows.timezone ? INTAKE_SAYS.zoneOdd : INTAKE_SAYS.zoneUnknown;
    now = unavailable(why);
    late = unavailable(why);
  } else {
    const today = wall.date, tomorrow = addDays(today, 1), nowMin = toMin(wall.time);
    const found: Finding[] = [];
    const upcoming = (date: string, word: string, keep: (startMin: number, endMin: number) => boolean) => {
      for (const e of events.filter((x) => occursOn(x.data, date)).sort((a, b) => a.data.start.localeCompare(b.data.start))) {
        const start = toMin(e.data.start), end = start + durationOf(e.data);
        if (!keep(start, end)) continue;
        const leave = typeof e.data.travelMin === "number" && e.data.travelMin > 0 && start - e.data.travelMin >= 0 ? ` · Leave by ${clock(`${String(Math.floor((start - e.data.travelMin) / 60)).padStart(2, "0")}:${String((start - e.data.travelMin) % 60).padStart(2, "0")}`)}` : "";
        found.push({ key: `event:${e.id}`, rev: rev.get(e.id) ?? "", kind: "event", title: one(e.data.title), when: `${word} ${clock(e.data.start)}${leave}`, why: date === today && start <= nowMin ? "Happening Now" : "On His Schedule", ...(date === today && start <= nowMin ? { urgent: true as const } : {}) });
      }
    };
    upcoming(today, "Today", (_s, end) => end > nowMin);
    upcoming(tomorrow, "Tomorrow", (start) => start < nowMin);
    for (const [date, word] of [[today, "Today"], [tomorrow, "Tomorrow"]] as const) {
      for (const o of overlapsOn(events, date)) {
        const [a, b] = [o.a.id, o.b.id].sort();
        found.unshift({ key: `clash:${a}+${b}`, rev: `${rev.get(a!) ?? ""}+${rev.get(b!) ?? ""}`, kind: "clash", title: `${one(o.a.data.title, 70)} and ${one(o.b.data.title, 70)}`, when: `${word} ${clock(o.b.data.start)}`, why: `Overlap by ${o.byMin} Min`, urgent: true });
      }
    }
    for (const r of reminders) {
      const v = viewOf(asTask(r), today, wall.time);
      if (v && !v.done && !v.unscheduled && !v.missed) found.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", title: one(v.text), when: `Today ${clock(v.time)}`, why: "Reminder Still to Come" });
    }
    now = block("now", found, answers, page);

    // LATE AND DUE: by the same rule the task list uses. A daily that slipped is today's, never late.
    const due: (Finding & { rank: number })[] = [];
    for (const t of tasks) {
      const d = asTask(t).data;
      if (typeof d.due !== "string" || !ISO_DATE.test(d.due)) continue;
      const u = urgencyFor(d, today);
      if (!u || (u.kind !== "overdue" && u.kind !== "today")) continue;
      const lateBy = daysBetween(d.due, today);
      due.push({ key: `task:${t.id}`, rev: t.rev, kind: "task", title: one(d.text), when: u.kind === "overdue" ? `Due ${d.due}` : "Due Today", why: u.kind === "overdue" ? `Late ${days(lateBy)}` : "Due Today", rank: u.kind === "overdue" ? -lateBy : 1, ...(u.kind === "overdue" ? { urgent: true as const } : {}) });
    }
    for (const r of reminders) {
      const v = viewOf(asTask(r), today, wall.time);
      if (v && v.missed && !v.letGo) due.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", title: one(v.text), when: `Today ${clock(v.time)}`, why: "Missed Today", rank: 0, urgent: true });
    }
    late = block("late_and_due", due.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...f }) => f), answers, page);
  }

  // IDLE: what has sat untouched. Needs no clock of his: it is counted from when the record last changed.
  const idle: (Finding & { age: number })[] = [];
  const age = (iso: string) => Math.floor((nowMs - Date.parse(iso)) / DAY);
  for (const t of tasks) {
    const d = asTask(t).data;
    const a = age(t.updated_at);
    if (!(a >= IDLE_DAYS) || d.due || d.recurrence) continue;
    idle.push({ key: `task:${t.id}`, rev: t.rev, kind: "task", title: one(d.text), why: `Untouched ${days(a)} · No Date`, age: a });
  }
  for (const r of reminders) {
    const info = asTask(r).data.reminder;
    if (!info) continue;
    const a = age(r.updated_at);
    const rule = repeatRuleOf(info);
    const today = wall?.date ?? new Date(nowMs).toISOString().slice(0, 10);
    // A one-time reminder whose day has gone, never ticked: the pile he said he needs to clear out.
    const spent = rule.kind === "once" && typeof info.startDate === "string" && ISO_DATE.test(info.startDate) && daysBetween(info.startDate, today) >= 2 && info.lastDone !== info.startDate;
    if (spent) idle.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", title: one(r.data.text), when: `Was for ${info.startDate}`, why: "Its Day Passed · Never Done", age: daysBetween(info.startDate!, today) });
    else if (info.paused && a >= IDLE_DAYS) idle.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", title: one(r.data.text), why: `Paused ${days(a)}`, age: a });
    else if (scheduleKindOf(info) === "unscheduled" && a >= IDLE_DAYS) idle.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", title: one(r.data.text), why: `Untouched ${days(a)} · No Time`, age: a });
  }
  for (const w of rows.items.filter((i) => i.type === "waiting")) {
    const started = typeof w.data.startedAt === "string" ? age(w.data.startedAt) : NaN;
    const follow = typeof w.data.followUpOn === "string" && ISO_DATE.test(w.data.followUpOn) ? w.data.followUpOn : null;
    const today = wall?.date ?? new Date(nowMs).toISOString().slice(0, 10);
    if (!(started >= IDLE_DAYS) || (follow && follow > today)) continue;
    idle.push({ key: `waiting:${w.id}`, rev: w.rev, kind: "waiting", title: one(w.data.title), when: one(w.data.counterpartyDisplay, 60) || undefined, why: `Waiting ${days(started)}`, age: started });
  }
  const idleBlock = block("idle", idle.sort((a, b) => b.age - a.age).map(({ age: _age, ...f }) => f), answers, page);

  // WAITING ON HIM: his questions, his approvals, trouble that needs his eye.
  const waiting = block("waiting_on_him", rows.waiting.map((w): Finding => ({ key: w.key, rev: w.rev, kind: w.kind, title: one(w.title), why: w.kind === "question" ? "A Question for Him" : w.kind === "request" ? "Waiting on His OK" : "Needs His Eye",
    ...(w.kind === "flag" ? { urgent: true as const } : {}) })), answers, page);

  for (const b of [now, late, idleBlock]) if (cut && b.state === "ok") b.reason = cut;
  return { version: INTAKE_VERSION, as_of: rows.as_of, timezone: rows.timezone, blocks: { now, late_and_due: late, idle: idleBlock, waiting_on_him: waiting }, yours: rows.section.map((l) => one(l)).filter(Boolean).slice(0, 6), how: INTAKE_HOW };
}

/** What the database handed over, checked before it is trusted. Anything else is "could not be read". */
export function readRows(data: unknown): IntakeRows | { blocked: string } | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (typeof d.blocked === "string") return { blocked: d.blocked };
  if (d.version !== 1 || typeof d.as_of !== "string" || !Array.isArray(d.items) || !Array.isArray(d.waiting) || !Array.isArray(d.answers)) return null;
  const items = (d.items as unknown[]).filter((i): i is IntakeItem => !!i && typeof i === "object" && typeof (i as IntakeItem).id === "string" && typeof (i as IntakeItem).rev === "string"
    && typeof (i as IntakeItem).updated_at === "string" && ["task", "reminder", "event", "waiting"].includes((i as IntakeItem).type) && !!(i as IntakeItem).data && typeof (i as IntakeItem).data === "object");
  const waiting = (d.waiting as unknown[]).filter((w): w is IntakeWaiting => !!w && typeof w === "object" && typeof (w as IntakeWaiting).key === "string" && typeof (w as IntakeWaiting).rev === "string" && ["question", "request", "flag"].includes((w as IntakeWaiting).kind));
  const answers = (d.answers as unknown[]).filter((a): a is IntakeAnswer => !!a && typeof a === "object" && typeof (a as IntakeAnswer).key === "string" && typeof (a as IntakeAnswer).rev === "string" && typeof (a as IntakeAnswer).disposition === "string");
  return { version: 1, as_of: d.as_of, timezone: typeof d.timezone === "string" && d.timezone ? d.timezone : null, zone_from: d.zone_from === "owner" || d.zone_from === "assistant" ? d.zone_from : null,
    items, more: d.more === true, waiting, answers, section: Array.isArray(d.section) ? (d.section as unknown[]).filter((l): l is string => typeof l === "string") : [] };
}

/** For the gateway: the rows as the database handed them, to what an assistant reads. A refusal is said plainly; junk is unavailable. */
export function intakeFromRows(data: unknown, nowMs: number, after?: unknown): Intake | { state: "off" | "unavailable"; reason: string } {
  const rows = readRows(data);
  if (!rows) return { state: "unavailable", reason: INTAKE_SAYS.unreadable };
  if ("blocked" in rows) return { state: "off", reason: rows.blocked === "day" ? INTAKE_SAYS.dayOff : INTAKE_SAYS.readOff };
  return buildIntake(rows, nowMs, after);
}
