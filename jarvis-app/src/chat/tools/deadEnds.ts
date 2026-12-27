// NEVER "I CAN'T", NEVER AN OFFER WHERE THE THING ITSELF WAS ASKED FOR (Dave, 26 December 2026, on "I don't have a way to add events directly, only
// tasks. I can save these as tasks if you want reminders... Want me to do that?": "Things like this are just unacceptable these are basic functions
// of the app"). What the model writes is read for the ways a turn of its can end nowhere, before he sees it. Once it is asked again with what it
// missed; after that the job goes to his agents (ChatFlow, theRest), so what he said is always somebody's.
//
// The third is the worst of them, because it reads like an answer: "I've added both to your calendar" with no tool called. He is never told it, and
// never told to ask again either.
//
// "I can't find the dentist on your calendar" is an answer about his records, and is not one of these. Pure.

import { normalizeSpoken } from "../../paste/spoken";
import { readWhen } from "../../paste/when";
import { claimsDone } from "./turnWords";

/** He told it something with a day, an hour or an amount in it: a statement is the instruction, and an offer to do it is not an answer to one. */
export function holdsSomething(said: string, today: string): boolean {
  const w = readWhen(normalizeSpoken(said).toLowerCase(), today);
  return (!!w.day && !w.day.past) || !!w.time || !!w.repeat || !!w.until || /\$\s?\d|\b\d[\d,.]*\s*(?:dollars|bucks)\b/i.test(said);
}

const NO_WAY = /\b(?:I|we)(?:['’](?:m|re)|\s+(?:am|are))?\s+(?:currently\s+|still\s+|just\s+)?(?:(?:can['’]?t|cannot|can not)(?!\s+(?:find|see|tell|say|confirm|be (?:sure|certain)|read|match|know|speak to|imagine|believe|wait|argue|blame|complain|relate|think|stop|overstate|stress|thank))|(?:not |un)able to(?!\s+(?:find|see|tell|confirm|read))|don['’]?t (?:currently |yet )?have (?:a |an |any |the |access |direct )?(?:way|tool|tools|ability|access|means|option|permission)|do not (?:currently )?have (?:a |an |any |the |access |direct )?(?:way|tool|tools|ability|access|means|option|permission)|only (?:have|do|handle|support) \w+)|(?:['’]s|\b(?:is|are)) (?:outside|beyond|past) what I\b|\bnot (?:something|a thing) I (?:can|am able to|do)\b/i;
/** It says there is no way to do it here. That is never an answer, whatever he said, because there is. */
const NO_TOOL = /\b(?:I|we)\b[^.?!\n]{0,24}\b(?:don['\u2019]?t|do not)\s+(?:currently\s+|yet\s+|actually\s+)?have\s+(?:a\s+|an\s+|any\s+|the\s+|direct\s+)?(?:way|tools?|ability|access|means|option|permission)\s+(?:to|for|of)\b|\b(?:I|we)(?:['\u2019]m|\s+am|\s+are)?\s+(?:currently\s+|still\s+|just\s+)?(?:can['\u2019]?t|cannot|can not|not able to|unable to)\s+(?:directly\s+|actually\s+|currently\s+)?(?:add|create|make|schedule|save|move|reschedule|change|update|edit|delete|remove|cancel|log|record|put|set|remind)\b|\bI\s+(?:can\s+)?only\s+(?:have|add|create|make|handle|save|manage|do)\s+(?:a\s+)?tasks?\b/i;
const OFFER = /\b(?:do you want|would you like|want|shall|should)\s+(?:me|I)\b[^?\n]*\?|\bI can (?:save|add|set|make|create|turn|log|put|file|note|keep) (?:that|this|it|these|those|them)\b[^.?!\n]*\bif you(?:['’]d)? (?:want|like|prefer)\b|\blet me know if you(?:['’]d| would)? (?:want|like)\b/i;

export type DeadEnd = "cannot" | "offer" | "claimed";
/** `made`: something was done, put on a card, put to him or given to his agents this turn, so the words beside it are only words. `question`: he asked
 *  something, and an offer after the answer is manners. `needs`: there is something in what he said to do, to answer or to keep; under small talk only
 *  "there is no way to do that here" ends anywhere. */
export function deadEnd(text: string, o: { made: boolean; question: boolean; needs?: boolean }): DeadEnd | null {
  if (o.made || !text.trim()) return null;
  if (NO_TOOL.test(text)) return "cannot";
  if (o.needs === false) return null;
  if (!o.question && claimsDone(text)) return "claimed";
  if (NO_WAY.test(text)) return "cannot";
  return !o.question && OFFER.test(text) ? "offer" : null;
}
