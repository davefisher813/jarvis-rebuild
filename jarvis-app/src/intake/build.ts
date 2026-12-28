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
//
// WHAT MATTERS, FIRST (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and
// idle or due items, and surfaces what matters"). The four blocks are everything there is; `first` is the order to take it in, across all of
// them, and a `pile` is what only sits, said once ("9 Old Reminders, Never Done") and not nine times. An assistant that comes in by any other
// door than check-in is handed those with its first call (entryOf), and reads the blocks when it wants them.
// Pure: no clock, no network, no storage. The gateway hands in the time.
import type { EventData, EventItem } from "../schedule/types";
import type { TaskData } from "../notes/types";
import type { TaskItem } from "../tasks/TasksService";
import { fmtTime, occursOn } from "../schedule/calendar";
import { durationOf, overlapsOn } from "../schedule/dayEdit";
import { urgencyFor } from "../tasks/grouping";
import { dayGoneBy, scheduleKindOf, viewOf } from "../tasks/reminders";
import { fingerprint } from "./mark";
import { ENTRY_HOW, INTAKE_HOW, INTAKE_SAYS, PILE_SAYS, RAISED_SAYS } from "./words";

export { ENTRY_HOW, INTAKE_HOW };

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
/** How many `first` holds, and how many of one kind and one cause are a pile. */
export const FIRST_CAP = 6;
export const PILE_MIN = 3;
/** What an assistant raised is told where it stands for this long. */
export const RAISED_DAYS = 3;
const RAISED_CAP = 8;

export type FindingKind = "task" | "reminder" | "event" | "waiting" | "question" | "request" | "flag" | "clash";
export type Disposition = "looking" | "raised" | "handled" | "not_mine" | "later" | "no_action" | "unavailable";
export interface IntakeItem { id: string; type: "task" | "reminder" | "event" | "waiting"; rev: string; updated_at: string; data: Record<string, unknown> }
export interface IntakeWaiting { key: string; kind: "question" | "request" | "flag"; rev: string; at: string; title: string }
export interface IntakeAnswer { key: string; rev: string; disposition: Disposition; by: string; mine: boolean; until: string | null; expires_at: string | null; answered_at: string }
export interface IntakeRows {
  version: number; as_of: string; timezone: string | null; zone_from: "owner" | "assistant" | null;
  items: IntakeItem[]; more: boolean; waiting: IntakeWaiting[]; answers: IntakeAnswer[]; section: string[];
}
/** `rev` is the record's revision, and for a thing that belongs to one day that day after it ("…@2026-12-27"): this Tuesday's practice answered is
 *  not next Tuesday's, and pills missed today are not the ones missed yesterday. Without the day a weekly event was handed over once and never again. */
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
/** Why a finding is there, in one word. What shares a kind and a cause, three or more, is a pile. */
export type Cause = "clash" | "on_now" | "next" | "missed" | "late" | "due" | "no_date" | "spent" | "paused" | "no_time" | "old" | "question" | "request" | "flag";
/** Several things of his that sit for the same reason, as the one thing they are. `rev` names exactly these at exactly these revisions, so an
 *  answer for the pile is never an answer for something that joined it since. */
export interface Pile { key: string; rev: string; count: number; say: string; names: string[] }
export interface First extends Finding { block: BlockName }
/** Something this assistant put to him, and where it stands now, read from his records. Three or more of one kind that stand alike are one line. */
export interface RaisedStands { said: string; at: string; now: string; key?: string; count?: number }
export interface Intake {
  version: number; as_of: string; timezone: string | null;
  /** What matters, in order, across the blocks. Each one is in its block too. */
  first: First[];
  piles: Pile[];
  blocks: { now: Block; late_and_due: Block; idle: Block; waiting_on_him: Block };
  /** What you raised in the last three days, and where it stands. */
  raised: RaisedStands[];
  yours: string[];
  /** The fixed routine, said every time. */
  how: string[];
}

