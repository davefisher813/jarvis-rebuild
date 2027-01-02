// WHAT HE SAYS ABOUT MONEY HE JUST WROTE DOWN (2 January 2027). "That was for the team", "it was at Home Depot, not Lowes", "that was
// yesterday", "45, not 40", right under a purchase, is about that purchase. It was answered "Got it" and kept nowhere.
//
// Pure: the words only. Which purchase it is, and what is done to it, is settled by the caller (oneThing.ts, aboutSpend).
import { daysIn, onlyWhen } from "../paste/when";

export type SpendFix = { for: string } | { at: string; not?: string } | { on: string } | { cents: number };

const LEAD = "^(?:(?:oh|and|also|ok|okay|so|actually|no|wait|sorry|fyi|btw|well|but)[,\\s]+)*";
const WAS = "(?:(?:(?:it|that|this|those|they)\\s+(?:was|were|is|went)|(?:it|that)['\\u2019]?s|was|i\\s+(?:got|bought|spent)\\s+(?:it|that|them))\\s+(?:all\\s+|mostly\\s+|actually\\s+|really\\s+)?)";
const TAIL = "(?:[,\\s]+(?:though|btw|by\\s+the\\s+way|actually|please))*[.!\\s]*$";
const FOR = new RegExp(`${LEAD}${WAS}?for\\s+(\\S.*?)${TAIL}`, "i");
const AT = new RegExp(`${LEAD}${WAS}(?:at|from)\\s+(\\S.*?)(?:,?\\s+(?:and\\s+)?not\\s+(?:at\\s+|from\\s+)?(\\S.*?))?${TAIL}`, "i");
const NAMED = new RegExp(`${LEAD}${WAS}?(?:at\\s+|from\\s+)?(\\S.*?),?\\s+(?:and\\s+)?not\\s+(?:at\\s+|from\\s+)?(\\S.*?)${TAIL}`, "i");
const DAY = new RegExp(`${LEAD}${WAS}(?:on\\s+)?(\\S.*?)${TAIL}`, "i");
const SUM = new RegExp(`${LEAD}${WAS}?\\$?\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)(?:\\s*(?:dollars|bucks))?,?\\s+(?:and\\s+)?not\\s+\\$?\\s?\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s*(?:dollars|bucks))?${TAIL}`, "i");
/** "For real", "for now", "for free": ways of talking, and nothing money was spent on. */
const NO_THING = /^(?:real|now|free|sure|good|ever|once|nothing|what|why|that|this|it|me\s+to|a\s+(?:while|minute|sec|second))\b/i;

/** What a line under a purchase changes about it, or null. `today` is the day it is said on. */
export function readSpendFix(raw: string, today: string): SpendFix | null {
  const t = raw.trim();
  if (!t || t.length > 120 || /[?\n]/.test(t)) return null;
  const sum = SUM.exec(t);
  if (sum) { const cents = Math.round(Number(sum[1]!.replace(/,/g, "")) * 100); return cents > 0 ? { cents } : null; }
  const day = DAY.exec(t)?.[1];
  if (/^yesterday$/i.test(day ?? "")) return { on: dayBefore(today) };
  // "That was on Thursday", said on a Saturday, is the Thursday gone by.
  const gone = (w: string): string | undefined => daysIn(w, today, true).filter((d) => d.iso <= today).at(-1)?.iso;
  if (day && onlyWhen(day.toLowerCase(), today)) { const on = gone(day.toLowerCase()) ?? gone(`last ${day.toLowerCase()}`); return on ? { on } : null; }
  const what = FOR.exec(t)?.[1];
  if (what) return NO_THING.test(what) || onlyWhen(what.toLowerCase(), today) || /^\$?\d[\d,.]*$/.test(what) ? null : { for: what.replace(/^(?:some|the|my|our|an?)\s+(?=\S)/i, (m) => (/^(?:the|my|our)\s/i.test(m) ? m : "")) };
  const at = AT.exec(t);
  if (at) return { at: bare(at[1]!), ...(at[2] ? { not: bare(at[2]) } : {}) };
  const named = NAMED.exec(t);
  return named && !/\d/.test(named[2]!) ? { at: bare(named[1]!), not: bare(named[2]!) } : null;
}
const bare = (s: string): string => s.replace(/^(?:the|my|our|an?)\s+/i, "").trim();
const dayBefore = (d: string): string => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() - 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
