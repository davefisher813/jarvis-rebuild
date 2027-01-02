// WHAT EVERY WRITE TOOL NEEDS TO JUDGE A REQUEST BY (26 December 2026). The model's call has the right shape by the time it gets here
// (validate.ts); these say whether it means something: the day is a day, the ref is a thing of the right kind that is still there, the area is
// one he has. What fails says why in words the model can act on, and nothing is ever filled in for it.
import type { TaskData } from "../../notes/types";
import type { AskOption } from "../ask";
import type { Desk } from "../desk";
import { whichNamed } from "../matching";
import { addDays } from "../../schedule/calendar";
import { nextDue } from "../../tasks/grouping";
import { firstDay } from "../../paste/when";
import type { Again } from "../../shared/rhythm";
import { ToolFailure } from "./dispatcher";
import { plain } from "./plain";
import type { ProposalContent } from "./proposals";

export interface ProposeDeps {
  task(id: string): Promise<TaskData | null>;
  person(id: string): Promise<{ name: string } | null>;
  /** Today, local, YYYY-MM-DD. */
  today(): string;
  /** His lists as they stand now (chat/desk.ts). Reads, and nothing else. Absent where only the first three writes are in play. */
  desk?(): Desk;
  /** The time "remind me" means when no time was said: his morning (tasks/quickReminder.ts). */
  morning?(): string;
  /** The area a fix of his sends these words to (W8; rules/), when the model named none, and the name in them it goes by. */
  filedBy?(text: string): Promise<{ id: string; name: string; by: string } | null>;
}

/** Something that is his to settle first: which one, or whether just this once. Each option is a whole change, or a line in his own voice. */
export interface Choice { title: string; lines?: string[]; options: AskOption[]; /** His words up to the gap, when what he types can fill it. */ fill?: string }
/** What a call became: one change, several that stand each on their own, or a choice of his. */
export type Proposed = ProposalContent | ProposalContent[] | { choose: Choice };
export type Proposer = (input: Record<string, unknown>) => Promise<Proposed>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day, not just something shaped like one (2026-02-31). */
function realDay(s: string): boolean {
  if (!DAY.test(s)) return false;
  const d = new Date(s + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * A day the model can have meant: real, and from two weeks back to five years on. A model that is sure of the date but has the year wrong
 * (2025 for a Friday in 2026) lands outside this and is told so, instead of a card whose "Fri, Oct 31" is a year ago.
 */
export function checkDay(s: string, today: string): string {
  if (!realDay(s)) throw new ToolFailure("bad_input", "That is not a real date.");
  if (s < addDays(today, -14) || s > addDays(today, 5 * 366)) {
    throw new ToolFailure("bad_input", `That date is more than two weeks ago or five years ahead, so the year is probably wrong, and today is ${today}.`);
  }
  return s;
}
/** The same, for something that has happened: money spent, a weight, a bill paid. A year back is as far as "last Christmas" goes, and it is never tomorrow. */
export function checkPast(s: string, today: string): string {
  if (!realDay(s)) throw new ToolFailure("bad_input", "That is not a real date.");
  if (s > today) throw new ToolFailure("bad_input", `That day has not come yet, and today is ${today}.`);
  if (s < addDays(today, -400)) throw new ToolFailure("bad_input", `That date is more than a year ago, so the year is probably wrong, and today is ${today}.`);
  return s;
}
export const dayOr = (v: unknown, today: string): string | undefined => (v === undefined ? undefined : checkDay(String(v), today));

const NTH: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, last: -1 };
export const weekOf = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v as number[])].sort((a, b) => a - b) : []);
/** The repeat a call asks for, or nothing. What does not add up is said, never made into another one. */
export function againOf(input: Record<string, unknown>): Again | undefined {
  const week = weekOf(input.days), n = (input.every as number | undefined) ?? 1, said = input.repeat as string | undefined, nth = [...new Set(((input.which_week as string[] | undefined) ?? []).map((k) => NTH[k]!))];
  if (nth.length) {
    if (week.length !== 1) throw new ToolFailure("bad_input", "For which_week, give the one weekday it is about in days.");
    return { recurrence: "monthly", days: week, nth, ...(said === "yearly" ? { interval: 12 * n } : n > 1 ? { interval: n } : {}) };
  }
  if (!said && !week.length) { if (n > 1) throw new ToolFailure("bad_input", "Say what it is every so many of, with repeat."); return undefined; }
  if (said === "yearly" || said === "monthly") return { recurrence: "monthly", ...(said === "yearly" ? { interval: 12 * n } : n > 1 ? { interval: n } : {}) };
  if (said === "daily" && !week.length) return { recurrence: "daily", ...(n > 1 ? { interval: n } : {}) };
  return { recurrence: "weekly", ...(said === "weekdays" ? { days: [1, 2, 3, 4, 5] } : week.length ? { days: week } : {}), ...(n > 1 && said !== "daily" ? { interval: n } : {}) };
}
/** The first day from `from` on that a repeat falls on: a Tuesday one said on a Friday starts on the Tuesday. */
export const startsOn = (a: Again | undefined, from: string): string => (a?.days ? firstDay({ ...a, text: "" }, from) ?? from : from);