/** THE SHORT ONE, for an assistant that came in by any door but check-in: what matters, how much more there is, and how to read it. */
export interface EntryIntake {
  version: number; as_of: string; timezone: string | null;
  /** Always true: everything is read with `intake`. */
  short: true;
  first: First[]; piles: Pile[];
  /** What stands open in each block, or why that block could not be read. */
  counts: Record<BlockName, number | string>;
  /** Said when not every record was read. */
  cut?: string;
  raised: RaisedStands[]; yours: string[]; how: string[];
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
/** One line of it. What is too long ends at a word and says so: a title cut off inside one reads as a mistake. The server's own cut is 160 too, so one as long as
 *  that has been through it already. */
const one = (s: unknown, max = 160) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length < max ? t : t.slice(0, max - 1).replace(/[\s,;:.]+\S*$/, "") + "…";
};
const days = (n: number) => `${n} Day${n === 1 ? "" : "s"}`;

/** A finding with why it is one, which nobody is handed: `first` and the piles are made from it. */
type Found = Finding & { cause: Cause };
const bare = ({ cause: _cause, ...f }: Found): Finding => f;

/** What an answer does to a finding: gone from the list, shown as held, or shown as new. */
function standing(f: Found, answers: Map<string, IntakeAnswer>): "show" | "settled" | Found {
  const a = answers.get(f.key);
  if (!a || a.rev !== f.rev) return "show";
  if (a.disposition === "looking") return a.mine ? "show" : { ...f, held: { by: a.by, disposition: a.disposition } };
  if (a.disposition === "not_mine") return a.mine ? "settled" : "show";
  if (a.disposition === "unavailable") return "show";
  return "settled";
}
/** What is still open for this assistant, in the order found, and how many are settled. */
function stillOpen(found: readonly Found[], answers: Map<string, IntakeAnswer>): { open: Found[]; settled: number } {
  const open: Found[] = [];
  let settled = 0;
  for (const f of found) {
    const s = standing(f, answers);
    if (s === "settled") settled++;
    else open.push(s === "show" ? f : s);
  }
  return { open, settled };
}

