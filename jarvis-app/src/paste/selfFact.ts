import type { StrandCategory } from "../brain/strands/types";

// QUICK ADD, THE FACT LANE (Brain build handoff 5.0, Dave 2026-08-31: manual
// entry "isn't going away, and there's no downside to it - make it the
// easiest, quickest, most user-friendly it can possibly be, everywhere in
// the app").
//
// The failure this fixes, exactly: type "I never work out on Sundays" into
// Quick Capture today and it becomes a TASK called "I Never Work Out On
// Sundays", sitting on a list waiting to be ticked. The one sentence a person
// is most likely to want the app to REMEMBER was the one shape capture could
// not hold.
//
// Three laws, all of them refusals:
//
//   1. DETERMINISTIC, NEVER THE MODEL. A standing fact about a person is not
//      something a language model gets to decide it heard. This file matches
//      stated shapes or returns null; the AI fallback never sees a fact and
//      can never promote a line into one.
//   2. A DATE MEANS IT IS NOT A FACT. "Dinner with Marco Thursday" is an
//      event no matter how it is phrased. classifyLine consults this only
//      after the date and time reads have failed, and this file refuses
//      anything carrying a weekday-plus-time shape on its own as well.
//   3. THE CATEGORY IS A GUESS, AND IT SAYS SO. The receipt renders the
//      category with chips to change it, same as every other capture. A
//      wrong bucket is one tap from right; a wrong KIND is the expensive
//      mistake, and that is the part this file is strict about.
//
// The text is kept VERBATIM. Titles get titleCase elsewhere in this pipeline;
// a fact is the user's own sentence about themselves and is never rewritten,
// which is the same law note bodies already live under.

export interface SelfFact {
  /** The sentence, exactly as typed. */
  text: string;
  /** Best-guess strand category. Always changeable on the receipt. */
  category: StrandCategory;
}

