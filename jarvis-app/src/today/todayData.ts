// Pure aggregation helpers for the Today home. All read-only derivations over
// data produced (and already tested) by the Schedule and Tasks services.
import type { EventItem } from "../schedule/types";
import type { TaskItem } from "../tasks/TasksService";
import { partition, type Partitioned } from "../tasks/filters";
import { emailTasksGoToList, isFromEmail } from "../tasks/emailTasks";
import { lineCase } from "../shared/casing";
import { billAmount } from "../money/billView";
import { amountsHidden, HIDDEN_AMOUNT } from "../money/amountView";
import { dayGap } from "../money/ledger/dates";
import { billStatus } from "../money/ledger/status";
import type { Bill } from "../money/ledger/types";

function isoOf(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}

// The day after the given YYYY-MM-DD (handles month/year rollover).
//
// B2-3 (2026-09-04): a fixed 86,400,000ms step used to land on the clocks-
// back day's wall clock a day early, because that local day has 25 hours
// under America/New_York (and every other zone that observes DST): Plan
// Tomorrow planned today, tomorrow's section showed today's events, and the
// reminder scheduler sent today's events twice. setDate() steps a calendar
// day regardless of how many hours it actually contained.
export function tomorrowISO(today: string): string {
  const d = new Date(today + "T00:00:00");
  d.setDate(d.getDate() + 1);
  return isoOf(d);
}