function block(name: BlockName, { open, settled }: { open: Found[]; settled: number }, page: { block: BlockName; from: number } | null): Block {
  const out = open.map(bare);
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

/** His day as the rows hold it: every finding there is, block by block, before anybody's answer is looked at. `noClock`: why the two blocks that
 *  need his own clock could not be read. */
interface Day { noClock: string | null; found: Record<BlockName, Found[]> }
/** A thing that belongs to one day carries it in its revision (Finding). */
const onDay = (rev: string, date: string, what = "") => `${rev}@${date}${what}`;

function readDay(rows: IntakeRows, nowMs: number): Day {
  const rev = new Map(rows.items.map((i) => [i.id, i.rev]));
  const wall = rows.timezone ? wallClock(nowMs, rows.timezone) : null;
  const events = rows.items.filter((i) => i.type === "event").map(asEvent).filter((e): e is EventItem => e !== null);
  const tasks = rows.items.filter((i) => i.type === "task");
  const reminders = rows.items.filter((i) => i.type === "reminder");

  // NOW: the next 24 hours on his own clock, clashes included. Without his time zone there is no "today", so it is not guessed.
  let noClock: string | null = null;
  const now: Found[] = [];
  let late: Found[] = [];
  if (!wall) noClock = rows.timezone ? INTAKE_SAYS.zoneOdd : INTAKE_SAYS.zoneUnknown;
  else {
    const today = wall.date, tomorrow = addDays(today, 1), nowMin = toMin(wall.time);
    const upcoming = (date: string, word: string, keep: (startMin: number, endMin: number) => boolean) => {
      for (const e of events.filter((x) => occursOn(x.data, date)).sort((a, b) => a.data.start.localeCompare(b.data.start))) {
        const start = toMin(e.data.start), end = start + durationOf(e.data);
        if (!keep(start, end)) continue;
        const leave = typeof e.data.travelMin === "number" && e.data.travelMin > 0 && start - e.data.travelMin >= 0 ? ` · Leave by ${clock(`${String(Math.floor((start - e.data.travelMin) / 60)).padStart(2, "0")}:${String((start - e.data.travelMin) % 60).padStart(2, "0")}`)}` : "";
        const on = date === today && start <= nowMin;
        now.push({ key: `event:${e.id}`, rev: onDay(rev.get(e.id) ?? "", date), kind: "event", cause: on ? "on_now" : "next", title: one(e.data.title), when: `${word} ${clock(e.data.start)}${leave}`, why: on ? "Happening Now" : "On His Schedule", ...(on ? { urgent: true as const } : {}) });
      }
    };
    upcoming(today, "Today", (_s, end) => end > nowMin);
    upcoming(tomorrow, "Tomorrow", (start) => start < nowMin);
    for (const [date, word] of [[today, "Today"], [tomorrow, "Tomorrow"]] as const) {
      for (const o of overlapsOn(events, date)) {
        const [a, b] = [o.a.id, o.b.id].sort();
        now.unshift({ key: `clash:${a}+${b}`, rev: onDay(`${rev.get(a!) ?? ""}+${rev.get(b!) ?? ""}`, date), kind: "clash", cause: "clash", title: `${one(o.a.data.title, 70)} and ${one(o.b.data.title, 70)}`, when: `${word} ${clock(o.b.data.start)}`, why: `Overlap by ${o.byMin} Min`, urgent: true });
      }
    }
    for (const r of reminders) {
      const v = viewOf(asTask(r), today, wall.time);
      if (v && !v.done && !v.unscheduled && !v.missed) now.push({ key: `reminder:${r.id}`, rev: onDay(r.rev, today), kind: "reminder", cause: "next", title: one(v.text), when: `Today ${clock(v.time)}`, why: "Reminder Still to Come" });
    }

    // LATE AND DUE: by the same rule the task list uses. A daily that slipped is today's, never late.
    const due: (Found & { rank: number })[] = [];
    for (const t of tasks) {
      const d = asTask(t).data;
      if (typeof d.due !== "string" || !ISO_DATE.test(d.due)) continue;
      const u = urgencyFor(d, today);
      if (!u || (u.kind !== "overdue" && u.kind !== "today")) continue;
      const lateBy = daysBetween(d.due, today), over = u.kind === "overdue";
      due.push({ key: `task:${t.id}`, rev: over ? t.rev : onDay(t.rev, today), kind: "task", cause: over ? "late" : "due", title: one(d.text), when: over ? `Due ${d.due}` : "Due Today", why: over ? `Late ${days(lateBy)}` : "Due Today", rank: over ? -lateBy : 1, ...(over ? { urgent: true as const } : {}) });
    }
    for (const r of reminders) {
      const v = viewOf(asTask(r), today, wall.time);
      // Answered this morning while it was still to come is not an answer for having missed it.
      if (v && v.missed && !v.letGo) due.push({ key: `reminder:${r.id}`, rev: onDay(r.rev, today, "/missed"), kind: "reminder", cause: "missed", title: one(v.text), when: `Today ${clock(v.time)}`, why: "Missed Today", rank: 0, urgent: true });
    }
    late = due.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...f }) => f);
  }

  // IDLE: what has sat untouched. Needs no clock of his: it is counted from when the record last changed.
  const idle: (Found & { age: number })[] = [];
  const age = (iso: string) => Math.floor((nowMs - Date.parse(iso)) / DAY);
  const today = wall?.date ?? new Date(nowMs).toISOString().slice(0, 10);
  for (const t of tasks) {
    const d = asTask(t).data;
    const a = age(t.updated_at);
    if (!(a >= IDLE_DAYS) || d.due || d.recurrence) continue;
    idle.push({ key: `task:${t.id}`, rev: t.rev, kind: "task", cause: "no_date", title: one(d.text), why: `Untouched ${days(a)} · No Date`, age: a });
  }
  for (const r of reminders) {
    const info = asTask(r).data.reminder;
    if (!info) continue;
    const a = age(r.updated_at);
    // Finished outright is off the reminder pages altogether (tasks/reminders.ts, homeSections), so it does not sit.
    if (r.data.done === true) continue;
    // A one-time reminder whose day has gone, never ticked: the pile he said he needs to clear out (until 27 December 2026 one he ticked days later stood
    // here as never done for good).
    const spent = dayGoneBy(info, today);
    if (spent) idle.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", cause: "spent", title: one(r.data.text), when: `Was for ${spent}`, why: "Its Day Passed · Never Done", age: daysBetween(spent, today) });
    else if (info.paused && a >= IDLE_DAYS) idle.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", cause: "paused", title: one(r.data.text), why: `Paused ${days(a)}`, age: a });
    else if (scheduleKindOf(info) === "unscheduled" && a >= IDLE_DAYS) idle.push({ key: `reminder:${r.id}`, rev: r.rev, kind: "reminder", cause: "no_time", title: one(r.data.text), why: `Untouched ${days(a)} · No Time`, age: a });
  }
  for (const w of rows.items.filter((i) => i.type === "waiting")) {
    const started = typeof w.data.startedAt === "string" ? age(w.data.startedAt) : NaN;
    const follow = typeof w.data.followUpOn === "string" && ISO_DATE.test(w.data.followUpOn) ? w.data.followUpOn : null;
    if (!(started >= IDLE_DAYS) || (follow && follow > today)) continue;
    idle.push({ key: `waiting:${w.id}`, rev: w.rev, kind: "waiting", cause: "old", title: one(w.data.title), when: one(w.data.counterpartyDisplay, 60) || undefined, why: `Waiting ${days(started)}`, age: started });
  }

  // WAITING ON HIM: his questions, his approvals, trouble that needs his eye.
  const waiting = rows.waiting.map((w): Found => ({ key: w.key, rev: w.rev, kind: w.kind, cause: w.kind, title: one(w.title), why: w.kind === "question" ? "A Question for Him" : w.kind === "request" ? "Waiting on His OK" : "Needs His Eye",
    ...(w.kind === "flag" ? { urgent: true as const } : {}) }));

  return { noClock, found: { now, late_and_due: late, idle: idle.sort((a, b) => b.age - a.age).map(({ age: _age, ...f }) => f), waiting_on_him: waiting } };
}

