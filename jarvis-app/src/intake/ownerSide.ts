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
// SETTLED: he answered its card in the conversation, his own records say it is over, or he cleared the list. It leaves every page that draws it at once, and then
// the server is told. Kept by key and rev for the visit, so a list read again before the server heard does not bring it back; a change to the record is another
// rev, and is news.
export type RaisedRef = Pick<RaisedFinding, "key" | "rev">;
const gone = new Map<string, "told" | "held">(), goneEars = new Set<() => void>(), refMark = (r: RaisedRef) => `${r.key} ${r.rev}`;
const setGone = (rows: readonly RaisedRef[], to: "told" | "held" | null) => { for (const r of rows) { if (to) gone.set(refMark(r), to); else gone.delete(refMark(r)); } goneEars.forEach((hear) => hear()); };
export const isGone = (r: RaisedRef): boolean => gone.has(refMark(r));
/** Cleared, and his Undo still stands: the server has not been told. */
export const isHeld = (r: RaisedRef): boolean => gone.get(refMark(r)) === "held";
export function hearGone(fn: () => void): () => void { goneEars.add(fn); return () => { goneEars.delete(fn); }; }
/** The server is told. One it did not hear stays on its list, and is sent again the next time anything looks (chat/raised.ts). */
export async function settleRaised(client: RpcClient, rows: readonly RaisedRef[]): Promise<boolean> {
  setGone(rows, "told");
  const all = await Promise.all(rows.map((r) => intakeDismiss(client, r.key, r.rev).catch(() => null)));
  return all.every((r) => !!r?.ok);
}
const holds = new Map<string, () => boolean>();
/** CLEARED, WITH A WAY BACK. Nothing on the server brings one back, so it is told when the Undo is over, or when he leaves the app. A server that did not hear puts
 *  them back in front of him. Returns the Undo: true when they are back. */
export function clearRaised(client: RpcClient, rows: readonly RaisedRef[], failed: () => void, wait: number): () => boolean {
  let held = true;
  setGone(rows, "held");
  const over = () => { held = false; stop(); for (const r of rows) if (holds.get(refMark(r)) === back) holds.delete(refMark(r)); };
  const tell = () => {
    if (!held) return;
    over();
    void settleRaised(client, rows).then((ok) => { if (!ok) { setGone(rows, null); failed(); } });
  }, leaving = () => { if (document.visibilityState === "hidden") tell(); }, timer = setTimeout(tell, wait), stop = () => { clearTimeout(timer); document.removeEventListener("visibilitychange", leaving); };
  const back = () => { if (!held) return false; over(); setGone(rows, null); return true; };
  document.addEventListener("visibilitychange", leaving);
  for (const r of rows) holds.set(refMark(r), back);
  return back;
}
/** The Undo of the change that settled them, wherever he takes it: they are back where they were. Once the server has been told there is nothing here to bring back,
 *  and it needs none: his Undo is a change to the record, and a changed record is news to whoever looks at his day next. */
export function unclearRaised(rows: readonly RaisedRef[]): void { for (const r of rows) holds.get(refMark(r))?.(); }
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

// EVERY ROW NAMES THE ACTUAL THING (Dave, 26 December 2026, his picture of seven rows that said "A Reminder" and "Claude": "which tells him
// nothing"). The name is the record's own, read from everything he has, never only from today's tasks: a reminder is not one of today's tasks,
// so a reminder's name was never found. The kind stands at the right, with who flagged it when more than one assistant did. A kind's bare word is the last resort, for a thing
// that is not a record of his, and it says which assistant's words to read.
const KIND_NAME: Record<string, string> = { task: "Task", reminder: "Reminder", event: "Event", waiting: "Waiting", clash: "Clash", question: "Question", request: "Request", flag: "Trouble" };
const KIND_WORDS: Record<string, string> = { task: "A Task", reminder: "A Reminder", event: "Something on Your Schedule", waiting: "Something You Are Waiting On", clash: "Two Things at the Same Time", question: "A Question for You", request: "Something Waiting on Your OK", flag: "Something That Needs a Look" };
export function raisedLine(f: RaisedFinding, titleOf: (key: string) => string | undefined, several = false): { title: string; words?: string; detail: string } {
  const own = (titleOf(f.key) ?? "").replace(/\s+/g, " ").trim();
  const said = (f.reason ?? "").replace(/\s+/g, " ").trim();
  const kind = KIND_NAME[kindOfKey(f.key)];
  const title = own || said || KIND_WORDS[kindOfKey(f.key)] || "Something in HAiGEN";
  // Who flagged it is said only when more than one assistant did: with one, the same name on every row told him nothing, and at 430 it
  // took the room the reminder's own name needs.
  return { title, ...(own && said ? { words: said.replace(/["\u201c\u201d]/g, "'") } : {}), detail: kind && (own || said) ? (several ? `${kind} · ${f.by}` : kind) : f.by };
}
/** A finding about one record of his that is no longer there has nothing to open and nothing to do: it is not drawn and not counted. Asked
 *  only of a list that was really read (`known`): a list that could not be read hides nothing. */
export function stillThere(f: RaisedFinding, titleOf: (key: string) => string | undefined, known: (kind: string) => boolean): boolean {
  const kind = kindOfKey(f.key);
  return !recordOfKey(f.key) || !known(kind) || titleOf(f.key) !== undefined;
}
/** What the one line says under its count: the first names, so the line itself says what was flagged. */
export function raisedNames(rows: readonly RaisedFinding[], titleOf: (key: string) => string | undefined): string {
  const names = rows.map((f) => (titleOf(f.key) ?? "").trim()).filter(Boolean);
  if (!names.length) return [...new Set(rows.map((r) => r.by))].join(", ");
  const first = names.slice(0, 2), rest = rows.length - first.length;
  return first.join(", ") + (rest > 0 ? ` and ${rest} More` : "");
}
/** The same thing inside a sentence: "Start with What Dot Flagged". */
export const raisedCalled = (rows: readonly RaisedFinding[]): string => { const by = [...new Set(rows.map((r) => r.by.trim()).filter(Boolean))]; return `What ${by.length === 1 ? by[0] : "Your Assistants"} Flagged`; };
/** The one line Needs You draws for everything raised. */
export const raisedHead = (n: number): string => (n === 1 ? "Your Assistants Flagged 1 Thing" : `Your Assistants Flagged ${n} Things`);
