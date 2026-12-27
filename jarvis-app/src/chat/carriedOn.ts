// "AND MONDAY?" (Dave's order, 26 December 2026: "It resolves references ... from context"). He asked one thing, and the next line is the same question
// with one part of it changed: the day, the hour, the person or the thing. It is asked again whole, with that part put in, so it is answered as what it
// is. "What did I spend this week?" and then "and last week?" was answered with last week's calendar, "and Tuesday" was saved as a task called Tuesday.
//
// Pure. What was asked is read from the conversation, not from this phone's memory of it, so it carries on from a phone to a computer.
import type { ChatMessage } from "./ChatService";
import type { Person } from "../people/types";
import { readSpan } from "./askSpan";
import { looksLikeQuestion } from "./answers";
import { readQuestion } from "../capture/intent";
import { addDays, todayISO } from "../schedule/calendar";
import { matchTime } from "../paste/when";
import { normalizeSpoken } from "../paste/spoken";
import { nameWords, peopleSaid } from "./records/who";

const LEAD = /^(?:(?:ok(?:ay)?|so|and|or|also|then|but|now|yeah|cool|great|got it|thanks|hmm+|oh)[,\s]+)*(?:(?:and|or|then|also)\s+)?(?:(?:what|how)\s+about|what\s+if\s+it(?:'?s|\s+is)|same\s+(?:thing\s+)?(?:for|with|on)|(?:and\s+)?(?:for|on))?\s*/i;
const TIES = /^(?:(?:ok(?:ay)?|so|yeah|cool|great|got it|thanks|hmm+|oh)[,\s]+)*(?:and|or|then|also|what\s+about|how\s+about|same\s+(?:thing\s+)?(?:for|with|on)|what\s+if)\b/i;
/** How many of his lines back, and how long ago, a question can still be carried on. */
const LINES = 6, FOR_MS = 30 * 60_000;

const NUM = "\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|(?:a )?few|(?:a )?couple(?: of)?", DAYS = "(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?s?", MONTHS = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
/** Every way a day or a stretch of them is said, with the little word in front of it. */
const DAY = new RegExp(`(?:\\b(?:on|for|in|during|over|from|since|by|of)\\s+)?(?:\\b(?:the|my|all(?:\\s+of)?)\\s+)?(?:\\b(?:day\\s+(?:before|after)\\s+(?:yesterday|tomorrow)|(?:rest|end|start|beginning)\\s+of\\s+(?:the\\s+|this\\s+|next\\s+)?(?:day|week|month|year)|(?:(?:this|next|last|past|coming|previous|following|upcoming)\\s+)?(?:${NUM})\\s+(?:days?|weeks?|months?|years?)(?:\\s+ago)?|(?:(?:this|next|last|past|coming|previous|following|upcoming|the)\\s+)?(?:${DAYS}|week(?:end)?|month|year|quarter)(?:'s)?|today|tonight|tomorrow|yesterday|${MONTHS}\\.?(?:\\s+(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?)?(?:,?\\s+20\\d\\d)?|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?|(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th))\\b)(?:\\s+(?:morning|afternoon|evening|night|so far|to date))?(?:\\s+(?:to|through|until|and|-)\\s+(?:the\\s+)?(?:${DAYS}|${MONTHS}\\s+\\d{1,2}|\\d{1,2}(?:st|nd|rd|th)?)\\b(?!:))?`, "i");
/** A part of a day by itself: "and in the morning?" */
const PART = /^(?:in\s+the\s+|this\s+)?(?:morning|afternoon|evening|night)$/i;
const BESIDE = /^(?:on\s+|for\s+)?(?:the\s+)?(?:(day|week|month|weekend)\s+(after|before)(?:\s+(?:that|it))?|(next|following|previous|prior)\s+(day|week|month|weekend))$/i;

const straight = (s: string) => s.replace(/[\u2018\u2019]/g, "'").trim();
const bare = (s: string) => straight(s).replace(/[?.!\s]+$/, "").trim();
const tidy = (s: string) => s.replace(/\s{2,}/g, " ").replace(/\s+([?.!,])/g, "$1").trim();
/** Does it read as nothing but a day? */
export const onlyDay = (s: string, today: string): boolean => { const m = DAY.exec(s); return !!m && m[0].trim().length === s.trim().length && !!readSpan(normalizeSpoken(s).toLowerCase(), today); };
const lead = (d: string) => (/^(?:on|for|in|during|over|from|since|by|of|the week|today|tonight|tomorrow|yesterday|this|next|last|past|rest|end|day)\b/i.test(d) ? d : /^(?:the\s+)?(?:\d|sun|mon|tue|wed|thu|fri|sat|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(d) ? `on ${d}` : d);
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const said = (iso: string) => `${MONTH[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}`;

/** The question with one part of it changed for what he says now. Null: what he says is no part of it. */
export function changedTo(asked: string, now: string, today: string, people: readonly Person[]): string | null {
  const q = bare(asked), t = bare(now), tied = TIES.test(t) || /\?\s*$/.test(now), part = t.replace(LEAD, "").trim();
  if (!part || part.length > 60) return null;
  const low = normalizeSpoken(part).toLowerCase(), was = DAY.exec(q), span = readSpan(normalizeSpoken(q).toLowerCase(), today, { past: /\b(?:did|was|were|spent?|had|went|made|have i|last)\b/i.test(q) });
  const swap = (d: string) => tidy(was ? `${q.slice(0, was.index)} ${lead(d)} ${q.slice(was.index + was[0].length)}` : `${q} ${lead(d)}`) + "?";
  // "And the day after?" stands on the day he had just asked about.
  const beside = BESIDE.exec(part);
  if (beside && !/\b(?:tomorrow|yesterday)\b/i.test(part)) {
    const unit = (beside[1] ?? beside[4]!).toLowerCase(), back = /before|prev|prior/i.test(beside[2] ?? beside[3]!), from = span?.from ?? today, to = span?.to ?? today;
    if (unit === "day") return swap(said(back ? addDays(from, -1) : addDays(to, 1)));
    if (unit === "week") { const long = from === to ? 7 : Math.max(7, Math.round((Date.parse(`${to}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / 86_400_000) + 1), a = back ? addDays(from, -long) : from === to ? addDays(from, 7) : addDays(to, 1); return from === to ? swap(said(a)) : swap(`from ${said(a)} to ${said(addDays(a, 6))}`); }
    return null;
  }
  if (!tied) return null;
  if (onlyDay(part, today)) return swap(part);
  // "And at 6?", "and in the morning?": the same day at another hour.
  const clock = matchTime(low, true), had = matchTime(normalizeSpoken(q).toLowerCase(), true);
  if (PART.test(part)) return tidy(`${q.replace(/\s+(?:in\s+the\s+|this\s+)?(?:morning|afternoon|evening|night)\b/i, "")} ${/^(?:in|this)/i.test(part) ? part : `in the ${part}`}`) + "?";
  if (clock && !low.replace(clock.text, "").replace(/\b(?:at|around|by)\b/g, "").trim() && (had || was)) {
    const at = had ? q.toLowerCase().indexOf(had.text) : -1, put = /^(?:at|around|by|from)\b/i.test(part) ? part : `at ${part}`;
    return tidy(at >= 0 ? `${q.slice(0, at)} ${put} ${q.slice(at + had!.text.length)}` : `${q} ${put}`) + "?";
  }
  // "And Tuesday at 5?"
  const both = DAY.exec(part);
  if (both && clock && !low.replace(both[0].toLowerCase(), " ").replace(clock.text, " ").replace(/\b(?:at|on|around)\b/g, "").trim()) {
    const at = had ? q.toLowerCase().indexOf(had.text) : -1, q2 = at >= 0 ? `${q.slice(0, at)}${q.slice(at + had!.text.length)}` : q, w2 = DAY.exec(q2);
    return tidy(w2 ? `${q2.slice(0, w2.index)} ${part} ${q2.slice(w2.index + w2[0].length)}` : `${q2} ${part}`) + "?";
  }
  // "And Marco?" for Kim: one of his people for another.
  const who = peopleSaid(low, people), of = peopleSaid(q.toLowerCase(), people);
  if (who.length === 1 && of.length === 1 && !low.replace(/'s\b/g, "").split(/\s+/).some((x) => !nameWords(who[0]!).includes(x))) {
    const words = nameWords(of[0]!), run = new RegExp(`(?<![\\w])(?:${words.map((x) => x.replace(/[^\w'-]/g, "")).filter(Boolean).join("|")})(?:\\s+(?:${words.map((x) => x.replace(/[^\w'-]/g, "")).filter(Boolean).join("|")}))*(?![\\w])`, "i");
    // His own word for them: "Marco" is on his calendar where "Marco Diaz" is not.
    return run.test(q) ? tidy(q.replace(run, part.replace(/'s$/i, ""))) + "?" : null;
  }
  // "How much did I spend on gas this month?" and then "and food?": the thing at the end of it.
  const thing = /^(.*\b(?:on|about|for|with|from|to|at|of)\s+)(?!(?:my|the|our)\s+(?:calendar|schedule|list)\b)(.+)$/i.exec(was ? tidy(q.slice(0, was.index) + q.slice(was.index + was[0].length)) : q);
  if (thing && thing[2]!.split(/\s+/).length <= 4 && part.split(/\s+/).length <= 3 && !looksLikeQuestion(part) && !readQuestion(part) && !/^(?:call|text|email|buy|get|add|put|move|cancel|delete|remind|pay|send|make|book|find|show|tell|ask|note|log|set|clean|fix|wash|pick|order|do|go)\b/i.test(part)) return tidy(`${thing[1]}${part.replace(/^(?:on|about|for|with|from|to|at)\s+/i, "")}${was ? ` ${was[0].trim()}` : ""}`) + "?";
  return null;
}

/** His line as the whole question it stands for. `before`: the conversation up to it. */
export function carriedOn(text: string, before: readonly ChatMessage[], people: readonly Person[], now: number): string | null {
  const t = text.trim();
  if (!t || t.length > 80 || /\n/.test(t) || (!TIES.test(t) && !/\?\s*$/.test(t) && !BESIDE.test(bare(t)))) return null;
  const today = todayISO(new Date(now)), asks = (s: string) => looksLikeQuestion(s) || readQuestion(s), mine = before.filter((m) => m.data.role === "user"), steps: string[] = [];
  for (const m of [...mine].reverse().slice(0, LINES)) {
    if (now - Date.parse(m.data.ts) > FOR_MS) return null;
    const s = m.data.text.trim();
    // "And Tuesday?" under "and Monday?" carries on the same question.
    if (TIES.test(s) || (/\?\s*$/.test(s) && s.split(/\s+/).length <= 3 && !/^(?:what|who|when|where|how|why|which|is|are|am|do|does|did|can|will|should|any)\b/i.test(s))) { steps.unshift(s); continue; }
    if (!asks(s)) return null;
    let q: string | null = s;
    for (const step of [...steps, t]) { q = changedTo(q!, step, today, people); if (!q) return null; }
    return q;
  }
  return null;
}