/** The order what matters is taken in: what is wrong on his calendar and what he is in the middle of, trouble, what was missed, what is late, what
 *  waits on his word, what is due, what is next. What only sits comes last. */
const ORDER: readonly Cause[] = ["clash", "on_now", "flag", "missed", "late", "question", "request", "due", "next", "spent", "old", "no_date", "no_time", "paused"];
/** What is one thing once there are three of it. Two clashes are two problems; nine reminders whose day has gone are one. */
const PILED: ReadonlySet<Cause> = new Set(["missed", "late", "spent", "old", "no_date", "no_time", "paused"]);

/** What is free to take: open, and nobody else is on it. */
const free = (open: Record<BlockName, Found[]>): (Found & { block: BlockName })[] => BLOCKS.flatMap((b) => open[b].filter((f) => !f.held).map((f) => ({ ...f, block: b })));

function pilesOf(open: Record<BlockName, Found[]>): { pile: Pile; of: Found[] }[] {
  const by = new Map<string, Found[]>();
  for (const f of free(open)) if (PILED.has(f.cause)) by.set(`${f.kind}.${f.cause}`, [...(by.get(`${f.kind}.${f.cause}`) ?? []), f]);
  return [...by].filter(([, of]) => of.length >= PILE_MIN).sort(([, x], [, y]) => ORDER.indexOf(x[0]!.cause) - ORDER.indexOf(y[0]!.cause))
    .map(([name, of]) => ({ of, pile: { key: `pile:${name}`, rev: fingerprint(of), count: of.length, say: (PILE_SAYS[name] ?? PILE_SAYS.other!)(of.length), names: of.slice(0, 5).map((f) => f.title) } }));
}

/** What matters, across the blocks. Every urgent one is here by name or stands in a pile that is counted (Dot's note: a cap never hides an urgent
 *  thing), then the rest up to six in all. Of a pile the two that lead it are named. */
function firstOf(open: Record<BlockName, Found[]>, piles: readonly { of: Found[] }[]): First[] {
  const piled = new Set(piles.flatMap((p) => p.of.slice(2).map((f) => f.key))), sits = new Set(piles.filter((p) => !p.of[0]!.urgent).flatMap((p) => p.of.map((f) => f.key)));
  const list = free(open).filter((f) => !piled.has(f.key) && !sits.has(f.key)).sort((x, y) => ORDER.indexOf(x.cause) - ORDER.indexOf(y.cause));
  const urgent = list.filter((f) => f.urgent), rest: typeof list = [], of = new Map<string, number>();
  for (const f of list.filter((x) => !x.urgent)) {
    const n = of.get(f.cause) ?? 0;
    if (urgent.length + rest.length >= FIRST_CAP) break;
    if (n < (f.cause === "next" ? 2 : 3)) { rest.push(f); of.set(f.cause, n + 1); }
  }
  return [...urgent, ...rest].map(({ block: b, ...f }) => ({ ...bare(f), block: b }));
}

/** What this assistant raised lately, and where each stands. `left`: the ones he took off his list himself, or null when that could not be read.
 *  It is read from the records and never guessed: what cannot be told apart is said as what it is. */
