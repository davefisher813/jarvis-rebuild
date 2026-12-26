// THE ONE STATE IN WORDS (0084 and 0085). Who is here, what needs a look, and whether the checks themselves still run, for the Room, the
// Hub and Needs You. Pure: every surface draws what these return, so none of them can say something the others do not.
//
// Presence is the server's own record of a live wait, never a check-in time (Alfred's settled design). A flag is one incident: a title
// that says what went wrong, then the job it is about. The database's own detail text is for the agents and is never drawn.

import { isSendFlag, type AgentFlag, type HubAgent, type RoomState, type SeatLine } from "./hubClient";
import { momentFacts } from "./hubWords";
import { titleCase } from "../shared/casing";
import { whoIsHere, type WhoLine } from "./jobWords";

export const STATE_WORDS = {
  head: "Needs a Look",
  happened: "It Happened",
  didNot: "It Did Not",
  gotIt: "Got It",
  all: "All That Need a Look",
  open: "Open Assistants",
  stopped: "Problem Checks Have Stopped",
  stoppedSub: "A Stuck Job May Not Be Noticed",
  notCurrent: "Not Current",
  lastRead: (at: string) => `Last Read ${at}`,
  slow: "Live Updates Paused",
} as const;

const RANK: Record<SeatLine["state"], number> = { holding: 0, unreachable: 1, gone_quiet: 2, scheduled: 3, away: 4 };

/** One line per assistant. An assistant with two sessions is here if either is; without the one state, the check-in words as before. */
export function whoLines(agents: readonly HubAgent[], state: RoomState | null, now: Date = new Date()): WhoLine[] {
  const base = whoIsHere(agents, now);
  if (!state) return base;
  const owes = new Set(state.flags.filter((f) => f.kind === "unacknowledged").map((f) => f.subject.split("/")[0]));
  return base.map((b) => {
    const seat = state.seats.filter((s) => s.connection_id === b.id).sort((x, y) => RANK[x.state] - RANK[y.state])[0];
    if (!seat) return b;
    if (seat.state === "holding") {
      if (owes.has(b.id)) return { ...b, state: { text: "Here, Message Not Confirmed", tone: "warn" as const }, at: "" };
      return { ...b, state: { text: seat.occupied ? "Here, on a Job" : "Here Now" }, at: "" };
    }
    if (seat.state === "unreachable") return { ...b, state: { text: "Can’t Be Reached", tone: "warn" as const }, at: "" };
    return b;
  });
}

export interface FlagLine {
  id: string; lines: [string, string]; at: string;
  /** settle: only his word can close it. ack: he has seen it. none: nothing to tap. */
  act: "settle" | "ack" | "none";
}

const DID: Record<string, string> = {
  "email.send": "An Email May Have Been Sent", "git.push": "A Code Change May Have Gone In", "git.merge": "A Code Change May Have Gone In",
  "vercel.deploy": "An App Update May Have Gone Live",
};

function titleOf(f: AgentFlag): string {
  const who = f.who ?? "An Assistant";
  switch (f.kind) {
    case "uncertain_effect": return DID[f.action ?? ""] ?? "Something May Have Been Done";
    case "urgent_unclaimed": return "Nobody Took an Urgent Job";
    case "urgent_start_missed": return `${who} Never Started an Urgent Job`;
    case "knock_no_answer": return `${who} Could Not Be Woken`;
    // 0101: the day's wakes are used and a message of his found an assistant asleep. Nothing is lost: it is handed over at the next check-in.
    case "knock_held_back": return "No Wakes Left Today";
    case "stalled": return `${who} Stopped Making Progress`;
    case "unacknowledged": return `${who} Has Not Confirmed a Message`;
    default: return "";
  }
}

/** What needs a look, oldest first. An unconfirmed message is on the assistant's own line in Who Is Here, not a card. The send trace's flags
 *  (0091) are not drawn: his own thread already says a message of his has not sent, with Try Again beside it, and a second notice of the
 *  same thing is noise (the team's call inside his 24 December ruling; they are for whoever keeps the app running). */
export function flagLines(state: RoomState | null, now: Date = new Date()): FlagLine[] {
  if (!state) return [];
  const out: FlagLine[] = state.flags.filter((f) => f.kind !== "unacknowledged" && !isSendFlag(f.kind)).map((f) => {
    const [day, clock] = momentFacts(f.raised_at, now);
    const about = f.kind === "knock_no_answer" ? "A Message Is Waiting" : f.kind === "knock_held_back" ? "Assistants Get It at Check-In" : [f.work_title ? titleCase(f.work_title) : "", f.kind === "uncertain_effect" && f.target ? `To ${f.target}` : ""].filter(Boolean).join(", ");
    return {
      id: f.id, lines: [titleOf(f), about], at: day === "Today" ? clock ?? "" : day ?? "",
      act: f.kind === "uncertain_effect" ? "settle" : f.acknowledged_at ? "none" : "ack",
    };
  });
  if (state.watchdog?.overdue) out.unshift({ id: "watchdog", lines: [STATE_WORDS.stopped, STATE_WORDS.stoppedSub], at: "", act: "none" });
  return out;
}

/** The ones that are his to settle or have not been seen: Needs You carries these, and drops one the moment he has seen it. */
export function needsHim(lines: readonly FlagLine[]): FlagLine[] {
  return lines.filter((l) => l.act !== "none" || l.id === "watchdog");
}

/** The Room's row on the Hub: how many things need a look. Nothing when nothing does. */
export function lookFact(state: RoomState | null): { text: string; tone: "warn" } | null {
  const n = needsHim(flagLines(state)).length;
  return n === 0 ? null : { text: n === 1 ? "1 Needs a Look" : `${n} Need a Look`, tone: "warn" };
}
