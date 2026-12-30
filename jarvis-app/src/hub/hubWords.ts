// THE HUB IN WORDS (migration 0078, Dave's order of 18 December). His three tiers per assistant and per action, the check-in
// rhythm he sets, and what waits for an assistant, as the app says them. Pure: every surface that draws the hub reads these.

import type { AgentWaiting, HubAction, HubAgent, HubTier, Rhythm, RoomMessage } from "./hubClient";
import { clock12 } from "../shared/clock";
import { dayHead } from "./format";

export const ROOM_WORDS = {
  title: "The Room",
  row: "The Room",
  empty: "No Messages Yet",
  emptySub: "Your Assistants Read It When They Check In",
  closed: "Opens Once Your Assistants Are Connected",
  none: "All Your Agents, One Conversation",
  noneSub: "Connect ChatGPT, Claude or Another Agent and Talk to Them All Here",
  connect: "Connect an Agent",
  placeholder: "Message Everyone",
  toEveryone: "To Everyone",
  to: (name: string) => `To ${name}`,
  toYou: "To You",
  pickTo: "Send To",
  everyone: "Everyone",
  gone: "Not Sent · Choose Who It Is For",
  chooseTo: "Choose Who It Is For",
  sent: "Sent",
  sending: "Sending",
  uploading: "Uploading",
  still: "Still Sending",
  trying: "HAiGEN Is Slow \u00b7 Still Sending",
  waiting: "Sends When You’re Back Online",
  notSent: "Not Sent",
  back: "Not Sent · Your Words Are in the Box",
  fileGone: "That File Isn’t on This Phone Now · Attach It Again",
  fileRefused: "That File Can’t Be Sent · Try Another",
  message: (name: string) => `Message ${name}`,
  /** A named agent the server would not take: his words stay, and he picks again. */
  seatGone: "Not Sent · That Agent Can’t Be Named Now",
} as const;

/** Catalog M075: "Each assistant > Action > Never, Ask me or Free". The words for each action. */
export const ACTION_WORDS: Record<HubAction, string> = {
  read: "Read Your Work Board and Rulings",
  talk: "Talk in the Room",
  ask: "Ask You Questions",
  coordinate: "Take, Hand Off and Record Work",
  request: "Ask to Change Your Tasks and Decisions",
};
export const ACTIONS: HubAction[] = ["read", "talk", "ask", "coordinate", "request"];

/** The tiers an action may take. A change to his records is never Free (Dave, 18 Dec: "Keep unattended remote execution off"). */
export const TIERS_FOR: Record<HubAction, HubTier[]> = {
  read: ["free", "never"], talk: ["free", "never"], ask: ["free", "never"], coordinate: ["free", "never"], request: ["ask", "never"],
};
export const TIER_WORDS: Record<HubTier, string> = { free: "You’re Free", ask: "Ask Me", never: "Never" };

/** What is not offered to an assistant at all (0076): his card governs these in the chat, and an assistant cannot ask for them. */
export const NOT_OFFERED = ["Delete Anything", "Anything That Contacts Another Person", "Anything That Spends Money", "Any Calendar Change"] as const;
export const NOT_OFFERED_ACCOUNT = "Not Offered to Assistants";

export const RHYTHM_WORDS: Record<Rhythm["every"], string> = {
  none: "Not Set", hour: "Every Hour", "four_hours": "Every 4 Hours", day: "Every Day", week: "Every Week",
};
export const DAY_WORDS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** "09:00" as his clock says it: "9:00 AM". */
export function clockWords(at: string): string {
  const [h, m] = at.split(":").map(Number);
  const d = new Date(2000, 0, 1, h ?? 0, m ?? 0);
  return clock12(d);
}

/** Every half hour of the day, for the time picker. */
export const HALF_HOURS: string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/** The rhythm in one phrase: "Every Day at 9:00 AM", "Every Monday at 8:00 AM". */
export function rhythmWords(r: Rhythm): string {
  if (r.every === "day") return `Every Day at ${clockWords(r.at)}`;
  if (r.every === "week") return `Every ${DAY_WORDS[r.day] ?? "Week"} at ${clockWords(r.at)}`;
  return RHYTHM_WORDS[r.every];
}