function raisedOf(rows: IntakeRows, nowMs: number, left: ReadonlySet<string> | null): RaisedStands[] {
  const at = new Map(rows.items.map((i) => [i.id, i])), waits = new Map(rows.waiting.map((w) => [w.key, w]));
  const name = (i: IntakeItem | undefined) => one(i?.data.text ?? i?.data.title);
  const wall = rows.timezone ? wallClock(nowMs, rows.timezone) : null;
  const all = rows.answers.filter((a) => a.mine && a.disposition === "raised" && nowMs - Date.parse(a.answered_at) < RAISED_DAYS * DAY).map((a) => {
    const [kind, ids = ""] = a.key.split(":") as [FindingKind, string], items = ids.split("+").map((id) => at.get(id)), [plain, day = ""] = a.rev.split("@");
    const w = waits.get(a.key), said = w ? one(w.title) : items.map(name).filter(Boolean).join(" and ");
    const there = w ? w.rev : items.every((i) => !!i) ? items.map((i) => i!.rev).join("+") : null;
    const stands = (): string => {
      if (there === null) return rows.more && !w ? RAISED_SAYS.unread : RAISED_SAYS.gone;
      if (there !== plain) return kind === "reminder" && wall && viewOf(asTask(items[0]!), wall.date, wall.time)?.done ? RAISED_SAYS.done : RAISED_SAYS.changed;
      // It was about one day, and that day has gone by: a clash is over with it, a task that was due is still there and late.
      if (wall && day && day.slice(0, 10) < wall.date) return kind === "task" ? RAISED_SAYS.wentBy : RAISED_SAYS.over;
      return left?.has(a.key) ? RAISED_SAYS.left : left ? RAISED_SAYS.open : RAISED_SAYS.same;
    };
    return { key: a.key, kind, at: a.answered_at, said: said || RAISED_SAYS.unnamed(kind), now: stands() };
  }).sort((x, y) => y.at.localeCompare(x.at));
  const out: RaisedStands[] = [], done = new Set<string>();
  for (const r of all) {
    if (done.has(r.key)) continue;
    const alike = all.filter((x) => x.kind === r.kind && x.now === r.now);
    if (alike.length >= PILE_MIN) { alike.forEach((x) => done.add(x.key)); out.push({ said: RAISED_SAYS.several(alike.length, r.kind), at: r.at, now: r.now, count: alike.length }); }
    else { done.add(r.key); out.push({ said: r.said, at: r.at, now: r.now, key: r.key }); }
  }
  return out.slice(0, RAISED_CAP);
}

export interface IntakeOpts { after?: unknown; left?: ReadonlySet<string> | null }
// An assistant's own line may be 160 long and whole.
const section = (rows: IntakeRows) => rows.section.map((l) => one(l, 161)).filter(Boolean).slice(0, 6);
function openDay(rows: IntakeRows, nowMs: number) {
  const day = readDay(rows, nowMs), answers = new Map(rows.answers.map((a) => [a.key, a]));
  const stands = Object.fromEntries(BLOCKS.map((b) => [b, stillOpen(day.found[b], answers)])) as Record<BlockName, { open: Found[]; settled: number }>;
  const open = Object.fromEntries(BLOCKS.map((b) => [b, stands[b].open])) as Record<BlockName, Found[]>, piles = pilesOf(open);
  return { day, answers, stands, open, piles };
}

export function buildIntake(rows: IntakeRows, nowMs: number, opts: IntakeOpts = {}): Intake {
  const page = readCursor(opts.after), { day, stands, open, piles } = openDay(rows, nowMs);
  const blocks = Object.fromEntries(BLOCKS.map((b) => {
    const made = day.noClock && (b === "now" || b === "late_and_due") ? unavailable(day.noClock) : block(b, stands[b], page);
    if (rows.more && made.state === "ok" && b !== "waiting_on_him") made.reason = INTAKE_SAYS.cut;
    return [b, made];
  })) as Intake["blocks"];
  return { version: INTAKE_VERSION, as_of: rows.as_of, timezone: rows.timezone, first: firstOf(open, piles), piles: piles.map((p) => p.pile), blocks, raised: raisedOf(rows, nowMs, opts.left ?? null), yours: section(rows), how: INTAKE_HOW };
}

