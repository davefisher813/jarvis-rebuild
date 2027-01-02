// THE ASK (the team's agreement of 22 December 2026, Dave's order of 26 December 2026: "One Ask card system in the conversation: a single
// record that runs question, answer, queued, running, done or failed, with the receipt or the failure shown in that same card").
//
// WHAT IT IS. One line of the conversation (a chat_message) that needs something of him, or did. It is written once and changed in place: the
// card he answers becomes the line that says what was done. Because it is a line of his conversation it is on every device he has, it is
// there after a reload, it is in Needs You until it is answered (today/), and it is never copied into a list of its own.
//
// FOUR KINDS. A question is answered in words. A choice is answered with a tap, or in words. An approval holds one exact change
// (tools/proposals.ts, ProposalContent) and what it runs into. A suggestion is a change or a page, with why now, to take or wave off.
//
// ONE OPEN AT A TIME. `whichOpen` decides which, from the records and from what he has tapped. The rest are one line each. Nothing here
// steals the screen or the keyboard, and nothing new is drawn while he is talking or typing (box/capturing.ts).
//
// THE CHANGE IS KEPT AS TEXT. The database drops every null inside a record it merges (0031), and "no due date" is a null: kept as data, an
// approval would come back as a different one. As text it comes back to the letter, and so does its hash.
//
// Pure: no service, no clock but the one handed in.

import type { ChatMessage } from "./ChatService";
import type { ProposalContent, ProposalTool } from "./tools/proposals";
import type { IdeaMark } from "./ideas";

export type AskKind = "question" | "choice" | "approval" | "suggestion";
export type AskState = "open" | "queued" | "running" | "done" | "failed" | "blocked" | "declined" | "undone";

export interface AskOption {
  key: string;
  label: string;
  sub?: string;
  /** The change this option makes, exactly (ProposalContent as text). Its label says how it lands. */
  act?: string;
  /** Or the words it stands for, answered as if he had typed them. */
  say?: string;
  /** The record those words are about. Left out, the key is that record's own id; "" when it is about none. */
  pin?: string;
  /** Or a job for his agents, in his words (chat/hand.ts). */
  job?: string;
}

export interface Ask {
  kind: AskKind;
  state: AskState;
  /** When it was last put up, or last changed state (ms). A card is good for five minutes from here; after that it is drawn again from the
   *  record as it is now, on his tap. */
  at: number;
  title: string;
  lines?: string[];
  /** The button that does it, named for what it does. */
  yes?: string;
  danger?: true;
  /** The exact change (ProposalContent as text), and who asked for it. */
  act?: string;
  tool?: ProposalTool;
  /** His own words, read surely: his settings decide whether it asks (ownRule.ts). Absent: a paste, a guess or somebody else's idea, and it
   *  always asks. */
  own?: true;
  /** It came out of words he pasted. */
  pasted?: true;
  /** What it runs into on his calendar. Worked out again each time the card is drawn, and no part of what he approves. */
  clash?: string[];
  options?: AskOption[];
  /** A question's own words around his answer: "Coffee with Sam Friday at " + what he says. */
  fill?: string;
  /** Why now (a suggestion). */
  why?: string;
  /** `why` is the words of the assistant it is from (`by`): shown, and kept, as a quote of them. */
  quoted?: true;
  /** Which suggestion it is, and, once he has waved it off, why and for how long (ideas.ts). */
  idea?: IdeaMark;
  /** The record it is about, so Needs You never lists the same thing twice. */
  about?: { kind: string; id: string };
  /** Nothing is lost if he never answers it ("What did you mean?" about a slip of the thumb): it stays in the conversation and is not put in
   *  Needs You. */
  quiet?: true;
  /** One of his assistants is asking: their name, and the question's id on the server. */
  by?: string;
  question?: string;
  /** The plan it is a job of (its message id), its place in the order, and the job it waits for. */
  plan?: { id: string; n: number; after?: number };
  /** `owed`: it is his answer to one of his agents and has not reached them yet. It goes by itself (useTeam.ts). */
  answer?: { key?: string; words?: string; at: number; owed?: true };
  /** He answered it in words and not with a tap: which line of his that was, and the card as it stood before it, as text. Changed and sent again, that line is said to
   *  the same card (inPlaceOf.ts; asks.ts, reopen). */
  said?: { line: string; was: string };
  /** Why it failed, or what it waits on. `look`: the record is not what the card showed, so it has to be drawn again first. */
  error?: string;
  look?: true;
  /** One of his own settings stands in the way, so the line carries the way to that setting. */
  never?: true;
  /** The way back (tools/jobUndo.ts, as text), and the line once it is undone. */
  undo?: string;
  back?: string;
  /** What of it could not be done, exactly (ProposalContent as text). */
  rest?: string;
  /** AM or PM he did not say: the likelier one is what was saved, and this makes it the other, one tap beside Undo. */
  flip?: { label: string; act: string };
}

