// HIS NEXT LINE ANSWERS THE QUESTION WHEN IT IS ONLY WHAT WAS ASKED FOR (26 December 2026). "What Time?" and he says "9am"; "Pay Who?" and he says
// "Marco"; "What Should the Task Say?" and he says "call Henry". Anything else he says is said for itself, and the question stays where it is: what he
// says is never taken for an answer to something he has moved on from. Pure.
import type { Ask } from "./ask";
import { readChatter } from "./chatter";
import { saidHowOften } from "./howOften";
import { readNeverMind, readUndo } from "./readLine";
import { looksLikeQuestion } from "./answers";
import { normalizeSpoken } from "../paste/spoken";
import { onlyWhen } from "../paste/when";

const NAME = /^(?:(?:to|for|with|it'?s|that'?s)\s+)?((?:my\s+|the\s+)?[A-Za-z][\w'\u2019.-]*(?:\s+[A-Za-z][\w'\u2019.-]*){0,2})$/i;
/** A first word that starts an order, not a name. */
const ORDER = /^(?:add|put|move|cancel|delete|remind|text|email|call|show|open|find|search|what|when|where|who|why|how|note|log|mark|undo|change|make|set|buy|pick|send|skip|stop|start|done|nothing|nobody|no|yes|yeah|yep|nope|ok|okay|sure|thanks|thank|hey|hi|hello|later|wait|never|forget)\b/i;

/** Said to the app, not to somebody: a change to his own things, or a question only his own records answer. */
const ORDER_TO_IT = /^(?:(?:please|can you|could you)\s+)*(?:add|put|move|cancel|delete|remind me|show me|open|find me|search|note|log|mark|undo|make|set|skip)\b|\b(?:my|our) (?:calendar|schedule|list|tasks?|to-?dos?|notes?|day|week|reminders?)\b|^what(?:'?s| is) (?:on|next|due)\b|^(?:am i|do i have|when(?:'?s| is) my)\b/i;

/** The answer his line is, in the words that finish the question's own sentence. Null: it is about something else. `next`: nothing of his has been said since. */
export function onlyAnswer(a: Pick<Ask, "title" | "fill">, text: string, today: string, next: boolean): string | null {
  const plain = text.trim().replace(/[.!]+$/, "");
  if (!plain || /\n/.test(plain) || plain.length > 200 || a.fill === undefined) return null;
  // "How Much Was the Electric Bill?" and he says "120", "$84.20" or "about 40 bucks".
  if (/^How Much\b/.test(a.title)) { const n = /^(?:(?:it\s+was|it'?s|about|around|like|exactly)\s+)*\$?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks|even))?$/i.exec(plain); return next && n ? n[1]! : null; }
  // "Which Days?" and he says "Monday, Wednesday and Friday"; "How Often?" and he says "3 weeks".
  if (/^(?:Which Days|How Often)\?$/.test(a.title)) return saidHowOften(plain);
  // "What Was the Score of the Game?" and he says "6 to 2", which is no time of day here.
  const tells = /^What (?:Was|Were)\b/.test(a.title);
  // "9 and remind me an hour before": the time that was asked for, and the rest of the sentence it finishes.
  const more = !tells && /\b(?:When|Time|Day)\b/.test(a.title) ? /^(.{1,40}?)(?:\s*,)?\s+(?:and|then)\s+(\S.*)$/i.exec(plain) : null, head = more ? onlyAnswer(a, more[1]!, today, next) : null;
  if (more && head && !onlyWhen(normalizeSpoken(plain).toLowerCase(), today)) return `${head} and ${more[2]}`;
  if (!tells && onlyWhen(normalizeSpoken(plain).toLowerCase(), today)) return /\b(?:When|Time|Day)\b/.test(a.title) ? plain.replace(/^(?:at|on|for)\s+/i, "") : null;
  if (tells) return next && !readNeverMind(plain) && !readUndo(plain) && !looksLikeQuestion(plain) && !ORDER.test(plain) ? plain.replace(/^(?:it|they)\s+(?:was|were)\s+/i, "") : null;
  // "What Should It Say?" is asked for somebody else's eyes: "running late", "thanks" and "are you coming tonight?" are all of them words for a message.
  if (/^What Should It Say\?$/.test(a.title)) return next && !readNeverMind(plain) && !readUndo(plain) && !ORDER_TO_IT.test(plain) && readChatter(plain)?.kind !== "ack" ? plain.replace(/^(?:say|that|tell (?:him|her|them))\s+/i, "") : null;
  if (!next || readChatter(plain) || readNeverMind(plain) || readUndo(plain) || looksLikeQuestion(plain)) return null;
  // "Which One?" and he says "the electric company".
  if (/^Which One\?$/.test(a.title)) return plain.split(/\s+/).length <= 6 && !ORDER.test(plain) ? plain : null;
  if (/\bWho\b/.test(a.title)) { const m = NAME.exec(plain); return m && !ORDER.test(m[1]!) ? m[1]! : null; }
  return /\bSay\?$|\b(?:of|for|[Bb]efore|Of) What\?$|^What['\u2019]s (?:at|on|Done)\b/.test(a.title) ? plain.replace(/^to\s+/i, "") : null;
}