/** THE SHORT ONE, for an assistant that came in by another door. Nothing is hidden by its being short: what is not named is counted. */
export function buildEntry(rows: IntakeRows, nowMs: number, left: ReadonlySet<string> | null = null): EntryIntake {
  const { day, open, piles } = openDay(rows, nowMs);
  const counts = Object.fromEntries(BLOCKS.map((b) => [b, day.noClock && (b === "now" || b === "late_and_due") ? day.noClock : open[b].length])) as EntryIntake["counts"];
  return { version: INTAKE_VERSION, as_of: rows.as_of, timezone: rows.timezone, short: true, first: firstOf(open, piles), piles: piles.map((p) => p.pile), counts, ...(rows.more ? { cut: INTAKE_SAYS.cut } : {}), raised: raisedOf(rows, nowMs, left), yours: section(rows), how: ENTRY_HOW };
}

/** What an answer would settle, as his records stand now. An answer is never taken for something that is not what the assistant read. */
export type DeskSays =
  /** `of`: the one, or every one of a pile. */
  | { state: "open"; of: { key: string; rev: string; title: string }[]; pile?: Pile }
  /** Changed since it was read: here it is now, to be answered instead. */
  | { state: "changed"; now: Finding | Pile }
  | { state: "held"; by: string; disposition: Disposition; until: string | null }
  /** Done, over, moved or not there any more. */
  | { state: "gone" }
  /** Not among what was read, and not everything was read: nobody can say it is gone. */
  | { state: "unseen" };
/** The standing answer on one key, whoever gave it. */
export interface DeskAnswer { rev: string; mine: boolean; by: string; disposition: Disposition; title: string }
export interface IntakeDesk { of(key: string, rev: string): DeskSays; standing(key: string): DeskAnswer | null }

/** The same rows the intake is read from, as the desk its answers are checked at. `off`: he has not opened his day to this assistant. Null: the rows
 *  could not be read. */
export function intakeDesk(data: unknown, nowMs: number): IntakeDesk | { off: string } | null {
  const rows = readRows(data);
  if (!rows) return null;
  if ("blocked" in rows) return { off: rows.blocked === "day" ? INTAKE_SAYS.dayOff : INTAKE_SAYS.readOff };
  const { day, answers, piles } = openDay(rows, nowMs), all = BLOCKS.flatMap((b) => day.found[b]), whole = !rows.more && !day.noClock;
  return {
    of(key, rev) {
      if (key.startsWith("pile:")) {
        const p = piles.find((x) => x.pile.key === key);
        if (!p) return { state: "gone" };
        return p.pile.rev === rev ? { state: "open", of: p.of.map((f) => ({ key: f.key, rev: f.rev, title: f.title })), pile: p.pile } : { state: "changed", now: p.pile };
      }
      // One reminder can be on the list twice in a day, still to come and then missed: the one he was shown is the one with that revision.
      const same = all.filter((f) => f.key === key), f = same.find((x) => x.rev === rev);
      if (!f) return same.length ? { state: "changed", now: bare(same.at(-1)!) } : { state: whole || /^(question|request|flag):/.test(key) ? "gone" : "unseen" };
      const a = answers.get(key);
      if (a && a.rev === rev && !a.mine && a.disposition !== "not_mine" && a.disposition !== "unavailable") return { state: "held", by: a.by, disposition: a.disposition, until: a.until ?? a.expires_at };
      return { state: "open", of: [{ key: f.key, rev: f.rev, title: f.title }] };
    },
    standing(key) {
      const a = answers.get(key), item = rows.items.find((i) => i.id === key.split(":")[1]);
      return a ? { rev: a.rev, mine: a.mine, by: a.by, disposition: a.disposition, title: all.find((f) => f.key === key)?.title ?? one(item?.data.text ?? item?.data.title) } : null;
    },
  };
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
function read<T>(data: unknown, make: (rows: IntakeRows) => T): T | { state: "off" | "unavailable"; reason: string } {
  const rows = readRows(data);
  if (!rows) return { state: "unavailable", reason: INTAKE_SAYS.unreadable };
  if ("blocked" in rows) return { state: "off", reason: rows.blocked === "day" ? INTAKE_SAYS.dayOff : INTAKE_SAYS.readOff };
  return make(rows);
}
export const intakeFromRows = (data: unknown, nowMs: number, opts: IntakeOpts = {}) => read(data, (rows) => buildIntake(rows, nowMs, opts));
export const entryFromRows = (data: unknown, nowMs: number, left: ReadonlySet<string> | null = null) => read(data, (rows) => buildEntry(rows, nowMs, left));
