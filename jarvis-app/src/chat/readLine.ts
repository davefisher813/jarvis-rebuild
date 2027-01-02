import { dayPlus, isoOf, mondayOf } from "../ai/clock";
import { ALL_OF_IT, ON_THE_WAY } from "./smallTalk";
import { PLACE } from "./pointing";
import { readWhen } from "../messages/meetingRead";
import { shortDate } from "../shared/dateFormat";
import { lineCase, titleCase } from "../shared/casing";
import { fmtTime, isAllDay } from "../schedule/calendar";
import type { TaskData } from "../notes/types";

// WHAT KIND OF LINE IS THIS, READ BEFORE ANYTHING IS FILED (Dave, 22 December 2026, off his phone: "Delete all my tasks." was saved as a task,
// so was "xzqj kwzv blorp fnoodle", and "Book me a flight to Boston." got silence). A question, a command, nonsense and a real thing to do
// are four different things. This reads the ones that must never become a record, in code, before the AI and with or without it. It claims
// only what is plain: a line it is not sure of goes on exactly as it did, because "Milk" and "Marco 5pm" must save without a question.

const ASK = "(?:(?:hey|ok(?:ay)?|haigen|jarvis)[,\\s]+)*(?:please\\s+)?(?:(?:can|could|would|will)\\s+you\\s+(?:please\\s+)?|i\\s+(?:need|want)\\s+(?:you\\s+)?to\\s+|go\\s+ahead\\s+and\\s+|let'?s\\s+)?(?:please\\s+)?";
const tidy = (raw: string) => raw.trim().replace(/[’]/g, "'").replace(/\s+/g, " ").replace(/[.!?]+$/, "").replace(/\s+(?:please|thanks|now|right now)$/i, "").trim();

// ---- DELETE ----

export type DeleteAsk =
  /** Every task, or every task of one stated sort. `rest` is what it could not read: then it asks rather than guess at a bigger delete. */
  | { kind: "all"; which: "all" | "done" | "open" | "late" | "today"; area?: string }
  /** A sweep of something that is not tasks. */
  | { kind: "other"; what: string }
  /** `of` is the kind he said it is ("the contact Kim", "the camp ideas note"), and `whole` his words with the kind still in them, where the kind may be part of the name. */
  | { kind: "one"; query: string; of?: SaidKind; whole?: string };
export type SaidKind = "task" | "event" | "note" | "person" | "bill" | "goal" | "project";
const KIND_SAID: Record<string, SaidKind> = { task: "task", reminder: "task", "to-do": "task", event: "event", note: "note", contact: "person", bill: "bill", goal: "goal", project: "project" };

