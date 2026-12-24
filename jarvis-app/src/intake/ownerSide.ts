// HIS SIDE OF THE INTAKE (migration 0093). What his assistants raised from his own day comes to him as ONE line, never five voices (the
// team's call in the Room, 24 December 2026); whether an assistant may see his day at all is his switch, per assistant, and a new assistant
// starts at Never (his ruling the same day: "the amount of power the user allows the app and the AI agents to have").
import { callCommand, type CommandResult, type RpcClient } from "../substrate/commands/errors";

export interface RaisedFinding { key: string; rev: string; by: string; reason: string | null; at: string }
export interface DayGrant { connection: string; name: string; day: "free" | "never" }
export interface SectionLines { connection: string; name: string; lines: string[] }
export interface IntakeDigest { raised: RaisedFinding[]; sections: SectionLines[]; grants: DayGrant[] }

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** What was raised to him and is still up, each assistant's own section lines, and who may see his day. */
export async function intakeDigest(client: RpcClient): Promise<CommandResult<IntakeDigest>> {
  const r = await callCommand<Partial<IntakeDigest>>(client, "intake_digest", {});
  if (!r.ok) return r;
  return { ok: true, value: {
    raised: list<RaisedFinding>(r.value?.raised).filter((f) => f && typeof f.key === "string" && typeof f.by === "string"),
    sections: list<SectionLines>(r.value?.sections).filter((s) => s && typeof s.connection === "string" && Array.isArray(s.lines)),
    grants: list<DayGrant>(r.value?.grants).filter((g) => g && typeof g.connection === "string"),
  } };
}
/** Out of his view. It completes nothing and deletes nothing; a change to the record, or a fresh raise, brings it back. With the rev he was
 *  looking at, a line that changed while the sheet was open stays up. */
export const intakeDismiss = (client: RpcClient, key: string, rev?: string): Promise<CommandResult<{ ok: true }>> =>
  callCommand(client, "intake_digest_dismiss", rev ? { p_key: key, p_rev: rev } : { p_key: key });
/** May this assistant see his day at check-in? His tap, per assistant. */
export const intakeGrantSet = (client: RpcClient, connection: string, day: "free" | "never"): Promise<CommandResult<{ ok: true; day: string }>> =>
  callCommand(client, "intake_grant_set", { p_connection: connection, p_day: day });

const CLOCK_KEY = "haigen.clock.v1";
/** His phone's own time zone, saved once per change, so "today" and "the next 24 hours" are his and never a server's guess. Silent: a
 *  database without 0093 answers an error and the next open tries again. */
export async function saveOwnerClock(client: RpcClient, userId: string): Promise<void> {
  let tz = "";
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return; }
  if (!tz) return;
  const mark = `${userId}:${tz}`;
  try { if (localStorage.getItem(CLOCK_KEY) === mark) return; } catch { /* asked every open, which is harmless */ }
  const r = await callCommand<{ ok: true }>(client, "owner_clock_set", { p_timezone: tz });
  if (r.ok) { try { localStorage.setItem(CLOCK_KEY, mark); } catch { /* next open asks again */ } }
}

/** A finding's kind, from its key. */
export const kindOfKey = (key: string): string => key.slice(0, Math.max(0, key.indexOf(":")));
/** The record a finding is about, where it is one record of his. */
export const recordOfKey = (key: string): string | null => { const m = /^(task|reminder|event|waiting):([0-9a-f-]{36})$/.exec(key); return m ? m[2]! : null; };

/** One raised finding, in a line: the record's own name where the phone has it, then what the assistant said, then a plain word for the kind. */
const KIND_WORDS: Record<string, string> = { task: "A Task", reminder: "A Reminder", event: "Something on Your Schedule", waiting: "Something You Are Waiting On", clash: "Two Things at the Same Time", question: "A Question for You", request: "Something Waiting on Your OK", flag: "Something That Needs a Look" };
export function raisedLine(f: RaisedFinding, titleOf: (id: string) => string | undefined): { title: string; detail: string } {
  const id = recordOfKey(f.key);
  const own = id ? titleOf(id) : undefined;
  const said = (f.reason ?? "").replace(/\s+/g, " ").trim();
  const title = own || said || KIND_WORDS[kindOfKey(f.key)] || "Something in HAiGEN";
  return { title, detail: own && said ? `${f.by} · ${said}` : f.by };
}
/** The one line Needs You draws for everything raised. */
export const raisedHead = (n: number): string => (n === 1 ? "Your Assistants Flagged 1 Thing" : `Your Assistants Flagged ${n} Things`);
