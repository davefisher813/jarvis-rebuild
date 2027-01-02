// THE MORNING REPORT, AS THE PHONE READS IT (migration 0114; Dave's picks of 18 December 2026, K1 to K5).
//
// The server makes one report a day at his own time and keeps only ids, times and counts. This asks for it signed in (`digest_today`):
// the three newest changes his assistants made with what each belongs to, everything unresolved as it stands now, his own setting, and
// whether new work is paused. Opening the report is the acknowledgment (`digest_ack`); the time and the switch are his (`digest_set`).
//
// A database with no 0114 has none of these functions: every read answers null, nothing is drawn and no control is offered. An answer
// that is not the shape below is treated the same way, never drawn half.

import type { RpcClient } from "../substrate/agentClient";
import type { AgentFlag, FlagKind } from "../hub/hubClient";
import { flagLines } from "../hub/agentState";
import { clock12 } from "../shared/clock";
import { titleCase } from "../shared/casing";

export interface DigestRule {
  on: boolean;
  /** His time, "HH:MM" on a 24-hour clock, as the server keeps it. */
  at: string;
  tz: string | null;
  /** The server's clock for reports is running (ops/digest_cron.sql). False: no report will be made, so no control is offered. */
  live: boolean;
  /** The alert for a report has its words on the server. */
  push: boolean;
}
export interface DigestChange { seq: number; kind: string; summary: string; who: string; at: string; workId: string | null; workTitle: string | null }
export type DigestIssue =
  | { is: "flag"; id: string; flag: AgentFlag }
  | { is: "question"; id: string; title: string }
  | { is: "request"; id: string; title: string; who: string | null };
export interface DigestReport {
  id: string; day: string; dueAt: string; state: "due" | "built" | "missing" | "failed";
  acknowledged: boolean; paused: boolean;
  changes: DigestChange[]; more: number; count: number; issues: DigestIssue[];
}
export interface Digest { rule: DigestRule; report: DigestReport | null; paused: boolean }

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

function ruleOf(v: unknown): DigestRule | null {
  const r = obj(v);
  if (!r || typeof r.on !== "boolean" || typeof r.at !== "string" || !HHMM.test(r.at)) return null;
  return { on: r.on, at: r.at, tz: str(r.tz), live: r.live === true, push: r.push === true };
}
function issueOf(v: unknown): DigestIssue | null {
  const i = obj(v), id = str(i?.id);
  if (!i || !id) return null;
  if (i.is === "question") { const title = str(i.title); return title ? { is: "question", id, title } : null; }
  if (i.is === "request") return { is: "request", id, title: str(i.title) ?? "", who: str(i.who) };
  if (i.is === "flag" && typeof i.kind === "string" && typeof i.raised_at === "string") {
    return { is: "flag", id, flag: { id, kind: i.kind as FlagKind, subject: str(i.subject) ?? "", work_id: str(i.work_id), who: str(i.who), detail: null,
      raised_at: i.raised_at, acknowledged_at: str(i.acknowledged_at), work_title: str(i.work_title) } };
  }
  return null;
}
function reportOf(v: unknown): DigestReport | null {
  const r = obj(v), id = str(r?.id), day = str(r?.day), dueAt = str(r?.due_at);
  if (!r || !id || !day || !dueAt || !Array.isArray(r.changes) || !Array.isArray(r.issues)) return null;
  const state = r.state === "built" || r.state === "missing" || r.state === "failed" ? r.state : "due";
  const changes = r.changes.flatMap((c): DigestChange[] => {
    const x = obj(c), summary = str(x?.summary), at = str(x?.at);
    return x && summary && at && typeof x.seq === "number" ? [{ seq: x.seq, kind: str(x.kind) ?? "", summary, who: str(x.who) ?? "", at, workId: str(x.work_id), workTitle: str(x.work_title) }] : [];
  });
  const count = typeof r.count === "number" ? r.count : changes.length;
  return { id, day, dueAt, state, acknowledged: !!str(r.acknowledged_at), paused: r.paused === true, changes,
    more: typeof r.more === "number" && r.more > 0 ? r.more : 0, count, issues: r.issues.flatMap((i) => { const x = issueOf(i); return x ? [x] : []; }) };
}

/** The whole answer, or null for anything that is not one. */
export function digestOf(v: unknown): Digest | null {
  const d = obj(v);
  if (!d || d.ok !== true) return null;
  const rule = ruleOf(d.rule);
  if (!rule) return null;
  return { rule, report: d.report == null ? null : reportOf(d.report), paused: d.paused === true };
}

