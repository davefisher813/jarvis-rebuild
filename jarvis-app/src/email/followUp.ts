// FOLLOW-UP THAT STOPS ITSELF (10/10 item 13, Astra: "Match the right person, thread and requested outcome. Cancel pending prompts on
// confirmed resolution. Recheck immediately before prompting. ... Treat automatic replies and vague replies separately. ... If coverage
// is stale, say Cannot verify instead of No reply.").
//
// One open Waiting record gets at most ONE line in Needs You, and which line is decided here, from what is known at the moment it is
// drawn: the record, the newest message in its own thread, and how lately that mailbox was really read.
//
// What his record keeps (IMPLEMENTATION-SPEC 08 E13, Dave's Email spec): a reply is shown, never acted on, and nothing closes on its
// own. So an answer does not resolve the record; it CHANGES THE LINE, from "follow up" to "they replied, is this handled?", and the
// follow-up prompt never fires for something that was answered. An out-of-office is not an answer. A reply that only promises one
// ("I'll get back to you") is not one either, and is said as what it is. A mailbox that was not read lately enough to know is said as
// that: the app never says nobody replied when it has not looked.
//
// Pure. The reads are the caller's (today/EmailToday.tsx).
import type { WaitingData, WaitingItem } from "../substrate/waiting/types";
import { isAutoSubject } from "./autoReply";

export interface Latest { message_id: string; internal_date: string; from_address: string; from_name: string; subject: string; account_id: string; auto_reply?: boolean; snippet?: string }
export interface Mailbox { id: string; address: string; state: string; last_sync_at: string | null; sync_state?: string | null }

/** What the newest message in the thread is, against this record. */
export type ReplyKind = "none" | "answer" | "auto" | "vague" | "other";

