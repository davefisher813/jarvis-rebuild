// A CHANGE TO SOMETHING HE ALREADY HAS, IN HIS WORDS (Dave, 26 December 2026: "add, change, finish, delete by his word ... all saving at
// once"). Finished, not finished, a new day, a new name, how much it matters, words added to it, when a reminder rings, where and how long an
// event is. Asked for ("mark the report done", "rename X to Y") or told as news ("I called the plumber", "the plumber thing is done").
//
// This says what is asked and of what, in his words (`query`). Which record that is comes after, from the records (oneThing.ts), and a line
// told as news (`stated`) that fits none of his was never about a change at all and is read as what it is.
//
// Moving and cancelling events is eventChange.ts. Pure.
import { normalizeSpoken } from "../paste/spoken";
import { matchRepeat, onlyWhen, readWhen } from "../paste/when";
import { readAgain } from "./again";
import { tidyAsk } from "./eventChange";

export type Which = "task" | "event" | "note" | "reminder" | "project" | "goal";
export type Edit =
  | { act: "done" } | { act: "reopen" } | { act: "delete" }
  /** The words of a day; null takes the day off. */
  | { act: "due"; when: string | null }
  | { act: "rename"; to: string }
  | { act: "priority"; to: "high" | "low" | null }
  /** Words to add to its notes, or to a note itself. `list`: "add eggs to my grocery list", a list to start when there is none. */
  | { act: "note"; add: string; list?: string }
  | { act: "remind"; when: string } | { act: "snooze"; when: string } | { act: "pause"; on: boolean }
  | { act: "area"; to: string }
  | { act: "place"; to: string }
  /** A project put down for now, or picked up again. */
  | { act: "hold"; on: boolean }
  | { act: "pin"; on: boolean }
  /** One line of a list, checked off or back on. */
  | { act: "tick"; line: string; done: boolean }
  /** How long an event runs ("2 hours"), or when it ends ("until 7"). */
  | { act: "length"; when: string }
  /** Told this many minutes before an event. */
  | { act: "alert"; mins: number }
  /** How often it comes back from now on, in his words; null: not any more. `already`: only for one that comes back now. `ask`: his words leave
   *  it open, which days or at what other times. `days`: these besides the ones it has, or not these (again.ts). */
  | { act: "repeat"; how: string | null; already?: true; ask?: "often" | "times"; days?: "plus" | "less" }
  /** The last day it runs, and one day of it left out, in his words. */
  | { act: "until"; when: string } | { act: "skip"; when: string };
export type RecordEdit = Edit & {
  query: string;
  of?: Which;
  /** Told as news: with nothing of his that fits, it was never about a change. */
  stated?: true;
  /** "Finish the report": also how a new thing to do is said, so only its own name ticks one off. */
  todo?: true;
  /** Every task of a day or a sort, not one by its name. */
  bulk?: "today" | "late" | "tomorrow" | "all" | "rest";
};

/** What he did, and the word his list has it under. */
const DID: Record<string, string> = {
  called: "call", bought: "buy", paid: "pay", emailed: "email", texted: "text", messaged: "message", sent: "send", "picked up": "pick up", "dropped off": "drop off", cleaned: "clean", fixed: "fix",
  ordered: "order", renewed: "renew", booked: "book", returned: "return", signed: "sign", submitted: "submit", mailed: "mail", washed: "wash", wrote: "write", read: "read", watered: "water", "took out": "take out",
  took: "take", scheduled: "schedule", cancelled: "cancel", canceled: "cancel", reviewed: "review", checked: "check", walked: "walk", fed: "feed", filed: "file", printed: "print", "set up": "set up", packed: "pack",
  "followed up": "follow up", "signed up": "sign up", answered: "answer", "replied to": "reply to", made: "make", got: "get", "talked to": "talk to", finished: "finish", completed: "complete", "filled out": "fill out",
  "turned in": "turn in", "cleaned up": "clean up", mowed: "mow", folded: "fold", unpacked: "unpack", charged: "charge", backed: "back", updated: "update", posted: "post", shipped: "ship", "put away": "put away",
  grabbed: "grab", deposited: "deposit", forwarded: "forward", transferred: "transfer", replaced: "replace", installed: "install", repaired: "repair", vacuumed: "vacuum", trimmed: "trim", painted: "paint", brought: "bring",
  invited: "invite", confirmed: "confirm", visited: "visit", "met with": "meet with", wrapped: "wrap", organized: "organize", uploaded: "upload", scanned: "scan", copied: "copy", registered: "register", "applied for": "apply for",
  "looked into": "look into", researched: "research", thanked: "thank", "spoke to": "talk to", "spoke with": "talk to",
};
const DID_WORD = Object.keys(DID).sort((a, b) => b.length - a.length).join("|").replace(/ /g, "\\s+");
/** The same things not yet done: "I didn't CALL the plumber". */
const DO_WORD = [...new Set(Object.values(DID))].sort((a, b) => b.length - a.length).join("|").replace(/ /g, "\\s+");
const HAVE = "(?:(?:i|we)(?:['\\u2019]ve|\\s+have)?\\s+)?(?:(?:just|already|finally|actually|also)\\s+)*";
const LIST = "(?:my\\s+|the\\s+)?(?:(?:to-?do|task|tasks|todo|reminders?)\\s+)?list";
const DONE = "(?:all\\s+)?(?:done|finished|completed?|taken care of|handled|sorted|crossed off|checked off)";
const IT = "(?:it|that|this|them|those|these|both|all of (?:it|them|those))";
const RANK: Record<string, "high" | "low" | null> = { high: "high", top: "high", highest: "high", urgent: "high", important: "high", critical: "high", low: "low", lowest: "low", normal: null, no: null, regular: null, medium: null };
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, "forty-five": 45 };