// The stated shapes. Every one of these is a person saying something that is
// true across days, which is what separates a fact from a to-do.
const SHAPES: RegExp[] = [
  // "I never work out on Sundays", "I always read at night", "I don't do
  // mornings", "I can't focus after 9", "I won't take calls before noon"
  /^i\s+(never|always|usually|generally|tend to|prefer|hate|love|don't|do not|can't|cannot|won't|will not|avoid|refuse to)\b/i,
  // "my best hours are the morning", "my rule is one big thing a day"
  /^my\s+\w+(\s+\w+)?\s+(is|are|works|work)\b/i,
  // "family dinner is non-negotiable", "Sundays are off limits"
  /\b(is|are)\s+(non-negotiable|nonnegotiable|off limits|off-limits|sacred|a hard line|a rule)\b/i,
  // "never schedule anything before 10" - an imperative-looking standing rule
  /^never\s+\w+/i,
  // "I work best in the morning", "I think better after a run"
  /^i\s+\w+\s+(best|better|worst)\b/i,
];

// How something is today, not how it is: "my back is sore" was kept as a standing fact about him (26 December 2026).
export const FOR_NOW = /^(?:(?:so|really|very|too|still|just|not|all|pretty|kind(?:a| of)|sort of|super|a bit|a little|getting|being|going|about|only|also|already|always|never|almost|completely|totally)\b|(?:sore|tired|sick|late|early|busy|full|dead|broken|slow|fast|fine|good|great|bad|awful|terrible|done|ready|here|there|gone|crazy|insane|killing|stressed|happy|sad|mad|angry|upset|annoying|annoyed|cold|hot|warm|hungry|dying|low|empty|open|closed|down|up|off|on|out|over|back|in|wrong|right|correct|weird|loud|quiet|heavy|light|easy|hard|tough|better|worse|best|worst|amazing|perfect|okay|ok|nice|cool|dumb|stupid|trash|garbage|messed|ruined|lost|missing|stuck|due|coming|waiting|delayed|cancel(?:l)?ed|postponed|rescheduled|booked|packed|closed|fixed|leaking|charged|jammed|clogged|overdue|expired|behind|pissed|supposed|\w+ing)\b)/i;
// WHAT IS TRUE OF HIM, NOT WHAT IS TRUE TODAY (26 December 2026). "I can't find my keys", "I never got the invoice", "I don't think Marco is coming" and
// "I won't be there Friday" have the same shape as "I can't do mornings", and each was kept for good as something about him. A thing he does or does
// not do holds on any day; a thing he can't find, doesn't have, doesn't think or never got is only how it is now.
const NOW = "find|make (?:it|this|that|the|any|sense)|believe|wait|remember|recall|see|hear|tell|decide|figure|log|get|open|reach|come|go (?!to bed|out (?:after|on|during))|stay|talk (?:right now|now|about (?:it|this|that))|think|know|afford|be|need|feel|understand|mind|care|have (?!kids|children|pets|a (?:car|dog|cat|boss|passport)|dairy|caffeine|sugar|gluten|meetings)|has|seem|want (?:to|this|that|it|any|the|him|her|them)|(?:like|love|hate|enjoy) (?:this|that|it|how|the way|the (?:new|idea|look|feel|sound)|where|what|when (?:he|she|they|it)|him|her|them|you|your)|blame|help|do (?:this|that|it|anything|everything|much|well|good)|say|agree|trust (?:this|that|it)|attend|stop|handle (?:this|that|it)|deal with (?:this|that|it)|keep (?:doing|up)|recognize|follow|complain|wanna|expect|hope|plan|suppose|worry|focus right now|sleep (?:last|right|tonight)";
const PASSING = [
  new RegExp(`^i\\s+(?:can't|cannot|can not|couldn't|don't|do not|didn't|did not|won't|will not|wouldn't)\\s+(?:(?:really|even|actually|just|quite|honestly|ever)\\s+)*(?:${NOW})\\b`, "i"),
  /^i\s+never\s+(?:(?:really|even|actually|ever)\s+)*(?:got|heard|received|saw|knew|said|told|went|did|made|had|found|sent|paid|came|thought|met|gave|took|ate|wrote|read|bought|brought|left|lost|won|felt|understood|meant|mind|got\s+around|\w+[^e\W]ed|\w+ied)\b/i,
  /^i\s+(?:love|hate|prefer|always (?:love|hate))\s+(?:how|when\s+(?:he|she|they|it|this)|the\s+way|that|this|it|you|him|her|them|what|where|these|those|the\s+(?:new|idea|job|fact|feeling|weather|field|game|app|layout|look)|my\s+(?:kids?|wife|husband|family|dog|cat|job|life|team|boys?|girls?|mom|dad|son|daughter|friends?|people|guys))\b/i,
];
/** One day, not a habit of days: "on Sundays" and "every Friday" are habits. */
const ONE_DAY = /\b(?:today|tonight|tomorrow|yesterday|this\s+(?:morning|afternoon|evening|week|weekend|month|time|year)|last\s+(?:night|week|month|time|year)|right\s+now|(?<!\b(?:on|every|any|each|a)\s)(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b(?!s)/i;
export const passing = (line: string): boolean => { const t = line.trim().replace(/[\u2018\u2019]/g, "'"); return ONE_DAY.test(t) || PASSING.some((re) => re.test(t)); };
const HOW_IT_IS = /^my\s+\w+(?:\s+\w+)?\s+(?:is|are)\s+(.+)$/i;

// Category guesses, in priority order. First match wins; nothing matching
// lands in values, because a sentence a person volunteers about themselves
// with no other signal is a stated preference, which is what values holds.
const BUCKETS: { category: StrandCategory; rx: RegExp }[] = [
  { category: "energy", rx: /\b(morning|mornings|night|nights|evening|evenings|afternoon|tired|energy|awake|focus|foggy|sharp|crash)\b/i },
  // The weekdays carry an optional plural on purpose: "I never work out on
  // SundayS" is the handoff's own example sentence, and \bsunday\b does not
  // match it. That one missing letter is the difference between this landing
  // in Routine and landing in whatever bucket happens to match next.
  { category: "routine", rx: /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|weekend|weekday)s?\b|\b(daily|every day|before bed|first thing|schedule|calendar)\b/i },
  { category: "people", rx: /\b(family|wife|husband|kid|kids|son|daughter|mom|dad|friend|friends|team|client|clients|boss|people)\b/i },
  { category: "writing", rx: /\b(write|writing|email|emails|reply|replies|tone|wording|draft)\b/i },
  { category: "work_style", rx: /\b(work|working|task|tasks|meeting|meetings|deep work|multitask|deadline|plan|planning|batch)\b/i },
];

/**
 * Read one line as a standing fact about the user, or refuse.
 *
 * Returns null for anything that is not clearly a stated self-fact, which is
 * most lines. Refusing is the common case and the correct one: a capture that
 * lands as a task is one chip from being a fact, but a to-do silently filed
 * as a permanent belief about the person is the failure worth avoiding.
 */
export function selfFact(line: string): SelfFact | null {
  const t = line.trim();
  if (!t) return null;
  // A fact is one sentence. Prose is a note; that read already happens in
  // classifyLine, and this bound keeps a pasted paragraph out of the genome.
  if (t.length > 140) return null;
  // An iPhone types a curly apostrophe ("I don’t do mornings"). The sentence itself is kept as it was typed.
  const read = t.replace(/[\u2019]/g, "'");
  if (!SHAPES.some((rx) => rx.test(read))) return null;
  if (FOR_NOW.test(HOW_IT_IS.exec(read)?.[1] ?? "") || passing(read)) return null;
  const bucket = BUCKETS.find((b) => b.rx.test(t));
  return { text: t, category: bucket?.category ?? "values" };
}
