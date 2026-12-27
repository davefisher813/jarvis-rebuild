// WHAT THE CHAT CANNOT DO ITSELF GOES TO HIS AGENTS (Dave, 26 December 2026: "Whatever the limits are on HAiGEN that you all don't have as agents,
// the flow just naturally goes to you all, then you all figure it out."). Never "I can't", never an offer to make it a task instead: the job goes to
// the Room with the whole conversation, this line of the conversation says so and where it stands, and the answer comes back under it.
//
// THE LINE IS WRITTEN BEFORE THE JOB IS SENT, with the key it is sent under. So a job is never lost between the two, one that could not go waits on
// its line and goes by itself, and however many times or from however many phones it is sent it is one message (0090, `room_post_once`).
//
// WHERE IT STANDS IS THE SERVER'S WORD, never the app's: nobody awake, waiting to be picked up, who has it, a question for him, done, or it could not
// be done. "Done" is said only when the one who did it said so. Pure; the sending and the reading are useTeam.ts.
import type { AskOption } from "./ask";
import type { RoomMessage } from "../hub/hubClient";
import { HAND_JOB } from "../intake/words";
import { clock12 } from "../shared/clock";

/** Why it is theirs. `asked`: he spoke to them himself, so it is his words and nothing added. */
export type HandWhy = "past" | "off" | "down" | "none" | "asked";
export type HandState = "waiting" | "sent" | "working" | "asks" | "answered" | "done" | "cannot" | "back";
export interface Hand {
  /** His words for it. */
  job: string;
  why: HandWhy;
  /** What the app was told when it tried, for them: "The AI account is out of credit". */
  cause?: string;
  /** The key of its Room message. The same key is the same message. */
  key: string;
  state: HandState;
  /** When it got to where it stands. */
  at: number;
  /** Who has it, or who answered. */
  who?: string;
  /** Nobody was awake at the last look. */
  asleep?: true;
  /** Nobody is connected who could take it. */
  alone?: true;
  /** It was sent and did not get there. Until then nothing is said about reaching them. */
  tried?: true;
  /** `asked` only: the one he named is not connected, so it is not posted to where nobody reads. */
  off?: true;
  /** `asked` only: who he said it to, and exactly what goes to them. */
  to?: { connection: string | null; name: string } | null;
  body?: string;
  /** Taken back after it had gone: they were told to stop. */
  told?: true;
  /** The line of his it came from, when he sent a picture or a document with it: they get it too. */
  line?: string;
}
/** What is said on his answer to one of them while it has not gone. */
export const ANSWER_OWED = "I can’t reach them right now · Your answer goes by itself as soon as I can";
/** Still going: it is looked at again until it is not. */
export const handOpen = (h: Hand | undefined): h is Hand => !!h && h.state !== "done" && h.state !== "cannot" && h.state !== "back";

const first = (s: string, n = 70) => { const one = s.replace(/\s+/g, " ").trim().replace(/[.!]+$/, ""); return one.length > n ? one.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : one; };

/** What its line says: the job in his words, then where it stands. */
export function handWords(h: Hand): string {
  if (h.why === "asked") return `Going to ${h.to?.name ?? "your team"} · ${first(h.job)}\n${h.off && h.to ? `${h.to.name} is not connected right now · It goes by itself as soon as ${h.to.name} is` : "I can’t reach them right now · It goes by itself as soon as I can"}`;
  if (h.state === "back") return `${first(h.job)}\n${h.told ? "You took it back · They were told to stop" : "You took it back · Nobody has it"}`;
  const who = h.who ?? "Your team", head = `${h.state === "waiting" ? "Going to" : "Handed to"} your team · ${first(h.job)}`;
  const now = ((): string => {
    switch (h.state) {
      case "waiting": return h.alone ? "No agent is connected yet · Kept here, and it goes the moment one is" : h.tried ? "I can’t reach them right now · It goes by itself as soon as I can" : "On its way";
      case "sent": return h.asleep ? "Nobody is awake right now · It is in line and the answer lands here" : "Waiting for one of them to pick it up · The answer lands here";
      case "working": return `${who} has it · The answer lands here`;
      case "asks": return `${who} needs one thing from you · It is just below`;
      case "answered": return `${who} answered · It is just below`;
      case "done": return `Done by ${who} · ${clock12(new Date(h.at))}`;
      case "cannot": return `${who} couldn’t do it · What they said is below`;
    }
  })();
  return `${head}\n${now}`;
}

/** What they read. His own words to them go as he said them, with only what they lean on (team.ts, `carry`); a job goes with everything, and what he sent
 *  with it as links they can open (`files`, each the way the Room draws one: box/roomBody.ts). */
export function handBody(h: Hand, talk: string, files: readonly string[] = []): string {
  if (h.why === "asked") return h.body ?? h.job;
  return [HAND_JOB.lead, "", HAND_JOB.asked, h.job, "", ...files.flatMap((f) => [f, ""]), HAND_JOB.why[h.why], ...(h.cause ? [HAND_JOB.cause(h.cause)] : []), "", ...HAND_JOB.how, "", HAND_JOB.talk, talk].join("\n");
}
/** Where the conversation starts in one of those, so his own Room shows the job and keeps the rest folded. */
export const HAND_TALK = HAND_JOB.talk;
/** What of the conversation still fits beside it in one Room message. */
export const HAND_ROOM = 42_000;