// Current wall-clock as "HH:MM" (24h), to compare against event start times.
export function nowHHMM(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export interface DaySummary {
  events: number;
  due: number;
  overdue: number;
  // PICK 5 (Dave 2026-08-22): how many of today's open tasks move something
  // he said he wants. Every other number here counts work by SHAPE, which is
  // why the home page never once mentioned a goal.
  moves: number;
}

// THE LISTS TODAY DRAWS FROM (issue 112, Dave 2026-10-13: an email-derived task appears on Today as a normal task, and
// nothing Dave approved from an email disappears). Tasks keeps an open task a thread made out of the Today and Overdue
// lists by default (tasks/emailTasks.ts, Dave 2026-09-13), so with the Email band no longer drawing it the approved task
// would have been on no Today list at all while the day ring and the badge still counted it. `emailAsNormal` names the
// email-born tasks Today treats as ordinary ones: they join the lists whatever the Tasks setting says. An email-born task
// it does not name stays where the setting puts it (From Email, by default). Omitted, the setting alone decides, exactly
// as before (the Email flag off). The Tasks tab itself still reads partition() directly and is not changed.
function listsFor(tasks: TaskItem[], today: string, emailAsNormal?: (t: TaskItem) => boolean): Partitioned {
  if (!emailAsNormal) return partition(tasks, today);
  const pool = emailTasksGoToList() ? tasks : tasks.filter((t) => !isFromEmail(t.data) || emailAsNormal(t));
  return partition(pool, today, true);
}

// Counts for the one-line briefing under the greeting.
export function daySummary(todayEvents: EventItem[], tasks: TaskItem[], today: string, moves = 0, emailAsNormal?: (t: TaskItem) => boolean): DaySummary {
  const p = listsFor(tasks, today, emailAsNormal);
  return { events: todayEvents.length, due: p.today.length, overdue: p.overdue.length, moves };
}

// TODAY-F-09 (2026-09-05): the day ring counted by DUE DATE alone, and
// completing a recurring task is not recorded as done: TasksService.toggleDone
// rolls its due to the next occurrence and stamps lastDone. So ticking "Walk
// the dog" took it out of the ring's denominator instead of moving the needle
// (2/5 became 2/4), the ring never filled on a day that ended with a recurring
// task, and it never celebrated one. A task counts for today when it is due
// today OR it was completed today; it counts as done when it is done OR it was
// completed today. Reminders are not tasks (filters.ts's chokepoint says so)
// and keep their own strip, so they are out of both numbers.
export function countsForToday(t: TaskItem, today: string): boolean {
  return !t.data.reminder && (t.data.due === today || t.data.lastDone === today);
}

export function countsDoneToday(t: TaskItem, today: string): boolean {
  return !t.data.reminder && (t.data.done || t.data.lastDone === today);
}

// The day ring: what today asked for, and how much of it is behind him.
export function dayRing(tasks: TaskItem[], today: string): { done: number; total: number } {
  const mine = tasks.filter((t) => countsForToday(t, today));
  return { done: mine.filter((t) => countsDoneToday(t, today)).length, total: mine.length };
}

// Home "Today's Tasks" = overdue first, then due-today. Done and later tasks excluded.
export function todaysTasks(tasks: TaskItem[], today: string, emailAsNormal?: (t: TaskItem) => boolean): TaskItem[] {
  const p = listsFor(tasks, today, emailAsNormal);
  return [...p.overdue, ...p.today];
}

// An event is "past" once its start time is earlier than the current time.
export function isPast(ev: EventItem, now: string): boolean {
  return ev.data.start < now;
}

// Bills where the eyes are (2026-08-09). Money already knows every bill and
// its due date; Today said nothing until one became an overdue task. One
// deterministic line for anything due in the next three days, because bills
// are the category where a missed day costs actual money.
//
// TODAY-F-12 (2026-09-05): the cutoff was read back through toISOString(),
// the UTC day, so east of Greenwich the three-day horizon was two days and
// a bill due in exactly three days was missing from the card. isoOf formats
// from local getters, like tomorrowISO above.
export function billsDueSoon(tasks: TaskItem[], today: string): TaskItem[] {
  const horizon = new Date(today + "T00:00:00");
  horizon.setDate(horizon.getDate() + 3);
  const cutoff = isoOf(horizon);
  return tasks
    .filter((t) => !t.data.done && !!t.data.bill && !!t.data.due && (t.data.due as string) >= today && (t.data.due as string) <= cutoff)
    .sort((a, b) => ((a.data.due as string) || "").localeCompare((b.data.due as string) || ""));
}

// B5 (2026-09-04): money/bills.ts's first rule is that autopay never says
// "paid" -- the app cannot know a payment cleared -- but the card's Paid
// button used to fire on whatever billsDueSoon() returned first, autopay or
// not. billsLine() still reads billsDueSoon() directly so an autopay bill
// keeps its informational line ("Set to autopay" is exactly what the law
// wants said); this is the narrower answer to "which bill, if any, may a tap
// here mark paid," used only to gate the button.
export function payableBill(tasks: TaskItem[], today: string): TaskItem | null {
  const next = billsDueSoon(tasks, today)[0];
  return next && !next.data.bill?.autopay ? next : null;
}

// TITLE AND SUB, NOT ONE SENTENCE (2026-08-24, page-by-page walk).
//
// This returned the whole thing as one string, and TodayPage passed it as the
// card TITLE with no sub. Titles ellipsize by law, so "Rent ($2200) due
// Wednesday" needed 253px in a 174px column and lost the word that made it
// urgent: the reader saw a bill and not when it is due.
//
// Every other notice card on that page is one fact in the title and the rest
// in the sub. This is now shaped the same, so nothing truncates and the day
// is the thing that survives.
//
// §AM (2026-09-26): ONE BILL IS TWO FACTS, NOT A STRING. "$1850 · Due
// tomorrow" carried its separator baked in, in the words' own grey, and the
// due date wore that grey too although a date with a meaning takes the
// key's colour. So one bill hands back its parts: the amount, a number with
// no state (white), and when it is due, toned by the same window every other
// date uses (today or tomorrow is due, amber; later is a neutral date, small
// caps). Nothing earlier than today reaches this card. Several bills keep
// their one plain line of names.
export interface BillLine {
  title: string;
  /** Several bills: their names, one plain line. */
  sub?: string;
  /** One bill: what it costs, when it has an amount. */
  amount?: string;
  /** One bill: when it is due, and the key's tone for that day. "red" is a
   *  ledger bill past its explicit due date (the Colour Key's late). */
  due?: { text: string; tone: "warn" | "date" | "red"; /** Its moment has come: due today, or already late. The row surfaces Paid. */ now?: boolean };
}

// LEDGER BILLS ON THIS CARD (Money ledger, lane B). A ledger bill is not a
// task, so it never reaches Today's task lists; this card is where it reaches
// Today. The rule is the one legacy bills have always had (due within three
// days), plus the half a legacy bill gets from being a task: a bill already
// past its explicit due date is here too, in the key's red, until it is paid.
// A bill with no due date is never due and never late, so it is never here.
export interface DueBill {
  kind: "task" | "ledger";
  id: string;
  name: string;
  amount?: string;
  /** The explicit due day. */
  iso: string;
  /** Whole days past it; 0 when it is not late. */
  late: number;
  autopay: boolean;
}

/** Everything the card speaks for, soonest (or latest-overdue) first. */
export function dueBills(tasks: TaskItem[], today: string, ledger: Bill[] = []): DueBill[] {
  const out: DueBill[] = billsDueSoon(tasks, today).map((t) => ({
    kind: "task",
    id: t.id,
    name: t.data.text.replace(/^Pay /, ""),
    ...(t.data.bill?.amount ? { amount: amountsHidden() ? HIDDEN_AMOUNT : `$${t.data.bill.amount}` } : {}),
    iso: t.data.due as string,
    late: 0,
    autopay: !!t.data.bill?.autopay,
  }));
  const horizon = new Date(today + "T00:00:00");
  horizon.setDate(horizon.getDate() + 3);
  const cutoff = isoOf(horizon);
  for (const b of ledger) {
    const d = b.data;
    const status = billStatus(d, today);
    if (status !== "overdue" && status !== "due") continue;
    if (!d.dueDate || (status === "due" && d.dueDate > cutoff)) continue;
    out.push({
      kind: "ledger",
      id: b.id,
      name: d.vendor,
      amount: billAmount(d),
      iso: d.dueDate,
      late: status === "overdue" ? -dayGap(today, d.dueDate) : 0,
      autopay: !!d.autopay,
    });
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso) || a.name.localeCompare(b.name));
}