const VERB = "(?:delete|remove|erase|trash|wipe(?:\\s+out)?|get\\s+rid\\s+of|clear(?:\\s+out)?|empty)";
const ALL = "(?:all(?:\\s+of)?|every(?:\\s+(?:single|last))?(?:\\s+one\\s+of)?|everything(?:\\s+(?:in|on|from))?|each(?:\\s+of)?|the\\s+rest\\s+of|(?:(?:the|my)\\s+)?(?:whole|entire))";
const SORT: [RegExp, "done" | "open" | "late" | "today"][] = [
  [/\b(?:done|completed?|finished|checked[- ]off)\b/i, "done"], [/\b(?:late|overdue|past[- ]due)\b/i, "late"],
  [/\b(?:open|unfinished|incomplete)\b/i, "open"], [/\b(?:due\s+today|today'?s|for\s+today)\b/i, "today"],
];

export function readDelete(raw: string): DeleteAsk | null {
  const t = tidy(raw);
  if (t.length > 300 || /\n/.test(raw.trim())) return null;
  const m = new RegExp(`^${ASK}(${VERB})\\s+(.+)$`, "i").exec(t);
  if (!m) return null;
  const verb = m[1]!.toLowerCase(), rest = m[2]!.trim();
  // "Trash every other Tuesday" is the bins.
  if (verb === "trash" && /^(?:every|each|on|out|day|days|night|nights|pick-?up|goes|is|bill|service|\$|today|tomorrow|tonight|weekly|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)\b/i.test(rest)) return null;
  const sweep = new RegExp(`^(${ALL}\\s+)?(?:my\\s+|the\\s+)?(.*?)\\b(to-?\\s?do\\s+list|task\\s+list|tasks?|to-?\\s?dos?|list)\\b(.*)$`, "i").exec(rest);
  // "Clear my list": the list everybody has is their tasks.
  const plural = /\b(?:tasks|to-?\s?dos|(?:to-?\s?do|task)\s+list)\b/i.test(rest) || (/^(?:clear|empty|wipe|erase|delete)/.test(verb) && /^(?:my|the)\s+(?:whole\s+|entire\s+)?list$/i.test(rest));
  if (sweep && (sweep[1] || (plural && !/^(?:the\s+)?task\s/i.test(rest)))) {
    const inner = `${sweep[2]} ${sweep[4]}`;
    let which: "all" | "done" | "open" | "late" | "today" = "all", left = inner;
    for (const [re, w] of SORT) if (re.test(left)) { which = w; left = left.replace(re, " "); break; }
    left = left.replace(/\b(?:my|the|of|in|on|from|that|are|is|i|have|for|area|which|ones?|please|there|existing|current)\b/gi, " ").replace(/\s+/g, " ").trim();
    if (/\b(?:and|or|except|but|not|with)\b/i.test(left)) return { kind: "other", what: tidy(rest) };
    return { kind: "all", which, ...(left ? { area: left } : {}) };
  }
  if (new RegExp(`^${ALL}\\b`, "i").test(rest) || /^(?:my\s+)?(?:events|notes|reminders|bills|goals|projects|contacts|emails|calendar|schedule|chats|history)$/i.test(rest)) {
    // "Clear all the leaves" is yard work; the other verbs with "all" are asked of the app.
    if (/^(?:clear|empty)/.test(verb) && !/\b(?:events?|notes?|reminders?|bills?|goals?|projects?|contacts?|emails?|calendar|schedule|chats?|history|everything)\b/i.test(rest)) return null;
    return { kind: "other", what: rest };
  }
  // "Remove the old deck boards", "clear the garage" and "empty the dishwasher" are chores. Only these verbs are said to an app about one thing.
  if (!/^(?:delete|erase|trash)$/.test(verb) && !/^(?:the\s+|my\s+)?(?:task|event|note|reminder|contact)\b|\s(?:task|to-?do|event|note|reminder|contact)$/i.test(rest)) return null;
  // "Delete the reminder" is the one just said or shown.
  if (/^(?:the|my|this|that)\s+(?:task|event|note|reminder|one)$/i.test(rest)) return { kind: "one", query: "that one" };
  // "the task X" and "the X task" both name X.
  const bare = (s: string) => s.replace(/^["“]|["”]$/g, "").trim();
  const query = bare(rest.replace(/^(?:the\s+|my\s+|this\s+)?(?:(?:task|event|note|reminder)\s+(?:called\s+|named\s+)?)?/i, "").replace(/\s+(?:task|event|note|reminder)$/i, ""));
  if (!query) return { kind: "other", what: "that" };
  const word = (/^(?:the\s+|my\s+|this\s+)?(task|event|note|reminder|contact|bill|goal|project)\s+(?=\S)/i.exec(rest) ?? /\s(task|to-?do|event|note|reminder|contact|bill|goal|project)$/i.exec(rest))?.[1]?.toLowerCase().replace(/^todo$/, "to-do"), of = word ? KIND_SAID[word] : undefined;
  if (!of) return { kind: "one", query };
  // "The bill Netflix" is Netflix, and "the project files" may be just that.
  const called = bare(query.replace(new RegExp(`^${word}\\s+(?:called\\s+|named\\s+|for\\s+)?|\\s+${word}$`, "i"), ""));
  return { kind: "one", query: called || query, of, ...(called && called !== query ? { whole: query } : {}) };
}

type Row = { id: string; data: Pick<TaskData, "text" | "done" | "due" | "bill" | "reminder" | "category"> };
/** Exactly the tasks the words name. Bills and reminders are kept: he asked for tasks. */
export function tasksToDelete<T extends Row>(rows: readonly T[], ask: Extract<DeleteAsk, { kind: "all" }>, today: string, areaId?: string): T[] {
  return rows.filter((t) => !t.data.bill && !t.data.reminder)
    .filter((t) => areaId === undefined || t.data.category === areaId)
    .filter((t) => ask.which === "all" ? true : ask.which === "done" ? t.data.done : !t.data.done
      && (ask.which === "open" || (!!t.data.due && (ask.which === "late" ? t.data.due < today : t.data.due === today))));
}

/** What the card says will go: the count, the first names, and what stays. */
export function deleteCard(rows: readonly Row[], kept: number): { title: string; preview: string; yes: string } {
  const n = rows.length, noun = n === 1 ? "Task" : "Tasks", done = rows.filter((r) => r.data.done).length;
  return {
    title: `Delete ${n} ${noun}?`,
    preview: [
      ...(done && done < n ? [`${n - done} Open · ${done} Done`] : []),
      ...rows.slice(0, 5).map((r) => r.data.text),
      ...(n > 5 ? [`${n - 5} More`] : []),
      ...(kept ? ["Bills and Reminders Stay"] : []),
    ].join("\n"),
    yes: `Delete ${n} ${noun}`,
  };
}

// ---- NONSENSE ----

// A word nobody can say: no vowel in four letters or more, an opening or a run of consonants English does not have, a q with no u, or a
// walk along the keyboard. Names are the danger here (Krzysztof, Nguyen), so his contacts are never nonsense, and a capital is a name.
const KEYBOARD = /asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|zxcv|xcvb|cvbn|vbnm|lkjh|poiu/;
const OPENS = /^(?:[bcdfghjklmnpqrstvwxz]{4}|fn|bn|dn|vn|zn|bv|vb|xz|zx|kw[^aeiouy]|qz|zq|xk|kx|jk|jx|xj|vk|kv|gb|gd|bg|bd|dg|fk|fj|gv|hj|hk|hl|hm|hn|jb|jd|jf|jl|jn|lk|lj|mk|mj|mx|nx|pq|rx[a-z]|tq|vg|vq|wq|wx|xb|xd|xq)/;
const FINE = /^(?:rhythms?|hmm+|psst|shh+|brr+|nth|pm|am|mr|mrs|ms|dr|st|vs|tv|pt|hr|hrs|yrs?|lbs?|kg|km|mph|mpg|pdf|html|https?|www|gym|dmv|cvs|hvac|bbq|plz|pls|thx|txt|msg|mtg|appt|rsvp|qty|xmas|nyc|nj|xl|xxl|bmw|gps|usps|dvds?|cds?|qb|ngl|btw|fyi|sms|jpg|png|mp3|crypts?|lynx|sync|myths?|gypsy|tryst|nymph)$/;
function unsayable(word: string): boolean {
  if (word.length < 4 || FINE.test(word)) return false;
  if (KEYBOARD.test(word) || /q(?!u)/.test(word) || /(.)\1{3,}/.test(word)) return true;
  if (!/[aeiouy]/.test(word)) return true;
  return OPENS.test(word) || /[bcdfghjklmnpqrstvwxz]{6,}/.test(word);
}

export function readNonsense(raw: string, names: readonly string[] = []): boolean {
  if (raw.length > 400) return false;
  const known = new Set(names.flatMap((n) => n.toLowerCase().split(/\s+/)));
  const words = raw.match(/[A-Za-z][A-Za-z']*/g) ?? [];
  if (words.length === 0) return /^[^\p{L}\p{N}]{3,}$/u.test(raw.trim()) && !/\p{Extended_Pictographic}/u.test(raw);
  if (/\d/.test(raw) || /https?:|www\.|@/.test(raw)) return false;
  const odd = words.filter((w) => {
    const low = w.toLowerCase();
    if (known.has(low) || (w.length <= 6 && w === w.toUpperCase())) return false;
    // A capital inside a line is a name; a phone capitalizes the first word by itself.
    if (w !== words[0] && /^[A-Z]/.test(w)) return false;
    return unsayable(low);
  });
  return words.length === 1 ? odd.length === 1 && words[0]!.length >= 5 : odd.length >= 2 && odd.length * 2 >= words.length;
}

// ---- ASKED TO DO WHAT IT CANNOT ----

export interface Errand { /** The task it can become: "Book a Flight to Boston". */ task: string; /** What it needs to know, one line. */ needs: string }

// Said to somebody ("book ME a flight", "can you order a pizza"). "Book flight to Boston" is his own to-do and saves as one.
const TO_ME = /^(?:hey\s+)?(?:(?:haigen|jarvis)[,\s]+)?(?:(?:please|can you|could you|would you|will you|i need you to|i want you to)\s+(?:please\s+)?)?(book|order|buy|reserve|get|find|call|hire|rent|pay|send|text|email)\s+(?:me|us)\s+(.+)$/i;
const POLITE = /^(?:hey\s+)?(?:(?:haigen|jarvis)[,\s]+)?(?:please|can you|could you|would you|will you|i need you to|i want you to)\s+(?:please\s+)?(book|order|buy|reserve|call|hire|rent|pay)\s+(.+)$/i;

// "Call Eastside Auto for me and see if they can squeeze the van in": the call is what he asks for, and the app does not ring anybody.
const RING_FOR_ME = /^(?:(?:please|can you|could you|would you|will you|i need you to)\s+)*(call|phone|ring)\s+(?!(?:it|me|them|him|her)\b)(\S.{0,60}?)\s+for\s+me\s+((?:and|to)\s+(?:see|ask|find\s+out|check|tell|let|get|have|try|make|set|book|order|cancel|move|change)\b.+)$/i;

// "I gotta fly to Boston, can you book that for me": what is to be booked is what he just said. With an hour in it, "book it" is his calendar.
const BOOK_THAT = /^\S.{6,120}?[\s,.;]+(?:so\s+)?(?:can|could|will|would)\s+you\s+(?:please\s+|just\s+)?(?:book|reserve|order|arrange)\s+(?:that|it|one|them|this|those)(?:\s+for\s+(?:me|us))?(?:\s+please)?[?.!]*$/i, AN_HOUR = /\b\d{1,2}(?::\d\d)?\s*(?:am|pm)\b|\bat\s+\d|\b\d{1,2}:\d\d\b/i;

export function readErrand(raw: string): Errand | null {
  const t = tidy(raw);
  if (t.length > 200 || /\n|[;]/.test(t)) return null;
  const ring = RING_FOR_ME.exec(t);
  if (ring) return { task: titleCase(`${ring[1]!.toLowerCase()} ${ring[2]} ${ring[3]}`), needs: "What should be said, and by when?" };
  if (BOOK_THAT.test(t) && !AN_HOUR.test(t)) return { task: titleCase(t.replace(/[\s,.;]+(?:so\s+)?(?:can|could|will|would)\s+you\s+.*$/i, "")), needs: "Which one, how many, and by when?" };
  const m = TO_ME.exec(t) ?? POLITE.exec(t);
  if (!m) return null;
  const verb = m[1]!.toLowerCase(), what = m[2]!.trim();
  // Things it does do: a meeting on his calendar, a draft, a search of his own records.
  if (/\b(?:meeting|appointment|event|time|block|session|reminder|task|note)\b/i.test(what) && /^(?:book|find|get|send)$/.test(verb)) return null;
  // "Find me a cheaper phone plan", "find us the best place for wings": out in the world, whatever it is. What is his own is found here.
  const outThere = verb === "find" && /^(?:an?|some|the (?:best|cheapest|nearest|closest|fastest))\s/i.test(what) && !/\b(?:slot|gap|day|days|hour|hours|free|opening|way|email|message|file|photo|picture|receipt|contact|decision|goal|project|workout)\b/i.test(what);
  if (!outThere && /^(?:get|find|send|text|email)$/.test(verb) && !/\b(?:flights?|hotels?|tables?|rides?|uber|lyft|cab|taxi|tickets?|cars?|rooms?|pizza|food|groceries|dinner|lunch|train|airbnb|rental|reservations?)\b/i.test(what)) return null;
  const needs = /\b(?:flights?|fly|plane)\b/i.test(what) ? "What day do you leave, what day are you back, and from which airport?"
    : /\btrain|bus\b/i.test(what) ? "What day, what time, and from where?"
    : /\b(?:hotels?|rooms?|airbnb)\b/i.test(what) ? "Which nights, how many people, and what budget?"
    : /\b(?:table|reservation|dinner|lunch|restaurant)\b/i.test(what) ? "Where, what day and time, and how many people?"
    : /\b(?:ride|uber|lyft|cab|taxi|car|rental)\b/i.test(what) ? "From where, to where, and when?"
    : verb === "call" ? "What should be said, and by when?"
    : verb === "pay" ? "How much, and by when?"
    : "Which one, how many, and by when?";
  return { task: titleCase(`${verb} ${what}`), needs };
}

// ---- THE CLOCK, AND A DAY'S SCHEDULE ----

/** "What's today's date", "what day is it tomorrow", "what time is it". Answered from the phone's own clock. */
export function readClock(raw: string, now: Date = new Date()): string | null {
  const q = tidy(raw).toLowerCase();
  if (/^(?:what(?:'s| is)?|do you know what) (?:the )?time(?: is it| it is)?(?: now| right now)?$/.test(q)) {
    const t = fmtTime(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    return `${t.time} ${t.ap}`;
  }
  // "How do you not know the date": the date is the answer.
  if (/\b(?:don't|dont|not|can't|cant)\b.*\b(?:know|tell)\b.*\b(?:date|day it is|what day)\b/.test(q) && q.length < 90) return "It's " + now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const m = /^(?:what(?:'s| is| was| day| date| will)?|do you know what) .*?\b(?:date|day)\b.*?$/.exec(q);
  if (!m || !/^(?:what(?:'s| is| was)? (?:the |today'?s |tomorrow'?s |yesterday'?s )?(?:date|day)(?: is it| it is| is| of the week is it| was it| will it be)?(?: today| tomorrow| yesterday)?|what (?:date|day) (?:is|was) (?:it )?(?:today|tomorrow|yesterday))$/.test(q)) return null;
  const n = /tomorrow/.test(q) ? 1 : /yesterday/.test(q) ? -1 : 0;
  const d = dayPlus(now, n);
  return (n ? titleCase(n > 0 ? "tomorrow is " : "yesterday was ") + " " : "") + d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** `from`: only what starts at or after this time, on the first day. */
export interface DayAsk { days: string[]; label: string; from?: string; /** Asked about what is DUE, so only tasks answer. */ only?: "tasks" }

const SUBJECT = "(?:schedule|calendar|agenda|day|plans?|plate|events?|meetings?|appointments?|anything|something|going on|happening|planned|scheduled|booked|coming up|look like|looking like|have|do i have|doing|free|busy|open|on|left|else|remaining)";
/** A question about what is on some day or days, however it is put. The day is worked out here, from the clock, never asked back. */
export function readDayAsk(raw: string, now: Date = new Date()): DayAsk | null {
  const q = tidy(raw).toLowerCase();
  if (q.length > 90) return null;
  const asks = /^(?:what|what's|whats|do|am|is|are|show|tell|give|how|any|anything|my|when am|pull up|open|see|read)\b/.test(q);
  if (!asks || !new RegExp(`\\b${SUBJECT}\\b`).test(q)) return null;
  // "Tell me what's on tomorrow" asks the app. "Tell Marco about the plan tomorrow" was answered with tomorrow's schedule (10/10 item 07).
  if (/^(?:tell|give)\b(?! me\b)/.test(q)) return null;
  // One named thing on a day ("what time is dinner tomorrow"), an email, a task list or money is some other question.
  if (/\b(?:email|mail|due|tasks?|spend|weather|note|notes|workout|who|why|where|time is|date|goals?|projects?)\b/.test(q) || /\bwhat time\b/.test(q)) return null;
  const today = isoOf(now);
  const span = (from: Date, n: number, label: string): DayAsk => ({ days: Array.from({ length: n }, (_, i) => isoOf(dayPlus(from, i))), label });
  const mon = mondayOf(now);
  if (/\b(?:left|else|remaining|rest of)\b/.test(q) && /\b(?:today|tonight|day)\b/.test(q)) return { ...span(now, 1, "The Rest of Today"), from: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` };
  if (/\bnext week(?!end)\b/.test(q)) return span(dayPlus(mon, 7), 7, "Next Week");
  if (/\b(?:this|the|my) week(?!end)\b/.test(q)) return span(now, 7 - ((now.getDay() + 6) % 7), "The Rest of This Week");
  if (/\bnext weekend\b/.test(q)) return span(dayPlus(mon, 12), 2, "Next Weekend");
  if (/\bweekend\b/.test(q)) return now.getDay() === 0 ? span(now, 1, "Today") : span(dayPlus(mon, 5), 2, "This Weekend");
  if (/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(q)) return span(now, 1, "Today");
  if (/\bday after tomorrow\b/.test(q)) return span(dayPlus(now, 2), 1, dayName(dayPlus(now, 2)));
  // Asked after midnight, before he has slept, "tomorrow" could be either day: the answer names the one it read.
  if (/\btomorrow\b/.test(q)) return /\bat \d|\d ?(?:am|pm)\b/.test(q) ? null : span(dayPlus(now, 1), 1, now.getHours() < 5 ? `Tomorrow, ${dayName(dayPlus(now, 1))}` : "Tomorrow");
  if (/\byesterday\b/.test(q)) return span(dayPlus(now, -1), 1, "Yesterday");
  if (/\bat \d|\d ?(?:am|pm)\b/.test(q)) return null;
  const inDays = /\bin (\d{1,2}|two|three|four|five|six|seven) days\b/.exec(q);
  if (inDays) {
    const n = Number(inDays[1]) || ["", "", "two", "three", "four", "five", "six", "seven"].indexOf(inDays[1]!);
    return span(dayPlus(now, n), 1, dayName(dayPlus(now, n)));
  }
  // "Last Tuesday" and "what did I have on Tuesday" look back, never ahead.
  if (/\blast week\b/.test(q)) return span(dayPlus(mon, -7), 7, "Last Week");
  const back = /\blast (sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/.exec(q) ?? (/^(?:what did|did)\b/.test(q) ? /\b(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|satur?)(?:day)?\b/.exec(q) : null);
  if (back) {
    const ago = (now.getDay() - ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(back[1]!.slice(0, 3)) + 7) % 7 || 7;
    return span(dayPlus(now, -ago), 1, dayName(dayPlus(now, -ago)));
  }
  const w = readWhen(q, today);
  if (w.date) { const [y, m, d] = w.date.split("-").map(Number); const at = new Date(y!, m! - 1, d!, 12); return span(at, 1, dayName(at)); }
  // "What's my schedule" with no day is today's.
  return /^(?:what(?:'s| is)|whats) (?:on )?my (?:schedule|calendar|agenda)(?: like| look like)?$/.test(q) ? span(now, 1, "Today") : null;
}
/** "What's due Friday", "what tasks are due this week", "anything due tomorrow": what is due on a day or days he names, answered from
 *  the tasks with the AI on or off (10/10 item 28: a new person who saved "Call the dentist Friday" and asked "What's due Friday?" was
 *  told it needed AI). Plain "what's due" and "what's due today" stay the task list's (oneDoor.readTaskList), which also holds what is
 *  late. The day is read by the same reader as the schedule's, so the two can never disagree about which Friday. */
export function readDueAsk(raw: string, now: Date = new Date()): DayAsk | null {
  const q = tidy(raw).toLowerCase().replace(/^whats\b/, "what's");
  if (q.length > 90 || !/\b(?:due|tasks?|to-?dos?)\b/.test(q) || /\b(?:email|mail|spend|weather|note|notes|workout|who|why|where|goals?|projects?|bills?)\b/.test(q)) return null;
  if (!/^(?:what|what's|do|is|are|show|list|tell me|give me|any|anything|which)\b/.test(q)) return null;
  const about = q.replace(/\b(?:of )?my (?:tasks?|to-?dos?)\b/g, "").replace(/\b(?:tasks?|to-?dos?)\b/g, "").replace(/\b(?:is|are|that are|that is|i have|do i have|have i got|there)?\s*due\b/g, " ").replace(/\s+/g, " ").trim();
  const ask = readDayAsk(`what's on ${about.replace(/^(?:what's|what is|what|do|is|are|show|list|tell me|give me|any|anything|which)\b\s*(?:me\s+)?(?:on\s+|for\s+)?/, "")}`, now);
  if (!ask || ask.from || (ask.days.length === 1 && ask.days[0] === isoOf(now))) return null;
  return { ...ask, only: "tasks" };
}
const dayName = (d: Date) => `${d.toLocaleDateString("en-US", { weekday: "long" })}, ${shortDate(isoOf(d))}`;

/** The answer, from the events and tasks themselves. `on` is one day's events, repeats worked out. */
export async function dayAskAnswer(ask: DayAsk, on: (day: string) => Promise<{ id: string; data: { title: string; start: string; end?: string } }[]>, tasks: readonly { id?: string; data: { text?: string; due?: string | null; done: boolean } }[]) {
  const days = await Promise.all(ask.days.map(async (day) => ({ day, events: ask.only === "tasks" ? [] : (await on(day)).filter((e) => !ask.from || day !== ask.days[0] || e.data.start >= ask.from).sort((a, b) => a.data.start.localeCompare(b.data.start)) })));
  const all = days.flatMap((d) => d.events), many = ask.days.length > 1;
  // WHAT IS DUE IS NAMED, NOT COUNTED (10/10 item 28): "1 Task Due" told him something was there and not what. Each is a line and a way in.
  const owed = tasks.filter((t) => !t.data.done && !!t.data.due && ask.days.includes(t.data.due)).sort((a, b) => a.data.due!.localeCompare(b.data.due!));
  const due = owed.length;
  const wd = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" });
  const dueLines = owed.filter((t) => !!t.data.text).map((t) => (many ? `${wd(t.data.due!)} · ` : "") + `${lineCase(t.data.text!)} · Due`);
  const dueRefs = owed.filter((t) => !!t.id && !!t.data.text).map((t) => ({ kind: "task", id: t.id!, label: t.data.text! }));
  if (ask.only === "tasks") {
    const head = `${ask.label} · ` + (due ? lineCase(`${due} ${due === 1 ? "task" : "tasks"} due`) : "Nothing Due");
    return { text: [head, ...dueLines.slice(0, 12), ...(dueLines.length > 12 ? [`${dueLines.length - 12} More in Tasks`] : [])].join("\n"), refs: dueRefs.slice(0, 4) };
  }
  const at = (s: string) => { const t = fmtTime(s); return `${t.time} ${t.ap}`; };
  // A thing with no clock is on for the day, and one with an end says it: "All Day", "10:30 AM to 12:30 PM".
  const slot = (e: { start: string; end?: string }) => (isAllDay(e) ? "All Day" : at(e.start) + (e.end ? ` to ${at(e.end)}` : ""));
  const head = `${ask.label} · ` + (all.length ? lineCase(`${all.length} ${all.length === 1 ? "event" : "events"}`) : "Nothing Scheduled") + (due ? " · " + lineCase(`${due} ${due === 1 ? "task" : "tasks"} due`) : "");
  const cap = many ? 14 : 12;
  // A weekend is two days, and the one with nothing on it is half of the answer.
  const open = (d: { day: string; events: readonly unknown[] }) => (many && days.length < 4 && all.length && !d.events.length && !owed.some((t) => t.data.due === d.day) ? [`${wd(d.day)} · Nothing Scheduled`] : []);
  const lines = [...days.flatMap((d) => [...open(d), ...d.events.map((e) => (many ? `${wd(d.day)} · ` : "") + `${e.data.title} · ${slot(e.data)}`)]), ...dueLines];
  const refs = [...[...new Map(all.map((e) => [e.id, { kind: "event", id: e.id, label: e.data.title }])).values()], ...dueRefs].slice(0, 4);
  return { text: [head, ...lines.slice(0, cap), ...(lines.length > cap ? [`${lines.length - cap} More on the Schedule`] : [])].join("\n"), refs };
}

/** "What's next", "how long till my next thing", "first thing tomorrow". */
export function readNextAsk(raw: string, now: Date = new Date()): { day: string; first: boolean } | null {
  const q = tidy(raw).toLowerCase().replace(/^whats\b/, "what's");
  const f = /^(?:what(?:'s| is)?\s+)?(?:my |the )?first (?:thing|event|meeting)(?: on| for| is)?\s*(today|tomorrow)(?: morning)?$/.exec(q);
  if (f) return { day: isoOf(dayPlus(now, f[1] === "tomorrow" ? 1 : 0)), first: true };
  const thing = "(?:thing|event|meeting|appointment|one)";
  return new RegExp(`^(?:what(?:'s| is) (?:up )?(?:my )?next(?: ${thing})?(?: today| on my (?:calendar|schedule))?|how (?:long|much time)(?: do i have)? (?:till|til|until|before|to) (?:my |the )?next ${thing}|when(?:'s| is) my next ${thing})$`).test(q)
    ? { day: isoOf(now), first: false } : null;
}

/** The same, the thing said first or said as what happened: "that last thing, put it back", "what you just changed a second ago take it back", "reverse what just
 *  happened", "make it go back to how it was". */
const JUST_DID = "what(?:ever)?\\s+(?:(?:you|we|i|it|that)\\s+)?just\\s+(?:did|changed|moved|added|saved|deleted|happened|fixed)(?:\\s+(?:there|just\\s+now|now|(?:like\\s+)?a\\s+(?:second|sec|minute|min|moment)\\s+ago))?";
const UNDO_TOO = new RegExp(`^(?:(?:no|wait|oh|ok|okay|hey|please|pls|just|actually|crap|shit|ugh|oops|whoops|can\\s+you|could\\s+you|you\\s+can|go\\s+ahead\\s+and)[,\\s]+)*(?:(?:(?:that|the)\\s+(?:very\\s+)?(?:last|latest|most\\s+recent)\\s+(?:thing|change|one|move|edit|update|action)(?:\\s+(?:you|we|i)\\s+(?:just\\s+)?(?:did|changed|made|moved|saved))?|${JUST_DID})[,\\s]+(?:(?:can|could|would)\\s+you\\s+|please\\s+|just\\s+)*(?:(?:undo|reverse|revert)(?:\\s+(?:it|that))?|(?:put|take|change|switch|bring|move)\\s+(?:it|that)\\s+back)|(?:undo|reverse|revert|take\\s+back|roll\\s+back)\\s+${JUST_DID}|(?:make|have|let|get)\\s+(?:it|that|everything)\\s+(?:go\\s+|be\\s+)?back\\s+(?:to\\s+)?(?:how|the\\s+way|like|what)\\s+(?:it|that|they)\\s+(?:was|were)(?:\\s+before)?)$`, "i");
/** "Undo that", "undo", "put it back": the last change, taken back. */
export const readUndo = (raw: string): boolean => UNDO_TOO.test(tidy(raw)) || /^(?:(?:no|nah|nope|wait|hold on|hold up|that(?:['\u2019]?s| is| was| isn['\u2019]?t| wasn['\u2019]?t)? (?:not )?(?:right|wrong|it|what i (?:wanted|meant|said|asked for|asked))|i (?:didn['\u2019]?t|did not) (?:want|mean|say|ask for) (?:that|it|this)|oops|whoops|crap|shit|ugh|oh|actually|sorry|my bad|never\s?mind|nvm|forget (?:it|that)|please|pls|just|(?:can|could|will|would) you|you can|go ahead and|and)[,.]?\s+)*(?:(?:undo|reverse|revert|roll back|walk back|unsave|unmove)(?: (?:that|it|this|those|these|them|both|everything|all|all of (?:that|it|those|them)|what you (?:just )?did|(?:that|the|my|this) (?:very )?(?:last|latest|most recent) (?:one|change|thing|two|few|move|edit|update|action)|(?:that|the|this) (?:change|move|edit|update)))?|(?:put|bring|move|set|get|switch|change|turn) (?:it|that|them|those|everything) back(?: (?:how|to how|the way|to the way|like|to where|to what) (?:it was|they were|it used to be|i had it)(?: before)?)?|take (?:that|it|those|them) back|go back(?: (?:on|to how) (?:it was|that))?|scratch that|(?:i )?did(?:n['\u2019]?t| not) mean (?:to do |to say )?(?:that|it))(?: (?:real quick|back))?$/i.test(tidy(raw));
/** "Take it off", "get that off my list": the one just said or shown, taken away. The word that points at it, or null. "Take that down" is a note to write and
 *  "take it off the wall" a chore. It was kept as a task called Take It Off (27 December 2026). */
export const readOffIt = (raw: string): string | null => /^(?:(?:no|ok|okay|and|just|please|actually|wait|oops|can you|could you|you can)[,\s]+)*(?:take|get|pull)\s+(it|that|this|them|those|these|both|that one|this one)\s+(?:back\s+)?(?:off(?:\s+(?:of\s+)?(?:there|here|(?:my|the)\s+(?:(?:to-?\s?do|task|reminders?)\s+)?(?:lists?|calendar|schedule|tasks?|to-?\s?dos?|reminders?|plate|agenda)))?|out\s+of\s+(?:there|here|(?:my|the)\s+(?:(?:to-?\s?do|task)\s+)?(?:lists?|calendar|schedule|tasks?|reminders?)))$/i.exec(tidy(raw))?.[1]?.toLowerCase() ?? null;
/** "TAKE THE SECOND ONE OFF", "remove the last two", "drop all of those", "never mind the first one": some of what he was just shown, by where they stand. His words for which. */
const AWAY = new RegExp(`^(?:(?:no|ok|okay|and|just|please|actually|wait|oops|but|so|also|then|can you|could you|you can)[,\\s]+)*(?:(?:take|get|pull|knock|strike)\\s+(${PLACE})\\s+(?:back\\s+)?(?:off|out|away|down)|(?:remove|delete|drop|scratch|scrap|ditch|lose|kill|erase|nix|trash|forget(?:\\s+about)?|never\\s*mind(?:\\s+about)?,?|get\\s+rid\\s+of|(?:i\\s+)?(?:don['\u2019]?t|do\\s+not)\\s+(?:need|want|add|do|bother\\s+with))\\s+(${PLACE}))(?:\\s+(?:off|from|out\\s+of|on)\\s+(?:of\\s+)?(?:(?:my|the|that|this)\\s+)?(?:(?:to-?\\s?do|task)\\s+)?(?:lists?|tasks?|to-?\\s?dos?|there|here))?(?:\\s+(?:please|anymore|any\\s+more|after\\s+all|now|then|too|thanks))*[.!]*$`, "i");
export const readAway = (raw: string): string | null => { const m = AWAY.exec(raw.trim()); return m?.[1] ?? m?.[2] ?? null; };
/** "Cancel that", said right under what was just done, is about that. Anywhere else it is about whatever was being talked about. */
export const readTakeBack = (raw: string): boolean => !!readOffIt(raw) || new RegExp(`^${ON_THE_WAY}(?:never ?mind|forget) ${ALL_OF_IT}$`, "i").test(tidy(raw)) || /^(?:(?:no|wait|oops|actually),?\s+)*(?:cancel (?:that|it)|forget that one|remove (?:that|it)|delete (?:that|it)|erase (?:that|it)|(?:please )?stop (?:that|it|this)|(?:i )?(?:don['\u2019]?t|do not) (?:do|want|need|add|save) (?:that|it|this)(?: any ?more)?|i did(?:n['\u2019]?t| not) (?:want|need|ask for|mean|say) (?:that|it|this))$/i.test(tidy(raw));

/** Does this line belong in the conversation and never in a filing lane, whichever box it was typed in? */
export const neverFiled = (raw: string, names: readonly string[] = []): boolean =>
  !!readDelete(raw) || readNonsense(raw, names) || !!readErrand(raw) || !!readClock(raw) || !!readDayAsk(raw) || !!readNextAsk(raw) || readUndo(raw);

/** "Never mind", "no", "cancel that": said over a card, it is his no. */
export const readNeverMind = (raw: string): boolean =>
  new RegExp(`^${ON_THE_WAY}(?:never ?mind|forget) ${ALL_OF_IT}$`, "i").test(tidy(raw)) ||
  /^(?:(?:actually|oh|wait|ok|no|nah|nope|eh|hmm+|ugh|just|well),?\s+)*(?:never\s?mind|nvm|no|nope|cancel(?: that| it)?|stop|don't|dont|forget it|forget that|leave it|not now|scratch that|(?:please\s+)?(?:don['\u2019]?t|do not)\s+(?:add|save|keep|log|put|file|do|make|create|schedule|track|record|send|change|move|delete|remove|cancel|erase|touch)\s+(?:it|that|this|those|these|them|any(?:thing)?(?: of (?:it|that|those|this|them))?)(?:\s+(?:to|on|in)\s+(?:my|the)\s+(?:calendar|list|notes))?(?:\s+(?:yet|now|right now|please|down))*)$/i.test(tidy(raw));

// ---- A VERY LONG LINE ----

/** What fits beside his records: a turn with tools (api/ai.ts AI_MAX_TOOL_INPUT_BYTES), and a plain call (AI_MAX_INPUT_BYTES). */
export const FIT_TOOLS = 100_000, FIT_PLAIN = 9000;
/** Refused as too large all the same (413): the next sizes to try, in order. */
export const FIT_STEPS: readonly number[] = [50_000, 9000, 3000];
/** A long message in a size the AI takes: a repeated line or phrase once with its count, then, if it is still too long, its start and end. */
export function fitForAI(text: string, room = FIT_PLAIN): { text: string; cut: boolean } {
  if (text.length <= room) return { text, cut: false };
  const seen = new Map<string, number>();
  const bits = text.split(/(?<=[.!?\n])\s*/).map((s) => s.trim()).filter(Boolean);
  for (const b of bits) seen.set(b, (seen.get(b) ?? 0) + 1);
  let out = seen.size < bits.length ? Array.from(seen, ([s, n]) => (n > 1 ? `${s} (repeated ${n} times)` : s)).join("\n") : text;
  const loop = /^([\s\S]{1,400}?)\1{4,}/.exec(out);
  if (loop) out = `${loop[1]!.trim()} (repeated ${Math.floor(loop[0].length / loop[1]!.length)} times)` + out.slice(loop[0].length);
  if (out.length <= room) return { text: out, cut: false };
  const tail = Math.floor(room / 3);
  return { text: `${out.slice(0, room - tail)}\n[The middle of this message, ${out.length - room} characters, was left out because it was too long.]\n${out.slice(-tail)}`, cut: true };
}
