// WHAT HE DECIDED, WHERE IT APPLIES, AND WHY THE APP DID A THING (10/10 item 16, 24 December 2026). Astra: "Keep explicit decisions with
// scope, source, effective date and replacement history. Keep guesses separate. Explain Why did you do that? with a link. Support
// correction, forgetting and scoped access across sessions and seats."
//
// Read in code, from his records, with the AI on or off, so a fresh chat answers exactly as an old one does. Reading who a question is
// about is looking someone up (`namePatterns`), which never files anything; two people fitting a name are asked about and neither is
// picked. A revoke is a card first, and what it revokes is the record his question was answered from, never a guess at "that".
import type { DecisionRecord } from "../decisions/types";
import { SOURCE_LABEL } from "../decisions/types";
import { governing, effectiveDay, placeNames, topicWords, type Where } from "../decisions/scope";
import type { LearnedRule } from "../rules/LearnedRulesService";
import { inferred } from "../rules/scope";
import type { ChatMessage } from "./ChatService";
import type { AnswerCard } from "./types";
import { namePatterns } from "../people/mentions";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate } from "../shared/dateFormat";

const tidy = (raw: string): string => raw.trim().replace(/[?.!]+$/, "").replace(/’/g, "'").replace(/\s+/g, " ");

/** "What's my rule on receipts for Kim Lee?" The words after the lead-in, whole; the place is found in them against his records. */
export function readRule(raw: string): string | null {
  const m = tidy(raw).match(/^(?:what(?:'s| is| was| are| were) (?:my|the|our) (?:rules?|decisions?|call|policy) (?:on|about|for|with)|what did (?:i|we) decide (?:on|about|for|to do (?:about|with))|what have (?:i|we) decided (?:on|about|for)|(?:did|have) (?:i|we) (?:decide|decided) (?:on |about )?(?:anything |something )?(?:on|about|for))\s+(.+)$/i);
  return m?.[1]?.trim() || null;
}

/** "Revoke that rule", "that decision is off", or "revoke my rule on receipts for Kim Lee" (its topic comes back). */
export function readRevoke(raw: string): { topic: string | null } | null {
  const t = tidy(raw);
  if (/^revoke (?:that|this|it)$|^(?:revoke|scrap|drop|retire|cancel) (?:that|this|the) (?:rule|decision)$|^(?:that|this) (?:rule|decision) (?:is off|no longer applies|is done|is over)$|^forget (?:that|this) (?:rule|decision)$/i.test(t)) return { topic: null };
  const m = t.match(/^(?:revoke|scrap|drop|retire|forget) (?:my|the|our) (?:rule|decision) (?:on|about|for)\s+(.+)$/i);
  return m?.[1] ? { topic: m[1].trim() } : null;
}

/** "Why did you do that?" */
export const readWhy = (raw: string): boolean =>
  /^(?:and )?why(?: did you|'d you| you) (?:do|did|save|saved|file|filed|make|made|put|move|moved|add|added|change|changed) (?:that|this|it)(?: (?:there|that way|like that))?$|^why (?:that|there)$|^what made you do that$/i.test(tidy(raw));

interface PersonLike { id: string; data: { name: string; aliases?: string[]; categoryIds?: string[] } }
interface AreaLike { id: string; data: { name: string } }
export interface RuleRecords { decisions: readonly DecisionRecord[]; people: readonly PersonLike[]; areas: readonly AreaLike[] }

export interface RuleAsk { topic: string; where: Where | null; placed: string | null; unsure?: { said: string; names: string[] } }

/** Split the words into what it is about and where, against his own people and areas. A tail that names nobody is part of the topic. */
export function placeAsk(words: string, r: Pick<RuleRecords, "people" | "areas">): RuleAsk {
  const m = words.match(/^(.+?)\s+(?:for|with|at|in|when it'?s)\s+(?:the\s+|my\s+)?(.+)$/i);
  if (!m) return { topic: words, where: null, placed: null };
  const topic = m[1]!.trim(), said = m[2]!.trim();
  // The whole name or an alias, said exactly, is that person. Short of that, whoever the words could mean: one is taken, two are asked about.
  const whole = r.people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((n) => n.trim().toLowerCase() === said.toLowerCase()));
  const who = whole.length > 0 ? whole : r.people.filter((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(said)));
  if (who.length > 1) return { topic, where: null, placed: null, unsure: { said, names: who.map((p) => p.data.name) } };
  if (who.length === 1) return { topic, where: { personId: who[0]!.id, areas: who[0]!.data.categoryIds ?? [] }, placed: who[0]!.data.name };
  const want = topicWords(said).join(" ");
  const exact = r.areas.filter((a) => a.data.name.toLowerCase() === said.toLowerCase());
  const loose = exact.length > 0 ? exact : r.areas.filter((a) => want && topicWords(a.data.name).join(" ").includes(want));
  if (loose.length > 1) return { topic, where: null, placed: null, unsure: { said, names: loose.map((a) => a.data.name) } };
  if (loose.length === 1) return { topic, where: { area: loose[0]!.id }, placed: loose[0]!.data.name };
  return { topic: words, where: null, placed: null };
}

const applies = (d: DecisionRecord): string => { const n = placeNames(d.data); return n.length ? `For ${n.map(titleCase).join(", ")}` : "Everywhere"; };
const since = (d: DecisionRecord, today: string): string => `${effectiveDay(d.data) > today ? "Starts" : "Since"} ${shortDate(effectiveDay(d.data))}`;
const from = (d: DecisionRecord): string => (d.data.source ? `From ${SOURCE_LABEL[d.data.source.kind]}` : "");
const row = (d: DecisionRecord, sub: string): AnswerCard["rows"][number] => ({ kind: "decision", id: d.id, label: d.data.decision, sub });
const DOOR: AnswerCard["door"] = { kind: "place", id: "decisions", label: "Open Decisions" };

/** The answer, and the decision it rests on (so "revoke that" has one record to mean). */
export function ruleAnswer(words: string, r: RuleRecords, today: string): { text: string; card?: AnswerCard; rule?: DecisionRecord } {
  const ask = placeAsk(words, r);
  const about = titleCase(ask.topic);
  if (ask.unsure) return { text: `${lineCase(`${ask.unsure.names.length} fit “${ask.unsure.said}”`)} · ${ask.unsure.names.map(titleCase).join(", ")} · Say Which` };
  const g = governing(r.decisions, ask.topic, ask.where, today);
  const place = ask.placed ? ` for ${titleCase(ask.placed)}` : "";
  if (g.split.length > 0) {
    return { text: `${lineCase(`${g.split.length} decisions about ${about}`)} · They Apply in Different Places`,
      card: { title: "Your Decisions", door: DOOR, rows: g.split.map((d) => row(d, [applies(d), since(d, today)].join(" · "))) } };
  }
  if (!g.rule) {
    const tail = [g.later.length ? lineCase(`${g.later.length} not started yet`) : "", g.revoked.length ? lineCase(`${g.revoked.length} revoked`) : ""].filter(Boolean);
    const rows = [...g.later.map((d) => row(d, [applies(d), since(d, today)].join(" · "))), ...g.revoked.map((d) => row(d, [applies(d), `Revoked ${shortDate(d.data.revokedAt!.slice(0, 10))}`].join(" · ")))];
    return { text: [`Nothing in Force About ${about}${place}`, ...tail].join(" · "), ...(rows.length ? { card: { title: "Not in Force", door: DOOR, rows } } : {}) };
  }
  const over = g.over.map((d) => row(d, `Set Aside Here · ${applies(d)}`));
  const tied = g.tied.map((d) => row(d, `Also in Force Here · ${since(d, today)}`));
  const later = g.later.map((d) => row(d, [applies(d), since(d, today)].join(" · ")));
  const text = [titleCase(g.rule.data.decision), applies(g.rule), since(g.rule, today), from(g.rule),
    g.rule.data.why ? `Because ${g.rule.data.why}` : "",
    g.over.length ? lineCase(`${g.over.length} wider ${g.over.length === 1 ? "decision" : "decisions"} set aside`) : "",
    g.tied.length ? lineCase(`${g.tied.length} more in force here`) : ""].filter(Boolean).join(" · ");
  return { text, rule: g.rule, card: { title: "Your Decision", door: DOOR, rows: [row(g.rule, [applies(g.rule), since(g.rule, today), from(g.rule)].filter(Boolean).join(" · ")), ...tied, ...over, ...later] } };
}

/** The decision the last answer in this chat rested on: the first row of the newest "Your Decision" card. */
export function lastRuleIn(messages: readonly ChatMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const c = messages[i]!.data.provenance?.card;
    if (messages[i]!.data.role === "jarvis" && c?.title === "Your Decision" && c.rows[0]?.kind === "decision") return c.rows[0].id;
  }
  return null;
}

/** WHY DID YOU DO THAT. The newest thing done in this chat, the words of his it was done on, the record it made (the link), and any
 *  learned rule that words of his match. A rule worked out from his corrections is said as worked out, never as decided. */
export function whyAnswer(messages: readonly ChatMessage[], rules: readonly LearnedRule[], areaName: (id: string) => string | null): { text: string; refs?: { kind: string; id: string; label: string }[] } {
  let at = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!.data;
    if (m.role === "jarvis" && m.provenance?.kind === "action" && !m.receipt) { at = i; break; }
  }
  if (at < 0) return { text: "Nothing Done in This Chat Yet" };
  const done = messages[at]!.data;
  let said: ChatMessage | null = null;
  for (let i = at - 1; i >= 0; i--) if (messages[i]!.data.role === "user") { said = messages[i]!; break; }
  const words = said?.data.text.trim() ?? "";
  const short = words.length > 80 ? words.slice(0, 79).trimEnd() + "…" : words;
  const when = said ? new Date(said.data.ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  const used = words ? rules.filter((x) => x.data.kind === "alias" && Date.parse(x.data.createdAt) <= Date.parse(done.ts) && new RegExp(`\\b${x.data.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(words)) : [];
  const ruleLines = used.slice(0, 2).map((x) => `${inferred(x.data) ? "Worked Out from Your Corrections" : "Your Rule"}: “${x.data.from}” Means ${titleCase(areaName(x.data.to) ?? x.data.to)}`);
  const how = done.provenance?.operation || (done.provenance?.ask && !done.provenance.free) ? "You Approved the Card" : done.provenance?.free ? "Your Own Words, So It Was Done at Once" : "";
  return {
    text: [words ? `You Said “${short}”` : "It Was Done from This Chat", when ? `At ${when}` : "", how, ...ruleLines].filter(Boolean).join(" · "),
    ...(done.provenance?.refs?.length ? { refs: done.provenance.refs.map(({ kind, id, label }) => ({ kind, id, label })) } : {}),
  };
}

/** What a decision's revoke card says: the decision and where it applies. */
export const revokePreview = (d: DecisionRecord): string => [d.data.decision, applies(d)].join(" · ");
