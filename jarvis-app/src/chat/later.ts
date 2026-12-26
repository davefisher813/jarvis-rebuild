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
  about?: { kind: string; id: string; label: string };
  /** Kept because the card it was waiting on was set aside by his next line (26 December 2026), not because the AI was off. It is
   *  offered again when he has stopped, with the AI on or off, and it asks again before anything is saved. */
  aside?: true;
}

export const LATER_WORDS = "Saved for later · I’ll bring it back when the AI is on";
export const LATER_ASIDE = "Kept for later · Nothing is saved yet";
export const LATER_STILL = "Still saved for later · The AI isn’t back yet";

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
