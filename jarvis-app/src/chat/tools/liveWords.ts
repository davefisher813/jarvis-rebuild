// WHAT MAY BE DRAWN OF AN ANSWER STILL BEING WRITTEN (line 19 of his list of 26 December 2026: answers appear word by word).
//
// A whole answer is judged before he sees it (ChatFlow, askModel): one that ends nowhere is thrown away and asked again, and a sentence that says something was
// done which was not is taken out. The words on their way are judged by the same rules and in the same order, each time more of them land, so what he watches
// being written is the answer he is going to have. Three things follow, and nothing else is decided here:
//
//   - only WHOLE sentences. The last piece may still grow, and its next word could be the one that makes it a claim, so it waits for the piece after it.
//   - an answer that has shown itself to be a dead end is not drawn at all: it is about to be thrown away, and what was up of it goes at once.
//   - a sentence the saved answer will not have is never on the page, not for a frame.
//
// Pure, and a file of its own because it needs both halves of the judging (deadEnds.ts reads turnWords.ts).

import { deadEnd } from "./deadEnds";
import type { Outcome } from "./dispatcher";
import { WRITE_TOOL_NAMES } from "./registry";
import { HANDED, NOTHING_LEFT } from "./toolPrompt";
import { besideTheCard, tallyOf, wholePieces, withoutClaims, type CardTally } from "./turnWords";

/** The reads that say what was done before now. A turn that did nothing else is reporting it, and a report is true. */
const REPORTS = ["get_activity", "read_conversation", "search_conversation", "check_records"];

/** How a turn's words are read, from what it has called. `change`: his line asked for one. */
export function readingOf(outcomes: readonly Outcome[], change: boolean): { strict: boolean; report: boolean } {
  const strict = change || outcomes.some((o) => (WRITE_TOOL_NAMES as readonly string[]).includes(o.call.name));
  return { strict, report: !strict && outcomes.some((o) => o.state === "ran" && REPORTS.includes(o.call.name)) };
}

/** Something came of the turn: a change made or up for his tap, a question put to him, a job his agents have. */
export const cameOf = (outcomes: readonly Outcome[], cards: CardTally): boolean => cards.made > 0 || cards.opened > 0 || outcomes.some((o) => o.talk);

/** The rest of what the judging needs to know. `own`: it is his own line and not a question. `needs`: something is wanted. `words`: he asked for the words themselves
 *  (deadEnds.ts). `again`: it has been told once what it missed. */
export interface LiveRead { change: boolean; own: boolean; needs: boolean; words: boolean; again: boolean }

/** "Got it." and "Sure thing!" stand in front of the answer, and of the ones that end nowhere too: an opening this short waits for the sentence after it. */
const OPENING = 20;

/** The part of a tool turn's answer that may be drawn now. Empty while there is nothing to draw, and again when what was drawn is not going to stand. */
export function wordsSoFar(text: string, outcomes: readonly Outcome[], { change, own, needs, words, again }: LiveRead): string {
  let said = wholePieces(text);
  if (NOTHING_LEFT.test(text)) return "";
  const cards = tallyOf(outcomes, () => undefined), { strict, report } = readingOf(outcomes, change);
  if (!cameOf(outcomes, cards)) {
    if (said.trim().length < OPENING || HANDED.test(said)) return "";
    if (deadEnd(said, { made: false, question: !own, words, ...(again ? {} : { needs }) })) return "";
    if (!again && !own && !report && withoutClaims(said, cards, strict).screened) return "";
  }
  for (const kind of ["asked", "handed"] as const) if (outcomes.some((o) => o.talk === kind)) said = besideTheCard(said, kind);
  return (report ? said : withoutClaims(said, cards, strict).text).trim();
}

/** The same for the plain chat, which has no tools: its answer is saved as it was written, unless it says there is no way to do it here. */
export function plainSoFar(text: string, o: { question: boolean; needs: boolean }): string {
  const said = wholePieces(text).trim();
  return said.length < OPENING || deadEnd(said, { made: false, ...o }) === "cannot" ? "" : said;
}
