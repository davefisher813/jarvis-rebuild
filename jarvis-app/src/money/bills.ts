import type { TaskItem } from "../tasks/TasksService";
import { daysBetween } from "../upnext/upnext";
import { addDays } from "../schedule/calendar";
import { formatMoney } from "./types";
import { lineCase } from "../shared/casing";

// Money v1 bill language (2026-08-03). Pure functions; MoneyFlow renders them.
// The laws these encode:
// - Autopay NEVER says "paid": the app cannot know a payment cleared. It says
//   "Set to Autopay" ahead of time and "Autopay scheduled <date>" after.
// - Manual payments get a dated receipt ("Paid Jul 28") derived from the
//   completion tap, killing the did-I-already-pay loop honestly.
// - Overdue is stated flat: "Was due 2 days ago" is information. On the row
//   the late chip carries the Colour Key's red (§AM); these words never do.
// - Proximity beats dates: "Due in 3 days" lands where "8/6" does not.

export type PaydayFreq = "weekly" | "biweekly" | "monthly";
export interface PaydayInfo { amount: number; next: string; freq: PaydayFreq }

export function isBillTask(t: TaskItem): boolean {
  return !!t.data.bill;
}

/**
 * Bills worth showing: everything unpaid, plus recently paid ones as receipts.
 * A one-time bill paid over 30 days ago has finished its story and drops off.
 */
export function activeBills(tasks: TaskItem[], today: string): TaskItem[] {
  return tasks
    .filter(isBillTask)
    .filter((t) => !t.data.done || (t.data.lastDone !== undefined && daysBetween(t.data.lastDone, today) <= 30))
    .sort((a, b) => (a.data.due ?? "9999").localeCompare(b.data.due ?? "9999"));
}