export interface HandReply { kind: "done" | "asks" | "cannot" | "working" | "answered"; text: string; options?: string[] }
const MARK = /^\s*(done|finished|question|needs? (?:one thing|an answer)|can'?t|cannot|couldn'?t|working|on it|picked up)\s*[:.!-]\s*/i;
/** What one of them wrote back. With no word at its start it is an answer and is not called done. */
export function readReply(body: string): HandReply {
  const b = body.trim().replace(/[’]/g, "'"), m = MARK.exec(b), rest = (m ? b.slice(m[0].length) : b).trim();
  if (!m) return { kind: "answered", text: body.trim() };
  const word = m[1]!.toLowerCase();
  if (/^(?:done|finished)/.test(word)) return { kind: "done", text: rest || "Done" };
  if (/^(?:can|couldn)/.test(word)) return { kind: "cannot", text: rest || "It can't be done" };
  if (/^(?:working|on it|picked)/.test(word)) return { kind: "working", text: rest };
  const lines = rest.split("\n"), options = lines.flatMap((l) => { const o = /^\s*(?:[-*•]|\d{1,2}[.)])\s+(.+)$/.exec(l); return o ? [o[1]!.trim()] : []; }).slice(0, 5);
  return { kind: "asks", text: lines.filter((l) => !/^\s*(?:[-*•]|\d{1,2}[.)])\s+/.test(l)).join("\n").trim() || "A question for you", ...(options.length > 1 ? { options } : {}) };
}
/** The choices as his taps. The words are what goes back to the one who asked. */
export const replyOptions = (options: readonly string[]): AskOption[] => options.map((label, i) => ({ key: String(i + 1), label: label.length > 60 ? label.slice(0, 59).trimEnd() + "…" : label, say: label }));

/** What its line becomes with one more answer in. A finished one stays finished. */
export function handAfter(h: Hand, r: HandReply, who: string, at: number): Hand {
  if (!handOpen(h)) return h;
  const { asleep: _s, alone: _a, ...rest } = h;
  return { ...rest, state: r.kind, who, at };
}
/** Is this message an answer to that job? Its own mark, or, soon after and with nobody else's name on it, one that opens the way they were told to. */
export const repliesTo = (m: RoomMessage, room: { id: string; at: string; also?: readonly string[] }): boolean =>
  m.from_kind === "agent" && m.to !== "agent" && (m.reply_to === room.id || (!!m.reply_to && !!room.also?.includes(m.reply_to)) || (!m.reply_to && MARK.test(m.body.replace(/[’]/g, "'")) && Date.parse(m.at) > Date.parse(room.at) && Date.parse(m.at) - Date.parse(room.at) < 45 * 60_000));

/** Everything they wrote back about that job, in order. They answer the newest thing he said about it as often as the first (his answer to a question of theirs is
 *  a message of its own), and one of them going on from its own earlier word is still that job. Two of them talking to each other under it is not his answer. */
export function repliesFor(room: readonly RoomMessage[], asked: { id: string; at: string; also?: readonly string[] }): RoomMessage[] {
  const by = new Map<string, string | null>([asked.id, ...(asked.also ?? [])].map((id) => [id, null]));
  return [...room].sort((a, b) => a.at.localeCompare(b.at)).filter((m) => {
    const whose = m.reply_to ? by.get(m.reply_to) : undefined, goesOn = !!whose && whose === m.from_connection && m.from_kind === "agent" && m.to !== "agent";
    if (!repliesTo(m, asked) && !goesOn) return false;
    by.set(m.id, m.from_connection ?? "");
    return true;
  });
}

const ASKS = /^(?:(?:hey|ok(?:ay)?|so|please|and|also)[, ]+)*(?:can|could|would|will) you\b|^(?:(?:please|just|go|now)\s+)*(?:find|get|look|check|figure|make|write|draft|plan|compare|research|book|order|call|set|tell|show|give|explain|summari[sz]e|help|send|reply|pull|build|create|design|pick|choose|suggest|recommend|review|prepare|prep|print|sign|register|file|fill|cancel|change|move|update|fix|sort|organi[sz]e|track|watch|remind|log|add|start|stop|turn|read|translate|calculate|work out|do)\b|\b(?:i need (?:you|someone|help|to know)|i want (?:you|to know)|i'?d like you)\b/i;
/** Is it something he wants done or told? Somebody has to answer that. News and small talk are not a job for anybody. */
export const wantsAnswer = (text: string): boolean => /\?\s*$/.test(text.trim()) || /^(?:(?:who|what|when|where|why|how|which)(?:['’]?(?:s|re|d|ll))?|is|are|am|was|were|do|does|did|has|have|can|could|should|will|would)\b/i.test(text.trim()) || ASKS.test(text.trim());
