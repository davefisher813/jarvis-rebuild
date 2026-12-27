// "HIM", "IT", "AND TOMORROW" (Dave's order, 26 December 2026: "It resolves references and corrections from context"). What stands for something
// said a moment ago is put back into the line as its name, before the line is read, so every reader sees the name and none has to know about
// pronouns. Only where one thing can be meant: a person when one was last spoken of, a record when the last answer showed one. Where his own
// line names somebody, "her" is them and nothing is changed. What cannot be placed is left as he said it.
import type { ChatMessage } from "./ChatService";
import type { Person } from "../people/types";
import { looksLikeQuestion, rewriteFollowUp, type Prior } from "./answers";
import { carriedOn } from "./carriedOn";
import { readQuestion } from "../capture/intent";
import { namePatterns } from "../people/mentions";
import { lastShown } from "./pointing";

/** How far back a person is still "him": this many lines, and this long. */
const LINES = 10, FOR_MS = 30 * 60_000;
const HIM = /\b(?:him|his|her|hers|he|she)\b/i, THEM = /^(?:please\s+)?(?:text|tell|email|message|call|let|ask|ping|remind me to (?:call|text|email|ask))\s+(?:them|they)\b/i;
const OWN = /\b(his|her|their)\s+(?=(?:phone|cell|mobile|number|email|e-?mail|address|birthday|bday|kids?|wife|husband|son|daughter|name|calendar|schedule|session|lesson|job|team|contract|waiver)\b)/i;
/** The clock's own "it". */
const CLOCK = /^(?:what|what's|whats)\s+(?:time|day|date|month|year)\s+is\s+it\b|^is it (?:a |the |still |already )?(?:sun|mon|tues|wednes|thurs|fri|satur|week|late|early|dark|cold|hot|rain|snow|going to)/i;
const KINDS = ["event", "task", "note", "bill", "project", "goal", "person", "thread", "decision"];
const SHOWN = /\b(?:that one|this one|it)\b|\bthat\b(?=\s*$|\s+(?:on|at|due|for|again|in|start|end|last|go|run)\b)/i;

/** The one person this conversation was last about: one an answer opened, or the one name in the words. */
export function lastPerson(history: readonly ChatMessage[], people: readonly Person[], now: number): Person | null {
  const said = (text: string) => { const full = people.filter((p) => text.toLowerCase().includes(p.data.name.toLowerCase())); return full.length ? full : people.filter((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(text))); };
  for (const m of [...history].reverse().slice(0, LINES)) {
    if (now - Date.parse(m.data.ts) > FOR_MS) return null;
    const refs = (m.data.provenance?.refs ?? []).filter((r) => r.kind === "person"), named = refs.length ? people.filter((p) => refs.some((r) => r.id === p.id)) : said(m.data.text);
    if (named.length === 1) return named[0]!;
    if (named.length > 1) return null;
  }
  return null;
}

/** His line with what it points back at put in by name. `history` ends with the line itself. */
export function meant(text: string, c: { prior: Prior | null; history: readonly ChatMessage[]; people: readonly Person[]; now: number }): string {
  const t = text.trim(), asks = readQuestion(t) || looksLikeQuestion(t);
  if (CLOCK.test(t)) return text;
  const before = c.history.at(-1)?.data.role === "user" ? c.history.slice(0, -1) : c.history;
  const on = carriedOn(t, before, c.people, c.now);
  if (on) return on;
  const and = /^(?:and|ok(?:ay)? and|what about|how about)\s/i.test(t) ? rewriteFollowUp(t, c.prior) : null;
  if (and) return and;
  if ((HIM.test(t) || THEM.test(t)) && !c.people.some((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(t)))) {
    const who = lastPerson(before, c.people, c.now)?.data.name;
    if (who) {
      const own = OWN.exec(t);
      return own ? t.replace(OWN, `${who}'s `) : t.replace(/\b(?:him|hers?|them|they)\b/i, who).replace(/\b(?:he|she)\b(?=\s+(?:say|said|reply|replied|answer|get|got|write|wrote|call|called|owe|owes|is|was|has|need|want)\b)/i, who);
    }
  }
  if (!asks || !SHOWN.test(t)) return text;
  const one = lastShown(before, KINDS);
  return one.length === 1 ? t.replace(SHOWN, one[0]!.label) : text;
}
