// Smart Paste, the deterministic layer (addendum item 1). Runs BEFORE any AI
// call (cost guard: deterministic parsing first, always). Classifies pasted
// text into task / event / note, resolves dates against today, splits
// multi-entity pastes only when the split is unambiguous (multiple non-empty
// lines), and falls back honestly: text it cannot read confidently is either
// handed to the AI fallback (when allowed) or saved as a note, never guessed
// into a scheduled thing.
//
// Titles are Title Cased per the casing convention (created titles only;
// copied text is NEVER rewritten, so note bodies keep the paste verbatim).

export interface ParsedEntity {
  // "fact" is Quick Add's lane (Brain handoff 5.0): a standing truth about
  // the user, filed into the Brain instead of onto a to-do list. It never
  // reaches the AI fallback and never becomes a CaptureResult; smartPaste
  // branches on it first. See selfFact.ts for why it is deterministic-only.
  // UP-MIND-08 (2026-09-05): two more deterministic lanes, on the fact
  // lane's own terms. "decision" lands in the Decisions log, "person"
  // updates a contact's card. Neither ever reaches the AI fallback.
  kind: "task" | "event" | "note" | "fact" | "decision" | "person";
  title: string;
  // Note body: the pasted text verbatim (never rewritten).
  body?: string;
  // Fact only: which part of the genome it belongs in. A guess, changeable
  // on the receipt like every other category.
  factCategory?: StrandCategory;
  // Person only: which card and which field the sentence named.
  person?: PersonLine;
  date?: string; // yyyy-mm-dd
  start?: string; // HH:MM 24h
  // True when the deterministic rules are sure. False = AI may improve it.
  confident: boolean;
  // UP-CORE-01 (2026-09-05): THE FOUR SHAPES THE APP ALREADY STORES AND
  // CAPTURE COULD NOT READ. Every one of these is a field TasksService has
  // taken since the day it was written (notes/types.ts:68-118); the front
  // door simply never filled them in, so "meds 9pm every day" landed as a 9
  // PM event and "$1,200 rent on the 1st" as a task with no money on it.
  // All optional, all additive: a line with none of these parses exactly as
  // it did before.
  recurrence?: Recurrence;
  reminder?: { time: string; days?: number[]; repeat?: RepeatRule; startDate?: string; until?: string };
  bill?: { amount: number };
  // A payment already made ("Spent 30 on gas"): Money's transaction, never a
  // task and never a bill (a bill is owed; this is paid). Stated words only.
  expense?: { amountCents: number; merchant: string; /** What it was for, when he said that as well as where. */ what?: string };
  personId?: string;
  // The contacts whose whole name (or alias) the line wrote. Never filed, only
  // offered (2026-10-27): the receipt shows them as chips and a tap attaches
  // one, a second tap takes it off. A first name alone is not offered.
  // personId stays on the type for a person the PERSON chose; no rule sets it.
  personChoices?: string[];
  projectId?: string;
  // THE LOGGING STANDARD, rule 3 (2026-10-17): how long, and which area, read
  // from the same words the task sheet's one line reads (tasks/quickWords.ts).
  // A task carries the length as its estimate; an event carries it as its end
  // (start plus the length). `category` is the id of the area a #tag named,
  // when exactly one area in ctx.categories answers to it; an unknown tag
  // stays in the title and nothing is guessed. Stated, never inferred.
  estimateMin?: number;
  end?: string; // HH:MM 24h
  // A REPEAT AS HE SAID IT (26 December 2026): "every Tuesday and Thursday" is one series on two weekdays, "every other Saturday" skips a
  // week, "until March 3rd" ends it. The calendar has held all three since UP-CORE-11; the words just never reached it.
  days?: number[];
  /** Every so many of its own unit, and which weekday of the month (when.ts, RepeatHit). */
  interval?: number;
  nth?: number[];
  until?: string;
  /** How often he said it comes round, when nothing here can hold it ("three times a week"). Which days is the one thing to ask. */
  often?: string;
  /** Something people meet for, on days that come round, and no hour said ("practice every Tuesday"). Whoever can ask him, asks. */
  noHour?: true;
  /** No clock belongs to it: "I'm off Friday", "tournament all day Saturday". Stored as the calendar's own all-day shape, 00:00 with no end. */
  allDay?: true;
  /** The same thing on other days too ("practice Monday, Wednesday and Friday at 5"): one record each. */
  alsoOn?: string[];
  /** And again in the same line with something else about it: the other clocks of "8am and 8pm", the 15th of "the 1st and 15th". */
  also?: Partial<ParsedEntity>[];
  /** The weekday and the date he said are two different days ("Friday the 3rd", a Saturday). Both, for him to pick; neither is chosen. */
  dayClash?: readonly [string, string];
  /** He named a day and it is not one anything here can put a date to ("February 29", "next month at noon"). Nothing is dated, and the day is asked for. */
  noDay?: NoDay;
  // AM OR PM WAS NOT SAID, and the words around it do not settle it ("gym tomorrow at 6:30"). What stands above is the likelier reading;
  // these are the two, whole, so a surface that can ask puts both to him and takes his pick (Duet's find, 22 December 2026: "haircut
  // tomorrow at 3:45" was saved for the middle of the night). Absent, the time was said or its words settle it.
  clocks?: readonly [ClockPick, ClockPick];
  category?: string;
  // Phase 0 D3 (PHASE0-DESIGN.md, 2026-10-10): THE FIELDS A RULE FILLED. The
  // rule: a field is inferred when nothing the person typed names its value
  // and a rule chose it. That is the id behind a name (personId: a first
  // name matched against the contacts list; projectId: a title found inside
  // the line) and a date no word of the line carries (a bare clock time is
  // read as today's). A date resolved from words the person wrote
  // ("tomorrow", "thursday", "aug 20", "on the 1st") is stated, not guessed,
  // and so is everything else here: a repeat needs "every", a bill needs an
  // amount, a reminder needs "remind me" or a daily clock. personChoices is
  // never inferred because nobody was filed. Empty when nothing was guessed.
  // smartPaste writes it onto the Source stamp (withInferred) behind
  // memory_v1, so the row can say which of its facts were a guess.
  inferred: string[];
  // The line EXACTLY as it was pasted (2026-08-24). Every title on this
  // object has been through titleCase, which capitalises every meaningful
  // word, and rules/triggers.ts reads capitalisation to find a proper noun.
  // Run against a title, "Elite Squad practice" comes back as "Elite Squad
  // Practice" and the trigger becomes the entire title, which is the safe
  // and useless option the trigger heuristic explicitly rejects: nobody
  // pastes the same full sentence twice, so a rule needing two matches is
  // never born. The signal only survives in the original line.
  raw: string;
  /** One part of a line, with what the first part said for it put back: "buy milk" after "remind me to call Kim and" (parts.ts). */
  words?: string;
  /** Where it is, when a line of an invite says so (block.ts). */
  place?: string;
  /** The list this item came from, to keep in its own task details. */
  heading?: string;
}

import { readBlock, wroteToHim } from "./block";
import { selfFact } from "./selfFact";
import { decisionLine } from "./decisionLine";
import { personLine, type PersonLine } from "./personLine";
import type { StrandCategory } from "../brain/strands/types";
import type { Recurrence, RepeatRule } from "../notes/types";
import { normalizeSpoken, partOfDayTime } from "./spoken";
import { exactMentions, namePatterns } from "../people/mentions";
import { readDuration, readAreaTag, cutWords } from "../tasks/quickWords";
import { addDays, minToHHMM, todayISO } from "../schedule/calendar";
import { isWhenOnly, remindMe as remindMeLine } from "./remindWords";
import { EVENT_WORD, clocksOf, endAfter, firstDay, firstOf, matchDue, matchSoon, matchStretch, nextDate, readWhen, reminderRule, sameNight, hisDayBack, settle, type TimeHit, matchBegins } from "./when";
import { eventTitle } from "./eventTitle";
import { noDayIn, type NoDay } from "./noDay";
import { readParts } from "./parts";
import { allThings, listRows, noteBody, sumRow } from "./listRows";
export { resolveDay, resolveRepeat, resolveTime } from "./when";

// Title Case is one implementation for the whole app; the number rule lives
// there too (Dave 2026-08-20). Re-exported so existing importers keep working.
import { titleCase } from "../shared/casing";
export { titleCase };

/** One reading of a time with no AM or PM, with the day it falls on. */
export interface ClockPick { start: string; end?: string; date?: string }

// WHAT ELSE THE LINE SAYS (UP-CORE-01, 2026-09-05).
//
// Everything below is read from the words the person actually typed and
// nothing is inferred beyond them: a repeat is only a repeat if they wrote
// "every" or "daily", a bill is only a bill if they wrote an amount, and a
// person is only filed when exactly one real contact answers to the line.

// What the capture can be told about, so the person and project reads have
// something bounded to match against. Absent means those two lanes are
// closed and the rest still works, which is what every existing caller gets.
export interface CaptureContext {
  // Phase 0 D11 (2026-10-10): aliases are the other names the person calls
  // this contact ("Mom" for Linda Fisher, People handoff 2026-09-16), matched
  // under the same narrow rules as the name (mentions.ts namePatterns).
  people?: { id: string; name: string; aliases?: string[] }[];
  /** The names of the people he knows, for telling somebody he pays from a company that bills him. Nobody is attached to anything by them. */
  knows?: readonly string[];
  projects?: { id: string; title: string; category?: string }[];
  // Phase 0.5 (PHASE05-DESIGN.md): the unanchored follow up opener named in
  // Phase 0 D11. Passed by smartPaste behind memory_v1; absent, the anchored
  // openers alone decide, byte for byte as before.
  followUp?: boolean;
  // The Logging Standard, rule 3 (2026-10-17): the areas a #tag can name.
  // Absent, no tag is read and "#Work" stays in the title as typed.
  categories?: { id: string; name: string }[];
  // The clock now, HH:MM, for a time with no day: one that has passed today is tomorrow's. Absent, it stays today's.
  now?: string;
  // The person's own "morning" (tasks/quickReminder morningTime), for "remind me tomorrow morning". Absent means 08:00.
  morning?: string;
  // What his calendar already holds, by name and start: practice at 5 PM every week settles "practice at 6" (when.ts settle).
  habit?: readonly { title: string; start: string }[];
  // ONE SENTENCE, SEVERAL THINGS (26 December 2026, paste/parts.ts): the day the sentence is on when this part of it names none, and when
  // the thing said just before it on that day ends. Said once, they hold for what follows, the way he means them.
  day?: string;
  after?: string;
  before?: string;
}

