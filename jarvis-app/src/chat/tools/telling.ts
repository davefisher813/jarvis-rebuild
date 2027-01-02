// IS HE TELLING IT, OR ASKING (28 December 2026). A question makes nothing, and "I might" is not yet. What he tells it can stand anywhere in a line: at the
// start, or after the talk ("Karen's receipt I stuck that in the mail this morning so cross that off"). It was looked for at the start only, and in a line of
// 240 letters at most, so most of what he dictated came back to him on a card. Pure.
import { looksLikeQuestion } from "../answers";
import { unreached } from "../spelled";

const DO_IT = "(?:add|put|set|make|move|push|bump|slide|shift|switch|swap|change|fix|cut|cross|mark|check|tick|take|turn|stop|start|skip|drop|pause|undo|reopen|rename|remind|tell|text|call|email|book|schedule|resched(?:ule)?|block|save|log|note|write|jot|track|keep|get|give|cancel|delete|remove|clear|pencil|throw|stick|update|let'?s|let\\s+us|remember|poke|nudge|ping|wake|do|find|send|order|pin|hold|call\\s+it)";
const BEFORE_IT = "(?:so|and|then|but|just|please|pls|also|oh|ok|okay|yeah|hey|instead|now|go\\s+ahead(?:\\s+and)?|(?:can|could|would|will)\\s+(?:you|somebody|someone)|i\\s+(?:need|want|would\\s+like)\\s+you\\s+to|don'?t\\s+forget\\s+to|make\\s+sure\\s+(?:to|you))";
const ORDER = new RegExp(`(?:^\\s*|[,;:.!?\\n]\\s*|\\b${BEFORE_IT}\\s+)(?:please\\s+|just\\s+|also\\s+)*${DO_IT}\\b`, "i");
/** Is something asked for in it: "move it to Tuesday", "... so cross that off", "can you put it down"? */
export const orders = (s: string): boolean => ORDER.test(s.replace(/[\u2018\u2019]/g, "'"));

/** What he asks himself, or asks about: whatever stands in it is not decided. */
const WONDERS = /^(?:\W*(?:so|and|but|hey|ok|okay|oh|um|uh|like|wait)\b)*\W*(?:should|shall|what\s+if|would\s+it|is\s+it\s+(?:ok|okay|worth|too)|do\s+(?:i|we)|does|can\s+(?:i|we)|could\s+(?:i|we)|may\s+i|am\s+i|did\s+(?:i|we)|have\s+i|will\s+(?:i|it|that)|if\s+(?:i|we)\b(?=.*\b(?:does|do|will|would|is|are|am)\s+(?:it|that|i|we|there|he|she|they)\b))/i;
const MIGHT = /\b(?:might|thinking\s+(?:about|of|maybe)|considering|not\s+sure\s+(?:if|whether)|don'?t\s+know\s+(?:if|whether|yet)|what\s+if|wondering|maybe\s+(?:i|we)(?:'ll|\s+should|\s+could|\s+can)?|haven'?t\s+decided|on\s+the\s+fence|if\s+i\s+(?:can|could|end\s+up))\b/i;
/** "When I'm done with Tyler" says when, and asks nothing. */
const SAYS_WHEN = /^(?:when(?:ever)?|where|how|what|who)\s+(?:i|we|you|he|she|they|it|my|the|this|that|i'm|we're|he's|she's|they're|it's)\b[^?]*$/i;
/** "I'm done" and "that's fine" are told, and so is everything that is not asked. One that only wonders is told when an order comes behind it. */
const told = (s: string): boolean => (WONDERS.test(s) ? false : looksLikeQuestion(s) && !SAYS_WHEN.test(s) ? orders(s) : !(s.length <= 200 && MIGHT.test(s) && !orders(s)));

export const sentences = (line: string): string[] => unreached(line).replace(/[\u2018\u2019]/g, "'").split(/(?<=[.?!])\s+|\n+/).filter((s) => /[a-z0-9]/i.test(s));
/** What stands for something said just before it, so the sentence before it counts as well. */
const POINTS_IN = /\b(?:it|that|this|them|those|these|both|him|her|one)\b/i;
/** The part of his line that tells or asks for something. A sentence that only asks a question is left out, unless what follows points back at it. */
export function toldIn(line: string): string {
  const all = sentences(line), on = all.map(told);
  if (!on.some(Boolean)) return "";
  return all.filter((_s, i) => on[i] || (on[i + 1] && POINTS_IN.test(all[i + 1]!))).join("\n");
}

const WHO = "(?!(?:i|we|you|i'm|we're|it|that|this|what|who|there|which|nobody|and|but|so)\\b)[a-z][\\w'.-]*";
const REPORTS = new RegExp(`(?:^|[,.;!?\\n]\\s*|\\b(?:so|and|but|hey|oh|fyi|btw)\\s+)(?:my\\s+|the\\s+|our\\s+)?${WHO}(?:\\s+${WHO})?\\s+(?:just\\s+|also\\s+)?(?:says?|said|told\\s+(?:me|us)|wants?|asked|texted|called|emailed|wrote|needs|mentioned|confirmed|would\\s+like|is\\s+asking|let\\s+(?:me|us)\\s+know)\\b`, "i");
/** Somebody else said it and he only passes it on: "Coach says practice is at 6 now". With an order of his own behind it, or his own yes ("I told her that's
 *  fine"), it is his (the team's rule of 22 December 2026: nothing on his calendar changes on another's word). */
export const passedOn = (line: string): boolean => { const t = line.replace(/[\u2018\u2019]/g, "'"); return REPORTS.test(t) && !orders(t) && !/\b(?:i|we)\s+(?:said|told|agreed|ok'?d)\b/i.test(t) && !CONCLUDES.test(t); };
/** "The dentist just called, so it's Thursday the 18th now": what somebody told him, and then what it comes to in his own words. */
const CONCLUDES = /\bso\s+(?:now\s+)?(?:it's|it\s+is|that's|we're|we\s+are|i'm|i\s+am|i\s+have|we\s+have|i've\s+got|we've\s+got|i\s+gotta|we\s+gotta|i'll|we'll)\b/i;
