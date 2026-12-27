// WHAT HE TOLD IT, READ BACK (Dave, 26 December 2026: "find them again later, correct them and keep the correction"). What he said to remember has
// one record and one answer (chat/memory.ts). A question about just that thing is answered with it, in his own words, before any list is searched;
// one about something near it goes on, because a fact that only shares a word with what he asked is not the answer to it.
import { factsNamed, readFact, type Fact, type Kept } from "../memory";
import { meaning } from "../matching";
import type { Read, Refs } from "../oneThing";
import { namePatterns } from "../../people/mentions";
import type { Person } from "../../people/types";
import { lineCase } from "../../shared/casing";
import { shortDate } from "../../shared/dateFormat";
import { readRule } from "../rules";
import { inForce } from "../../decisions/scope";
import { answered, several, subjectOf } from "./question";
import type { World } from "./world";

/** Other words for what a fact says. */
const ALSO: Partial<Record<Fact["rel"], string>> = {
  where: "where put left leave keep kept store stored hid find car park parked", lives: "live lives living home house address city moved", works: "work works job company employer",
  born: "birthday bday born", food: "allergic allergy allergies eat drink food diet have", likes: "like likes love loves prefer prefers favorite into enjoy want",
};
const day = (k: Kept) => (/^\d{4}-\d{2}-\d{2}/.test(k.at) ? `, ${shortDate(k.at.slice(0, 10))}` : "");
export const toldLine = (k: Kept) => `${k.text} · You Told Me${day(k)}`;
const refs = (rows: readonly Kept[]): Refs => rows.map((k) => ({ kind: "fact", id: k.id, label: k.text }));
const near = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));

/** What he told it about somebody, newest first. */
export const toldAbout = (p: Person, facts: readonly Kept[]): Kept[] => { const names = namePatterns(p.data.name, p.data.aliases ?? []); return facts.filter((k) => names.some((re) => re.test(k.text))); };

const ALL = /^(?:what (?:do|did|have|can|should) (?:you|we|i) (?:know|remember|remembered|got|have|tell|told|taught|save|saved)(?: (?:you|me|us))?(?: (?:to )?(?:know|remember|keep))?(?: (?:about|on|of) (?:me|myself|my life))?|who am i|(?:show me |list )?(?:everything|all|what) (?:that )?(?:you (?:know|remember)|i (?:have )?told you)(?: about me)?|what is in your (?:memory|brain|head)|what are (?:my|your) (?:facts|memories))$/;
const RULES = /^(?:what (?:are|is) |list |show me |tell me )?(?:all )?(?:my|our|the) (?:standing |house )?rules?$/;
const ELSE = /^(?:why|how (?:do(?! i (?:like|take|want))|can|should|would|to|come)|should|could|would|explain|is it (?:ok|okay|bad|good))\b/;
/** A question about when is answered by a day or an hour, and by nothing else he told it about that thing. */
const TIMED = /\d\s*(?:am|pm)\b|\b\d{1,2}:\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d|\b(?:sun|mon|tues|wednes|thurs|fri|satur)days?\b/i;
/** Said of a thing itself. The rest are said of somebody, and a question that only has their name in it is not about that. */
const OF_IT = new Set<Fact["rel"]>(["is", "where", "born"]);
const SHAPE = /\b(?:cost|costs|price|priced|prices|charge|charges|run|runs|much|called|name of|number of|kind|type|sort|told|tell|said|say|saved?|remember(?:ed)?|again|currently|current|new|latest)\b/;

export async function known(w: World): Promise<Read | null> {
  const { desk } = w, { q, asks } = w.ask, today = desk.today;
  if (!desk.has.facts || ELSE.test(q)) return null;
  if (ALL.test(q)) {
    const facts = await desk.facts();
    if (desk.missed.has("facts")) return answered(["Couldn’t read what you’ve told me · Try again in a moment"]);
    return facts.length ? answered([`${several(facts.length, "Thing")} You’ve Told Me`, ...facts.slice(0, 10).map((k) => k.text), facts.length > 10 ? `${facts.length - 10} More in What HAiGEN Knows` : null], refs(facts)) : answered(["Nothing Yet · Tell me anything you’d want back later and I’ll keep it"]);
  }
  if (RULES.test(q)) {
    // A rule he told it and a decision he made are both rules he goes by.
    const told = (await desk.facts()).filter((k) => k.rule), made = (await desk.decisions()).filter((d) => inForce(d.data, today));
    if (told.length) return answered([several(told.length + made.length, "Rule"), ...told.slice(0, 6).map((k) => lineCase(k.text)), ...made.slice(0, 6).map((d) => `${d.data.decision} · You Decided`)], [...refs(told), ...made.map((d) => ({ kind: "decision", id: d.id, label: d.data.decision }))]);
    return null;
  }
  const words = subjectOf(q, SHAPE).flatMap(meaning);
  if (!words.length || (!asks && words.length > 5) || (!asks && !/\?\s*$/.test(w.ask.raw)) || readRule(w.ask.raw)) return null;
  const hits = (await desk.facts()).filter((k) => {
    const f = readFact(k.text, today);
    // About him: "what am I allergic to" has nobody else in it, so "I" is who it is about.
    const mine = !!f && /^(?:me|i)$/i.test(f.about) && /\b(?:i|my|me|mine|myself)\b/.test(q);
    if (!f || (f.rel === "self" && !mine) || (/^(?:when|(?:what|which) (?:day|date|time))\b/.test(q) && !TIMED.test(f.value))) return false;
    const about = mine ? [] : meaning(f.about), has = [...meaning(k.text), ...about, ...(ALSO[f.rel] ?? "").split(" ").filter(Boolean)];
    // Every word he asks with is in it, and he asks for all of what it is about: "the code" is not yet "the gate code".
    return words.every((x) => has.some((h) => near(h, x))) && about.every((x) => words.some((y) => near(x, y)) || (f.about === "car" && words.some((y) => /^park/.test(y)))) && (OF_IT.has(f.rel) || words.length > about.length);
  });
  return hits.length && hits.length <= 4 ? answered(hits.map(toldLine), refs(hits)) : null;
}
/** A fact that has every one of these words, for an answer that found nothing better. */
export async function toldNear(w: World, words: readonly string[]): Promise<Kept[]> { return w.desk.has.facts && words.length ? factsNamed(words.join(" "), await w.desk.facts()) : []; }
