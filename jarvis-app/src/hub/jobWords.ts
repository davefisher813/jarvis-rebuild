// THE ROOM'S JOB CARDS IN WORDS (Build 1, the merged free-reign list, Dec 21; round 2 as drawn after Duet's five marks). Pure: the screen
// draws what these return and nothing else. Two lines in the bubble (what kind of job, then what it is), then the facts under it (who took
// it, its state when it is not plain done, the time), then its chips. A fact is never a dot typed into a string: HubFacts draws the dots.

import type { HubAgent, WorkRequest } from "./hubClient";
import { readUndo, type JobUndo } from "../chat/tools/jobUndo";
import { momentFacts } from "./hubWords";
import { weekdayShortDate } from "../shared/dateFormat";

export const JOB_WORDS = {
  whoHead: "Who Is Here",
  waitingHead: "Waiting for You",
  doneHead: "Done Today",
  notNow: "Not Now",
  undo: "Undo",
} as const;

type Payload = { text?: string; decision?: string; change?: { text?: string; due?: string | null; priority?: string | null; done?: boolean } };
const pay = (r: WorkRequest): Payload => (r.payload && typeof r.payload === "object" ? r.payload as Payload : {});

const ASK: Record<WorkRequest["operation"], { title: string; act: string; past: string }> = {
  "task.create": { title: "Add a Task", act: "Add Task", past: "Added a Task" },
  "task.update": { title: "Change a Task", act: "Make Change", past: "Changed a Task" },
  "decision.capture": { title: "Save a Decision", act: "Save Decision", past: "Saved a Decision" },
};

/** What a change to a task does, in his words: "Due Fri, Dec 26", "Mark It Done". */
function changeWords(c: NonNullable<Payload["change"]>): string {
  const out: string[] = [];
  if (c.text !== undefined) out.push(`Rename to ${c.text}`);
  if (c.due !== undefined) out.push(c.due === null ? "Clear the Date" : `Due ${weekdayShortDate(c.due)}`);
  if (c.priority !== undefined) out.push(c.priority === null ? "Clear the Priority" : `Priority ${c.priority[0]!.toUpperCase()}${c.priority.slice(1)}`);
  if (c.done) out.push("Mark It Done");
  return out.join(", ");
}

/** The second line: what the job is about, from the record. */
function about(r: WorkRequest): string {
  const p = pay(r);
  if (r.operation === "task.create") return p.text ?? r.work_title ?? "";
  if (r.operation === "decision.capture") return p.decision ?? "";
  const what = p.change ? changeWords(p.change) : "";
  return [r.work_title, what].filter(Boolean).join(", ") || (r.reason ?? "");
}

/** The time fact: the clock today, the day otherwise. */
function when(iso: string | null, now: Date): string {
  if (!iso) return "";
  const [day, clock] = momentFacts(iso, now);
  return day === "Today" ? (clock ?? "") : (day ?? "");
}

export interface WaitingCard { id: string; lines: [string, string]; who: string; at: string; act: string; request: WorkRequest }
export function waitingCard(r: WorkRequest, now: Date = new Date()): WaitingCard {
  const a = ASK[r.operation];
  // The task's own words in quotes (Tyrion, Dec 21), so "Add Task" plainly adds a task and does not send the invoice.
  const what = about(r);
  return { id: r.id, lines: [a.title, what && r.operation === "task.create" ? `“${what}”` : what], who: r.agent, at: when(r.created_at, now), act: a.act, request: r };
}

export interface DoneCard { id: string; lines: [string, string]; who: string; state: { text: string; tone?: "warn" } | null; at: string; undo: JobUndo | null }
/** A settled job. Undo only on a done one whose record kept what Undo needs; an undone, declined or failed job has nothing to put back. */
export function doneCard(r: WorkRequest, now: Date = new Date()): DoneCard {
  const a = ASK[r.operation];
  const res = r.result && typeof r.result === "object" ? r.result as { receipt?: string; undo?: unknown } : {};
  const receipt = typeof res.receipt === "string" ? res.receipt.replace(/^[^:]{1,40}:\s*/, "") : "";
  const second = about(r) || receipt;
  const state: DoneCard["state"] =
    r.status === "undone" ? { text: "Undone" }
    : r.status === "failed" ? { text: "Could Not Be Made", tone: "warn" }
    : r.status === "declined" ? { text: "You Said Not Now" }
    : r.status === "stale" ? { text: "Went Stale" }
    : null;
  return {
    id: r.id, lines: [r.status === "done" ? a.past : a.title, second], who: r.agent, state,
    at: when(r.settled_at ?? r.decided_at, now), undo: r.status === "done" ? readUndo(res.undo) : null,
  };
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** Done Today: the settled jobs whose settling fell on his own today, newest first. */
export function doneToday(settled: readonly WorkRequest[], now: Date = new Date()): WorkRequest[] {
  return settled.filter((r) => r.settled_at && sameDay(new Date(r.settled_at), now));
}

export interface WhoLine { id: string; name: string; state: { text: string; tone?: "warn" }; at: string }
/** Each connected assistant, from the server's facts only (Alfred's settled design, Dec 21: "A check-in time is never presence").
 *  Gone Quiet (warn) when its rhythm has passed; Scheduled with its next check in his time when it has one, and said as not live (10/10 item 15); Away otherwise. Holding
 *  (a live wait the server has seen) arrives with 0083; until then nobody is drawn as present. */
export function whoIsHere(agents: readonly HubAgent[], now: Date = new Date()): WhoLine[] {
  return agents.filter((a) => a.status !== "revoked").map((a) => {
    if (a.late) return { id: a.connection_id, name: a.display_name, state: { text: "Gone Quiet", tone: "warn" as const }, at: a.last_checkin_at ? when(a.last_checkin_at, now) : "" };
    if (a.rhythm.every !== "none" && a.next_due_at) return { id: a.connection_id, name: a.display_name, state: { text: "Scheduled, Not Live" }, at: `Next Check ${momentFacts(a.next_due_at, now).join(" ")}` };
    return { id: a.connection_id, name: a.display_name, state: { text: "Away" }, at: "" };
  });
}

