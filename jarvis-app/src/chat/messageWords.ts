// A MESSAGE TO SOMEBODY, IN HIS WORDS (Dave's battery, 26 December 2026: "text marco im running late", "email coach the new time"). Who it is to,
// how, and what it says. When he gives the words themselves they are the message. When he gives only what it is about, that is said as `about`
// and the caller works out the words or asks the AI for them. "Email Josh about Friday" with neither is a thing to do, and is not claimed here.
//
// Nothing in the conversation sends: what this reads ends as a draft he sends himself (the chat's hands, 24 October 2026). Pure.
import { titleCase } from "../shared/casing";
import type { Person } from "../people/types";
import { namePatterns } from "../people/mentions";

export interface MessageAsk {
  medium: "text" | "email";
  /** Everybody the words before the message could name. None: the name as he said it, with nobody saved under it. */
  people: Person[];
  /** The name as he said it. */
  to: string;
  /** The words themselves, ready to send. */
  body?: string;
  /** What it is about, when he did not say the words. */
  about?: string;
  /** "Draft an email to ...": asked for as writing, never a thing to do later. */
  write?: true;
}

const POLITE = /^(?:(?:hey|ok|okay)[,\s]+)?(?:(?:haigen|jarvis)[,\s]+)?(?:(?:can|could|would|will)\s+(?:you|u)\s+(?:please\s+)?|please\s+|i\s+need\s+(?:you\s+)?to\s+|go\s+ahead\s+and\s+)*/i;
const OPENS = /^(?:(?:send|shoot|write|draft|drop)\s+(?:an?\s+)?(quick\s+)?(text|email|message|note)\s+(?:to\s+)?|(?:(send|shoot)\s+)|(text|email|message|tell|ping|let|msg)\s+)(.+)$/i;
const SAYS = /^(?:that|saying|to say|and say|and tell (?:him|her|them)|know that|know|:|-)\s*[,:]?\s*(.+)$/i;
/** What follows the name reads as words said to somebody, not as a subject. */
const CLAUSE = /^(?:i|i'?m|im|i'?ll|i'?ve|ill|ive|we|we'?re|we'?ll|it'?s|its|he|she|they|you|can you|could you|are you|do you|did you|is|are|sorry|happy|thanks|thank you|on my way|omw|running|be there|see you|call me|yes|yeah|no|ok|okay|good|great|practice|the .+? (?:is|are|was|will|has|starts|moved|got)|.+? (?:is|are|was|were|will|has|have|starts|moved|got|can't|cant|won't)\b)/i;
const NOT_NAMES = /^(?:me|us|myself|everyone|everybody|all|the team|team|it|that|this|him|her|them|a|an|the)\b/i;

/** "im running late" as he would send it. */
export function asSent(words: string): string {
  let t = words.trim().replace(/^["“]|["”]$/g, "").replace(/\s+/g, " ")
    .replace(/\bi\b/g, "I").replace(/\bi'?m\b/gi, "I'm").replace(/\b(?:i'll|ill)\b(?=\s+(?:be|call|see|send|get|have|do|bring|text|let|meet|pick|take|try|need|come|go))/gi, "I'll").replace(/\bi'?ve\b/gi, "I've")
    .replace(/\bcant\b/gi, "can't").replace(/\bwont\b/gi, "won't").replace(/\bdont\b/gi, "don't");
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(t) ? t : t + (/^(?:can|could|would|are|do|did|is|what|when|where|who|how|will)\b/i.test(t) ? "?" : ".");
}

/** The people `words` opens with the name of, and what is left after the name. The longest name wins; a first name fits everyone who has it. */
function opensWith(words: string, people: readonly Person[]): { people: Person[]; to: string; rest: string } | null {
  const toks = words.split(/\s+/);
  for (let n = Math.min(4, toks.length); n > 0; n--) {
    const said = toks.slice(0, n).join(" ").replace(/[,:]$/, "").replace(/['\u2019]s$/, "").replace(/^(?:my|the)\s+/i, ""), low = said.toLowerCase();
    if (!low) continue;
    const hits = people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((a) => a.toLowerCase() === low) || (n === 1 && namePatterns(p.data.name).some((re) => re.test(said)))
      || (p.data.relationship ?? "").toLowerCase() === low || (p.data.roles ?? []).some((r) => (typeof r === "string" ? r : r.role).toLowerCase() === low));
    if (hits.length) return { people: hits, to: said, rest: toks.slice(n).join(" ") };
  }
  return null;
}

/** `changed`: something of his was moved or called off a moment ago, so "the new time" has an answer. */
export function readMessage(raw: string, people: readonly Person[], o: { changed?: boolean } = {}): MessageAsk | null {
  const t = raw.trim().replace(/\s+/g, " ").replace(POLITE, "");
  if (t.length > 1200 || /\?\s*$/.test(t) && !/^(?:text|email|message|tell|send)\b/i.test(t)) return null;
  const m = OPENS.exec(t);
  if (!m) return null;
  const kind = (m[2] ?? m[4] ?? "").toLowerCase(), medium: MessageAsk["medium"] = kind === "email" ? "email" : "text", write = !!m[2] && /^(?:write|draft)\b/i.test(t);
  const after = m[5]!.trim();
  if (NOT_NAMES.test(after)) return null;
  const who = opensWith(after, people);
  let to = who?.to ?? "", rest = who?.rest ?? "";
  if (!who) {
    // Nobody saved under it: the name is what stands before the words themselves.
    const cut = /^([A-Za-z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+(.+)$/.exec(after);
    if (!cut) return null;
    to = cut[1]!; rest = cut[2]!;
  }
  rest = rest.trim().replace(/^[,:]\s*/, "");
  const base = { medium, people: who?.people ?? [], to: titleCase(to), ...(write ? { write: true as const } : {}) };
  // "Send Marco the invoice" is a thing he has to do: it is not a message.
  if (/^(?:send|shoot)\s/i.test(t) && !m[2]) return null;
  if (!rest) return write ? base : null;
  const said = SAYS.exec(rest);
  if (said) return { ...base, body: asSent(said[1]!) };
  if (/^(?:about\s+)?(?:the\s+)?(?:new\s+(?:time|day|date|place)|change|update|move|cancell?ation)$/i.test(rest)) return o.changed || write ? { ...base, about: rest.replace(/^about\s+/i, "") } : null;
  if (/^(?:about|re|regarding)\s+/i.test(rest)) return write ? { ...base, about: rest.replace(/^(?:about|re|regarding)\s+/i, "") } : null;
  if (kind !== "let" && (CLAUSE.test(rest) || (kind === "tell" && !/^to\b/i.test(rest)))) return { ...base, body: asSent(rest) };
  return write ? { ...base, about: rest } : null;
}
