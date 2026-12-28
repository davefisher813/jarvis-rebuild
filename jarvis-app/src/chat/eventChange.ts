// A CHANGE TO SOMETHING ON HIS CALENDAR, IN HIS WORDS (remodel stage 5, 2026-12-19; any wording since 26 December 2026, Dave: "it's like if I
// asked you to do it why doesn't it feel like that?"). Asked for ("move dinner with Marco to 8pm", "push practice back an hour", "cancel my
// 3pm") or told as news ("practice got moved to 6", "practice is cancelled tomorrow", "there's no practice Friday"). A move in his own words
// is done at once, with a receipt and an Undo (settled 2026-12-22); a cancel is always a card.
//
// Pure: his events are handed in. What it cannot find or cannot place is null, and the caller says so.
import { normalizeSpoken } from "../paste/spoken";
import { onlyWhen, readWhen } from "../paste/when";
import { readPart } from "./askSpan";
import { addDays, addMinutes, fmtTime, isAllDay, minutesBetween, nextOccurrence, occursOn, shiftFitsDay } from "../schedule/calendar";
import type { EventData, EventItem } from "../schedule/types";

export type EventChange = ({ kind: "move"; query: string; when: string } | { kind: "cancel"; query: string }) & {
  /** Told as news, not asked for: when nothing on the calendar fits, it was never about a change and is read as what it is. */
  stated?: true;
  /** Which of a repeat, when he said: every one, or only the one. */
  scope?: "all" | "one";
};

const ASKED = /^(?:(?:hey|ok|okay)[,\s]+)?(?:haigen[,:]?\s+)?(?:(?:so|um+|uh+|like|yeah|also|please|just|then)[,\s]+)*(?:(?:can|could|would|will)\s+you\s+(?:(?:please|just|like|maybe)\s+)*)?(?:(?:i|we)\s+(?:need|want|have)\s+(?:you\s+)?to\s+|i'?d\s+like\s+(?:you\s+)?to\s+|let'?s\s+)?/i;
const TAIL = /[,\s]+(?:please|thanks|thank you|now|for me)$/i;
const MOVES = "move|push|bump|reschedule|re-schedule|shift|change|switch|slide|postpone|delay|put\\s+off";
const MOVED = "moved|pushed|bumped|rescheduled|shifted|changed|switched|postponed|delayed";
const LENGTH = "(?:an?\\s+)?(?:half\\s+(?:an\\s+)?hour|hour(?:\\s+and\\s+a\\s+half)?|day|week)|(?:\\d{1,3}|two|three|four|five|ten|fifteen|twenty|thirty|forty-?\\s?five)\\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?)(?:\\s+and\\s+a\\s+half)?";
const LATER = "later|back|out|down|behind", SOONER = "earlier|sooner|up|ahead";
const NUM: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, "forty five": 45, "forty-five": 45 };

/** "an hour" as "60 minutes", so a shift is one of the ways to say when and `landing` reads it like the rest. */
function shift(length: string, way: "later" | "earlier"): string {
  const l = length.toLowerCase().replace(/\s+/g, " ").trim(), half = / and a half$/.test(l), by = (n: number, unit: "days" | "minutes") => [n, unit, way].join(" ");
  if (/^(?:an? )?half (?:an )?hour$/.test(l)) return by(30, "minutes");
  const n = Number(/^\d+/.exec(l)?.[0] ?? NUM[/^(?:forty-?\s?five|[a-z]+)/.exec(l)?.[0] ?? ""] ?? 1);
  if (/day/.test(l)) return by(n, "days");
  if (/week/.test(l)) return by(n * 7, "days");
  return by((/hour|hr/.test(l) ? n * 60 : n) + (half ? 30 : 0), "minutes");
}

// "Do it again" has no time in it: "again" is a word that goes with one.
const isWhen = (s: string) => { const l = normalizeSpoken(hourSaid(s)).toLowerCase().trim(); return !/^(?:(?:again|too|also|and|the|at|on|for|from|in)\b\s*)*$/.test(l) && onlyWhen(/^\d{1,2}(?::\d{2})?$/.test(l) ? `at ${l}` : l, "2026-01-05"); };

