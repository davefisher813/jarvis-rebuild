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
import { everyWords, monthlyWords, weekdayOf } from "../shared/rhythm";
import { titleCase } from "../shared/casing";
import { forWhat, spanWords } from "./tools/edits";

const REPEATS: Record<string, string> = { weekdays: "Weekdays" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** How an event repeats, in the words he used: "Every Tue, Thu", "Every Other Week", "First Monday of the Month", "Every Day · Through Sun, Jan 3". */
function seriesWords(r: Pick<CaptureResult, "recurrence" | "days" | "interval" | "nth" | "until" | "date">): CardRow[] {
  if (!r.recurrence || r.recurrence === "weekdays") return [];
  const days = r.days ?? [], n = r.interval ?? 1, on = days.map((d) => DAYS[d]).join(", ");
  const how = r.recurrence === "daily" ? [everyWords(n, "day")]
    : r.recurrence === "monthly" ? [monthlyWords(n, r.nth, r.date ? weekdayOf(r.date) : undefined)]
      : !on ? [everyWords(n, "week")] : days.join("") === "12345" && n === 1 ? ["Every Weekday"] : n > 2 ? [everyWords(n, "week"), on] : [`Every ${n === 2 ? "Other " : ""}${on}`];
  return [...how.map(only), ...(r.until ? [only(`Through ${weekdayShortDate(r.until)}`)] : [])];
}
const clock = (t: string) => { const c = fmtTime(t); return `${c.time} ${c.ap}`; };

const HEAD: Record<PlannedSave["kind"], string> = {
  task: "Add Task?", event: "Add to Your Calendar?", note: "Save Note?", fact: "Remember This?", decision: "Save Decision?",
  person: "Update Contact?", bill: "Add Bill?", expense: "Add Expense?",
};
const NOUN: Record<PlannedSave["kind"], string> = {
  task: "Task", event: "Event", note: "Note", fact: "Remember", decision: "Decision", person: "Contact", bill: "Bill", expense: "Expense",
};
const isReminder = (p: PlannedSave) => p.kind === "task" && !!p.result?.reminder;
/** A minus is money that came in. */
const cameIn = (p: PlannedSave) => p.kind === "expense" && (p.result?.expense?.amountCents ?? 0) < 0;

export interface PlanNames { area(id: string): string | undefined; person(id: string): string | undefined }

// ONE LINE OF A CARD, IN PARTS (the team's Ask card of 22 December 2026: "if a card is nearly right, Dave can tap the detail (the time, the
// day) and change it right there"). A part he may change says what it is and what it holds now; a line's words are its parts in order, so
// what the card draws, what a screen reader hears and what the receipt says are the same words.
export interface CardPart {
  text: string;
  /** His own words, drawn as he said them. */
  his?: true;
  edit?: { /** Which value of the change this is (tools/changes.ts, applyEdit). */ key: string; kind: "day" | "time"; value: string; /** What the control is called. */ label: string };
}
export type CardRow = CardPart[];
export const rowText = (r: CardRow): string => r.map((p) => p.text).join(" ");
const only = (text: string): CardRow => [{ text }];

/** A day and a time as they stand on a card: "Thu, Dec 24," and "7:00 PM", each its own part. */
export function slotParts(s: { date: string; start: string; end?: string }, keys: { date: string; start: string; end?: string } | null): CardRow {
  const words = slotWords(s), cut = words.lastIndexOf(", ") + 1;
  return [
    { text: words.slice(0, cut), ...(keys ? { edit: { key: keys.date, kind: "day" as const, value: s.date, label: "Change the Day" } } : {}) },
    { text: words.slice(cut + 1), ...(keys ? { edit: { key: keys.start, kind: "time" as const, value: s.start, label: "Change the Time" } } : {}) },
    ...(s.end ? [{ text: "to" }, { text: clock(s.end), ...(keys?.end ? { edit: { key: keys.end, kind: "time" as const, value: s.end, label: "Change the End" } } : {}) }] : []),
  ];
}

/** `i` is the thing's place in its plan, for a part he can change; null for words that are only read. */
function factRows(p: PlannedSave, names: PlanNames, i: number | null): CardRow[] {
  const r = p.result;
  if (!r) return p.rule ? [only("A Rule")] : [];
  const out: CardRow[] = [];
  const day = (value: string): CardPart["edit"] | undefined => (i === null ? undefined : { key: `${i}.date`, kind: "day", value, label: "Change the Day" });
  if (p.kind === "event") {
    out.push(slotParts({ date: r.date!, start: r.start!, ...(r.end ? { end: r.end } : {}) }, i === null ? null : { date: `${i}.date`, start: `${i}.start`, end: `${i}.end` }));
  } else if (r.reminder) {
    const m = r.reminder;
    // Said with no time: it stands on his list until he gives it one, and never reads as midnight.
    if (m.scheduleKind === "unscheduled") out.push(only("No Time Set"));
    else {
    const on = m.startDate ?? (m.repeat?.kind === "once" ? r.date : undefined);
    out.push([...(on ? [{ text: weekdayShortDate(on) + ",", ...(day(on) ? { edit: day(on)! } : {}) }] : []),
      { text: clock(m.time), ...(i === null ? {} : { edit: { key: `${i}.time`, kind: "time" as const, value: m.time, label: "Change the Time" } }) }]);
    out.push(only(m.repeat ? describeRepeat(m.repeat) : m.days?.length ? m.days.map((d) => DAYS[d]).join(", ") : "Every Day"));
    if (m.until) out.push(only(`Through ${weekdayShortDate(m.until)}`));
    }
  } else if (r.date) {
    out.push([{ text: cameIn(p) ? "Came In" : p.kind === "expense" ? "Paid" : "Due" }, { text: weekdayShortDate(r.date), ...(day(r.date) ? { edit: day(r.date)! } : {}) }]);
  }
  // The calendar has no weekdays repeat, and the save leaves it off (applyCapture); so does the card. A week on named days says them.
  if (p.kind === "event") out.push(...seriesWords(r));
  else if (r.recurrence) out.push(only(r.recurrence === "weekdays" ? REPEATS.weekdays! : everyWords(r.interval ?? 1, r.recurrence === "daily" ? "day" : r.recurrence === "weekly" ? "week" : "month")));
  if (r.bill) out.push(only(formatMoney(r.bill.amount, { always: true })));
  if (r.expense) out.push(only(`${formatMoney(Math.abs(r.expense.amountCents) / 100, { always: true })}${cameIn(p) && !r.date ? " Came In" : ""}`));
  if (r.expense?.what) out.push(only(forWhat(r.expense.what)));
  if (r.estimateMin && p.kind === "task") out.push(only(`${r.estimateMin} Minutes`));
  if (r.priority && p.kind === "task") out.push(only(`${titleCase(r.priority)} Priority`));
  if (p.kind === "event" && r.place) out.push(only(`At ${r.place}`));
  if (p.kind === "event" && r.alertMin !== undefined) out.push(only(r.alertMin < 0 ? "No Reminder" : r.alertMin ? `Alert ${spanWords(r.alertMin)} Before` : "Alert When It Starts"));
  const who = r.personId ? names.person(r.personId) : undefined;
  if (who) out.push(only(`With ${who}`));
  const area = r.category ? names.area(r.category) : undefined;
  if (area) out.push(only(area));
  if (p.write?.details) out.push(only(p.write.details));
  // The note keeps his words as its body when the title is not all of them.
  if (p.kind === "note" && r.notes && r.notes.trim().toLowerCase() !== p.title.trim().toLowerCase()) out.push(only(r.notes.trim()));
  return out;
}
const facts = (p: PlannedSave, names: PlanNames): string[] => factRows(p, names, null).map(rowText);

/** The receipt's own lines, from the same reading: the title, then the day, the time, the area. ONE THING HE SAID IS ONE BLOCK: his pills at 8 AM
 *  and 8 PM are two reminders the phone rings, and one line to him with both clocks on it. */
export function planLines(plan: PlannedSave[], names: PlanNames): string {
  return sameThings(plan).map((same) => {
    if (same.length === 1) return [same[0]!.title, ...facts(same[0]!, names)].join("\n");
    const all = same.map((p) => facts(p, names)), rows = Array.from({ length: Math.max(...all.map((f) => f.length)) }, (_, i) => [...new Set(all.map((f) => f[i]).filter((x): x is string => !!x))]);
    // "Sun, Dec 27, 8:00 AM" and "Sun, Dec 27, 8:00 PM" are one day with two clocks on it.
    const joined = (r: string[]) => { const m = r.map((x) => /^(.*?)(\d{1,2}:\d{2} [AP]M)$/.exec(x)); return r.length > 1 && m.every((x) => x && x[1] === m[0]![1]) ? [m[0]![1] + m.map((x) => x![2]).join(", ")] : r; };
    return [same[0]!.title, ...rows.flatMap(joined)].join("\n");
  }).join("\n\n");
}
/** The things of a plan, with what is only one of them again (the same name, read from the same words) beside the first. */
export function sameThings(plan: readonly PlannedSave[]): PlannedSave[][] {
  const out: PlannedSave[][] = [];
  for (const p of plan) {
    const last = out[out.length - 1];
    if (last && isReminder(p) && isReminder(last[0]!) && last[0]!.title === p.title && !!p.write?.raw && last[0]!.write?.raw === p.write.raw) last.push(p); else out.push([p]);
  }
  return out;
}

/** The card's question, and its lines with the parts he can change. An empty line stands between two things. */
export function planRows(plan: PlannedSave[], names: PlanNames): { title: string; rows: CardRow[] } {
  if (plan.length === 1) {
    const p = plan[0]!;
    const title = isReminder(p) ? "Add Reminder?" : cameIn(p) ? "Add Money In?" : p.kind === "person" && !p.known ? "Add Contact?" : HEAD[p.kind];
    return { title, rows: [only(p.title), ...factRows(p, names, 0)] };
  }
  return {
    title: `Save ${plan.length} Items?`,
    rows: plan.flatMap((p, i) => [...(i ? [only("")] : []), only(`${isReminder(p) ? "Reminder" : cameIn(p) ? "Money In" : NOUN[p.kind]}: ${p.title}`), ...factRows(p, names, i)]),
  };
}
/** The card: its question, and under it the content, one line each. */
export function planCard(plan: PlannedSave[], names: PlanNames): { title: string; preview: string } {
  const { title, rows } = planRows(plan, names);
  return { title, preview: rows.map(rowText).join("\n") };
}
