// ONE REQUEST, SEPARATE EFFECTS (10/10 item 09, Astra: "Turn a sentence into ordered steps. Show one compact summary with separate
// approvals for protected effects. Bind each to its exact preview. Express dependencies explicitly. Hold dependent effects when
// prerequisites fail. Retry only the missing step.").
//
// "Move my session with Kim to 11, let her know and watch for a reply" is three things in an order, and the second and third only make
// sense if the first happened. This reads such a line into steps from a CLOSED set the app itself can do: a calendar change, a message
// about that change, and a watch for the answer. A line holding anything else is not a plan and is read the way it always was.
//
// HIS RECORD GOVERNS THE MESSAGE (the chat's hands, 24 October 2026: "a send is never the agent's: it ends in the composer"). The
// message step writes a draft and parks it in Compose. Nothing here sends. Until he sends it himself the plan says the message is
// not sent, in those words.
//
// A REMINDER IS NOT ABOUT THE CHANGE (Dot's follow-up to item 09, 24 December 2026): "move Kim to 11, let her know and remind me Friday at
// 9 to bring the contract" is one chain and one thing beside it. The reminder waits on nothing: a move that is refused or fails still
// leaves him his reminder, asked for on its own card, and a retry never saves it twice.
import { readEventChange, type EventChange } from "./eventChange";
import { classifyLine } from "../paste/deterministic";

export type PlanStep =
  | { kind: "change"; change: EventChange }
  /** `who` is the name he said; null is "the client", "her", "them": whoever the event is with. */
  | { kind: "tell"; who: string | null; /** He said which way it goes: "text her", "email him". */ by?: "text" | "email" }
  | { kind: "watch" }
  /** His own words for a reminder with a time in it. It hangs on no other step. */
  | { kind: "remind"; words: string };