async function ask(client: RpcClient, fn: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try { const { data, error } = await client.rpc(fn, args); return error ? null : obj(data); } catch { return null; }
}
/** His report and his setting. Null: the server has no 0114, or it could not be read. Nothing is drawn on a null. */
export async function readDigest(client: RpcClient): Promise<Digest | null> { return digestOf(await ask(client, "digest_today", {})); }
/** He opened it. True when the server took it. */
export async function ackDigest(client: RpcClient): Promise<boolean> { return (await ask(client, "digest_ack", { p_how: "opened" }))?.ok === true; }
/** His switch and his time, in the zone this phone is in. The rule as the server now holds it, or null when it did not take. */
export async function setDigest(client: RpcClient, on: boolean, at?: string): Promise<DigestRule | null> {
  let tz: string | null = null;
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { /* a phone that cannot say its zone sends none */ }
  const r = await ask(client, "digest_set", { p_on: on, p_at: at && HHMM.test(at) ? at : null, p_tz: tz });
  return r?.ok === true ? ruleOf(r.rule) : null;
}

// THE WORDS. Pure, so the page and its test say the same thing.
export const DIGEST_WORDS = {
  title: "Your Morning Report",
  nothing: "Nothing Ran Since the Last Report",
  paused: "New Work Is Paused Until You Open This",
  setting: "Morning Report",
  send: "Send a Morning Report",
  time: "Time",
  notSaved: "Couldn\u2019t Save That \u00b7 Try Again",
  allChanges: "All Changes on Assistants",
  request: "A Request Is Waiting on You",
} as const;

/** "07:00" as he reads it: 7:00 AM. */
export const clockOf = (at: string): string => clock12(at);
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** The day a report is for, as a word: Today, Yesterday, or the day's own name. */
export function dayWord(day: string, now: Date): string {
  if (day === local(now)) return "Today";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (day === local(y)) return "Yesterday";
  const d = new Date(day + "T12:00:00");
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
/** Whether a report has anything under it. One with nothing is one line that says so. */
export const isEmpty = (r: DigestReport) => r.count === 0 && r.issues.length === 0;
/** The facts beside the report's name: its day, then what it holds, or that nothing ran. */
export function reportFacts(r: DigestReport, now: Date): string[] {
  const day = dayWord(r.day, now);
  if (isEmpty(r)) return [day, DIGEST_WORDS.nothing].filter(Boolean);
  return [day, r.count > 0 ? n(r.count, "Change", "Changes") : "", r.issues.length > 0 ? (r.issues.length === 1 ? "1 Needs You" : `${r.issues.length} Need You`) : ""].filter(Boolean);
}
/** Whether the page draws a report: one not yet opened, or today's. An older one he has opened is over. */
export function showsReport(d: Digest | null, now: Date): d is Digest & { report: DigestReport } {
  return !!d?.report && (!d.report.acknowledged || d.report.day === local(now));
}
/** What an unresolved thing is called, and the line of Needs You it belongs to (`data-about`), when it has one there. */
export function issueLine(i: DigestIssue, now: Date): { title: string; detail: string; about: string | null; his: boolean } {
  if (i.is === "question") return { title: i.title, detail: "Question", about: "question:" + i.id, his: true };
  if (i.is === "request") return { title: i.title || DIGEST_WORDS.request, detail: i.who ? `Request From ${i.who}` : "Request", about: null, his: !!i.title };
  const l = flagLines({ at: "", seats: [], flags: [i.flag], watchdog: { last_tick_at: null, overdue: false } }, now)[0];
  return { title: l?.lines[0] || "Something Needs a Look", detail: l?.lines[1] || (i.flag.work_title ? titleCase(i.flag.work_title) : ""), about: "flag:" + i.id, his: false };
}
/** The setting's line: On with its time, or Off. */
export const settingFacts = (r: DigestRule): string[] => (r.on ? ["On", clockOf(r.at)] : ["Off"]);

// ONE COPY FOR THE PAGE. The report and its setting stand in two sections of Needs You and read the same answer; the flag's line in the
// list above opens the report (`openReport`), and is told when he has opened it (`hearOpened`) so it leaves without waiting for a reload.
let held: { owner: string; value: Digest | null } | null = null;
const heard = new Set<() => void>();
export const hearDigest = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export const heldDigest = (owner: string): Digest | null | undefined => (held && held.owner === owner ? held.value : undefined);
export function holdDigest(owner: string, value: Digest | null): void { held = { owner, value }; heard.forEach((f) => f()); }
const asked = new Set<() => boolean>();
/** The line in Needs You that says the report is waiting asks for it to be opened. False: no report is on the page to open. */
export function openReport(): boolean { let did = false; asked.forEach((f) => { if (f()) did = true; }); return did; }
export const hearOpenReport = (f: () => boolean) => { asked.add(f); return () => { asked.delete(f); }; };
const opened = new Set<() => void>();
export const hearOpened = (f: () => void) => { opened.add(f); return () => { opened.delete(f); }; };
export function toldOpened(): void { opened.forEach((f) => f()); }