/** His words with the asking taken off: "hey can you please move it to 8, thanks" is "move it to 8". */
export const tidyAsk = (raw: string): string => {
  let t = raw.trim().replace(/[.!?]+$/, "").replace(ASKED, "");
  for (let i = 0; i < 2; i++) t = t.replace(TAIL, "");
  return t.trim();
};
/** "My dinner with Marco" is dinner with Marco; the day and the clock in it stay, because they say which one (`eventsNamed`). */
const naming = (s: string) => s.trim().replace(/^(?:my|the|our)\s+/i, "");
const EVERY = /\b(?:from now on|going forward|for good|permanently|every (?:time|one|week)|each week)\b/i, JUST = /\b(?:just|only)\s+(?:this|the)\s+(?:one|once|time|week(?:'?s)?)\b|\bjust\s+(?:this once|once|this)\b|\bthis\s+(?:one|time)\s+only\b/i;

/** Which half is the thing and which is the time: the first "to" with nothing but a day or a clock behind it ("my flight to Boston to Friday"). */
function splitTo(rest: string): { query: string; when: string } | null {
  const cuts = [...rest.matchAll(/\s+(?:(?:up|back|out|over|down|ahead|forward)\s+)?(?:to|for|until|till)\s+/gi)];
  if (!cuts.length) return null;
  const at = (m: RegExpMatchArray) => ({ query: naming(rest.slice(0, m.index)), when: rest.slice(m.index! + m[0].length).trim() });
  const pure = cuts.find((m) => onlyWhen(normalizeSpoken(at(m).when).toLowerCase(), "2026-01-05"));
  const first = at(pure ?? cuts.find((m) => /\bto\s*$/i.test(m[0])) ?? cuts[0]!);
  // "Move my call for the roof" names no time at all, and "for" alone is part of a name.
  return !pure && !/\bto\s*$/i.test((cuts.find((m) => /\bto\s*$/i.test(m[0])) ?? cuts[0]!)[0]) ? null : first;
}

const CALLED_OFF = /^(?:it|that|this)(?:['\u2019]s|\s+(?:is|was|got|has been))\s+(?:now\s+|just\s+|officially\s+|been\s+)?(?:cancell?ed|called off|rained out)[.!]*$/i;
/** What the line changes on his calendar, or null. The day and the time are read later, against the event it names. */
/** Who did it, where he tells it as news. */
const WHOEVER = "(?:[Ii]|[Ww]e|[Tt]hey|[Hh]e|[Ss]he|[Cc]oach|(?:[Mm]y|[Tt]he|[Oo]ur)\\s+[a-z]+|[A-Z][a-z]+(?:\\s+[A-Z][a-z]+)?)", NOT_WHO = "(?!(?:i|we|he|she|they|it|that|this|these|those|who|what|when|which|if|has|have|had|is|are|was|were|be|been|get|got|just|already)\\b)";
export function readEventChange(raw: string): EventChange | null {
  if (raw.length > 240 || /\n/.test(raw.trim())) return null;
  let t = tidyAsk(raw);
  // "Remind me tomorrow practice got moved to 6" is something to be told tomorrow. It was read as a move of something called Remind Me Tomorrow (27 December 2026).
  if (/^(?:(?:and|also|then|please)\s+)*remind\s+me\b/i.test(t)) return null;
  const scope = EVERY.test(t) || new RegExp(`^(?:${MOVES}|cancel)\\s+(?:all|every)\\b`, "i").test(t) ? "all" as const : JUST.test(t) ? "one" as const : undefined;
  t = t.replace(EVERY, " ").replace(JUST, " ").replace(new RegExp(`^(${MOVES}|cancel)\\s+(?:all(?:\\s+of)?(?:\\s+(?:my|the))?|every)\\s+`, "i"), "$1 ").replace(/\s{2,}/g, " ").trim();
  // "Move it to Friday", "cancel that": the thing is the one just shown, and what it is moved to has to be a day or a clock ("change it to oat milk" is
  // its name). "Skip it", "drop it" and "scratch that" are never mind.
  const points = (c: EventChange) => !/^(?:it|that|this|them|those|these)$/i.test(c.query) || (c.kind === "move" ? /^\d+ (?:minutes|days) (?:later|earlier)$/.test(c.when) || isWhen(c.when) : /^(?:cancel|call off|take)\b/i.test(t) || CALLED_OFF.test(t));
  const out = <T extends EventChange>(c: T, stated = false): EventChange | null => (c.query && points(c) ? { ...c, ...(stated ? { stated: true as const } : {}), ...(scope ? { scope } : {}) } : null);

  // "Make it 8:30", "actually do that Friday": what the two of them were just on about, and with nothing before it, which one is asked.
  const it = /^(?:(?:no|nope|ok|okay|so|well|wait|actually|hmm+|um+|uh+|yeah|yes|and|but|then|maybe|let['\u2019]?s|just|also|sorry)[,.\s]+)*(?:make|do|have|try|put)\s+(it|that)\s+(?:(?:at|for|on|to)\s+)?(.+?)(?:\s+instead)?$/i.exec(t);
  if (it && isWhen(it[2]!)) return out({ kind: "move", query: it[1]!, when: it[2]! });
  // "Push practice back an hour", "start practice 30 minutes earlier", "practice is an hour later tomorrow".
  const by = new RegExp(`^(${MOVES}|start|make)\\s+(.+?)\\s+(?:(${LATER}|${SOONER})\\s+)?(?:by\\s+)?(${LENGTH})(?:\\s+(${LATER}|${SOONER}))?$`, "i").exec(t)
    ?? new RegExp(`^(${MOVES})\\s+(?:(${LATER}|${SOONER})\\s+)(.+?)\\s+(?:by\\s+)?(${LENGTH})$`, "i").exec(t)?.reduce((_a, _b, _i, m) => [m[0]!, m[1]!, m[3]!, m[2]!, m[4]!] as unknown as RegExpExecArray, null as unknown as RegExpExecArray);
  // "Push camp to next week" is to next week, and not a week later than "camp to next".
  if (by && !/\b(?:next|this|following)$/i.test(by[2]!)) {
    const way = by[3] ?? by[5] ?? (/^(?:push|bump|postpone|delay|put\s+off)$/i.test(by[1]!) ? "later" : null);
    if (way) return out({ kind: "move", query: naming(by[2]!), when: shift(by[4]!, new RegExp(`^(?:${LATER})$`, "i").test(way) ? "later" : "earlier") });
  }
  const news = new RegExp(`^(.+?)(?:\\s+(?:is|are|will be|starts|got|was)|['\\u2019]s)\\s+(${LENGTH})\\s+(later|earlier)(?:\\s+(.+))?$`, "i").exec(t);
  if (news && !/^(?:i|we|he|she|they|it)$/i.test(news[1]!)) return out({ kind: "move", query: naming(news[1]! + (news[4] ? " " + news[4] : "")), when: shift(news[2]!, news[3]!.toLowerCase() as "later" | "earlier") }, true);

  // "Practice is at 6 not 5", "dinner is at 7, not 6:30", "it's Thursday not Friday": the time that is right, and the one it is not.
  const not = /^(.+?)(?:\s+(?:is|are|will be|starts|start)|['\u2019]s)\s+(?:actually\s+|really\s+)?(?:at\s+|on\s+)?(.+?)\s*,?\s+(?:and\s+|but\s+)?(?:not|instead of|rather than)\s+(?:at\s+|on\s+)?(.+)$/i.exec(t);
  if (not && isWhen(not[2]!) && isWhen(not[3]!) && !/^(?:it|that|this)$/i.test(not[1]!)) return out({ kind: "move", query: naming(not[1]!), when: not[2]!.trim() }, true);
  // "Practice runs from 5 to 7": both ends said.
  const runs = /^(.+?)(?:\s+(?:is|runs|goes|will be|lasts|starts)|['\u2019]s)\s+(?:now\s+)?from\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon)\s*(?:to|-|until|till)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight)(?:\s+(.+))?$/i.exec(t);
  if (runs && !/^(?:i|we|he|she|they|it|that|this)$/i.test(runs[1]!) && (!runs[4] || isWhen(runs[4]))) return out({ kind: "move", query: naming(runs[1]! + (runs[4] ? " " + runs[4] : "")), when: `${runs[2]} to ${runs[3]}` }, true);

  // "Move X to Y", "change the time of X to Y", "move up X to 4".
  const ask = new RegExp(`^(?:${MOVES})\\s+(?:(?:up|back|out)\\s+)?(?:the\\s+(?:time|date|day)\\s+(?:of|for)\\s+)?(.+)$`, "i").exec(t);
  if (ask) { const s = splitTo(ask[1]!); return s ? out({ kind: "move", ...s }) : null; }
  const make = /^make\s+(.+?)\s+(?:at\s+|on\s+|start at\s+|be at\s+)?((?:\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.?|p\.m\.?)?|noon|midnight)(?:\s+.*)?)$/i.exec(t);
  // "Make the camp project due March 1" ends on a date, and its 1 is no hour.
  if (make && !/^(?:it|that|this|a|an|sure|time|\d)\b|\b(?:due|jan\w*|feb\w*|mar(?:ch)?|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)$/i.test(make[1]!) && onlyWhen(normalizeSpoken(make[2]!).toLowerCase(), "2026-01-05")) return out({ kind: "move", query: naming(make[1]!), when: make[2]!.trim() });

  // "The report can wait till Monday" is an order all the same.
  const wait = /^(.+?)\s+(?:can|could)\s+(?:probably\s+|just\s+)?wait\s+(?:until|till|for|to)\s+(.+)$/i.exec(t);
  if (wait && !/^(?:i|we|you|he|she|they|who|what|which)$/i.test(wait[1]!) && isWhen(wait[2]!)) return out({ kind: "move", query: naming(wait[1]!), when: wait[2]! });

  // Told as news.
  const told = new RegExp(`^(.+?)(?:\\s+(?:has been|have been|had been|was|were|is|are|got|gets|is being|is getting)|['\\u2019]s(?:\\s+been)?)\\s+(?:just\\s+|now\\s+|been\\s+)?(?:${MOVED})\\s+(.+)$`, "i").exec(t);
  if (told) { const s = splitTo("x " + told[2]!.replace(/^(?=(?:up|back|out|over)?\s*(?:to|for|until|till)\b)/i, "")); return s ? out({ kind: "move", query: naming(told[1]! + s.query.replace(/^x\b/, "")), when: s.when }, true) : null; }
  const did = new RegExp(`^${WHOEVER}\\s+(?:just\\s+|already\\s+)?(?:${MOVED})\\s+(.+)$`).exec(t);
  if (did) { const s = splitTo(did[1]!); if (s) return out({ kind: "move", ...s }, true); }
  // "Practice moved to 6": the same news with no "is" in it.
  const went = new RegExp(`^${NOT_WHO}(.+?)\\s+(?:just\\s+|already\\s+)?(?:${MOVED})\\s+(?:(?:up|back|out|over)\\s+)?(?:to|until|till)\\s+(.+)$`, "i").exec(t);
  if (went && isWhen(went[2]!)) return out({ kind: "move", query: naming(went[1]!), when: went[2]!.trim() }, true);
  if (did) return null;
  const now = /^(.+?)(?:\s+(?:is|are|will be|starts|start)|['\u2019]s)\s+now\s+(?:at\s+|on\s+|from\s+)?(.+)$/i.exec(t) ?? (/\bnow[.!]*$/i.test(raw.trim()) ? /^(.+?)\s+(?:is|are|will be|starts|start)\s+(?:at\s+|on\s+|from\s+)?(.+?)(?:\s+now)?$/i.exec(t) : null) ?? /^(.+?)(?:\s+(?:is|are|will be|starts|start)|['\u2019]s)\s+(?:at\s+|on\s+|from\s+)?(.+?)\s+instead(?:\s+of\s+.+)?$/i.exec(t);
  if (now && onlyWhen(normalizeSpoken(now[2]!).toLowerCase(), "2026-01-05")) return out({ kind: "move", query: naming(now[1]!), when: now[2]!.trim() }, true);

  const cancel = /^(?:cancel|call off|scratch|scrap|nix|skip|drop(?!\s+off\b)|kill|axe)\s+(.+)$/i.exec(t) ?? /^take\s+(.+?)\s+off\s+(?:of\s+)?(?:my\s+|the\s+)?(?:calendar|schedule)$/i.exec(t);
  if (cancel) return out({ kind: "cancel", query: naming(cancel[1]!.replace(/\s+(?:from|on|off)\s+(?:my\s+|the\s+)?(?:calendar|schedule)$/i, "")) }, /^(?:skip|drop|kill|axe)/i.test(t));
  const off = /^(.+?)(?:\s+(?:is|was|are|were|has been|have been|got|gets)|['\u2019]s(?:\s+been)?)\s+(?:now\s+|officially\s+|been\s+)?(?:cancell?ed|called off|scrapped|rained out|off)(?:\s+(.+))?$/i.exec(t);
  if (off && (CALLED_OFF.test(t) || !/^(?:i|we|he|she|they|it|that|this|who|what|when|if)\b/i.test(off[1]!))) return out({ kind: "cancel", query: naming(off[1]! + (off[2] ? " " + off[2] : "")) }, true);
  // "Kim cancelled practice", "practice cancelled tomorrow".
  const dropped = new RegExp(`^${WHOEVER}\\s+(?:(?:just|already|had\\s+to)\\s+)*(?:cancell?ed|called\\s+off|scrapped)\\s+(?!on\\b)(.+)$`).exec(t);
  if (dropped) return out({ kind: "cancel", query: naming(dropped[1]!) }, true);
  const gone = new RegExp(`^${NOT_WHO}(.+?)\\s+(?:just\\s+|already\\s+)?(?:cancell?ed|called\\s+off|rained\\s+out)(?:\\s+on\\s+(?:me|us))?(?:\\s+(?:(?:on|for)\\s+)?(.+))?$`, "i").exec(t);
  if (gone && (!gone[2] || isWhen(gone[2]))) return out({ kind: "cancel", query: naming(gone[1]! + (gone[2] ? ` ${gone[2]}` : "")) }, true);
  const none = /^(?:there(?:['\u2019]s|\s+is|\s+isn['\u2019]?t)\s+|(?:i|we)\s+(?:have|don['\u2019]?t\s+have|no longer have)\s+)?(?:no\s+(?:more\s+)?|any\s+|a\s+)?(.+)$/i.exec(t);
  if (none && !/^(?:no|any)\s+(?:more\s+)?(?:reminders?|alerts?|notifications?)\b/i.test(t) && /^(?:no\s+(?!,)|there(?:['\u2019]s|\s+is)\s+no\s|there\s+isn|(?:i|we)\s+(?:have\s+no\s|don['\u2019]?t\s+have\s|no longer have\s))/i.test(t)) return out({ kind: "cancel", query: naming(none[1]!) }, true);
  return null;
}

/** "Actually 5:30", "no, make it Thursday", "not 5, 6", "I said 6": said right after a move, the same event again. The day or time, or null. */
export function readMoveAgain(raw: string): string | null {
  const said = raw.trim().replace(/[.!?]+$/, ""), not = /^(?:(?:no|actually|sorry|wait|oh)\b[,.]?\s*)*not\s+(?:at\s+|on\s+)?(.+?)\s*[,.;]\s*(?:it['\u2019]?s\s+|i (?:said|meant)\s+)?(?:at\s+|on\s+)?(.+)$/i.exec(said) ?? /^(?:(?:no|actually|sorry|wait|oh)\b[,.]?\s*)*(?:i (?:said|meant)\s+)?(?:at\s+|on\s+)?()(.+?)\s*,?\s+not\s+(?:at\s+|on\s+)?(.+)$/i.exec(said);
  if (not) { const [right, wrong] = not[3] === undefined ? [not[2]!, not[1]!] : [not[2]!, not[3]!]; return isWhen(right) && isWhen(wrong) ? right.trim() : null; }
  const meant = /^i said\s+(?:to\s+|at\s+|for\s+|on\s+)?(.+)$/i.exec(said);
  if (meant) return isWhen(meant[1]!) ? meant[1]!.trim() : null;
  const m = /^(?:(?:actually|no|wait|sorry|oh)\b,?\s*)+(?:make (?:it|that)\s+|move it\s+|i meant\s+)?(?:to\s+|at\s+|for\s+)?(.+)$|^(?:make (?:it|that)|i meant)\s+(?:to\s+|at\s+|for\s+)?(.+)$/i.exec(raw.trim().replace(/[.!?]+$/, ""));
  const when = (m?.[1] ?? m?.[2])?.trim();
  if (!when || when.split(/\s+/).length > 5) return null;
  if (/^\d{1,2}(?::\d{2})?$/.test(when)) return when;
  const by = new RegExp(`^(${LENGTH})\\s+(later|earlier)$`, "i").exec(when);
  if (by) return shift(by[1]!, by[2]!.toLowerCase() as "later" | "earlier");
  const left = when.replace(/\b(?:\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m|p\.m)?|today|tonight|tomorrow|next|this|morning|afternoon|evening|noon|midnight|at|on|(?:sun|mon|tues|wednes|thurs|fri|satur)day|sun|mon|tue|wed|thu|fri|sat)\b/gi, "").trim();
  return left === "" ? when : null;
}

/** "Cancel everything Friday", "clear my schedule tomorrow": the day it names, never one thing called Everything. */
export function readCancelDay(raw: string, today: string): string | null {
  const m = /^(?:please\s+)?(?:cancel|clear|call off|wipe)\s+(?:out\s+)?(?:everything|all(?:\s+of)?(?:\s+my)?(?:\s+(?:events|meetings|plans|appointments))?|my\s+(?:whole\s+|entire\s+)?(?:day|schedule|calendar|plans))\s*(?:on|for|i have|i've got)?\s+(.+)$/i.exec(raw.trim().replace(/[.!?]+$/, ""));
  // "Take Friday off my calendar", "clear my Friday": nothing is named but the day.
  const bare = m ? null : /^(?:please\s+|can\s+you\s+|could\s+you\s+)*(?:take|get|clear|wipe)\s+(?:out\s+|off\s+)?(?:my\s+|all\s+of\s+)*(.+?)(\s+off\s+(?:of\s+)?(?:my\s+|the\s+)?(?:calendar|schedule)|\s+out)?$/i.exec(raw.trim().replace(/[.!?]+$/, ""));
  if (!m && !(bare && (bare[2]?.trim().toLowerCase().startsWith("off") || /^(?:please\s+|can\s+you\s+|could\s+you\s+)*(?:clear|wipe)\b/i.test(raw)) && onlyWhen(normalizeSpoken(bare[1]!).toLowerCase(), today))) return null;
  const said = normalizeSpoken((m ?? bare)![1]!).toLowerCase(), w = readWhen(said, today);
  // "Clear my schedule this afternoon" is the afternoon (readCancelPart). It took the whole day, the doctor that morning with it.
  if (readPart(said)) return null;
  return w.day && !w.day.past && !w.time ? w.day.iso : null;
}

/** "Clear my afternoon tomorrow", "free up Friday morning": a part of one day. "which": he named no day at all ("clear my schedule"). */
export function readCancelPart(raw: string, today: string): { day: string; from: string; to: string; label: string } | "which" | null {
  const m = /^(?:please\s+|can you\s+|could you\s+)*(?:cancel|clear|call off|wipe|free up|open up)\s+(?:out\s+|up\s+)?(.+)$/i.exec(raw.trim().replace(/[.!?]+$/, ""));
  if (!m) return null;
  if (/^(?:my\s+)?(?:whole\s+|entire\s+)?(?:schedule|calendar)$/i.test(m[1]!)) return "which";
  const said = normalizeSpoken(m[1]!).toLowerCase().replace(/^(?:everything|all(?:\s+of)?(?:\s+my)?(?:\s+(?:events|meetings|plans|appointments))?|the rest)\s+(?:of\s+|for\s+|on\s+|in\s+)?/, ""), part = readPart(said), freed = /\b(?:free|open)\s+up\b/i.test(raw);
  if (!part && !freed) return null;
  const left = said.replace(/\b(?:my|the|this|that|all|of|on|in|for|whole|entire|rest|schedule|calendar|plans|day)\b/g, " ").replace(/\b(?:morning|afternoon|evening|night|tonight)\b/g, " ").replace(/\s+/g, " ").trim();
  const w = readWhen(left, today), day = left ? (onlyWhen(left, today) && w.day && !w.day.past && !w.time ? w.day.iso : null) : part ? today : null;
  return day ? { day, from: part?.from ?? "00:00", to: part?.to ?? "24:00", label: part?.label ?? "Day" } : null;
}

export interface MoveDay { day: string; /** "60 minutes later", as landing() reads it. */ by?: string; to?: string; part?: string; from?: string; till?: string }
/** "Push everything tomorrow back an hour", "move all of Friday to Monday": a day's worth, moved together. */
export function readMoveDay(raw: string, today: string): MoveDay | null {
  const t = raw.trim().replace(/[.!?]+$/, "").replace(/^(?:please\s+|can you\s+|could you\s+)+/i, "");
  const m = /^(?:push|move|shift|bump|slide|delay|reschedule)\s+(?:back\s+)?(everything|all(?:\s+of)?|my\s+(?:whole|entire)\s+(?:day|schedule|calendar)|my\s+(?:day|schedule|calendar)|the\s+(?:whole|entire)\s+day)\s*(?:my\s+)?(?:(?:events|meetings|appointments|plans|stuff)\s*)?(?:on\s+|for\s+|from\s+|i have\s+)?(.*)$/i.exec(t);
  if (!m) return null;
  const rest = normalizeSpoken(m[2]!).toLowerCase().trim(), part = readPart(rest);
  const by = new RegExp(`\\s*\\b(?:(back|out|down|later|up|forward|ahead|earlier)\\s+)?(?:by\\s+)?(${LENGTH})(?:\\s+(later|earlier|back|forward|up|ahead))?$`, "i").exec(rest);
  if (by && (by[1] || by[3] || /\bby\b/.test(by[0]))) {
    const word = (by[3] ?? by[1] ?? "later").toLowerCase(), way = /^(?:earlier|up|forward|ahead)$/.test(word) ? "earlier" : "later", said = rest.slice(0, by.index).replace(/\b(?:morning|afternoon|evening|night)\b/g, " ").trim(), w = readWhen(said, today);
    if (said && !onlyWhen(said, today)) return null;
    const day = said ? (w.day && !w.day.past ? w.day.iso : null) : today;
    return day ? { day, by: shift(by[2]!, way), ...(part ? { part: part.label, from: part.from, till: part.to } : {}) } : null;
  }
  const to = /^(.*?)\s*\bto\s+(.+)$/.exec(rest);
  if (!to || (to[1] && !onlyWhen(to[1], today)) || !onlyWhen(to[2]!, today)) return null;
  const from = to[1] ? readWhen(to[1], today).day : { iso: today, past: false }, there = readWhen(to[2]!, today);
  return from && !from.past && there.day && !there.day.past && !there.time && there.day.iso !== from.iso ? { day: from.iso, to: there.day.iso } : null;
}

/** One of his events, on the day his words mean. `named`: he said that day, so which one of a repeat is known. */
export interface NamedEvent { ev: EventItem; on: string; named: boolean }
const FILLER = new Set(["it", "them", "those", "these", "is", "be", "my", "the", "that", "this", "our", "a", "an", "thing", "event", "appointment", "appt", "one", "with", "w", "for", "at", "on", "of", "from", "about", "to", "in", "and", "next", "time", "clock", "o'clock", "up", "his", "her", "their"]);
const repeats = (e: EventData) => !!e.recurrence && e.recurrence !== "none";
/** A word of his is in the name when a word there is it or opens with it. "It" is not in "with", and "ball" is in "Baseball". */
const inName = (title: string, x: string) => title.split(/[^a-z0-9']+/).some((w) => w === x || (x.length > 2 && w.startsWith(x))) || (x.length > 3 && (title.includes(x) || title.includes(x.replace(/s$/, ""))));
/** The events ahead that his words name, the soonest first. A day or a clock in the words is which one, not part of its name. */
export function eventsNamed(query: string, events: readonly EventItem[], today: string): NamedEvent[] {
  const lower = normalizeSpoken(query).toLowerCase().replace(/['\u2019]s\b/g, "");
  const w = readWhen(/^\d{1,2}(?::\d{2})?$/.test(lower.trim()) ? `at ${lower.trim()}` : lower, today), day = w.day && !w.day.past ? w.day.iso : null;
  const strip = (skipDay: boolean) => [w.time?.text, skipDay ? null : w.day?.text].reduce<string>((t, span) => (span ? t.replace(span, " ") : t), lower)
    .split(/[^a-z0-9']+/).filter((x) => x.length > 1 && !FILLER.has(x));
  const find = (day: string | null, words: string[]): NamedEvent[] => {
    if (!words.length && !day && !w.time) return [];
    return events.flatMap((ev) => {
      const on = day ? (occursOn(ev.data, day) ? day : null) : repeats(ev.data) ? nextOccurrence(ev.data, today) : ev.data.date >= today ? ev.data.date : null;
      if (!on || (w.time && ev.data.start !== w.time.hhmm && ev.data.start !== w.time.other?.hhmm)) return [];
      const title = ev.data.title.toLowerCase().replace(/['\u2019]s\b/g, "");
      return words.every((x) => inName(title, x)) ? [{ ev, on, named: !!day }] : [];
    }).sort((a, b) => (a.on + a.ev.data.start).localeCompare(b.on + b.ev.data.start));
  };
  const hits = find(day, strip(false));
  // "Friday" may be in its name ("Friday Night Lights"), and then it is not the day at all.
  const all = hits.length || !day ? hits : find(null, strip(true));
  return /\bnext\b/.test(lower) && !day ? all.slice(0, 1) : all;
}

export interface Slot { date: string; start: string; end?: string }

/** "Move it to four", "to five thirty": what stands where a time goes is one, said as a word or not. */
export const hourSaid = (when: string): string => (/^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?!\s+(?:minutes?|mins?|hours?|days?|weeks?|months?)\b)/i.test(when.trim()) ? `at ${when.trim()}` : when);

/** Where the event lands: the day and time the words give, the rest kept as it was, its length kept. null when the words name neither,
 *  or the kept length would run past midnight. AM or PM he did not say is the one nearest where it was. */
export function landing(e: Pick<EventData, "date" | "start" | "end">, when: string, today: string): Slot | null {
  const lower = normalizeSpoken(hourSaid(when)).toLowerCase().trim(), len = e.end ? minutesBetween(e.start, e.end) : 0;
  const by = /^(\d+) (minutes|days) (later|earlier)$/.exec(lower);
  if (by) {
    const n = Number(by[1]) * (by[3] === "later" ? 1 : -1);
    if (by[2] === "days") return { date: addDays(e.date, n), start: e.start, ...(e.end ? { end: e.end } : {}) };
    return isAllDay(e) || !shiftFitsDay(e.start, e.end, n) ? null : { date: e.date, start: addMinutes(e.start, n), ...(e.end ? { end: addMinutes(e.end, n) } : {}) };
  }
  if (/^(?:the )?(?:next|following) week(?: same time)?$/.test(lower)) return { date: addDays(e.date, 7), start: e.start, ...(e.end ? { end: e.end } : {}) };
  const w = readWhen(/^(?:from\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*(?:-|to|until|till)\s*(?:\d|noon|midnight)/.test(lower) ? "meeting from " + lower.replace(/^from\s+/, "") : /^\d{1,2}(?::\d{2})?(?!\d|\/|(?:st|nd|rd|th)\b)/.test(lower) ? "at " + lower : lower, today);
  const day = w.day && !w.day.past ? w.day.iso : null;
  if (!day && !w.time) return null;
  const from = Number(e.start.slice(0, 2)) * 60 + Number(e.start.slice(3)), mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  // Near where it was, and not in the middle of the night unless that is where it was. Six is the evening for what is well into the morning.
  const cost = (t: string) => Math.abs(mins(t) - from) + ((mins(t) < 360 || mins(t) >= 1290) && from >= 420 ? 600 : mins(t) < 420 && from >= 480 ? 250 : 0);
  const t = !w.time ? null : w.time.other && cost(w.time.other.hhmm) < cost(w.time.hhmm) ? w.time.other : w.time;
  // "Tomorrow morning" for something in the evening is a new time he has not said yet.
  const part = /\b(morning|afternoon|evening|night)\b/.exec(lower)?.[1];
  if (!t && part && part !== (from < 720 ? "morning" : from < 1020 ? "afternoon" : part === "night" ? "night" : "evening")) return null;
  const date = day ?? e.date, start = t?.hhmm ?? e.start;
  if (t?.end) return { date, start, end: t.end };
  if (!e.end) return { date, start };
  return shiftFitsDay(start, start, len) ? { date, start, end: addMinutes(start, len) } : null;
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Thu, Dec 24, 7:00 PM": the day and its 12-hour time, as the card and the receipt say it. */
export function slotWords(s: { date: string; start: string; end?: string }): string {
  const [y, m, d] = s.date.split("-").map(Number);
  const day = new Date(y!, (m ?? 1) - 1, d ?? 1);
  const t = fmtTime(s.start);
  return `${DOW[day.getDay()]}, ${MON[day.getMonth()]} ${day.getDate()}, ${isAllDay(s) ? "All Day" : `${t.time} ${t.ap}`}`;
}