// WHAT HE IS ASKING FOR, WITHOUT HOW HE ASKED (10/10 item 07). "Can you add dentist next Wednesday at 9am" was filed as an event
// called "Can You Add Dentist", and "don't forget to buy stamps" as a task called "Don't Forget to Buy Stamps". The asking words come
// off before anything is read; `raw` and a note's body keep the line as he wrote it. Only a lead-in is cut, never a word inside.
const POLITE = /^(?:(?:hey|hi|ok|okay|yo)[,\s]+)?(?:haigen[,:]?\s+)?(?:(?:please|pls)[,\s]+)?(?:(?:can|could|would|will)\s+(?:you|u)\s+(?:(?:please|pls)\s+)?)?/i;
// A bare "Need to ..." is left as he wrote it: it is how he titles a thing ("Need to Follow Up with Mike About Summer Roster", the first
// magic loop's own sentence), where "I need to", "don't forget to" and "todo:" are him talking to the app.
const MUST = /^(?:i\s+(?:need|have|got|want)\s+to|i(?:'ve|\s+have)\s+got\s+to|i\s+gotta|i\s+should|i\s+must|don'?t\s+(?:let\s+me\s+)?forget\s+to|remember\s+to|to-?do\s*[:\-]|task\s*[:\-])\s+(?=\S)/i;
const ON_CALENDAR = /^(?:add|put|schedule|book|set\s+up|create|make|pencil\s+in)\s+(?:an?\s+|the\s+|my\s+)?(.+?)\s+(?:to|on|in|into)\s+(?:my\s+|the\s+)?(?:calendar|schedule)\b[,\s]*/i;
// "On my calendar: practice tomorrow at 5", "put on my calendar practice tomorrow at 5", "new event: practice tomorrow at 5".
const CALENDAR_FIRST = /^(?:(?:add|put|schedule|book|create|make)\s+(?:this\s+)?(?:to|on|in|into)\s+(?:my\s+|the\s+)?(?:calendar|schedule)\b[,:\s]*(?:that\s+)?|(?:on\s+)?(?:my\s+)?(?:calendar|schedule)\s*:\s*|(?:new\s+)?event\s*:\s*)(?=\S)/i;
// "Remember I have practice tomorrow", "just so you know we play Saturday": he is telling the app, and the thing is what follows. "Remember
// the milk" is a thing to do and keeps its words.
const ASIDE = /^(?:(?:please\s+)?(?:remember|keep in mind)(?:\s+that)?|don['\u2019]?t\s+(?:let\s+me\s+)?forget(?:\s+that)?|just so you know|so you know|fyi|(?:just\s+a\s+)?heads up|by the way|btw)[,:]?\s+(?:that\s+)?(?=(?:i|we|my|our|there|tomorrow|today|tonight|this|next|on|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b)/i;
export function plainWords(line: string): string {
  let t = line.trim();
  // "Set a reminder for 9pm to call mom" is "remind me at 9pm to call mom", in whatever order it is asked for (remindWords.ts).
  t = remindMeLine(t, sureTask) ?? t;
  const polite = t.replace(POLITE, "");
  if (polite && polite !== t) t = polite.replace(/\s*(?:please|pls)?\s*\?+$/i, "").trim() || t;
  // "... tomorrow at 10am please", "... thanks": the asking words at the end go the same way.
  t = t.replace(/(?<!\b(?:an?|the|my|our|big|quick|nice|say|saying|for|with|of|and))[,\s]+(?:please|pls|thanks|thank you|thx)[.!]*$/i, "").trim() || t;
  t = t.replace(MUST, "").replace(ASIDE, "").replace(CALENDAR_FIRST, "");
  const cal = ON_CALENDAR.exec(t);
  if (cal) t = (cal[1] + " " + t.slice(cal[0].length)).trim();
  return t || line.trim();
}
/** The clock, for a line read on the day it is written: a time that has passed is tomorrow's. Another day's reading has no clock. */
export function nowFor(today: string, at = new Date()): { now?: string } {
  return today === todayISO(at) ? { now: minToHHMM(at.getHours() * 60 + at.getMinutes()) } : {};
}

/** The line again, with the time he picked. */
export function withClock(e: ParsedEntity, pick: ClockPick): ParsedEntity {
  const { clocks: _asked, end: _end, ...rest } = e;
  if (e.reminder) return { ...rest, reminder: { ...e.reminder, time: pick.start, ...(pick.date ? { startDate: pick.date } : {}) } };
  return { ...rest, start: pick.start, ...(pick.end ? { end: pick.end } : {}), ...(pick.date ? { date: pick.date } : {}) };
}

// "$1,200", "$45.50". A bare number is never money: "call 3 people" would be
// a bill for three dollars, which is exactly the guessing this refuses.
const MONEY_RE = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)/;

// A PAYMENT ALREADY MADE (rule 5, 2026-10-18; widened 2026-10-19 after the live audit: "I already paid $1 for ..." and
// "Paid $1 ... already paid" filed a Bill). The word is past tense, "paid" or "spent", anywhere in the line, with an
// amount he wrote. The imperative "Pay" is never matched, and a line that says it is NOT done (not, never, need to, when,
// until, if, ...) is not either. The amount is a $ figure anywhere, or a bare number straight after the verb when a
// preposition follows ("spent 30 on gas"), so "spent 30 minutes on the report" stays time.
const PAID_WORD = /\b(?:paid|spent)\b/i;
const NOT_DONE = /\b(?:not|never|haven'?t|hasn'?t|didn'?t|don'?t|won'?t|unpaid|yet to|need to|needs to|have to|has to|must|should|gonna|going to|when|until|before|once|if)\b/i;
const DOLLAR_AMOUNT = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)/;
const BARE_AMOUNT = /\b(?:paid|spent)\s+(\d[\d,]*(?:\.\d{1,2})?)(?=\s+(?:on|at|for|to)\b|\s*[.!]*\s*$|\s+(?:already|just now|today|yesterday|this (?:morning|afternoon|evening)|tonight|last night)\b)/i;

// MONEY THAT CAME IN (26 December 2026: "I got paid 2000 today" was saved as two thousand dollars SPENT). Said the ways people say it, it is a
// row in the tracker the other way round: a minus is money in, and the category is Income.
const SUM = "\\$?\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)(?:\\s*(?:dollars|bucks))?", WHO_PAID = "((?:the\\s+|my\\s+)?[A-Za-z][\\w'\u2019&.-]*(?:\\s+[\\w'\u2019&.-]+){0,4}?)";
const CAME_IN: [RegExp, (m: RegExpExecArray) => [string, string | undefined]][] = [
  [new RegExp(`^(?:i\\s+|we\\s+)?(?:just\\s+|finally\\s+)?(?:got|was|were|been|get)\\s+paid\\s+${SUM}(?:\\s+(?:from|by|for)\\s+(.+))?$`, "i"), (m) => [m[1]!, m[2]]],
  [new RegExp(`^${WHO_PAID}\\s+(?:just\\s+|finally\\s+|already\\s+)?(?:paid|venmo'?d|zelled|sent|gave)\\s+(?:me|us)\\s+(?:back\\s+)?${SUM}(?:\\s+(?:for|back)\\b.*)?$`, "i"), (m) => [m[2]!, m[1]]],
  [new RegExp(`^(?:i\\s+|we\\s+)?(?:just\\s+)?(?:got|received|collected|made|earned|brought in|deposited)\\s+${SUM}(?:\\s+(?:today|yesterday))?(?:\\s+(?:from|off|for|doing|in)\\s+(.+))?$`, "i"), (m) => [m[1]!, m[2]]],
  [new RegExp(`^(?:my\\s+)?(?:pay ?check|paycheck|check|direct deposit|deposit)\\s+(?:came in|cleared|hit|landed|was|is|for|of)\\s*(?:for\\s+|of\\s+)?${SUM}$`, "i"), (m) => [m[1]!, "Paycheck"]],
];
/** Something bought, with what it cost and where: "bought groceries for 84.20 at Target", "lunch was $14". A small bare number after "for" may be how
 *  many ("got a table for 4"), so without a dollar sign, cents or a place it is not taken for a price. */
const BOUGHT = new RegExp(`^(?:(?:i|we)\\s+)?(?:just\\s+)?(bought|got|grabbed|picked up|ordered|purchased)\\s+(.+?)\\s+for\\s+(\\$?\\s?\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s*(?:dollars|bucks))?(?:\\s+(?:at|from|on)\\s+(.+))?$`, "i");
const BOUGHT_AT = new RegExp(`^(?:(?:i|we)\\s+)?(?:just\\s+)?(?:bought|got|grabbed|picked up|ordered|purchased)\\s+(.+?)\\s+(?:at|from)\\s+(.+?)\\s+for\\s+${SUM}$`, "i");
const COST = /^(?:the\s+|my\s+)?(.+?)\s+(?:was|cost(?:\s+(?:me|us))?|came to|ran me|set me back)\s+(\$\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*\.\d{2}|\d[\d,]*(?:\.\d{1,2})?(?=\s*(?:dollars|bucks)))(?:\s*(?:dollars|bucks))?$/i, COST_ME = /\bcost(?:\s+(?:me|us))\b/i;
const PAID_NAME = /^(?:(?:i|we)\s+)?(?:just\s+|already\s+)?paid\s+(?:the\s+|my\s+)?([a-z][^\d$]*?)\s*[:,]?\s+\$?(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?$/i;
const cutSpans = (t: string, spans: readonly string[]) => spans.reduce((s, sp) => (sp ? s.replace(new RegExp("\\s*(?:\\b(?:at|on|from)\\s+)?\\b" + sp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i"), " ") : s), t).replace(/\s+(?:today|yesterday|tonight|just now|already)\b/gi, " ").replace(/\s{2,}/g, " ").trim().replace(/[.!,]+$/, "");
/** "At Lowes on tape", "on tape at Lowes", "to Marco for the jerseys": where it went is one thing and what it was for is another (2 January 2027: the place was called "Lowes
 *  on Tape"). "At the deli on Main Street" is where, all of it, and "on gifts for the kids" is what. */
const A_PLACE = "(?!(?:home|work|night|noon|least|once|first|last|all)\\b)[\\p{L}\\p{N}][\\p{L}\\p{N}.'&\\u2019-]*(?:\\s+(?!(?:on|for|at|from|to|and|with)\\b)[\\p{L}\\p{N}.'&\\u2019-]+){0,4}", THE = "(?:(?:the|my|our|an?|some)\\s+)?";
const WHERE_FIRST = new RegExp(`^\\s*(?:at|from|to)\\s+${THE}(${A_PLACE})\\s+(on|for|getting|buying|to\\s+(?:get|buy))\\s+(\\S.*?)[\\s.!]*$`, "iu"), WHAT_FIRST = new RegExp(`^\\s*(?:on|for)\\s+(\\S.*?)\\s+(?:at|from)\\s+${THE}(${A_PLACE})[\\s.!]*$`, "iu");
const NO_WHAT = /^(?:(?:the\s+)?(?:way|road|corner|phone|web|internet|weekend)|sale|credit|time|purpose|amex|visa|(?:my|the|a|our)\s+(?:\S+\s+)?(?:card|account)|now|free|real|good|sure|me|us|nothing|\d.*|.*\b(?:street|st|avenue|ave|road|rd|blvd|drive|lane|main|route|rt|highway|hwy))$/i;
/** "Paid Marco 60 for the jerseys": who it went to stands before the sum. */
const WHO_FIRST = new RegExp(`^(?:(?:i|we)\\s+)?(?:just\\s+|already\\s+)?paid\\s+${THE}(${A_PLACE})\\s+\\$?\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)(?:\\s*(?:dollars|bucks))?\\s+for\\s+(\\S.*?)[\\s.!]*$`, "iu");
const whereAndWhat = (s: string): { at: string; what?: string } | null => {
  const a = WHERE_FIRST.exec(s), b = a ? null : WHAT_FIRST.exec(s), what = (a?.[3] ?? b?.[1])?.trim().replace(/^(?:an?|some)\s+/i, "");
  // "On my card at Target", "on sale at Target": how, and not what. The place is the place all the same.
  return !what || (a && NO_WHAT.test(what)) ? null : { at: (a?.[1] ?? b![2])!.trim(), ...(NO_WHAT.test(what) ? {} : { what }) };
};
const payee = (s: string | undefined) => (s ?? "").replace(/^(?:the|my|a|an|some)\s+/i, "").replace(/\s+/g, " ").trim();

/** The money a line says moved, or null. `spans` are the day and time words already read, cut from the payee. Below nothing is money in. */
export function readExpense(raw: string, spans: string[]): { amountCents: number; merchant: string; what?: string } | null {
  if (NOT_DONE.test(raw)) return null;
  const said = cutSpans(raw, spans), of = (n: string) => Math.round(Number(n.replace(/[$,\s]/g, "")) * 100);
  for (const [re, get] of CAME_IN) {
    const m = re.exec(said), got = m && get(m);
    // "I got 20 for Marco": who it is for is not where it came from, and "made 12 cookies" is not money.
    if (!got || !of(got[0]) || (/^(?:i\s+|we\s+)?(?:just\s+)?(?:got|made|collected)\b/i.test(said) && !/\bpaid\b|\$|dollars|bucks/i.test(said) && !/\bfrom\b/i.test(said))) continue;
    if (/^(?:i|we|he|she|they|it|who|what)$/i.test(got[1] ?? "")) continue;
    return { amountCents: -of(got[0]), merchant: payee(got[1]) || "Paycheck" };
  }
  const at = BOUGHT_AT.exec(said), b = at ? null : BOUGHT.exec(said), priced = b && (/\$|\.\d{2}\b/.test(b[3]!) || b[4] || b[5] || (/^(?:bought|purchased)$/i.test(b[1]!) && of(b[3]!) >= 1000));
  // What he got and where he got it are both his words: the place is where it went, and the thing is what it was for.
  const got = (place: string, thing: string) => (payee(thing) && !/^(?:it|that|this|them|these|those|stuff|something|things)$/i.test(payee(thing)) ? { merchant: place, what: payee(thing) } : { merchant: place });
  if (at && of(at[3]!)) return { amountCents: of(at[3]!), ...got(payee(at[2]), at[1]!) };
  if (b && priced && of(b[3]!)) return { amountCents: of(b[3]!), ...(payee(b[5]) ? got(payee(b[5]), b[2]!) : { merchant: payee(b[2]) }) };
  const c = COST.exec(said) ?? (COST_ME.test(said) ? /^(?:the\s+|my\s+)?(.+?)\s+cost\s+(?:me|us)\s+(\d[\d,]*(?:\.\d{1,2})?)$/i.exec(said) : null);
  if (c && of(c[2]!) && !/^(?:it|that|this|he|she|they|i|we|what|how|which)$|\b(?:budget|balance|account|bill|rent|goal|limit)\b/i.test(c[1]!)) return { amountCents: of(c[2]!), merchant: payee(c[1]) };
  const t = raw;
  if (!PAID_WORD.test(t)) return null;
  const n = PAID_NAME.exec(said);
  if (n && of(n[2]!) && !/\b(?:for|on|to|at)\s*$/i.test(n[1]!)) return { amountCents: of(n[2]!), merchant: payee(n[1]) };
  const who = WHO_FIRST.exec(said);
  if (who && of(who[2]!) && !NO_WHAT.test(who[3]!)) return { amountCents: of(who[2]!), merchant: who[1]!.trim(), what: who[3]! };
  const dollar = DOLLAR_AMOUNT.exec(t);
  const bare = dollar ? null : BARE_AMOUNT.exec(t);
  const m = dollar ?? bare;
  if (!m) return null;
  const amount = Number(m[1]!.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  // The payee is what is left once the amount, the "I already paid" words and the day words are out.
  let rest = t.replace(dollar ? DOLLAR_AMOUNT : /(?<=\b(?:paid|spent)\s+)\d[\d,]*(?:\.\d{1,2})?/i, " ");
  for (const sp of spans) rest = rest.replace(new RegExp("(?:\\b(?:at|on|from)\\s+)?" + sp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ");
  rest = rest
    .replace(/\b(?:i|we|i've|we've|already|just|have|had)\b/gi, " ")
    .replace(/\b(?:paid|spent)\b/gi, " ")
    .replace(/[.\u2026]{2,}/g, " ");
  const two = whereAndWhat(rest);
  if (two) return { amountCents: Math.round(amount * 100), merchant: two.at, ...(two.what ? { what: two.what } : {}) };
  // Glue words at either end are not the payee.
  for (let i = 0; i < 6; i++) {
    const next = rest.replace(/^[\s,.:;!-]+|[\s,.:;!-]+$/g, "").replace(/^(?:on|at|for|to|via|with|the|a|an|my|our)\s+/i, "").replace(/\s+(?:already|today|yesterday|ok|okay)$/i, "").replace(/^yesterday\b/i, "");
    if (next === rest) break;
    rest = next;
  }
  rest = rest.replace(/\s{2,}/g, " ").trim();
  return { amountCents: Math.round(amount * 100), merchant: rest || "Payment" };
}

/** What people are billed for, by the names they have for it. */
export const OWED_FOR = "rent|mortgage|electric(?:ity)?|water|gas|internet|wifi|phone|cable|insurance|car insurance|health insurance|car payment|car note|tuition|day\\s?care|hoa|trash|heat|heating|credit card|student loans?|gym";
// AN AMOUNT IN A LINE IS NOT A BILL (26 December 2026: "remind me to ask Josh about the $40 Friday" put up "Add Bill? Ask Josh About The"). "Bring $20 for the
// gift", "venmo Kim $15", "collect $50 from each parent" and "pay the ref $40" are things to do, saved like any other, and the amount is part of what they say.
// A bill is what he is charged: it says so (a bill, the rent, due), it comes round again, it is a company he pays by its name ("pay Geico $214"), or it is a
// name, an amount and a day with nothing to do in it. Somebody he knows, and somebody he calls by what they do, is paid and not billed.
const CHARGED = new RegExp(`\\b(?:bills?|dues?|${OWED_FOR}|subscription|membership|premium|taxes|lease|loan)\\b`, "i");
const WITH_MONEY = /^(?:phone|ring|venmo|zelle|paypal|cash\s?app|tip|refund|raise|sell|win|loan|put|add|spend|budget|offer|bid|quote|negotiate|request|use|try|see|look|find|figure|meet|start|set|make|pick|go|remind|hand|have|let|earn|save|keep|hide|count|stash|front|spot|cover|dispute|contest|question|argue|fight|cancel|lower|split|divide|forward|print|scan|file|claim|itemize|verify|review|compare|estimate|total|calculate|double-?check)\b/i;
const PAY_THEM = /^pay\s+(?:\S+\s+back\b|(?:back|off|for|out|in|up)\b|\$|(?:the|my|our|his|her|their|each|every|all)\s|(?:him|her|them|me|us|everyone|everybody|someone|somebody|people|kids|parents|players|refs|coaches)\b)/i;
/** "Water bill $40" begins with a word that is also something to do ("water the plants"). Beside a bill's own words it is the bill. */
const BILL_FIRST = new RegExp(`^(?:${OWED_FOR})\\s+(?:bills?\\b|payment\\b|is\\b|for\\b|of\\b|due\\b|\\$)`, "i");
/** "$30 a month": how often it is charged, said with the price. */
const RATE = /\s*(?:\b(?:an?|per|each|every)\s+|\/\s*)(month|mo|year|yr|week|quarter)\b|\s+\b(monthly|yearly|annually|weekly|quarterly)\b/i;
const RATES: Record<string, Pick<ParsedEntity, "recurrence" | "interval">> = { month: { recurrence: "monthly" }, year: { recurrence: "monthly", interval: 12 }, week: { recurrence: "weekly" }, quarter: { recurrence: "monthly", interval: 3 } };
const rateOf = (t: string) => { const m = RATE.exec(t), w = (m?.[1] ?? m?.[2] ?? "").toLowerCase(); return m ? { text: m[0], ...RATES[/^mo/.test(w) ? "month" : /^(?:y|ann)/.test(w) ? "year" : /^w/.test(w) ? "week" : "quarter"]! } : null; };
const billed = (t: string, o: { again: boolean; day: boolean; remind: boolean; knows: boolean }): boolean => {
  // "Add my water bill $40": the words that say to keep it are not what is done with it.
  const what = t.replace(/^(?:(?:and|also|then|so|oh|ok|okay|please|before\s+i\s+forget)[,\s]+)+/i, "").replace(/^(?:add|put\s+in|log|save|track|record|enter|create|new)\s+(?:(?:an?|the|my|our|another)\s+)?(?=[a-z])(?!\$)/i, "");
  if (o.remind) return false;
  if (BILL_FIRST.test(what)) return true;
  if (/^pay\b/i.test(what)) return o.again || CHARGED.test(what) || !(o.knows || PAY_THEM.test(what));
  return !sureOpener(what) && !WITH_MONEY.test(what) && (o.again || o.day || CHARGED.test(what));
};
// WHAT HE JUST SPENT, JOTTED DOWN: "lunch $12", "$60 at Target", "gas 40". No verb and no day still to come. A small bare number could be an hour, so without
// a dollar sign it takes one no clock has.
const SPENDS = "(?:breakfast|brunch|lunch|dinner|coffee|food|snacks?|drinks?|beers?|groceries|takeout|pizza|donuts?|ice cream|gas|fuel|parking|tolls?|uber|lyft|taxi|cab|haircut|car wash|laundry|dry cleaning|postage|stamps)";
const JOTTED = [
  new RegExp(`^(?:the\\s+)?(${SPENDS})(\\s+with\\s+[\\w'\u2019&. -]{2,40}?)?(?:\\s+(?:at|from)\\s+([\\w'\u2019&. -]{2,40}?))?\\s*[:,-]?\\s+(?:for\\s+)?(\\$?\\s?\\d[\\d,]*(?:\\.\\d{1,2})?)$`, "i"),
  new RegExp(`^(\\$\\s?\\d[\\d,]*(?:\\.\\d{1,2})?|\\d[\\d,]*(?:\\.\\d{1,2})?(?=\\s+(?:for|on|in)\\s))\\s+(?:for\\s+|on\\s+|in\\s+)?(?:the\\s+|some\\s+)?(${SPENDS})(?:\\s+(?:at|from|with)\\s+(.{2,40}))?$`, "i"),
  /^(\$\s?\d[\d,]*(?:\.\d{1,2})?)\s+at\s+(?!\d)(.{2,40})$/i];
/** "Harvest Market 38.20", "cvs 12.47": a name, and a price to the cent. Nothing else is written that way, but for a time ("practice 5.30") and what is
 *  measured ("ran 3.25", "weight 181.40"). */
const TO_THE_CENT = /^([A-Za-z][\w'\u2019&.-]*(?:\s+[\w'\u2019&.-]+){0,3}?)\s*[:,-]?\s+(\$?\s?\d{1,3}(?:,\d{3})*\.\d{2})$/;
const NO_PRICE = /\b(?:practices?|games?|lessons?|sessions?|meetings?|class|workouts?|appointments?|camp|tournament|tryouts?|flight|train|call|weigh\w*|weight|score|gpa|pace|runs?|ran|miles?|avg|average|version|page|chapter|section|times?|sprint|dash|split|temp|temperature|ratio|level|era|whip|batting|at|to|by|for|from|is|was|until|till|budget|balance|goal|limit|owes?|owed|pay|send|give|venmo|zelle|bring|collect|charge|invoice|need|want|set|change|move|make|add|and|or|the|my|a|an)$/i;
function jotted(line: string): { amountCents: number; merchant: string; what?: string } | null {
  // "20 for dinner" may be how many are coming: a bare number for a meal counts as money only when he says to write it down.
  const t = line.replace(/^(?:please\s+)?(?:log|record|enter|track|note|jot\s+down|put\s+down|write\s+down|mark\s+down|add)\s+/i, ""), told = t !== line;
  if (!told && /^\d[\d,.]*\s+(?:for|on)\s+(?:the\s+)?(?:breakfast|brunch|lunch|dinner|food|snacks?|drinks?|beers?|pizza|donuts?|ice cream)\b/i.test(t)) return null;
  const cents = TO_THE_CENT.exec(t), own = cents?.[1]!.trim();
  if (cents && own && !JOTTED.some((is) => is.test(t)) && !NO_PRICE.test(own) && !sureOpener(own) && !WITH_MONEY.test(own) && !/^(?:pay|owe|owes|he|she|they|we|i|it|this|that)\b/i.test(own)) return { amountCents: Math.round(Number(cents[2]!.replace(/[$,\s]/g, "")) * 100), merchant: own };
  const [a, b, c] = [JOTTED[0]!.exec(t), JOTTED[1]!.exec(t), JOTTED[2]!.exec(t)], sum = (a?.[4] ?? b?.[1] ?? c?.[1])?.trim(), n = Number(sum?.replace(/[$,\s]/g, ""));
  if (!sum || !n || (!/\$|\./.test(sum) && !(n > 12 && n < 1000))) return null;
  return { amountCents: Math.round(n * 100), merchant: (a ? a[3] ?? `${a[1]}${a[2] ?? ""}` : b ? b[3] ?? b[2] : c![2])!.trim() };
}

function matchAmount(lower: string): { amount: number; text: string } | null {
  const m = lower.match(MONEY_RE);
  if (!m) return null;
  const amount = Number(m[1]!.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, text: m[0] };
}

// "When I leave", "before I head out": what he will be doing when he wants to hear it.
const WHEN_I = /[\s,]*\b(?:when|before|once|after|as soon as|as)\s+i(?:'?m| am| get)?\s*(?:leave|leaving|go|going|head(?:ing)? out|home|up|back|out|in|there|done|finished|wake up|get off)?(?:\s+(?:work|home|the house|the gym|the office|practice|for the day))?\s*$/i;

// SOMEBODY ELSE SAID IT (Dave's team, 22 December 2026: "Coach said practice is moving indoors for January" is a note). It is worth keeping, in the
// words it came in, and it is never a change to anything of his: that is for him to say.
const THEY_SAID = /^(?:(?:so|and|hey|oh|fyi|btw)[,\s]+)*(?!(?:i|we|you)\s)(?:my |the |our )?[a-z][\w'\u2019.-]*(?:\s+[A-Z][\w'\u2019-]*)?\s+(?:said|says|told (?:me|us)|mentioned|let (?:me|us) know|confirmed)\s+(?:that\s+)?(?!to\b|yes\b|no\b|ok(?:ay)?\b|hi\b|hello\b|thanks?\b|so\b)(?:\S+\s+){2,}\S/i;
/** The first words of something longer, never ending on one that only leads to the next ("The Party Is Saturday At"). */
const headline = (s: string, n: number): string => {
  // One word more is kept: "Field Lights Are Out on Court" with the 2 left off is another court, or none.
  const words = s.trim().split(/\s+/), cut = words.length <= n + 1 ? words : words.slice(0, n);
  while (words.length > n + 1 && cut.length > 2 && /^(?:at|on|in|of|to|for|from|with|by|the|an?|my|our|his|her|and|or|but|so|is|are|was|that|this|around|about|i|we|he|she|they|you)$/i.test(cut[cut.length - 1]!)) cut.pop();
  return cut.join(" ").replace(/[.,;:]+$/, "");
};
/** "Mike said he'd check in with the league": what somebody will do may be more than a note, so the model may still read it. */
const THEIR_WORD = /\b(?:he|she|they)(?:['\u2019](?:d|ll)|\s+(?:would|will))\b/i;
const ABOUT_US = /\b(?:meet|see|pick|call|visit|join|have)(?:ing)?\s+(?:me|us)\b/i;

// "remind me", the one phrase that says outright which lane this belongs in.
const REMIND_RE = /\bremind me\b(?:\s+to\b)?/i;

// The contacts whose WHOLE name (or alias) is written in this line. Never a
// first name, never a best guess (Dave, 2026-10-27: "Text Josh Rudd" was filed
// under "Josh (Bucknell)"). What this returns is only ever OFFERED, as chips on
// the receipt; nobody is attached until the person taps one.
function matchPeople(raw: string, people: NonNullable<CaptureContext["people"]>): string[] {
  return people.filter((p) => exactMentions(raw, p.name, p.aliases ?? [])).map((p) => p.id);
}

// "for Kitchen remodel": the project by its own title, whole and
// case-insensitive. Never a fuzzy match: filing work into the wrong project
// is worse than filing it into none.
function matchProject(raw: string, projects: { id: string; title: string }[]): string | undefined {
  const lower = raw.toLowerCase();
  const hit = projects
    .filter((p) => p.title.trim().length >= 3 && lower.includes(p.title.toLowerCase()))
    .sort((a, b) => b.title.length - a.title.length)[0];
  return hit?.id;
}

// The imperative openers that make a line read as a to-do.
const TASK_OPENERS = /^(call|email|text|send|pay|buy|book|schedule|renew|cancel|fix|finish|check|review|remember to|pick up|drop off|order|sign|submit|follow up|confirm|complete|return|clean|wash|mow|water|feed|walk|pack|print|mail|ship|replace|install|grab|get|bring|take|cook|register|ask|tell|forward|message)\b/i;
// THE REST OF WHAT PEOPLE PUT ON A LIST (26 December 2026). "Give the dog his pill tomorrow", "fill out the permission slip", "go to the bank":
// plain things to do, each held for the AI because its verb was not one of the forty above. Words that open an event ("practice", "train", "play",
// "meet"), that are said to the app ("show", "open the ...", "add", "move", "put ... on my calendar") or that ask it to write something are not here.
const MORE_OPENERS = new RegExp(`^(?:${[
  // "Do laundry every Sunday". "Do I have", "do that" and "do a comparison" are asked of the app.
  "do(?!\\s+(?:i|you|we|they|it|that|this|those|these|not|me|us|what|whatever|he|she|nothing|something|anything|everything|everyone|people|your|better|well|good|ok|okay|so)\\b)(?!\\s+(?:an?|the|some)\\s+(?:\\S+\\s+)?(?:search|math|dive|comparison|breakdown|summary|recap|analysis|research|lookup|look)\\b)",
  "drop\\s+(?:the|my|our|his|her)\\s+(?:\\S+\\s+){1,3}?(?:at|off|by|to)",
  "give|change|charge|recharge|vacuum|mop|sweep|dust|scrub|iron|fold|sew|hem|paint|patch|repair|assemble|build|unload|load|refill|fill|empty|deposit|withdraw|wrap|unwrap|post|hang|cut|trim|rake|shovel|plant|weed|salt",
  "defrost|thaw|marinate|bake|grill|chop|tidy|straighten|declutter|sort|organi[sz]e|purge|unpack|collect|gather|borrow|lend|exchange|donate|recycle|throw|toss|dump|haul|tow|wax|detail|fuel|swap|switch|tighten|oil|inspect",
  "test|scan|copy|fax|shred|laminate|label|turn|stop\\s+(?:by|at|in)|swing|talk\\s+(?:to|with)|speak\\s+(?:to|with)|double[\\s-]check|verify|invoice|reimburse|settle|split|transfer|update|upgrade|upload|install|uninstall|back\\s?up|reset",
  "restart|plug|unplug|set\\s+(?:up|out|aside)|lay\\s+out|thank|congratulate|apologi[sz]e|enroll|apply|study|memori[sz]e|rehearse|groom|bathe|brush|prep|prepare|start|complete|wipe|measure|pick|choose|decide|work\\s+on|hand\\s+(?:out|in)",
  // "Move the couch to the garage" is his to do. "Move the meeting to 3" is a change, and is read as one long before this.
  "move(?=\\s+(?:the|my|our|some|all|those|these|that|this)\\s)(?!.*\\bto\\s+(?:the\\s+)?(?:\\d|noon|midnight|next|this|today|tomorrow|tonight|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)))",
  "pass\\s+out|clear|close|lock|unlock|shut|respond|interview|evaluate|grade|watch(?!\\s+for\\b)|read|go\\s+(?:to|get|by|buy|pick|see|through|over)|head\\s+(?:to|over)|run\\s+(?:to|by)|drive\\s+to|open\\s+an?|remind",
  "put\\s+(?:out|away|up|together|back|gas|air)|put\\s+(?:the|my|our|some|all)\\s+(?:\\S+\\s+){1,4}?(?:out|away|together|back|in\\s+the)|have\\s+(?:the|my|our)\\s+(?:\\S+\\s+){1,3}?\\w+(?:ed|ut|ne)",
  "put\\s+(?:the|my|our)\\s+(?:\\S+\\s+){1,2}?to\\s+bed|leave\\s+(?:the|an?|my|our|some)|find\\s+(?:an?|some|someone|somebody)|look\\s+(?:into|up|for)|shop\\s+for|research|compare|plan\\s+(?!(?:lunch|dinner|breakfast|brunch|supper|coffee|drinks|an?\\s+(?:call|meeting|lunch|dinner))\\b)(?=\\S)\\S+|figure\\s+out",
  // "Make copies of the roster", "make a dentist appointment": made by him. "Make a list" is made by the app, and "make the meeting at 5" is a change.
  "make\\s+(?:(?:an?|some|more|extra|\\d+)(?!\\s+(?:new\\s+|quick\\s+)?(?:list|note|event|task|to-?do|reminder|project|goal|area|contact|bill|calendar|timer|alarm|rule|habit|poem|joke|story|song)\\b)|copies|dinner|lunch|breakfast|brunch|cookies|(?:the|my|our)\\s+(?:beds?|roster|line-?up|cake|signs?|flyers?|posters?|food|salad|dessert|coffee|costumes?|arrangements|payment|deposit|lunch(?:es)?|dinner|breakfast))",
].join("|")})\\s+(?!(?:it|them|me|us)\\b|(?:that|this|those|these)\\s*(?:$|[.!,]|(?:to|in|out|off|up|back|down|on|at|for|by|today|tonight|tomorrow|now|later)\\b)|(?:in|out|off|up|down|on)\\s*(?:$|[.!,]))`
  // Said about the app itself, it is an order to the app and never a line on his list.
  + "(?!(?:\\S+\\s+){0,2}(?:my|the|all|your)\\s+(?:calendar|inbox|(?:to-?do|task)\\s+list|tasks|reminders|notifications|alerts|settings|app|ai|chat)\\b|(?:\\S+\\s+){0,2}my\\s+(?:schedule|day|week|list|afternoon|morning|evening)\\b|(?:\\S+\\s+){0,2}(?:dark|light)\\s+mode\\b)\\S", "i");
/** "Start practice at 5" is the practice, and not something to start; "set up a call with Kim tomorrow" is the call. */
const startsOne = (t: string): boolean => ((/^start\b/i.test(t) && !/^start\s+(?:the\s+)?(?:coffee|dinner|lunch|breakfast|supper|brunch)\b/i.test(t)) || (/^set\s+up\s+an?\s/i.test(t) && /\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(t))) && EVENT_WORD.test(t.toLowerCase());
/** "Cut the grass yesterday" is done. The word is the same either way, and the day says which. */
const DID_IT = /^(?:(?:i|we)\s+(?:just\s+|already\s+|finally\s+)?)?(?:read|cut|put|set|split|shut|spread|hit|let|\w+ed(?:\s+(?:up|out|off|in|down))?|took|made|got|went|ran|did|sent|paid|bought|brought|gave|wrote|built|sold|swept|met|saw|drove|told|spoke|fed|hung|swam|rode|slept|ate)\s.*\b(?:yesterday|last\s+(?:night|week|weekend|month|year|\w+day)|already|earlier|this\s+morning|(?:an?|\d+|two|three)\s+\w+\s+ago)\b/i;
/** The same, for whoever would otherwise file it. */
export const didIt = (t: string): boolean => DID_IT.test(t.trim());
// AN OPENER WITH NOTHING TO DO IT TO IS NOT A THING TO DO (10/10 item 07). "Finish" alone was saved as a task called Finish and
// "send it" as one called Send It; "tell me a joke" and "send me my schedule" are asked of the app. None of these is sure.
const NO_OBJECT = /^\S+(?:\s+(?:up|off|out))?(?:\s+(?:it|that|this|them|those|these|one))?[.!]*$/i;
const ASKED_OF_THE_APP = /^\S+\s+me\b/i;
/** It opens with something to do, and says what. */
export const sureTask = (t: string) => sureOpener(plainWords(t)) || SAID_TODO.test(t.trim());
/** "I need to meet with all the trainers": he said it is something he has to do, whatever the verb. Not "I need to know", which asks. */
const SAID_TODO = /^(?:(?:ok(?:ay)?|so|and|also|oh)[,\s]+)*(?:(?:(?:i|we)(?:['’]ve)?\s+)?(?:(?:really|still|also|just)\s+)*(?:need\s+to|have\s+to|got\s+to|gotta|must)|(?:please\s+)?(?:don['’]?t\s+(?:let\s+me\s+)?forget|remember|make\s+sure)\s+(?:to|i|we)|make\s+sure|be\s+sure\s+to|to-?do\s*:)\s+(?!(?:know|say|admit|be|think|sleep|rest|relax|breathe|vent|cry|believe|feel|understand|hear|see|stop|talk to you|ask you|tell you|show you|do (?:it|that|this|better|more|something))\b)[a-z]+\s+(?!(?:it|that|this|them)\s*[.!]*$)\S/i;
/** AN ORDER BY ITS SHAPE (2 January 2027). A bare word, then a thing with "the", "my" or "a" in front of it: "restock the first aid kit", "lease the cage for winter",
 *  "circle back with the sponsor". No list of verbs is ever whole, and one that was not on it was held with the AI off, or waved off with "Got it". What opens a line that
 *  way and is no order is a short list: the small words, what is said to the app, how he feels, and what has been done already. */
const SHAPED = new RegExp("^(?:(?:double|triple|hand|deep|spot|power|pressure|quickly|finally)[\\s-]+)?([a-z]{2,}(?:-[a-z]+)?)(?:\\s+(?:up|out|off|down|over|away|back|through|around|together|apart))?"
  + "\\s+(?:the|my|our|an?|some|all\\s+(?:the|my|our)|those|these|his|her|their)\\s+(?!(?:at|on|in|for|to|by|with|from|and|or|of|lot|bit|little|while|minute|moment|sec|second|break|\\d+(?:st|nd|rd|th))\\b)[a-z\\d'\\u2019][^?]*$", "i");
/** The few that take a small word first, and are said whole: "circle back with the sponsor", "volunteer at the food bank". */
const SHAPED_WITH = /^(?:circle\s+back|touch\s+base|check\s+in|reach\s+out|follow\s+up|catch\s+up|volunteer|sign\s+up|swing|drop|stop|apply|register|shop|vote|advertise|campaign|sub\s+in|fill\s+in)\s+(?:with|to|at|for|by|on)\s+(?:the|my|our|an?|some)\s+(?!(?:bit|while|minute|moment|sec|second|break)\b)[a-z][^?]*$/i;
const NO_ORDER = new Set((
  "i we you he she it they me us him them who what when where why how which whose that this those these there here one someone somebody anyone anybody everyone everybody nobody nothing something anything everything "
  + "the a an my our your his her their its of at in on for with from to by about after before during into onto like near off out over past since through under until till up via without within between behind beside above below across against along among around inside outside toward towards per "
  + "and or but so because cause if while once as than though although unless whether plus except minus versus vs not just only even maybe perhaps also then now still again all both half quite such rather twice many much most least same too very really almost about already never always sometimes usually today tonight tomorrow yesterday "
  + "is are was were am be been being has have had having do does did done can could will would should shall may might must ain isn aren wasn weren don doesn didn won wouldn can't don't doesn't didn't isn't aren't wasn't weren't won't wouldn't couldn't shouldn't gonna gotta wanna let lets let's "
  + "fyi btw ps task reminder event memo subject re no yes yeah yep yup nope nah ok okay hey hi hello thanks sorry please good great nice bad cool wow damn dang shit crap man dude bro oh ah ugh well right wrong true false sure fine best worst worth enough "
  + "got made took gave found lost left sent paid bought sold won broke saw met ran went came told said kept held built taught caught fought thought brought spent slept ate drank drove rode wrote heard felt knew began fell flew grew hid hurt led lent meant stole stood stuck struck swore threw understood woke wore "
  + "show tell give open hide delete remove cancel search list summarize summarise explain describe translate calculate convert define suggest recommend help generate create add schedule make mark rename call name title move push bump change switch reschedule play sing write draft compose read say ask answer stop start pause resume skip snooze undo redo repeat put set turn mute unmute enable disable pull bring look check find get see view log record track note save file remember remind forget keep "
  // What is done to one he has: each of those has a reader of its own, and is never a new thing (chat/oneThing.ts).
  + "clear empty wipe restore reopen undelete un-delete uncheck unflag flag dismiss archive unarchive revoke reject approve accept decline ignore scrap scratch nix axe kill lose drop ditch slide nudge kick scoot shift cross tick pin unpin star correct recover protect block separate prioritize prioritise expense hold wait rest sit go meet leave invite attach edit total quote clock "
  + "need want love hate like enjoy hope wish guess think know believe bet hear feel miss appreciate prefer mean wonder doubt agree swear promise suppose expect figure seem seems looks sounds feels owe owes cost costs screw fuck "
  + "lunch dinner breakfast brunch supper coffee drinks practice game games match meeting session class lesson lessons training workout camp clinic tryouts tournament party birthday appointment dentist doctor haircut flight trip vacation church school gym rent gas milk eggs bread monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december"
).split(" "));
/** "Finished the report", "missing the bus" and "needs a ride": done, going on, or somebody's. "Feed", "bring", "press" and "apply" are not those. */
const NOT_BARE = /(?:[^e]ed|(?:^|[^aeiou])[^aeiou]?eed(?<!feed|weed|seed|speed|bleed)|[aeiouy].*ing|[^s]s|[^p]ly)$/i, AFTER_IT = /\s(?:is|are|was|were|isn['\u2019]t|aren['\u2019]t|wasn['\u2019]t|has|had|needs|wants|said|says|did|didn['\u2019]t|does|doesn['\u2019]t|will|won['\u2019]t|would|can['\u2019]t|cannot|went|came|got)\s/i;
export function orderByShape(line: string): boolean {
  const t = line.trim().replace(/[.!]+$/, ""), m = SHAPED.exec(t), w = m?.[1]?.toLowerCase();
  if (SHAPED_WITH.test(t) && t.split(/\s+/).length <= 12 && !AFTER_IT.test(t)) return true;
  return !!w && (!NO_ORDER.has(w) || /^(?:(?:double|triple)[\s-]+check|track\s+down)\s/i.test(t)) && (!NOT_BARE.test(w) || /^(?:shred|embed|shed)$/.test(w)) && t.split(/\s+/).length <= 12 && !AFTER_IT.test(t) && !/[;\n]|,\s*(?:and\s+)?(?:i|we|he|she|they|it|that)\b/i.test(t);
}
const sureOpener = (t: string) => (TASK_OPENERS.test(t) || (MORE_OPENERS.test(t) && !startsOne(t)) || orderByShape(t)) && !NO_OBJECT.test(t.trim()) && !ASKED_OF_THE_APP.test(t.trim()) && !DID_IT.test(t.trim());
// Phase 0.5: "Need to follow up with Mike" puts the to-do mid line. Only these
// four phrases (follow up spelt open, hyphenated or closed), and only with
// "with" after them, so the line names someone.
export const FOLLOW_UP_WITH = /\b(follow[\s-]?up|check in|reach out|circle back) with\b/i;
// Phase 0.5 review: the opener claims only his own to-do. What comes before
// the phrase (date words aside) is nothing, or a first person or to-do lead
// in ("Need to", "I should", "I'll", "Remember to", "Let's"). "Mike will
// follow up with me" and "Mike said he'd check in with the league" are about
// someone else's doing: they stay unconfident, so the model may still read
// them, and AI off they are the same unconfident task they were in Phase 0.
const FOLLOW_UP_LEAD = new RegExp(
  "^(?:" + [
    "(?:i|we)(?:\\s+(?:really|still|also|just))?(?:'ll|\\s+will|\\s+should|\\s+must|\\s+need\\s+to|\\s+have\\s+to|\\s+want\\s+to|\\s+got\\s+to|\\s+gotta|\\s+ought\\s+to|'m\\s+going\\s+to|'re\\s+going\\s+to|\\s+(?:am|are)\\s+going\\s+to)",
    "(?:really\\s+|still\\s+|also\\s+|just\\s+)?(?:need\\s+to|needs\\s+to|have\\s+to|got\\s+to|gotta|should|must|want\\s+to|going\\s+to|ought\\s+to|remember\\s+to|don'?t\\s+forget\\s+to)",
    "please", "pls", "let'?s", "to\\s?do", "reminder", "note to self",
  ].join("|") + ")?$",
  "i",
);
function followUpOpener(t: string, spans: string[]): boolean {
  // Curly apostrophes are what a phone keyboard types ("I\u2019ll").
  const s = stripDateWords(t, spans).replace(/[\u2018\u2019]/g, "'");
  const m = FOLLOW_UP_WITH.exec(s);
  if (!m) return false;
  return FOLLOW_UP_LEAD.test(s.slice(0, m.index).replace(/[\s:;,.-]+$/, "").trim());
}

// A DAY WITH NO CLOCK THAT IS STILL HIS CALENDAR'S (26 December 2026). "I'm off Friday", "I'm in Boston Thursday through Sunday", "tournament
// all day Saturday": said about the whole day, so nothing is missing and nothing is asked.
const ALL_DAY = /\ball[- ]day(?:\s+long)?\b|\bthe (?:whole|entire) day\b/i;
const AWAY = /^(?:i|we)(?:['\u2019](?:m|re|ll be)|\s+(?:am|are|will be))\s+(?:also\s+|still\s+)?(?:off|out|away|gone|on (?:vacation|pto|leave|the road|call|duty|jury duty|a trip|the trip)|out of (?:town|office|the office)|travell?ing|in\s+(?!a\b|the middle|trouble|charge)\S+|(?:going|headed|heading|flying|driving) to\b)|^(?:i|we)(?:['\u2019]ve(?:\s+got)?|\s+(?:have|got|have\s+got|will\s+have))\s+(?:the|my|our)\s+(?:kids?|children|son|daughter|boys?|girls?|grand(?:kids?|sons?|daughters?)|nephews?|nieces?|baby|twins)\b(?!['\u2019]|\s+(?!(?:on|this|next|all|today|tonight|tomorrow|for|from|until|through|\w+day)\b))/i;
/** "I'm free tomorrow at 5" says there is nothing there. It is not a thing on the calendar. */
const FREE = /^(?:i|we)(?:['\u2019](?:m|re|ll be)|\s+(?:am|are|will be))\s+(?:also\s+|still\s+|totally\s+)?(?:free|available|open|around|good)\b/i;
/** A thing people meet for. Every day at one clock it is still an appointment; "vitamins every day at 9" is a habit, which is a reminder. */
const MET = /\b(?:meetings?|class(?:es)?|practices?|camps?|calls?|stand-?up|shift|church|mass|lessons?|sessions?|training|appointments?|games?)\b/i;
const HAS = /^(?:i|we)(?:['\u2019]ve(?:\s+got)?|['\u2019]ll have|\s+(?:also\s+)?(?:have|got|will have))\s+(?!to\b)|^there(?:['\u2019]s|\s+is|\s+are|\s+will be)\b/i;
/** "Send the report by 5pm tomorrow": a clock something is due by is a deadline, not an appointment. */
const DEADLINE = /\b(?:by|before|no later than)\s+$/i;
/** "Pick up the kids by 3", "go to bed by 10": where he has to be by then, so it stands on the calendar at that hour. */
const GOING = /^(?:pick\s+up|drop\s+off|take|bring|get\s+to|go|leave|head|drive|run|be|meet|arrive)\b/i;
/** Somebody off, out or away, whoever it is: "Marco is out next week", "the kids are off school". */
const OUT = /\b(?:is|are|will be|['\u2019](?:s|re))\s+(?:also\s+|still\s+)?(?:off|out|away|gone|closed|visiting|in town|out of town|on (?:vacation|leave|pto))\b|^no\s+(?:school|work|class|classes|daycare|office)\b/i;
/** What takes the whole of a week when it is said to be that week. */
/** What a school calls a day is the whole of it. */
const DAY_LONG = /\b(?:(?:the|a|an?\s+extra)\s+days?\s+off|half[\s-]days?|early\s+(?:dismissal|release)|snow\s+day|picture\s+day|field\s+day|spirit\s+day|teacher\s+(?:work\s*day|in-?service))\b/i;
const LASTS = /\b(?:vacation|trip|camp|holidays?|retreat|(?:spring|winter|summer|fall|christmas)\s+break|tour|cruise|pto|time off)\b/i;

// One line, one verdict.
/** "Remind me at 9pm to call mom about Friday's practice": the hour is tonight's, and the day is which practice. It was set for 9 PM on Friday.
 *  "Email Josh about Friday's game" has no day at all: it was due that Friday, and was named Email Josh About Game (1 January 2027). */
const WHOSE_DAY = /(?<=\b(?:about|regarding|re:?)\s+(?:(?:this|that|next|last)\s+)?)(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)['\u2019]s(?=\s+[a-z])/g;
/** "Friday's report": a day of the week that says which one it is. In the small hours that day is read as today (when.ts, sameNight). Not global: asked with `test` too. */
const WHICH_DAYS = /\b(?:sun|mon|tues|wednes|thurs|fri|satur)day['\u2019]s(?=\s+[a-z])/;
const WHICH_DAYS_NIGHT = /\b(?:today|(?:sun|mon|tues|wednes|thurs|fri|satur)day)['\u2019]s(?=\s+[a-z])/;
/** "Remind me at 9 that the roster is due Monday": when is 9, and the rest is what he is told then, whole. It was kept as "That the Roster". */
const TOLD = /^(?:please\s+)?remind\s+me\s+(\S.*?)\s+that\s+(\S+\s+\S.*)$/i;
const NOTE_LEAD = /^\s*(?:(?:please|can you|could you)\s+)*(note to self\s*[:,.\-]?|note\s*[:,]|note that\b|note\b(?=\s+(?:the|my|our|his|her|their|this|[\w'\u2019-]+['\u2019]s)\s+.*\b(?:is|are|was|were|has|have|had|will|needs?|opens?|closes?|starts?|ends?|changed|changes|costs?|wants?|goes)\b)|(?:new\s+)?ideas?\s*[:\-]|jot (?:(?:this|that|it) )?down(?:\s*[:,])?(?:\s+that\b)?|write (?:(?:this|that|it) )?down(?:\s*[:,])?(?:\s+that\b)?|(?:make|take|add|save) a note\s*(?:[:,]|\bthat\b|\bsaying\b|\bto self\b)[:,]?)\s*(.+)$/is;
/** "Buy cones too", "spent 20 on gas as well": it joins this one on to the last, and is no part of its name (2 January 2027: it was kept as Buy Cones Too, and as a shop called Gas Too).
 *  "Find out if Marco is coming too" ends on what somebody else does, and "Me Too" is a name. */
const JOINS_ON = /\s+(?:too|as\s+well|also)$/i, JOINED = /\s(?:too|as\s+well|also)[\s.!]*$/, A_CLAUSE = /\b(?:if|that|who|whether|when|where|what|because|is|are|was|were|has|have|wants?|wanted|does|did|do|will)\b/i;
function joinedOn(e: ParsedEntity, line: string): string {
  const rest = e.title.replace(JOINS_ON, "");
  return rest !== e.title && (e.kind === "task" || e.kind === "event") && JOINED.test(line) && !A_CLAUSE.test(rest) && (e.kind !== "task" || !!e.expense || !!e.bill || /\S\s+\S/.test(rest)) ? rest : e.title;
}
/** The same words on the end of where it went, or of what it was for. */
function joinedMoney(e: ParsedEntity, line: string): ParsedEntity {
  const x = e.expense;
  if (!x || !JOINED.test(line)) return e;
  const merchant = x.merchant.replace(JOINS_ON, ""), what = x.what?.replace(JOINS_ON, "");
  return merchant === x.merchant && what === x.what ? e : { ...e, expense: { ...x, merchant, ...(what ? { what } : {}) } };
}
export function classifyLine(line: string, today: string, ctx: CaptureContext = {}): ParsedEntity {
  const read = joinedMoney(lineAsRead(line, today, ctx), line), title = hisDayBack(joinedOn(read, line), plainWords(normalizeSpoken(line.trim())), today, ctx.now);
  return title === read.title ? read : { ...read, title };
}

function lineAsRead(line: string, today: string, ctx: CaptureContext): ParsedEntity {
  // THE WORDS AS SPOKEN, READ AS WRITTEN (the speech box, 2026-10-31). "7 p.m." and "42 dollars" are how transcription spells
  // "7pm" and "$42"; the reads below see the second spelling. `orig` is what he wrote or said, kept verbatim in `raw` and in a
  // note's body (copied text is never rewritten).
  const orig = line.trim();
  const spoken = plainWords(normalizeSpoken(orig));
  const t = sameNight(spoken, today, ctx.now);
  const lower = t.toLowerCase();
  const remindLead = REMIND_RE.test(t);
  const told = remindLead ? TOLD.exec(t) : null, clause = told && isWhenOnly(told[1]!) ? told[2]!.replace(/[.!]+$/, "") : null, asks = clause ? `remind me ${told![1]!.toLowerCase()}` : lower;
  // "FRIDAY'S FILM" IS WHICH FILM (1 January 2027). With another day in the line that one is when ("send Friday's film by Monday" was due Friday); with none it is still
  // due by then, and either way the words stay: "finish Friday's report" was saved as Finish Report.
  const whose = t === spoken ? WHICH_DAYS : WHICH_DAYS_NIGHT, blank = (re: RegExp) => readWhen(asks.replace(re, (d) => "_".repeat(d.length)), today);
  const first = readWhen(asks, today), other = first.day && whose.test(asks) ? blank(whose) : null, when = !first.day ? first : other?.day ? other : blank(WHOSE_DAY);
  const repeat = when.repeat;
  /** The repeat, when it is one something here can hold. */
  const rule = repeat && !repeat.odd ? repeat : null;
  const anyDay = when.day && !when.day.past ? when.day : null;
  // A reminder needs a clock, and "remind me tomorrow morning" names one: the part of the day, read only on this lane.
  const aboutAt = anyDay ? asks.search(new RegExp(`\\b(?:about|regarding|re:?)\\s+(?:(?:this|that|next|last)\\s+)?${anyDay.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[.!?]*$`)) : -1;
  const soon = when.time || (anyDay && anyDay.iso !== today && aboutAt < 0) ? null : matchSoon(lower, today, ctx.now);
  const heard: TimeHit | null = when.time ?? soon ?? (remindLead ? partOfDayTime(lower, ctx.morning) : null);
  // "EMAIL JOSH ABOUT FRIDAY" IS ABOUT FRIDAY (10/10 item 07): a day that is what the thing is about is not when it is due. It was
  // filed as "Email Josh About", due Friday. With a clock beside it the day is a time again ("call Kim about the trip Friday at 5").
  // A clock said before it is the clock of the call, and the day is still what it is about ("remind me at 9 to email Josh about Friday", 1 January 2027).
  const clockAt = heard ? asks.indexOf(heard.text) : -1;
  const dayHit = aboutAt >= 0 && (!heard || (clockAt >= 0 && clockAt < aboutAt)) ? null : anyDay;
  // "Call the plumber next week": a stretch, and for a thing to do it is a day. A meeting next week has no day yet, and "I'm off next week" is all of it.
  // "Remind me next week at 11 to send the clips": the stretch is when he is told, and the day it begins is the day, the same as with no clock said.
  const apart = (d: { text: string; at: number }) => { const c = heard ? asks.indexOf(heard.text) : -1, job = asks.search(/\bto\s+(?!\d|noon\b|midnight\b)[a-z]/); return !(c >= 0 && /^\s*,?\s*$/.test(c > d.at ? asks.slice(d.at + d.text.length, c) : asks.slice(c + heard!.text.length, d.at))) && !(remindLead && job > d.at); };
  const told_ = remindLead && heard && !anyDay && !repeat && !soon ? matchDue(asks, today) : null;
  const due = told_ && !apart(told_) ? told_ : !heard && !anyDay && !repeat && (remindLead || sureOpener(t) || SAID_TODO.test(t) || !(AWAY.test(t) || OUT.test(t) || EVENT_WORD.test(lower) || /\?\s*$/.test(t))) ? matchDue(lower, today) : null;
  const begins = repeat && !soon?.date && !dayHit ? matchBegins(lower, today) : null;
  const named = soon?.date ?? dayHit?.iso ?? due?.iso ?? begins?.iso ?? null;
  // A CLOCK WITH NO DAY IS TODAY'S OR TOMORROW'S ONLY WHEN HE SAID NO DAY (30 December 2026; noDay.ts). What he did say goes back to him as a question.
  const lost = named || repeat || soon ? null : noDayIn(asks, today);
  const doing_ = remindLead || sureOpener(t), noDay = lost && (lost.why === "never" || (when.time && !(doing_ && (lost.why === "past" || apart(lost))))) ? lost : when.time && !named && !repeat && !soon && !doing_ && when.day?.past ? { text: when.day.text, at: when.day.at, why: "past" as const } : null;
  // AM OR PM NOBODY SAID is settled from the sentence, the clock now and his own calendar before it is ever called open (when.ts).
  const timeHit = heard ? settle(heard, lower, { today, date: named ?? ctx.day, namedDay: named != null || ctx.day != null, ...(repeat ? {} : { now: ctx.now, after: ctx.after, before: ctx.before }), habit: ctx.habit }) : null;
  const time = timeHit?.hhmm ?? null;
  // The day: the one he named, the one the sentence is on, or the first a repeat lands on.
  // A repeat with days of its own starts on one of them: "practice every Tuesday starting January 1st" is not on that Friday.
  const said = named ?? ctx.day ?? null, onDays = rule?.recurrence === "weekdays" ? [1, 2, 3, 4, 5] : rule?.nth ? undefined : rule?.days;
  const date = (rule?.days || rule?.dates || (said && onDays)) && !(said && onDays?.includes(new Date(said + "T12:00:00").getDay()))
    ? firstDay({ ...rule!, ...(onDays ? { days: onDays } : {}) }, said ?? (time && ctx.now && time <= ctx.now ? addDays(today, 1) : today)) : said;
  const sum = matchAmount(lower), knows = !!sum && [...(ctx.knows ?? []), ...(ctx.people ?? []).flatMap((p) => [p.name, ...(p.aliases ?? [])])].some((n) => namePatterns(n, []).some((re) => re.test(t)));
  const money = sum && billed(t, { again: !!repeat || RATE.test(lower.slice(lower.indexOf(sum.text) + sum.text.length)), day: !!date, remind: remindLead, knows }) ? sum : null;
  const remindMe = remindLead ? REMIND_RE.exec(t) : null;
  const names = dayHit && !other?.day && whose.test(asks) && new RegExp(`\\b${dayHit.text.replace(/['\u2019]s$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}['\\u2019]s\\s`).test(lower);
  const spans = [begins?.text, names ? null : dayHit?.text, due?.text, timeHit?.text, repeat && !repeat.odd ? repeat.text : null, when.until?.text, money?.text, remindMe?.[0]].filter(Boolean) as string[];

  // WHO AND WHICH PROJECT. Attached to whatever the line turns out to be,
  // because "call Marco about the Kitchen remodel invoice" is one line with
  // three facts in it, and the kind is only the first of them.
  const peopleHits = matchPeople(t, ctx.people ?? []);
  const projectId = matchProject(t, ctx.projects ?? []);
  const who: Pick<ParsedEntity, "personId" | "personChoices" | "projectId" | "inferred"> = {
    // A name in a title never attaches a person on its own. An exact name is
    // offered on the receipt and the person decides (2026-10-27).
    ...(peopleHits.length > 0 ? { personChoices: peopleHits } : {}),
    ...(projectId ? { projectId } : {}),
    // The ids a rule chose (see ParsedEntity.inferred); the date joins below
    // on the one branch that assumes a day.
    inferred: [...(projectId ? ["projectId"] : [])],
  };

  // HOW LONG, AND WHICH AREA (the Logging Standard, rule 3, 2026-10-17): the
  // same two reads the task sheet's one line makes, on what is left once the
  // day and time words are out. A task carries the length as its estimate, an
  // event as its end; the area is the id of the one it named. A line that is
  // nothing but a length and a tag keeps its words and reads nothing, so no
  // title goes empty. Neither read moves a line between lanes: a day plus a
  // time is an event with or without them.
  const dated = stripDateWords(t, spans);
  let dur = readDuration(dated);
  let rest = dur ? cutWords(dated, dur.text) : dated;
  let area = readAreaTag(rest, ctx.categories ?? []);
  if (area) rest = cutWords(rest, area.text);
  if (!rest) { dur = null; area = null; rest = dated; }
  // "Finish the report in 2 hours", "a lesson with Josh for 1 hour": the length is out, and the word that led to it goes with it.
  if (dur) rest = rest.replace(/\s+(?:in|within|for|about|of)$/i, "").trim() || rest;
  // "Remind me every Monday at 6:30 to lift": the "to" belonged to the words that are out now.
  const bare = clause ? clause : remindMe ? rest.replace(/^[\s,;:-]*(?:to\s+|(?:about|of)\s+(?:(?:the|my|our)\s+(?=\S+\s*$|\S+\s+\S))?)?(?=\S)/i, "").replace(/\s+(?:until|till|unless)\s+(?:it(?:['\u2019]s|\s+is)|i(?:['\u2019]ve)?|they(?:['\u2019]re|\s+are))\s+(?:done|finished|did(?:\s+it)?|do(?:\s+it)?|have\s+done\s+it|complete|gone)$/i, "") : rest;
  // "Gym bag in the car, remind me when I leave tonight": with a clock on it, "when I leave" has said its piece. With none it stays, because it is all there is.
  // "Remind me my mom's birthday is March 3": the day is out, and the "is" that led to it goes with it.
  // "Remind me to call Kim about Friday at 9": the day went to the clock, and the "about" that led to it goes with it.
  const bared = remindMe && dayHit && /\s(?:is|are|was|were)$/i.test(bare) && bare.split(/\s+/).length > 2 ? bare.replace(/\s+(?:is|are|was|were)$/i, "") : remindMe && dayHit ? bare.replace(/(?<=\S\s+\S+)\s+(?:about|regarding|re:?)$/i, "") : bare;
  const words = remindMe && time ? bared.replace(WHEN_I, "").replace(/[\s,]+$/, "").trim() || bared : bared;
  const clocks = (withDay: boolean): Pick<ParsedEntity, "clocks"> => {
    if (!timeHit?.other) return {};
    const pick = (h: { hhmm: string; end?: string }): ClockPick => {
      const end = h.end ?? (dur ? endAfter(h.hhmm, dur.minutes) : undefined);
      return { start: h.hhmm, ...(end ? { end } : {}), ...(withDay ? {} : { date: nextTime(h.hhmm) }) };
    };
    const two = [pick(timeHit), pick(timeHit.other)].sort((a, b) => a.start.localeCompare(b.start));
    return { clocks: [two[0]!, two[1]!] };
  };
  /** The day a time with no day falls on: today, or tomorrow once it has passed. */
  const nextTime = (hhmm: string) => (!ctx.now || hhmm > ctx.now ? today : addDays(today, 1));
  const taskExtra = { ...(dur ? { estimateMin: dur.minutes } : {}), ...(area ? { category: area.id } : {}) };
  /** The last day of a repeat that starts on `first`. "For 10 days" is counted from there. */
  const ends = (first: string) => (when.until ? (when.until.days ? addDays(first, when.until.days - 1) : when.until.iso) : dayHit?.through);
  /** The other days it starts on, where one record cannot hold them all: the 15th of "the 1st and 15th", the Sunday of every other weekend. */
  const others = (first: string): string[] => (rule?.dates ? rule.dates.map((n) => nextDate(n, first)).filter((d) => d !== first).sort() : rule?.interval && rule.days?.includes(0) && rule.days.includes(6) ? [addDays(first, 1)] : []);
  /** A repeat as the calendar holds it. Every weekday is a week on five days, because a series has no other word for it. */
  const series = (first: string): Partial<ParsedEntity> => {
    const until = ends(first), last = until ? { until } : {}, on = others(first), also = on.length ? { alsoOn: on } : {};
    if (rule?.recurrence === "weekdays") return { recurrence: "weekly", days: [1, 2, 3, 4, 5], ...last };
    if (rule) return { recurrence: rule.recurrence, ...(rule.nth ? { nth: rule.nth } : rule.days && rule.days.length > 1 && !on.length ? { days: rule.days } : {}), ...(rule.interval ? { interval: rule.interval } : {}), ...last, ...also };
    // "Camp Monday through Wednesday, 9 to 12": the same clock on each of those days.
    // A weekend that is down to its Sunday is one day.
    return dayHit?.through && dayHit.through > first ? { recurrence: "daily", until: dayHit.through } : dayHit?.more ? { alsoOn: dayHit.more } : {};
  };
  const eventExtra = (start: string, first: string) => {
    const end = timeHit?.end ?? (dur ? endAfter(start, dur.minutes) : start === "00:00" ? "01:00" : undefined);
    return { ...(end ? { end } : {}), ...series(first), ...(area ? { category: area.id } : {}), ...(timeHit?.more ? { also: timeHit.more.map((at) => ({ start: at, end: dur ? endAfter(at, dur.minutes) : undefined })) } : {}) };
  };
  // A REPEAT AS REMINDERS HOLD IT. One reminder rings once on the days it runs, so what comes round more often is one for each clock, and what
  // falls on two dates of the month is one for each date. `at`: the clock he said, or none.
  const reminders = (at: string | null, first: string | null): Pick<ParsedEntity, "reminder" | "also"> => {
    const clock = rule?.daily ? clocksOf(rule.daily, at ?? ctx.morning) : [at ?? ctx.morning ?? "08:00", ...(timeHit?.more ?? [])];
    const one = (time: string, day: string | null): NonNullable<ParsedEntity["reminder"]> => {
      const start = day ?? nextTime(time), until = when.until ? { until: ends(start)! } : {};
      if (!rule) return { time, repeat: { kind: "once" }, startDate: start };
      if (rule.interval || rule.recurrence === "monthly") return { time, repeat: reminderRule(rule), startDate: start, ...until };
      // "Every week" with no day named is the day he said it on.
      const days = onDays ?? (rule.recurrence === "weekly" ? [new Date((said ?? today) + "T00:00:00").getDay()] : undefined);
      return { time, ...(days ? { days } : {}), ...((said && said > today) || when.until ? { startDate: firstOf(days, start) } : {}), ...until };
    };
    const starts = first && rule ? [first, ...others(first), ...(rule.interval && rule.recurrence === "weekly" && (rule.days?.length ?? 0) > 1 && !others(first).length ? rule.days!.map((d) => firstOf([d], first)).filter((d) => d !== first) : [])] : first ? [first, ...(dayHit?.more ?? [])] : [null];
    const all = starts.flatMap((day) => clock.map((time) => one(time, day)));
    return { reminder: all[0]!, ...(all.length > 1 ? { also: all.slice(1).map((reminder) => ({ reminder })) } : {}) };
  };
  /** What a task cannot hold: a task comes back every day, week or month, and no other way. "Every Monday and Thursday" was kept as Mondays. */
  const counts = !!rule && ((rule.recurrence === "weekly" && (rule.days?.length ?? 0) > 1) || !!rule.interval || !!rule.nth || !!rule.daily || (rule.dates?.length ?? 0) > 1 || !!when.until);
  /** Nothing about when is left open: the two days he said agree, and the repeat is one the calendar can hold. */
  const settled = !dayHit?.clash && !repeat?.odd;
  const clash = dayHit?.clash ? { dayClash: dayHit.clash } : {};

  // A PAYMENT ALREADY MADE IS A TRANSACTION, NOT A NOTE (the research standard,
  // rule 5, 2026-10-18). Past tense and an amount and who it went to: "Spent
  // 30 on gas", "Paid $1,200 for rent". The imperative "Pay $50 rent" is
  // still a bill (owed), and a line without all three words is read as it
  // always was. The day is only the one he named; none means today.
  const gone = when.day?.past ? when.day : null;
  const spent = readExpense(t, [dayHit?.text, gone?.text, timeHit?.text].filter(Boolean) as string[]) ?? (!time && !repeat && !remindLead && (!date || date <= today) ? jotted(stripDateWords(t, [dayHit?.text, gone?.text].filter(Boolean) as string[]).replace(/\s+(?:yesterday|today|tonight|just now)$/i, "")) : null);
  // "Spent 30 on gas yesterday" was filed today, at a place called Gas Yesterday.
  const saidYesterday = /\byesterday\b/i.test(t);
  if (spent) {
    const merchant = titleCase(spent.merchant);
    // What he paid on Friday was paid on the Friday that has been: it was filed on the one to come.
    const on = dayHit?.text ?? "", ahead = !!date && date > today, monthBack = (iso: string) => { const d = new Date(iso + "T12:00:00"), day = d.getDate(); d.setMonth(d.getMonth() - 1); return d.getDate() === day ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` : iso; };
    const paidOn = ahead && /\b(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b/i.test(on) && !/\bnext\b|\d/i.test(on) ? addDays(date!, -7) : ahead && /^(?:on\s+)?the\s+\d{1,2}(?:st|nd|rd|th)$/i.test(on.trim()) ? monthBack(date!) : date;
    return {
      kind: "task",
      title: merchant,
      expense: { amountCents: spent.amountCents, merchant, ...(spent.what ? { what: titleCase(spent.what) } : {}) },
      date: gone?.iso ?? paidOn ?? (saidYesterday ? addDays(today, -1) : today),
      confident: true,
      raw: orig,
      ...who,
      inferred: gone || date || saidYesterday ? who.inferred : [...who.inferred, "date"],
    };
  }

  // "NOTE TO SELF" SAYS WHERE IT GOES (the speech box, 2026-10-31). A stated destination beats a guessed one (C-49): the words
  // after it are kept verbatim as the note, even when they carry a day or a time ("Note to self: the gate code changes Friday").
  // Bare "note" with no colon or comma is left alone, because "Note the score" is something to do.
  // "Idea: canoe day for camp", "jot down that Kim prefers mornings" and "make a note that ..." say it as plainly (26 December 2026). An idea is
  // found again by that word, so the note keeps it.
  const noteLead = NOTE_LEAD.exec(orig);
  if (noteLead && noteLead[2]!.trim()) {
    const said = noteLead[2]!.trim(), body = /^(?:new\s+)?idea/i.test(noteLead[1]!) ? orig.trim() : said[0]!.toUpperCase() + said.slice(1);
    return { kind: "note", title: titleCase(headline(said, 6)), body, confident: true, raw: orig, inferred: [] };
  }
  if (THEY_SAID.test(t) && !ABOUT_US.test(t) && !/\?\s*$/.test(t) && t.length <= 400) {
    return { kind: "note", title: titleCase(headline(t, 8)), body: orig.trim(), confident: !THEIR_WORD.test(t), raw: orig, inferred: [] };
  }
  if (noDay && !FREE.test(t)) return { kind: "task", title: titleCase(t.replace(/[.!]+$/, "")), noDay, confident: false, raw: orig, ...who };
  // "REMIND ME" ON A DAY IS A REMINDER THAT RUNS ONCE (the speech box, 2026-10-31). "Remind me to email the landlord tomorrow
  // morning" was filed for today, repeating every day: a reminder could not run once when this lane was written, so a dated
  // "remind me" was sent to the event branch instead and the model filled the gap. A reminder runs once on its start date now
  // (repeat "once"), so the words he said land as they read: that day, that time, once. Weekly and daily words still win.
  if (remindMe && time && date && !repeat) {
    return {
      kind: "task",
      title: titleCase(words),
      ...reminders(time, date),
      ...taskExtra,
      ...clocks(true),
      confident: true,
      raw: orig,
      ...who,
    };
  }
  // A time plus a day (or just a time with "tonight"-style words caught by
  // resolveDay) is an event, confidently.
  // "Remind me every Monday at 6:30" is a reminder on Mondays, never an event (22 December 2026).
  // Any repeat, a monthly one too: "remind me monthly on the 1st at 9 to pay rent" was put on the calendar (26 December 2026).
  const again = !!repeat;
  // "Send the report by 5pm tomorrow" is due tomorrow. The clock is how late it can be, so it stays in his words.
  const led = timeHit && !remindMe ? DEADLINE.test(lower.slice(0, lower.indexOf(timeHit.text))) || /^(?:by|before)\b/.test(timeHit.text) || (!!dayHit && DEADLINE.test(lower.slice(0, dayHit.at))) : false;
  if (time && led && !again && sureOpener(t) && (date || !GOING.test(t))) {
    // "Submit the grant by January 31 at 5pm": the day is when it is due, and the hour stays in his words.
    const apart = !!dayHit && !DEADLINE.test(lower.slice(0, lower.indexOf(timeHit!.text))) && !/^(?:by|before)\b/.test(timeHit!.text), whole = apart ? `${stripDateWords(t, spans)} by ${timeHit!.text.replace(/^(?:at|around|for)\s+/, "")}` : stripDateWords(t, spans.filter((s) => s !== timeHit!.text));
    return { kind: "task", title: titleCase(whole), date: date ?? nextTime(time), ...taskExtra, confident: settled, raw: orig, ...who };
  }
  // A thing people meet for, or one he says he has, is an appointment on every day it runs. A habit with a clock is a reminder (below).
  const met = !!repeat && !remindMe && (!!timeHit?.end || HAS.test(t) || MET.test(t));
  const starts = date ?? (met && time ? firstOf(onDays, today, time, ctx.now) : null);
  if (time && starts && !repeat?.odd && !(remindMe && again) && !rule?.daily && !FREE.test(t)) {
    return { kind: "event", title: titleCase(eventTitle(words)), date: starts, start: time, ...eventExtra(time, starts), ...clocks(true), ...clash, confident: settled, raw: orig, ...who };
  }
  // The whole day is his, or a stretch of days is ("camp Monday through Wednesday"): nothing is missing, so nothing is asked.
  const whole = !time && date && !remindMe && !money && !repeat ? ALL_DAY.test(t) || DAY_LONG.test(t) || AWAY.test(t) || (!!dayHit?.through && (EVENT_WORD.test(lower) || LASTS.test(lower))) : false;
  if (whole && date && !sureOpener(t)) {
    const title = eventTitle(words.replace(ALL_DAY, " ").replace(/\s{2,}/g, " ").trim() || words);
    return { kind: "event", title: titleCase(title), date, start: "00:00", allDay: true, ...series(date), ...(area ? { category: area.id } : {}), ...clash, confident: settled, raw: orig, ...who };
  }
  // "I'm off next week", "vacation the first week of March": all of those days.
  const stretch = !heard && !anyDay && !repeat && !remindMe && !money && (AWAY.test(t) || OUT.test(t) || LASTS.test(t)) && !sureOpener(t) && !/\?\s*$/.test(t) ? matchStretch(lower, today) : null;
  if (stretch) {
    const title = eventTitle(stripDateWords(words, [stretch.text]) || words).replace(/^(?:the|my|our)\s+/i, "").replace(/\s+(?:is|are|will\s+be)\s+/i, " ");
    return { kind: "event", title: titleCase(title), date: stretch.from, start: "00:00", allDay: true, recurrence: "daily", until: stretch.through, ...(area ? { category: area.id } : {}), confident: true, raw: orig, ...who };
  }
  // QUICK ADD (handoff 5.0): a standing fact about the user, before the
  // to-do reads. It sits here and not lower because "I never work out on
  // Sundays" carries a weekday, and the date branch below would file the
  // sentence a person most wants remembered as a task due next Sunday.
  // A dated appointment still wins (the branch above), per selfFact's own
  // law 2. The sentence is kept verbatim: it is the user's words about
  // themselves, and titleCase does not touch it.
  // UP-MIND-08 (2026-09-05): a settled call and a fact about a person, both
  // read here for the same reason the fact lane is read here: they carry no
  // date, and the to-do reads below would file the sentence a person most
  // wants recorded as something to tick off. Decision first: "we're going
  // with Ridgeline" names a thing, not a person.
  const decided = decisionLine(t);
  if (decided) {
    return { kind: "decision", title: decided.decision[0]!.toUpperCase() + decided.decision.slice(1), confident: true, raw: orig, inferred: [] };
  }
  // `who` above is already the person and project this line is ABOUT
  // (UP-CORE-01); this is the person the line is a FACT about, which is a
  // different question with a different answer.
  const about = personLine(t);
  if (about) {
    return { kind: "person", title: t, person: about, confident: true, raw: orig, inferred: [] };
  }
  const fact = selfFact(t);
  if (fact) {
    return { kind: "fact", title: fact.text, factCategory: fact.category, confident: true, raw: orig, inferred: [] };
  }
  // A REMINDER, NOT A NINE PM EVENT (UP-CORE-01, 2026-09-05). Two ways in:
  //
  //   1. "remind me to take the meds at 9pm" says outright which lane it is.
  //   2. A clock time repeating EVERY day (or every weekday) with no weekday
  //      named. Something that happens at the same time every single day is
  //      a habit, and habits are what the reminder lane was built for (meds,
  //      vitamins, the evening walk). A repeat on a NAMED weekday is a
  //      commitment, not a habit, so "practice every Tuesday at 5" is caught
  //      by the dated-event branch above and stays the event it is.
  //
  // A reminder needs a time (ReminderInfo.time is not optional), so a line
  // without one never lands here however it is worded. It also sits BELOW
  // the dated read on purpose: a reminder has no date, only a time and the
  // days it runs, so "remind me tomorrow at 9" must stay a dated thing
  // rather than become a ping that repeats every morning forever.
  const remindable = !repeat?.odd && (!!remindMe || (!!rule && (rule.recurrence === "daily" || rule.recurrence === "weekdays")));
  // "Remind me every Monday to call mom" rings too, at his morning; it was a task, which does not ring (26 December 2026).
  if ((time && remindable) || (!money && rule && (remindMe || rule.daily))) {
    // No repeat said is once, the next time that comes round: "remind me to call the bank at 3:45" rang every day for good (22 December 2026).
    // Every day is only when he says every day.
    return {
      kind: "task",
      title: titleCase(words),
      ...reminders(time, date),
      ...taskExtra,
      ...clocks(!!repeat),
      confident: true,
      raw: orig,
      ...who,
    };
  }

  // A LINE WITH AN AMOUNT READS AS A BILL, AND A BILL IS MONEY'S (Money
  // ledger, hard rule 1). This only READS it: the candidate keeps kind "task"
  // because the parse has no other word for it, and applyCapture files any
  // task-kind result that carries `bill` in the ledger, never as a task (and
  // TasksService.createTask would refuse it if anything tried). An amount he
  // wrote is the one switch: no amount, no bill (and see billed, above, for the
  // lines with one that are something to do). The date is only the day he
  // named, and the repeat rides along only when he wrote one ("$1,200 rent on
  // the 1st" is not a claim that rent is monthly, however obvious that is;
  // "every month" is).
  if (money) {
    const rate = rule ? null : rateOf(t.slice(lower.indexOf(money.text) + money.text.length));
    return {
      kind: "task",
      // "Pay the electric bill $95 Friday" is his electric bill: what he is to do about it is not what it is called.
      title: titleCase(stripDateWords(rate ? t.replace(rate.text, " ") : t, spans).replace(/\s+(?:is|are|was|were|costs?)$/i, "").replace(/^(?:pay(?:ing)?\s+(?:for\s+)?)?(?:(?:the|my|our|an?)\s+)?(?=[a-z])/i, "")),
      bill: { amount: money.amount },
      ...(date ? { date } : {}),
      ...(rule ? { recurrence: rule.recurrence, ...(rule.interval ? { interval: rule.interval } : {}) } : rate ? { recurrence: rate.recurrence!, ...(rate.interval ? { interval: rate.interval } : {}) } : {}),
      // A bill comes round every week, or every one, two, three, six or twelve months. One that comes any other way is not filed as if it did.
      confident: !repeat?.odd && !(rule?.interval && !(rule.recurrence === "monthly" && [2, 3, 6, 12].includes(rule.interval))),
      raw: orig,
      ...who,
    };
  }

  // PLUMB-F-05 (2026-09-05): a clock time with no day used to fall through to
  // the task branch, which has nowhere to put a time, so "call Marcus 10am"
  // became a task called "Call Marcus" and the 10am was gone. A thing with a
  // clock time is an appointment; with no day named, it is today's, which is
  // what the AI-less fallback in ai/capture.ts has always assumed. It sits
  // below the fact read so "I don't do anything before 7am" is still a fact.
  if (time && !repeat?.odd && !FREE.test(t)) {
    return { kind: "event", title: titleCase(eventTitle(words)), date: nextTime(time), start: time, ...eventExtra(time, nextTime(time)), ...clocks(false), confident: settled, raw: orig, ...who, inferred: [...who.inferred, "date"] };
  }
  // Long prose, URLs, confirmation codes: kept verbatim as a note (below).
  const prose = t.length > 160 || /https?:\/\//.test(t) || t.split(/[.!?]\s/).length > 2;
  // A date without a time on a to-do-looking line: a task due that day.
  // Phase 0.5: the follow up opener never claims prose (a pasted message is
  // copied text, kept verbatim), a question (the model may know better), or
  // someone else's doing (followUpOpener above).
  // A thing to do "this weekend", said on the Saturday, has until the end of it. Due today, it would be late by Sunday morning.
  const doBy = date && !rule && dayHit?.through && date === dayHit.iso && date <= today ? dayHit.through : date;
  if (!counts && !repeat?.odd && (sureOpener(t) || (sum && !repeat && WITH_MONEY.test(t)) || (ctx.followUp && !prose && !/\?\s*$/.test(t) && followUpOpener(t, spans)))) {
    return { kind: "task", title: titleCase(words), ...(doBy ? { date: doBy } : {}), ...(rule ? { recurrence: rule.recurrence } : {}), ...taskExtra, confident: true, raw: orig, ...who };
  }
  // A REPEAT WITH NO CLOCK ("water the plants every week"): the repeat is the
  // whole signal, and a repeating thing is a task the app already knows how
  // to roll forward. Confident, because he wrote the word "every".
  // A task repeats every week and no way every other one, and "trash every other Tuesday" was saved as every Tuesday. What people go to or get on
  // that day is on the calendar, which can hold it; a thing to do is a reminder every fourteen days.
  if (counts) {
    // "The kids are with me every other weekend" is those two whole days, both of them.
    const wholeDay = /\bweekends?\b/.test(rule!.text) || /\b(?:pay ?day|visit|visitation|weekend|day off|days off)\b/i.test(words);
    if (date && !sureOpener(t) && (EVENT_WORD.test(words.toLowerCase()) || wholeDay)) return { kind: "event", title: titleCase(eventTitle(words)), date, start: "00:00", allDay: true, ...(wholeDay ? {} : { noHour: true as const }), ...series(date), ...(area ? { category: area.id } : {}), confident: true, raw: orig, ...who };
    return { kind: "task", title: titleCase(words), ...reminders(rule?.daily ? null : partOfDayTime(rule!.text, ctx.morning)?.hhmm ?? null, date), ...taskExtra, confident: true, raw: orig, ...who };
  }
  // "Work out three times a week": which days is his to say, and it is never made into something it is not.
  if (repeat?.odd) return { kind: "task", title: titleCase(stripDateWords(words, [repeat.text])), ...taskExtra, often: repeat.text, confident: false, raw: orig, ...who };
  if (repeat) {
    return { kind: "task", title: titleCase(words), ...(date ? { date } : {}), recurrence: repeat.recurrence, ...(date && EVENT_WORD.test(words.toLowerCase()) ? { noHour: true as const } : {}), ...taskExtra, confident: true, raw: orig, ...who };
  }
  // A date, no time, not imperative: an all-day-ish event is a guess; a task
  // due that day is the safe, reversible read.
  if (date) {
    return { kind: "task", title: titleCase(words), date: doBy!, ...taskExtra, confident: false, raw: orig, ...who };
  }
  // Long prose, URLs, confirmation codes: keep it, verbatim, as a note.
  if (prose) {
    return { kind: "note", title: titleCase(orig.split(/\s+/).slice(0, 6).join(" ")), body: orig, confident: true, raw: orig, inferred: [] };
  }
  // Short, no signal: a task is the cheapest honest read, but the AI
  // fallback may know better.
  return { kind: "task", title: titleCase(words), ...taskExtra, confident: false, raw: orig, ...who };
}

// Remove the date/time words from a created TITLE only (the receipt shows the
// resolved date instead, so "dinner thursday 7pm" does not become a title
// that repeats what the date field already says). Copied text in note bodies
// is never touched by this.
// PLUMB-F-05 (2026-09-05): this used to re-run its own looser copies of the
// date patterns over the whole line, so it deleted words the resolver had
// already refused ("separate 2 accounts" lost "sep 2" and became "Accounts").
// It now removes ONLY the spans the resolver actually matched, together with
// the preposition leading into them, and nothing else.
export function stripDateWords(t: string, spans: string[]): string {
  let out = t;
  // Longest first: "every monday" goes whole, not "monday" out of the middle of it.
  for (const span of [...spans].sort((a, b) => b.length - a.length)) {
    const esc = span.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // The word that led to the day goes with it: "send the invoice by Friday" was left as "Send the Invoice By".
    out = out.replace(new RegExp(`(?:\\b(?:starting|beginning|effective|as of)\\s+)?(?:\\b(?:at|on|from|by|before|until|till|due|due on|due by|for|this|next)\\s+)?${esc}\\.?`, "i"), " ");
  }
  const cut = out !== t;
  out = out
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .trim()
    .replace(/[,.\s]+$/, "")
    .replace(/^\s*(at|on)\s+/i, "");
  // The dash, the bar or the dot a flyer puts between a name, a day and a clock goes with them.
  if (cut) out = out.replace(/\s*[|\u00B7\u2022@\u2013-\u2015-]\s*(?=[|\u00B7\u2022@\u2013-\u2015-]|$)/g, "").replace(/^[|\u00B7\u2022@\u2013-\u2015-]\s+/, "").trim() || out;
  // And one left hanging at the end by a day and a time taken out together ("... on the calendar for").
  if (cut) out = out.replace(/\s+(?:at|on|by|before|until|till|due|for|(?:(?:that|which|who)\s+)?(?:is|are)(?:\s+due)?)$/i, "").trim() || out;
  if (!out) out = t.trim();
  return out;
}

export interface ParseOutcome {
  entities: ParsedEntity[];
  // True when every entity is confident: no AI call needed at all.
  confident: boolean;
}

/** "Practice Monday, Wednesday and Friday at 5" is three practices: the same record on each day he named. */
export function eachDay(e: ParsedEntity): ParsedEntity[] {
  if (!e.alsoOn?.length && !e.also?.length) return [e];
  const { alsoOn, also, ...first } = e;
  return [first, ...(also ?? []).map((x) => ({ ...first, ...x }))].flatMap((x) => [x, ...(alsoOn ?? []).map((date) => ({ ...x, date }))]);
}

/** A structured list supplies the intent even for short labels without a verb.
 * Its headings are context. Explicit dates and tags on an item take priority. */
/** Said to the app about something that is there already: "move dinner with Marco to 8pm", "cancel Friday". */
const ABOUT_HIS = /^(?:please\s+)?(?:move|reschedule|push|bump|shift|cancel|delete|remove|erase|undo|rename|change|mark|complete|unmark|clear|skip|reopen|restore|show|find|look\s+up|search)\b/i;
export function parseList(text: string, today: string, ctx: CaptureContext = {}): { entities: ParsedEntity[]; day?: string; /** It says it is a list: a heading, or a mark on its lines. */ structured?: boolean; /** Every line of it is a thing or a job. */ things?: boolean; /** Every line of it is a job, and none of them an order about something he has. */ jobs?: boolean } | null {
  if (!/[\r\n\v\f\u0085\u2028\u2029]/.test(text.trim())) return null;
  const note = (raw: string, body: string): ParsedEntity => ({ kind: "note", title: titleCase(headline(body, 6)), raw: raw.trim(), body, confident: true, inferred: [] });
  const body = noteBody(text);
  if (body) return { entities: [note(text, body)] };
  // Several lines about one thing are that thing, and what people wrote to each other is no list (block.ts).
  const block = readBlock(text, { today, line: (l) => classifyLine(l, today, ctx), action: sureTask });
  if (block) return block === "talk" ? null : { entities: block, structured: true, things: true, jobs: true };
  const rows = listRows(text, today, ctx, sureTask);
  if (!rows) return null;
  // WHAT HE SPENT, a line each: the heading says so, or every line is a name and a sum and one of them can be nothing but money ("gas 40, lunch 12, cones 45").
  const sums = rows.map((r) => sumRow(r.words)), money = rows.length > 0 && sums.every(Boolean) && (rows.every((r) => r.spent) || rows.some((r) => { const e = classifyLine(r.words, today, ctx); return !!e.expense && e.confident; }));
  const entities = rows.flatMap(({ words, day, heading: over, category, projectId, remind, details }, i) => {
    const asked = noteBody(words), heading = [over, ...(details ?? [])].filter(Boolean).join("\n") || undefined;
    // Under "Reminders:" each line is one, unless it says what else it is.
    const line = money ? sums[i]! : remind && !asked && !/^(?:remind|event|task|note|decision)\b/i.test(words) ? `remind me to ${words}` : words;
    const e = asked ? note(words, asked) : classifyLine(line, today, { ...ctx, day: day ?? ctx.day });
    if (e.kind === "note" && !asked && !NOTE_LEAD.test(words)) {
      // A URL or a long action in a checklist is still an action.
      return [{ kind: "task" as const, title: titleCase(words), raw: words, confident: true, inferred: [], date: day ?? ctx.day, heading, category, projectId }];
    }
    if (e.kind === "task" && !e.bill && !e.expense) {
      if (!e.often && !e.dayClash) e.confident = true;
      if (projectId && (!e.category || e.category === category)) e.projectId = projectId;
      if (heading) e.heading = heading;
    }
    if (category && !e.category && !e.bill && !e.expense) e.category = category;
    return eachDay(e);
  });
  return { entities, day: rows.at(-1)?.day, structured: !!rows.structured, things: money || (allThings(rows, sureTask) && !sums.every(Boolean)), jobs: money || rows.every((r) => sureTask(r.words) && !ABOUT_HIS.test(r.words)) };
}

// The whole paste. Multi-entity ONLY on the unambiguous split: two or more
// non-empty lines, each read on its own. Anything single-line is one entity.
// A paste of many long lines that all read as notes collapses to ONE note
// holding the paste verbatim (splitting an article into 14 notes helps nobody).
export function parsePaste(text: string, today: string, ctx: CaptureContext = {}): ParseOutcome {
  const list = parseList(text, today, ctx);
  if (list) return { entities: list.entities, confident: list.entities.every((e) => e.confident) };
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { entities: [], confident: true };
  // What people wrote to each other is not read a line at a time: "Me: sure" is no task of his. Whoever can read it says what is in it.
  if (wroteToHim(text) || readBlock(text, { today, line: (l) => classifyLine(l, today, ctx), action: sureTask }) === "talk") return { entities: [{ kind: "note", title: titleCase(headline(text.trim(), 6)), body: text.trim(), confident: false, raw: text.trim(), inferred: [] }], confident: false };
  if (lines.length === 1) {
    // ONE SENTENCE, SEVERAL THINGS (Dave, 26 December 2026: "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson
    // with Ryan Lem from 12:30 to 1:30"). Split only when every part of it is sure on its own; otherwise it is read whole, as it always was.
    const parts = readParts(lines[0]!, today, ctx, classifyLine);
    if (parts && parts.every((p) => p.confident)) return { entities: parts.flatMap(eachDay), confident: true };
    const one = classifyLine(lines[0]!, today, ctx);
    return { entities: eachDay(one), confident: one.confident };
  }
  const parsed = lines.map((l) => classifyLine(l, today, ctx)).flatMap(eachDay);
  const noteish = parsed.filter((p) => p.kind === "note").length;
  if (noteish > parsed.length / 2) {
    // Mostly prose: one note, paste kept verbatim.
    return {
      entities: [{ kind: "note", title: titleCase(lines[0]!.split(/\s+/).slice(0, 6).join(" ")), body: text.trim(), confident: true, raw: text.trim(), inferred: [] }],
      confident: true,
    };
  }
  return { entities: parsed, confident: parsed.every((p) => p.confident) };
}