export function billsLine(tasks: TaskItem[], today: string, ledger: Bill[] = []): BillLine | null {
  const due = dueBills(tasks, today, ledger);
  if (due.length === 0) return null;

  // TODAY-F-12 (2026-09-05): "tomorrow" was an exact 86,400,000ms gap, which
  // the two clocks-change days do not have, so a bill due tomorrow read "Due
  // Monday" twice a year. tomorrowISO steps a calendar day.
  const when = (iso: string): string => {
    if (iso === today) return "today";
    if (iso === tomorrowISO(today)) return "tomorrow";
    return new Date(iso + "T00:00:00").toLocaleDateString([], { weekday: "long" });
  };

  if (due.length === 1) {
    const b = due[0]!;
    return {
      title: b.name,
      ...(b.amount ? { amount: b.amount } : {}),
      due: b.late > 0
        ? { text: lineCase(b.late === 1 ? "1 day late" : `${b.late} days late`), tone: "red", now: true }
        : { text: lineCase(`Due ${when(b.iso)}`), tone: b.iso === today || b.iso === tomorrowISO(today) ? "warn" : "date", ...(b.iso === today ? { now: true } : {}) },
    };
  }
  const late = due.filter((b) => b.late > 0).length;
  return {
    title: lineCase(late === 0 ? `${due.length} bills due soon` : late === due.length ? `${due.length} bills late` : `${due.length} bills due or late`),
    sub: due.map((b) => b.name).join(", "),
  };
}

/** What the card's Paid button may act on. Legacy behaviour is unchanged
 *  (the soonest payable bill task) until a ledger bill is on the card; then
 *  the button belongs to a card that speaks for exactly one bill, and never
 *  for an autopay one: autopay cannot say paid, and a button over several
 *  bills would have to guess which. */
export type PayTarget = { kind: "task"; task: TaskItem } | { kind: "ledger"; bill: Bill };

export function payTarget(tasks: TaskItem[], today: string, ledger: Bill[] = []): PayTarget | null {
  const due = dueBills(tasks, today, ledger);
  if (!due.some((b) => b.kind === "ledger")) {
    const t = payableBill(tasks, today);
    return t ? { kind: "task", task: t } : null;
  }
  const one = due.length === 1 ? due[0]! : undefined;
  if (!one || one.autopay) return null;
  if (one.kind === "ledger") {
    const bill = ledger.find((b) => b.id === one.id);
    return bill ? { kind: "ledger", bill } : null;
  }
  const task = tasks.find((t) => t.id === one.id);
  return task ? { kind: "task", task } : null;
}
