// "HIM", "IT", "AND TOMORROW" (Dave's order, 26 December 2026: "It resolves references and corrections from context"). What stands for something
// said a moment ago is put back into the line as its name, before the line is read, so every reader sees the name and none has to know about
// pronouns. Only where one thing can be meant: a person when one was last spoken of, a record when the last answer showed one. Where his own
// line names somebody, "her" is them and nothing is changed. What cannot be placed is left as he said it.
import type { ChatMessage } from "./ChatService";
import type { Person } from "../people/types";
import { looksLikeQuestion, rewriteFollowUp, type Prior } from "./answers";
import { carriedOn } from "./carriedOn";
import { readQuestion } from "../capture/intent";
import { namesSomebody, putWho, whoWas } from "./itThat";
import { lastShown } from "./pointing";

const HIM = /\b(?:him|his|her|hers|he|she)\b/i, THEM = /^(?:please\s+)?(?:text|tell|email|message|call|let|ask|ping|remind me to (?:call|text|email|ask))\s+(?:them|they)\b/i;
const OWN = /\b(his|her|their)\s+(?=(?:phone|cell|mobile|number|email|e-?mail|address|birthday|bday|kids?|wife|husband|son|daughter|name|calendar|schedule|session|lesson|job|team|contract|waiver)\b)/i;
/** The clock's own "it". */
const CLOCK = /^(?:what|what's|whats)\s+(?:time|day|date|month|year)\s+is\s+it\b|^is it (?:a |the |still |already )?(?:sun|mon|tues|wednes|thurs|fri|satur|week|late|early|dark|cold|hot|rain|snow|going to)/i;
const KINDS = ["event", "task", "note", "bill", "project", "goal", "person", "thread", "decision"];
const SHOWN = /\b(?:that one|this one|it)\b|\bthat\b(?=\s*$|\s+(?:on|at|due|for|again|in|start|end|last|go|run)\b)/i;

/** "Him", as somebody the conversation was last about. `short`: as he would write them himself, for a thing he keeps. */
export function him(text: string, c: { history: readonly ChatMessage[]; people: readonly Person[]; now: number }, short = false): string {
  const t = text.trim(), before = c.history.at(-1)?.data.role === "user" ? c.history.slice(0, -1) : c.history, word = HIM.exec(t)?.[0];
  if ((!word && !THEM.test(t)) || namesSomebody(t, c.people)) return text;
  const who = whoWas(before, c.people, c.now, word ?? "");
  if (!who) return text;
  const name = short ? who.short : who.full;
  return OWN.test(t) ? t.replace(OWN, `${/s$/i.test(name) && short ? `${name}'` : `${name}'s`} `) : word ? putWho(t, name) : t.replace(/\b(?:them|they)\b/i, name);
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
  const who = him(t, c);
  if (who !== t) return who;
  if (!asks || !SHOWN.test(t)) return text;
  const one = lastShown(before, KINDS);
  return one.length === 1 ? t.replace(SHOWN, one[0]!.label) : text;
}
