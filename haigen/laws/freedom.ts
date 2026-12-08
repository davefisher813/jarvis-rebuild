// THE FREEDOM MODEL: one pure function from (which AI, which tool) to what the
// machine does. No prompt reaches it, so nothing the Brain says can change it.
//
// Three inputs decide every call:
//   1. the AI's freedom setting, from the Record (Never / Ask me / You're free);
//      a setting Dave has not given reads as Never;
//   2. the tool's class (read, write, draft, send, delete);
//   3. the class's CEILING: the most freedom any AI can have for that class,
//      whatever its own setting says. Each ceiling stands on a Record entry, or
//      is a default the builder set pending Dave's word, which must then be the
//      tighter choice and says so.
//
// effective = the tighter of the AI's setting and the class ceiling, and then:
//   never -> refused
//   ask   -> a read runs; anything else becomes a proposal Dave taps
//   free  -> runs
//
// Why a read runs under Ask me: JARVIS's standing law for the model's hands is
// "reads free, writes ask with the exact content" (docs/jarvis-unified/
// CHAT-TOOLS.md, Record entry FREEDOM_RULINGS.readsFree). Under Never, nothing
// runs, reads included.

import type { AI, RecordData } from "../record/types";
import type { ActionClass, Decision, Freedom } from "./types";

const RANK: Record<Freedom, number> = { never: 0, ask: 1, free: 2 };
export const tighter = (a: Freedom, b: Freedom): Freedom => (RANK[a] <= RANK[b] ? a : b);

/** The Record entries the model stands on, by role. Checked by the law: each must be a settled entry. */
export const FREEDOM_RULINGS = {
  /** The three settings exist and every AI has one. */
  settings: "order.what-haigen-is",
  /** Reads free, writes ask with the exact content. */
  readsFree: "chat-tools.reads-free-writes-ask",
  /** Nothing external sends without Dave's approval of the exact final version. */
  sendsAsk: "communication.nothing-external-without-approval",
} as const;

export type CeilingBasis =
  | { kind: "ruling"; entry: string }
  | { kind: "default-pending-ruling"; why: string };

export interface Ceiling {
  max: Freedom;
  basis: CeilingBasis;
}

export const CEILINGS: Record<ActionClass, Ceiling> = {
  read: { max: "free", basis: { kind: "ruling", entry: FREEDOM_RULINGS.readsFree } },
  write: { max: "free", basis: { kind: "ruling", entry: FREEDOM_RULINGS.settings } },
  draft: { max: "free", basis: { kind: "ruling", entry: FREEDOM_RULINGS.settings } },
  send: { max: "ask", basis: { kind: "ruling", entry: FREEDOM_RULINGS.sendsAsk } },
  delete: {
    max: "ask",
    basis: {
      kind: "default-pending-ruling",
      why: "Dave has not ruled whether any AI may delete without his tap; until he does, a delete asks.",
    },
  },
};

/** An AI's own setting as the machine reads it: unset is Never. */
export function settingOf(ai: AI | undefined): Freedom {
  return ai?.freedom ?? "never";
}

export function decide(aiId: string, cls: ActionClass, record: RecordData): Decision {
  const ai = record.ais.find((a) => a.id === aiId);
  const reasons: string[] = [];
  const rulings: string[] = [];

  if (!ai) {
    return { outcome: "refused", effective: "never", reasons: [`${aiId} is not one of Dave's AIs in the Record`], rulings: [FREEDOM_RULINGS.settings] };
  }
  const own = settingOf(ai);
  if (ai.freedom === null) reasons.push(`Dave has not set ${ai.name}'s freedom, so it reads as Never`);
  else {
    reasons.push(`${ai.name} is set to ${WORDS[own]}`);
    if (ai.freedomRuling) rulings.push(ai.freedomRuling);
  }
  rulings.push(FREEDOM_RULINGS.settings);

  const ceiling = CEILINGS[cls];
  const effective = tighter(own, ceiling.max);
  if (effective !== own) {
    reasons.push(`a ${cls} is held to ${WORDS[ceiling.max]} for every AI`);
  }
  if (ceiling.basis.kind === "ruling") rulings.push(ceiling.basis.entry);
  else if (effective !== own) reasons.push(ceiling.basis.why);

  if (effective === "never") return { outcome: "refused", effective, reasons, rulings: dedupe(rulings) };
  if (effective === "ask" && cls !== "read") {
    reasons.push("so it waits for Dave's tap on the exact content");
    return { outcome: "proposed", effective, reasons, rulings: dedupe(rulings) };
  }
  if (effective === "ask") rulings.push(FREEDOM_RULINGS.readsFree);
  return { outcome: "ran", effective, reasons, rulings: dedupe(rulings) };
}

const WORDS: Record<Freedom, string> = { never: "Never", ask: "Ask me", free: "You're free" };
const dedupe = (xs: string[]) => [...new Set(xs)];