const SPLIT = /\s*(?:,\s*(?:and\s+then\s+|and\s+|then\s+)?|;\s*|\s+and\s+then\s+|\s+then\s+|\s+and\s+)/i;
const THEM = /^(?:(?:the|my)\s+)?(?:client|customer|other\s+(?:person|side)|them|him|her|everyone\s+(?:in\s+it|invited))$/i;
const TELL = /^(?:please\s+)?(?:notify|tell|email|text|message|ping|let)\s+(.+?)(?:\s+know)?(?:\s+that(?=\s+it))?(?:\s+(?:about\s+(?:it|that|the\s+(?:change|move|new\s+time))|(?:it|that)(?:'s|\s+is|\s+has)?\s+(?:moved|changed|cancell?ed|off)))?$/i;
/** "Ask him if that works": the message about the change asks just that. */
const ASK = /^(?:please\s+)?ask\s+(.+?)\s+(?:if|whether)\s+(?:that|it|this|the\s+new\s+(?:time|day))(?:['\u2019]s|\s+is|\s+works?|\s+will\s+work|\s+would\s+work)(?:\s+(?:ok(?:ay)?|fine|good|alright|all\s+right))?(?:\s+(?:for|with)\s+(?:him|her|them))?$/i;
const WATCH = /^(?:please\s+)?(?:(?:watch|wait|look(?:\s+out)?|listen|keep\s+(?:an\s+)?(?:eye|watch)(?:\s+out)?)\s+for\s+(?:a\s+|the\s+|an\s+|any\s+|their\s+|his\s+|her\s+)?(?:reply|response|answer)(?:\s+from\s+\S.*)?|track\s+(?:the\s+|a\s+|their\s+|his\s+|her\s+)?(?:reply|response|answer)|(?:tell|let)\s+me(?:\s+know)?\s+(?:if|when)\s+(?:they|he|she)\s+(?:repl(?:y|ies)|answers?|responds?|writes?\s+back|gets?\s+back(?:\s+to\s+me)?))$/i;

/** "Text Kim I'm running late": more than who. What he wants said is in his own words and is not about the change, so it is a message of its own. It went out as
 *  "dinner is moving, does the new time work for you" (28 December 2026). "Text Kim the new time" is about the change. */
const SAYS_MORE = /\s(?:i|i['\u2019]?(?:m|ll|ve|d)|we|we['\u2019]?(?:re|ll|ve|d)|its?|it['\u2019]s|he|she|they|you|your|is|are|was|were|will|won['\u2019]?t|can|can['\u2019]?t|to|at|by|in|on|for|with|from|about|that|this|when|where|what|how|if|so|because|cause|not|no|yes|yeah|thanks|thank|sorry|ok|okay|good|great|running|be|the\s+(?!(?:new|right|correct)\b)\S+|\d\S*)(?=[\s'\u2019.!]|$)/i;
/** The steps a line asks for, in order, or null when it is not a plan the app can run whole. */
export function readPlan(raw: string, today: string): PlanStep[] | null {
  const text = raw.trim().replace(/[.!]+$/, "");
  if (!text || text.length > 240 || /[\n?]/.test(text)) return null;
  const parts = text.split(SPLIT).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 4) return null;
  const change = readEventChange(parts[0]!);
  if (!change) return null;
  const steps: PlanStep[] = [{ kind: "change", change }];
  for (const part of parts.slice(1)) {
    if (WATCH.test(part)) {
      // A watch is for the answer to a message: with no message in the plan there is nothing to watch for.
      if (steps.some((s) => s.kind === "watch") || !steps.some((s) => s.kind === "tell")) return null;
      steps.push({ kind: "watch" });
      continue;
    }
    if (/^(?:please\s+|also\s+)*remind\s+me\b/i.test(part)) {
      const words = part.replace(/^(?:please\s+|also\s+)+/i, "");
      // One the app can read whole, clock and all. "Remind me when she replies" and one with no time are left to the reader they had.
      if (/^remind\s+me\s+(?:when|if|once|after|before|unless)\b/i.test(words) || steps.some((s) => s.kind === "remind") || !classifyLine(words, today).reminder) return null;
      steps.push({ kind: "remind", words });
      continue;
    }
    const tell = TELL.exec(part) ?? ASK.exec(part);
    if (!tell || steps.some((s) => s.kind !== "change" && s.kind !== "remind")) return null;
    const who = tell[1]!.trim();
    if (/^me$/i.test(who) || (!THEM.test(who) && SAYS_MORE.test(who))) return null;
    const by = /^(?:please\s+)?text\b/i.test(part) ? "text" as const : /^(?:please\s+)?email\b/i.test(part) ? "email" as const : undefined;
    steps.push({ kind: "tell", who: THEM.test(who) ? null : who, ...(by ? { by } : {}) });
  }
  return steps;
}

/** The line again with which of a repeat he means said in it: he was asked, and the rest of what he said still stands. */
export function scoped(raw: string, which: "one" | "all"): string {
  const cut = SPLIT.exec(raw.trim()), at = cut ? cut.index : raw.trim().length;
  return `${raw.trim().slice(0, at)} ${which === "one" ? "just this one" : "every time"}${raw.trim().slice(at)}`;
}

/** The words of the message about a change. Plain, his to edit in Compose, and built from the event as it was and as it is now. */
export function tellWords(first: string, title: string, change: { kind: "move"; was: string; now: string } | { kind: "cancel"; was: string }): { subject: string; body: string } {
  return change.kind === "move"
    ? { subject: `${title} is moving`, body: `Hi ${first},\n\n${title} is moving to ${change.now}${change.was ? `, from ${change.was}` : ""}.\n\nDoes the new time work for you?` }
    : { subject: `${title} is cancelled`, body: `Hi ${first},\n\n${title} on ${change.was} is cancelled.\n\nLet me know if you want to find another time.` };
}

export type StepState = "waiting" | "done" | "refused" | "failed" | "held";
/** One line for where the plan stands: "Moved · Message unsent". Read from each step's own state, never from a claim. */
export function standing(steps: PlanStep[], states: StepState[]): string {
  return steps.map((s, i) => {
    const st = states[i]!;
    if (s.kind === "change") return st === "done" ? (s.change.kind === "move" ? "Moved" : "Cancelled") : s.change.kind === "move" ? "Not moved" : "Not cancelled";
    if (s.kind === "remind") return st === "done" ? "Reminder saved" : "Reminder not saved";
    if (s.kind === "tell") return st === "done" ? "Message drafted, not sent" : "Message unsent";
    return st === "done" ? "Watching for the reply" : "Reply not watched";
  }).join(" · ");
}
