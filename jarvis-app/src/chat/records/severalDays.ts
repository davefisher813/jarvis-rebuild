// TWO DAYS IN ONE QUESTION (2 January 2027). "What do I have tomorrow and Monday" was answered with tomorrow, and nothing said that Monday had been left out. Each
// day he names is asked by itself, in the order he named them, and the answers stand under each other: every line of them is the one he would get for that day
// alone. "Between Monday and Wednesday" is a stretch and is read as one. Pure.
import type { Read } from "../oneThing";

const MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)";
const PART = "(?:\\s+(?:morning|afternoon|evening|night))?";
const DAY = `(?:today|tonight|tomorrow${PART}|(?:(?:this|next|coming)\\s+)?(?:sun|mon|tues|wednes|thurs|fri|satur)day${PART}|${MONTH}\\s+(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?|the\\s+\\d{1,2}(?:st|nd|rd|th))`;
const JOIN = "(?:\\s*,\\s*(?:(?:and|or)\\s+)?|\\s+(?:and|or|&|and\\s+then|and\\s+also)\\s+)(?:(?:on|for)\\s+)?";
const RUN = new RegExp(`(?<![\\w'\\u2019-])${DAY}(?:${JOIN}${DAY})+(?![\\w'\\u2019-])`, "gi");
/** One stretch, a change, or days that say how often. */
const NOT = /\b(?:between|from|through|thru|every|each|move|moved|switch|swap|instead|rather\s+than)\b/i;

/** The same question for each day he named in it. Null: it names one, or a stretch of them. */
export function eachDay(q: string): { asks: string[]; or: boolean } | null {
  const runs = [...q.matchAll(RUN)];
  if (runs.length !== 1 || NOT.test(q)) return null;
  const [run] = runs, days = [...run![0].matchAll(new RegExp(DAY, "gi"))].map((m) => m[0]), once = [...new Set(days.map((d) => d.toLowerCase()))];
  if (once.length < 2 || once.length > 5) return null;
  return { asks: once.map((d) => (q.slice(0, run!.index) + d + q.slice(run!.index! + run![0].length)).replace(/\s+/g, " ").trim()), or: /\bor\b/i.test(run![0]) };
}

/** Their answers as one. Null: one of the days had none, so the question is read as it was. */
export function asOne(got: readonly (Read | null)[], or: boolean): Read | null {
  const all = got.flatMap((g) => (g?.kind === "answer" && !g.card && !g.talk ? [g] : []));
  if (all.length !== got.length) return null;
  // "Is practice Monday or Tuesday": the day it is on, and not that it is not on the other.
  const on = or ? all.filter((a) => !/^no\b/i.test(a.text)) : all, keep = on.length ? on : all, refs = keep.flatMap((a) => a.refs ?? []);
  return { ...keep[0]!, text: [...new Set(keep.map((a) => a.text))].join("\n"), refs: refs.filter((r, i) => refs.findIndex((x) => x.kind === r.kind && x.id === r.id && x.when === r.when) === i) };
}
