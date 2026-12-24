// WHAT CHAT IS ABOUT TO SAVE, IN WORDS (2026-12-22, the pop-up design: "drawn from the action, never prose"). The card used to say Review
// Capture over his own words, and what was made was decided after he approved. Now it is read first (smartPaste's `confirm`), and the card
// names each thing exactly as it will be saved: what it is, its words, its day and time, its area.
import type { PlannedSave } from "../paste/smartPaste";
import type { CaptureResult } from "../ai/capture";
import { slotWords } from "./eventChange";
import { fmtTime } from "../schedule/calendar";
import { weekdayShortDate } from "../shared/dateFormat";
import { formatMoney } from "../money/types";
import { describeRepeat } from "../tasks/reminders";
import type { Tier } from "./power";

const REPEATS: Record<string, string> = { daily: "Every Day", weekdays: "Weekdays", weekly: "Every Week", monthly: "Every Month" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const clock = (t: string) => { const c = fmtTime(t); return `${c.time} ${c.ap}`; };

const HEAD: Record<PlannedSave["kind"], string> = {
  task: "Add Task?", event: "Add to Your Calendar?", note: "Save Note?", fact: "Remember This?", decision: "Save Decision?",
  person: "Update Contact?", bill: "Add Bill?", expense: "Add Expense?",
};
const NOUN: Record<PlannedSave["kind"], string> = {
  task: "Task", event: "Event", note: "Note", fact: "Remember", decision: "Decision", person: "Contact", bill: "Bill", expense: "Expense",
};
const isReminder = (p: PlannedSave) => p.kind === "task" && !!p.result?.reminder;

export interface PlanNames { area(id: string): string | undefined; person(id: string): string | undefined }

function facts(p: PlannedSave, names: PlanNames): string[] {
  const r = p.result;
  if (!r) return p.rule ? ["A Rule"] : [];
  const out: string[] = [];
  if (p.kind === "event") {
    out.push(slotWords({ date: r.date!, start: r.start! }) + (r.end ? ` to ${clock(r.end)}` : ""));
  } else if (r.reminder) {
    const m = r.reminder;
    const day = m.startDate ?? (m.repeat?.kind === "once" ? r.date : undefined);
    out.push((day ? weekdayShortDate(day) + ", " : "") + clock(m.time));
    out.push(m.repeat ? describeRepeat(m.repeat) : m.days?.length ? m.days.map((d) => DAYS[d]).join(", ") : "Every Day");
  } else if (r.date) {
    out.push((p.kind === "expense" ? "Paid " : "Due ") + weekdayShortDate(r.date));
  }
  // The calendar has no weekdays repeat, and the save leaves it off (applyCapture); so does the card.
  if (r.recurrence && !(p.kind === "event" && r.recurrence === "weekdays")) out.push(REPEATS[r.recurrence] ?? r.recurrence);
  if (r.bill) out.push(formatMoney(r.bill.amount, { always: true }));
  if (r.expense) out.push(formatMoney(r.expense.amountCents / 100, { always: true }));
  if (r.estimateMin && p.kind === "task") out.push(`${r.estimateMin} Minutes`);
  const who = r.personId ? names.person(r.personId) : undefined;
  if (who) out.push(`With ${who}`);
  const area = r.category ? names.area(r.category) : undefined;
  if (area) out.push(area);
  // The note keeps his words as its body when the title is not all of them.
  if (p.kind === "note" && r.notes && r.notes.trim().toLowerCase() !== p.title.trim().toLowerCase()) out.push(r.notes.trim());
  return out;
}

/** A plan that is his own clear words for events and nothing else: the only thing the "Add an Event You Typed" tier governs. A reading
 *  that was a guess is not his words yet, so it is never this. */
export function typedEvents(plan: PlannedSave[]): boolean {
  return plan.length > 0 && plan.every((p) => !p.unsure && p.kind === "event");
}

/** What his own words save at once, with a receipt and an Undo: events, and only events, and only where HE has set that tier to
 *  You're Free (chat/power.ts). "Save Events Right Away" (Dave, 2026-12-22) is his own level; it was one rule for every account until
 *  his ruling of 24 December 2026 made it each person's setting. */
export function savesRightAway(plan: PlannedSave[], tier: Tier): boolean {
  return tier === "free" && typedEvents(plan);
}

/** The receipt's own lines, from the same reading: the title, then the day, the time, the area. */
export function planLines(plan: PlannedSave[], names: PlanNames): string {
  return plan.map((p) => [p.title, ...facts(p, names)].join("\n")).join("\n\n");
}

/** The card: its question, and under it the content, one line each. */
export function planCard(plan: PlannedSave[], names: PlanNames): { title: string; preview: string } {
  if (plan.length === 1) {
    const p = plan[0]!;
    const title = isReminder(p) ? "Add Reminder?" : p.kind === "person" && !p.known ? "Add Contact?" : HEAD[p.kind];
    return { title, preview: [p.title, ...facts(p, names)].join("\n") };
  }
  return {
    title: `Save ${plan.length} Items?`,
    preview: plan.map((p) => [`${isReminder(p) ? "Reminder" : NOUN[p.kind]}: ${p.title}`, ...facts(p, names)].join("\n")).join("\n\n"),
  };
}

/** One task for his own inbox and nothing more: the one capture the free grant covers (the approval ruling, 2026-12-18). Anything it also
 *  carries (an area, a repeat, a reminder, money, a person, a length, kept words) is more than an inbox add, and is shown on a card. */
export function plainInboxTask(plan: PlannedSave[]): { text: string; due?: string } | null {
  const p = plan[0];
  if (plan.length !== 1 || !p || p.kind !== "task" || !p.result) return null;
  const { kind: _k, title, date, ...rest } = p.result;
  if (Object.values(rest as Partial<CaptureResult>).some((v) => v !== undefined)) return null;
  return title.length <= 200 ? { text: title, ...(date ? { due: date } : {}) } : null;
}
