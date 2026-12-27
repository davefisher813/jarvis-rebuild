// THE CHANGES THAT ARE NOT TO A TASK, AN EVENT OR A NOTE (Dave, 26 December 2026: "Think about it all now give it all the ability to do
// everything now."). A project, a goal or an area started; a bill he says he paid; the budget for a kind of spending, what is in an account, a
// subscription; a number about his body; and a stretch of the day kept free of everything else. Each is the same record the app's own page for
// it makes, through that page's own service.
//
// The words of each, for its card and its row (changes.ts asks here). Pure.
import { formatMoney } from "../../money/types";
import { minToHHMM, fmtTime } from "../../schedule/calendar";
import { lineCase } from "../../shared/casing";
import { weekdayShortDate } from "../../shared/dateFormat";
import type { CardRow } from "../capturePlan";
import { plain } from "./plain";

export type MadeOf = "project" | "goal" | "area";
export type Every = "Weekly" | "Monthly" | "Yearly";
export type OtherChange =
  | { kind: "create_record"; of: MadeOf; id?: string; title: string; /** The area it belongs to. */ area?: string; areaName?: string; due?: string; /** A goal in dollars. */ target?: number;
      /** The thing that goes in the area being made: "move buy milk to the Home area", when he has no Home yet. */ file?: { of: "task" | "note" | "event" | "project" | "goal"; id: string; title: string };
      /** What has to be done for it, said in the same breath. */ tasks?: string[]; taskIds?: string[] }
  /** He says he paid it. `txId`: the payment this puts in his tracker, dated the day he paid. */
  | { kind: "pay_bill"; id: string; vendor: string; amountCents: number; on: string; txId?: string }
  /** One category's limit for one month. Null takes the limit off. */
  | { kind: "set_budget"; month: string; name: string; cents: number | null }
  /** What he says is in an account. `new`: he has none by that name, so it is added with the balance he gave. */
  | { kind: "set_balance"; where: "typed" | "tracker" | "new"; id: string; name: string; cents: number; on: string }
  | { kind: "add_sub"; id?: string; name: string; cents: number; every: Every }
  /** Weight, sleep, and the rest of what he can log (gym/metrics.ts, METRIC_PRESETS). */
  | { kind: "log_metric"; /** "custom": his own, by its name. */ key: string; name: string; value: number; unit: string; on: string; /** On top of what that day has already ("I drank 20 oz", twice). */ add?: true }
  | { kind: "protect"; id?: string; label: string; startMin: number; endMin: number; days: number[] };

export const OTHER_KINDS: readonly string[] = ["create_record", "pay_bill", "set_budget", "set_balance", "add_sub", "log_metric", "protect"] satisfies OtherChange["kind"][];
export const isOther = (c: { kind: string }): c is OtherChange => OTHER_KINDS.includes(c.kind);
export const MADE_WORD: Record<MadeOf, string> = { project: "Project", goal: "Goal", area: "Area" };

const money = (cents: number) => formatMoney(cents / 100, { always: true });
const only = (text: string): CardRow => [{ text }];
const at = (min: number) => { const t = fmtTime(minToHHMM(min % 1440)); return `${t.time} ${t.ap}`; };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function daysWords(days: readonly number[]): string {
  const d = [...days].sort((a, b) => a - b).join("");
  return d === "0123456" ? "Every Day" : d === "12345" ? "Every Weekday" : d === "06" ? "Weekends" : `Every ${[...days].sort((a, b) => a - b).map((x) => DAYS[x]).join(", ")}`;
}
export const hoursWords = (c: { startMin: number; endMin: number }) => `${at(c.startMin)} to ${at(c.endMin)}`;
const monthWords = (month: string) => new Date(month + "-01T12:00:00").toLocaleDateString("en-US", { month: "long" });
export const metricWords = (c: Extract<OtherChange, { kind: "log_metric" }>) => lineCase(`${c.name} · ${c.value.toLocaleString("en-US")} ${c.unit}`.trim());
const PER: Record<Every, string> = { Weekly: "Every Week", Monthly: "Every Month", Yearly: "Every Year" };