/** A card is good for this long from when it was drawn (tools/proposals.ts, APPROVAL_MS). */
export const CARD_MS = 5 * 60_000;
/** A record of the conversation that holds several jobs: the outcome in his words. Its jobs are asks of their own (`Ask.plan`). */
export interface Plan {
  title: string; n: number;
  /** Every job of it, with the line it goes on, written in the same breath as the plan: the app can close between two lines, and the rest are still known. */
  all?: { id: string; ask: Ask }[];
}

/** How long an Undo stays on the line. */
export const UNDO_FOR_MS = 7 * 86_400_000;
/** A change that was being made this long ago, with no end written, was cut off: the app closed on it. */
export const CUT_OFF_MS = 60_000;

/** His words in the gap a question left: at the end of `fill`, or where it has "\u2026". */
export const filledIn = (fill: string, words: string): string => (fill.includes("\u2026") ? fill.replace("\u2026", () => words) : fill + words);
export const askOf = (m: ChatMessage | undefined): Ask | null => m?.data.provenance?.ask ?? null;
export const actOf = (text: string | undefined): ProposalContent | null => {
  if (!text) return null;
  try { const v = JSON.parse(text) as ProposalContent; return v && typeof v.kind === "string" ? v : null; } catch { return null; }
};
export const keepAct = (c: ProposalContent): string => JSON.stringify(c);
/** Is this line a receipt: something was changed or made ready, and whether it was taken back since? A question answered, or a choice that only led
 *  on to something else, is not. */
export const didThings = (m: ChatMessage): boolean => {
  const p = m.data.provenance, a = askOf(m);
  return m.data.role === "jarvis" && !p?.plan && (a ? (a.state === "done" || a.state === "undone") && !!(a.act || a.undo || a.back) : p?.kind === "action");
};

/** The card, as it is when that line of his answers it. */
export const saidBy = (a: Ask, line: string): Ask => { const { said: _s, ...was } = a; return { ...was, said: { line, was: JSON.stringify(was) } }; };

/** Is it waiting on him? */
export const isOpen = (a: Ask | null): a is Ask => a?.state === "open";
export const openAsks = (msgs: readonly ChatMessage[]): ChatMessage[] => msgs.filter((m) => isOpen(askOf(m)));
/** The ones that need him, for Needs You. */
export const waitingAsks = (msgs: readonly ChatMessage[]): ChatMessage[] => openAsks(msgs).filter((m) => !askOf(m)!.quiet);

/** What a screen reader and the assistant's own memory hear of a card: its question, then its lines. */
export const askWords = (a: Pick<Ask, "title" | "lines" | "clash" | "why" | "quoted" | "by">): string =>
  [a.title, ...(a.lines ?? []), ...(a.clash ?? []), ...(a.why ? [a.quoted ? `${a.by ?? "Your Assistant"}: \u201c${a.why}\u201d` : a.why] : [])].filter((l) => l !== "").join("\n");

const NONE: ReadonlySet<string> = new Set();
/** What he did last with a card, on this screen. */
export interface LastAnswer { at: number; kind: AskKind }

