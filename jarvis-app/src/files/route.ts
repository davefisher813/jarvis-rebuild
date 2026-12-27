// UP-PLAT-08 (2026-09-06), A23: "file uploads to Supabase Storage with
// content routing." Chat has an attach button now, and this is the part that
// decides where the file goes.
//
// DETERMINISTIC FIRST, the same rule every other AI surface in this app
// follows. A photo the person calls a receipt is a receipt; a PDF they call
// the season schedule is a schedule. Only a file that says nothing about
// itself is worth spending a vision call on, and even then the caller makes
// that call, not this module: this is pure, so the routing can be argued with
// in a test instead of in production.
//
// The four destinations are the four places the app already has: Money's
// receipts, the schedule distillation, the gym program uploader, and a note.
// A note is the floor, not a bin: everything is readable, findable and
// re-filable from there, so an undecided file is never lost.

export type FileDestination = "money" | "schedule" | "gym" | "note";

export interface FileRoute {
  to: FileDestination;
  /** What decided it, in the words the receipt bubble shows. */
  why: string;
}

export interface RouteInput {
  name: string;
  mime: string;
  /** What the person typed alongside the file, if anything. */
  text?: string;
}

// The person's own words beat everything else: they are the only signal that
// knows what the file is FOR.
const SAYS: { to: FileDestination; words: RegExp; why: string }[] = [
  { to: "money", words: /\b(receipt|invoice|bill|expense|refund)\b/i, why: "You called it a receipt" },
  { to: "schedule", words: /\b(schedule|season|calendar|fixtures?|itinerary|roster)\b/i, why: "You called it a schedule" },
  { to: "gym", words: /\b(workout|training|program|programme|lifts?|routine)\b/i, why: "You called it a workout" },
];

// The filename says the same things less certainly, so it is checked second
// and only on the stem.
const NAMED: { to: FileDestination; words: RegExp; why: string }[] = [
  { to: "money", words: /receipt|invoice|expense/i, why: "The filename says receipt" },
  { to: "schedule", words: /schedule|season|calendar|fixture|itinerary/i, why: "The filename says schedule" },
  { to: "gym", words: /workout|training|program|lifting/i, why: "The filename says workout" },
];