/** His list of things to do, which is the app's own and not a note. */
const OWN_LIST = /^(?:(?:my|the|our)\s+)?(?:(?:to-?do|task|tasks|waiting|reminders?)\s+)?list$/i;
const strip = (s: string) => s.trim().replace(/^["“]|["”]$/g, "").trim();
/** "The plumber task" is the plumber; "my vitamins reminder" is the vitamins, and a reminder. */
function named(q: string): { query: string; of?: Which } {
  const t = strip(q).replace(/^(?:my|the|our|that|this)\s+(?=\S)/i, "");
  const m = /^(?:(task|to-?do|event|note|reminder|project|goal)\s+(?:(?:called|named|about|for|to|of)\s+)?(.+)|(.+?)\s+(task|to-?do|event|note|reminder|project|goal))$/i.exec(t);
  if (!m) return { query: strip(q) };
  const kind = (m[1] ?? m[4])!.toLowerCase().replace(/to-?do/, "task") as Which, query = (m[2] ?? m[3])!.trim();
  // "The first task", "that task": the words are which one, and stay whole for pointing.ts.
  return /^(?:first|second|third|fourth|fifth|last|next|other|same|\d+)$/i.test(query) ? { query: strip(q), of: kind } : { query, of: kind };
}
const isWhen = (s: string) => onlyWhen(normalizeSpoken(s).toLowerCase(), "2026-01-05") || /^(?:the\s+)?(?:next|following)\s+(?:day|week)$/i.test(s.trim());
/** A day or a clock stands anywhere in it: "at the park tomorrow at 5". */
const readsWhen = (s: string) => { const w = readWhen(normalizeSpoken(s).toLowerCase(), "2026-01-05"); return !!(w.time || w.day); };
/** "An hour before", in minutes. */
function minutes(s: string): number | null {
  const t = s.toLowerCase().trim();
  if (/^half an? hour$/.test(t)) return 30;
  const m = /^(\d{1,3}|[a-z]+(?:[- ]five)?)\s*(minutes?|mins?|hours?|hrs?|days?)(\s+and\s+a\s+half)?$/.exec(t), n = m ? Number(m[1]) || NUM[m[1]!] : undefined;
  if (!m || !n) return null;
  const unit = /^h/.test(m[2]!) ? 60 : /^d/.test(m[2]!) ? 1440 : 1;
  return n * unit + (m[3] ? unit / 2 : 0);
}

type Built = Edit & { query: string } & Partial<Pick<RecordEdit, "of" | "stated" | "todo" | "bulk">>;
type Rule = [RegExp, (m: RegExpExecArray) => Built | null];
/** What he says of reminders he was just shown. "It" by itself, so "turn it off" about the oven is asked about and changes nothing. */
const SHOWN = "(?:it|that|them|those|these|both|all|all of (?:them|those|these)|them all)(?: (?:one|ones|reminders?))?|the (?:first|second|third|fourth|fifth|last)(?: (?:one|two|three|reminders?))?";
const said = { stated: true as const };

/** A place as his calendar keeps it: "the church from now on" is Church. "From now on" says which of them, and never where; "the field house this week" is Field House. */
export const placeName = (said: string): string =>
  said.trim().replace(/\s*,?\s+(?:from\s+(?:now|here|then)\s+on(?:ward)?s?|going\s+forward|permanently|for\s+good|for\s+now|now|instead|this\s+(?:week|weekend|time|once)|just\s+(?:this\s+(?:week|time|once)|for\s+(?:now|this\s+week))|today|tonight)$/i, "").replace(/^the\s+(?=\S)/, "");

