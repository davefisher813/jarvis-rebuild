// THE ONE STATE IN WORDS (0084 and 0085). Who is here, what needs a look, and whether the checks themselves still run, for the Room, the
// Hub and Needs You. Pure: every surface draws what these return, so none of them can say something the others do not.
//
// Presence is the server's own record of a live wait, never a check-in time (Alfred's settled design). A flag is one incident: a title
// that says what went wrong, then the job it is about. The database's own detail text is for the agents and is never drawn.

import { isSendFlag, type AgentFlag, type HubAgent, type RoomState, type SeatLine, type WakeProofBoard } from "./hubClient";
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
  /** 0114: this line is his morning report waiting. Its tap opens the report (today/MorningReport.tsx), which is the acknowledgment. */
  report?: true;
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
    // 0111: the server's own nightly question to each door, timed to the answer. The flag's subject is the connection and the name the
    // door answers to, so a connection two agents share says which of them it was.
    case "wake_proof_missed": return `${f.subject.split(":").slice(1).join(":").trim() || who} Missed the Nightly Wake Check`;
    // 0114 (his picks K4 and K5): the daily report stood unread for twelve hours, or could not be made or sent. New work waits on him.
    case "digest_unread": return "Your Morning Report Is Waiting";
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
    const about = f.kind === "knock_no_answer" ? "A Message Is Waiting" : f.kind === "knock_held_back" ? "Assistants Get It at Check-In" : f.kind === "wake_proof_missed" ? "No Answer Inside a Minute" : f.kind === "digest_unread" ? "New Work Is Paused Until You Open It" : [f.work_title ? titleCase(f.work_title) : "", f.kind === "uncertain_effect" && f.target ? `To ${f.target}` : ""].filter(Boolean).join(", ");
    return {
      id: f.id, lines: [titleOf(f), about], at: day === "Today" ? clock ?? "" : day ?? "",
      act: f.kind === "uncertain_effect" ? "settle" : f.acknowledged_at ? "none" : "ack",
      ...(f.kind === "digest_unread" ? { report: true as const } : {}),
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

/** LAST NIGHT'S PROOF IN WORDS (0111): one line per name the server asked, for the Hub. The seconds are the one measurement itself: no
 *  average and no percentile is ever drawn from a handful of nights (hub/roomTiming.ts: none under 200). An assistant nothing can wake
 *  reads No Door Yet, never a pass. A result older than two days is not last night's and is not drawn: the check has stopped, and the
 *  line says nothing sooner than something stale. */
export const PROOF_WORDS = { head: "Nightly Wake Check", noDoor: "No Door Yet", noWakes: "No Wakes Left", held: "Wake Held Back", slow: "Took Over a Minute", none: "No Answer", waiting: "Checking…" } as const;
export interface ProofLine { key: string; id: string; name: string; fact: { text: string; tone?: "warn" } }
export function proofLines(board: WakeProofBoard | null, now: Date = new Date()): ProofLine[] {
  if (!board) return [];
  return board.names.filter((l) => now.getTime() - Date.parse(l.night + "T00:00:00Z") < 2 * 86_400_000).map((l) => {
    const secs = l.seconds === null || l.seconds === undefined ? null : Math.max(1, Math.round(Number(l.seconds)));
    const fact = l.result === "pass" && secs !== null ? { text: `Answered in ${secs} Second${secs === 1 ? "" : "s"}` }
      : l.result === "slow" ? { text: PROOF_WORDS.slow, tone: "warn" as const }
      : l.result === "no_answer" ? { text: PROOF_WORDS.none, tone: "warn" as const }
      : l.result === "no_door" ? { text: PROOF_WORDS.noDoor }
      // its knock was one of the day's 24 and they were spent: said in the held-back flag's own words, and no trouble of that assistant's
      : l.result === "held" ? { text: l.held_by === "rule" ? PROOF_WORDS.held : PROOF_WORDS.noWakes }
      : { text: PROOF_WORDS.waiting };
    return { key: `${l.connection_id}/${l.name.toLowerCase()}`, id: l.connection_id, name: l.name, fact };
  });
}
