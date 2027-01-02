// USEFUL WHEN THE AI FAILS (10/10 item 11, Astra: "Save the original line to a private pending inbox with its original timestamp and
// context. Show Saved for later only after durable persistence. Reinterpret against the original date and check changed circumstances
// before acting.").
//
// A line the app could not read without the AI used to wait on a Try Again that lived in memory and read the line against whatever
// day it was tapped on: "tomorrow morning" said at 11:59 PM and retried two days later was filed for the wrong morning. Now the line
// is kept IN HIS OWN CONVERSATION, on the answer that says so: when he said it, what day and time it was, and what he was looking at.
// That is the pending inbox. It is his account's, it is on every device his chat is on, and it goes nowhere else.
//
// When the AI is back, each one is put to him once, read against the day he said it. A day that has passed is never acted on: he is
// shown the day it meant and the words go back in the box for him to say again. Picking one up, or dropping it, is written down
// before anything is done, so it cannot be offered, or done, twice.
import type { AboutRecord } from "./aboutRecord";
import { classifyLine } from "../paste/deterministic";
import { saidThen } from "./chatPrompt";
import type { ChatMessage } from "./ChatService";

export interface Later {
  text: string;
  /** ISO instant he said it. */
  saidAt: string;
  /** His local day and clock then: what "tomorrow" and "at 9" are read from. */
  day: string;
  clock: string;
  about?: AboutRecord;
  /** Kept because the card it was waiting on was set aside by his next line (26 December 2026), not because the AI was off. It is
   *  offered again when he has stopped, with the AI on or off, and it asks again before anything is saved. */
  aside?: true;
  /** Why it has not gone through. Absent on a line kept before 26 December 2026: the AI was off. */
  why?: HeldFor;
  /** The message of his it answers. The same line gone through again is the same line, and makes nothing twice (sameId.ts). */
  line?: string;
  /** Only these parts of it are left to do. The rest was done when he said it. */
  left?: string[];
  /** Its words were pasted, so nothing in them is taken for his own. */
  pasted?: true;
  /** It is a long document of his, and this is what he picked to have done with it (longPaste.ts). */
  doc?: "pull" | "sum";
  /** The picture he sent with it is with his receipts already: what is left is to read it. */
  filed?: true;
  /** How often it has gone again by itself, when it last went, and when it goes next. */
  tries?: number;
  tried?: number;
  next?: number;
  /** It is going through now: from which phone, and since when. Another one leaves it alone. */
  going?: { by: string; at: number };
}

// A DROPPED CONNECTION NEVER LOSES HIS WORDS (Dave, 26 December 2026: "the message holds, retries, and completes when the connection returns. No
// 'try again' dead ends."). The same record holds a line for every reason it can be stuck. It is in the conversation, so it outlives the app being
// closed and is on every device; it goes again by itself; and what became of it is written on the line before and after, so two phones never both
// answer it.
/** net: the phone could not reach anything. busy: the AI did not answer this time. down: the AI is out until somebody mends it. off: he has it
 *  switched off, or its limit is spent. */
export type HeldFor = "net" | "busy" | "down" | "off";
export const HELD_WORDS: Record<HeldFor, string> = {
  net: "Holding this · It goes through by itself when you’re back online",
  busy: "Holding this · It goes again by itself in a moment",
  down: "Holding this · It goes through by itself when the AI is back",
  off: "Holding this · It goes through by itself when the AI is on",
};
export const GOING = "Going through now", WENT = "Went through";
/** `cause`: what went wrong, in the words the thread uses for it (failureWords.ts), without its advice to try again. */
export const heldWords = (why: HeldFor, cause?: string): string => {
  const said = cause?.split(" · ").map((p) => p.replace(/, then (?:ask|try) again$/i, "")).filter((p) => !/\btry (?:again|a )|\bcheck your connection\b/i.test(p)).join(" · ");
  return (said ? `${said}\n` : "") + HELD_WORDS[why];
};
/** How long until it goes again by itself: soon at first, then less often, and never faster than the outage it waits on is asked about. */
export const againIn = (why: HeldFor, tries: number): number => (why === "down" || why === "off" ? 15 * 60_000 : [15_000, 30_000, 60_000, 180_000, 600_000][Math.min(tries, 4)]!);
/** Another phone that started it has this long to finish before it is taken for gone. */
export const GOING_MS = 3 * 60_000;
/** After this it is put to him instead of done: what he said yesterday may not be what he wants today. */
export const HELD_FOR_MS = 24 * 3_600_000;