// A reply that acknowledges and delivers nothing. Short by nature: a long message that happens to open with "thanks" is read as an answer.
const VAGUE_WHOLE = /^(?:got it|ok(?:ay)?|k|thanks|thank you|thx|noted|received|will do|sure|sounds good|on it|yep|yes|ack(?:nowledged)?)[\s.!,]*(?:thanks|thank you)?[\s.!]*$/i;
const VAGUE_INSIDE = /\b(?:get back to you|let me (?:check|look|see|find out)|i(?:'| wi)ll (?:check|look into|find out|see|follow up|circle back|let you know|have (?:it|that|this) (?:to you )?(?:soon|shortly|later|by))|look(?:ing)? into (?:it|this|that)|work(?:ing)? on (?:it|this|that)|circle back|will (?:send|share|confirm|get) (?:it|that|this|them)?\s*(?:to you )?(?:soon|shortly|later|asap|by|tomorrow|next week)|bear with me|give me (?:a|some) (?:few )?(?:day|days|time|minute|sec)|haven't (?:had a chance|gotten to it)|still (?:waiting|working|checking))\b/i;

/** Does the sender look like the person this record waits on? Their saved addresses first; with none saved, their name. */
function fromThem(data: Pick<WaitingData, "counterpartyDisplay">, latest: Latest, theirs: readonly string[]): boolean | null {
  const from = latest.from_address.trim().toLowerCase();
  if (theirs.length > 0) return theirs.some((a) => a.trim().toLowerCase() === from);
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  const who = words(data.counterpartyDisplay ?? "");
  if (who.length === 0) return null;
  const sender = new Set([...words(latest.from_name ?? ""), ...words(from.split("@")[0] ?? ""), ...words((from.split("@")[1] ?? "").split(".")[0] ?? "")]);
  return who.some((w) => sender.has(w));
}

/** `own`: his own addresses. `theirs`: the saved addresses of the contact the record names, if it names one. */
export function replyKind(data: Pick<WaitingData, "startedAt" | "threadId" | "status" | "counterpartyDisplay">, latest: Latest | undefined, own: readonly string[], theirs: readonly string[] = []): ReplyKind {
  if (!latest || !data.threadId || data.status !== "open") return "none";
  if (!(Date.parse(latest.internal_date) > Date.parse(data.startedAt))) return "none";
  if (own.some((a) => a.toLowerCase() === latest.from_address.toLowerCase())) return "none";
  if (latest.auto_reply === true || isAutoSubject(latest.subject)) return "auto";
  // Somebody else on the thread is not the person he is waiting on. Unknown is not held against them: it is read as an answer to look at.
  if (fromThem(data, latest, theirs) === false) return "other";
  const said = (latest.snippet ?? "").replace(/\s+/g, " ").trim();
  if (said && said.length <= 240 && (VAGUE_WHOLE.test(said) || VAGUE_INSIDE.test(said))) return "vague";
  return "answer";
}

/** How lately a mailbox must really have been read for "nobody replied" to be something the app may imply. */
export const FRESH_MS = 20 * 60_000;
export type Coverage = { fresh: true } | { fresh: false; why: "disconnected" | "stale" | "unknown"; since: string | null };

export function coverageOf(box: Mailbox | null | undefined, now: number): Coverage {
  if (!box) return { fresh: false, why: "unknown", since: null };
  if (box.state !== "connected") return { fresh: false, why: "disconnected", since: box.last_sync_at };
  const at = box.last_sync_at ? Date.parse(box.last_sync_at) : NaN;
  if (!Number.isFinite(at) || now - at > FRESH_MS || box.sync_state === "failed" || box.sync_state === "stale" || box.sync_state === "paused") return { fresh: false, why: "stale", since: box.last_sync_at };
  return { fresh: true };
}

export type Prompt =
  | { kind: "none" }
  /** A deadline that is genuinely unresolved: due, mail read lately, and nothing that answers it. `note` is what did come. */
  | { kind: "follow_up"; overdue: boolean; note?: "auto" | "vague" | "other" }
  /** An answer arrived. The follow-up is off; he says whether it is handled. */
  | { kind: "review"; from: string; at: string }
  /** Due, and the mailbox it would arrive in has not been read lately enough to say. */
  | { kind: "cannot_verify"; overdue: boolean; why: "disconnected" | "stale" | "unknown"; since: string | null };

/** The one line an open record gets, if any. A record with no thread is watched nowhere: its day is simply its day. */
export function promptFor(w: WaitingItem, latest: Latest | undefined, box: Mailbox | null | undefined, own: readonly string[], theirs: readonly string[], today: string, now: number): Prompt {
  const d = w.data;
  if (d.status !== "open") return { kind: "none" };
  const kind = replyKind(d, latest, own, theirs);
  // An answer cancels the follow-up whenever it came: before the day, on it, or after a prompt was already up.
  if (kind === "answer" && latest) return { kind: "review", from: latest.from_name || latest.from_address, at: latest.internal_date };
  if (!d.followUpOn || d.followUpOn > today) return { kind: "none" };
  const overdue = d.followUpOn < today;
  if (!d.threadId) return { kind: "follow_up", overdue };
  const cover = coverageOf(box, now);
  if (!cover.fresh) return { kind: "cannot_verify", overdue, why: cover.why, since: cover.since };
  return { kind: "follow_up", overdue, ...(kind === "auto" || kind === "vague" || kind === "other" ? { note: kind } : {}) };
}

/** One prompt per underlying thing (item 13: "Suppress duplicates across mail, tasks and Room"). The Waiting line carries a thread: a
 *  task born from the same thread, and a finding an assistant raised about the same record, are the same thing said twice. */
export function sameThing(prompted: readonly WaitingItem[]): { threads: Set<string>; keys: Set<string> } {
  return { threads: new Set(prompted.map((w) => w.data.threadId).filter((t): t is string => !!t)), keys: new Set(prompted.map((w) => "waiting:" + w.id)) };
}

/** The one fact a line in Needs You wears for a prompt, and its colour. */
export function promptFact(p: Prompt): { text: string; tone: "warn" | "red" } | null {
  if (p.kind === "none") return null;
  if (p.kind === "review") return { text: "They Replied", tone: "warn" };
  if (p.kind === "cannot_verify") return { text: "Can’t Verify a Reply", tone: "warn" };
  return p.overdue ? { text: "Follow Up Is Late", tone: "red" } : { text: "Follow Up Today", tone: "warn" };
}
/** What a record's own sheet says about replies. Null where there is nothing to say (no thread, not due, nothing came). */
export function replyWords(p: Prompt | undefined, day: (iso: string) => string): string | null {
  if (!p || p.kind === "none") return null;
  if (p.kind === "review") return "They Replied " + day(p.at.slice(0, 10));
  if (p.kind === "cannot_verify") return p.why === "disconnected" ? "Can’t Verify · Mail Not Connected" : p.since ? "Can’t Verify · Mail Last Checked " + day(p.since.slice(0, 10)) : "Can’t Verify · Mail Not Checked";
  return p.note === "auto" ? "Only an Auto-Reply Came" : p.note === "vague" ? "They Said They’d Get Back" : p.note === "other" ? "Someone Else Replied" : "None Yet";
}