export function otherFace(c: OtherChange): { title: string; rows: CardRow[]; yes: string } {
  switch (c.kind) {
    case "create_record": return { title: lineCase(`Start a New ${MADE_WORD[c.of]}?`), rows: [only(plain(c.title)), ...(c.areaName ? [only(c.areaName)] : []), ...(c.file ? [only(`${c.file.title} Goes in It`)] : []), ...(c.tasks ?? []).map(only), ...(c.due ? [[{ text: "Due" }, { text: weekdayShortDate(c.due), edit: { key: "due", kind: "day" as const, value: c.due, label: "Change the Day" } }]] : []), ...(c.target ? [only(money(c.target * 100))] : [])], yes: `Add ${MADE_WORD[c.of]}` };
    case "pay_bill": return { title: lineCase(`Mark ${c.vendor} Paid?`), rows: [only(money(c.amountCents)), [{ text: "Paid" }, { text: weekdayShortDate(c.on) }]], yes: "Mark Paid" };
    case "set_budget": return { title: lineCase(`Set the ${c.name} Budget?`), rows: [only(c.cents === null ? "No Limit" : money(c.cents)), only(monthWords(c.month))], yes: "Set It" };
    case "set_balance": return { title: lineCase(c.where === "new" ? "Add This Account?" : `Update ${c.name}?`), rows: [...(c.where === "new" ? [only(c.name)] : []), only(money(c.cents))], yes: c.where === "new" ? "Add Account" : "Update" };
    case "add_sub": return { title: "Add Subscription?", rows: [only(c.name), only(`${money(c.cents)} ${PER[c.every]}`)], yes: "Approve" };
    case "log_metric": return { title: lineCase(`Log ${c.name}?`), rows: [only(`${c.value.toLocaleString("en-US")} ${c.unit}`.trim()), only(weekdayShortDate(c.on))], yes: "Log It" };
    case "protect": return { title: "Keep This Time Free?", rows: [only(c.label), only(`${hoursWords(c)} · ${daysWords(c.days)}`)], yes: "Keep It Free" };
  }
}
export function otherSubject(c: OtherChange): string {
  return c.kind === "create_record" ? plain(c.title) : c.kind === "pay_bill" ? c.vendor : c.kind === "protect" ? c.label : c.name;
}
export function otherSlot(c: OtherChange): string {
  switch (c.kind) {
    case "create_record": return `new:${c.of}:${c.title.trim().toLowerCase()}`;
    case "pay_bill": return `bill:${c.id}`;
    case "set_budget": return `budget:${c.month}:${c.name.toLowerCase()}`;
    case "set_balance": return `balance:${c.id}`;
    case "add_sub": return `sub:${c.name.toLowerCase()}`;
    case "log_metric": return `metric:${c.key === "custom" ? c.name.toLowerCase() : c.key}:${c.on}`;
    case "protect": return `protect:${c.label.toLowerCase()}:${c.startMin}`;
  }
}
/** The receipt's words, the toast, and what the line says once it is undone. */
export function otherSays(c: OtherChange): { receipt: string; toast: string; back: string } {
  switch (c.kind) {
    case "create_record": return { receipt: [`New ${MADE_WORD[c.of]}: ${plain(c.title)}`, c.file ? `${c.file.title} Is in It` : "", [c.areaName, c.due ? `Due ${weekdayShortDate(c.due)}` : "", c.target ? money(c.target * 100) : ""].filter(Boolean).join(" · ")].filter(Boolean).join("\n"), toast: `${MADE_WORD[c.of]} Added`, back: "Undone · Nothing Is Saved" };
    case "pay_bill": return { receipt: `Paid: ${c.vendor}\n${[c.amountCents > 0 ? money(c.amountCents) : "", weekdayShortDate(c.on)].filter(Boolean).join(" · ")}`, toast: "Marked Paid", back: `Undone · ${c.vendor} Is Not Paid` };
    case "set_budget": return { receipt: c.cents === null ? `${c.name} Has No Limit · ${monthWords(c.month)}` : `${c.name} Budget · ${money(c.cents)}\n${monthWords(c.month)}`, toast: "Budget Set", back: `Undone · ${c.name} Budget Is as It Was` };
    case "set_balance": return { receipt: `${c.name} · ${money(c.cents)}\nThe Balance You Gave · As of ${weekdayShortDate(c.on)}`, toast: "Balance Updated", back: c.where === "new" ? "Undone · Nothing Is Saved" : `Undone · ${c.name} Is as It Was` };
    case "add_sub": return { receipt: `Saved: ${c.name}\n${money(c.cents)} ${PER[c.every]}`, toast: "Subscription Added", back: "Undone · Nothing Is Saved" };
    case "log_metric": return { receipt: `Logged ${metricWords(c)}\n${weekdayShortDate(c.on)}`, toast: `${c.name} Logged`, back: `Undone · ${c.name} Is as It Was` };
    case "protect": return { receipt: `Keeping ${hoursWords(c)} Free\n${c.label} · ${daysWords(c.days)}`, toast: "Time Protected", back: "Undone · Nothing Is Kept Free" };
  }
}
export const otherLeft = (c: OtherChange): string => (c.kind === "pay_bill" || c.kind === "set_budget" || c.kind === "set_balance" ? "Left it alone · Nothing was changed" : "Left It Alone · Nothing Was Saved");