// A date in the filename, which is what a season schedule PDF almost always
// carries: "Fall-2026.pdf", "2026-09-06.pdf", "Sept 6.pdf".
const DATEY = /(\b20\d{2}\b|\b\d{1,2}[-_/]\d{1,2}\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/i;

export function isPdf(mime: string, name: string): boolean {
  return mime === "application/pdf" || /\.pdf$/i.test(name);
}

/**
 * Where this file belongs, or null when nothing here can honestly say. Null
 * is the signal for the caller's one vision call; it is not a failure.
 */
export function routeFile(input: RouteInput): FileRoute | null {
  const said = (input.text ?? "").trim();
  for (const r of SAYS) {
    if (r.words.test(said)) return { to: r.to, why: r.why };
  }
  const stem = input.name.replace(/\.[^.]+$/, "");
  for (const r of NAMED) {
    if (r.words.test(stem)) return { to: r.to, why: r.why };
  }
  // A PDF with a date in its name is a schedule far more often than it is
  // anything else this app can do something with. A PDF with no date at all
  // stays undecided rather than being guessed at.
  if (isPdf(input.mime, input.name) && DATEY.test(stem)) {
    return { to: "schedule", why: "A PDF with dates in its name" };
  }
  return null;
}

// WITH THE AI ON, HIS WORDS ARE READ WITH WHAT HE SENT (26 December 2026: "pictures and files included in what it reads before answering"), so a line is only
// taken here when it says where the file itself goes. "Put these on my calendar" is what to do with what it SAYS, which is the AI's to read; "the season
// schedule" and nothing more is the page that reads a whole one and shows it to him first; a receipt is kept with his receipts, and is read after; "save this in my
// camp note" is that note. The file's own name counts for nothing against a line of his.
export interface SaidWhere extends FileRoute {
  /** The note he named for it, in his words. Absent: one of its own. */
  note?: string;
  /** What else his line asks for, once the file is where he said. */
  more?: string;
}
const THING = "(?:this|these|that|it|them|both|all(?:\\s+of)?(?:\\s+(?:this|these|them))?|(?:the|my|this|these|that)\\s+(?:picture|photo|pic|image|pdf|document|doc|file|page|flyer|flier|form|sheet|screenshot|letter)s?)";
const IN_NOTE = new RegExp(`\\b(?:save|keep|put|file|attach|add|store|stick|drop)\\s+(?:${THING}\\s+)?(?:to|in|into|on|with|as|under)\\s+(?:(?:my|the|our|a|an)\\s+)?(?:new\\s+)?((?:(?!and\\b|then\\b)[\\w'\u2019&-]+\\s+){0,5}?)notes?\\b(?:\\s+(?:called|named|titled|about|for)\\s+["\u201c]?((?:(?!and\\s)[^"\u201d.,!?])+?)["\u201d]?(?=$|[.,!?]|\\s+and\\b))?`, "i");
const KEEP = new RegExp(`^\\W*(?:please\\s+|just\\s+|can\\s+you\\s+)*(?:save|keep|store|file|hold\\s+on\\s?to|hang\\s+on\\s?to)\\s+${THING}(?:\\s+(?:for\\s+(?:me|later|now|my\\s+records)|somewhere|please|safe|away))*\\W*$`, "i");
/** His line has more in it than the name of the thing. */
const MORE = /\b(?:remind|alert|before|after|except|only|but|skip|without|leave|just|which|who|when|what|how|where|tell|text|email|send|call|and|then|about|if|because|changed?|different|wrong|conflicts?|clash(?:es)?|compare|check|move|cancel|pay)\b/i;
const DOC = /\b(?:schedule|season|fixtures?|itinerary)\b/i;
/** A calendar he sent, not his own that something is to go on. */
const isCalendar = (said: string): boolean => /\bcalendar\b/i.test(said) && !/\b(?:on|to|in|into|onto|from)\s+(?:(?:my|the|our)\s+)?calendar\b/i.test(said);
const RECEIPT = /\b(?:receipt|invoice|expense|refund)s?\b/i;
export function saidWhere(text: string): SaidWhere | null {
  const said = text.trim(), note = IN_NOTE.exec(said);
  if (note || KEEP.test(said)) {
    const name = (note?.[2] ?? note?.[1] ?? "").trim(), more = note ? said.replace(note[0], " ").replace(/^[\s,.;!]*(?:and\s+|then\s+|please\b\s*)*|[\s,.;!]+$/gi, "").replace(/\s+(?:and|then)$/i, "") : "";
    return { to: "note", why: "You said a note", ...(name ? { note: name } : {}), ...(more.split(/\s+/).length > 1 ? { more } : {}) };
  }
  // "Bill sent me this" is a man. A bill is written small, or is what the line opens on and goes on to say whose.
  if (RECEIPT.test(said) || /\bbills?\b/.test(said) || /^Bills?\s+(?:from|for|came|is|due)\b/.test(said)) return { to: "money", why: "You called it a receipt" };
  if (MORE.test(said) || said.split(/\s+/).length > 14) return null;
  if (DOC.test(said) || isCalendar(said)) return { to: "schedule", why: "You called it a schedule" };
  return SAYS[2]!.words.test(said) ? { to: "gym", why: SAYS[2]!.why } : null;
}

/**
 * Reads the model's one-word answer from the vision fallback. Anything that
 * is not one of the four destinations is not an answer, and the caller falls
 * back to a note rather than acting on a shrug.
 */
export function parseRouteAnswer(raw: string): FileDestination | null {
  const word = raw.toLowerCase().replace(/[^a-z]/g, " ").trim().split(/\s+/)[0] ?? "";
  return word === "money" || word === "schedule" || word === "gym" || word === "note" ? word : null;
}

// The one prompt for the fallback, here beside the parser that reads it.
export const ROUTE_PROMPT =
  "Look at this file and answer with ONE word, nothing else: "
  + "money if it is a receipt, an invoice or a bill; "
  + "schedule if it is a calendar, a season schedule or a list of dated events; "
  + "gym if it is a workout, a training program or a list of exercises; "
  + "note for anything else.";

// Where the receipt bubble says it went. Title Case: these name a place.
export const DESTINATION_LABEL: Record<FileDestination, string> = {
  money: "Money",
  schedule: "Schedule",
  gym: "Gym",
  note: "Notes",
};