// New words are made plain before they are hashed (proposals.ts, plain): the card shows exactly what would be saved.
export function clean(s: unknown): string {
  return typeof s === "string" ? plain(s) : "";
}
/** Words of more than one line, each made plain, with their line breaks kept. */
export function cleanLines(s: unknown): string {
  return typeof s === "string" ? s.split(/\r?\n/).map((l) => plain(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim() : "";
}
export const cleanList = (v: unknown): string[] => (Array.isArray(v) ? v.map(clean).filter(Boolean) : []);
/** Dollars as the model gives them, in cents. */
export function centsOf(v: unknown): number {
  const cents = typeof v === "number" ? Math.round(v * 100) : NaN;
  if (!Number.isFinite(cents) || cents < 0) throw new ToolFailure("bad_input", "That is not an amount.");
  return cents;
}
export function above(cents: number): number {
  if (cents <= 0) throw new ToolFailure("bad_input", "The amount has to be more than nothing. If they gave none, ask them how much.");
  return cents;
}

/** "task:abc" as its two halves. */
export function refOf(ref: unknown): { kind: string; id: string } {
  const s = typeof ref === "string" ? ref : "", i = s.indexOf(":");
  if (i < 1 || i === s.length - 1) throw new ToolFailure("bad_ref", "That is not a ref.");
  return { kind: s.slice(0, i), id: s.slice(i + 1) };
}
// "task:abc" -> "abc", only for the kind asked for.
export function idOf(ref: unknown, kind: string): string {
  const s = typeof ref === "string" ? ref : "";
  const i = s.indexOf(":");
  if (i < 0 || s.slice(0, i) !== kind) throw new ToolFailure("bad_ref", `That ref is not a ${kind}.`);
  return s.slice(i + 1);
}

export function deskOf(deps: ProposeDeps): Desk {
  const d = deps.desk?.();
  if (!d) throw new ToolFailure("not_available", "That is not available here.");
  return d;
}
export const gone = (what: string) => new ToolFailure("not_found", `That ${what} is not there any more.`);

/** One of his areas by the name he uses for it. Unknown, or two that fit, is said with what he has. */
export async function areaNamed(name: unknown, desk: Desk): Promise<{ id: string; name: string } | null> {
  const said = clean(name);
  if (!said) return null;
  const all = await desk.areas(), hits = whichNamed(said.replace(/\s+area$/i, ""), all, (a) => a.data.name), exact = hits.filter((h) => h.exact), fit = exact.length ? exact : hits;
  if (fit.length === 1) return { id: fit[0]!.row.id, name: fit[0]!.row.data.name };
  const names = (fit.length ? fit.map((h) => h.row) : all).map((a) => a.data.name).join(", ");
  throw new ToolFailure("no_area", fit.length ? `More than one of their areas fits that: ${names}. Leave the area out, or ask which.` : `They have no area called ${said}.${names ? ` Their areas are: ${names}.` : ""} Leave the area out unless they asked for a new one.`);
}

/** A contact named by a ref, whole. */
export async function contact(ref: unknown, desk: Desk) {
  const id = idOf(ref, "person"), p = (await desk.people()).find((x) => x.id === id);
  if (!p) throw new ToolFailure("not_found", "That person is no longer in Contacts.");
  return p;
}
/** The contacts a name fits: the whole name first, then a first or a last name. */
export async function called(name: string, desk: Desk) {
  const people = await desk.people(), low = name.trim().toLowerCase();
  const whole = people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((n) => n.trim().toLowerCase() === low));
  return whole.length ? whole : low.includes(" ") ? [] : people.filter((p) => p.data.name.toLowerCase().split(/\s+/).includes(low));
}

/** The date a repeating task moves to when it is ticked off today, or null when it has been ticked today already. */
export function rollOf(t: Pick<TaskData, "due" | "lastDone" | "recurrence">, today: string): string | null {
  if (!t.recurrence || (t.lastDone === today && t.due && t.due > today)) return null;
  let next = t.due || today;
  let guard = 0;
  do { next = nextDue(next, t.recurrence); } while (next <= today && guard++ < 400);
  return next;
}