/**
 * The one card drawn open, by its message id; every other open ask is one line. In order:
 *   the one he tapped, while it is still open;
 *   the newest one that came up since he last said something, or that he has not seen yet because it came up while he was talking or typing
 *   (`unseen`). An approval does not open by itself right after he answered an approval: the next one would land under a thumb that is still
 *   tapping. It opens on his tap. A question may follow a question.
 */
export function whichOpen(msgs: readonly ChatMessage[], tapped: string | null, last: LastAnswer | null, now: number, unseen: ReadonlySet<string> = NONE): string | null {
  const open = openAsks(msgs).filter((m) => !askOf(m)!.plan || !hasOpenBefore(msgs, m));
  if (tapped && open.some((m) => m.id === tapped)) return tapped;
  const said = [...msgs].reverse().find((m) => m.data.role === "user");
  const since = said ? said.data.ts : "";
  const fresh = open.filter((m) => (m.data.ts >= since || unseen.has(m.id)) && now - askOf(m)!.at < CARD_MS);
  const top = fresh[fresh.length - 1];
  if (!top) return null;
  const kind = askOf(top)!.kind;
  const afterAnswer = last && last.kind === "approval" && last.at >= (since ? Date.parse(since) : 0);
  return afterAnswer && (kind === "approval" || kind === "suggestion") ? null : top.id;
}

/** Another job of the same plan, earlier in the order, is still waiting on him: that one is asked first. */
function hasOpenBefore(msgs: readonly ChatMessage[], m: ChatMessage): boolean {
  const p = askOf(m)!.plan!;
  return msgs.some((x) => { const a = askOf(x); return isOpen(a) && a.plan?.id === p.id && a.plan.n < p.n; });
}

/** Has the card run past its five minutes? Then it is a line until he taps it, and is drawn again from the record as it is now. */
export const isStale = (a: Ask, now: number): boolean => !!a.act && now - a.at >= CARD_MS;
/** Can the line still be undone? */
export const canUndo = (a: Ask | null, now: number): a is Ask & { undo: string } => a?.state === "done" && !!a.undo && now - a.at < UNDO_FOR_MS;
/** A change the app was making when it closed. One of his own free ones is made again (its ids and its check make that safe); any other is
 *  put back up for him. */
export const wasCutOff = (a: Ask | null, now: number): a is Ask => a?.state === "running" && now - a.at > CUT_OFF_MS;

// ---- SEVERAL JOBS IN ONE ASK ----
//
// Done in order, each with its own permission and its own receipt. A job that waits on nothing is never held by one that is waiting for him or
// that failed. A job that depends on another waits for it, and is blocked, and says so, when that one does not go through; it is never done
// anyway, and it goes on by itself if he tries the first again and it works.

export interface Job { id: string; ask: Ask }
export type PlanStepNow = { id: string; to: "start" } | { id: string; to: "blocked"; on: number } | { id: string; to: "queued" };

export const jobsOf = (msgs: readonly ChatMessage[], plan: string): Job[] =>
  msgs.flatMap((m) => { const a = askOf(m); return a?.plan?.id === plan ? [{ id: m.id, ask: a }] : []; }).sort((x, y) => x.ask.plan!.n - y.ask.plan!.n);

/** The next thing to do with a plan, from its jobs' own records, or null when nothing can move. */
export function planNext(jobs: readonly Job[]): PlanStepNow | null {
  for (const j of jobs) {
    const a = j.ask;
    if (a.state !== "queued" && a.state !== "blocked") continue;
    const on = a.plan!.after === undefined ? null : jobs.find((x) => x.ask.plan!.n === a.plan!.after) ?? null;
    if (!on || on.ask.state === "done") return { id: j.id, to: "start" };
    const over = on.ask.state === "failed" || on.ask.state === "declined" || on.ask.state === "undone" || on.ask.state === "blocked";
    if (over && a.state === "queued") return { id: j.id, to: "blocked", on: on.ask.plan!.n };
    if (!over && a.state === "blocked") return { id: j.id, to: "queued" };
  }
  return null;
}