// PAID THIS MONTH (UP-CORE-13, 2026-09-05). What actually went out, from
// the receipts the app holds: a bill with a lastDone inside this month. Read
// off the WHOLE task list rather than activeBills, which drops a one-time
// bill thirty days after it was paid, because a month is not thirty days and
// the first of the month would empty this card.
//
// It counts what it can see and says so nowhere else: this is not a balance,
// not a budget, and not a claim about the money that left the account. It is
// the sum of the paid bills in the app.
export function paidThisMonth(tasks: TaskItem[], today: string): { total: number; count: number } {
  const month = today.slice(0, 7);
  let total = 0;
  let count = 0;
  for (const t of tasks) {
    const amount = t.data.bill?.amount;
    if (typeof amount !== "number" || !Number.isFinite(amount)) continue;
    if (!t.data.lastDone || t.data.lastDone.slice(0, 7) !== month) continue;
    total += amount;
    count++;
  }
  return { total, count };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function monthDay(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}`;
}

/** "Today" / "Tomorrow" / "Friday" (within 6 days) / "Aug 30", and behind us
    "Yesterday" or the date itself. Cased at the source (casing sweep 3,
    2026-09-27): every consumer draws it, and a day word is a word. */
export function dayPhrase(iso: string, today: string): string {
  const gap = daysBetween(today, iso);
  // HMN-F-11 (2026-09-05): every date already behind us read "today", so a
  // once bill set to autopay went on saying "Set to autopay · today" every
  // day after its date had passed. A day behind us is said as the day it was.
  if (gap < 0) return gap === -1 ? "Yesterday" : monthDay(iso);
  if (gap === 0) return "Today";
  if (gap === 1) return "Tomorrow";
  if (gap <= 6) {
    const dt = new Date(iso + "T12:00:00");
    return WEEKDAYS[dt.getDay()] ?? monthDay(iso);
  }
  return monthDay(iso);
}

export type BillState = "paid" | "autopay" | "due" | "overdue";

/** True when a payment receipt is the freshest fact about this bill. */
function recentlyHandled(t: TaskItem, today: string): boolean {
  if (t.data.lastDone === undefined) return false;
  if (daysBetween(t.data.lastDone, today) > 5) return !!t.data.done; // one-time paid keeps its receipt
  // recurring: paid/rolled recently and the next occurrence is still ahead
  return t.data.done || (!!t.data.due && t.data.due > today);
}

/** The one sub-line under a bill's name. `when` is the day an autopay bill
    goes out, kept apart from the words so the row can set it as a date
    (§AM F3, F5) instead of gluing it on with a dot. Empty text means there
    is nothing to say, and the row says nothing (§AK). */
export function billSubline(t: TaskItem, today: string): { text: string; state: BillState; when?: string } {
  const due = t.data.due;
  if (t.data.bill?.autopay) {
    // HMN-F-11: a once bill on autopay is marked handled by rollAutopayBills
    // when its date passes, and its receipt is the last word about it for as
    // long as activeBills keeps it. Without this it fell back to "Set to
    // autopay" on a date already gone.
    if (t.data.done && t.data.lastDone)
      return { text: `Autopay Scheduled ${monthDay(t.data.lastDone)}`, state: "paid" };
    if (recentlyHandled(t, today) && t.data.lastDone && daysBetween(t.data.lastDone, today) <= 5)
      return { text: `Autopay Scheduled ${monthDay(t.data.lastDone)}`, state: "paid" };
    if (due) return { text: "Set to Autopay", when: dayPhrase(due, today), state: "autopay" };
    return { text: "Set to Autopay", state: "autopay" };
  }
  if (recentlyHandled(t, today) && t.data.lastDone)
    return { text: `Paid ${monthDay(t.data.lastDone)}`, state: "paid" };
  if (!due) return { text: "", state: "due" };
  const overdueBy = daysBetween(due, today);
  if (overdueBy > 0)
    return { text: overdueBy === 1 ? "Was Due Yesterday" : `Was Due ${overdueBy} Days Ago`, state: "overdue" };
  const gap = daysBetween(today, due);
  if (gap === 0) return { text: "Due Today", state: "due" };
  if (gap === 1) return { text: "Due Tomorrow", state: "due" };
  if (gap <= 6) return { text: `Due in ${gap} Days`, state: "due" };
  return { text: `Due ${monthDay(due)}`, state: "due" };
}

// HMN-F-05 (2026-09-05): the weekly and biweekly hops used to step local
// noon with setDate and then read the date back through toISOString(), which
// is the UTC day. Beyond UTC+12 (Auckland in summer, Tonga, Samoa, Kiribati)
// local noon is still yesterday in UTC, so every hop was 6 or 13 days and a
// Monday payday read as Friday. addDays from the calendar module formats
// from local getters, the way addMonthISO below always did.

/**
 * One month forward, clamped to the target month's length but anchored to the
 * ORIGINAL day-of-month: paid on the 31st means Feb pays the 28th and March
 * pays the 31st again. Clamping from the previous hop instead would decay the
 * anchor permanently (May 31 -> Jun 30 -> forever the 30th).
 */
function addMonthISO(iso: string, anchorDay: number): string {
  const [y, m] = iso.split("-").map(Number);
  const nextM = (m ?? 1) - 1 + 1;
  const last = new Date(y!, nextM + 1, 0).getDate();
  const dt = new Date(y!, nextM, Math.min(anchorDay, last), 12);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/** The next payday on or after today, advanced from the stored anchor. */
export function paydayNext(p: PaydayInfo, today: string): string {
  const anchorDay = Number(p.next.split("-")[2] ?? 1);
  let d = p.next;
  let guard = 0;
  while (d < today && guard++ < 400) {
    d = p.freq === "monthly" ? addMonthISO(d, anchorDay) : addDays(d, p.freq === "weekly" ? 7 : 14);
  }
  return d;
}

/**
 * The payday anchor line: money in vs bills out between now and payday.
 * Unpaid overdue bills count as out (they still have to leave), and autopay
 * bills count too (money out is money out). Null when there is nothing
 * honest to say (no unpaid bills in the window and none overdue).
 */
export function paydayLine(
  p: PaydayInfo,
  bills: TaskItem[],
  today: string,
  // Dollars of unpaid LEDGER bills due on or before payday (billView.ts
  // ledgerBillsOut): the same rule, applied to bills that are no longer tasks.
  ledgerOut = 0,
): { title: string; sub: string } | null {
  const payday = paydayNext(p, today);
  // HMN-F-10 (2026-09-05), option A. A fourth filter used to drop an autopay
  // bill rolled in the last five days whose next date is still ahead. It was
  // written for the monthly case, where the rolled date lands past payday and
  // `due <= payday` has already excluded it, so it changed the answer only
  // for weekly autopay: a $500 bill leaving before payday vanished from this
  // line while the Yours hero above kept subtracting it (MoneyFlow.tsx:299
  // has no such filter), and two numbers on one screen disagreed. Money
  // leaving before payday is money out. One rule, both places: due on or
  // before payday, not done.
  const out = bills
    .filter(isBillTask)
    .filter((t) => !t.data.done && !!t.data.due && t.data.due <= payday)
    .reduce((sum, t) => sum + (t.data.bill?.amount ?? 0), 0) + ledgerOut;
  if (out === 0) return null;
  const when = dayPhrase(payday, today);
  return {
    title: lineCase(`Between now and ${when === "Today" ? "payday (today)" : when}`),
    sub: lineCase(`${formatMoney(p.amount)} coming in, ${formatMoney(out)} of bills out`),
  };
}

/** A pay link as an address a tap can open: "coned.com" is a site, not a page of this app. */
export const payHref = (url: string): string => (/^https?:\/\//i.test(url) ? url : "https://" + url);