/** A rhythm with the kind changed, keeping a time and a day already chosen. */
export function withEvery(r: Rhythm, every: Rhythm["every"]): Rhythm {
  const at = "at" in r ? r.at : "09:00";
  const day = "day" in r ? r.day : 1;
  if (every === "day") return { every, at };
  if (every === "week") return { every, at, day };
  return { every } as Rhythm;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** A moment as his own day and clock: "Today", "Tomorrow", "Yesterday" or "Mon, Dec 21", then the time. */
export function momentFacts(iso: string, now: Date = new Date()): string[] {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return [];
  const tmrw = new Date(now); tmrw.setDate(now.getDate() + 1);
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  const day = sameDay(d, now) ? "Today" : sameDay(d, tmrw) ? "Tomorrow" : sameDay(d, yest) ? "Yesterday"
    : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return [day, clock12(d)];
}

/** The one fact an assistant's row says about its check-in: late (warn), or when it is next due. Nothing when no rhythm is set. */
export function checkinFact(a: Pick<HubAgent, "late" | "next_due_at" | "rhythm">, now: Date = new Date()): { text: string; tone?: "warn" } | null {
  if (a.late) return { text: "Late to Check In", tone: "warn" };
  if (a.rhythm.every === "none" || !a.next_due_at) return null;
  return { text: `Checks In ${momentFacts(a.next_due_at, now).join(" ")}` };
}

/** How much waits for an assistant, as counted facts: "2 Messages", "1 Answer". A zero says nothing. */
export function waitingFacts(w: HubAgent["waiting"]): string[] {
  const n = (k: number, one: string, many: string) => (k > 0 ? `${k} ${k === 1 ? one : many}` : null);
  return [
    n(w.room, "Message", "Messages"), n(w.answers, "Answer", "Answers"), n(w.questions, "Question", "Questions"),
    n(w.handoffs, "Handoff", "Handoffs"), n(w.requests, "Decision on Its Asks", "Decisions on Its Asks"),
  ].filter((x): x is string => x !== null);
}

/** Who a message is to, as its row says it. Everyone says nothing; to Dave only is "To You" for him. */
export function toWords(m: Pick<RoomMessage, "to" | "to_name">): string | null {
  if (m.to === "owner") return ROOM_WORDS.toYou;
  if (m.to === "agent") return ROOM_WORDS.to(m.to_name ?? "One Assistant");
  return null;
}

/** The room by day, oldest first, for the day dividers. */
export function byDay(msgs: readonly RoomMessage[], now: Date = new Date()): Array<{ day: string; msgs: RoomMessage[] }> {
  const out: Array<{ day: string; msgs: RoomMessage[] }> = [];
  for (const m of [...msgs].sort((a, b) => a.at.localeCompare(b.at))) {
    const day = dayHead(momentFacts(m.at, now)[0] ?? "", m.at);
    const last = out[out.length - 1];
    if (last && last.day === day) last.msgs.push(m); else out.push({ day, msgs: [m] });
  }
  return out;
}

/** One line per thing waiting for an assistant, in the order it will read them. */
export function waitingRows(w: AgentWaiting): Array<{ key: string; title: string; fact: string }> {
  return [
    ...w.room.map((m) => ({ key: "m" + m.id, title: m.body, fact: `From ${m.from}` })),
    ...w.answers.map((q) => ({ key: "a" + q.id, title: q.question, fact: "Your Answer" })),
    ...w.questions_for_me.map((q) => ({ key: "q" + q.id, title: q.question, fact: "A Question for It" })),
    ...w.handoffs_offered.map((h) => ({ key: "h" + h.id, title: h.work_title ?? h.objective ?? "Work", fact: "Handed to It" })),
    ...w.requests_decided.map((r) => ({ key: "r" + r.id, title: r.work_title ?? "Its Ask", fact: REQUEST_OUTCOME[r.status] ?? "Decided" })),
    ...w.work.map((x) => ({ key: "w" + x.id, title: x.title, fact: "Its Work" })),
  ];
}
const REQUEST_OUTCOME: Record<string, string> = {
  approved: "You Approved Its Ask", declined: "You Declined Its Ask", done: "Its Ask Was Made", failed: "Its Ask Could Not Be Made",
  stale: "Its Ask Went Stale", undone: "Its Ask Was Undone", cancelled: "Its Ask Was Cancelled",
};

/** An assistant's page before the hub is live (0078 not yet applied, or no keys yet). */
export const HUB_CLOSED = "Check-In, What It May Do and What Waits for It Open Once Your Assistants Are Connected";
export const CHECKIN_WORDS = {
  head: "Check-In",
  rhythm: "Rhythm",
  clock: "Time",
  day: "Day",
  never: "Has Not Checked In Yet",
  last: "Last Checked In",
  late: "Late to Check In",
  next: (when: string) => `Next ${when}`,
  foot: "When It Checks In, It Is Handed Everything Waiting for It",
  saved: "Saved",
} as const;
/** Seeing his day (0093), whatever door it comes in by. Its own switch, beside the tiers: a new assistant starts at Never, and only he turns it on. */
export const DAY_GRANT_WORDS = {
  action: "See Your Day",
  checksHead: "What It Checks for You",
  checksFoot: (name: string) => `${name} Wrote These · It Looks at Them Every Time It Checks In`,
} as const;
/** Starting a build (0102). Its own switch, beside the tiers: every assistant starts at Ask Me, and only he moves it. Ask Me: a build it
 *  opens wears its tracker at once and waits on his Approve. You're Free: its own first step is taken as approved, and the record says so. */
export const BUILD_GRANT_WORDS = {
  action: "Start a Build",
} as const;
export const TIERS_HEAD = "What It May Do";
export const TIERS_FOOT = "Ask Me Puts Its Ask on Your Card First · Never Turns It Away";
export const WAITING_WORDS = {
  head: (name: string) => `Waiting for ${name}`,
  none: "Nothing Waiting",
  foot: (name: string) => `Handed Over When ${name} Checks In`,
} as const;

/** Who a bubble is from and to, as ONE fact (a line has one grey): his own says only whom it went to; an assistant's says its name. */
const speaker = (m: Pick<RoomMessage, "from" | "author_seat">) => (m.author_seat && m.author_seat !== m.from ? `${m.author_seat} (${m.from})` : m.from);
export function bubbleWho(m: Pick<RoomMessage, "from" | "from_kind" | "to" | "to_name" | "author_seat">): string | null {
  if (m.from_kind === "user") return m.to === "agent" ? ROOM_WORDS.to(m.to_name ?? "One Assistant") : null;
  if (m.to === "owner") return `${speaker(m)} to You`;
  if (m.to === "agent") return `${speaker(m)} to ${m.to_name ?? "One Assistant"}`;
  return speaker(m);
}

/** The Room's row on the Hub: who spoke last, never the words themselves (the row is a door, the thread is where words are read). */
export function lastWords(m: Pick<RoomMessage, "from" | "from_kind" | "author_seat">): string {
  return m.from_kind === "user" ? "Last From You" : `Last From ${speaker(m)}`;
}