/** Is it the AI it waits for? A line held because his records or the network could not be reached goes with the AI off too: it said it would, and it
 *  never went (30 December 2026, Duet's stress test). One that turns out to need the AI is held again for that, and says so. */
export const forAI = (l: Later): boolean => l.why === "down" || l.why === "off";
/** Does it go now, by itself? `ai`: the AI can be asked. `back`: when he last came back online, or back to the app, or switched the AI on: every line
 *  that has not been tried since then goes once for it, and never round and round. */
export function goesNow(l: Later, o: { now: number; online: boolean; ai: boolean; me: string; back?: number }): boolean {
  if (!l.why || l.aside || !o.online || (!o.ai && forAI(l))) return false;
  if (o.now - Date.parse(l.saidAt) > HELD_FOR_MS) return false;
  if (l.going && l.going.by !== o.me && o.now - l.going.at < GOING_MS) return false;
  return (o.back ?? 0) > (l.tried ?? 0) || o.now >= (l.next ?? 0);
}
/** Is it put to him instead: from before this, set aside, or too long ago to do without asking? */
export const isAsked = (l: Later, now: number): boolean => !l.why || !!l.aside || now - Date.parse(l.saidAt) > HELD_FOR_MS;

export const LATER_WORDS = "Saved for later · I’ll bring it back when the AI is on";
export const LATER_ASIDE = "Kept for later · Nothing is saved yet";

/** The lines still waiting, oldest first: saved for later and neither picked up nor dropped since. */
export function laterOpen(history: ChatMessage[]): { id: string; later: Later }[] {
  const done = new Set(history.map((m) => m.data.provenance?.laterDone).filter(Boolean));
  return history.filter((m) => m.data.provenance?.later && !done.has(m.id))
    .map((m) => ({ id: m.id, later: m.data.provenance!.later! }))
    .sort((a, b) => a.later.saidAt.localeCompare(b.later.saidAt));
}

const fmtDay = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const fmtClock = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h! < 12 ? "AM" : "PM"}`; };

export interface LaterRead {
  /** The day the line meant, read from the day he said it. Null: it names no day. */
  meant: string | null;
  start: string | null;
  /** That day, or that time today, is behind him now. */
  stale: boolean;
  /** The line to run now. Its day is written out, so reading it today cannot move it. Null when stale. */
  run: string | null;
}

/** A waiting line read against the day he said it, and checked against today. */
export function readLater(l: Later, today: string, clock: string): LaterRead {
  const e = classifyLine(l.text, l.day, { now: l.clock });
  const meant = e.date ?? e.reminder?.startDate ?? null;
  const start = e.start ?? e.reminder?.time ?? null;
  const stale = !!meant && (meant < today || (meant === today && !!start && start < clock));
  if (stale) return { meant, start, stale, run: null };
  const said = `${fmtDay(l.day)}, ${fmtClock(l.clock)}`;
  // A day the app's own reader is sure of is written into the line itself. Anything else goes to the model with when it was said,
  // so "in two days" is counted from then and a day that has passed is asked about, not guessed.
  const [, mo, d] = (meant ?? "").split("-").map(Number);
  const dated = meant && e.confident ? (e.reminder ? `remind me to ${e.title} ${mo}/${d} at ${fmtClock(start!)}`
    : e.kind === "event" && start ? `${e.title} ${mo}/${d} at ${fmtClock(start)}` : e.kind === "task" && !e.recurrence ? `${e.title} ${mo}/${d}` : null) : null;
  if (dated) {
    const back = classifyLine(dated, today, { now: clock });
    if ((back.date ?? back.reminder?.startDate) === meant && (back.start ?? back.reminder?.time ?? null) === start && back.title === e.title) return { meant, start, stale, run: dated };
  }
  return { meant, start, stale, run: meant || l.day !== today ? `${l.text}\n${saidThen(said)}` : l.text };
}

/** The card's lines: his words, when he said them, and the day they meant. */
export function laterLines(l: Later, r: LaterRead): string[] {
  return [
    `“${l.text.length > 160 ? l.text.slice(0, 159) + "…" : l.text}”`,
    `Said ${fmtDay(l.day)}, ${fmtClock(l.clock)}`,
    ...(r.meant ? [`Meant ${fmtDay(r.meant)}${r.start ? ", " + fmtClock(r.start) : ""}` + (r.stale ? " · That Has Passed" : "")] : []),
  ];
}