// ---- WHAT RINGS, TURNED OFF AND ON (27 December 2026) ----
// "Turn the reminder off for call mom", "take the alert off practice", "no reminder on that", "don't remind me about dinner with Marco". The thing stays as it is
// and nothing rings for it. Each of these was kept as a chore with those words for a name, and "remove the reminder from practice" was read as deleting practice.
const RINGS = "(?:reminders?|alerts?|notifications?)", ONE = "(?:(?:the|my|that|this|its)\\s+)*(?:reminder|alert|notification)", ANY = `(?:(?:the|my|that|this|its|all|any|those|these)\\s+)*${RINGS}`, FOR_IT = "(?:for|on|about|to|of|from)\\s+(.+?)";
/** What people start on before they say it. */
const FIRST = "(?:(?:actually|ok|okay|no|nah|wait|and|so|also|please|just|oh|yeah|yes)[,\\s]+)*", NOT_ME = "(?:don['\\u2019]?t|do\\s+not|no\\s+need\\s+to|you\\s+don['\\u2019]?t\\s+(?:have|need)\\s+to|(?:you\\s+can\\s+)?(?:stop|quit))\\s+(?:remind|alert|ping|notify|warn|bugg?|buzz)(?:ing)?\\s+me";
const bells = (body: string) => new RegExp(`^${FIRST}${body}$`, "i");
/** With nothing it is for, it is the one just said or shown. */
const bell = (of: string | undefined, on: boolean, stated = false): Built => ({ act: "pause", on, query: of?.trim() || "it", of: "reminder", ...(stated ? said : {}) });
const BELLS: Rule[] = [
  [bells(`(?:turn|switch|shut)\\s+${ONE}\\s+(?:back\\s+)?(on|off)(?:\\s+again)?`), (m) => bell(undefined, /on/i.test(m[1]!))],
  [bells(`(?:turn|switch|shut)\\s+(?:back\\s+)?(on|off)\\s+${ONE}`), (m) => bell(undefined, /on/i.test(m[1]!))],
  [bells(`(?:turn|switch|shut)\\s+${ANY}\\s+(?:back\\s+)?(on|off)\\s+(?:again\\s+)?${FOR_IT}`), (m) => bell(m[2], /on/i.test(m[1]!))],
  [bells(`(?:turn|switch|shut)\\s+(?:back\\s+)?(on|off)\\s+${ANY}\\s+${FOR_IT}`), (m) => bell(m[2], /on/i.test(m[1]!))],
  [bells(`(?:turn|switch)\\s+${ANY}\\s+${FOR_IT}\\s+(?:back\\s+)?(on|off)(?:\\s+again)?`), (m) => bell(m[1], /on/i.test(m[2]!))],
  [bells(`(?:take|get)\\s+${ANY}\\s+off(?:\\s+(?:of\\s+)?(.+))?`), (m) => bell(m[1], false)],
  // "Delete the reminder" is the whole of it gone, and "remove the reminder from call mom" leaves Call Mom.
  [bells(`(?:remove|clear|lose|kill|drop|delete|strip)\\s+${ANY}\\s+(?:off|from)\\s+(?:of\\s+)?(?!(?:my|the)\\s+(?:list|calendar|schedule|phone|app)$)(.+)`), (m) => bell(m[1], false)],
  [bells(`(?:mute|silence|pause|stop|disable|kill|quiet)\\s+(?:${ANY}\\s+${FOR_IT}|${ONE})`), (m) => bell(m[1], false)],
  [bells(`(?:un-?mute|un-?pause|resume|enable|restart)\\s+(?:${ANY}\\s+${FOR_IT}|${ONE})`), (m) => bell(m[1], true)],
  [bells(`(?:(?:with\\s+)?no|without(?:\\s+an?|\\s+any)?|(?:i|we)\\s+(?:(?:really|still)\\s+)?(?:don['\\u2019]?t|do\\s+not|no\\s+longer)\\s+(?:need|want)(?:\\s+(?:to\\s+(?:have|get|hear)|any|an?|the))*)\\s+(?:more\\s+)?${RINGS}(?:\\s+(?:needed|necessary|required))?(?:\\s+${FOR_IT})?`), (m) => bell(m[1], false, true)],
  [bells(`${NOT_ME}\\s+(?:to|about|for)\\s+(.+?)(?:\\s+any\\s?more)?`), (m) => bell(m[1], false)],
  // Only a word for what was just done. Said to anything else it is a way of talking (oneThing.ts asks which).
  [bells(NOT_ME), () => bell(undefined, false, true)],
  [/^(?:mute|silence|shush|hush)\s+(.+)$/i, (m) => bell(m[1], false, true)],
];
/** What rings for something, turned off or on, or null. */
export function readBell(raw: string): RecordEdit | null {
  if (raw.length > 240 || /\n/.test(raw.trim()) || /\?\s*$/.test(raw)) return null;
  const t = tidyAsk(raw);
  for (const [re, build] of BELLS) { const m = re.exec(t), e = m && build(m); if (e) return about(e); }
  return null;
}
const RULES: Rule[] = [
  // ---- a line of a list, a note at the top ----
  [/^(?:cross|check|tick|take|mark)\s+(?:off\s+)?(.+?)\s+(?:off|from|on)\s+(?:of\s+)?(?:my\s+|the\s+|our\s+)?((?:[a-z][\w'\u2019-]*\s+){1,4}list)$/i, (m) => (OWN_LIST.test(m[2]!) ? null : { act: "tick", line: m[1]!.replace(/^(?:the|my)\s+/i, ""), done: true, query: m[2]!, of: "note" })],
  [/^(un-?)?pin\s+(.+)$/i, (m) => ({ act: "pin", on: !m[1], query: m[2]!, of: "note" })],
  // ---- a project down for now, and picked up again ----
  [/^(?:put|place)\s+(.+?)\s+on\s+(?:hold|pause|ice|the back ?burner)$/i, (m) => ({ act: "hold", on: true, query: m[1]! })],
  [/^(?:hold|pause|shelve)\s+(?:the\s+|my\s+)?(.+?\s+project|project\s+.+)$/i, (m) => ({ act: "hold", on: true, query: m[1]!, of: "project" })],
  [/^(?:resume|restart|un-?pause|pick (?:back )?up|re-?activate)\s+(?:the\s+|my\s+)?(.+?\s+project|project\s+.+)(?:\s+again)?$/i, (m) => ({ act: "hold", on: false, query: m[1]!, of: "project" })],
  [/^(?:take)\s+(.+?)\s+off\s+(?:of\s+)?hold$/i, (m) => ({ act: "hold", on: false, query: m[1]! })],
  [/^(.+?)(?:\s+(?:is|are)|['\u2019]s)\s+(?:now\s+)?on\s+(?:hold|pause|ice)$/i, (m) => ({ act: "hold", on: true, query: m[1]!, ...said })],
  // ---- a goal reached ----
  [/^(?:i|we)\s+(?:just\s+|finally\s+)?(?:hit|reached|achieved|met|crushed)\s+(?:my\s+|our\s+|the\s+)?(.+?)(?:\s+goal)$/i, (m) => ({ act: "done", query: m[1]!, of: "goal", ...said })],
  // ---- a day it has to be done by ----
  // "Get the monthly report done by Friday": said of something on his list already, that is its day. Said of nothing he has, it is a thing to do.
  [/^get\s+(?:the\s+|my\s+|our\s+)?(.+?)\s+(?:done|finished|completed)\s+(?:by\s+|before\s+)?((?:this\s+|next\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)|(?:the\s+)?\d{1,2}(?:st|nd|rd|th)|[A-Za-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}\/\d{1,2})$/i, (m) => ({ act: "due", query: m[1]!, when: m[2]!, of: "task", ...said })],
  // ---- not finished after all ----
  [/^(?:un-?check|un-?tick|re-?open|un-?complete|un-?mark|bring back)\s+(.+)$/i, (m) => ({ act: "reopen", query: m[1]! })],
  [/^(?:mark|set)\s+(.+?)\s+(?:as\s+|to\s+)?(?:not\s+(?:done|finished|complete)|undone|incomplete|unfinished|open)$/i, (m) => ({ act: "reopen", query: m[1]! })],
  [new RegExp(`^(.+?)(?:\\s+(?:is|are|was)\\s*(?:not|n['\\u2019]t)|\\s+(?:is|are|was)n['\\u2019]?t)\\s+(?:actually\\s+)?${DONE}(?:\\s+(?:yet|after all))?$`, "i"), (m) => ({ act: "reopen", query: m[1]!, ...said })],
  [new RegExp(`^(?:i|we)\\s+(?:did\\s*n['\\u2019]?t|did not|have\\s*n['\\u2019]?t|have not|never)\\s+(?:actually\\s+|really\\s+)?(?:finish(?:ed)?|do|did|done|get to|gotten to|got to|complete[d]?)\\s+(.+?)(?:\\s+(?:yet|after all|though))?$`, "i"), (m) => ({ act: "reopen", query: m[1]!, ...said })],

  // "I never bought the milk", "wait, I didn't call the plumber", "I still haven't ordered the jerseys" (2 January 2027): with the same words that tick it off.
  [new RegExp(`^${FIRST}(?:turns\\s+out\\s+)?(?:i|we)\\s+(?:still\\s+)?(?:have\\s*n['\\u2019]?t|have\\s+not|had\\s*n['\\u2019]?t|never|did\\s*n['\\u2019]?t|did\\s+not)\\s+(?:(?:actually|really|even|ever|quite|yet)\\s+)*(${DID_WORD}|${DO_WORD})\\s+(.+?)(?:\\s+(?:yet|after all|though|actually|today))*$`, "i"),
    (m) => { const v = m[1]!.toLowerCase().replace(/\s+/g, " "); return /^(?:mean|mention|say|said|ask|know)$/.test(v) ? null : { act: "reopen", query: `${DID[v] ?? v} ${m[2]!}`, ...said }; }],

  // ---- finished ----
  [/^(?:mark|check|tick|cross|set)\s+(.+?)\s+(?:as\s+|to\s+)?(?:done|complete|completed|finished|off)(?:\s+(?:my|the)\s+list)?$/i, (m) => ({ act: "done", query: m[1]! })],
  [/^(?:mark(?:\s+as)?\s+(?:done|complete|finished)|(?:check|tick|cross)\s+off|done\s*:|done\s+with)\s+(.+?)(?:\s+(?:off\s+)?(?:from\s+)?(?:my|the)\s+list)?$/i, (m) => ({ act: "done", query: m[1]! })],
  // "Complete the plumber task" names it as one, and says it is done. "Finish the report" may be the thing to do itself.
  [/^(?:finish|complete)\s+(.+)$/i, (m) => ({ act: "done", query: m[1]!, ...(/\btask$/i.test(m[1]!) ? {} : { todo: true as const }) })],
  [new RegExp(`^(.+?)(?:\\s+(?:is|are|has been|have been)|['\\u2019]s)\\s+(?:now\\s+|already\\s+|finally\\s+)?${DONE}(?:\\s+(?:now|already))?$`, "i"), (m) => (/^(?:i|we|he|she|they|what|who|how|when|if)$/i.test(m[1]!) ? null : { act: "done", query: m[1]!, ...said })],
  [/^(?:i['\u2019]?m|i am|we['\u2019]?re|we are|all)\s+(?:all\s+)?(?:done|finished|through)\s+with\s+(.+)$/i, (m) => ({ act: "done", query: m[1]!, ...said })],
  [new RegExp(`^${HAVE}(?:did|done|finished(?:\\s+up)?|completed|took care of|taken care of|handled|knocked out|wrapped up|got through)\\s+(.+)$`, "i"), (m) => ({ act: "done", query: m[1]!, ...said })],
  [new RegExp(`^${HAVE}got\\s+(.+?)\\s+(?:done|finished|taken care of)$`, "i"), (m) => ({ act: "done", query: m[1]!, ...said })],
  [/^(?:all\s+)?(?:done|did it|finished|got it done|crossed it off|check it off)$/i, () => ({ act: "done", query: "it", ...said })],
  // "I called the plumber", "just bought milk", "took my vitamins".
  [new RegExp(`^${HAVE}(${DID_WORD})\\s+(.+)$`, "i"), (m) => { const did = m[1]!.toLowerCase().replace(/\s+/g, " "); return /\d/.test(m[2]!) && /^(?:paid|got|made)$/.test(did) ? null : { act: "done", query: `${DID[did]} ${m[2]!}`, ...said }; }],

  // ---- off the list ----
  [new RegExp(`^(?:take|get|drop|remove|pull)\\s+(.+?)\\s+(?:off|from|out)\\s+(?:of\\s+)?(?:${LIST}|(?:my\\s+|the\\s+)?(?:tasks?|to-?dos?|inbox))$`, "i"), (m) => ({ act: "delete", query: m[1]!, of: "task" })],
  // "Get rid of the old couch" is a chore, and "get rid of call the plumber" is a task of his: only one he surely has is meant.
  [/^(?:get\s+rid\s+of|scrap|scratch|ditch)\s+(?:the\s+|my\s+)?(.+)$/i, (m) => ({ act: "delete", query: m[1]!, of: "task", ...said })],
  [/^(?:i|we)\s+(?:don['\u2019]?t|do not|no longer)\s+(?:need|have|want)\s+to\s+(.+?)(?:\s+any\s?more|\s+after all)?$/i, (m) => ({ act: "delete", query: m[1]!, of: "task", ...said })],
  // "Don't call the plumber", and calling the plumber is on his list: it comes off, on a card. With nothing of the kind there it is a note to himself.
  [/^(?:(?:actually|ok|okay|no|wait)[,\s]+)*(?:don['\u2019]?t|do not)\s+(?:worry about\s+|bother (?:with\s+)?)?(?!forget|let|remember|tell|say|be\b|have\b|know|think|like|want|care|mind|add|save|change|move|touch|do\b)((?:[a-z]+)\s+.+?)(?:\s+(?:any\s?more|after all))?$/i, (m) => (/\b(?:yet|now|until|till|before|today|tomorrow|tonight|later|too|without|again|if|unless|when)\b/i.test(m[1]!) ? null : { act: "delete", query: m[1]!, of: "task", ...said })],
  [/^(?:never\s?mind|forget)\s+(?:about\s+)?(?:the\s+)?(.+?)\s+(task|reminder)$/i, (m) => ({ act: "delete", query: m[1]!, of: m[2]!.toLowerCase() as Which })],

  // ---- a reminder, off and on ----
  [/^(?:stop|quit)\s+reminding\s+me\s+(?:to|about)\s+(.+)$/i, (m) => ({ act: "pause", on: false, query: m[1]!, of: "reminder" })],
  [/^(?:pause|mute|turn off|switch off|stop)\s+(?!(?:the|my|our|all|any|these|those|all\s+(?:the|my|of\s+my))\s+\S+$)(.+?)\s+(reminders?|alerts?)$/i, (m) => ({ act: "pause", on: false, query: m[1]!, of: "reminder" })],
  [/^(?:resume|un-?pause|un-?mute|turn (?:back )?on|switch on|restart|start)\s+(.+?)\s+reminders?(?:\s+(?:again|back on))?$/i, (m) => ({ act: "pause", on: true, query: m[1]!, of: "reminder" })],
  // "Turn it back on", "pause those": the ones just shown.
  [new RegExp(`^(?:turn|switch)\\s+(${SHOWN})\\s+(?:back\\s+)?(on|off)(?:\\s+again)?$`, "i"), (m) => ({ act: "pause", on: /on/i.test(m[2]!), query: m[1]!, of: "reminder" })],
  [new RegExp(`^(?:turn|switch)\\s+(?:back\\s+)?(on|off)\\s+(${SHOWN})(?:\\s+again)?$`, "i"), (m) => ({ act: "pause", on: /on/i.test(m[1]!), query: m[2]!, of: "reminder" })],
  [new RegExp(`^(pause|mute|un-?pause|un-?mute|resume)\\s+(${SHOWN})$`, "i"), (m) => ({ act: "pause", on: /^(?:un|res)/i.test(m[1]!), query: m[2]!, of: "reminder" })],
  [/^(?:snooze|remind me again about)\s+(.+?)\s+(?:for|until|till|to|in)\s+(.+)$/i, (m) => ({ act: "snooze", query: m[1]!, when: m[2]!, of: "reminder" })],
  [/^(?:snooze|remind me again|ask me again|try me again)\s*(?:it|that)?\s*(?:(?:for|until|till|to|in|at)\s+(.+))?$/i, (m) => ({ act: "snooze", query: "it", when: m[1] ?? "half an hour", of: "reminder" })],
  [/^snooze\s+(.+)$/i, (m) => ({ act: "snooze", query: m[1]!, when: "half an hour", of: "reminder" })],

  // ---- told before an event ----
  [/^(?:remind|alert|warn|ping|notify)\s+me\s+(.+?)\s+before\s+(.+)$/i, (m) => { const k = minutes(m[1]!); return k ? { act: "alert", mins: k, query: m[2]!, of: "event" } : null; }],
  [/^(?:remind|alert|warn|ping|notify)\s+me\s+(?:about|of|for)\s+(.+?)\s+((?:\d{1,3}|half an?|an?|[a-z]+)\s*(?:minutes?|mins?|hours?|hrs?|days?))\s+(?:before|ahead|early)(?:\s+(?:it|time|of time))?$/i, (m) => { const k = minutes(m[2]!); return k ? { act: "alert", mins: k, query: m[1]!, of: "event" } : null; }],
  [/^give me\s+(?:a\s+)?(?:heads[- ]?up|warning|reminder)\s+(.+?)\s+before\s+(.+)$/i, (m) => { const k = minutes(m[1]!); return k ? { act: "alert", mins: k, query: m[2]!, of: "event" } : null; }],

  // ---- how much it matters ----
  [/^(?:make|mark|set|flag)\s+(.+?)\s+(?:as\s+|to\s+|to be\s+)?(?:a\s+|my\s+)?(?:(high|highest|top|low|lowest|normal|regular|medium|no)\s+priority|(urgent|important|critical))$/i, (m) => ({ act: "priority", query: m[1]!, to: RANK[(m[2] ?? m[3])!.toLowerCase()]! })],
  // Flag football is a game.
  [/^(?:prioritize|flag(?!\s+(?:football|day)\b)|star)\s+(.+)$/i, (m) => ({ act: "priority", query: m[1]!, to: "high" })],
  [/^(?:un-?flag|un-?star|un-?prioritize)\s+(.+)$/i, (m) => ({ act: "priority", query: m[1]!, to: null })],
  [/^(?:take|remove)\s+the\s+priority\s+(?:off|from)\s+(?:of\s+)?(.+)$/i, (m) => ({ act: "priority", query: m[1]!, to: null })],
  [/^(.+?)(?:\s+(?:is|are)|['\u2019]s)\s+(?:now\s+)?(?:a\s+|my\s+)?(?:(?:number one|#1|(high|top|low))\s+priority|(urgent|important|critical))$/i, (m) => (/^(?:what|which|who|it|that|this)$/i.test(m[1]!) && !/^(?:it|that|this)$/i.test(m[1]!) ? null : { act: "priority", query: m[1]!, to: RANK[(m[2] ?? m[3] ?? "top").toLowerCase()]!, ...said })],

  // ---- the day it is due ----
  [/^(?:take|remove|clear|drop)\s+the\s+(?:due\s+)?(?:date|day|deadline)\s+(?:off|from|on|for)\s+(?:of\s+)?(.+)$/i, (m) => ({ act: "due", query: m[1]!, when: null })],
  [/^(.+?)\s+(?:doesn['\u2019]?t|does not)\s+have\s+a\s+(?:due\s+)?(?:date|deadline)$/i, (m) => ({ act: "due", query: m[1]!, when: null, ...said })],
  [/^(?:make|set)\s+(.+?)\s+(?:to\s+be\s+)?due\s+(?:on\s+|by\s+|for\s+)?(.+)$/i, (m) => (isWhen(m[2]!) ? { act: "due", query: m[1]!, when: m[2]! } : null)],
  [/^set\s+the\s+(?:due\s+)?(?:date|deadline)\s+(?:of|for|on)\s+(.+?)\s+(?:to|for|as)\s+(.+)$/i, (m) => (isWhen(m[2]!) ? { act: "due", query: m[1]!, when: m[2]! } : null)],
  // "The rent is due Friday" is read as "rent due Friday" by now: with one of his by that name it is that one's day, and with none it is a new thing to do.
  [/^(.+?)(?:(?:\s+(?:is|are)|['\u2019]s)\s+(?:now\s+)?|\s+)due\s+(?:on\s+|by\s+)?(.+)$/i, (m) => (isWhen(m[2]!) && !/^(?:what|who|which|how)\b|\d|\bbills?$/i.test(m[1]!) ? { act: "due", query: m[1]!, when: m[2]!, ...said } : null)],

  // ---- where an event is, and how long ----
  [/^(?:set|change|update)\s+the\s+(?:location|place|address|venue)\s+(?:of|for)\s+(.+?)\s+to\s+(.+)$/i, (m) => ({ act: "place", query: m[1]!, to: placeName(m[2]!), of: "event" })],
  [/^(.+?)(?:\s+(?:is|will be|got moved to|moved to)|['\u2019]s)\s+(?:now\s+)?(?:at|in)\s+(?!\d)(.+)$/i, (m) => (isWhen(m[2]!) || /^(?:i|we|he|she|they|it|what|who|where|there)$/i.test(m[1]!) || readsWhen(m[2]!) ? null : { act: "place", query: m[1]!, to: placeName(m[2]!), of: "event", ...said })],
  [/^the\s+(?:location|place|address|venue)\s+(?:of|for)\s+(.+?)\s+is\s+(.+)$/i, (m) => ({ act: "place", query: m[1]!, to: placeName(m[2]!), of: "event", ...said })],
  [/^(?:make|set)\s+(.+?)\s+((?:\d{1,3}(?:\.5)?|half an?|an?|one|two|three|four)\s*(?:minutes?|mins?|hours?|hrs?)(?:\s+and\s+a\s+half)?)(?:\s+long)?$/i, (m) => ({ act: "length", query: m[1]!, when: m[2]!, of: "event" })],
  [/^(?:extend|shorten|stretch|cut)\s+(.+?)\s+(?:to|until|till)\s+(.+)$/i, (m) => ({ act: "length", query: m[1]!, when: /\d\s*(?:h|m)/i.test(m[2]!) && !/[ap]\.?m/i.test(m[2]!) ? m[2]! : `until ${m[2]!}`, of: "event" })],
  [/^extend\s+(.+?)\s+by\s+(.+)$/i, (m) => ({ act: "length", query: m[1]!, when: `+${m[2]!}`, of: "event" })],
  [/^(.+?)\s+(?:goes|runs|lasts|will go|will run|is going)\s+(?:until|till|to)\s+(.+)$/i, (m) => (isWhen(m[2]!) ? { act: "length", query: m[1]!, when: `until ${m[2]!}`, of: "event", ...said } : null)],
  [/^(.+?)\s+(?:ends|finishes|gets out|is over)\s+(?:at\s+)?(.+)$/i, (m) => (isWhen(m[2]!) ? { act: "length", query: m[1]!, when: `until ${m[2]!}`, of: "event", ...said } : null)],
  [/^(.+?)\s+(?:is|lasts|runs|will be|takes)\s+((?:\d{1,3}(?:\.5)?|half an?|an?|one|two|three|four)\s*(?:minutes?|mins?|hours?|hrs?)(?:\s+and\s+a\s+half)?)(?:\s+long)?$/i, (m) => ({ act: "length", query: m[1]!, when: m[2]!, of: "event", ...said })],

  // ---- its name ----
  [/^rename\s+(.+?)\s+(?:to|as)\s+(.+)$/i, (m) => ({ act: "rename", query: m[1]!, to: m[2]! })],
  [/^(?:change|edit|update)\s+the\s+(?:name|title|wording)\s+of\s+(.+?)\s+to\s+(?:say\s+)?(.+)$/i, (m) => ({ act: "rename", query: m[1]!, to: m[2]! })],
  [/^(?:change|edit|update|set)\s+(?:the\s+|my\s+)?(.+?)(?:['\u2019]s)?\s+(?:name|title|wording)\s+to\s+(?:say\s+)?(.+)$/i, (m) => ({ act: "rename", query: m[1]!, to: m[2]! })],
  [/^call\s+(?:the\s+|my\s+)?(.+?\s+(?:task|event|note|project|goal))\s+(.+)$/i, (m) => ({ act: "rename", query: m[1]!, to: m[2]! })],
  [/^(?:change|edit|update|switch)\s+(.+?)\s+to\s+(?:say\s+)?(.+)$/i, (m) => (isWhen(m[2]!) ? null : { act: "rename", query: m[1]!, to: m[2]! })],
  [/^(.+?)\s+should\s+(?:say|read|be called)\s+(.+)$/i, (m) => ({ act: "rename", query: m[1]!, to: m[2]!, ...said })],

  // ---- words added to it ----
  [/^(?:add|put|leave)\s+(?:a\s+)?note\s+(?:to|on|for|in)\s+(.+?)\s*(?::|,|\s+(?:saying|that says|that)\s)\s*(.+)$/i, (m) => ({ act: "note", query: m[1]!, add: m[2]! })],
  [/^add\s+to\s+(.+?)\s*:\s*(.+)$/i, (m) => ({ act: "note", query: m[1]!, add: m[2]! })],
  [/^(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:my\s+|the\s+|our\s+)?((?:[a-z][\w'\u2019-]*\s+){1,4}list)$/i, (m) => (/^(?:to-?do|task|tasks|waiting|reminders?|bucket)\s+list$/i.test(m[2]!) && !/^bucket/i.test(m[2]!) ? null : { act: "note", query: m[2]!, add: m[1]!, list: m[2]!, of: "note" })],
  [/^(?:add|put)\s+(.+?)\s+(?:to|in|on)\s+(?:my\s+|the\s+|our\s+)?(.+?)\s+note$/i, (m) => ({ act: "note", query: m[2]!, add: m[1]!, of: "note" })],

  // ---- the area it belongs to ----
  [/^(?:tag|label|categorize|file)\s+(.+?)\s+(?:as|under|with)\s+(.+)$/i, (m) => ({ act: "area", query: m[1]!, to: /\b(?:area|category)$/i.test(m[2]!.trim()) ? m[2]! : `${m[2]!.trim()} area`, ...said })],
  [/^(?:put|file|tag|move|mark)\s+(.+?)\s+(?:under|in|into|as|to)\s+(.+)$/i, (m) => ({ act: "area", query: m[1]!, to: m[2]!, ...said })],
];

const SWEEP = /^(?:move|push|bump|shift|reschedule|roll|slide)\s+(?:all(?:\s+of)?\s+|every(?:thing)?\s*|the\s+rest(?:\s+of)?\s*)?(?:(?:my|the|today'?s|tomorrow'?s)\s+)*(?:(late|overdue|open|remaining|unfinished)\s+)?(?:tasks?|to-?dos?|stuff|things)?\s*(?:(?:that\s+(?:is|are|was|were)\s+)?(?:due|for|from|on|left)?\s*(today|tomorrow|late|overdue))?\s+(?:over\s+)?(?:to|until|till)\s+(.+)$/i;

const SWEEP_DONE = /^(?:(?:mark|check|tick|cross|set|clear)\s+(?:off\s+)?|(?:i|we)(?:['\u2019]ve|\s+have)?\s+(?:just\s+|already\s+)*(?:finished|completed|did|done|knocked out)\s+)(?:all(?:\s+of)?\s+|every(?:thing)?\s*|the\s+rest(?:\s+of)?\s*)(?:(?:my|the|today'?s)\s+)*(?:(late|overdue|open|remaining)\s+)?(?:tasks?|to-?dos?|stuff|things)?\s*(?:(?:that\s+(?:is|are|was|were)\s+)?(?:due|for|from|on|left)?\s*(today|my list|the list|late|overdue))?\s*(?:as\s+)?(done|complete|completed|finished|off)?$/i;
/** "Push everything today to tomorrow", "move my late tasks to Monday", "mark all my tasks for today done": every one of a sort, never one by name. */
export function sweep(t: string): RecordEdit | null {
  const d = SWEEP_DONE.exec(t);
  if (d) {
    const told = /^(?:i|we)\b/i.test(t), sort = `${d[1] ?? ""} ${d[2] ?? ""} ${/today'?s/i.test(t) ? "today" : ""}`.toLowerCase();
    if (!told && !d[3]) return null;
    return { act: "done", query: "", of: "task", bulk: /late|overdue/.test(sort) ? "late" : /today/.test(sort) ? "today" : "all", ...(told ? { stated: true as const } : {}) };
  }
  const m = SWEEP.exec(t);
  if (!m || !isWhen(m[3]!) || !/\b(?:all|every|everything|rest|tasks|to-?dos|stuff|things)\b/i.test(t.slice(0, t.length - m[3]!.length))) return null;
  const sort = `${m[1] ?? ""} ${m[2] ?? ""} ${/today'?s/i.test(t) ? "today" : /tomorrow'?s/i.test(t) ? "tomorrow" : ""} ${/\brest\b/i.test(t) ? "rest" : ""}`.toLowerCase();
  const bulk = /late|overdue/.test(sort) ? "late" : /rest|remaining|unfinished/.test(sort) ? "rest" : /tomorrow/.test(sort) ? "tomorrow" : /today/.test(sort) ? "today" : "all";
  return { act: "due", when: m[3]!, query: "", of: "task", bulk };
}

/** What the line changes about something he has, or null. */
export function readRecordEdit(raw: string): RecordEdit | null {
  if (raw.length > 400 || /\n/.test(raw.trim()) || /\?\s*$/.test(raw)) return null;
  const t = tidyAsk(raw);
  if (!t || /^(?:if|unless|maybe|when)\b/i.test(t)) return null;
  const all = sweep(t);
  if (all) return all;
  const quiet = readBell(t);
  if (quiet) return quiet;
  for (const [re, build] of RULES) {
    const m = re.exec(t), e = m && build(m);
    if (e) return about(e);
  }
  return null;
}
/** What it is about, said the way his records are looked through. */
function about(e: Built): RecordEdit | null {
  // "Stop reminding me to stretch every day": how often is not part of its name.
  const often = e.act === "pause" ? matchRepeat(e.query.toLowerCase()) : null;
  if (often) e = { ...e, query: e.query.toLowerCase().replace(often.text, " ").trim() || e.query };
  const n = e.query === "it" || new RegExp(`^${IT}$`, "i").test(e.query.trim()) ? { query: e.query.trim().toLowerCase() } : named(e.query);
  if (!n.query) return null;
  return { ...e, ...n, ...(e.of ? { of: n.of === "reminder" ? "reminder" : e.of } : n.of ? { of: n.of } : {}), ...("to" in e && typeof e.to === "string" && e.act !== "priority" ? { to: strip(e.to) } : {}) } as RecordEdit;
}
/** How often something of his comes back, changed: another way, no more, a last day, or one day left out (again.ts). It is asked before the ones
 *  that read a day, because "every other Tuesday" holds one. */
export function readComesBack(raw: string): RecordEdit | null {
  if (raw.length > 200 || /\n/.test(raw.trim()) || /\?\s*$/.test(raw)) return null;
  // "Practice is every other Tuesday NOW" is said of one he has, so that word is kept.
  const tidy = tidyAsk(raw), t = /\bnow[.!\s]*$/i.test(raw) && !/\bnow$/i.test(tidy) ? `${tidy} now` : tidy, e = !tidy || /^(?:if|unless|maybe|when)\b/i.test(t) ? null : readAgain(t);
  return e && about(e);
}
